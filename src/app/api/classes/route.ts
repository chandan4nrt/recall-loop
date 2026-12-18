import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireRole, requireUser } from "@/lib/auth";
import { freshJoinCode, listSections } from "@/lib/classCodes";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { ClassCreateBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    if (user.role === "admin") {
      const rows = await sql<{ id: string; name: string; join_code: string; teacher: string | null; teacher_id: string | null; students: number; passages: number }[]>`
        SELECT c.id, c.name, c.join_code, c.teacher_id, t.display_name AS teacher,
               (SELECT count(*)::int FROM class_members m WHERE m.class_id = c.id) AS students,
               (SELECT count(*)::int FROM passage_classes pc WHERE pc.class_id = c.id) AS passages
        FROM classes c LEFT JOIN users t ON t.id = c.teacher_id ORDER BY c.created_at DESC`;
      const sections = await listSections(rows.map((r) => r.id));
      return NextResponse.json({ classes: rows.map((r) => ({ id: r.id, name: r.name, joinCode: r.join_code, teacher: r.teacher, teacherId: r.teacher_id, students: r.students, passages: r.passages, sections: sections[r.id] ?? [] })) });
    }
    if (user.role === "teacher") {
      const rows = await sql<{ id: string; name: string; join_code: string; students: number; passages: number }[]>`
        SELECT c.id, c.name, c.join_code,
               (SELECT count(*)::int FROM class_members m WHERE m.class_id = c.id) AS students,
               (SELECT count(*)::int FROM passage_classes pc WHERE pc.class_id = c.id) AS passages
        FROM classes c WHERE c.teacher_id = ${user.id} ORDER BY c.created_at DESC`;
      const sections = await listSections(rows.map((r) => r.id));
      return NextResponse.json({ classes: rows.map((r) => ({ id: r.id, name: r.name, joinCode: r.join_code, students: r.students, passages: r.passages, sections: sections[r.id] ?? [] })) });
    }
    const rows = await sql<{ id: string; name: string; teacher: string | null; section: string | null }[]>`
      SELECT c.id, c.name, t.display_name AS teacher, s.name AS section
      FROM class_members m
      JOIN classes c ON c.id = m.class_id
      LEFT JOIN users t ON t.id = c.teacher_id
      LEFT JOIN class_sections s ON s.id = m.section_id
      WHERE m.student_id = ${user.id} ORDER BY m.joined_at DESC`;
    return NextResponse.json({ classes: rows.map((r) => ({ id: r.id, name: r.name, teacher: r.teacher, section: r.section })) });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const p = await parseBody(req, ClassCreateBody);
    if (!p.ok) return p.res;

    let teacherId: string | null = null;
    if (user.role === "admin") {
      if (p.data.teacherId) {
        const t = await sql<{ id: string }[]>`SELECT id FROM users WHERE id = ${p.data.teacherId} AND role = 'teacher' AND email IS NOT NULL AND NOT disabled`;
        if (!t[0]) throw new HttpError(400, "Pick a valid teacher for this class.");
        teacherId = p.data.teacherId;
      }
    } else {
      teacherId = user.id;
      if (p.data.teacherId && p.data.teacherId !== user.id) {
        throw new HttpError(403, "Only administrators can assign a class to another teacher.");
      }
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const code = await freshJoinCode();
        const r = await sql<{ id: string; join_code: string }[]>`
          WITH cls AS (
            INSERT INTO classes (teacher_id, name, join_code) VALUES (${teacherId}, ${p.data.name}, ${code})
            RETURNING id, join_code
          ), sec AS (
            INSERT INTO class_sections (class_id, name, join_code) SELECT id, 'A', join_code FROM cls
          )
          SELECT id, join_code FROM cls`;
        return NextResponse.json({ id: r[0].id, joinCode: r[0].join_code }, { status: 201 });
      } catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
      }
    }
    throw new HttpError(500, "Could not create a join code. Try again.");
  });
}
