import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ClassCreateBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
const makeCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    if (user.role === "teacher") {
      const rows = await sql<{ id: string; name: string; join_code: string; students: number; passages: number }[]>`
        SELECT c.id, c.name, c.join_code,
               (SELECT count(*)::int FROM class_members m WHERE m.class_id = c.id) AS students,
               (SELECT count(*)::int FROM passage_classes pc WHERE pc.class_id = c.id) AS passages
        FROM classes c WHERE c.teacher_id = ${user.id} ORDER BY c.created_at DESC`;
      return NextResponse.json({ classes: rows.map((r) => ({ id: r.id, name: r.name, joinCode: r.join_code, students: r.students, passages: r.passages })) });
    }
    const rows = await sql<{ id: string; name: string; teacher: string }[]>`
      SELECT c.id, c.name, t.display_name AS teacher
      FROM class_members m JOIN classes c ON c.id = m.class_id JOIN users t ON t.id = c.teacher_id
      WHERE m.student_id = ${user.id} ORDER BY m.joined_at DESC`;
    return NextResponse.json({ classes: rows.map((r) => ({ id: r.id, name: r.name, teacher: r.teacher })) });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser("teacher");
    const p = await parseBody(req, ClassCreateBody);
    if (!p.ok) return p.res;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const r = await sql<{ id: string; join_code: string }[]>`
          INSERT INTO classes (teacher_id, name, join_code) VALUES (${user.id}, ${p.data.name}, ${makeCode()}) RETURNING id, join_code`;
        return NextResponse.json({ id: r[0].id, joinCode: r[0].join_code }, { status: 201 });
      } catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
      }
    }
    return NextResponse.json({ error: "Could not create a join code. Try again." }, { status: 500 });
  });
}
