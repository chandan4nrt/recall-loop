import { NextResponse } from "next/server";
import { loadParagraph } from "@/lib/access";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { buildCloze } from "@/lib/cloze";
import { fuzzyEqual } from "@/lib/grading";
import { getPassage } from "@/lib/repo";
import { ClozeCheckBody } from "@/lib/schemas";
import { tryAward } from "@/lib/streaks";
import { termsForPassage } from "@/lib/words";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, ClozeCheckBody);
    if (!p.ok) return p.res;
    const para = await loadParagraph(user.id, p.data.paragraphId);
    const passage = await getPassage(para.passageId);
    const terms = passage ? (await termsForPassage(user.id, passage)).map((t) => t.term) : [];
    const { blanks } = buildCloze(para.text, terms, p.data.level as 1 | 2 | 3, p.data.seed);
    const results = blanks.map((b) => ({ id: b.id, answer: b.answer, typed: p.data.answers[String(b.id)] ?? "", correct: fuzzyEqual(b.answer, p.data.answers[String(b.id)] ?? "") }));
    const correct = results.filter((r) => r.correct).length;
    await tryAward(user.id, 5 + 2 * correct);
    return NextResponse.json({ results, correct, total: results.length });
  });
}
