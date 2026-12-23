import { randomInt } from "node:crypto";
import { sql } from "./db";
import { HttpError } from "./errors";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newJoinCode(): string {
  return Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export async function freshJoinCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = newJoinCode();
    const r = await sql<{ n: number }[]>`
      SELECT (SELECT count(*)::int FROM classes WHERE join_code = ${code})
           + (SELECT count(*)::int FROM class_sections WHERE join_code = ${code}) AS n`;
    if (r[0]?.n === 0) return code;
  }
  throw new HttpError(500, "Could not create a join code. Try again.");
}

export type SectionRow = { id: string; name: string; joinCode: string; students: number };

export async function listSections(classIds: string[]): Promise<Record<string, SectionRow[]>> {
  if (classIds.length === 0) return {};
  const rows = await sql<{ id: string; class_id: string; name: string; join_code: string; students: number }[]>`
    SELECT s.id, s.class_id, s.name, s.join_code,
           (SELECT count(*)::int FROM class_members cm WHERE cm.section_id = s.id) AS students
    FROM class_sections s WHERE s.class_id = ANY(${classIds}::uuid[])
    ORDER BY s.created_at`;
  const out: Record<string, SectionRow[]> = {};
  for (const r of rows) {
    (out[r.class_id] = out[r.class_id] ?? []).push({ id: r.id, name: r.name, joinCode: r.join_code, students: r.students });
  }
  return out;
}

export type JoinTarget = { classId: string; sectionId: string | null; className: string; sectionName: string };

export async function resolveJoinCode(code: string): Promise<JoinTarget | null> {
  const s = await sql<{ class_id: string; section_id: string; class_name: string; section_name: string }[]>`
    SELECT s.class_id, s.id AS section_id, c.name AS class_name, s.name AS section_name
    FROM class_sections s JOIN classes c ON c.id = s.class_id
    WHERE s.join_code = ${code}`;
  if (s[0]) return { classId: s[0].class_id, sectionId: s[0].section_id, className: s[0].class_name, sectionName: s[0].section_name };

  const c = await sql<{ id: string; name: string; section_id: string | null; section_name: string | null }[]>`
    SELECT c.id, c.name, s.id AS section_id, s.name AS section_name
    FROM classes c LEFT JOIN class_sections s ON s.class_id = c.id
    WHERE c.join_code = ${code}
    ORDER BY s.created_at
    LIMIT 1`;
  if (!c[0]) return null;
  return { classId: c[0].id, sectionId: c[0].section_id, className: c[0].name, sectionName: c[0].section_name ?? "A" };
}

export async function joinSection(target: JoinTarget, studentId: string): Promise<void> {
  const existing = await sql<{ class_id: string; section_id: string | null }[]>`
    SELECT class_id, section_id FROM class_members WHERE student_id = ${studentId} LIMIT 1`;
  const row = existing[0];
  if (row && row.class_id !== target.classId) {
    throw new HttpError(409, "You are already in a class. Leave your current class before joining another.");
  }
  if (row && row.class_id === target.classId) {
    if (target.sectionId && row.section_id !== target.sectionId) {
      await sql`UPDATE class_members SET section_id = ${target.sectionId}, joined_at = now()
                WHERE class_id = ${target.classId} AND student_id = ${studentId}`;
    }
    return;
  }
  if (target.sectionId) {
    await sql`INSERT INTO class_members (class_id, section_id, student_id)
              VALUES (${target.classId}, ${target.sectionId}, ${studentId})
              ON CONFLICT (class_id, student_id) DO UPDATE SET section_id = EXCLUDED.section_id, joined_at = now()`;
    return;
  }
  await sql`INSERT INTO class_members (class_id, student_id)
            VALUES (${target.classId}, ${studentId})
            ON CONFLICT (class_id, student_id) DO UPDATE SET joined_at = now()`;
}
