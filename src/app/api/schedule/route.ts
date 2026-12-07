import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What is coming up: quizzes (day 4 and practice) and practice questions that are due. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const quizzes = await sql<{ id: string; passage_id: string; title: string; due_at: Date; status: string; kind: string }[]>`
      SELECT id, passage_id, title, due_at, status, kind FROM quizzes WHERE user_id = ${user.id} AND status <> 'done' ORDER BY due_at LIMIT 20`;
    const practice = await sql<{ passage_id: string; title: string; due: number }[]>`
      SELECT m.passage_id, coalesce(nullif(p.title, ''), c.title) AS title, count(*)::int AS due
      FROM mutated_questions m JOIN passages p ON p.id = m.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE m.user_id = ${user.id} AND m.due_at <= now() GROUP BY m.passage_id, p.title, c.title ORDER BY due DESC`;
    return NextResponse.json({
      quizzes: quizzes.map((q) => ({ id: q.id, passageId: q.passage_id, title: q.title, kind: q.kind, status: q.status, dueAt: new Date(q.due_at).toISOString(), isDue: new Date(q.due_at).getTime() <= Date.now() })),
      practice: practice.map((p) => ({ passageId: p.passage_id, title: p.title, dueCount: p.due })),
    });
  });
}
