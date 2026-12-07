import { NextResponse } from "next/server";
import { assertPassageAccess } from "@/lib/access";
import { handle, notFound, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { studentView } from "@/lib/grading";
import { getPassage } from "@/lib/repo";
import { parseRecipe } from "@/lib/quizSelect";
import { buildQuizItems } from "@/lib/quizzes";
import { QuizCreateBody } from "@/lib/schemas";
import { getScheduleConfig } from "@/lib/schedule";
import { z } from "zod";
import { parseQuery } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid().optional() }));
    if (!q.ok) return q.res;
    const rows = await sql<{ id: string; passage_id: string; title: string; kind: string; due_at: Date; status: string; score: number | null; n: number }[]>`
      SELECT z.id, z.passage_id, z.title, z.kind, z.due_at, z.status, z.score, (SELECT count(*)::int FROM quiz_items i WHERE i.quiz_id = z.id) AS n
      FROM quizzes z WHERE z.user_id = ${user.id} AND (${q.data.passageId ?? null}::uuid IS NULL OR z.passage_id = ${q.data.passageId ?? null})
      ORDER BY (z.status = 'done'), z.due_at LIMIT 100`;
    return NextResponse.json({
      quizzes: rows.map((r) => ({ id: r.id, passageId: r.passage_id, title: r.title, kind: r.kind, dueAt: new Date(r.due_at).toISOString(), isDue: new Date(r.due_at).getTime() <= Date.now(), status: r.status, score: r.score, items: r.n })),
    });
  });
}

/** Starts a quiz: either the scheduled one (quizId) or a new practice quiz. Questions come from the bank; missing ones are written on the spot. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, QuizCreateBody);
    if (!p.ok) return p.res;
    await assertPassageAccess(user.id, p.data.passageId);
    const passage = await getPassage(p.data.passageId);
    if (!passage) return notFound("Passage");
    const cfg = await getScheduleConfig(user.id, passage.id);

    let quizId = p.data.quizId;
    if (quizId) {
      const q = await sql<{ status: string; passage_id: string }[]>`SELECT status, passage_id FROM quizzes WHERE id = ${quizId} AND user_id = ${user.id}`;
      if (!q[0] || q[0].passage_id !== passage.id) throw new HttpError(404, "Quiz not found.");
      if (q[0].status === "done") throw new HttpError(409, "This quiz is already finished.");
    } else {
      const r = await sql<{ id: string }[]>`INSERT INTO quizzes (user_id, passage_id, kind, title, status) VALUES (${user.id}, ${passage.id}, 'custom', ${`Practice quiz: ${passage.title || passage.chapterTitle}`}, 'scheduled') RETURNING id`;
      quizId = r[0].id;
    }

    const existing = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM quiz_items WHERE quiz_id = ${quizId}`;
    let warnings: string[] = [];
    if (!existing[0]?.n) {
      const recipe = p.data.recipe ? parseRecipe(p.data.recipe) : cfg.recipe;
      const built = await buildQuizItems({ userId: user.id, passage, recipe });
      warnings = built.warnings;
      if (!built.ids.length) throw new HttpError(409, "No questions are available yet for this passage.", warnings[0]);
      for (let i = 0; i < built.ids.length; i++) await sql`INSERT INTO quiz_items (quiz_id, position, question_id) VALUES (${quizId}, ${i}, ${built.ids[i]})`;
      await sql`UPDATE quizzes SET status = 'ready', recipe = ${sql.json(recipe as never)} WHERE id = ${quizId}`;
    }
    return NextResponse.json({ id: quizId, warnings, cameraRequired: cfg.cameraCheck }, { status: 201 });
  });
}
