import { describe, expect, it } from "vitest";
import { matchKey, mentionsInternals, studentSafe } from "../language";

describe("studentSafe", () => {
  it("removes 'source nodes' wording seen in real model output", () => {
    const raw = "What can be inferred about the leaves that appear red, violet, or brown according to the source nodes?";
    expect(mentionsInternals(raw)).toBe(true);
    const clean = studentSafe(raw);
    expect(clean).toBe("What can be inferred about the leaves that appear red, violet, or brown according to the passage?");
    expect(mentionsInternals(clean)).toBe(false);
  });

  it("handles ids, refs and checkpoints", () => {
    expect(studentSafe("Explain why ATP is needed (L2, X1).")).toBe("Explain why ATP is needed.");
    expect(studentSafe("Based on node L3, explain it.")).toBe("Based on the passage, explain it.");
    expect(studentSafe("Hit all checkpoints.")).toBe("Hit all key points.");
    expect(studentSafe("From the given nodes, the cell divides.")).toBe("From the passage, the cell divides.");
  });

  it("leaves normal science text alone", () => {
    const t = "Lymph nodes filter fluid, and the nodes of Ranvier speed up signals.";
    expect(mentionsInternals(t)).toBe(false);
    expect(studentSafe(t)).toBe(t);
  });
});

describe("matchKey", () => {
  const items = [{ key: "atp-cycle", title: "ATP cycle" }, { key: "cristae", title: "Cristae folds" }];
  it("accepts keys, loose keys and titles, and drops unknowns", () => {
    expect(matchKey("atp-cycle", items)).toBe("atp-cycle");
    expect(matchKey("ATP Cycle", items)).toBe("atp-cycle");
    expect(matchKey("Cristae folds", items)).toBe("cristae");
    expect(matchKey("ribosome", items)).toBeNull();
  });
});
