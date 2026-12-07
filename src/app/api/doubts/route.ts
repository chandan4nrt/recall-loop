import { NextResponse } from "next/server";
import { z } from "zod";
import { loadParagraph, teacherForPassage } from "@/lib/access";
import { handle, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "See doubts" for one paragraph: my own thread, answers the teacher shared with the class, and linked videos. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ paragraphId: z.string().uuid() }));
    if (!q.ok) return q.res;
    const para = await loadParagraph(user.id, q.data.paragraphId);

    const mine = await sql<{ id: string; note: string; status: string; shared_with_teacher: boolean }[]>`
      SELECT id, note, status, shared_with_teacher FROM confusions WHERE user_id = ${user.id} AND paragraph_id = ${para.id}`;
    const replies = mine[0]
      ? await sql<{ id: string; body: string; author_id: string; created_at: Date; display_name: string }[]>`
          SELECT r.id, r.body, r.author_id, r.created_at, u.display_name FROM doubt_replies r JOIN users u ON u.id = r.author_id
          WHERE r.confusion_id = ${mine[0].id} ORDER BY r.created_at`
      : [];
    const faq = await sql<{ id: string; body: string; created_at: Date }[]>`
      SELECT r.id, r.body, r.created_at FROM doubt_replies r JOIN confusions c ON c.id = r.confusion_id
      WHERE c.paragraph_id = ${para.id} AND r.share_with_class ORDER BY r.created_at`;
    const tags = await sql<{ tag: string }[]>`SELECT tag FROM paragraph_tags WHERE paragraph_id = ${para.id}`;
    const tagList = tags.map((t) => t.tag);
    const resources = await sql<{ id: string; url: string; title: string; start_sec: number | null; end_sec: number | null; text_solution: string; status: string; tag: string | null; mine: boolean }[]>`
      SELECT id, url, title, start_sec, end_sec, text_solution, status, tag, (added_by = ${user.id}) AS mine FROM resources
      WHERE passage_id = ${para.passageId} AND (status = 'approved' OR added_by = ${user.id})
        AND (tag IS NULL OR tag = ANY(${sql.array(tagList, 1009)}))
      ORDER BY created_at`;

    return NextResponse.json({
      teacherAvailable: Boolean(await teacherForPassage(user.id, para.passageId)),
      mine: mine[0] ? { id: mine[0].id, note: mine[0].note, status: mine[0].status, shared: mine[0].shared_with_teacher, replies: replies.map((r) => ({ id: r.id, body: r.body, fromTeacher: r.author_id !== user.id, author: r.author_id === user.id ? "You" : r.display_name, at: new Date(r.created_at).toISOString() })) } : null,
      classFaq: faq.map((f) => ({ id: f.id, body: f.body, at: new Date(f.created_at).toISOString() })),
      resources: resources.map((r) => ({ id: r.id, url: r.url, title: r.title, startSec: r.start_sec, endSec: r.end_sec, textSolution: r.text_solution, status: r.status, tag: r.tag, mine: r.mine })),
    });
  });
}
