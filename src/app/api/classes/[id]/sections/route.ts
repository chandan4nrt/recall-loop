import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { assertClassManager } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { freshJoinCode } from "@/lib/classCodes";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { SectionCreateBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const idOf = async (ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid class id.");
  return id;
};

export async function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const id = await idOf(ctx);
    await assertClassManager(user, id);
    const rows = await sql<{ id: string; name: string; join_code: string; students: number }[]>`
      SELECT s.id, s.name, s.join_code,
             (SELECT count(*)::int FROM class_members cm WHERE cm.section_id = s.id) AS students
      FROM class_sections s WHERE s.class_id = ${id} ORDER BY s.created_at`;
    return NextResponse.json({ sections: rows.map((r) => ({ id: r.id, name: r.name, joinCode: r.join_code, students: r.students })) });
  });
}

export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const id = await idOf(ctx);
    await assertClassManager(user, id);
    const p = await parseBody(req, SectionCreateBody);
    if (!p.ok) return p.res;

    const existing = await sql<{ id: string }[]>`SELECT id FROM class_sections WHERE class_id = ${id} AND lower(name) = lower(${p.data.name})`;
    if (existing[0]) throw new HttpError(409, "A section with that name already exists.");

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const code = await freshJoinCode();
        const r = await sql<{ id: string; name: string; join_code: string }[]>`
          INSERT INTO class_sections (class_id, name, join_code) VALUES (${id}, ${p.data.name}, ${code})
          RETURNING id, name, join_code`;
        return NextResponse.json({ section: { id: r[0].id, name: r[0].name, joinCode: r[0].join_code, students: 0 } }, { status: 201 });
      } catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
      }
    }
    throw new HttpError(500, "Could not create a join code. Try again.");
  });
}
