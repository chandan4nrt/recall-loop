import { NextResponse } from "next/server";
import { z } from "zod";
import { loadParagraph } from "@/lib/access";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The passage owner (teacher) can mark a paragraph as important for revision. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, z.object({ important: z.boolean() }));
    if (!p.ok) return p.res;
    const para = await loadParagraph(user.id, id);
    if (para.ownerId !== user.id) throw new HttpError(403, "Only the person who added the passage can do this.");
    await sql`UPDATE paragraphs SET important = ${p.data.important} WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  });
}
