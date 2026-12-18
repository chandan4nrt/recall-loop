import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, parseQuery } from "@/lib/api";
import { sql } from "@/lib/db";
import { studentBloomDepth } from "@/lib/repo";
import { effectiveConfidence } from "@/lib/streakLogic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid().optional() }));
    if (!q.ok) return q.res;

    const overview = await sql<
      {
        id: string;
        title: string;
        chapter_title: string;
        syllabus_scope: string;
        current_cycle: number | null;
        due_count: number;
        blind_spots: number;
        gli: number | null;
        ddts: number | null;
        clbs_state: string | null;
        composite_score: number | null;
        penalty: number;
      }[]
    >`SELECT p.id, p.title, c.title AS chapter_title, p.syllabus_scope, pp.current_cycle,
             (SELECT count(*)::int FROM mutated_questions m WHERE m.passage_id = p.id AND m.user_id = ${user.id} AND m.due_at <= now()) AS due_count,
             (SELECT count(*)::int FROM student_questions s WHERE s.passage_id = p.id AND s.user_id = ${user.id} AND s.high_confidence_blind_spot) AS blind_spots,
             t.gli, t.ddts, t.clbs_state, t.composite_score,
             (SELECT coalesce(sum(cp.pct), 0)::float FROM confidence_penalties cp WHERE cp.user_id = ${user.id} AND cp.passage_id = p.id AND cp.cleared_at IS NULL) AS penalty
      FROM passages p
      JOIN chapters c ON c.id = p.chapter_id
      LEFT JOIN passage_progress pp ON pp.passage_id = p.id AND pp.user_id = ${user.id}
      LEFT JOIN LATERAL (
        SELECT gli, ddts, clbs_state, composite_score FROM mastery_telemetry
        WHERE passage_id = p.id AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 1
      ) t ON true
      WHERE can_view_passage(${user.id}, p.id)
      ORDER BY c.chapter_order, p.section_order`;

    if (q.data.passageId) await assertPassageAccess(user.id, q.data.passageId);
    let history: { createdAt: string; composite: number; gli: number; ddts: number; clbsState: string }[] = [];
    if (q.data.passageId) {
      const h = await sql<{ created_at: Date; composite_score: number; gli: number; ddts: number; clbs_state: string }[]>`
        SELECT created_at, composite_score, gli, ddts, clbs_state FROM mastery_telemetry
        WHERE user_id = ${user.id} AND passage_id = ${q.data.passageId} ORDER BY created_at DESC LIMIT 30`;
      history = h
        .reverse()
        .map((r) => ({ createdAt: new Date(r.created_at).toISOString(), composite: r.composite_score, gli: r.gli, ddts: r.ddts, clbsState: r.clbs_state }));
    }

    const seriesRows = await sql<{ passage_id: string; chapter_title: string; syllabus_scope: string; created_at: Date; composite_score: number; gli: number; ddts: number; clbs_state: string }[]>`
      SELECT mt.passage_id, c.title AS chapter_title, p.syllabus_scope, mt.created_at, mt.composite_score, mt.gli, mt.ddts, mt.clbs_state
      FROM mastery_telemetry mt
      JOIN passages p ON p.id = mt.passage_id
      JOIN chapters c ON c.id = p.chapter_id
      WHERE mt.user_id = ${user.id} AND can_view_passage(${user.id}, p.id)
      ORDER BY mt.created_at ASC`;
    const byPassage = new Map<string, { passageId: string; chapterTitle: string; subject: string; points: { at: string; composite: number; gli: number; ddts: number; clbsState: string }[] }>();
    for (const r of seriesRows) {
      const cur = byPassage.get(r.passage_id) ?? { passageId: r.passage_id, chapterTitle: r.chapter_title, subject: r.syllabus_scope, points: [] };
      cur.points.push({ at: new Date(r.created_at).toISOString(), composite: r.composite_score, gli: r.gli, ddts: r.ddts, clbsState: r.clbs_state });
      byPassage.set(r.passage_id, cur);
    }
    const series = [...byPassage.values()].map((s) => ({ ...s, points: s.points.slice(-20) }));

    const examRows = await sql<{
      quiz_id: string;
      quiz_title: string;
      passage_id: string;
      chapter_title: string;
      subject: string;
      completed_at: Date;
      item_id: string;
      position: number;
      score: number | null;
      marks: number;
      attempted: boolean;
      out_of_syllabus: boolean;
      kind: string;
      question_id: string;
      self_confidence: "low" | "medium" | "high";
      missed_ideas: string[];
    }[]>`
      WITH recent_exams AS (
        SELECT id, title, passage_id, kind, completed_at
        FROM quizzes
        WHERE user_id = ${user.id} AND status = 'done' AND completed_at IS NOT NULL
        ORDER BY completed_at DESC
        LIMIT 20
      )
      SELECT z.id AS quiz_id, z.title AS quiz_title, z.passage_id, z.kind, c.title AS chapter_title,
             p.syllabus_scope AS subject, z.completed_at, i.id AS item_id, i.position,
             i.score, qb.marks, (i.response IS NOT NULL) AS attempted,
             i.self_confidence, COALESCE(i.missed_ideas, '[]'::jsonb) AS missed_ideas, qb.id AS question_id,
             (qb.format <> 'title_recall' AND NOT EXISTS (
               SELECT 1 FROM knowledge_nodes kn
               WHERE kn.passage_id = p.id AND kn.node_key = ANY(qb.node_keys)
             )) AS out_of_syllabus
      FROM recent_exams z
      JOIN passages p ON p.id = z.passage_id
      JOIN chapters c ON c.id = p.chapter_id
      JOIN quiz_items i ON i.quiz_id = z.id
      JOIN question_bank qb ON qb.id = i.question_id
      ORDER BY z.completed_at DESC, i.position`;
    const examMap = new Map<string, {
      id: string;
      title: string;
      passageId: string;
      kind: string;
      chapterTitle: string;
      subject: string;
      completedAt: string;
      questions: { id: string; questionId: string; position: number; score: number | null; marks: number; attempted: boolean; outOfSyllabus: boolean; confidence: "low" | "medium" | "high"; missedIdeas: string[] }[];
    }>();
    for (const row of examRows) {
      const exam = examMap.get(row.quiz_id) ?? {
        id: row.quiz_id,
        title: row.quiz_title,
        passageId: row.passage_id,
        kind: row.kind,
        chapterTitle: row.chapter_title,
        subject: row.subject,
        completedAt: new Date(row.completed_at).toISOString(),
        questions: [],
      };
      exam.questions.push({
        id: row.item_id,
        questionId: row.question_id,
        position: row.position,
        score: row.score,
        marks: row.marks,
        attempted: row.attempted,
        outOfSyllabus: row.out_of_syllabus,
        confidence: row.self_confidence ?? "medium",
        missedIdeas: row.missed_ideas ?? [],
      });
      examMap.set(row.quiz_id, exam);
    }

    const upcoming = await sql<{ id: string; title: string; due_at: Date; status: string; chapter_title: string; subject: string }[]>`
      SELECT q.id, q.title, q.due_at, q.status, c.title AS chapter_title, p.syllabus_scope AS subject
      FROM quizzes q JOIN passages p ON p.id = q.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE q.user_id = ${user.id} AND q.status IN ('scheduled','ready')
      ORDER BY q.due_at ASC LIMIT 10`;

    const cal = await sql<{ high: number; flagged: number }[]>`
      SELECT count(*) FILTER (WHERE confidence = 'high')::int AS high,
             count(*) FILTER (WHERE high_confidence_blind_spot)::int AS flagged
      FROM student_questions WHERE user_id = ${user.id}`;

    return NextResponse.json({
      bloomDepth: Math.round((await studentBloomDepth(user.id)) * 10) / 10,
      calibration: { highConfidenceQuestions: cal[0]?.high ?? 0, blindSpots: cal[0]?.flagged ?? 0 },
      passages: overview.map((r) => ({
        id: r.id,
        title: r.title || r.chapter_title,
        chapterTitle: r.chapter_title,
        subject: r.syllabus_scope,
        currentCycle: r.current_cycle ?? 1,
        dueCount: r.due_count,
        blindSpots: r.blind_spots,
        penaltyPct: r.penalty,
        effective: r.composite_score === null ? null : effectiveConfidence(r.composite_score, [r.penalty]),
        latest: r.composite_score === null ? null : { gli: r.gli, ddts: r.ddts, clbsState: r.clbs_state, composite: r.composite_score },
      })),
      history,
      series,
      examResults: [...examMap.values()],
      upcomingTests: upcoming.map((u) => ({ id: u.id, title: u.title, dueAt: new Date(u.due_at).toISOString(), status: u.status, chapterTitle: u.chapter_title, subject: u.subject })),
    });
  });
}