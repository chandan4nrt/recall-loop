import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { handle, parseBody, parseQuery, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { normTag } from "@/lib/paragraphs";
import { ResourceBody } from "@/lib/schemas";
import { safeUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid() }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const owner = (await sql<{ ok: boolean }[]>`SELECT owner_id = ${user.id} AS ok FROM passages WHERE id = ${q.data.passageId}`)[0]?.ok ?? false;
    const rows = await sql<{ id: string; url: string; title: string; start_sec: number | null; end_sec: number | null; text_solution: string; status: string; tag: string | null; added_by: string; by: string }[]>`
      SELECT r.id, r.url, r.title, r.start_sec, r.end_sec, r.text_solution, r.status, r.tag, r.added_by, u.display_name AS by
      FROM resources r JOIN users u ON u.id = r.added_by
      WHERE r.passage_id = ${q.data.passageId} AND (r.status = 'approved' OR r.added_by = ${user.id} OR (${owner} AND r.status = 'pending'))
      ORDER BY r.created_at DESC`;
    return NextResponse.json({
      canReview: owner,
      resources: rows.map((r) => ({ id: r.id, url: r.url, title: r.title, startSec: r.start_sec, endSec: r.end_sec, textSolution: r.text_solution, status: r.status, tag: r.tag, addedBy: r.by, mine: r.added_by === user.id })),
    });
  });
}

/** The passage owner's links are approved at once; everyone else's wait for review. Only links are stored. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, ResourceBody);
    if (!p.ok) return p.res;
    if (rateLimited(`resource:${user.id}`, 10, 60_000)) throw new HttpError(429, "Slow down a little.");
    await assertPassageAccess(user.id, p.data.passageId);
    const url = safeUrl(p.data.url);
    if (!url) throw new HttpError(400, "Use a normal https:// link to a public website.");
    if (p.data.startSec !== undefined && p.data.endSec !== undefined && p.data.endSec <= p.data.startSec) throw new HttpError(400, "The end time must be after the start time.");
    const owner = (await sql<{ ok: boolean }[]>`SELECT owner_id = ${user.id} AS ok FROM passages WHERE id = ${p.data.passageId}`)[0]?.ok ?? false;
    const r = await sql<{ id: string }[]>`
      INSERT INTO resources (added_by, passage_id, tag, url, title, start_sec, end_sec, text_solution, status)
      VALUES (${user.id}, ${p.data.passageId}, ${p.data.tag ? normTag(p.data.tag) : null}, ${url}, ${p.data.title}, ${p.data.startSec ?? null}, ${p.data.endSec ?? null}, ${p.data.textSolution}, ${owner ? "approved" : "pending"})
      RETURNING id`;
    return NextResponse.json({ id: r[0].id, status: owner ? "approved" : "pending" }, { status: 201 });
  });
}
