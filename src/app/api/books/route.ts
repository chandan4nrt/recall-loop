import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser, type SessionUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BookRow = {
  id: string;
  title: string;
  subject: string;
  author: string;
  status: string;
  total_chapters: number | null;
  chapters: number;
  pages: number;
  chapter_list: { id: string; title: string; chapter_number: number; chapter_order: number; pages: number }[] | null;
  classes: { id: string; name: string; teacher: string | null }[] | null;
};

/** Books visible to the signed-in user. Admin sees all, teacher sees their classes' books, student sees published books for their classes. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();

    let rows: BookRow[];
    if (user.role === "admin") {
      rows = await sql<BookRow[]>`
        SELECT b.id, b.title, b.subject, b.author, b.status, b.total_chapters,
               (SELECT count(*)::int FROM chapters c WHERE c.book_id = b.id) AS chapters,
               (SELECT count(*)::int FROM passages p JOIN chapters c ON c.id = p.chapter_id WHERE c.book_id = b.id) AS pages,
               (SELECT json_agg(json_build_object(
                   'id', c.id, 'title', c.title, 'chapterNumber', c.chapter_number,
                   'chapterOrder', c.chapter_order,
                   'pages', (SELECT count(*)::int FROM passages p WHERE p.chapter_id = c.id)
                 ) ORDER BY c.chapter_number, c.chapter_order, c.created_at)
                  FROM chapters c WHERE c.book_id = b.id) AS chapter_list,
               (SELECT json_agg(json_build_object('id', cl.id, 'name', cl.name, 'teacher', t.display_name) ORDER BY cl.name)
                  FROM book_classes bc JOIN classes cl ON cl.id = bc.class_id LEFT JOIN users t ON t.id = cl.teacher_id
                 WHERE bc.book_id = b.id) AS classes
        FROM books b ORDER BY b.subject, b.title`;
    } else if (user.role === "teacher") {
      rows = await sql<BookRow[]>`
        SELECT b.id, b.title, b.subject, b.author, b.status, b.total_chapters,
               (SELECT count(*)::int FROM chapters c WHERE c.book_id = b.id) AS chapters,
               (SELECT count(*)::int FROM passages p JOIN chapters c ON c.id = p.chapter_id WHERE c.book_id = b.id) AS pages,
               (SELECT json_agg(json_build_object(
                   'id', c.id, 'title', c.title, 'chapterNumber', c.chapter_number,
                   'chapterOrder', c.chapter_order,
                   'pages', (SELECT count(*)::int FROM passages p WHERE p.chapter_id = c.id)
                 ) ORDER BY c.chapter_number, c.chapter_order, c.created_at)
                  FROM chapters c WHERE c.book_id = b.id) AS chapter_list,
               (SELECT json_agg(json_build_object('id', cl.id, 'name', cl.name, 'teacher', t.display_name) ORDER BY cl.name)
                  FROM book_classes bc JOIN classes cl ON cl.id = bc.class_id LEFT JOIN users t ON t.id = cl.teacher_id
                 WHERE bc.book_id = b.id AND cl.teacher_id = ${user.id}) AS classes
        FROM books b
        WHERE EXISTS (SELECT 1 FROM book_classes bc JOIN classes cl ON cl.id = bc.class_id WHERE bc.book_id = b.id AND cl.teacher_id = ${user.id})
        ORDER BY b.subject, b.title`;
    } else {
      rows = await sql<BookRow[]>`
        SELECT b.id, b.title, b.subject, b.author, b.status, b.total_chapters,
               (SELECT count(*)::int FROM chapters c WHERE c.book_id = b.id) AS chapters,
               (SELECT count(*)::int FROM passages p JOIN chapters c ON c.id = p.chapter_id WHERE c.book_id = b.id) AS pages,
               (SELECT json_agg(json_build_object(
                   'id', c.id, 'title', c.title, 'chapterNumber', c.chapter_number,
                   'chapterOrder', c.chapter_order,
                   'pages', (SELECT count(*)::int FROM passages p WHERE p.chapter_id = c.id)
                 ) ORDER BY c.chapter_number, c.chapter_order, c.created_at)
                  FROM chapters c WHERE c.book_id = b.id) AS chapter_list,
               (SELECT json_agg(json_build_object('id', cl.id, 'name', cl.name, 'teacher', t.display_name) ORDER BY cl.name)
                  FROM book_classes bc JOIN classes cl ON cl.id = bc.class_id LEFT JOIN users t ON t.id = cl.teacher_id
                  JOIN class_members cm ON cm.class_id = cl.id AND cm.student_id = ${user.id}
                 WHERE bc.book_id = b.id) AS classes
        FROM books b
        WHERE b.status = 'published'
          AND EXISTS (SELECT 1 FROM book_classes bc JOIN class_members cm ON cm.class_id = bc.class_id
                      WHERE bc.book_id = b.id AND cm.student_id = ${user.id})
        ORDER BY b.subject, b.title`;
    }

    return NextResponse.json({
      role: user.role,
      books: rows.map(({ chapter_list, ...r }) => ({ ...r, chapterList: chapter_list ?? [], classes: r.classes ?? [] })),
      classes: await visibleClasses(user),
    });
  });
}

export type ClassLite = { id: string; name: string; teacher: string | null };

async function visibleClasses(user: SessionUser): Promise<ClassLite[]> {
  if (user.role === "admin") {
    return sql<ClassLite[]>`SELECT c.id, c.name, t.display_name AS teacher FROM classes c LEFT JOIN users t ON t.id = c.teacher_id ORDER BY c.name`;
  }
  if (user.role === "teacher") {
    return sql<ClassLite[]>`SELECT c.id, c.name, t.display_name AS teacher FROM classes c LEFT JOIN users t ON t.id = c.teacher_id WHERE c.teacher_id = ${user.id} ORDER BY c.name`;
  }
  return sql<ClassLite[]>`
    SELECT c.id, c.name, t.display_name AS teacher
    FROM class_members m JOIN classes c ON c.id = m.class_id LEFT JOIN users t ON t.id = c.teacher_id
    WHERE m.student_id = ${user.id} ORDER BY c.name`;
}
