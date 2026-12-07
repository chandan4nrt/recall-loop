import { NextResponse } from "next/server";
import { z } from "zod";
import { loadParagraph } from "@/lib/access";
import { handle, parseBody, parseQuery, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { CommentBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ paragraphId: z.string().uuid() }));
    if (!q.ok) return q.res;
    const para = await loadParagraph(user.id, q.data.paragraphId);
    const owner = para.ownerId === user.id;
    const rows = await sql<{ id: string; body: string; hidden: boolean; pinned: boolean; created_at: Date; author_id: string; display_name: string; role: string }[]>`
      SELECT c.id, c.body, c.hidden, c.pinned, c.created_at, c.author_id, u.display_name, u.role
      FROM comments c JOIN users u ON u.id = c.author_id WHERE c.paragraph_id = ${para.id} AND (${owner} OR NOT c.hidden OR c.author_id = ${user.id})
      ORDER BY c.pinned DESC, c.created_at`;
    return NextResponse.json({
      canModerate: owner,
      comments: rows.map((r) => ({ id: r.id, body: r.body, hidden: r.hidden, pinned: r.pinned, at: new Date(r.created_at).toISOString(), author: r.display_name, fromTeacher: r.role === "teacher", mine: r.author_id === user.id })),
    });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, CommentBody);
    if (!p.ok) return p.res;
    if (rateLimited(`comment:${user.id}`, 10, 60_000)) throw new HttpError(429, "Slow down a little.");
    const para = await loadParagraph(user.id, p.data.paragraphId);
    const r = await sql<{ id: string }[]>`INSERT INTO comments (paragraph_id, author_id, body) VALUES (${para.id}, ${user.id}, ${p.data.body}) RETURNING id`;
    return NextResponse.json({ id: r[0].id }, { status: 201 });
  });
}
