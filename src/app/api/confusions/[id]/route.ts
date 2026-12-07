import { NextResponse } from "next/server";
import { teacherForPassage } from "@/lib/access";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { ConfusionPatchBody } from "@/lib/schemas";
import { tryAward } from "@/lib/streaks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function mine(userId: string, id: string) {
  const r = await sql<{ id: string; passage_id: string; status: string }[]>`
    SELECT c.id, g.passage_id, c.status FROM confusions c JOIN paragraphs g ON g.id = c.paragraph_id WHERE c.id = ${id} AND c.user_id = ${userId}`;
  if (!r[0]) throw new HttpError(404, "Not found.");
  return r[0];
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, ConfusionPatchBody);
    if (!p.ok) return p.res;
    const row = await mine(user.id, id);
    const b = p.data;
    if (b.shared === true && !(await teacherForPassage(user.id, row.passage_id))) throw new HttpError(400, "This passage did not come from a class, so there is no teacher to share it with.");
    if (b.note !== undefined) await sql`UPDATE confusions SET note = ${b.note} WHERE id = ${id}`;
    if (b.shared !== undefined) await sql`UPDATE confusions SET shared_with_teacher = ${b.shared} WHERE id = ${id}`;
    if (b.resolved !== undefined) {
      await sql`UPDATE confusions SET status = ${b.resolved ? "resolved" : "open"}, resolved_at = ${b.resolved ? sql`now()` : null} WHERE id = ${id}`;
      if (b.resolved && row.status !== "resolved") await tryAward(user.id, 5);
    }
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    await mine(user.id, id);
    await sql`DELETE FROM confusions WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  });
}
