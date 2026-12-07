import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { FlagBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Report a confusing or wrong question. Three reports send an AI question back to draft for review. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, FlagBody);
    if (!p.ok) return p.res;
    const r = await sql<{ id: string }[]>`
      UPDATE question_bank SET flags = flags + 1, status = CASE WHEN flags + 1 >= 3 AND source <> 'student' AND status = 'approved' THEN 'draft' ELSE status END
      WHERE id = ${id} AND (owner_id = ${user.id} OR (source = 'teacher' AND can_view_passage(${user.id}, passage_id))) RETURNING id`;
    if (!r[0]) throw new HttpError(404, "Question not found.");
    return NextResponse.json({ ok: true });
  });
}
