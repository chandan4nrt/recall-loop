import { NextResponse } from "next/server";
import { handle, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/errors";
import { chatJson } from "@/lib/ollama";
import { TranscribeBody, TranscribeSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Paper and pen: a photo of the student's page is read by a vision model. The photo is never stored, only the text is returned. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, TranscribeBody);
    if (!p.ok) return p.res;
    if (rateLimited(`transcribe:${user.id}`, 6, 60_000)) throw new HttpError(429, "Too many photos. Wait a minute.");
    const b64 = p.data.imageDataUrl.slice(p.data.imageDataUrl.indexOf(",") + 1);
    const out = await chatJson({
      model: env.visionModel,
      images: [b64],
      system: "You transcribe handwriting from a photo of a student's answer. Copy exactly what is written, fixing nothing and adding nothing. List any words you could not read in unclear.",
      user: "Transcribe the handwritten answer in this image.",
      schema: TranscribeSchema,
      temperature: 0,
      retries: 1,
    });
    return NextResponse.json({ text: out.text.trim().slice(0, 4000), unclear: out.unclear.slice(0, 20) });
  });
}
