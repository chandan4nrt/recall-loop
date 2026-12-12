import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { audit } from "@/lib/settings";
import { deleteBookFiles } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const idOf = async (ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid book id.");
  return id;
};

const PatchBody = z.object({
  status: z.enum(["draft", "published"]).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  subject: z.string().trim().min(1).max(120).optional(),
  author: z.string().trim().max(160).optional(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("admin");
    const id = await idOf(ctx);
    const p = await parseBody(req, PatchBody);
    if (!p.ok) return p.res;
    const b = p.data;
    const rows = await sql<{ id: string }[]>`
      UPDATE books SET
        status = COALESCE(${b.status ?? null}, status),
        title = COALESCE(${b.title ?? null}, title),
        subject = COALESCE(${b.subject ?? null}, subject),
        author = COALESCE(${b.author ?? null}, author)
      WHERE id = ${id} RETURNING id`;
    if (!rows[0]) throw new HttpError(404, "Book not found.");
    await audit(user.id, "book_updated", id, b);
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser("admin");
    const id = await idOf(ctx);
    const rows = await sql<{ id: string }[]>`DELETE FROM books WHERE id = ${id} RETURNING id`;
    if (!rows[0]) throw new HttpError(404, "Book not found.");
    await deleteBookFiles(id).catch(() => {});
    await audit(user.id, "book_deleted", id);
    return NextResponse.json({ ok: true });
  });
}
