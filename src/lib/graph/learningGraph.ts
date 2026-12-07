import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { env } from "../env";
import { json, sql, textArray } from "../db";
import { chatJson } from "../ollama";
import { ensureNodes } from "../nodes";
import { embedQuery, findCrossChapterNodes, findPrerequisiteNodes, type RetrievedNode } from "../rag/retriever";
import { getCurrentCycle, getPassage, studentBloomDepth, type NodeRow } from "../repo";
import { mirrorMutated } from "../bank";
import { matchKey, mentionsInternals, studentSafe, STUDENT_FACING_RULES } from "../language";
import { BLOOM_RANK } from "../scoring";
import { EvaluationSchema, MutationSchema, VerifySchema, toStuckType, type BloomLevel, type Confidence, type StuckType } from "../schemas";
import { stemChipsFor } from "../stems";
import { computeAndPersistTelemetry, type MasteryMetrics, type SessionInput } from "../telemetry";

/* ------------------------------------------------------------------ types */

export type StudentQuestionInput = { text: string; confidence: Confidence; anchorHook?: string; visualSkeleton?: string };

export type QuestionEvaluation = {
  id: string;
  index: number;
  text: string;
  confidence: Confidence;
  bloomLevel: BloomLevel;
  bloomRank: number;
  coveredNodeKeys: string[];
  isFlawed: boolean;
  stuck: { isStuck: boolean; type: StuckType; explanation: string };
  microScaffoldNudge: string;
  highConfidenceBlindSpot: boolean;
  validated: boolean;
};

export type MissingNodePrompt = { nodeKey: string; title: string; prompt: string };

export type MutatedQuestion = {
  id: string;
  cycleNumber: number;
  mutationType: string;
  promptText: string;
  checkpoints: string[];
  nodeKeys: string[];
  calibrationFlag: boolean;
  dueAt: string;
};

type Quality = { criticalCoverage: number; stuckRatio: number; needsScaffold: boolean };

const last = <T>(def: () => T) => Annotation<T>({ reducer: (_a: T, b: T) => b, default: def });

/* ------------------------------------------------------------------ state */

export const GraphState = Annotation.Root({
  userId: Annotation<string>(),
  mode: last<"author" | "advance">(() => "author"),
  delayedMode: last<boolean>(() => false),
  session: last<SessionInput>(() => ({ latencyMs: 0, revisions: 0, hintsUsed: 0 })),

  chapterId: last<string>(() => ""),
  paragraphId: Annotation<string>(),
  sourcePassage: last<string>(() => ""),
  syllabusScope: last<string>(() => ""),
  passageMeta: last<{ chapterTitle: string; title: string; chapterOrder: number; sectionOrder: number } | null>(() => null),
  currentCycle: last<number>(() => 1),

  studentQuestions: last<StudentQuestionInput[]>(() => []),
  extractedNodes: last<NodeRow[]>(() => []),
  ragPrerequisiteContext: last<RetrievedNode[]>(() => []),
  ragCrossChapterNodes: last<RetrievedNode[]>(() => []),
  queryEmbedding: last<number[]>(() => []),

  evaluations: last<QuestionEvaluation[]>(() => []),
  missingNodePrompts: last<MissingNodePrompt[]>(() => []),
  blindSpotNodeKeys: last<string[]>(() => []),
  quality: last<Quality | null>(() => null),

  mutatedQuestions: last<MutatedQuestion[]>(() => []),
  masteryMetrics: last<MasteryMetrics | null>(() => null),

  stemChips: last<string[]>(() => []),
  warnings: last<string[]>(() => []),
  status: last<"needs_revision" | "validated" | "advanced" | "pending">(() => "pending"),
});

export type LearningState = typeof GraphState.State;

/* ------------------------------------------------------------ Node 1 */

async function extractOrLoadNodes(s: LearningState): Promise<Partial<LearningState>> {
  const passage = await getPassage(s.paragraphId);
  if (!passage) throw new Error("Passage not found");
  const nodes = await ensureNodes(passage);

  const patch: Partial<LearningState> = {
    chapterId: passage.chapterId,
    sourcePassage: passage.rawText,
    syllabusScope: passage.syllabusScope,
    passageMeta: { chapterTitle: passage.chapterTitle, title: passage.title, chapterOrder: passage.chapterOrder, sectionOrder: passage.sectionOrder },
    extractedNodes: nodes,
  };

  if (s.mode === "advance") {
    const rows = await sql<{ question_text: string; confidence: Confidence; covered_node_keys: string[]; high_confidence_blind_spot: boolean }[]>`
      SELECT question_text, confidence, covered_node_keys, high_confidence_blind_spot
      FROM student_questions
      WHERE user_id = ${s.userId} AND passage_id = ${s.paragraphId} AND validated
      ORDER BY bloom_rank DESC, created_at DESC LIMIT 5`;
    patch.studentQuestions = rows.map((r) => ({ text: r.question_text, confidence: r.confidence }));
    const blind = await sql<{ covered_node_keys: string[] }[]>`
      SELECT covered_node_keys FROM student_questions
      WHERE user_id = ${s.userId} AND passage_id = ${s.paragraphId} AND high_confidence_blind_spot`;
    patch.blindSpotNodeKeys = [...new Set(blind.flatMap((b) => b.covered_node_keys))];
    patch.currentCycle = await getCurrentCycle(s.userId, s.paragraphId);
  } else {
    patch.currentCycle = 1; // newly authored questions always seed Cycle 1
  }
  return patch;
}

/* ------------------------------------------------------------ Node 2 */

async function retrieveSyllabusContext(s: LearningState): Promise<Partial<LearningState>> {
  const meta = s.passageMeta;
  if (!meta) throw new Error("Passage context missing");
  const queryText = s.mode === "author" && s.studentQuestions.length ? s.studentQuestions.map((q) => q.text).join("\n") : s.sourcePassage;
  const embedding = await embedQuery(queryText);

  const [prereq, cross] = await Promise.all([
    findPrerequisiteNodes({
      userId: s.userId,
      embedding,
      syllabusScope: s.syllabusScope,
      chapterOrder: meta.chapterOrder,
      sectionOrder: meta.sectionOrder,
      passageId: s.paragraphId,
      limit: 5,
    }),
    s.currentCycle >= 3 ? findCrossChapterNodes({ userId: s.userId, embedding, syllabusScope: s.syllabusScope, chapterId: s.chapterId, limit: 5 }) : Promise.resolve([]),
  ]);
  return { ragPrerequisiteContext: prereq, ragCrossChapterNodes: cross, queryEmbedding: embedding };
}

const routeAfterRetrieval = (s: LearningState) => (s.mode === "advance" ? "generateCycleMutations" : "evaluateQuestionsAndDiagnose");

/* ------------------------------------------------------------ Node 3 */

async function evaluateQuestionsAndDiagnose(s: LearningState): Promise<Partial<LearningState>> {
  const nodes = s.extractedNodes;
  const items = nodes.map((n) => ({ key: n.nodeKey, title: n.title }));
  const questions = s.studentQuestions;

  const out = await chatJson({
    system:
      "You are a rigorous, supportive tutor. A student wrote questions about a passage. For each question: " +
      "(1) rate it on Bloom's Revised Taxonomy (Remember, Understand, Apply, Analyze, Evaluate, Create); " +
      "(2) in coveredNodeKeys list the ideaKey of every idea the question genuinely tests (use only the ideaKey values provided); " +
      "(3) set isFlawed if it is factually wrong, unanswerable from the passage, or too vague to answer; " +
      "(4) say whether the student seems stuck: missing_prerequisite (needs an earlier idea, see earlierMaterial), surface_recall (only copies facts), ambiguous_wording, misconception (wrong premise), or none; " +
      "(5) write microScaffoldNudge: one or two sentences addressed to the student ('Try thinking about...') that NEVER state the answer. " +
      "Also write missingNodePrompts: for every idea no question covers, tell the student what kind of question to try, without giving the answer. " +
      STUDENT_FACING_RULES,
    user: JSON.stringify(
      {
        passage: s.sourcePassage,
        ideas: nodes.map((n) => ({ ideaKey: n.nodeKey, title: n.title, summary: n.summary, critical: n.isCritical })),
        earlierMaterial: s.ragPrerequisiteContext.map((n) => ({ title: n.title, summary: n.summary, chapter: n.chapterTitle })),
        studentQuestions: questions.map((q, index) => ({ index, text: q.text })),
      },
      null,
      1,
    ),
    schema: EvaluationSchema,
    temperature: 0,
    soft: (v) => {
      const idx = new Set(v.evaluations.map((e) => e.index));
      const complete = questions.every((_, i) => idx.has(i));
      return complete ? null : `Return one evaluation for each index from 0 to ${questions.length - 1}.`;
    },
  });

  const byIndex = new Map(out.evaluations.map((e) => [e.index, e]));
  const evals: QuestionEvaluation[] = [];
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const e = byIndex.get(i);
    const covered = [...new Set((e?.coveredNodeKeys ?? []).map((k) => matchKey(k, items)).filter((k): k is string => Boolean(k)))];
    const bloomLevel: BloomLevel = e?.bloomLevel ?? "Remember";
    const bloomRank = BLOOM_RANK[bloomLevel];
    const stuckType = toStuckType(e?.stuck.type ?? "none");
    const stuck = { isStuck: Boolean(e?.stuck.isStuck) && stuckType !== "none", type: stuckType, explanation: studentSafe((e?.stuck.explanation ?? "").slice(0, 300)) };
    const isFlawed = Boolean(e?.isFlawed);
    const nudge = studentSafe((e?.microScaffoldNudge || "Try asking something that needs an explanation, not just a fact from the text.").slice(0, 300));
    const validated = !isFlawed && !stuck.isStuck && covered.length > 0;
    const highConfidenceBlindSpot = q.confidence === "high" && (bloomRank <= 2 || isFlawed || stuck.isStuck || covered.length === 0);

    const rows = await sql<{ id: string }[]>`
      INSERT INTO student_questions
        (user_id, passage_id, question_text, confidence, bloom_level, bloom_rank, covered_node_keys, anchor_hook, visual_skeleton,
         stuck_diagnosis, micro_scaffold_nudge, high_confidence_blind_spot, validated, delayed_mode, revision_count, authoring_latency_ms)
      VALUES
        (${s.userId}, ${s.paragraphId}, ${q.text}, ${q.confidence}, ${bloomLevel}, ${bloomRank}, ${textArray(covered)},
         ${q.anchorHook ?? null}, ${q.visualSkeleton ?? null}, ${json(stuck)}, ${nudge}, ${highConfidenceBlindSpot},
         ${validated}, ${s.delayedMode}, ${s.session.revisions}, ${s.session.latencyMs})
      RETURNING id`;

    evals.push({
      id: rows[0].id,
      index: i,
      text: q.text,
      confidence: q.confidence,
      bloomLevel,
      bloomRank,
      coveredNodeKeys: covered,
      isFlawed,
      stuck,
      microScaffoldNudge: nudge,
      highConfidenceBlindSpot,
      validated,
    });
  }

  const covered = new Set(evals.filter((e) => e.validated).flatMap((e) => e.coveredNodeKeys));
  const critical = nodes.filter((n) => n.isCritical);
  const missing = nodes.filter((n) => !covered.has(n.nodeKey));
  const criticalCoverage = critical.length ? critical.filter((n) => covered.has(n.nodeKey)).length / critical.length : 1;
  const stuckRatio = evals.filter((e) => e.stuck.isStuck).length / Math.max(1, evals.length);
  const needsScaffold = criticalCoverage < env.minCriticalCoverage || stuckRatio >= env.maxStuckRatio || !evals.some((e) => e.validated);

  const llmPrompts = new Map<string, string>();
  for (const p of out.missingNodePrompts) {
    const k = matchKey(p.nodeKey, items);
    if (k && p.prompt.trim()) llmPrompts.set(k, studentSafe(p.prompt.slice(0, 240)));
  }
  const missingNodePrompts: MissingNodePrompt[] = missing.map((n) => ({
    nodeKey: n.nodeKey,
    title: n.title,
    prompt: llmPrompts.get(n.nodeKey) ?? `Write a question that tests your understanding of "${n.title}".`,
  }));

  const blindSpotNodeKeys = [...new Set(evals.filter((e) => e.highConfidenceBlindSpot).flatMap((e) => e.coveredNodeKeys))];

  return { evaluations: evals, missingNodePrompts, blindSpotNodeKeys, quality: { criticalCoverage, stuckRatio, needsScaffold } };
}

/* ------------------------------------------------- conditional edge */

export const routeByQuality = (s: LearningState): "emitScaffoldingOnly" | "generateCycleMutations" =>
  s.quality?.needsScaffold ? "emitScaffoldingOnly" : "generateCycleMutations";

async function emitScaffoldingOnly(s: LearningState): Promise<Partial<LearningState>> {
  const depth = await studentBloomDepth(s.userId);
  return { status: "needs_revision", stemChips: stemChipsFor(depth) };
}

/* ------------------------------------------------------------ Node 4 */

const CYCLE_SPEC: Record<number, { name: string; instruction: string }> = {
  1: {
    name: "Seed validation",
    instruction:
      "Rewrite each of the student's own questions so it can be answered in a few sentences and checked against the passage. Keep the student's intent but make it precise and self-contained. mutationType: 'seed_validation'.",
  },
  2: {
    name: "Scenario inversion",
    instruction:
      "Change the scenario or invert a variable (what if the cause were removed, the order reversed, a quantity doubled?) so the student must reason, not recall. State the new scenario inside the question. mutationType: 'scenario_inversion'.",
  },
  3: {
    name: "Cross-concept synthesis",
    instruction:
      "Combine an idea from this passage with an idea from another chapter (refs starting with X), or ask the student to tell apart two look-alike ideas. Name the other chapter in the question, for example 'In your Cells chapter, ...'. mutationType: 'cross_concept_synthesis' or 'confusion_pair'.",
  },
  4: {
    name: "Peer-error critique",
    instruction:
      "Write a short statement that a classmate made, containing ONE subtle but real error. promptText must quote the classmate's statement and ask the student to find the error and correct it. answerKey must name the error and give the correct statement. mutationType: 'peer_error_critique'.",
  },
};

async function generateCycleMutations(s: LearningState): Promise<Partial<LearningState>> {
  const cycle = s.currentCycle;
  const spec = CYCLE_SPEC[cycle] ?? CYCLE_SPEC[1];
  const warnings = [...s.warnings];

  const local = s.extractedNodes.map((n, i) => ({ ref: `L${i + 1}`, node: n }));
  const cross = s.ragCrossChapterNodes.map((n, i) => ({ ref: `X${i + 1}`, node: n }));
  if (cycle === 3 && cross.length === 0) warnings.push("No look-alike ideas were found in your other chapters, so Cycle 3 compares ideas inside this passage.");

  const allowed = new Set([...local.map((l) => l.ref), ...cross.map((c) => c.ref)]);
  const count = env.mutationsPerCycle;
  const seeds = s.studentQuestions.map((q) => q.text);

  const out = await chatJson({
    system:
      "You write review questions for spaced practice. Use ONLY the facts in the ideas provided; never add facts from outside them. " +
      "Each question lists in refs the internal ids of the ideas it relies on (refs are bookkeeping and are never shown to the student). " +
      "checkpoints are 2 to 5 short statements a correct answer must contain. " +
      STUDENT_FACING_RULES +
      ` Task for cycle ${cycle} (${spec.name}): ${spec.instruction}`,
    user: JSON.stringify(
      {
        ideasFromThisPassage: local.map((l) => ({ ref: l.ref, title: l.node.title, explanation: l.node.summary })),
        ideasFromOtherChapters: cross.map((c) => ({ ref: c.ref, chapterTitle: c.node.chapterTitle, title: c.node.title, explanation: c.node.summary })),
        studentsOwnQuestions: seeds,
        howMany: count,
      },
      null,
      1,
    ),
    schema: MutationSchema,
    temperature: 0.4,
    soft: (v) => {
      const leaky = v.questions.find((q) => [q.promptText, q.answerKey, ...q.checkpoints].some(mentionsInternals));
      if (leaky) return "A question mentions 'source nodes', 'checkpoints' or an id. Rewrite those fields so a student who only read the passage understands them.";
      if (cycle === 3 && cross.length && !v.questions.some((q) => q.refs.some((r) => r.toUpperCase().startsWith("X")))) return "At least one question must use an idea from another chapter (ref starting with X).";
      return null;
    },
  });

  const resolveRefs = (refs: string[]) => {
    const ok = refs.map((r) => r.trim().toUpperCase().replace(/[^LX0-9]/g, "")).filter((r) => allowed.has(r));
    return ok.length ? [...new Set(ok)] : local.length ? [local[0].ref] : [];
  };

  let questions = out.questions.slice(0, count).map((q) => ({
    mutationType: (q.mutationType || "review").trim().slice(0, 60),
    promptText: studentSafe(q.promptText).slice(0, 700),
    answerKey: studentSafe(q.answerKey).slice(0, 900),
    checkpoints: q.checkpoints.map((c) => studentSafe(c).slice(0, 200)).filter(Boolean).slice(0, 5),
    refs: resolveRefs(q.refs),
  }));
  questions = questions.filter((q) => q.promptText.length >= 5 && q.checkpoints.length > 0);

  if (cycle === 4 && questions.length) {
    const check = await chatJson({
      system:
        "You verify peer-error critique questions. For each item, decide whether the classmate's statement in promptText really contains an error compared with the ideas provided, and whether answerKey states the correction accurately. errorIsReal is true only if both hold.",
      user: JSON.stringify({
        ideas: local.map((l) => ({ ref: l.ref, title: l.node.title, explanation: l.node.summary })),
        items: questions.map((q, index) => ({ index, promptText: q.promptText, answerKey: q.answerKey })),
      }),
      schema: VerifySchema,
      temperature: 0,
    });
    const ok = new Set(check.items.filter((i) => i.errorIsReal).map((i) => i.index));
    const kept = questions.filter((_, i) => ok.has(i));
    if (kept.length < questions.length) warnings.push(`${questions.length - kept.length} peer-error question(s) were dropped because the planted error could not be verified.`);
    questions = kept;
  }

  const blind = new Set(s.blindSpotNodeKeys);
  const saved: MutatedQuestion[] = [];
  for (const q of questions) {
    const localRefs = q.refs.map((r) => local.find((l) => l.ref === r)).filter((x): x is { ref: string; node: NodeRow } => Boolean(x));
    const nodeKeys = localRefs.map((l) => l.node.nodeKey);
    const grounding = q.refs.map((r) => {
      const l = local.find((x) => x.ref === r);
      const c = cross.find((x) => x.ref === r);
      return l ? { ref: r, nodeId: l.node.id, title: l.node.title } : { ref: r, nodeId: c?.node.id, title: c?.node.title, chapter: c?.node.chapterTitle };
    });
    const calibration = nodeKeys.some((k) => blind.has(k));
    const rows = await sql<{ id: string; due_at: Date }[]>`
      INSERT INTO mutated_questions
        (user_id, passage_id, cycle_number, mutation_type, prompt_text, answer_key, checkpoints, node_keys, grounding, calibration_flag)
      VALUES
        (${s.userId}, ${s.paragraphId}, ${cycle}, ${q.mutationType}, ${q.promptText}, ${q.answerKey}, ${json(q.checkpoints)},
         ${textArray(nodeKeys)}, ${json(grounding)}, ${calibration})
      RETURNING id, due_at`;
    await mirrorMutated({ id: rows[0].id, ownerId: s.userId, passageId: s.paragraphId, cycle, prompt: q.promptText, answerKey: q.answerKey, checkpoints: q.checkpoints, nodeKeys }).catch(() => undefined);
    saved.push({
      id: rows[0].id,
      cycleNumber: cycle,
      mutationType: q.mutationType,
      promptText: q.promptText,
      checkpoints: q.checkpoints,
      nodeKeys,
      calibrationFlag: calibration,
      dueAt: new Date(rows[0].due_at).toISOString(),
    });
  }
  if (saved.length === 0) warnings.push("No questions could be generated this time. Try again.");
  return { mutatedQuestions: saved, warnings };
}

/* ------------------------------------------------------------ Node 5 */

async function computeMasteryTelemetry(s: LearningState): Promise<Partial<LearningState>> {
  const metrics = await computeAndPersistTelemetry({
    userId: s.userId,
    passageId: s.paragraphId,
    cycle: s.currentCycle,
    session: s.session,
    scheduleQuestionIds: s.mutatedQuestions.map((q) => q.id),
  });
  const depth = await studentBloomDepth(s.userId);
  // Reflect the new schedule in the returned due dates.
  const ids = s.mutatedQuestions.map((q) => q.id);
  let mutated = s.mutatedQuestions;
  if (ids.length) {
    const rows = await sql<{ id: string; due_at: Date }[]>`SELECT id, due_at FROM mutated_questions WHERE id IN ${sql(ids)}`;
    const due = new Map(rows.map((r) => [r.id, new Date(r.due_at).toISOString()]));
    mutated = s.mutatedQuestions.map((q) => ({ ...q, dueAt: due.get(q.id) ?? q.dueAt }));
  }
  return { masteryMetrics: metrics, mutatedQuestions: mutated, stemChips: stemChipsFor(depth), status: s.mode === "advance" ? "advanced" : "validated" };
}

/* ------------------------------------------------------------ graph */

export function buildLearningGraph() {
  return new StateGraph(GraphState)
    .addNode("extractOrLoadNodes", extractOrLoadNodes)
    .addNode("retrieveSyllabusContext", retrieveSyllabusContext)
    .addNode("evaluateQuestionsAndDiagnose", evaluateQuestionsAndDiagnose)
    .addNode("emitScaffoldingOnly", emitScaffoldingOnly)
    .addNode("generateCycleMutations", generateCycleMutations)
    .addNode("computeMasteryTelemetry", computeMasteryTelemetry)
    .addEdge(START, "extractOrLoadNodes")
    .addEdge("extractOrLoadNodes", "retrieveSyllabusContext")
    .addConditionalEdges("retrieveSyllabusContext", routeAfterRetrieval, {
      evaluateQuestionsAndDiagnose: "evaluateQuestionsAndDiagnose",
      generateCycleMutations: "generateCycleMutations",
    })
    .addConditionalEdges("evaluateQuestionsAndDiagnose", routeByQuality, {
      emitScaffoldingOnly: "emitScaffoldingOnly",
      generateCycleMutations: "generateCycleMutations",
    })
    .addEdge("emitScaffoldingOnly", END)
    .addEdge("generateCycleMutations", "computeMasteryTelemetry")
    .addEdge("computeMasteryTelemetry", END)
    .compile();
}

const g = globalThis as unknown as { __learningGraph?: ReturnType<typeof buildLearningGraph> };
export const learningGraph = () => (g.__learningGraph ??= buildLearningGraph());

export async function runAuthoring(args: { userId: string; passageId: string; questions: StudentQuestionInput[]; delayedMode: boolean; session: SessionInput }) {
  return learningGraph().invoke({
    userId: args.userId,
    paragraphId: args.passageId,
    mode: "author",
    studentQuestions: args.questions,
    delayedMode: args.delayedMode,
    session: args.session,
  });
}

export async function runAdvance(args: { userId: string; passageId: string }) {
  return learningGraph().invoke({ userId: args.userId, paragraphId: args.passageId, mode: "advance" });
}
