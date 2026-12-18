import type { SessionUser } from "./auth";
import { sql } from "./db";
import { HttpError } from "./errors";

export async function canViewPassage(userId: string, passageId: string): Promise<boolean> {
  const r = await sql<{ ok: boolean }[]>`SELECT can_view_passage(${userId}, ${passageId}) AS ok`;
  return Boolean(r[0]?.ok);
}

/** Throws 404 (not 403) so people cannot probe for other people's passage ids. */
export async function assertPassageAccess(userId: string, passageId: string): Promise<void> {
  if (!(await canViewPassage(userId, passageId))) throw new HttpError(404, "Passage not found.");
}

export async function assertPassageOwner(userId: string, passageId: string): Promise<void> {
  const r = await sql<{ id: string }[]>`SELECT id FROM passages WHERE id = ${passageId} AND owner_id = ${userId}`;
  if (!r[0]) throw new HttpError(404, "Passage not found.");
}

/** A book is visible to admins, to a class's teacher, and to students in a class it is assigned to (published only). */
export async function assertBookAccess(user: SessionUser, bookId: string): Promise<void> {
  const rows = await sql<{ ok: boolean }[]>`
    SELECT true AS ok FROM books b
    WHERE b.id = ${bookId}
      AND (${user.role === "admin"} OR EXISTS (
        SELECT 1 FROM book_classes bc JOIN classes c ON c.id = bc.class_id
        WHERE bc.book_id = b.id
          AND (c.teacher_id = ${user.id}
               OR EXISTS (SELECT 1 FROM class_members cm WHERE cm.class_id = c.id AND cm.student_id = ${user.id}))
      ))
      AND (${user.role !== "student"} OR b.status = 'published')
    LIMIT 1`;
  if (!rows[0]?.ok) throw new HttpError(404, "Book not found.");
}

export async function assertClassOwner(teacherId: string, classId: string): Promise<void> {
  const r = await sql<{ id: string }[]>`SELECT id FROM classes WHERE id = ${classId} AND teacher_id = ${teacherId}`;
  if (!r[0]) throw new HttpError(404, "Class not found.");
}

/** Teachers manage their own classes; admins may manage any class. */
export async function assertClassManager(user: SessionUser, classId: string): Promise<void> {
  if (user.role === "admin") {
    const r = await sql<{ id: string }[]>`SELECT id FROM classes WHERE id = ${classId}`;
    if (!r[0]) throw new HttpError(404, "Class not found.");
    return;
  }
  if (user.role === "teacher") {
    await assertClassOwner(user.id, classId);
    return;
  }
  throw new HttpError(403, "Only teachers and administrators can manage classes.");
}

export type ParagraphAccess = { id: string; passageId: string; idx: number; text: string; ownerId: string; important: boolean };

/** Loads a paragraph only if the user may view its passage (404 otherwise). */
export async function loadParagraph(userId: string, paragraphId: string): Promise<ParagraphAccess> {
  const r = await sql<{ id: string; passage_id: string; idx: number; text: string; owner_id: string; important: boolean }[]>`
    SELECT g.id, g.passage_id, g.idx, g.text, p.owner_id, g.important
    FROM paragraphs g JOIN passages p ON p.id = g.passage_id
    WHERE g.id = ${paragraphId} AND can_view_passage(${userId}, p.id)`;
  if (!r[0]) throw new HttpError(404, "Paragraph not found.");
  return { id: r[0].id, passageId: r[0].passage_id, idx: r[0].idx, text: r[0].text, ownerId: r[0].owner_id, important: r[0].important };
}

/** The teacher a student's doubt can go to: the owner of a passage assigned to one of the student's classes. */
export async function teacherForPassage(studentId: string, passageId: string): Promise<string | null> {
  const r = await sql<{ owner_id: string }[]>`
    SELECT p.owner_id FROM passages p
    JOIN passage_classes pc ON pc.passage_id = p.id
    JOIN class_members cm ON cm.class_id = pc.class_id AND cm.student_id = ${studentId}
    WHERE p.id = ${passageId} AND p.owner_id <> ${studentId} LIMIT 1`;
  return r[0]?.owner_id ?? null;
}
