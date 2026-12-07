import { sql } from "./db";
import { parseRecipe, type Recipe } from "./quizSelect";
import { getSettings } from "./settings";

export type ScheduleConfig = { quizDays: number; recipe: Recipe; streakPenaltyEnabled: boolean; cameraCheck: boolean };

/** Quiz timing, recipe and streak rules come from the class that assigned the passage (most recent assignment wins). */
export async function getScheduleConfig(userId: string, passageId: string): Promise<ScheduleConfig> {
  const settings = await getSettings();
  const r = await sql<{ quiz_days: number; quiz_recipe: unknown; streak_penalty_enabled: boolean; camera_check: boolean }[]>`
    SELECT c.quiz_days, c.quiz_recipe, c.streak_penalty_enabled, c.camera_check
    FROM passage_classes pc
    JOIN classes c ON c.id = pc.class_id
    JOIN class_members cm ON cm.class_id = c.id AND cm.student_id = ${userId}
    WHERE pc.passage_id = ${passageId}
    ORDER BY pc.assigned_at DESC LIMIT 1`;
  if (!r[0]) return { quizDays: settings.defaultQuizDays, recipe: parseRecipe(null), streakPenaltyEnabled: true, cameraCheck: false };
  return { quizDays: r[0].quiz_days, recipe: parseRecipe(r[0].quiz_recipe), streakPenaltyEnabled: r[0].streak_penalty_enabled, cameraCheck: r[0].camera_check && settings.allowCameraCheck };
}

/** Day 1 is the day the student's questions are accepted; the content quiz lands `quizDays` later (day 4 by default). */
export async function ensureDay4Quiz(userId: string, passageId: string, title: string): Promise<void> {
  const have = await sql<{ id: string }[]>`SELECT id FROM quizzes WHERE user_id = ${userId} AND passage_id = ${passageId} AND kind = 'day4' LIMIT 1`;
  if (have[0]) return;
  const cfg = await getScheduleConfig(userId, passageId);
  await sql`
    INSERT INTO quizzes (user_id, passage_id, kind, title, due_at, status)
    VALUES (${userId}, ${passageId}, 'day4', ${`Day ${cfg.quizDays + 1} quiz: ${title}`}, now() + (${cfg.quizDays} * interval '1 day'), 'scheduled')`;
}
