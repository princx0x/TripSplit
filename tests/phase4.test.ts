import { describe, expect, it } from "vitest";
import { computeExpenseSplits, type MoneyMember } from "@/lib/money";
import { expenseBodySchema } from "@/lib/validation";

const members: MoneyMember[] = [
  { id: "m1", displayName: "Aman", role: "admin", joinedAt: "2026-03-01", leftAt: null },
  { id: "m2", displayName: "Riya", role: "member", joinedAt: "2026-03-01", leftAt: null },
  { id: "m3", displayName: "Karan", role: "member", joinedAt: "2026-03-03", leftAt: null },
];

describe("Phase 4.2: Percentage and Shares splits", () => {
  it("splits exact minor units proportionally by percentage using largest remainder", () => {
    const { splits } = computeExpenseSplits({
      amountMinor: 10001, // ₹100.01
      splitType: "percent",
      members,
      expenseDate: "2026-03-04",
      selectedMemberIds: ["m1", "m2", "m3"],
      splitWeights: { m1: 50, m2: 30, m3: 20 },
      seed: "exp-pct-1",
    });

    const map = Object.fromEntries(splits.map((s) => [s.memberId, s.shareMinor]));
    const total = splits.reduce((acc, s) => acc + s.shareMinor, 0);
    expect(total).toBe(10001);
    expect(map.m1 + map.m2 + map.m3).toBe(10001);
    // 50% of 10001 = 5000.5 (rem 0.5), 30% = 3000.3 (rem 0.3), 20% = 2000.2 (rem 0.2)
    expect(map.m1).toBe(5001);
    expect(map.m2).toBe(3000);
    expect(map.m3).toBe(2000);
  });

  it("rejects percentages that do not sum to 100%", () => {
    expect(() =>
      computeExpenseSplits({
        amountMinor: 10000,
        splitType: "percent",
        members,
        expenseDate: "2026-03-04",
        selectedMemberIds: ["m1", "m2", "m3"],
        splitWeights: { m1: 50, m2: 30, m3: 10 },
      })
    ).toThrow(/100%/);
  });

  it("rejects assigning non-zero percentage or share to a late joiner", () => {
    expect(() =>
      computeExpenseSplits({
        amountMinor: 10000,
        splitType: "percent",
        members,
        expenseDate: "2026-03-02", // Karan joined 2026-03-03
        selectedMemberIds: ["m1", "m2", "m3"],
        splitWeights: { m1: 50, m2: 25, m3: 25 },
      })
    ).toThrow(/Karan.*ineligible/i);

    expect(() =>
      computeExpenseSplits({
        amountMinor: 10000,
        splitType: "shares",
        members,
        expenseDate: "2026-03-02",
        selectedMemberIds: ["m1", "m2", "m3"],
        splitWeights: { m1: 2, m2: 1, m3: 1 },
      })
    ).toThrow(/Karan.*ineligible/i);
  });

  it("splits by weighted shares with exact minor sum and decimal weights", () => {
    const { splits } = computeExpenseSplits({
      amountMinor: 10000, // ₹100.00
      splitType: "shares",
      members,
      expenseDate: "2026-03-04",
      selectedMemberIds: ["m1", "m2", "m3"],
      splitWeights: { m1: 2, m2: 1, m3: 1.5 }, // total 4.5 shares
      seed: "exp-sh-1",
    });

    const total = splits.reduce((acc, s) => acc + s.shareMinor, 0);
    expect(total).toBe(10000);
    const map = Object.fromEntries(splits.map((s) => [s.memberId, s.shareMinor]));
    expect(map.m1).toBe(4445);
    expect(map.m2).toBe(2222);
    expect(map.m3).toBe(3333);
  });

  it("validates percent and shares payloads via expenseBodySchema", () => {
    const okPct = expenseBodySchema.safeParse({
      title: "Group Dinner",
      amountMinor: 250000,
      category: "food",
      expenseDate: "2026-03-04",
      paidBy: "m1",
      splitType: "percent",
      selectedMemberIds: ["m1", "m2"],
      splitWeights: { m1: 60, m2: 40 },
    });
    expect(okPct.success).toBe(true);

    const badWeights = expenseBodySchema.safeParse({
      title: "Group Dinner",
      amountMinor: 250000,
      category: "food",
      expenseDate: "2026-03-04",
      paidBy: "m1",
      splitType: "shares",
      selectedMemberIds: ["m1", "m2"],
      splitWeights: { m1: -1, m2: 2 },
    });
    expect(badWeights.success).toBe(false);
  });
});
