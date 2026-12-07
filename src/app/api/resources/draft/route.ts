import { NextResponse } from "next/server";
import { assertPassageAccess, loadParagraph } from "@/lib/access";
import { handle, notFound, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/lib/errors";
import { studentSafe } from "@/lib/language";
import { chatJson } from "@/lib/ollama";
import { getPassage } from "@/lib/repo";
import { DraftSolutionSchema, ResourceDraftBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** A text solution drafted from the passage (not from the video, which the app cannot watch). Always editable. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, ResourceDraftBody);
    if (!p.ok) return p.res;
    if (rateLimited(`draft:${user.id}`, 8, 60_000)) throw new HttpError(429, "Slow down a little.");
    await assertPassageAccess(user.id, p.data.passageId);
    const passage = await getPassage(p.data.passageId);
    if (!passage) return notFound("Passage");
    const focus = p.data.paragraphId ? (await loadParagraph(user.id, p.data.paragraphId)).text : "";
    const out = await chatJson({
      system: "Write a short step-by-step text explanation of the topic for a student, using only the passage. 4 to 8 short lines. Never mention nodes or ids.",
      user: JSON.stringify({ topic: p.data.topic, focusParagraph: focus, passage: passage.rawText.slice(0, 4000) }),
      schema: DraftSolutionSchema,
      temperature: 0.2,
    });
    return NextResponse.json({ solution: studentSafe(out.solution).slice(0, 2000) });
  });
}
