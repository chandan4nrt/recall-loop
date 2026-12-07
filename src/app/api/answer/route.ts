import { NextResponse } from "next/server";
import { handle, notFound, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { questionWeight } from "@/lib/coverage";
import { json, sql } from "@/lib/db";
import { paragraphNodeSets } from "@/lib/enrichment";
import { marksFraction } from "@/lib/hints";
import { getPenaltyConfig } from "@/lib/penalties";
import { gradeSubjective } from "@/lib/quizzes";
import { getCurrentCycle, getNodes, getPassage, setCurrentCycle } from "@/lib/repo";
import { nextIntervalDays } from "@/lib/scoring";
import { AnswerBody } from "@/lib/schemas";
import { clearPenaltyIfRevised, tryAward } from "@/lib/streaks";
import { computeAndPersistTelemetry } from "@/lib/telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const PASS_MARK = 0.6;

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, AnswerBody);
    if (!p.ok) return p.res;
    const b = p.data;

    const q = (await sql<{ id: string; passage_id: string; cycle_number: number; prompt_text: string; answer_key: string; checkpoints: string[]; node_keys: string[] }[]>`
      SELECT id, passage_id, cycle_number, prompt_text, answer_key, checkpoints, node_keys FROM mutated_questions WHERE id = ${b.mutatedQuestionId} AND user_id = ${user.id}`)[0];
    if (!q) return notFound("Question");
    const passage = await getPassage(q.passage_id);
    if (!passage) return notFound("Passage");

    // Server-authoritative hint penalty for this attempt.
    let hintLevel = 0;
    if (b.hintSessionId) {
      const h = await sql<{ max: number | null }[]>`SELECT max(level)::int AS max FROM hint_events WHERE session_id = ${b.hintSessionId} AND user_id = ${user.id}`;
      hintLevel = h[0]?.max ?? 0;
    }
    const cfg = await getPenaltyConfig(user.id, q.passage_id);
    const fraction = marksFraction(hintLevel, cfg);

    // The student's answer is untrusted text: it is graded only against the key points, the expected ideas and the passage.
    const ideas = (await getNodes(passage.id)).filter((n) => q.node_keys.includes(n.nodeKey));
    const grade = await gradeSubjective({ passage, question: { prompt: q.prompt_text, answer: q.answer_key, rubric: q.checkpoints }, ideas, response: b.answerText });

    const rows = await sql<{ id: string }[]>`
      INSERT INTO review_events (user_id, mutated_question_id, answer_text, accuracy, marks_fraction, matched_checkpoints, feedback, latency_ms, hint_level, answer_mode)
      VALUES (${user.id}, ${q.id}, ${b.answerText}, ${grade.score}, ${fraction}, ${json(grade.matched)}, ${grade.feedback}, ${b.latencyMs}, ${hintLevel}, ${b.answerMode})
      RETURNING id`;

    const awarded = grade.score * fraction;
    const weight = questionWeight(q.node_keys, await paragraphNodeSets(q.passage_id));
    const metrics = await computeAndPersistTelemetry({ userId: user.id, passageId: q.passage_id, cycle: q.cycle_number });
    const days = nextIntervalDays(q.cycle_number, metrics.composite, awarded);
    await sql`UPDATE mutated_questions SET due_at = now() + (${days} * interval '1 day') WHERE id = ${q.id}`;

    // Cycle completes when every question of the current cycle has a latest awarded score >= PASS_MARK.
    const cycle = await getCurrentCycle(user.id, q.passage_id);
    let cycleCompleted = false;
    let nextCycle = cycle;
    if (q.cycle_number === cycle) {
      const status = await sql<{ done: boolean }[]>`
        SELECT coalesce(bool_and(coalesce(
          (SELECT r.accuracy * r.marks_fraction >= ${PASS_MARK} FROM review_events r WHERE r.mutated_question_id = m.id ORDER BY r.created_at DESC LIMIT 1), false)), false) AS done
        FROM mutated_questions m WHERE m.user_id = ${user.id} AND m.passage_id = ${q.passage_id} AND m.cycle_number = ${cycle}`;
      if (status[0]?.done && cycle < 4) {
        cycleCompleted = true;
        nextCycle = cycle + 1;
        await setCurrentCycle(user.id, q.passage_id, nextCycle);
      } else if (status[0]?.done && cycle === 4) {
        cycleCompleted = true;
        await sql`UPDATE passage_progress SET completed_at = coalesce(completed_at, now()) WHERE user_id = ${user.id} AND passage_id = ${q.passage_id}`;
      }
    }

    const revised = await clearPenaltyIfRevised(user.id, q.passage_id).catch(() => false);
    await tryAward(user.id, 5 + Math.round(10 * awarded));

    return NextResponse.json({
      reviewEventId: rows[0].id,
      score: grade.score,
      marksFraction: fraction,
      awardedScore: awarded,
      matchedCheckpoints: grade.matched,
      missedCheckpoints: grade.missed,
      missedIdeas: grade.missedIdeas,
      weight: weight.weight,
      comprehensive: weight.comprehensive,
      answerMode: b.answerMode,
      feedback: grade.feedback,
      nextReviewInDays: days,
      cycleCompleted,
      nextCycle,
      masteryReady: cycleCompleted && cycle === 4,
      confidenceRestored: revised,
      masteryMetrics: metrics,
    });
  });
}
