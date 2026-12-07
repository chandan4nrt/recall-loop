import { describe, expect, it } from "vitest";
import { CATEGORY, fuzzyEqual, gradeObjective, normalizeQuestion, studentView, titleSimilarity, validateResponse } from "../grading";
import { DEFAULT_RECIPE, parseRecipe, selectQuestions, type PoolItem } from "../quizSelect";
import { rankDoubts, scoreDoubt } from "../ranking";
import { DAILY_GOAL_XP, canRepair, effectiveConfidence, levelFor, onGoalMet, penaltyPct, repair, settle, type StreakState } from "../streakLogic";
import { normTag, normTerm, splitParagraphs } from "../paragraphs";

const S = (o: Partial<StreakState> = {}): StreakState => ({ current: 0, best: 0, lastGoalDate: null, freezes: 1, brokenStreak: 0, brokenOn: null, brokenGap: 0, ...o });

describe("question formats", () => {
  it("builds a shuffled MCQ but keeps the right answer", () => {
    const r = normalizeQuestion({ format: "mcq", prompt: "Which organelle makes ATP?", options: ["Ribosome", "Mitochondrion", "Nucleus", "Vacuole"], correctOption: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const opts = r.q.options as string[];
    expect(opts[r.q.answer as number]).toBe("Mitochondrion");
    expect(gradeObjective(r.q as never, r.q.answer).score).toBe(1);
    expect(gradeObjective(r.q as never, (r.q.answer as number + 1) % 4).score).toBe(0);
  });

  it("rejects malformed questions", () => {
    expect(normalizeQuestion({ format: "mcq", prompt: "Pick one?", options: ["a", "a", "b"], correctOption: 0 }).ok).toBe(false);
    expect(normalizeQuestion({ format: "mcq", prompt: "Pick one?", options: ["a", "b", "c"], correctOption: 9 }).ok).toBe(false);
    expect(normalizeQuestion({ format: "fill_blank", prompt: "No blank here", acceptedAnswers: ["x"] }).ok).toBe(false);
    expect(normalizeQuestion({ format: "short_answer", prompt: "Explain it.", rubric: [] }).ok).toBe(false);
    expect(normalizeQuestion({ format: "nonsense", prompt: "Explain it." }).ok).toBe(false);
  });

  it("grades fill-in-the-blank loosely", () => {
    expect(fuzzyEqual("Mitochondria", "mitochondria ")).toBe(true);
    expect(fuzzyEqual("mitochondria", "mitochondrai")).toBe(false); // transposition is 2 edits
    expect(fuzzyEqual("mitochondria", "mitochondri")).toBe(true);
    expect(fuzzyEqual("ATP", "ADP")).toBe(false);
  });

  it("grades rearrange, matching and titles", () => {
    const re = normalizeQuestion({ format: "rearrange", prompt: "Order the steps.", items: ["a first", "b second", "c third"] });
    if (!re.ok) throw new Error("bad");
    expect(gradeObjective(re.q as never, ["a first", "b second", "c third"]).score).toBe(1);
    expect(gradeObjective(re.q as never, ["c third", "b second", "a first"]).score).toBeLessThan(0.7);
    const mp = normalizeQuestion({ format: "match_pairs", prompt: "Match each term.", pairs: [{ left: "ATP", right: "energy carrier" }, { left: "Cristae", right: "inner folds" }, { left: "Glucose", right: "fuel" }] });
    if (!mp.ok) throw new Error("bad");
    const o = mp.q.options as { left: string[]; right: string[] };
    const perfect = o.left.map((l) => o.right.indexOf((mp.q.answer as { left: string; right: string }[]).find((p) => p.left === l)!.right));
    expect(gradeObjective(mp.q as never, perfect).score).toBe(1);
    expect(titleSimilarity("Cells and energy", "cells & energy")).toBe(1);
    const tr = { format: "title_recall" as const, options: null, answer: ["Cells and energy", "Mitochondria and ATP"] };
    expect(gradeObjective(tr, "mitochondria and atp").score).toBe(1);
    expect(gradeObjective(tr, "Photosynthesis").score).toBe(0);
  });

  it("never exposes answers to students and validates responses", () => {
    const r = normalizeQuestion({ format: "true_false", prompt: "ATP carries energy.", statementIsTrue: true });
    if (!r.ok) throw new Error("bad");
    const view = studentView({ id: "1", ...r.q });
    expect(JSON.stringify(view)).not.toContain('"answer"');
    expect(validateResponse("true_false", r.q.options, "yes")).not.toBeNull();
    expect(validateResponse("true_false", r.q.options, true)).toBeNull();
    expect(validateResponse("short_answer", null, "   ")).not.toBeNull();
  });
});

describe("quiz selection", () => {
  const item = (id: string, format: PoolItem["format"], nodeKeys: string[], difficulty = 3, timesAsked = 0): PoolItem => ({ id, format, difficulty, nodeKeys, timesAsked });
  const pool = [
    item("t1", "title_recall", ["a"]),
    item("r1", "rearrange", ["a", "b"]),
    item("m1", "mcq", ["a"]), item("m2", "mcq", ["b"]), item("m3", "true_false", ["c"]), item("m4", "fill_blank", ["c"]), item("m5", "mcq", ["d"]),
    item("s1", "short_answer", ["d"]),
  ];
  it("covers critical ideas first and reports what is missing", () => {
    const { selected, missing } = selectQuestions(pool, DEFAULT_RECIPE, { criticalNodeKeys: new Set(["a", "b", "c", "d"]), weakNodeKeys: new Set(["d"]), targetDifficulty: 3 });
    expect(selected.filter((s) => CATEGORY[s.format] === "objective")).toHaveLength(4);
    const covered = new Set(selected.flatMap((s) => s.nodeKeys));
    expect(["a", "b", "c", "d"].every((k) => covered.has(k))).toBe(true);
    expect(missing.subjective).toBe(1); // recipe wants 2, pool has 1
    expect(missing.title + missing.rearrange + missing.objective).toBe(0);
  });
  it("parses and bounds recipes", () => {
    expect(parseRecipe({ title: 2, rearrange: -1, objective: "x", subjective: 3 })).toEqual({ title: 2, rearrange: 1, objective: 4, subjective: 3 });
  });
});

describe("streaks", () => {
  it("builds a streak day by day and grants a freeze every 7 days", () => {
    let s = S();
    for (let d = 1; d <= 7; d++) s = onGoalMet(settle(s, `2026-12-0${d}`).state, `2026-12-0${d}`);
    expect(s.current).toBe(7);
    expect(s.freezes).toBe(2);
    expect(onGoalMet(s, "2026-12-07")).toBe(s); // same day is a no-op
  });

  it("uses a freeze for exactly one missed day", () => {
    const r = settle(S({ current: 5, best: 5, lastGoalDate: "2026-12-01", freezes: 1 }), "2026-12-03");
    expect(r.events).toEqual([{ type: "freeze_used" }]);
    expect(r.state.current).toBe(5);
    expect(r.state.freezes).toBe(0);
    expect(r.state.lastGoalDate).toBe("2026-12-02");
  });

  it("breaks after longer gaps and records what was lost", () => {
    const r = settle(S({ current: 9, best: 9, lastGoalDate: "2026-12-01", freezes: 0 }), "2026-12-04");
    expect(r.events).toEqual([{ type: "broken", previousStreak: 9, missedDays: 2 }]);
    expect(r.state).toMatchObject({ current: 0, brokenStreak: 9, brokenOn: "2026-12-04", brokenGap: 3 });
    expect(penaltyPct(2)).toBe(20);
    expect(penaltyPct(9)).toBe(30);
  });

  it("can be repaired the same day with a double goal after a short break only", () => {
    const broken = settle(S({ current: 9, best: 9, lastGoalDate: "2026-12-01", freezes: 0 }), "2026-12-03").state;
    expect(canRepair(broken, "2026-12-03", DAILY_GOAL_XP)).toBe(false);
    expect(canRepair(broken, "2026-12-03", 2 * DAILY_GOAL_XP)).toBe(true);
    expect(repair(broken, "2026-12-03").current).toBe(10);
    const long = settle(S({ current: 9, best: 9, lastGoalDate: "2026-11-20", freezes: 0 }), "2026-12-03").state;
    expect(canRepair(long, "2026-12-03", 100)).toBe(false);
  });

  it("lowers confidence without touching the stored score", () => {
    expect(effectiveConfidence(80, [])).toBe(80);
    expect(effectiveConfidence(80, [20])).toBe(64);
    expect(effectiveConfidence(80, [60, 60])).toBe(0);
    expect(levelFor(0)).toBe(1);
    expect(levelFor(200)).toBe(3);
  });
});

describe("last-minute ranking", () => {
  const c = (id: string, o: object = {}) => ({ paragraphId: id, ownOpen: false, classFlags: 0, important: false, confidence: 70, blindSpots: 0, ageDays: 0, ...o });
  it("puts my open doubts first and ignores quiet paragraphs", () => {
    const ranked = rankDoubts([c("quiet"), c("mine", { ownOpen: true }), c("crowd", { classFlags: 6 }), c("teacher", { important: true }), c("mine-weak", { ownOpen: true, confidence: 20 })], 10);
    expect(ranked.map((r) => r.paragraphId)).toEqual(["mine-weak", "mine", "teacher", "crowd"]);
    expect(scoreDoubt(c("x", { ownOpen: true }))).toBeGreaterThan(scoreDoubt(c("x", { classFlags: 10 })));
  });
  it("respects the limit (10, 20 or 50)", () => {
    const many = Array.from({ length: 30 }, (_, i) => c(`p${i}`, { ownOpen: true, ageDays: i }));
    expect(rankDoubts(many, 10)).toHaveLength(10);
    expect(rankDoubts(many, 50)).toHaveLength(30);
  });
});

describe("text helpers", () => {
  it("splits paragraphs and normalises tags and words", () => {
    expect(splitParagraphs("One.\n\nTwo here.\n\n\nThree.")).toEqual(["One.", "Two here.", "Three."]);
    expect(splitParagraphs("x".repeat(10) + ". " + "Sentence number two is here. ".repeat(40)).length).toBeGreaterThan(1);
    expect(normTag("  Cellular  Respiration! ")).toBe("cellular respiration");
    expect(normTerm("“Rūḥ,”")).toBe("ruh");
  });
});

import { COMPREHENSIVE_WEIGHT, mapNodesByText, paragraphCoverage, questionWeight } from "../coverage";
import { buildCloze } from "../cloze";
import { daysUntilDue, isSpelledRight, nextBox, pickSpellingWords } from "../leitner";
import { computeDDTS, computeGLI } from "../scoring";

describe("coverage weighting", () => {
  const paras = [
    { paragraphId: "p1", idx: 0, nodeKeys: ["atp", "adp", "glucose"] },
    { paragraphId: "p2", idx: 1, nodeKeys: ["cristae"] },
  ];
  it("gives a question that covers every point of a paragraph the highest weight", () => {
    const all = questionWeight(["atp", "adp", "glucose"], paras);
    expect(all).toMatchObject({ weight: COMPREHENSIVE_WEIGHT, comprehensive: true, paragraphIdx: 0 });
    const some = questionWeight(["atp", "adp"], paras);
    expect(some.comprehensive).toBe(false);
    expect(some.weight).toBeCloseTo(1.67, 1);
    expect(questionWeight([], paras).weight).toBe(1);
  });
  it("does not let a one-point paragraph count as comprehensive", () => {
    expect(questionWeight(["cristae"], paras)).toMatchObject({ comprehensive: false, weight: 2 });
  });
  it("points out missed points per paragraph and the single question that covers all", () => {
    const titles = new Map([["atp", "ATP"], ["adp", "ADP"], ["glucose", "Glucose"], ["cristae", "Cristae"]]);
    const cov = paragraphCoverage(paras, [{ id: "q1", keys: ["atp"] }, { id: "q2", keys: ["atp", "adp", "glucose"] }], titles);
    expect(cov[0]).toMatchObject({ covered: ["ATP", "ADP", "Glucose"], missed: [], comprehensiveQuestionId: "q2" });
    expect(cov[1]).toMatchObject({ covered: [], missed: ["Cristae"], comprehensiveQuestionId: null });
    const partial = paragraphCoverage(paras, [{ id: "q1", keys: ["atp"] }], titles);
    expect(partial[0].missed).toEqual(["ADP", "Glucose"]);
  });
  it("weights count in GLI and DDTS", () => {
    const base = computeGLI({ bloomRanks: [1, 6], nodeCoverage: 1, reconstructionFidelity: null, hintFreeRecall: null }).gli;
    const heavyHigh = computeGLI({ bloomRanks: [1, 6], bloomWeights: [1, 3], nodeCoverage: 1, reconstructionFidelity: null, hintFreeRecall: null }).gli;
    expect(heavyHigh).toBeGreaterThan(base);
    const flat = computeDDTS([{ cycle: 2, accuracy: 1 }, { cycle: 2, accuracy: 0 }]).ddts;
    const weighted = computeDDTS([{ cycle: 2, accuracy: 1, weight: 3 }, { cycle: 2, accuracy: 0 }]).ddts;
    expect(weighted).toBeGreaterThan(flat);
  });
  it("falls back to text matching when the model gives no mapping", () => {
    const m = mapNodesByText([{ text: "ATP carries energy between reactions." }, { text: "Cristae are folds of the inner membrane." }], [
      { nodeKey: "atp", title: "ATP energy", keywords: ["energy"] },
      { nodeKey: "cristae", title: "Cristae folds", keywords: ["membrane"] },
    ]);
    expect(m.get(0)).toEqual(["atp"]);
    expect(m.get(1)).toEqual(["cristae"]);
  });
});

describe("fill-in-the-blanks (cloze)", () => {
  const text = "Mitochondria rebuild ATP from ADP using energy stored in glucose. The folded inner membrane, called cristae, gives enzymes more surface.";
  const terms = ["ATP", "ADP", "glucose", "cristae", "membrane"];
  it("blanks key terms deterministically and keeps the text intact", () => {
    const a = buildCloze(text, terms, 2, "seed1");
    const b = buildCloze(text, terms, 2, "seed1");
    expect(a).toEqual(b);
    expect(a.blanks.length).toBe(3); // ceil(5 * 0.5)
    const rebuilt = a.tokens.map((t) => ("t" in t ? t.t : a.blanks[t.blank].answer)).join("");
    expect(rebuilt).toBe(text);
    expect(buildCloze(text, terms, 1, "s").blanks.length).toBeLessThan(buildCloze(text, terms, 3, "s").blanks.length);
  });
  it("never blanks part of a longer word, and falls back to long words", () => {
    const r = buildCloze("The cell wall protects. Transportation helps.", ["cell"], 3, "x");
    expect(r.blanks.every((b) => b.answer !== "Trans")).toBe(true);
    const f = buildCloze("Photosynthesis converts sunlight into chemical energy efficiently.", [], 3, "x");
    expect(f.blanks.length).toBeGreaterThan(0);
  });
});

describe("flashcards and spelling", () => {
  it("moves cards through Leitner boxes", () => {
    expect(nextBox(1, true)).toBe(2);
    expect(nextBox(5, true)).toBe(5);
    expect(nextBox(4, false)).toBe(1);
    expect(daysUntilDue(1)).toBe(0);
    expect(daysUntilDue(5)).toBe(16);
  });
  it("prefers hard and unseen spelling words and skips phrases", () => {
    const cands = ["mitochondria", "cristae", "energy", "cell wall", "ATP"].map((t) => ({ termNorm: t.toLowerCase(), term: t, clue: "" }));
    const stats = new Map([["energy", { attempts: 5, correct: 5 }], ["cristae", { attempts: 4, correct: 0 }]]);
    const picked = pickSpellingWords(cands, stats, 2, () => 0);
    expect(picked.map((p) => p.term)).toEqual(["cristae", "mitochondria"]);
    expect(isSpelledRight(" Cristae ", "cristae")).toBe(true);
    expect(isSpelledRight("cristea", "cristae")).toBe(false);
  });
});
