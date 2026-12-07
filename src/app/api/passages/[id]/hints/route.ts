import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/api";
import { assertPassageOwner } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/lib/errors";
import { ensureHintAssets, ensureNodes } from "@/lib/nodes";
import { getPassage } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Builds (or finishes building) the hint ladder for a passage the caller owns. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid id.");
    await assertPassageOwner(user.id, id);
    const passage = await getPassage(id);
    if (!passage) throw new HttpError(404, "Passage not found.");
    const nodes = await ensureNodes(passage);
    await ensureHintAssets(passage, nodes);
    return NextResponse.json({ ok: true });
  });
}
