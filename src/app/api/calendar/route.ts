import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CalEvent = {
  date: string;
  subject: string;
  topic: string;
  passage: string;
  activity: string;
  minutes?: number;
  score?: number;
  status: "done" | "planned";
  source?: "teacher" | "class";
  target?: string;
};

const day = (v: Date) => new Date(v).toISOString().slice(0, 10);

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const isTeacher = user.role !== "student";

    const subjectRows = await sql<{ name: string }[]>`
      SELECT DISTINCT p.syllabus_scope AS name
      FROM passages p
      WHERE can_view_passage(${user.id}, p.id) AND p.syllabus_scope <> ''
      UNION
      SELECT DISTINCT c.syllabus_scope AS name
      FROM chapters c
      WHERE (${isTeacher} AND c.owner_id = ${user.id}) AND c.syllabus_scope <> ''
      ORDER BY name`;

    const review = await sql<{ at: Date; subject: string; topic: string; passage: string; accuracy: number; latency_ms: number }[]>`
      SELECT r.created_at AS at, p.syllabus_scope AS subject, c.title AS topic,
             coalesce(nullif(p.title, ''), c.title) AS passage, r.accuracy, r.latency_ms
      FROM review_events r
      JOIN mutated_questions m ON m.id = r.mutated_question_id
      JOIN passages p ON p.id = m.passage_id
      JOIN chapters c ON c.id = p.chapter_id
      WHERE r.user_id = ${user.id} AND r.created_at >= now() - interval '400 days'
      ORDER BY r.created_at DESC LIMIT 400`;

    const quizzes = await sql<{ at: Date; title: string; kind: string; status: string; subject: string; topic: string; passage: string; score: number | null }[]>`
      SELECT coalesce(q.completed_at, q.due_at) AS at, q.title, q.kind, q.status,
             p.syllabus_scope AS subject, c.title AS topic,
             coalesce(nullif(p.title, ''), c.title) AS passage, q.score
      FROM quizzes q JOIN passages p ON p.id = q.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE q.user_id = ${user.id}
        AND (q.status = 'done' OR q.due_at >= now() - interval '90 days')
      ORDER BY at DESC LIMIT 400`;

    const rebuilds = await sql<{ at: Date; subject: string; topic: string; passage: string; fidelity: number }[]>`
      SELECT a.created_at AS at, p.syllabus_scope AS subject, c.title AS topic,
             coalesce(nullif(p.title, ''), c.title) AS passage, a.fidelity_score AS fidelity
      FROM reconstruction_attempts a JOIN passages p ON p.id = a.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE a.user_id = ${user.id} AND a.created_at >= now() - interval '400 days'
      ORDER BY a.created_at DESC LIMIT 300`;

    const questions = await sql<{ at: Date; subject: string; topic: string; passage: string; bloom: string }[]>`
      SELECT s.created_at AS at, p.syllabus_scope AS subject, c.title AS topic,
             coalesce(nullif(p.title, ''), c.title) AS passage, s.bloom_level AS bloom
      FROM student_questions s JOIN passages p ON p.id = s.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE s.user_id = ${user.id} AND s.created_at >= now() - interval '400 days'
      ORDER BY s.created_at DESC LIMIT 300`;

    const due = await sql<{ at: Date; subject: string; topic: string; passage: string; n: number }[]>`
      SELECT m.due_at AS at, p.syllabus_scope AS subject, c.title AS topic,
             coalesce(nullif(p.title, ''), c.title) AS passage, count(*)::int AS n
      FROM mutated_questions m JOIN passages p ON p.id = m.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE m.user_id = ${user.id} AND m.due_at >= now() AND m.due_at <= now() + interval '90 days'
      GROUP BY m.due_at, p.syllabus_scope, c.title, p.title
      ORDER BY m.due_at LIMIT 300`;

    const classQuizzes = isTeacher
      ? await sql<{ at: Date; title: string; status: string; subject: string; topic: string; passage: string; score: number | null; student: string }[]>`
        SELECT coalesce(q.completed_at, q.due_at) AS at, q.title, q.status,
               p.syllabus_scope AS subject, c.title AS topic,
               coalesce(nullif(p.title, ''), c.title) AS passage, q.score, u.display_name AS student
        FROM quizzes q
        JOIN passages p ON p.id = q.passage_id
        JOIN chapters c ON c.id = p.chapter_id
        JOIN users u ON u.id = q.user_id
        WHERE q.user_id <> ${user.id}
          AND (p.owner_id = ${user.id}
               OR EXISTS (SELECT 1 FROM book_classes bc JOIN classes cl ON cl.id = bc.class_id
                          WHERE bc.book_id = c.book_id AND cl.teacher_id = ${user.id})
               OR EXISTS (SELECT 1 FROM passage_classes pc JOIN classes cl ON cl.id = pc.class_id
                          WHERE pc.passage_id = p.id AND cl.teacher_id = ${user.id}))
          AND (q.status = 'done' OR q.due_at >= now() - interval '90 days')
        ORDER BY at DESC LIMIT 400`
      : [];

    const events: CalEvent[] = [
      ...review.map((r) => ({ date: day(r.at), subject: r.subject, topic: r.topic, passage: r.passage, activity: "Practice", minutes: Math.max(1, Math.round(r.latency_ms / 60000)), score: r.accuracy, status: "done" as const })),
      ...quizzes.map((q) => ({ date: day(q.at), subject: q.subject, topic: q.topic, passage: q.title || q.passage, activity: q.kind === "day4" ? "Day 4 quiz" : "Quiz", score: q.score ?? undefined, status: q.status === "done" ? ("done" as const) : ("planned" as const) })),
      ...rebuilds.map((r) => ({ date: day(r.at), subject: r.subject, topic: r.topic, passage: r.passage, activity: "Rebuild from memory", score: r.fidelity, status: "done" as const })),
      ...questions.map((q) => ({ date: day(q.at), subject: q.subject, topic: q.topic, passage: q.passage, activity: `Question (${q.bloom})`, status: "done" as const })),
      ...due.map((d) => ({ date: day(d.at), subject: d.subject, topic: d.topic, passage: d.passage, activity: `${d.n} practice question${d.n === 1 ? "" : "s"} due`, status: "planned" as const })),
      ...classQuizzes.map((q) => ({ date: day(q.at), subject: q.subject, topic: q.topic, passage: q.student, activity: q.title, score: q.score ?? undefined, status: q.status === "done" ? ("done" as const) : ("planned" as const), source: "class" as const })),
    ];

    return NextResponse.json({ subjects: subjectRows.map((s) => s.name), events });
  });
}
