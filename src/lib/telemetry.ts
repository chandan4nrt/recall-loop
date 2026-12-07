import { sql, json } from "./db";
import { questionWeight } from "./coverage";
import { paragraphNodeSets } from "./enrichment";
import { clamp01, compositeMastery, computeCLBS, computeDDTS, computeGLI, nextIntervalDays, weightedMean } from "./scoring";

export type SessionInput = { latencyMs: number; revisions: number; hintsUsed: number };

export type MasteryMetrics = {
  gli: number;
  clbsState: "overloaded" | "optimal" | "underloaded";
  clbsLoad: number;
  ddts: number;
  composite: number;
  components: Record<string, unknown>;
};

const EXPECTED_MS_PER_QUESTION = 45_000;

/** Recomputes GLI, CLBS, DDTS and composite mastery from stored events, then persists a telemetry row. */
export async function computeAndPersistTelemetry(args: {
  userId: string;
  passageId: string;
  cycle: number;
  session?: SessionInput;
  /** Mutated questions whose due_at should be (re)scheduled from the new composite. */
  scheduleQuestionIds?: string[];
}): Promise<MasteryMetrics> {
  const { userId, passageId, cycle } = args;
  const session = args.session ?? { latencyMs: 0, revisions: 0, hintsUsed: 0 };

  const [qs, nodeCount, recon, events, quizEvents, paras, mqKeys] = await Promise.all([
    sql<{ bloom_rank: number; covered_node_keys: string[] }[]>`
      SELECT bloom_rank, covered_node_keys FROM student_questions
      WHERE user_id = ${userId} AND passage_id = ${passageId} AND validated`,
    sql<{ n: number }[]>`SELECT count(*)::int AS n FROM knowledge_nodes WHERE passage_id = ${passageId}`,
    sql<{ fidelity_score: number }[]>`
      SELECT fidelity_score FROM reconstruction_attempts
      WHERE user_id = ${userId} AND passage_id = ${passageId} ORDER BY created_at DESC LIMIT 1`,
    sql<{ mutated_question_id: string; cycle_number: number; accuracy: number; marks_fraction: number; hint_level: number }[]>`
      SELECT r.mutated_question_id, m.cycle_number, r.accuracy, r.marks_fraction, r.hint_level
      FROM review_events r JOIN mutated_questions m ON m.id = r.mutated_question_id
      WHERE r.user_id = ${userId} AND m.passage_id = ${passageId}
      ORDER BY r.created_at ASC`,
    sql<{ score: number; node_keys: string[] }[]>`
      SELECT qi.score, qb.node_keys FROM quiz_items qi JOIN quizzes z ON z.id = qi.quiz_id JOIN question_bank qb ON qb.id = qi.question_id
      WHERE z.user_id = ${userId} AND z.passage_id = ${passageId} AND qi.graded AND z.status = 'done' ORDER BY z.completed_at`,
    paragraphNodeSets(passageId),
    sql<{ id: string; node_keys: string[] }[]>`SELECT id, node_keys FROM mutated_questions WHERE user_id = ${userId} AND passage_id = ${passageId}`,
  ]);
  const keysOf = new Map(mqKeys.map((m) => [m.id, m.node_keys]));
  const weightOf = (keys: string[]) => questionWeight(keys, paras).weight;

  const covered = new Set(qs.flatMap((q) => q.covered_node_keys));
  const total = Math.max(1, nodeCount[0]?.n ?? 1);
  const nodeCoverage = clamp01(covered.size / total);

  const hintFreeRecall = events.length ? events.filter((e) => e.hint_level === 0).length / events.length : null;
  const { gli, components: gliParts } = computeGLI({
    bloomRanks: qs.map((q) => q.bloom_rank),
    bloomWeights: qs.map((q) => weightOf(q.covered_node_keys)),
    nodeCoverage,
    reconstructionFidelity: recon[0]?.fidelity_score ?? null,
    hintFreeRecall,
  });

  const { ddts, components: ddtsParts } = computeDDTS([
    ...events.map((e) => ({ cycle: e.cycle_number, accuracy: clamp01(e.accuracy * e.marks_fraction), weight: weightOf(keysOf.get(e.mutated_question_id) ?? []) })),
    ...quizEvents.map((e) => ({ cycle: 2, accuracy: clamp01(e.score), weight: weightOf(e.node_keys) })),
  ]);

  const recent = events.slice(-10);
  const avgHint = recent.length ? recent.reduce((a, e) => a + e.hint_level, 0) / recent.length / 4 : null;
  const sessionHint = session.hintsUsed ? clamp01(session.hintsUsed / 4) : null;
  const questionCount = Math.max(1, qs.length);
  const clbs = computeCLBS({
    latencyRatio: session.latencyMs ? session.latencyMs / (questionCount * EXPECTED_MS_PER_QUESTION) : 1,
    revisionChurn: session.revisions / questionCount,
    scaffoldDependency: weightedMean([[avgHint, 1], [sessionHint, 1]]) ?? 0,
  });

  const composite = compositeMastery(gli, ddts, clbs.balance);
  const components = { gli: gliParts, ddts: ddtsParts, clbsBalance: clbs.balance };

  await sql`
    INSERT INTO mastery_telemetry (user_id, passage_id, cycle_number, gli, clbs_state, clbs_load, ddts, composite_score, components)
    VALUES (${userId}, ${passageId}, ${cycle}, ${gli}, ${clbs.state}, ${clbs.load}, ${ddts}, ${composite}, ${json(components)})`;

  if (args.scheduleQuestionIds?.length) {
    for (const id of args.scheduleQuestionIds) {
      const q = await sql<{ cycle_number: number }[]>`SELECT cycle_number FROM mutated_questions WHERE id = ${id}`;
      const days = nextIntervalDays(q[0]?.cycle_number ?? cycle, composite);
      await sql`UPDATE mutated_questions SET due_at = now() + (${days} * interval '1 day') WHERE id = ${id}`;
    }
  }

  return { gli, clbsState: clbs.state, clbsLoad: clbs.load, ddts, composite, components };
}
