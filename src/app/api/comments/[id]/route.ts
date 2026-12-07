import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The passage owner can hide or pin any comment. An author can hide their own. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, z.object({ hidden: z.boolean().optional(), pinned: z.boolean().optional() }));
    if (!p.ok) return p.res;
    const r = await sql<{ author_id: string; owner_id: string }[]>`
      SELECT c.author_id, ps.owner_id FROM comments c JOIN paragraphs g ON g.id = c.paragraph_id JOIN passages ps ON ps.id = g.passage_id
      WHERE c.id = ${id} AND can_view_passage(${user.id}, ps.id)`;
    const row = r[0];
    if (!row) throw new HttpError(404, "Comment not found.");
    const owner = row.owner_id === user.id;
    if (!owner && !(row.author_id === user.id && p.data.hidden === true && p.data.pinned === undefined)) throw new HttpError(403, "You cannot change this comment.");
    if (p.data.hidden !== undefined) await sql`UPDATE comments SET hidden = ${p.data.hidden} WHERE id = ${id}`;
    if (p.data.pinned !== undefined) await sql`UPDATE comments SET pinned = ${p.data.pinned} WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  });
}
