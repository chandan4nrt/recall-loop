import { orderScore } from "./scoring";

export const FORMATS = ["mcq", "true_false", "fill_blank", "match_pairs", "rearrange", "title_recall", "short_answer", "long_answer", "error_spot", "scenario"] as const;
export type Format = (typeof FORMATS)[number];
export type Category = "title" | "rearrange" | "objective" | "subjective";

export const CATEGORY: Record<Format, Category> = {
  mcq: "objective",
  true_false: "objective",
  fill_blank: "objective",
  match_pairs: "objective",
  rearrange: "rearrange",
  title_recall: "title",
  short_answer: "subjective",
  long_answer: "subjective",
  error_spot: "subjective",
  scenario: "subjective",
};

export const DEFAULT_MARKS: Record<Format, number> = { mcq: 1, true_false: 1, fill_blank: 1, match_pairs: 2, rearrange: 2, title_recall: 1, short_answer: 2, long_answer: 4, error_spot: 3, scenario: 3 };

export const FORMAT_LABEL: Record<Format, string> = {
  mcq: "Multiple choice",
  true_false: "True or false",
  fill_blank: "Fill in the blank",
  match_pairs: "Match the pairs",
  rearrange: "Put in order",
  title_recall: "Chapter or section title",
  short_answer: "Short answer",
  long_answer: "Long answer",
  error_spot: "Spot the error",
  scenario: "Scenario",
};

export const isFormat = (s: string): s is Format => (FORMATS as readonly string[]).includes(s);
export const isSubjective = (f: Format) => CATEGORY[f] === "subjective";

/* ---------------- text matching ---------------- */

export const normText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Equal after normalising, or one typo away for longer answers. */
export function fuzzyEqual(a: string, b: string): boolean {
  const x = normText(a);
  const y = normText(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 5 && levenshtein(x, y) <= 1;
}

export function titleSimilarity(a: string, b: string): number {
  const ta = new Set(normText(a).split(" ").filter(Boolean));
  const tb = new Set(normText(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

/* ---------------- building and validating questions ---------------- */

export type RawQuestion = {
  format: string;
  prompt: string;
  options?: string[];
  correctOption?: number;
  statementIsTrue?: boolean;
  acceptedAnswers?: string[];
  items?: string[];
  pairs?: { left: string; right: string }[];
  rubric?: string[];
  modelAnswer?: string;
  explanation?: string;
};

export type StoredQuestion = { format: Format; prompt: string; options: unknown; answer: unknown; rubric: string[]; explanation: string; marks: number };

const shuffle = <T,>(xs: T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clean = (xs: string[] | undefined) => (xs ?? []).map((x) => String(x).trim()).filter(Boolean);
const uniq = (xs: string[]) => [...new Set(xs.map((x) => normText(x)))].length === xs.length;

export function normalizeQuestion(raw: RawQuestion): { ok: true; q: StoredQuestion } | { ok: false; error: string } {
  const format = raw.format.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!isFormat(format)) return { ok: false, error: `Unknown format "${raw.format}".` };
  const prompt = (raw.prompt ?? "").trim();
  if (prompt.length < 5) return { ok: false, error: "The question text is too short." };
  const explanation = (raw.explanation ?? "").trim();
  const marks = DEFAULT_MARKS[format];
  const base = { format, prompt, explanation, marks, rubric: [] as string[] };

  switch (format) {
    case "mcq": {
      const opts = clean(raw.options).slice(0, 5);
      if (opts.length < 3 || !uniq(opts)) return { ok: false, error: "Give 3 to 5 different options." };
      const ci = raw.correctOption;
      if (typeof ci !== "number" || !Number.isInteger(ci) || ci < 0 || ci >= opts.length) return { ok: false, error: "Mark which option is correct." };
      const correct = opts[ci];
      const shuffled = shuffle(opts);
      return { ok: true, q: { ...base, options: shuffled, answer: shuffled.indexOf(correct) } };
    }
    case "true_false":
      if (typeof raw.statementIsTrue !== "boolean") return { ok: false, error: "Say whether the statement is true or false." };
      return { ok: true, q: { ...base, options: ["True", "False"], answer: raw.statementIsTrue } };
    case "fill_blank": {
      const answers = clean(raw.acceptedAnswers);
      if (!prompt.includes("___")) return { ok: false, error: "Put ___ where the missing word goes." };
      if (!answers.length) return { ok: false, error: "Give at least one accepted answer." };
      return { ok: true, q: { ...base, options: null, answer: answers } };
    }
    case "match_pairs": {
      const pairs = (raw.pairs ?? []).map((p) => ({ left: String(p.left).trim(), right: String(p.right).trim() })).filter((p) => p.left && p.right).slice(0, 6);
      if (pairs.length < 3 || !uniq(pairs.map((p) => p.left)) || !uniq(pairs.map((p) => p.right))) return { ok: false, error: "Give 3 to 6 pairs with different items." };
      return { ok: true, q: { ...base, options: { left: pairs.map((p) => p.left), right: shuffle(pairs.map((p) => p.right)) }, answer: pairs } };
    }
    case "rearrange": {
      const items = clean(raw.items).slice(0, 8);
      if (items.length < 3 || !uniq(items)) return { ok: false, error: "Give 3 to 8 different items in the correct order." };
      let shuffled = shuffle(items);
      for (let i = 0; i < 5 && shuffled.every((x, k) => x === items[k]); i++) shuffled = shuffle(items);
      return { ok: true, q: { ...base, options: shuffled, answer: items } };
    }
    case "title_recall": {
      const answers = clean(raw.acceptedAnswers);
      if (!answers.length) return { ok: false, error: "Give at least one accepted title." };
      return { ok: true, q: { ...base, options: null, answer: answers } };
    }
    default: {
      const rubric = clean(raw.rubric).slice(0, 6);
      if (!rubric.length) return { ok: false, error: "Give at least one key point a good answer must contain." };
      const model = (raw.modelAnswer ?? "").trim() || rubric.join(" ");
      return { ok: true, q: { ...base, options: null, answer: model, rubric } };
    }
  }
}

/* ---------------- serving and grading ---------------- */

type Row = { format: Format; options: unknown; answer: unknown };

/** What the student may see: never the answer. */
export function studentView(q: { id: string; format: Format; prompt: string; options: unknown; marks: number }) {
  return { id: q.id, format: q.format, prompt: q.prompt, options: q.options, marks: q.marks };
}

export function validateResponse(format: Format, options: unknown, response: unknown): string | null {
  switch (format) {
    case "mcq": {
      const n = (options as string[]).length;
      return Number.isInteger(response) && (response as number) >= 0 && (response as number) < n ? null : "Choose one option.";
    }
    case "true_false":
      return typeof response === "boolean" ? null : "Choose true or false.";
    case "match_pairs": {
      const o = options as { left: string[]; right: string[] };
      return Array.isArray(response) && response.length === o.left.length && response.every((x) => Number.isInteger(x) && x >= 0 && x < o.right.length) ? null : "Match every item.";
    }
    case "rearrange": {
      const o = options as string[];
      return Array.isArray(response) && response.length === o.length && o.every((x) => (response as string[]).includes(x)) ? null : "Put every item in order.";
    }
    default:
      return typeof response === "string" && response.trim().length > 0 && response.length <= 4000 ? null : "Write an answer first.";
  }
}

export function gradeObjective(q: Row, response: unknown): { score: number; feedback: string } {
  switch (q.format) {
    case "mcq":
      return response === q.answer ? { score: 1, feedback: "Correct." } : { score: 0, feedback: "Not this one." };
    case "true_false":
      return response === q.answer ? { score: 1, feedback: "Correct." } : { score: 0, feedback: "Not quite." };
    case "fill_blank": {
      const ok = (q.answer as string[]).some((a) => fuzzyEqual(a, String(response)));
      return ok ? { score: 1, feedback: "Correct." } : { score: 0, feedback: "That word does not fit." };
    }
    case "match_pairs": {
      const o = q.options as { left: string[]; right: string[] };
      const pairs = q.answer as { left: string; right: string }[];
      const picks = response as number[];
      const right = new Map(pairs.map((p) => [p.left, p.right]));
      const correct = o.left.filter((l, i) => normText(o.right[picks[i]]) === normText(right.get(l) ?? "")).length;
      return { score: correct / o.left.length, feedback: `${correct} of ${o.left.length} matched.` };
    }
    case "rearrange": {
      const exp = q.answer as string[];
      const given = response as string[];
      const s = orderScore(exp, given);
      const exact = exp.filter((x, i) => given[i] === x).length / exp.length;
      return { score: Math.round(((s + exact) / 2) * 100) / 100, feedback: s === 1 ? "Perfect order." : "Some items are out of order." };
    }
    case "title_recall": {
      const best = Math.max(...(q.answer as string[]).map((a) => (fuzzyEqual(a, String(response)) ? 1 : titleSimilarity(a, String(response)))));
      return best >= 0.75 ? { score: 1, feedback: "Right title." } : best >= 0.5 ? { score: 0.5, feedback: "Close." } : { score: 0, feedback: "That is not the title." };
    }
    default:
      return { score: 0, feedback: "" };
  }
}

/** Human-readable correct answer, shown only after a quiz is finished. */
export function revealAnswer(q: Row & { rubric?: string[] }): string {
  switch (q.format) {
    case "mcq":
      return String((q.options as string[])[q.answer as number]);
    case "true_false":
      return q.answer ? "True" : "False";
    case "fill_blank":
    case "title_recall":
      return (q.answer as string[]).join(" / ");
    case "match_pairs":
      return (q.answer as { left: string; right: string }[]).map((p) => `${p.left} → ${p.right}`).join("; ");
    case "rearrange":
      return (q.answer as string[]).join(" → ");
    default:
      return String(q.answer ?? "");
  }
}
