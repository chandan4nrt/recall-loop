import { NextResponse } from "next/server";
import { canTeacherManagePassage } from "@/lib/access";
import { handle, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { ReplyBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Replies in a shared doubt thread: the student who asked, or the teacher who owns the passage. Only teachers can share a reply with the class. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, ReplyBody);
    if (!p.ok) return p.res;
    if (rateLimited(`reply:${user.id}`, 20, 60_000)) throw new HttpError(429, "Slow down a little.");
    const r = await sql<{ user_id: string; passage_id: string; shared: boolean }[]>`
      SELECT c.user_id, ps.id AS passage_id, c.shared_with_teacher AS shared FROM confusions c
      JOIN paragraphs g ON g.id = c.paragraph_id JOIN passages ps ON ps.id = g.passage_id WHERE c.id = ${id}`;
    const row = r[0];
    const isStudent = row?.user_id === user.id;
    const isTeacher = (user.role === "teacher" || user.role === "admin") && Boolean(row) && (user.role === "admin" || (await canTeacherManagePassage(user.id, row!.passage_id)));
    if (!row || !row.shared || (!isStudent && !isTeacher)) throw new HttpError(404, "Doubt not found.");
    const out = await sql<{ id: string }[]>`
      INSERT INTO doubt_replies (confusion_id, author_id, body, share_with_class) VALUES (${id}, ${user.id}, ${p.data.body}, ${isTeacher && p.data.shareWithClass}) RETURNING id`;
    return NextResponse.json({ id: out[0].id }, { status: 201 });
  });
}
