import { NextResponse } from "next/server";
import { handle, notFound, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createQuestions, maxDifficultyFor, saveQuestions } from "@/lib/bank";
import { sql } from "@/lib/db";
import { ensureParagraphs } from "@/lib/enrichment";
import { HttpError } from "@/lib/errors";
import { isFormat } from "@/lib/grading";
import { ensureNodes } from "@/lib/nodes";
import { embedQuery, findCrossChapterNodes } from "@/lib/rag/retriever";
import { getPassage } from "@/lib/repo";
import { SpiceBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** "Spice it up": a harder twist on an existing question, one level deeper. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, SpiceBody);
    if (!p.ok) return p.res;
    if (rateLimited(`spice:${user.id}`, 8, 60_000)) throw new HttpError(429, "Slow down a little.");
    const fmt = p.data.format.trim().toLowerCase();
    if (!isFormat(fmt) || fmt === "title_recall" || fmt === "rearrange") throw new HttpError(400, "Choose another format for a spiced-up question.");

    const parent = (await sql<{ passage_id: string; prompt: string; difficulty: number }[]>`
      SELECT passage_id, prompt, difficulty FROM question_bank
      WHERE id = ${id} AND (owner_id = ${user.id} OR (source = 'teacher' AND status = 'approved' AND can_view_passage(${user.id}, passage_id)))`)[0];
    if (!parent) return notFound("Question");
    const difficulty = Math.min(5, parent.difficulty + 1);
    if (difficulty > (await maxDifficultyFor(user))) throw new HttpError(403, "That level unlocks as your questions get deeper.");

    const passage = await getPassage(parent.passage_id);
    if (!passage) return notFound("Passage");
    const nodes = await ensureNodes(passage);
    const paragraphs = await ensureParagraphs(passage);
    const cross = p.data.twist === "cross_chapter" ? await findCrossChapterNodes({ userId: user.id, embedding: await embedQuery(parent.prompt), syllabusScope: passage.syllabusScope, chapterId: passage.chapterId, limit: 4 }) : [];
    const made = await createQuestions({ passage, nodes, paragraphs, cross, mix: { [fmt]: 1 }, difficulty, twist: p.data.twist, parentPrompt: parent.prompt });
    const teacher = user.role === "teacher";
    const saved = await saveQuestions({ ownerId: user.id, passageId: passage.id, source: teacher ? "teacher" : "ai", status: teacher ? "draft" : "approved", questions: made.questions, parentId: id });
    if (!saved.saved.length) throw new HttpError(409, saved.skippedDuplicates ? "That twist came out too close to a question you already have. Try another twist." : "The model could not write that twist. Try again.");
    return NextResponse.json({ saved: saved.saved, warnings: made.warnings }, { status: 201 });
  });
}
