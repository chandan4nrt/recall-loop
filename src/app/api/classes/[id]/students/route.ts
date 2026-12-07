import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/api";
import { assertClassOwner } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("teacher");
    const { id } = await ctx.params;
    const studentId = new URL(req.url).searchParams.get("studentId") ?? "";
    if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(studentId).success) throw new HttpError(400, "Invalid id.");
    await assertClassOwner(user.id, id);
    await sql`DELETE FROM class_members WHERE class_id = ${id} AND student_id = ${studentId}`;
    return NextResponse.json({ ok: true });
  });
}
