import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, notFound } from "@/lib/api";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { getPassage } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id." }, { status: 400 });
    await assertPassageAccess(user.id, id);
    const p = await getPassage(id);
    if (!p) return notFound("Passage");
    return NextResponse.json({ passage: { id: p.id, title: p.title, chapterTitle: p.chapterTitle, rawText: p.rawText } });
  });
}
