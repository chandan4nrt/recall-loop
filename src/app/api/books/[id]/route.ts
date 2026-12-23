import { NextResponse } from "next/server";
import { z } from "zod";
import { assertBookAccess } from "@/lib/access";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Book table of contents: chapters and their pages (no page text here). */
export async function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid book id.");
    await assertBookAccess(user, id);

    const book = await sql<{ id: string; title: string; subject: string; author: string; status: string }[]>`
      SELECT id, title, subject, author, status FROM books WHERE id = ${id}`;
    if (!book[0]) throw new HttpError(404, "Book not found.");

    const chapters = await sql<
      { id: string; title: string; chapter_number: number; chapter_order: number; book_file_id: string | null; pages: { passageId: string; title: string; pageNo: number }[] | null }[]
    >`
      SELECT c.id, c.title, c.chapter_number, c.chapter_order, c.book_file_id,
             (SELECT json_agg(json_build_object('passageId', p.id, 'title', p.title, 'pageNo', p.section_order) ORDER BY p.section_order)
                FROM passages p WHERE p.chapter_id = c.id) AS pages
      FROM chapters c WHERE c.book_id = ${id} ORDER BY c.chapter_number, c.chapter_order, c.created_at`;

    let page = 1;
    const toc = chapters.map((c) => ({
      id: c.id,
      title: c.title,
      chapterNumber: c.chapter_number,
      chapterOrder: c.chapter_order,
      bookFileId: c.book_file_id,
      pages: (c.pages ?? []).map((p) => ({ ...p, page: page++ })),
    }));

    const assigned = await sql<{ id: string; name: string }[]>`
      SELECT cl.id, cl.name FROM book_classes bc JOIN classes cl ON cl.id = bc.class_id
      WHERE bc.book_id = ${id} ORDER BY cl.name`;

    const files = await sql<{ id: string; filename: string; mime_type: string; size_bytes: number }[]>`
      SELECT id, filename, mime_type, size_bytes::int AS size_bytes FROM book_files WHERE book_id = ${id} ORDER BY created_at`;

    return NextResponse.json({
      book: book[0],
      chapters: toc,
      files,
      assignedClassIds: assigned.map((a) => a.id),
      classes: assigned,
      totalPages: page - 1,
      canManage: user.role === "admin",
    });
  });
}
