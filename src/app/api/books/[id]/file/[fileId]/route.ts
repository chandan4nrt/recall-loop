import { NextResponse } from "next/server";
import { z } from "zod";
import { assertBookAccess } from "@/lib/access";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { readBookFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; fileId: string }> };

/** Streams back the original uploaded file exactly as it was stored. */
export async function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireUser();
    const { id, fileId } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid book id.");
    if (!z.string().uuid().safeParse(fileId).success) throw new HttpError(400, "Invalid file id.");
    await assertBookAccess(user, id);

    const rows = await sql<{ filename: string; mime_type: string; storage_key: string }[]>`
      SELECT filename, mime_type, storage_key FROM book_files WHERE id = ${fileId} AND book_id = ${id}`;
    if (!rows[0]) throw new HttpError(404, "File not found.");

    let bytes: Buffer;
    try {
      bytes = await readBookFile(rows[0].storage_key);
    } catch {
      throw new HttpError(404, "The stored file is missing on disk.");
    }

    const filename = rows[0].filename || "book";
    const ascii = filename.replace(/[^\x20-\x7e]+/g, "_").replace(/["\\]/g, "_");
    const headers = new Headers();
    headers.set("Content-Type", rows[0].mime_type || "application/octet-stream");
    headers.set("Content-Length", String(bytes.length));
    headers.set("Content-Disposition", `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    headers.set("Cache-Control", "private, no-store");

    return new NextResponse(new Uint8Array(bytes), { status: 200, headers });
  });
}
