import { NextResponse } from "next/server";
import { loadParagraph } from "@/lib/access";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { normTag } from "@/lib/paragraphs";
import { TagBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const p = await parseBody(req, TagBody);
    if (!p.ok) return p.res;
    await loadParagraph(user.id, id);
    const tag = normTag(p.data.tag);
    if (tag.length < 2) throw new HttpError(400, "That tag is too short.");
    const n = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM paragraph_tags WHERE paragraph_id = ${id}`;
    if ((n[0]?.n ?? 0) >= 12) throw new HttpError(400, "This paragraph already has 12 tags.");
    await sql`INSERT INTO paragraph_tags (paragraph_id, tag, source, added_by) VALUES (${id}, ${tag}, ${user.role === "teacher" ? "teacher" : "student"}, ${user.id}) ON CONFLICT DO NOTHING`;
    return NextResponse.json({ tag }, { status: 201 });
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    const { id } = await ctx.params;
    const para = await loadParagraph(user.id, id);
    const tag = normTag(new URL(req.url).searchParams.get("tag") ?? "");
    const row = await sql<{ added_by: string | null }[]>`SELECT added_by FROM paragraph_tags WHERE paragraph_id = ${id} AND tag = ${tag}`;
    if (!row[0]) throw new HttpError(404, "Tag not found.");
    if (row[0].added_by !== user.id && para.ownerId !== user.id) throw new HttpError(403, "You can only remove tags you added.");
    await sql`DELETE FROM paragraph_tags WHERE paragraph_id = ${id} AND tag = ${tag}`;
    return NextResponse.json({ ok: true });
  });
}
