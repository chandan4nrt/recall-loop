import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const opt = z.string().uuid().optional();

/** Admin overview with cascading dropdown filters: teacher, class, subject, chapter. Aggregates only. */
export async function GET(req: Request) {
  return handle(async () => {
    await requireUser("admin");
    const q = parseQuery(req.url, z.object({ teacherId: opt, classId: opt, subject: z.string().max(120).optional(), chapterId: opt }));
    if (!q.ok) return q.res;
    const teacherId = q.data.teacherId ?? null, classId = q.data.classId ?? null, subject = q.data.subject ?? null, chapterId = q.data.chapterId ?? null;

    const teachers = await sql<{ id: string; name: string }[]>`SELECT id, display_name AS name FROM users WHERE role = 'teacher' AND email IS NOT NULL ORDER BY display_name`;
    const classes = await sql<{ id: string; name: string; teacher_id: string }[]>`SELECT id, name, teacher_id FROM classes WHERE (${teacherId}::uuid IS NULL OR teacher_id = ${teacherId}) ORDER BY name`;
    const subjects = await sql<{ s: string }[]>`SELECT DISTINCT syllabus_scope AS s FROM passages WHERE (${teacherId}::uuid IS NULL OR owner_id = ${teacherId}) ORDER BY 1`;
    const chapters = await sql<{ id: string; title: string; subject: string }[]>`
      SELECT DISTINCT c.id, c.title, p.syllabus_scope AS subject FROM chapters c JOIN passages p ON p.chapter_id = c.id
      WHERE (${teacherId}::uuid IS NULL OR p.owner_id = ${teacherId}) AND (${subject}::text IS NULL OR p.syllabus_scope = ${subject}) ORDER BY c.title`;

    const totals = await sql<{ students: number; teachers: number; admins: number; classes: number; passages: number }[]>`
      SELECT count(*) FILTER (WHERE role = 'student' AND email IS NOT NULL)::int AS students, count(*) FILTER (WHERE role = 'teacher')::int AS teachers, count(*) FILTER (WHERE role = 'admin')::int AS admins,
             (SELECT count(*)::int FROM classes) AS classes, (SELECT count(*)::int FROM passages) AS passages FROM users`;

    const students = await sql<{ id: string; name: string; email: string; disabled: boolean; classes: string | null; avg_mastery: number | null; answers: number; last_active: Date | null; streak: number | null }[]>`
      SELECT u.id, u.display_name AS name, u.email, u.disabled,
        (SELECT string_agg(c.name, ', ' ORDER BY c.name) FROM class_members cm JOIN classes c ON c.id = cm.class_id WHERE cm.student_id = u.id) AS classes,
        (SELECT avg(t.composite_score)::float FROM (
           SELECT DISTINCT ON (mt.passage_id) mt.composite_score FROM mastery_telemetry mt JOIN passages p ON p.id = mt.passage_id
           WHERE mt.user_id = u.id AND (${subject}::text IS NULL OR p.syllabus_scope = ${subject}) AND (${chapterId}::uuid IS NULL OR p.chapter_id = ${chapterId})
           ORDER BY mt.passage_id, mt.created_at DESC) t) AS avg_mastery,
        (SELECT count(*)::int FROM review_events r WHERE r.user_id = u.id) AS answers,
        (SELECT max(r.created_at) FROM review_events r WHERE r.user_id = u.id) AS last_active,
        (SELECT s.current_streak FROM user_streaks s WHERE s.user_id = u.id) AS streak
      FROM users u
      WHERE u.role = 'student' AND u.email IS NOT NULL
        AND (${classId}::uuid IS NULL OR u.id IN (SELECT student_id FROM class_members WHERE class_id = ${classId}))
        AND (${teacherId}::uuid IS NULL OR u.id IN (SELECT cm.student_id FROM class_members cm JOIN classes c ON c.id = cm.class_id WHERE c.teacher_id = ${teacherId}))
      ORDER BY u.display_name LIMIT 300`;

    const passages = await sql<{ id: string; title: string; chapter: string; subject: string; owner: string; nodes: number; started: number; avg: number | null }[]>`
      SELECT p.id, coalesce(nullif(p.title, ''), c.title) AS title, c.title AS chapter, p.syllabus_scope AS subject, u.display_name AS owner,
        (SELECT count(*)::int FROM knowledge_nodes n WHERE n.passage_id = p.id) AS nodes,
        (SELECT count(DISTINCT t.user_id)::int FROM mastery_telemetry t WHERE t.passage_id = p.id) AS started,
        (SELECT avg(x.composite_score)::float FROM (SELECT DISTINCT ON (t.user_id) t.composite_score FROM mastery_telemetry t WHERE t.passage_id = p.id ORDER BY t.user_id, t.created_at DESC) x) AS avg
      FROM passages p JOIN chapters c ON c.id = p.chapter_id JOIN users u ON u.id = p.owner_id
      WHERE (${teacherId}::uuid IS NULL OR p.owner_id = ${teacherId}) AND (${subject}::text IS NULL OR p.syllabus_scope = ${subject}) AND (${chapterId}::uuid IS NULL OR p.chapter_id = ${chapterId})
        AND (${classId}::uuid IS NULL OR p.id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${classId}))
      ORDER BY c.title LIMIT 200`;

    return NextResponse.json({
      filters: { teachers, classes: classes.map((c) => ({ id: c.id, name: c.name, teacherId: c.teacher_id })), subjects: subjects.map((s) => s.s), chapters },
      totals: totals[0],
      students: students.map((s) => ({ id: s.id, name: s.name, email: s.email, disabled: s.disabled, classes: s.classes ?? "", avgMastery: s.avg_mastery, answers: s.answers, lastActive: s.last_active ? new Date(s.last_active).toISOString() : null, streak: s.streak ?? 0 })),
      passages: passages.map((p) => ({ id: p.id, title: p.title, chapter: p.chapter, subject: p.subject, owner: p.owner, nodes: p.nodes, studentsStarted: p.started, avgMastery: p.avg })),
    });
  });
}
