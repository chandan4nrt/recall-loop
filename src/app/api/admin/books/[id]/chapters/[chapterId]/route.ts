import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { paginate } from "@/lib/books";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { clearEnrichmentCooldown, resetParagraphData } from "@/lib/enrichment";
import { htmlToPlainText } from "@/lib/paragraphs";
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
      book_file_id: string | null;
    }[]>`
      SELECT c.id, c.title, c.chapter_number, c.chapter_order, c.book_file_id
      FROM chapters c WHERE c.id = ${chapterId} AND c.book_id = ${id}`;
    if (!rows[0]) throw new HttpError(404, "Chapter not found.");
    const chapter = rows[0];
    const pages = await sql<{ id: string; title: string; section_order: number; raw_text: string }[]>`
      SELECT id, title, section_order, raw_text
      FROM passages WHERE chapter_id = ${chapterId}
      ORDER BY section_order, created_at`;
    const files = await sql<{ id: string; filename: string; mime_type: string }[]>`
      SELECT id, filename, mime_type FROM book_files WHERE book_id = ${id} ORDER BY created_at`;
    return NextResponse.json({
      chapter: {
        id: chapter.id,
        title: chapter.title,
        chapterNumber: chapter.chapter_number,
        chapterOrder: chapter.chapter_order,
        bookFileId: chapter.book_file_id,
        content: pages.map((p) => p.raw_text).join("\n\n"),
        pages: pages.map((p, i) => ({ id: p.id, title: p.title, pageNo: i + 1, text: p.raw_text })),
      },
      files,
    });
  });
}

const PatchBody = z.object({
  title: z.string().trim().min(1).max(120),
  chapterNumber: z.number().int().min(1).max(80),
  chapterOrder: z.number().int().min(1).max(80),
  content: z.string().trim().max(2_800_000).optional(),
  pages: z.array(z.string().max(2_800_000)).min(1).max(2000).optional(),
}).refine((v) => (v.pages && v.pages.some((p) => htmlToPlainText(p).trim().length > 0)) || (v.content && v.content.trim().length > 0), {
  message: "Chapter content is required.",
});

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { id, chapterId } = await ids(ctx);
    const p = await parseBody(req, PatchBody);
    if (!p.ok) return p.res;

    const rawPages = p.data.pages ?? paginate(p.data.content ?? "");
    const pages = rawPages.map((s) => s.trim()).filter((s) => htmlToPlainText(s).trim().length > 0);
    if (!pages.length || pages.length > 2000) throw new HttpError(400, "Chapter content must produce between 1 and 2000 pages.");

    const affectedPassageIds = await sql.begin(async (tx) => {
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
      const ids: string[] = [];
      for (let i = 0; i < pages.length; i++) {
        if (existing[i]) {
          await tx`
            UPDATE passages SET title = ${`Page ${i + 1}`}, section_order = ${i}, raw_text = ${pages[i]}
            WHERE id = ${existing[i].id}`;
          ids.push(existing[i].id);
        } else {
          const inserted = await tx<{ id: string }[]>`
            INSERT INTO passages (owner_id, chapter_id, title, section_order, syllabus_scope, raw_text)
            VALUES (${chapter.owner_id}, ${chapterId}, ${`Page ${i + 1}`}, ${i}, ${chapter.syllabus_scope}, ${pages[i]})
            RETURNING id`;
          ids.push(inserted[0].id);
        }
      }
      if (existing.length > pages.length) {
        const removed = existing.slice(pages.length).map((r) => r.id);
        ids.push(...removed);
        await tx`DELETE FROM passages WHERE id IN ${sql(removed)}`;
      }
      return ids;
    });

    clearEnrichmentCooldown(affectedPassageIds);
    await resetParagraphData(affectedPassageIds);

    await audit(user.id, "book_chapter_updated", chapterId, {
      bookId: id,
      title: p.data.title,
      chapterNumber: p.data.chapterNumber,
      chapterOrder: p.data.chapterOrder,
    });
    return NextResponse.json({ ok: true });
  });
}
