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

/** The text of one page in a book. */
export async function GET(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid book id.");
    await assertBookAccess(user, id);

    const passageId = new URL(req.url).searchParams.get("passageId") ?? "";
    if (!z.string().uuid().safeParse(passageId).success) throw new HttpError(400, "Invalid page id.");

    const rows = await sql<
      { id: string; title: string; raw_text: string; section_order: number; chapter_title: string; chapter_order: number }[]
    >`
      SELECT p.id, p.title, p.raw_text, p.section_order, c.title AS chapter_title, c.chapter_order
      FROM passages p JOIN chapters c ON c.id = p.chapter_id
      WHERE p.id = ${passageId} AND c.book_id = ${id} AND can_view_passage(${user.id}, p.id)`;
    if (!rows[0]) throw new HttpError(404, "Page not found.");

    const r = rows[0];
    return NextResponse.json({
      page: { id: r.id, title: r.title, text: r.raw_text, chapterTitle: r.chapter_title, chapterOrder: r.chapter_order, pageNo: r.section_order + 1 },
    });
  });
}
