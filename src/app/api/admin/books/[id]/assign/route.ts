import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { audit } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const AssignBookBody = z.object({ classId: z.string().uuid(), assigned: z.boolean().default(true) });

/** Assign or unassign a book to a class. */
export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid book id.");
    const p = await parseBody(req, AssignBookBody);
    if (!p.ok) return p.res;

    const book = await sql<{ id: string }[]>`SELECT id FROM books WHERE id = ${id}`;
    if (!book[0]) throw new HttpError(404, "Book not found.");
    const cls = await sql<{ id: string }[]>`SELECT id FROM classes WHERE id = ${p.data.classId}`;
    if (!cls[0]) throw new HttpError(404, "Class not found.");

    if (p.data.assigned) {
      await sql`INSERT INTO book_classes (book_id, class_id) VALUES (${id}, ${p.data.classId}) ON CONFLICT DO NOTHING`;
    } else {
      await sql`DELETE FROM book_classes WHERE book_id = ${id} AND class_id = ${p.data.classId}`;
    }
    await audit(user.id, p.data.assigned ? "book_assigned" : "book_unassigned", id, { classId: p.data.classId });
    return NextResponse.json({ ok: true });
  });
}
