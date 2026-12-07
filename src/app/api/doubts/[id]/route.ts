import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The teacher who owns the passage can mark a shared doubt resolved. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("teacher");
    const { id } = await ctx.params;
    const p = await parseBody(req, z.object({ resolved: z.boolean() }));
    if (!p.ok) return p.res;
    const r = await sql<{ id: string }[]>`
      UPDATE confusions c SET status = ${p.data.resolved ? "resolved" : "open"}, resolved_at = ${p.data.resolved ? sql`now()` : null}
      FROM paragraphs g JOIN passages ps ON ps.id = g.passage_id
      WHERE c.id = ${id} AND g.id = c.paragraph_id AND ps.owner_id = ${user.id} AND c.shared_with_teacher RETURNING c.id`;
    if (!r[0]) throw new HttpError(404, "Doubt not found.");
    return NextResponse.json({ ok: true });
  });
}
