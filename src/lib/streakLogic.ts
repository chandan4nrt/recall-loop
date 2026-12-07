/** Pure streak rules (no database). Dates are 'YYYY-MM-DD' in the student's own timezone. */
export type StreakState = {
  current: number;
  best: number;
  lastGoalDate: string | null;
  freezes: number;
  brokenStreak: number;
  brokenOn: string | null;
  brokenGap: number;
};

export const DAILY_GOAL_XP = 30;
export const MAX_FREEZES = 2;

export const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export type SettleEvent = { type: "freeze_used" } | { type: "broken"; previousStreak: number; missedDays: number };

/** Applies what happened while the student was away. A freeze covers exactly one missed day. */
export function settle(s: StreakState, today: string): { state: StreakState; events: SettleEvent[] } {
  if (!s.lastGoalDate || s.current === 0) return { state: s, events: [] };
  const gap = dayDiff(today, s.lastGoalDate);
  if (gap <= 1) return { state: s, events: [] };
  if (gap === 2 && s.freezes > 0) {
    return { state: { ...s, freezes: s.freezes - 1, lastGoalDate: addDays(today, -1) }, events: [{ type: "freeze_used" }] };
  }
  return {
    state: { ...s, current: 0, brokenStreak: s.current, brokenOn: today, brokenGap: gap },
    events: [{ type: "broken", previousStreak: s.current, missedDays: gap - 1 }],
  };
}

/** Call once per day when the daily goal is first reached (after `settle`). */
export function onGoalMet(s: StreakState, today: string): StreakState {
  if (s.lastGoalDate === today) return s;
  const next = s.current + 1;
  return {
    ...s,
    current: next,
    best: Math.max(s.best, next),
    lastGoalDate: today,
    freezes: next % 7 === 0 ? Math.min(MAX_FREEZES, s.freezes + 1) : s.freezes,
  };
}

/** Repair window: right after a short break, doubling the daily goal restores the streak. */
export function canRepair(s: StreakState, today: string, dayXp: number): boolean {
  return s.brokenStreak > 0 && s.brokenOn === today && s.brokenGap <= 3 && dayXp >= 2 * DAILY_GOAL_XP;
}

export function repair(s: StreakState, today: string): StreakState {
  const next = s.brokenStreak + 1;
  return { ...s, current: next, best: Math.max(s.best, next), lastGoalDate: today, brokenStreak: 0, brokenOn: null, brokenGap: 0 };
}

/** Confidence lost on the last completed chapter: 10 points per missed day, capped at 30. */
export const penaltyPct = (missedDays: number) => Math.min(30, Math.max(0, 10 * missedDays));

export const levelFor = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;

export function effectiveConfidence(composite: number, activePenaltyPcts: number[]): number {
  const total = Math.min(100, activePenaltyPcts.reduce((a, b) => a + b, 0));
  return Math.round(composite * (1 - total / 100) * 10) / 10;
}
