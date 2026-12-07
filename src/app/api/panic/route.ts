import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, notFound, parseQuery } from "@/lib/api";
import { sql } from "@/lib/db";
import { getNodes, getPassage } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everything the blanking-out screen needs. It is small and cacheable so the screen still works offline. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid() }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const passage = await getPassage(q.data.passageId);
    if (!passage) return notFound("Passage");
    const nodes = await getNodes(passage.id);

    const crumbs = await sql<{ id: string; question_text: string; anchor_hook: string | null; visual_skeleton: string | null }[]>`
      SELECT id, question_text, anchor_hook, visual_skeleton FROM student_questions
      WHERE user_id = ${user.id} AND passage_id = ${passage.id} AND (anchor_hook IS NOT NULL OR visual_skeleton IS NOT NULL)
      ORDER BY created_at DESC LIMIT 8`;
    const hints = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM hint_assets WHERE passage_id = ${passage.id}`;

    const first = nodes[0];
    return NextResponse.json({
      passage: { id: passage.id, title: passage.title || passage.chapterTitle },
      breadcrumbs: crumbs.map((c) => ({ id: c.id, question: c.question_text, hook: c.anchor_hook, skeleton: c.visual_skeleton })),
      anchorPrompt: first ? `Start easy: say in one line what "${first.title}" means. Then see what comes next.` : "Start easy: write the first thing you do remember, even a single word.",
      hintsReady: (hints[0]?.n ?? 0) >= 4,
    });
  });
}
