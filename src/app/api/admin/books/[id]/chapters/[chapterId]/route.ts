import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { paginate } from "@/lib/books";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { audit } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; chapterId: string }> };

async function ids(ctx: Ctx) {
  const { id, chapterId } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(chapterId).success) {
    throw new HttpError(400, "Invalid book or chapter id.");
  }
  return { id, chapterId };
}

export async function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    await requireUser("admin");
    const { id, chapterId } = await ids(ctx);
    const rows = await sql<{
      id: string;
      title: string;
      chapter_number: number;
      chapter_order: number;
      content: string;
    }[]>`
      SELECT c.id, c.title, c.chapter_number, c.chapter_order,
             COALESCE((SELECT string_agg(p.raw_text, E'\n\n' ORDER BY p.section_order)
                         FROM passages p WHERE p.chapter_id = c.id), '') AS content
      FROM chapters c WHERE c.id = ${chapterId} AND c.book_id = ${id}`;
    if (!rows[0]) throw new HttpError(404, "Chapter not found.");
    const chapter = rows[0];
    return NextResponse.json({
      chapter: {
        id: chapter.id,
        title: chapter.title,
        chapterNumber: chapter.chapter_number,
        chapterOrder: chapter.chapter_order,
        content: chapter.content,
      },
    });
  });
}

const PatchBody = z.object({
  title: z.string().trim().min(1).max(120),
  chapterNumber: z.number().int().min(1).max(80),
  chapterOrder: z.number().int().min(1).max(80),
  content: z.string().trim().min(1).max(2_800_000),
});

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { id, chapterId } = await ids(ctx);
    const p = await parseBody(req, PatchBody);
    if (!p.ok) return p.res;

    const pages = paginate(p.data.content);
    if (!pages.length || pages.length > 2000) throw new HttpError(400, "Chapter content must produce between 1 and 2000 pages.");

    await sql.begin(async (tx) => {
      const chapters = await tx<{ owner_id: string; syllabus_scope: string }[]>`
        SELECT owner_id, syllabus_scope FROM chapters WHERE id = ${chapterId} AND book_id = ${id}`;
      const chapter = chapters[0];
      if (!chapter) throw new HttpError(404, "Chapter not found.");

      await tx`
        UPDATE chapters SET title = ${p.data.title}, chapter_number = ${p.data.chapterNumber},
                            chapter_order = ${p.data.chapterOrder}
        WHERE id = ${chapterId} AND book_id = ${id}`;

      const existing = await tx<{ id: string }[]>`
        SELECT id FROM passages WHERE chapter_id = ${chapterId} ORDER BY section_order`;
      for (let i = 0; i < pages.length; i++) {
        if (existing[i]) {
          await tx`
            UPDATE passages SET title = ${`Page ${i + 1}`}, section_order = ${i}, raw_text = ${pages[i]}
            WHERE id = ${existing[i].id}`;
        } else {
          await tx`
            INSERT INTO passages (owner_id, chapter_id, title, section_order, syllabus_scope, raw_text)
            VALUES (${chapter.owner_id}, ${chapterId}, ${`Page ${i + 1}`}, ${i}, ${chapter.syllabus_scope}, ${pages[i]})`;
        }
      }
      if (existing.length > pages.length) {
        await tx`DELETE FROM passages WHERE chapter_id = ${chapterId} AND section_order >= ${pages.length}`;
      }
    });

    await audit(user.id, "book_chapter_updated", chapterId, {
      bookId: id,
      title: p.data.title,
      chapterNumber: p.data.chapterNumber,
      chapterOrder: p.data.chapterOrder,
    });
    return NextResponse.json({ ok: true });
  });
}
