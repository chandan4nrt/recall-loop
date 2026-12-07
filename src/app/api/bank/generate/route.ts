import { NextResponse } from "next/server";
import { assertPassageAccess } from "@/lib/access";
import { handle, notFound, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createQuestions, maxDifficultyFor, saveQuestions } from "@/lib/bank";
import { ensureParagraphs } from "@/lib/enrichment";
import { HttpError } from "@/lib/errors";
import { isFormat, type Format } from "@/lib/grading";
import { ensureNodes } from "@/lib/nodes";
import { getPassage } from "@/lib/repo";
import { BankGenerateBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Writes a batch of questions from a passage. Students get approved questions for themselves; a teacher's batch starts as drafts to review. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, BankGenerateBody);
    if (!p.ok) return p.res;
    if (rateLimited(`bankgen:${user.id}`, 6, 60_000)) throw new HttpError(429, "Slow down a little.");
    await assertPassageAccess(user.id, p.data.passageId);
    const passage = await getPassage(p.data.passageId);
    if (!passage) return notFound("Passage");

    const mix: Partial<Record<Format, number>> = {};
    let total = 0;
    for (const [k, v] of Object.entries(p.data.mix)) {
      if (!isFormat(k)) throw new HttpError(400, `Unknown format "${k}".`);
      if (v > 0) {
        mix[k] = v;
        total += v;
      }
    }
    if (total < 1 || total > 10) throw new HttpError(400, "Ask for between 1 and 10 questions.");
    if (p.data.difficulty > (await maxDifficultyFor(user))) throw new HttpError(403, "That level unlocks as your questions get deeper.");

    const nodes = await ensureNodes(passage);
    const paragraphs = await ensureParagraphs(passage);
    const made = await createQuestions({ passage, nodes, paragraphs, mix, difficulty: p.data.difficulty });
    const teacher = user.role === "teacher";
    const saved = await saveQuestions({ ownerId: user.id, passageId: passage.id, source: teacher ? "teacher" : "ai", status: teacher ? "draft" : "approved", questions: made.questions });
    return NextResponse.json({ saved: saved.saved, skippedDuplicates: saved.skippedDuplicates, warnings: made.warnings, status: teacher ? "draft" : "approved" }, { status: 201 });
  });
}
