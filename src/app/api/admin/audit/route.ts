import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requireUser("admin");
    const rows = await sql<{ id: string; action: string; target: string; detail: unknown; at: Date; actor: string | null }[]>`
      SELECT a.id, a.action, a.target, a.detail, a.at, u.display_name AS actor FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.at DESC LIMIT 50`;
    return NextResponse.json({ entries: rows.map((r) => ({ id: r.id, action: r.action, target: r.target, detail: r.detail, actor: r.actor, at: new Date(r.at).toISOString() })) });
  });
}
