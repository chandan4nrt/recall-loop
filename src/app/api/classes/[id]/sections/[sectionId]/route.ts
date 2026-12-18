import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/api";
import { assertClassManager } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; sectionId: string }> };
const idsOf = async (ctx: Ctx) => {
  const { id, sectionId } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(sectionId).success) throw new HttpError(400, "Invalid id.");
  return { id, sectionId };
};

export async function DELETE(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const { id, sectionId } = await idsOf(ctx);
    await assertClassManager(user, id);

    const s = await sql<{ class_id: string }[]>`SELECT class_id FROM class_sections WHERE id = ${sectionId}`;
    if (!s[0] || s[0].class_id !== id) throw new HttpError(404, "Section not found.");

    const count = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM class_sections WHERE class_id = ${id}`;
    if ((count[0]?.n ?? 0) <= 1) throw new HttpError(400, "A class needs at least one section.");

    const members = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM class_members WHERE section_id = ${sectionId}`;
    if ((members[0]?.n ?? 0) > 0) throw new HttpError(400, "Move students to another section before deleting this one.");

    await sql`DELETE FROM class_sections WHERE id = ${sectionId}`;
    return NextResponse.json({ ok: true });
  });
}
