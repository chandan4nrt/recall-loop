import { CATEGORY, type Category, type Format } from "./grading";

export type Recipe = { title: number; rearrange: number; objective: number; subjective: number };
export const DEFAULT_RECIPE: Recipe = { title: 1, rearrange: 1, objective: 4, subjective: 2 };

export function parseRecipe(raw: unknown): Recipe {
  const r = (raw ?? {}) as Partial<Record<keyof Recipe, unknown>>;
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 8 ? v : d);
  return { title: n(r.title, 1), rearrange: n(r.rearrange, 1), objective: n(r.objective, 4), subjective: n(r.subjective, 2) };
}

export type PoolItem = { id: string; format: Format; difficulty: number; nodeKeys: string[]; timesAsked: number };
export type SelectContext = { criticalNodeKeys: Set<string>; weakNodeKeys: Set<string>; targetDifficulty: number };

const ORDER: Category[] = ["title", "rearrange", "objective", "subjective"];

/**
 * Picks questions for a quiz: cover critical ideas first, then weak ideas, then keep difficulty near the
 * student's stretch level, preferring questions not asked recently. Returns what is still missing per category.
 */
export function selectQuestions(pool: PoolItem[], recipe: Recipe, ctx: SelectContext): { selected: PoolItem[]; missing: Record<Category, number> } {
  const covered = new Set<string>();
  const selected: PoolItem[] = [];
  const missing: Record<Category, number> = { title: 0, rearrange: 0, objective: 0, subjective: 0 };

  for (const cat of ORDER) {
    const want = recipe[cat];
    const candidates = pool.filter((p) => CATEGORY[p.format] === cat && !selected.includes(p));
    for (let i = 0; i < want; i++) {
      if (!candidates.length) {
        missing[cat] += want - i;
        break;
      }
      const score = (p: PoolItem) => {
        const newCritical = p.nodeKeys.filter((k) => ctx.criticalNodeKeys.has(k) && !covered.has(k)).length;
        const weak = p.nodeKeys.filter((k) => ctx.weakNodeKeys.has(k)).length;
        return 3 * newCritical + 2 * weak + (1 - Math.min(4, Math.abs(p.difficulty - ctx.targetDifficulty)) / 4) + 1 / (1 + p.timesAsked);
      };
      candidates.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
      const pick = candidates.shift()!;
      selected.push(pick);
      pick.nodeKeys.forEach((k) => covered.add(k));
    }
  }
  return { selected, missing };
}
