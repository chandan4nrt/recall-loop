import { NextResponse } from "next/server";
import { canTeacherManagePassage } from "@/lib/access";
import { handle } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Teacher/admin inbox: doubts students chose to share on passages they own or teach. */
export async function GET() {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const rows = await sql<
      { id: string; note: string; status: string; created_at: Date; student: string; paragraph_id: string; passage_id: string; text: string; important: boolean; passage_title: string; chapter_title: string; replies: number; flagged_by: number }[]
    >`SELECT c.id, c.note, c.status, c.created_at, u.display_name AS student, g.id AS paragraph_id, p.id AS passage_id, g.text, g.important,
             coalesce(nullif(p.title, ''), ch.title) AS passage_title, ch.title AS chapter_title,
             (SELECT count(*)::int FROM doubt_replies r WHERE r.confusion_id = c.id) AS replies,
             (SELECT count(DISTINCT x.user_id)::int FROM confusions x WHERE x.paragraph_id = g.id AND x.status = 'open') AS flagged_by
      FROM confusions c JOIN users u ON u.id = c.user_id JOIN paragraphs g ON g.id = c.paragraph_id
      JOIN passages p ON p.id = g.passage_id JOIN chapters ch ON ch.id = p.chapter_id
      WHERE c.shared_with_teacher
      ORDER BY (c.status = 'open') DESC, c.created_at DESC LIMIT 500`;
    const visible = [];
    for (const r of rows) {
      if (user.role === "admin" || (await canTeacherManagePassage(user.id, r.passage_id))) visible.push(r);
    }
    const ids = visible.map((r) => r.id);
    const replies = ids.length
      ? await sql<{ id: string; confusion_id: string; body: string; share_with_class: boolean; author_id: string; created_at: Date }[]>`
          SELECT id, confusion_id, body, share_with_class, author_id, created_at FROM doubt_replies WHERE confusion_id IN ${sql(ids)} ORDER BY created_at`
      : [];
    return NextResponse.json({
      doubts: visible.map((r) => ({
        id: r.id,
        student: r.student,
        note: r.note,
        status: r.status,
        at: new Date(r.created_at).toISOString(),
        paragraph: { id: r.paragraph_id, text: r.text, important: r.important },
        passageTitle: r.passage_title,
        chapterTitle: r.chapter_title,
        flaggedBy: r.flagged_by,
        replies: replies.filter((x) => x.confusion_id === r.id).map((x) => ({ id: x.id, body: x.body, shareWithClass: x.share_with_class, fromTeacher: x.author_id === user.id, at: new Date(x.created_at).toISOString() })),
      })),
    });
  });
}
