import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { questionWeight } from "@/lib/coverage";
import { paragraphNodeSets } from "@/lib/enrichment";
import { HttpError } from "@/lib/errors";
import { getCurrentCycle } from "@/lib/repo";
import { tryAward } from "@/lib/streaks";
import { computeAndPersistTelemetry } from "@/lib/telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Finishes a quiz. A question that covers every point of a paragraph counts the most, so it carries the most weight in the score. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const z = (await sql<{ passage_id: string; status: string }[]>`SELECT passage_id, status FROM quizzes WHERE id = ${id} AND user_id = ${user.id}`)[0];
    if (!z) throw new HttpError(404, "Quiz not found.");
    if (z.status === "done") throw new HttpError(409, "This quiz is already finished.");

    const items = await sql<{ item_id: string; question_id: string; score: number | null; marks: number; node_keys: string[]; missed_ideas: string[] }[]>`
      SELECT i.id AS item_id, i.question_id, i.score, q.marks, q.node_keys, i.missed_ideas FROM quiz_items i JOIN question_bank q ON q.id = i.question_id WHERE i.quiz_id = ${id}`;
    const paras = await paragraphNodeSets(z.passage_id);
    let num = 0;
    let den = 0;
    const comprehensive: string[] = [];
    for (const it of items) {
      const w = questionWeight(it.node_keys, paras);
      if (w.comprehensive) comprehensive.push(it.question_id);
      num += (it.score ?? 0) * it.marks * w.weight;
      den += it.marks * w.weight;
    }
    const score = den ? num / den : 0;
    await sql`UPDATE quizzes SET status = 'done', score = ${score}, completed_at = now() WHERE id = ${id}`;
    for (const it of items) await sql`UPDATE question_bank SET times_asked = times_asked + 1, score_sum = score_sum + ${it.score ?? 0} WHERE id = ${it.question_id}`;

    const missedIdeas = [...new Set(items.flatMap((i) => i.missed_ideas))];
    const cycle = await getCurrentCycle(user.id, z.passage_id);
    const metrics = await computeAndPersistTelemetry({ userId: user.id, passageId: z.passage_id, cycle });
    await tryAward(user.id, 20 + Math.round(20 * score));
    return NextResponse.json({ score, comprehensiveQuestions: comprehensive.length, missedIdeas, needsRevision: score < 0.6, masteryMetrics: metrics });
  });
}
