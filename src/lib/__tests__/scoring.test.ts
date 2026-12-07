import { describe, expect, it } from "vitest";
import { compositeMastery, computeCLBS, computeDDTS, computeGLI, nextIntervalDays, orderScore, weightedMean } from "../scoring";
import { HINT_LADDER, checkRequestedLevel, cumulativePenaltyPct, incrementalCostPct, marksFraction, validatePenaltyConfig } from "../hints";
import { normalizeUnit } from "../scoring";
import { chipCount, stemChipsFor } from "../stems";
import { renderConceptMapSvg, renderFlowSvg, pickHidden } from "../svg";

describe("scoring", () => {
  it("renormalises weights when components are missing", () => {
    expect(weightedMean([[1, 1], [null, 5]])).toBe(1);
    expect(weightedMean([[null, 1]])).toBeNull();
  });

  it("GLI rewards deeper questions and coverage", () => {
    const low = computeGLI({ bloomRanks: [1, 1], nodeCoverage: 0.2, reconstructionFidelity: null, hintFreeRecall: null }).gli;
    const high = computeGLI({ bloomRanks: [5, 6], nodeCoverage: 1, reconstructionFidelity: 0.9, hintFreeRecall: 1 }).gli;
    expect(high).toBeGreaterThan(low);
    expect(high).toBeLessThanOrEqual(100);
  });

  it("CLBS classifies load", () => {
    expect(computeCLBS({ latencyRatio: 3, revisionChurn: 5, scaffoldDependency: 1 }).state).toBe("overloaded");
    expect(computeCLBS({ latencyRatio: 0, revisionChurn: 0, scaffoldDependency: 0 }).state).toBe("underloaded");
    expect(computeCLBS({ latencyRatio: 1, revisionChurn: 1, scaffoldDependency: 0.2 }).state).toBe("optimal");
  });

  it("DDTS weights harder cycles and handles no data", () => {
    expect(computeDDTS([]).ddts).toBe(0);
    const a = computeDDTS([{ cycle: 1, accuracy: 1 }, { cycle: 3, accuracy: 0.2 }]).ddts;
    const b = computeDDTS([{ cycle: 1, accuracy: 0.2 }, { cycle: 3, accuracy: 1 }]).ddts;
    expect(b).toBeGreaterThan(a);
  });

  it("composite is bounded and spacing grows with mastery", () => {
    expect(compositeMastery(100, 100, 1)).toBe(100);
    expect(compositeMastery(0, 0, 0)).toBe(0);
    expect(nextIntervalDays(2, 90)).toBeGreaterThan(nextIntervalDays(2, 20));
    expect(nextIntervalDays(4, 80, 0.3)).toBe(1);
  });

  it("accepts 0..1 and percent scores from models", () => {
    expect(normalizeUnit(0.8)).toBe(0.8);
    expect(normalizeUnit(85)).toBe(0.85);
    expect(normalizeUnit(-3)).toBe(0);
    expect(normalizeUnit(Number.NaN)).toBe(0);
  });

  it("orderScore measures sequence agreement", () => {
    expect(orderScore(["a", "b", "c"], ["a", "b", "c"])).toBe(1);
    expect(orderScore(["a", "b", "c"], ["c", "b", "a"])).toBeCloseTo(1 / 3);
  });
});

describe("hint ladder", () => {
  it("applies cumulative penalties with a floor", () => {
    expect(cumulativePenaltyPct(0)).toBe(0);
    expect(cumulativePenaltyPct(2)).toBe(15);
    expect(marksFraction(4)).toBe(0.6);
    expect(incrementalCostPct(1, 3)).toBe(20);
    expect(HINT_LADDER).toHaveLength(4);
  });

  it("uses a teacher's custom penalties and floor", () => {
    const cfg = { cumulativePct: [10, 30, 60, 90] as [number, number, number, number], floorPct: 25 };
    expect(marksFraction(2, cfg)).toBe(0.7);
    expect(marksFraction(4, cfg)).toBe(0.25); // floor beats the 90% penalty
    expect(incrementalCostPct(3, 4, cfg)).toBe(15); // only the 15 points above the floor are actually lost
  });

  it("validates penalty settings", () => {
    expect(validatePenaltyConfig({ cumulativePct: [5, 15, 25, 40], floorPct: 20 }).ok).toBe(true);
    expect(validatePenaltyConfig({ cumulativePct: [5, 15, 10, 40], floorPct: 20 }).ok).toBe(false);
    expect(validatePenaltyConfig({ cumulativePct: [5, 15, 25], floorPct: 20 }).ok).toBe(false);
    expect(validatePenaltyConfig({ cumulativePct: [5, 15, 25, 99], floorPct: 20 }).ok).toBe(false);
    expect(validatePenaltyConfig({ cumulativePct: [5, 15, 25, 40], floorPct: 80 }).ok).toBe(false);
  });

  it("forces hints to open in order and makes reopening free", () => {
    expect(checkRequestedLevel(0, 1)).toEqual({ ok: true, free: false });
    expect(checkRequestedLevel(0, 3).ok).toBe(false);
    expect(checkRequestedLevel(2, 1)).toEqual({ ok: true, free: true });
    expect(checkRequestedLevel(2, 5).ok).toBe(false);
  });
});

describe("stem chips", () => {
  it("fade as depth rises", () => {
    expect(chipCount(1)).toBeGreaterThan(chipCount(3));
    expect(chipCount(3)).toBeGreaterThan(chipCount(4.5));
    expect(stemChipsFor(6)).toEqual([]);
  });
});

describe("svg", () => {
  const flow = {
    title: "Flow",
    nodes: [{ id: "n1", label: "Start" }, { id: "n2", label: "Middle <step>" }, { id: "n3", label: "Then" }, { id: "n4", label: "End" }],
    edges: [{ from: "n1", to: "n2" }, { from: "n2", to: "n3" }, { from: "n3", to: "n4" }, { from: "n4", to: "ghost" }],
    explanation: "x",
  };
  it("renders escaped flowcharts and hides nodes", () => {
    const hidden = pickHidden(flow.nodes, (n) => n.id);
    expect(hidden.size).toBeGreaterThan(0);
    const hiddenSvg = renderFlowSvg(flow, hidden);
    expect(hiddenSvg.startsWith("<svg")).toBe(true);
    expect(hiddenSvg).toContain("?");
    expect(hiddenSvg).not.toContain("Middle");
    const full = renderFlowSvg(flow, new Set());
    expect(full).toContain("&lt;step&gt;");
    expect(full).not.toContain("<step>");
  });
  it("renders a concept map", () => {
    const svg = renderConceptMapSvg("Topic", [{ nodeKey: "a", title: "A", prerequisiteKeys: [] }, { nodeKey: "b", title: "B", prerequisiteKeys: ["a"] }]);
    expect(svg).toContain("Topic");
  });
});
