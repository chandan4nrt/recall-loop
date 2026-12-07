import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { BankPatchBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Approve a draft or retire a question. Only the owner can. A teacher's approved question becomes visible to the class. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, BankPatchBody);
    if (!p.ok) return p.res;
    const r = await sql<{ id: string }[]>`UPDATE question_bank SET status = ${p.data.status} WHERE id = ${id} AND owner_id = ${user.id} RETURNING id`;
    if (!r[0]) throw new HttpError(404, "Question not found.");
    return NextResponse.json({ ok: true });
  });
}
