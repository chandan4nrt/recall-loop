import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { DictPatchBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, DictPatchBody);
    if (!p.ok) return p.res;
    const b = p.data;
    const r = await sql<{ id: string }[]>`
      UPDATE dictionary_entries SET meaning = coalesce(${b.meaning ?? null}, meaning), own_language_meaning = coalesce(${b.ownLanguageMeaning ?? null}, own_language_meaning), example = coalesce(${b.example ?? null}, example)
      WHERE id = ${id} AND user_id = ${user.id} RETURNING id`;
    if (!r[0]) throw new HttpError(404, "Entry not found.");
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    await sql`DELETE FROM dictionary_entries WHERE id = ${id} AND user_id = ${user.id}`;
    return NextResponse.json({ ok: true });
  });
}
