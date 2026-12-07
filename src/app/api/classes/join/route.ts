import { NextResponse } from "next/server";
import { handle, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { JoinClassBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser("student");
    if (rateLimited(`join:${user.id}`, 10, 60_000)) throw new HttpError(429, "Too many tries. Wait a minute.");
    const p = await parseBody(req, JoinClassBody);
    if (!p.ok) return p.res;
    const c = await sql<{ id: string; name: string }[]>`SELECT id, name FROM classes WHERE join_code = ${p.data.code}`;
    if (!c[0]) throw new HttpError(404, "That class code was not found.");
    await sql`INSERT INTO class_members (class_id, student_id) VALUES (${c[0].id}, ${user.id}) ON CONFLICT DO NOTHING`;
    return NextResponse.json({ id: c[0].id, name: c[0].name });
  });
}
