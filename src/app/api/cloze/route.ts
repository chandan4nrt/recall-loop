import { NextResponse } from "next/server";
import { z } from "zod";
import { loadParagraph } from "@/lib/access";
import { handle, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { buildCloze } from "@/lib/cloze";
import { getPassage } from "@/lib/repo";
import { termsForPassage } from "@/lib/words";
import { randomBytes } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fill in the blanks from a paragraph. The answers never leave the server. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ paragraphId: z.string().uuid(), level: z.coerce.number().int().min(1).max(3).default(1), seed: z.string().max(40).optional() }));
    if (!q.ok) return q.res;
    const para = await loadParagraph(user.id, q.data.paragraphId);
    const passage = await getPassage(para.passageId);
    const terms = passage ? (await termsForPassage(user.id, passage)).map((t) => t.term) : [];
    const seed = q.data.seed ?? randomBytes(4).toString("hex");
    const level = q.data.level as 1 | 2 | 3;
    const { tokens, blanks } = buildCloze(para.text, terms, level, seed);
    return NextResponse.json({ seed, level, tokens, blanks: blanks.map((b) => ({ id: b.id, length: b.length, firstLetter: level === 1 ? b.firstLetter : null })) });
  });
}
