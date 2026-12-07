import type { BloomLevel } from "./schemas";

export const BLOOM_RANK: Record<BloomLevel, number> = {
  Remember: 1,
  Understand: 2,
  Apply: 3,
  Analyze: 4,
  Evaluate: 5,
  Create: 6,
};

export const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** Models sometimes answer 85 or 85% for a 0..1 score. Accept both. */
export const normalizeUnit = (x: number) => clamp01(x > 1 && x <= 100 ? x / 100 : x);

/** Weighted mean that ignores missing components and renormalises the weights. */
export function weightedMean(parts: Array<[number | null | undefined, number]>): number | null {
  let sum = 0;
  let w = 0;
  for (const [v, weight] of parts) {
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    sum += v * weight;
    w += weight;
  }
  return w === 0 ? null : sum / w;
}

/* ---------------- GLI: Generative Learning Index (0-100) ---------------- */
export type GliInput = {
  bloomRanks: number[]; // ranks 1..6 of the student's validated questions
  bloomWeights?: number[]; // same length; questions that cover a whole paragraph count more
  nodeCoverage: number; // 0..1 share of the passage's nodes covered by questions
  reconstructionFidelity: number | null; // 0..1 from the latest reverse reconstruction
  hintFreeRecall: number | null; // 0..1 share of practice answers given without hints
};

export function computeGLI(i: GliInput) {
  const w = i.bloomWeights && i.bloomWeights.length === i.bloomRanks.length ? i.bloomWeights : i.bloomRanks.map(() => 1);
  const wSum = w.reduce((a, b) => a + b, 0);
  const meanRank = wSum ? i.bloomRanks.reduce((a, r, k) => a + r * w[k], 0) / wSum : 0;
  const bloomDepth = i.bloomRanks.length ? clamp01((meanRank - 1) / 5) : 0;
  const v = weightedMean([
    [bloomDepth, 0.35],
    [clamp01(i.nodeCoverage), 0.3],
    [i.reconstructionFidelity, 0.2],
    [i.hintFreeRecall, 0.15],
  ]);
  return { gli: Math.round(100 * (v ?? 0) * 10) / 10, components: { bloomDepth, nodeCoverage: i.nodeCoverage, reconstructionFidelity: i.reconstructionFidelity, hintFreeRecall: i.hintFreeRecall } };
}

/* ---------------- CLBS: Cognitive Load Balance Score ---------------- */
export type ClbsState = "overloaded" | "optimal" | "underloaded";
export type ClbsInput = {
  latencyRatio: number; // actual time / expected time (1 = as expected)
  revisionChurn: number; // revisions per question
  scaffoldDependency: number; // 0..1
};

export function computeCLBS(i: ClbsInput) {
  const load = clamp01(0.4 * clamp01(i.latencyRatio / 2) + 0.3 * clamp01(i.revisionChurn / 3) + 0.3 * clamp01(i.scaffoldDependency));
  const state: ClbsState = load > 0.66 ? "overloaded" : load < 0.25 ? "underloaded" : "optimal";
  const balance = clamp01(1 - Math.abs(load - 0.45) / 0.55);
  return { load, state, balance };
}

/* ---------------- DDTS: Desirable Difficulty & Transfer Score ---------------- */
export const CYCLE_WEIGHT: Record<number, number> = { 1: 0.5, 2: 1, 3: 1.5, 4: 1.5 };

export type Attempt = { cycle: number; accuracy: number; weight?: number }; // accuracy already penalised for hints, chronological; weight = question coverage weight

export function computeDDTS(attempts: Attempt[]) {
  if (attempts.length === 0) return { ddts: 0, components: { mutationAccuracy: null, transferDelta: null, spacingStability: null } };
  let num = 0;
  let den = 0;
  for (const a of attempts) {
    const w = (CYCLE_WEIGHT[a.cycle] ?? 1) * (a.weight ?? 1);
    num += a.accuracy * w;
    den += w;
  }
  const mutationAccuracy = clamp01(num / den);

  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const c1 = attempts.filter((a) => a.cycle === 1).map((a) => a.accuracy);
  const later = attempts.filter((a) => a.cycle >= 2).map((a) => a.accuracy);
  const transferDelta = c1.length && later.length ? clamp01(0.5 + (mean(later) - mean(c1))) : null;

  const recent = attempts.slice(-6).map((a) => a.accuracy);
  let spacingStability: number | null = null;
  if (recent.length >= 3) {
    const m = mean(recent);
    const sd = Math.sqrt(mean(recent.map((x) => (x - m) ** 2)));
    spacingStability = clamp01(1 - 2 * sd);
  }
  const v = weightedMean([
    [mutationAccuracy, 0.5],
    [transferDelta, 0.3],
    [spacingStability, 0.2],
  ]);
  return { ddts: Math.round(100 * (v ?? 0) * 10) / 10, components: { mutationAccuracy, transferDelta, spacingStability } };
}

/* ---------------- Composite mastery and spacing ---------------- */
export function compositeMastery(gli: number, ddts: number, clbsBalance: number): number {
  return Math.round(Math.min(100, Math.max(0, 0.45 * gli + 0.35 * ddts + 0.2 * 100 * clbsBalance)) * 10) / 10;
}

const BASE_INTERVAL_DAYS = [1, 3, 7, 16];

/** Next review gap in days for a question of `cycle`, scaled by composite mastery. */
export function nextIntervalDays(cycle: number, composite: number, accuracy?: number): number {
  if (accuracy !== undefined && accuracy < 0.5) return 1;
  const base = BASE_INTERVAL_DAYS[Math.min(4, Math.max(1, cycle)) - 1];
  const factor = Math.min(1.8, Math.max(0.4, composite / 60));
  return Math.max(1, Math.round(base * factor));
}

/** Longest-increasing-subsequence based order score: 1 = exact order, 0 = unrelated. */
export function orderScore(expected: string[], given: string[]): number {
  const pos = new Map(expected.map((k, i) => [k, i]));
  const seq = given.map((k) => pos.get(k)).filter((x): x is number => x !== undefined);
  if (expected.length <= 1) return 1;
  const tails: number[] = [];
  for (const x of seq) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return clamp01(tails.length / expected.length);
}
