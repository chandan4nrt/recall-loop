import { describe, expect, it } from "vitest";
import { buildLearningGraph, routeByQuality, type LearningState } from "../graph/learningGraph";

describe("learning graph", () => {
  it("compiles with all five nodes plus the scaffold branch", () => {
    const g = buildLearningGraph();
    const names = Object.keys(g.nodes);
    for (const n of ["extractOrLoadNodes", "retrieveSyllabusContext", "evaluateQuestionsAndDiagnose", "emitScaffoldingOnly", "generateCycleMutations", "computeMasteryTelemetry"]) {
      expect(names).toContain(n);
    }
  });

  it("routes weak work to scaffolding and good work to mutations", () => {
    const weak = { quality: { criticalCoverage: 0.2, stuckRatio: 0, needsScaffold: true } } as LearningState;
    const good = { quality: { criticalCoverage: 1, stuckRatio: 0, needsScaffold: false } } as LearningState;
    expect(routeByQuality(weak)).toBe("emitScaffoldingOnly");
    expect(routeByQuality(good)).toBe("generateCycleMutations");
  });
});
