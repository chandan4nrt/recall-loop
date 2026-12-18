import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody } from "@/lib/api";
import { assertClassManager } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { json, sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { DEFAULT_PENALTIES, validatePenaltyConfig } from "@/lib/hints";
import { ClassPatchBody } from "@/lib/schemas";
import { getSettings } from "@/lib/settings";
import { parseRecipe } from "@/lib/quizSelect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const idOf = async (ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid id.");
  return id;
};

/** Class details: owner teacher or admin. Shows settings, assigned passages, and per-student progress (aggregates only, never answers). */
export async function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const id = await idOf(ctx);
    await assertClassManager(user, id);

    const cls = await sql<{ name: string; join_code: string; teacher_id: string | null; teacher: string | null; hint_penalties: unknown; quiz_days: number; quiz_recipe: unknown; streak_penalty_enabled: boolean; camera_check: boolean }[]>`
      SELECT c.name, c.join_code, c.teacher_id, t.display_name AS teacher, c.hint_penalties, c.quiz_days, c.quiz_recipe, c.streak_penalty_enabled, c.camera_check
      FROM classes c LEFT JOIN users t ON t.id = c.teacher_id WHERE c.id = ${id}`;
    const pen = validatePenaltyConfig(cls[0].hint_penalties);
    const ownerId = cls[0].teacher_id;

    const assigned = await sql<{ id: string; title: string; chapter_title: string; hints_ready: boolean }[]>`
      SELECT p.id, p.title, c.title AS chapter_title,
             (SELECT count(*) >= 4 FROM hint_assets h WHERE h.passage_id = p.id) AS hints_ready
      FROM passage_classes pc JOIN passages p ON p.id = pc.passage_id JOIN chapters c ON c.id = p.chapter_id
      WHERE pc.class_id = ${id} ORDER BY pc.assigned_at`;

    const available = await sql<{ id: string; title: string; chapter_title: string }[]>`
      SELECT p.id, p.title, c.title AS chapter_title
      FROM passages p JOIN chapters c ON c.id = p.chapter_id
      WHERE p.owner_id = ${ownerId} AND NOT EXISTS (SELECT 1 FROM passage_classes pc WHERE pc.passage_id = p.id AND pc.class_id = ${id})
      ORDER BY p.created_at DESC`;

    const students = await sql<
      { id: string; display_name: string; email: string; avg_mastery: number | null; due_count: number; blind_spots: number; avg_hint_level: number | null; answers: number; last_active: Date | null }[]
    >`
      SELECT u.id, u.display_name, u.email,
        (SELECT avg(t.composite_score)::float FROM (
           SELECT DISTINCT ON (mt.passage_id) mt.composite_score FROM mastery_telemetry mt
           WHERE mt.user_id = u.id AND mt.passage_id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${id})
           ORDER BY mt.passage_id, mt.created_at DESC) t) AS avg_mastery,
        (SELECT count(*)::int FROM mutated_questions m WHERE m.user_id = u.id AND m.due_at <= now()
           AND m.passage_id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${id})) AS due_count,
        (SELECT count(*)::int FROM student_questions s WHERE s.user_id = u.id AND s.high_confidence_blind_spot
           AND s.passage_id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${id})) AS blind_spots,
        (SELECT avg(r.hint_level)::float FROM review_events r JOIN mutated_questions m ON m.id = r.mutated_question_id
           WHERE r.user_id = u.id AND m.passage_id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${id})) AS avg_hint_level,
        (SELECT count(*)::int FROM review_events r JOIN mutated_questions m ON m.id = r.mutated_question_id
           WHERE r.user_id = u.id AND m.passage_id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${id})) AS answers,
        (SELECT max(r.created_at) FROM review_events r WHERE r.user_id = u.id) AS last_active
      FROM class_members cm JOIN users u ON u.id = cm.student_id
      WHERE cm.class_id = ${id} ORDER BY u.display_name`;

    const integrity = await sql<{ id: string; title: string; student: string; completed_at: Date | null; tab_away: number; face_missing: number; multiple_faces: number; camera_blocked: number; declined: number }[]>`
      SELECT z.id, z.title, u.display_name AS student, z.completed_at,
        count(*) FILTER (WHERE e.kind = 'tab_away')::int AS tab_away, count(*) FILTER (WHERE e.kind = 'face_missing')::int AS face_missing,
        count(*) FILTER (WHERE e.kind = 'multiple_faces')::int AS multiple_faces, count(*) FILTER (WHERE e.kind = 'camera_blocked')::int AS camera_blocked,
        count(*) FILTER (WHERE e.kind IN ('camera_declined','camera_unavailable'))::int AS declined
      FROM quizzes z JOIN users u ON u.id = z.user_id LEFT JOIN quiz_integrity_events e ON e.quiz_id = z.id
      WHERE z.status = 'done' AND z.passage_id IN (SELECT passage_id FROM passage_classes WHERE class_id = ${id}) AND z.user_id IN (SELECT student_id FROM class_members WHERE class_id = ${id})
      GROUP BY z.id, u.display_name ORDER BY z.completed_at DESC LIMIT 40`;

    const passageStats = await sql<{ passage_id: string; started: number; avg_mastery: number | null }[]>`
      SELECT pc.passage_id,
        (SELECT count(DISTINCT mt.user_id)::int FROM mastery_telemetry mt WHERE mt.passage_id = pc.passage_id
           AND mt.user_id IN (SELECT student_id FROM class_members WHERE class_id = ${id})) AS started,
        (SELECT avg(x.composite_score)::float FROM (
           SELECT DISTINCT ON (mt.user_id) mt.composite_score FROM mastery_telemetry mt
           WHERE mt.passage_id = pc.passage_id AND mt.user_id IN (SELECT student_id FROM class_members WHERE class_id = ${id})
           ORDER BY mt.user_id, mt.created_at DESC) x) AS avg_mastery
      FROM passage_classes pc WHERE pc.class_id = ${id}`;
    const stat = new Map(passageStats.map((r) => [r.passage_id, r]));

    return NextResponse.json({
      id,
      name: cls[0].name,
      joinCode: cls[0].join_code,
      teacher: cls[0].teacher,
      teacherId: cls[0].teacher_id,
      hintPenalties: pen.ok ? pen.value : DEFAULT_PENALTIES,
      quizDays: cls[0].quiz_days,
      quizRecipe: parseRecipe(cls[0].quiz_recipe),
      streakPenaltyEnabled: cls[0].streak_penalty_enabled,
      cameraCheck: cls[0].camera_check,
      allowCameraCheck: (await getSettings()).allowCameraCheck,
      integrity: integrity.map((r) => ({ quizId: r.id, title: r.title, student: r.student, completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null, tabAway: r.tab_away, faceMissing: r.face_missing, multipleFaces: r.multiple_faces, cameraBlocked: r.camera_blocked, cameraDeclined: r.declined })),
      passages: assigned.map((p) => ({
        id: p.id,
        title: p.title || p.chapter_title,
        chapterTitle: p.chapter_title,
        hintsReady: p.hints_ready,
        studentsStarted: stat.get(p.id)?.started ?? 0,
        avgMastery: stat.get(p.id)?.avg_mastery ?? null,
      })),
      availablePassages: available.map((p) => ({ id: p.id, title: p.title || p.chapter_title, chapterTitle: p.chapter_title })),
      students: students.map((s) => ({
        id: s.id,
        name: s.display_name,
        email: s.email,
        avgMastery: s.avg_mastery,
        dueCount: s.due_count,
        blindSpots: s.blind_spots,
        avgHintLevel: s.avg_hint_level,
        answers: s.answers,
        lastActive: s.last_active ? new Date(s.last_active).toISOString() : null,
      })),
    });
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const id = await idOf(ctx);
    await assertClassManager(user, id);
    const p = await parseBody(req, ClassPatchBody);
    if (!p.ok) return p.res;
    const b = p.data;
    if (b.name) await sql`UPDATE classes SET name = ${b.name} WHERE id = ${id}`;
    if (b.teacherId !== undefined) {
      if (user.role !== "admin") throw new HttpError(403, "Only administrators can assign a teacher to a class.");
      if (b.teacherId === null) {
        await sql`UPDATE classes SET teacher_id = NULL WHERE id = ${id}`;
      } else {
        const t = await sql<{ id: string }[]>`SELECT id FROM users WHERE id = ${b.teacherId} AND role = 'teacher' AND email IS NOT NULL AND NOT disabled`;
        if (!t[0]) throw new HttpError(400, "Pick a valid teacher for this class.");
        await sql`UPDATE classes SET teacher_id = ${b.teacherId} WHERE id = ${id}`;
      }
    }
    if (b.hintPenalties) {
      const v = validatePenaltyConfig(b.hintPenalties);
      if (!v.ok) throw new HttpError(400, v.error);
      await sql`UPDATE classes SET hint_penalties = ${json(v.value)} WHERE id = ${id}`;
    }
    if (b.quizDays !== undefined) await sql`UPDATE classes SET quiz_days = ${b.quizDays} WHERE id = ${id}`;
    if (b.quizRecipe) await sql`UPDATE classes SET quiz_recipe = ${json(b.quizRecipe)} WHERE id = ${id}`;
    if (b.streakPenaltyEnabled !== undefined) await sql`UPDATE classes SET streak_penalty_enabled = ${b.streakPenaltyEnabled} WHERE id = ${id}`;
    if (b.cameraCheck !== undefined) {
      if (b.cameraCheck && !(await getSettings()).allowCameraCheck) throw new HttpError(400, "Camera checks are turned off for this school.", "Ask an administrator to allow them.");
      await sql`UPDATE classes SET camera_check = ${b.cameraCheck} WHERE id = ${id}`;
    }
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireRole("teacher", "admin");
    const id = await idOf(ctx);
    await assertClassManager(user, id);
    await sql`DELETE FROM classes WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  });
}
