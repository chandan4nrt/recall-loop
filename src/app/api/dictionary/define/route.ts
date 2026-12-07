import { NextResponse } from "next/server";
import { assertPassageAccess, loadParagraph } from "@/lib/access";
import { handle, notFound, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/lib/errors";
import { studentSafe } from "@/lib/language";
import { chatJson } from "@/lib/ollama";
import { getPassage } from "@/lib/repo";
import { DefineBody, DefineSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** "Explain in context": a suggested meaning from the local model. Nothing is saved until the student saves it. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, DefineBody);
    if (!p.ok) return p.res;
    if (rateLimited(`define:${user.id}`, 20, 60_000)) throw new HttpError(429, "Slow down a little.");
    await assertPassageAccess(user.id, p.data.passageId);
    const passage = await getPassage(p.data.passageId);
    if (!passage) return notFound("Passage");
    const context = p.data.paragraphId ? (await loadParagraph(user.id, p.data.paragraphId)).text : passage.rawText.slice(0, 800);
    const out = await chatJson({
      system: "Explain a word for a student in one plain sentence, the way the passage uses it, then give one short example sentence. Do not mention the passage, nodes or ids.",
      user: JSON.stringify({ word: p.data.word, sentenceContext: context }),
      schema: DefineSchema,
      temperature: 0,
    });
    return NextResponse.json({ meaning: studentSafe(out.meaning).slice(0, 300), example: studentSafe(out.example).slice(0, 200) });
  });
}
