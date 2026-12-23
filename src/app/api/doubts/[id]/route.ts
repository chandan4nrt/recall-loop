import { NextResponse } from "next/server";
import { z } from "zod";
import { canTeacherManagePassage } from "@/lib/access";
import { handle, parseBody } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A teacher/admin who can manage the passage can mark a shared doubt resolved. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const { id } = await ctx.params;
    const p = await parseBody(req, z.object({ resolved: z.boolean() }));
    if (!p.ok) return p.res;
    const row = await sql<{ passage_id: string }[]>`
      SELECT ps.id AS passage_id FROM confusions c JOIN paragraphs g ON g.id = c.paragraph_id
      JOIN passages ps ON ps.id = g.passage_id WHERE c.id = ${id} AND c.shared_with_teacher`;
    if (!row[0] || (user.role !== "admin" && !(await canTeacherManagePassage(user.id, row[0].passage_id)))) throw new HttpError(404, "Doubt not found.");
    await sql`UPDATE confusions SET status = ${p.data.resolved ? "resolved" : "open"}, resolved_at = ${p.data.resolved ? sql`now()` : null} WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  });
}
