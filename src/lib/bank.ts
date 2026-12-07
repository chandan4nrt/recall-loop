import { json, sql, textArray, toVector } from "./db";
import { CATEGORY, DEFAULT_MARKS, normalizeQuestion, type Format, type RawQuestion, type StoredQuestion } from "./grading";
import { mentionsInternals, STUDENT_FACING_RULES, studentSafe } from "./language";
import { chatJson, embedTexts } from "./ollama";
import type { RetrievedNode } from "./rag/retriever";
import { studentBloomDepth, type NodeRow, type PassageRow } from "./repo";
import { QuestionGenSchema, VerifyMcqSchema, type BloomLevel } from "./schemas";

export type NewQuestion = StoredQuestion & { bloomLevel: BloomLevel; difficulty: number; nodeKeys: string[]; twist?: string };

/** Students unlock harder questions as their question depth grows; teachers are not limited. */
export async function maxDifficultyFor(user: { id: string; role: string }): Promise<number> {
  if (user.role !== "student") return 5;
  return Math.min(5, Math.max(2, Math.round(await studentBloomDepth(user.id)) + 1));
}

const LLM_FORMATS: Format[] = ["mcq", "true_false", "fill_blank", "match_pairs", "short_answer", "long_answer", "error_spot", "scenario"];

const FORMAT_RULES =
  "Formats: " +
  "mcq = 4 options with exactly one clearly correct answer; the wrong options must be believable mistakes, never silly; correctOption is the 0-based index of the right option. " +
  "true_false = prompt is one statement; set statementIsTrue. " +
  "fill_blank = prompt contains ___ where one key word is missing; acceptedAnswers lists the words that fit. " +
  "match_pairs = 3 to 5 pairs of short items (term and meaning). " +
  "short_answer, long_answer, error_spot, scenario = open questions; give rubric (2 to 4 key points a good answer must contain) and a modelAnswer. " +
  "Always write a one or two sentence explanation. Leave fields that do not apply to a format empty (empty list, empty string, false, 0).";

const DIFFICULTY = "Difficulty 1 = recall, 2 = understand, 3 = apply, 4 = analyse, 5 = evaluate or create.";

export const TWISTS: Record<string, string> = {
  scenario_twist: "Put the same idea in a new situation the student has not seen, and state that situation inside the question.",
  reverse_it: "Reverse the direction of the reasoning: give the effect and ask for the cause, or remove one step and ask what happens.",
  analogy: "Ask the student to explain the idea through an everyday analogy, or to judge whether a given analogy fits.",
  real_world: "Ask how the idea shows up in a real case (health, technology, nature) and describe the case in the question.",
  explain_to_a_child: "Ask the student to explain the idea to a ten-year-old in simple words.",
  spot_the_classmates_error: "Quote a classmate's statement that contains one subtle error and ask the student to find and fix it.",
  cross_chapter: "Combine this idea with an idea from another chapter and name that chapter in the question.",
};

type GenArgs = {
  passage: PassageRow;
  nodes: NodeRow[];
  cross?: RetrievedNode[];
  mix: Partial<Record<Format, number>>;
  difficulty: number;
  twist?: string;
  parentPrompt?: string;
};

const BLOOM_FOR: Record<number, BloomLevel> = { 1: "Remember", 2: "Understand", 3: "Apply", 4: "Analyze", 5: "Evaluate" };

/** Questions the model writes (everything except title and ordering questions, which code builds). */
export async function generateLlmQuestions(a: GenArgs): Promise<{ questions: NewQuestion[]; warnings: string[] }> {
  const request = LLM_FORMATS.map((f) => ({ format: f, count: a.mix[f] ?? 0 })).filter((r) => r.count > 0);
  const warnings: string[] = [];
  if (!request.length) return { questions: [], warnings };
  const total = request.reduce((n, r) => n + r.count, 0);

  const local = a.nodes.map((n, i) => ({ ref: `L${i + 1}`, node: n }));
  const cross = (a.cross ?? []).map((n, i) => ({ ref: `X${i + 1}`, node: n }));

  const out = await chatJson({
    system:
      "You write quiz questions that use ONLY the facts in the ideas provided; never add outside facts. Each question lists in refs the internal ids of the ideas it relies on (bookkeeping, never shown to the student). " +
      FORMAT_RULES + " " + DIFFICULTY + " " + STUDENT_FACING_RULES +
      (a.twist ? ` Twist to apply: ${TWISTS[a.twist]}` : ""),
    user: JSON.stringify(
      {
        ideasFromThisPassage: local.map((l) => ({ ref: l.ref, title: l.node.title, explanation: l.node.summary })),
        ideasFromOtherChapters: cross.map((c) => ({ ref: c.ref, chapterTitle: c.node.chapterTitle, title: c.node.title, explanation: c.node.summary })),
        request,
        difficulty: a.difficulty,
        questionToBuildOn: a.parentPrompt,
      },
      null,
      1,
    ),
    schema: QuestionGenSchema,
    temperature: 0.4,
    soft: (v) => {
      const leaky = v.questions.find((q) => [q.prompt, q.explanation, q.modelAnswer, ...q.options, ...q.rubric].some(mentionsInternals));
      return leaky ? "A question mentions 'source nodes', 'checkpoints' or an id. Rewrite so a student who only read the passage understands it." : null;
    },
  });

  const allowed = new Set([...local.map((l) => l.ref), ...cross.map((c) => c.ref)]);
  const result: NewQuestion[] = [];
  for (const q of out.questions.slice(0, total + 2)) {
    const raw: RawQuestion = {
      format: q.format,
      prompt: studentSafe(q.prompt),
      options: q.options.map((o) => studentSafe(o)),
      correctOption: q.correctOption,
      statementIsTrue: q.statementIsTrue,
      acceptedAnswers: q.acceptedAnswers,
      pairs: q.pairs.map((p) => ({ left: studentSafe(p.left), right: studentSafe(p.right) })),
      rubric: q.rubric.map((r) => studentSafe(r)),
      modelAnswer: studentSafe(q.modelAnswer),
      explanation: studentSafe(q.explanation),
    };
    const n = normalizeQuestion(raw);
    if (!n.ok) {
      warnings.push(`A drafted question was dropped: ${n.error}`);
      continue;
    }
    const refs = q.refs.map((r) => r.trim().toUpperCase().replace(/[^LX0-9]/g, "")).filter((r) => allowed.has(r));
    const keys = refs.map((r) => local.find((l) => l.ref === r)?.node.nodeKey).filter((k): k is string => Boolean(k));
    result.push({ ...n.q, bloomLevel: q.bloomLevel ?? BLOOM_FOR[a.difficulty] ?? "Understand", difficulty: a.difficulty, nodeKeys: keys.length ? keys : local[0] ? [local[0].node.nodeKey] : [], twist: a.twist });
  }

  // Blind check on multiple choice: a second pass answers the question without seeing the key.
  const mcq = result.filter((q) => q.format === "mcq");
  if (mcq.length) {
    const check = await chatJson({
      system:
        "You check multiple-choice questions against the ideas provided. For each item, decide whether exactly one option is correct (singleCorrect) and give the 0-based index of the best option (bestOption).",
      user: JSON.stringify({
        ideas: local.map((l) => ({ title: l.node.title, explanation: l.node.summary })),
        items: mcq.map((q, index) => ({ index, question: q.prompt, options: q.options })),
      }),
      schema: VerifyMcqSchema,
      temperature: 0,
    });
    const bad = new Set<NewQuestion>();
    mcq.forEach((q, i) => {
      const c = check.items.find((x) => x.index === i);
      if (!c || !c.singleCorrect || c.bestOption !== q.answer) bad.add(q);
    });
    if (bad.size) warnings.push(`${bad.size} multiple-choice question(s) were dropped because their answer could not be confirmed.`);
    return { questions: result.filter((q) => !bad.has(q)), warnings };
  }
  return { questions: result, warnings };
}

function sample<T>(xs: T[], n: number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** "Which chapter or section is this from?" questions, built from paragraphs by code. */
export function buildTitleQuestions(passage: PassageRow, paragraphs: { text: string }[], count: number): NewQuestion[] {
  const titles = [passage.chapterTitle, passage.title, [passage.chapterTitle, passage.title].filter(Boolean).join(" ")].filter(Boolean);
  return sample(paragraphs, count).flatMap((p) => {
    const snippet = p.text.length > 220 ? `${p.text.slice(0, 220).replace(/\s+\S*$/, "")}…` : p.text;
    const n = normalizeQuestion({ format: "title_recall", prompt: `Which chapter and section does this passage come from?\n\n“${snippet}”`, acceptedAnswers: titles });
    return n.ok ? [{ ...n.q, bloomLevel: "Remember" as BloomLevel, difficulty: 1, nodeKeys: [] }] : [];
  });
}

/** "Put these ideas in order" questions, built from the ideas in passage order. */
export function buildRearrangeQuestions(passage: PassageRow, nodes: NodeRow[], count: number): NewQuestion[] {
  if (nodes.length < 3) return [];
  const size = Math.min(5, nodes.length);
  const out: NewQuestion[] = [];
  for (let k = 0; k < count; k++) {
    const start = nodes.length === size ? 0 : (k * 2) % (nodes.length - size + 1);
    const win = nodes.slice(start, start + size);
    const n = normalizeQuestion({ format: "rearrange", prompt: `Put these ideas from “${passage.chapterTitle}” in the order the passage builds them.`, items: win.map((w) => w.title) });
    if (n.ok) out.push({ ...n.q, bloomLevel: "Understand", difficulty: 2, nodeKeys: win.map((w) => w.nodeKey) });
  }
  return out;
}

export async function createQuestions(a: GenArgs & { paragraphs: { text: string }[] }): Promise<{ questions: NewQuestion[]; warnings: string[] }> {
  const llm = await generateLlmQuestions(a);
  return {
    questions: [...llm.questions, ...buildTitleQuestions(a.passage, a.paragraphs, a.mix.title_recall ?? 0), ...buildRearrangeQuestions(a.passage, a.nodes, a.mix.rearrange ?? 0)],
    warnings: llm.warnings,
  };
}

export type SavedQuestion = { id: string; format: Format; prompt: string };

/** Saves questions, skipping near-duplicates of questions already in the bank for this passage. */
export async function saveQuestions(args: {
  ownerId: string;
  passageId: string;
  source: "student" | "ai" | "teacher";
  status: "draft" | "approved";
  questions: NewQuestion[];
  parentId?: string;
}): Promise<{ saved: SavedQuestion[]; skippedDuplicates: number }> {
  if (!args.questions.length) return { saved: [], skippedDuplicates: 0 };
  const vecs = await embedTexts(args.questions.map((q) => q.prompt), "document");
  const saved: SavedQuestion[] = [];
  let skipped = 0;
  for (let i = 0; i < args.questions.length; i++) {
    const q = args.questions[i];
    const vec = toVector(vecs[i]);
    const dup = await sql<{ d: number }[]>`
      SELECT (embedding <=> ${vec}::vector)::float AS d FROM question_bank
      WHERE passage_id = ${args.passageId} AND embedding IS NOT NULL AND status <> 'retired' AND (owner_id = ${args.ownerId} OR status = 'approved')
      ORDER BY embedding <=> ${vec}::vector LIMIT 1`;
    if (dup[0] && dup[0].d < 0.06) {
      skipped++;
      continue;
    }
    const r = await sql<{ id: string }[]>`
      INSERT INTO question_bank (owner_id, passage_id, source, format, bloom_level, difficulty, twist, prompt, options, answer, rubric, explanation, marks, node_keys, status, parent_id, embedding)
      VALUES (${args.ownerId}, ${args.passageId}, ${args.source}, ${q.format}, ${q.bloomLevel}, ${q.difficulty}, ${q.twist ?? null}, ${q.prompt},
              ${q.options === null || q.options === undefined ? null : json(q.options)}, ${json(q.answer)}, ${json(q.rubric)}, ${q.explanation}, ${q.marks ?? DEFAULT_MARKS[q.format]},
              ${textArray(q.nodeKeys)}, ${args.status}, ${args.parentId ?? null}, ${vec}::vector)
      RETURNING id`;
    saved.push({ id: r[0].id, format: q.format, prompt: q.prompt });
  }
  return { saved, skippedDuplicates: skipped };
}

/** Cycle practice questions are also kept in the bank so quizzes can reuse them. */
export async function mirrorMutated(row: { id: string; ownerId: string; passageId: string; cycle: number; prompt: string; answerKey: string; checkpoints: string[]; nodeKeys: string[] }) {
  const difficulty = row.cycle <= 1 ? 2 : row.cycle === 2 ? 3 : 4;
  await sql`
    INSERT INTO question_bank (owner_id, passage_id, source, format, bloom_level, difficulty, prompt, answer, rubric, marks, node_keys, status, legacy_mutated_id)
    VALUES (${row.ownerId}, ${row.passageId}, 'ai', 'short_answer', ${row.cycle >= 3 ? "Analyze" : "Understand"}, ${difficulty}, ${row.prompt}, ${json(row.answerKey)}, ${json(row.checkpoints)}, 2, ${textArray(row.nodeKeys)}, 'approved', ${row.id})
    ON CONFLICT (legacy_mutated_id) DO NOTHING`;
}

export const CATEGORY_OF = CATEGORY;
