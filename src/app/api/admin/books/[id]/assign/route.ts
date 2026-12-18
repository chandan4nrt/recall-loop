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

const AssignBookBody = z.object({ classId: z.string().uuid().nullable() });

/** Set the book's single class assignment, or clear it. */
export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("admin");
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid book id.");
    const p = await parseBody(req, AssignBookBody);
    if (!p.ok) return p.res;

    if (p.data.classId) {
      const cls = await sql<{ id: string }[]>`SELECT id FROM classes WHERE id = ${p.data.classId}`;
      if (!cls[0]) throw new HttpError(404, "Class not found.");
    }

    const previous = await sql.begin(async (tx) => {
      const book = await tx<{ id: string }[]>`SELECT id FROM books WHERE id = ${id} FOR UPDATE`;
      if (!book[0]) throw new HttpError(404, "Book not found.");
      const assigned = await tx<{ class_id: string }[]>`SELECT class_id FROM book_classes WHERE book_id = ${id}`;
      if (!p.data.classId) {
        await tx`DELETE FROM book_classes WHERE book_id = ${id}`;
      } else {
        await tx`DELETE FROM book_classes WHERE book_id = ${id} AND class_id <> ${p.data.classId}`;
        await tx`
          INSERT INTO book_classes (book_id, class_id) VALUES (${id}, ${p.data.classId})
          ON CONFLICT (book_id, class_id) DO NOTHING`;
      }
      return assigned;
    });
    const action = p.data.classId ? "book_assigned" : "book_unassigned";
    const previousClassIds = previous.map((assignment) => assignment.class_id);
    const unchanged = p.data.classId
      ? previousClassIds.length === 1 && previousClassIds[0] === p.data.classId
      : previousClassIds.length === 0;
    if (!unchanged) {
      await audit(user.id, action, id, { fromClassIds: previousClassIds, toClassId: p.data.classId });
    }
    return NextResponse.json({ ok: true });
  });
}
