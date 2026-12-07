import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../auth";
import { LoginBody, PenaltyBody, RegisterBody } from "../schemas";

describe("password hashing", () => {
  it("verifies the right password and rejects others", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong password", h)).toBe(false);
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});

describe("account schemas", () => {
  it("normalises email and enforces password length", () => {
    const ok = RegisterBody.safeParse({ email: "  Ann@Example.COM ", password: "longenough", displayName: "Ann" });
    expect(ok.success && ok.data.email).toBe("ann@example.com");
    expect(RegisterBody.safeParse({ email: "a@b.co", password: "short", displayName: "A" }).success).toBe(false);
    expect(LoginBody.safeParse({ email: "nope", password: "x" }).success).toBe(false);
  });

  it("requires non-decreasing penalties", () => {
    expect(PenaltyBody.safeParse({ cumulativePct: [5, 15, 25, 40], floorPct: 20 }).success).toBe(true);
    expect(PenaltyBody.safeParse({ cumulativePct: [30, 15, 25, 40], floorPct: 20 }).success).toBe(false);
  });
});
