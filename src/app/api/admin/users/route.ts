import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    await requireUser("admin");
    const q = parseQuery(req.url, z.object({ role: z.enum(["student", "teacher", "admin"]).optional(), q: z.string().max(80).optional() }));
    if (!q.ok) return q.res;
    const like = q.data.q ? `%${q.data.q.toLowerCase()}%` : null;
    const rows = await sql<{
      id: string;
      display_name: string;
      email: string;
      role: string;
      disabled: boolean;
      created_at: Date;
      classes: { id: string; name: string }[];
    }[]>`
      SELECT u.id, u.display_name, u.email, u.role, u.disabled, u.created_at,
             COALESCE((
               SELECT json_agg(json_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
               FROM class_members cm JOIN classes c ON c.id = cm.class_id
               WHERE cm.student_id = u.id
             ), '[]'::json) AS classes
      FROM users u
      WHERE email IS NOT NULL AND (${q.data.role ?? null}::text IS NULL OR role = ${q.data.role ?? null})
        AND (${like}::text IS NULL OR lower(u.email) LIKE ${like} OR lower(u.display_name) LIKE ${like})
      ORDER BY u.created_at DESC LIMIT 300`;
    return NextResponse.json({ users: rows.map((r) => ({ id: r.id, name: r.display_name, email: r.email, role: r.role, disabled: r.disabled, createdAt: new Date(r.created_at).toISOString(), classes: r.classes ?? [] })) });
  });
}
