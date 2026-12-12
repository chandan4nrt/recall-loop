import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { chatJson } from "@/lib/ollama";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MeaningBody = z.object({
  text: z.string().trim().min(1).max(600),
  title: z.string().trim().max(200).optional(),
  subject: z.string().trim().max(120).optional(),
  lang: z.enum(["hindi", "english"]).default("english"),
});

const MeaningOut = z.object({
  kind: z.enum(["word", "phrase", "sentence"]),
  meaning: z.string().min(1),
});

/** Explains a selected word, phrase or sentence from a book in plain language. */
export async function POST(req: Request) {
  return handle(async () => {
    await requireUser();
    const p = await parseBody(req, MeaningBody);
    if (!p.ok) return p.res;
    const { text, title, subject, lang } = p.data;

    const where = [title && `Book: ${title}`, subject && `Subject: ${subject}`].filter(Boolean).join("\n");

    const langInstruction =
      lang === "hindi"
        ? "Respond entirely in Hindi (हिंदी). Use simple, school-student-friendly Hindi. If you include an example sentence, write it in Hindi too."
        : "Respond entirely in English. Use simple, school-student-friendly English.";

    const out = await chatJson({
      system:
        "You are a patient tutor helping a school student understand their textbook. " +
        "Explain the selected text in plain, simple language suited to the reader. " +
        "If it is a single word, give its meaning as used here and one short example sentence. " +
        "If it is a phrase or sentence, explain what it means and why it matters here. " +
        "Keep it concise (under 90 words), accurate, and free of jargon. Also say whether it is a word, phrase or sentence. " +
        langInstruction,
      user: `${where ? where + "\n" : ""}Selected text: "${text}"`,
      schema: MeaningOut,
      temperature: 0.2,
    });

    return NextResponse.json({ kind: out.kind, meaning: out.meaning.trim() });
  });
}
