import { describe, expect, it } from "vitest";
import {
  buildUpiPayLink,
  computeExpenseSplits,
  computeMemberBalances,
  computeTripSummary,
  explainExpenseCharges,
  simplifyDebts,
  type MoneyExpense,
  type MoneyMember,
} from "@/lib/money";

const members: MoneyMember[] = [
  { id: "aman", displayName: "Aman", role: "admin", joinedAt: "2026-12-07" },
  { id: "riya", displayName: "Riya", role: "member", joinedAt: "2026-12-07" },
  { id: "karan", displayName: "Karan", role: "member", joinedAt: "2026-12-07" },
  { id: "neha", displayName: "Neha", role: "member", joinedAt: "2026-12-10" }, // Day 4
];

describe("lib/money engine", () => {
  it("distributes remainder paise so equal splits sum exactly", () => {
    const { splits } = computeExpenseSplits({
      amountMinor: 100000, // ₹1,000
      splitType: "equal",
      members: members.slice(0, 3),
      expenseDate: "2026-12-07",
      selectedMemberIds: ["aman", "riya", "karan"],
    });

    expect(splits).toEqual([
      { memberId: "aman", shareMinor: 33334 },
      { memberId: "riya", shareMinor: 33333 },
      { memberId: "karan", shareMinor: 33333 },
    ]);
    expect(splits.reduce((s, x) => s + x.shareMinor, 0)).toBe(100000);
  });

  it("handles exact splits and rejects mismatched totals", () => {
    const { splits } = computeExpenseSplits({
      amountMinor: 50000,
      splitType: "exact",
      members: members.slice(0, 2),
      expenseDate: "2026-12-07",
      selectedMemberIds: ["aman", "riya"],
      exactAmountsMinor: { aman: 30000, riya: 20000 },
    });
    expect(splits).toEqual([
      { memberId: "aman", shareMinor: 30000 },
      { memberId: "riya", shareMinor: 20000 },
    ]);

    expect(() =>
      computeExpenseSplits({
        amountMinor: 50000,
        splitType: "exact",
        members: members.slice(0, 2),
        expenseDate: "2026-12-07",
        selectedMemberIds: ["aman", "riya"],
        exactAmountsMinor: { aman: 30000, riya: 10000 },
      })
    ).toThrow();
  });

  it("excludes late joiners by default unless overridden by Admin", () => {
    const day2 = computeExpenseSplits({
      amountMinor: 240000, // ₹2,400
      splitType: "equal",
      members,
      expenseDate: "2026-12-08", // Day 2
      selectedMemberIds: ["aman", "riya", "karan", "neha"],
    });

    expect(day2.splits.map((s) => s.memberId)).toEqual(["aman", "riya", "karan"]);
    expect(
      day2.eligibility.find((e) => e.memberId === "neha")?.reason
    ).toBe("joined_after");

    const day2Overridden = computeExpenseSplits({
      amountMinor: 240000,
      splitType: "equal",
      members,
      expenseDate: "2026-12-08",
      selectedMemberIds: ["aman", "riya", "karan"],
      overrideMemberIds: ["neha"],
    });

    expect(day2Overridden.splits.map((s) => s.memberId)).toEqual([
      "aman",
      "riya",
      "karan",
      "neha",
    ]);
    expect(
      day2Overridden.eligibility.find((e) => e.memberId === "neha")?.reason
    ).toBe("admin_override");
  });

  it("excludes early leavers from expenses after their exit date", () => {
    const withLeaver: MoneyMember[] = [
      { id: "aman", displayName: "Aman", role: "admin", joinedAt: "2026-12-07" },
      {
        id: "riya",
        displayName: "Riya",
        role: "member",
        joinedAt: "2026-12-07",
        leftAt: "2026-12-08",
      },
      { id: "karan", displayName: "Karan", role: "member", joinedAt: "2026-12-07" },
    ];

    const day3 = computeExpenseSplits({
      amountMinor: 100000,
      splitType: "equal",
      members: withLeaver,
      expenseDate: "2026-12-09",
      selectedMemberIds: ["aman", "riya", "karan"],
    });

    expect(day3.splits).toEqual([
      { memberId: "aman", shareMinor: 50000 },
      { memberId: "karan", shareMinor: 50000 },
    ]);
    expect(day3.eligibility.find((e) => e.memberId === "riya")?.reason).toBe(
      "left_before"
    );
  });

  it("collapses circular debts (A -> B -> C -> A)", () => {
    // A paid 100 for B; B paid 100 for C; C paid 100 for A => all nets are 0
    const expenses: MoneyExpense[] = [
      {
        id: "e1",
        title: "E1",
        amountMinor: 10000,
        category: "food",
        expenseDate: "2026-12-07",
        paidBy: "aman",
        splitType: "equal",
        isFixedCost: false,
        splits: [{ memberId: "riya", shareMinor: 10000 }],
      },
      {
        id: "e2",
        title: "E2",
        amountMinor: 10000,
        category: "food",
        expenseDate: "2026-12-07",
        paidBy: "riya",
        splitType: "equal",
        isFixedCost: false,
        splits: [{ memberId: "karan", shareMinor: 10000 }],
      },
      {
        id: "e3",
        title: "E3",
        amountMinor: 10000,
        category: "food",
        expenseDate: "2026-12-07",
        paidBy: "karan",
        splitType: "equal",
        isFixedCost: false,
        splits: [{ memberId: "aman", shareMinor: 10000 }],
      },
    ];

    const balances = computeMemberBalances(members.slice(0, 3), expenses);
    expect(balances.every((b) => b.netMinor === 0)).toBe(true);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  it("matches the Rajasthan worked example from README and PS", () => {
    const hotel = computeExpenseSplits({
      amountMinor: 900000, // ₹9,000
      splitType: "equal",
      members,
      expenseDate: "2026-12-07",
      selectedMemberIds: ["aman", "riya", "karan", "neha"],
    });

    const dinner = computeExpenseSplits({
      amountMinor: 240000, // ₹2,400
      splitType: "equal",
      members,
      expenseDate: "2026-12-08",
      selectedMemberIds: ["aman", "riya", "karan", "neha"],
    });

    const scooter = computeExpenseSplits({
      amountMinor: 120000, // ₹1,200
      splitType: "equal",
      members,
      expenseDate: "2026-12-10",
      selectedMemberIds: ["aman", "riya", "karan", "neha"],
    });

    const expenses: MoneyExpense[] = [
      {
        id: "e-hotel",
        title: "Jaipur hotel",
        amountMinor: 900000,
        category: "stay",
        expenseDate: "2026-12-07",
        paidBy: "aman",
        splitType: "equal",
        isFixedCost: true,
        splits: hotel.splits,
      },
      {
        id: "e-dinner",
        title: "Jaipur dinner",
        amountMinor: 240000,
        category: "food",
        expenseDate: "2026-12-08",
        paidBy: "riya",
        splitType: "equal",
        isFixedCost: false,
        splits: dinner.splits,
      },
      {
        id: "e-scooter",
        title: "Scooter rental",
        amountMinor: 120000,
        category: "transport",
        expenseDate: "2026-12-10",
        paidBy: "karan",
        splitType: "equal",
        isFixedCost: false,
        splits: scooter.splits,
      },
    ];

    const summary = computeTripSummary(members, expenses);
    expect(summary.totalMinor).toBe(1260000); // ₹12,600

    const byId = Object.fromEntries(
      summary.balances.map((b) => [b.memberId, b])
    );
    expect(byId.aman.netMinor).toBe(490000); // +₹4,900
    expect(byId.riya.netMinor).toBe(-170000); // -₹1,700
    expect(byId.karan.netMinor).toBe(-290000); // -₹2,900
    expect(byId.neha.netMinor).toBe(-30000); // -₹300

    expect(summary.settlements).toEqual([
      { fromMemberId: "karan", toMemberId: "aman", amountMinor: 290000 },
      { fromMemberId: "riya", toMemberId: "aman", amountMinor: 170000 },
      { fromMemberId: "neha", toMemberId: "aman", amountMinor: 30000 },
    ]);
  });

  it("explains why each member was charged or excluded per expense", () => {
    const dinnerSplits = computeExpenseSplits({
      amountMinor: 240000,
      splitType: "equal",
      members,
      expenseDate: "2026-12-08",
      selectedMemberIds: ["aman", "riya", "karan", "neha"],
    }).splits;

    const report = explainExpenseCharges({
      expense: {
        id: "e-dinner",
        title: "Jaipur dinner",
        amountMinor: 240000,
        category: "food",
        expenseDate: "2026-12-08",
        paidBy: "riya",
        splitType: "equal",
        isFixedCost: false,
        splits: dinnerSplits,
      },
      members,
      selectedMemberIds: ["aman", "riya", "karan", "neha"],
      currency: "INR",
    });

    expect(report.eligibleCount).toBe(3);
    expect(report.formulaSummary).toContain("3 people");

    const byId = Object.fromEntries(
      report.memberExplanations.map((m) => [m.memberId, m])
    );
    expect(byId.neha.included).toBe(false);
    expect(byId.neha.reason).toBe("joined_after");
    expect(byId.neha.shareMinor).toBe(0);
    expect(byId.neha.explanation).toContain("joined the trip on 2026-12-10");

    expect(byId.riya.included).toBe(true);
    expect(byId.riya.paidMinor).toBe(240000);
    expect(byId.riya.shareMinor).toBe(80000);
    expect(byId.riya.netImpactMinor).toBe(160000);
    expect(byId.riya.explanation).toContain("own share");
  });

  it("builds valid UPI deep links and rejects invalid UPI IDs", () => {
    const link = buildUpiPayLink({
      upiId: "aman.tripsplit@okaxis",
      payeeName: "Aman",
      amountMinor: 290050,
      note: "Rajasthan Trip",
    });

    expect(link).not.toBeNull();
    expect(link).toContain("upi://pay?");
    expect(link).toContain("pa=aman.tripsplit%40okaxis");
    expect(link).toContain("pn=Aman");
    expect(link).toContain("am=2900.50");
    expect(link).toContain("cu=INR");

    expect(
      buildUpiPayLink({
        upiId: "invalid-without-at",
        payeeName: "Aman",
        amountMinor: 10000,
      })
    ).toBeNull();
  });
});
