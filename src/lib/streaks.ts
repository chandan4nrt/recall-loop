import { headers } from "next/headers";
import { json, sql } from "./db";
import { getScheduleConfig } from "./schedule";
import { DAILY_GOAL_XP, canRepair, effectiveConfidence, levelFor, onGoalMet, penaltyPct, repair, settle, type StreakState } from "./streakLogic";

export type Notice =
  | { type: "broken"; previousStreak: number; missedDays: number; penalty?: { passageId: string; title: string; pct: number } }
  | { type: "freeze_used" }
  | { type: "repaired" };

export async function requestTz(): Promise<string> {
  const tz = (await headers()).get("x-timezone");
  if (tz) {
    try {
      new Intl.DateTimeFormat("en-CA", { timeZone: tz });
      return tz;
    } catch {
      /* invalid timezone */
    }
  }
  return "UTC";
}

export const todayIn = (tz: string, now: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

type Row = { current_streak: number; best_streak: number; last_goal_date: string | null; freezes: number; xp: number; broken_streak: number; broken_on: string | null; broken_gap: number; notice: Notice | null };

async function load(userId: string): Promise<{ state: StreakState; xp: number; notice: Notice | null }> {
  await sql`INSERT INTO user_streaks (user_id) VALUES (${userId}) ON CONFLICT DO NOTHING`;
  const r = await sql<Row[]>`
    SELECT current_streak, best_streak, last_goal_date::text, freezes, xp, broken_streak, broken_on::text, broken_gap, notice FROM user_streaks WHERE user_id = ${userId}`;
  const x = r[0];
  return { state: { current: x.current_streak, best: x.best_streak, lastGoalDate: x.last_goal_date, freezes: x.freezes, brokenStreak: x.broken_streak, brokenOn: x.broken_on, brokenGap: x.broken_gap }, xp: x.xp, notice: x.notice };
}

async function save(userId: string, s: StreakState, notice: Notice | null | undefined, xpAdd = 0) {
  await sql`
    UPDATE user_streaks SET current_streak = ${s.current}, best_streak = ${s.best}, last_goal_date = ${s.lastGoalDate}, freezes = ${s.freezes},
      broken_streak = ${s.brokenStreak}, broken_on = ${s.brokenOn}, broken_gap = ${s.brokenGap}, xp = xp + ${xpAdd},
      notice = ${notice === undefined ? sql`notice` : notice === null ? null : json(notice)}
    WHERE user_id = ${userId}`;
}

async function lastCompletedPassage(userId: string): Promise<{ id: string; title: string } | null> {
  const done = await sql<{ id: string; title: string }[]>`
    SELECT p.id, coalesce(nullif(p.title, ''), c.title) AS title
    FROM passage_progress pp JOIN passages p ON p.id = pp.passage_id JOIN chapters c ON c.id = p.chapter_id
    WHERE pp.user_id = ${userId} AND pp.completed_at IS NOT NULL ORDER BY pp.completed_at DESC LIMIT 1`;
  if (done[0]) return done[0];
  const recent = await sql<{ id: string; title: string }[]>`
    SELECT p.id, coalesce(nullif(p.title, ''), c.title) AS title
    FROM mastery_telemetry t JOIN passages p ON p.id = t.passage_id JOIN chapters c ON c.id = p.chapter_id
    WHERE t.user_id = ${userId} ORDER BY t.created_at DESC LIMIT 1`;
  return recent[0] ?? null;
}

/** A broken streak lowers confidence on the last finished chapter and puts its questions back in the queue. */
async function applyBreakPenalty(userId: string, missedDays: number): Promise<{ passageId: string; title: string; pct: number } | undefined> {
  const pct = penaltyPct(missedDays);
  if (pct <= 0) return undefined;
  const last = await lastCompletedPassage(userId);
  if (!last) return undefined;
  if (!(await getScheduleConfig(userId, last.id)).streakPenaltyEnabled) return undefined;
  await sql`INSERT INTO confidence_penalties (user_id, passage_id, pct) VALUES (${userId}, ${last.id}, ${pct})`;
  await sql`UPDATE mutated_questions SET due_at = now() WHERE user_id = ${userId} AND passage_id = ${last.id} AND due_at > now()`;
  return { passageId: last.id, title: last.title, pct };
}

export async function settleStreak(userId: string, tz: string) {
  const { state, xp, notice } = await load(userId);
  const { state: next, events } = settle(state, todayIn(tz));
  if (!events.length) return { state, xp, notice };
  let n: Notice | null = notice;
  for (const e of events) {
    if (e.type === "freeze_used") n = { type: "freeze_used" };
    else n = { type: "broken", previousStreak: e.previousStreak, missedDays: e.missedDays, penalty: await applyBreakPenalty(userId, e.missedDays) };
  }
  await save(userId, next, n);
  return { state: next, xp, notice: n };
}

/** Adds XP for today. Reaching the daily goal extends the streak; doubling it right after a short break repairs it. */
export async function awardXp(userId: string, tz: string, points: number) {
  if (points <= 0) return null;
  const today = todayIn(tz);
  const settled = await settleStreak(userId, tz);
  const row = await sql<{ xp: number }[]>`
    INSERT INTO daily_xp (user_id, day, xp) VALUES (${userId}, ${today}, ${points})
    ON CONFLICT (user_id, day) DO UPDATE SET xp = daily_xp.xp + EXCLUDED.xp RETURNING xp`;
  const dayXp = row[0].xp;
  let state = settled.state;
  let notice: Notice | null | undefined;
  if (dayXp >= DAILY_GOAL_XP && state.lastGoalDate !== today) state = onGoalMet(state, today);
  if (canRepair(state, today, dayXp)) {
    state = repair(state, today);
    await sql`UPDATE confidence_penalties SET cleared_at = now() WHERE user_id = ${userId} AND cleared_at IS NULL AND reason = 'streak_broken'`;
    notice = { type: "repaired" };
  }
  await save(userId, state, notice, points);
  return { dayXp, goalMet: dayXp >= DAILY_GOAL_XP, streak: state.current };
}

/** Best effort: XP should never make an answer fail. */
export async function tryAward(userId: string, points: number) {
  try {
    return await awardXp(userId, await requestTz(), points);
  } catch (e) {
    console.error("[xp]", e);
    return null;
  }
}

/** Penalties clear after a real revision: three or more answers on the chapter since the penalty, averaging 60% or better. */
export async function clearPenaltyIfRevised(userId: string, passageId: string) {
  const r = await sql<{ n: number; avg: number | null }[]>`
    SELECT count(*)::int AS n, avg(e.accuracy * e.marks_fraction)::float AS avg
    FROM review_events e JOIN mutated_questions m ON m.id = e.mutated_question_id
    WHERE e.user_id = ${userId} AND m.passage_id = ${passageId}
      AND e.created_at > (SELECT min(created_at) FROM confidence_penalties WHERE user_id = ${userId} AND passage_id = ${passageId} AND cleared_at IS NULL)`;
  if ((r[0]?.n ?? 0) >= 3 && (r[0]?.avg ?? 0) >= 0.6) {
    await sql`UPDATE confidence_penalties SET cleared_at = now() WHERE user_id = ${userId} AND passage_id = ${passageId} AND cleared_at IS NULL`;
    return true;
  }
  return false;
}

export async function getProgress(userId: string, tz: string) {
  const { state, xp, notice } = await settleStreak(userId, tz);
  const today = todayIn(tz);
  const dayRow = await sql<{ xp: number }[]>`SELECT xp FROM daily_xp WHERE user_id = ${userId} AND day = ${today}`;
  const dayXp = dayRow[0]?.xp ?? 0;

  const pens = await sql<{ passage_id: string; title: string; pct: number; composite: number | null }[]>`
    SELECT cp.passage_id, coalesce(nullif(p.title, ''), c.title) AS title, sum(cp.pct)::float AS pct,
      (SELECT t.composite_score FROM mastery_telemetry t WHERE t.user_id = cp.user_id AND t.passage_id = cp.passage_id ORDER BY t.created_at DESC LIMIT 1) AS composite
    FROM confidence_penalties cp JOIN passages p ON p.id = cp.passage_id JOIN chapters c ON c.id = p.chapter_id
    WHERE cp.user_id = ${userId} AND cp.cleared_at IS NULL GROUP BY cp.passage_id, cp.user_id, p.title, c.title`;

  const counts = await sql<{ answers: number; quizzes: number; resolved: number; entries: number; dots: number }[]>`
    SELECT (SELECT count(*)::int FROM review_events WHERE user_id = ${userId}) AS answers,
           (SELECT count(*)::int FROM quizzes WHERE user_id = ${userId} AND status = 'done') AS quizzes,
           (SELECT count(*)::int FROM confusions WHERE user_id = ${userId} AND status = 'resolved') AS resolved,
           (SELECT count(*)::int FROM dictionary_entries WHERE user_id = ${userId}) AS entries,
           (SELECT count(*)::int FROM idea_links WHERE user_id = ${userId} AND score >= 0.6) AS dots`;
  const c = counts[0];
  return {
    streak: { current: state.current, best: state.best, freezes: state.freezes, brokenStreak: state.brokenStreak },
    xp,
    level: levelFor(xp),
    goal: { target: DAILY_GOAL_XP, today: dayXp, met: dayXp >= DAILY_GOAL_XP },
    notice,
    revisionNeeded: pens.map((p) => ({ passageId: p.passage_id, title: p.title, penaltyPct: p.pct, confidence: p.composite === null ? null : effectiveConfidence(p.composite, [p.pct]), storedConfidence: p.composite })),
    badges: [
      { id: "first-answer", label: "First answer", earned: c.answers > 0 },
      { id: "first-quiz", label: "First quiz finished", earned: c.quizzes > 0 },
      { id: "week-streak", label: "7-day streak", earned: state.best >= 7 },
      { id: "doubts", label: "3 doubts cleared", earned: c.resolved >= 3 },
      { id: "wordsmith", label: "10 words in your dictionary", earned: c.entries >= 10 },
      { id: "dots", label: "3 ideas connected", earned: c.dots >= 3 },
    ],
  };
}
