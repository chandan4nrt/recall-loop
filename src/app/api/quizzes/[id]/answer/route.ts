import { NextResponse } from "next/server";
import { handle, notFound, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { json, sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { gradeObjective, isSubjective, validateResponse, type Format } from "@/lib/grading";
import { getNodes, getPassage } from "@/lib/repo";
import { QuizAnswerBody } from "@/lib/schemas";
import { gradeSubjective } from "@/lib/quizzes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, QuizAnswerBody);
    if (!p.ok) return p.res;
    const row = (await sql<{ status: string; passage_id: string; item_id: string; format: Format; prompt: string; options: unknown; answer: unknown; rubric: string[]; node_keys: string[] }[]>`
      SELECT z.status, z.passage_id, i.id AS item_id, q.format, q.prompt, q.options, q.answer, q.rubric, q.node_keys
      FROM quizzes z JOIN quiz_items i ON i.quiz_id = z.id JOIN question_bank q ON q.id = i.question_id
      WHERE z.id = ${id} AND z.user_id = ${user.id} AND i.id = ${p.data.itemId}`)[0];
    if (!row) throw new HttpError(404, "Question not found.");
    if (row.status === "done") throw new HttpError(409, "This quiz is already finished.");
    const bad = validateResponse(row.format, row.options, p.data.response);
    if (bad) throw new HttpError(400, bad);

    let score = 0;
    let feedback = "";
    let missed: string[] = [];
    if (isSubjective(row.format)) {
      const passage = await getPassage(row.passage_id);
      if (!passage) return notFound("Passage");
      const ideas = (await getNodes(passage.id)).filter((n) => row.node_keys.includes(n.nodeKey));
      const g = await gradeSubjective({ passage, question: { prompt: row.prompt, answer: row.answer, rubric: row.rubric }, ideas, response: String(p.data.response) });
      score = g.score;
      feedback = g.feedback;
      missed = g.missedIdeas;
    } else {
      const g = gradeObjective(row, p.data.response);
      score = g.score;
      feedback = g.feedback;
    }
    await sql`
      UPDATE quiz_items SET response = ${json(p.data.response)}, answer_mode = ${p.data.answerMode}, score = ${score}, feedback = ${feedback}, missed_ideas = ${json(missed)}, graded = true, latency_ms = ${p.data.latencyMs}, self_confidence = ${p.data.confidence}
      WHERE id = ${row.item_id}`;
    return NextResponse.json({ saved: true });
  });
}
