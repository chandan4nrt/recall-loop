import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { assertClassOwner, assertPassageOwner } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { AssignBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const idOf = async (ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid id.");
  return id;
};

export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("teacher");
    const id = await idOf(ctx);
    const p = await parseBody(req, AssignBody);
    if (!p.ok) return p.res;
    await assertClassOwner(user.id, id);
    await assertPassageOwner(user.id, p.data.passageId);
    await sql`INSERT INTO passage_classes (passage_id, class_id) VALUES (${p.data.passageId}, ${id}) ON CONFLICT DO NOTHING`;
    return NextResponse.json({ ok: true }, { status: 201 });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("teacher");
    const id = await idOf(ctx);
    const passageId = new URL(req.url).searchParams.get("passageId") ?? "";
    if (!z.string().uuid().safeParse(passageId).success) throw new HttpError(400, "Invalid passage id.");
    await assertClassOwner(user.id, id);
    await sql`DELETE FROM passage_classes WHERE class_id = ${id} AND passage_id = ${passageId}`;
    return NextResponse.json({ ok: true });
  });
}
