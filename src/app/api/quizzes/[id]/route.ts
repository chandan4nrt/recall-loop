import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { revealAnswer, studentView, type Format } from "@/lib/grading";
import { getScheduleConfig } from "@/lib/schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Item = { id: string; position: number; response: unknown; graded: boolean; score: number | null; feedback: string; missed_ideas: string[]; self_confidence: "low" | "medium" | "high"; q_id: string; format: Format; prompt: string; options: unknown; answer: unknown; rubric: string[]; explanation: string; marks: number };

/** One quiz. Answers and explanations are included only after the quiz is finished. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const z = (await sql<{ id: string; passage_id: string; title: string; status: string; score: number | null; kind: string }[]>`SELECT id, passage_id, title, status, score, kind FROM quizzes WHERE id = ${id} AND user_id = ${user.id}`)[0];
    if (!z) throw new HttpError(404, "Quiz not found.");
    const items = await sql<Item[]>`
      SELECT i.id, i.position, i.response, i.graded, i.score, i.feedback, i.missed_ideas, i.self_confidence, q.id AS q_id, q.format, q.prompt, q.options, q.answer, q.rubric, q.explanation, q.marks
      FROM quiz_items i JOIN question_bank q ON q.id = i.question_id WHERE i.quiz_id = ${id} ORDER BY i.position`;
    const done = z.status === "done";
    const cfg = await getScheduleConfig(user.id, z.passage_id);
    return NextResponse.json({
      id: z.id,
      title: z.title,
      status: z.status,
      score: z.score,
      passageId: z.passage_id,
      cameraRequired: cfg.cameraCheck && !done,
      items: items.map((i) => ({
        itemId: i.id,
        ...studentView({ id: i.q_id, format: i.format, prompt: i.prompt, options: i.options, marks: i.marks }),
        answered: i.response !== null,
        response: i.response,
        selfConfidence: i.self_confidence,
        ...(done ? { score: i.score, feedback: i.feedback, missedIdeas: i.missed_ideas, correct: revealAnswer({ format: i.format, options: i.options, answer: i.answer }), explanation: i.explanation, rubric: i.rubric } : {}),
      })),
    });
  });
}
