/** Hint ladder used by the blank-out screen and practice. Penalties are cumulative and teacher-adjustable. */
export const HINT_LADDER = [
  { level: 1, kind: "keyword", label: "Keyword cue" },
  { level: 2, kind: "flowchart", label: "Flowchart skeleton" },
  { level: 3, kind: "image", label: "Diagram with hidden parts" },
  { level: 4, kind: "worked", label: "Worked flowchart" },
] as const;

export type PenaltyConfig = {
  /** Total % of marks lost once this level (index 0 = hint 1) has been opened. Never decreases. */
  cumulativePct: [number, number, number, number];
  /** Marks never drop below this %. */
  floorPct: number;
};

export const DEFAULT_PENALTIES: PenaltyConfig = { cumulativePct: [5, 15, 25, 40], floorPct: 20 };
export const MARK_FLOOR_PCT = DEFAULT_PENALTIES.floorPct;

export function validatePenaltyConfig(c: unknown): { ok: true; value: PenaltyConfig } | { ok: false; error: string } {
  const v = c as { cumulativePct?: unknown; floorPct?: unknown } | null;
  if (!v || !Array.isArray(v.cumulativePct) || v.cumulativePct.length !== 4) return { ok: false, error: "Give four penalty values, one per hint." };
  const arr = v.cumulativePct as unknown[];
  if (!arr.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 95)) return { ok: false, error: "Penalties must be numbers from 0 to 95." };
  const nums = arr as number[];
  if (nums.some((x, i) => i > 0 && x < nums[i - 1])) return { ok: false, error: "Each hint must cost at least as much in total as the one before it." };
  if (typeof v.floorPct !== "number" || !Number.isFinite(v.floorPct) || v.floorPct < 0 || v.floorPct > 60) return { ok: false, error: "The marks floor must be between 0 and 60." };
  return { ok: true, value: { cumulativePct: nums as PenaltyConfig["cumulativePct"], floorPct: v.floorPct } };
}

export function cumulativePenaltyPct(maxLevelUsed: number, cfg: PenaltyConfig = DEFAULT_PENALTIES): number {
  if (maxLevelUsed <= 0) return 0;
  return cfg.cumulativePct[Math.min(maxLevelUsed, 4) - 1];
}

/** Fraction of marks the student can still earn (never below the floor). */
export function marksFraction(maxLevelUsed: number, cfg: PenaltyConfig = DEFAULT_PENALTIES): number {
  return Math.max(cfg.floorPct, 100 - cumulativePenaltyPct(maxLevelUsed, cfg)) / 100;
}

export function incrementalCostPct(currentMax: number, level: number, cfg: PenaltyConfig = DEFAULT_PENALTIES): number {
  const before = marksFraction(currentMax, cfg);
  const after = marksFraction(level, cfg);
  return Math.max(0, Math.round((before - after) * 1000) / 10);
}

/** Levels must be unlocked in order. Re-opening an already unlocked level is free. */
export function checkRequestedLevel(currentMax: number, requested: number): { ok: true; free: boolean } | { ok: false; reason: string } {
  if (requested < 1 || requested > HINT_LADDER.length) return { ok: false, reason: "Unknown hint level." };
  if (requested <= currentMax) return { ok: true, free: true };
  if (requested === currentMax + 1) return { ok: true, free: false };
  return { ok: false, reason: `Unlock hint ${currentMax + 1} first. Hints open in order.` };
}
