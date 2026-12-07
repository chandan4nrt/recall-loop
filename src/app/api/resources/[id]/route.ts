import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { ResourceStatusBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, ResourceStatusBody);
    if (!p.ok) return p.res;
    const r = await sql<{ id: string }[]>`
      UPDATE resources r SET status = ${p.data.status} FROM passages ps WHERE r.id = ${id} AND ps.id = r.passage_id AND ps.owner_id = ${user.id} RETURNING r.id`;
    if (!r[0]) throw new HttpError(404, "Resource not found.");
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    await sql`DELETE FROM resources r USING passages ps WHERE r.id = ${id} AND ps.id = r.passage_id AND (ps.owner_id = ${user.id} OR r.added_by = ${user.id})`;
    return NextResponse.json({ ok: true });
  });
}
