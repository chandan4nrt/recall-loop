import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { IntegrityBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Integrity events from the quiz screen: only the kind of event and its time are stored, never video or images.
 * The checks run in the student's browser. The teacher sees counts for review; nothing is penalised automatically.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("student");
    const { id } = await ctx.params;
    const p = await parseBody(req, IntegrityBody);
    if (!p.ok) return p.res;
    const z = (await sql<{ status: string }[]>`SELECT status FROM quizzes WHERE id = ${id} AND user_id = ${user.id}`)[0];
    if (!z || z.status !== "ready") throw new HttpError(404, "Quiz not found.");
    const n = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM quiz_integrity_events WHERE quiz_id = ${id}`;
    if ((n[0]?.n ?? 0) >= 200) return NextResponse.json({ ok: true, capped: true });
    await sql`INSERT INTO quiz_integrity_events (quiz_id, user_id, kind) VALUES (${id}, ${user.id}, ${p.data.kind})`;
    return NextResponse.json({ ok: true });
  });
}
