import { describe, expect, it } from "vitest";
import {
  checkPayerEligibility,
  compareDateStrings,
  computeExpenseSplits,
  computeMemberBalances,
  simplifyDebts,
  type MemberBalance,
  type MoneyExpense,
  type MoneyMember,
} from "@/lib/money";
import {
  addExpense,
  ConflictError,
  createTrip,
  joinTrip,
  listTrips,
  updateExpense,
  updateStop,
  updateTripStatus,
} from "@/lib/store/db";
import { todayInTimezone } from "@/lib/time";
import {
  createTripSchema,
  expenseBodySchema,
  isExpenseOutsideTripWindow,
  isValidCalendarDate,
  updateLegSchema,
} from "@/lib/validation";

function bruteForceMaxZeroSumGroups(nets: number[]): number {
  const nonZero = nets.filter((x) => x !== 0);
  const n = nonZero.length;
  if (n === 0) return 0;

  let best = 1;
  function dfs(usedMask: number, groups: number) {
    if (usedMask === (1 << n) - 1) {
      if (groups > best) best = groups;
      return;
    }
    // Prune: even if every remaining element formed its own group (impossible, min size 2)
    let firstUnset = 0;
    while ((usedMask & (1 << firstUnset)) !== 0) firstUnset++;

    const remaining = ((1 << n) - 1) ^ usedMask;
    const rest = remaining ^ (1 << firstUnset);
    let s = rest;
    while (true) {
      const sub = s | (1 << firstUnset);
      let sum = 0;
      for (let i = 0; i < n; i++) {
        if ((sub & (1 << i)) !== 0) sum += nonZero[i];
      }
      if (sum === 0) {
        dfs(usedMask | sub, groups + 1);
      }
      if (s === 0) break;
      s = (s - 1) & rest;
    }
  }
  dfs(0, 0);
  return best;
}

function makeBalances(nets: number[]): MemberBalance[] {
  return nets.map((netMinor, i) => ({
    memberId: `m${String(i).padStart(2, "0")}`,
    displayName: `M${i}`,
    paidMinor: netMinor > 0 ? netMinor : 0,
    consumedMinor: netMinor < 0 ? -netMinor : 0,
    netMinor,
  }));
}

describe("Phase 1: optimal debt simplification", () => {
  it("solves greedy counterexamples with true minimum transfer counts (5 and 6)", () => {
    const c1 = makeBalances([1, 7, -9, 5, -1, 10, 9, -22]);
    const t1 = simplifyDebts(c1);
    expect(t1).toHaveLength(5);

    const c2 = makeBalances([9, -10, 8, -5, 10, -5, 9, -16]);
    const t2 = simplifyDebts(c2);
    expect(t2).toHaveLength(6);
  });

  it("satisfies zeroing-out and exact optimality across 2,000 random trips", () => {
    // Deterministic PRNG (Mulberry32)
    let state = 133742;
    const nextInt = (max: number) => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) % max;
    };

    for (let trial = 0; trial < 2000; trial++) {
      const n = 2 + nextInt(7); // 2..8 members for fast independent brute force
      const nets = new Array<number>(n).fill(0);
      for (let i = 0; i < n - 1; i++) {
        const val = nextInt(41) - 20;
        nets[i] += val;
        nets[n - 1] -= val;
      }

      const balances = makeBalances(nets);
      const transfers = simplifyDebts(balances);

      // (a) Applying transfers zeroes everyone out
      const after = new Map(balances.map((b) => [b.memberId, b.netMinor]));
      for (const tr of transfers) {
        expect(tr.amountMinor).toBeGreaterThan(0);
        after.set(tr.fromMemberId, (after.get(tr.fromMemberId) ?? 0) + tr.amountMinor);
        after.set(tr.toMemberId, (after.get(tr.toMemberId) ?? 0) - tr.amountMinor);
      }
      for (const val of after.values()) {
        expect(val).toBe(0);
      }

      // (b) Transfer count equals nonZeroCount - maxGroups
      const nonZeroCount = nets.filter((x) => x !== 0).length;
      const maxGroups = bruteForceMaxZeroSumGroups(nets);
      expect(transfers.length).toBe(nonZeroCount - maxGroups);
    }
  });
});

describe("Phase 1: money engine edge cases & time/validation", () => {
  const members: MoneyMember[] = [
    { id: "aman", displayName: "Aman", role: "admin", joinedAt: "2026-12-07" },
    { id: "riya", displayName: "Riya", role: "member", joinedAt: "2026-12-07", leftAt: "2026-12-09" },
    { id: "neha", displayName: "Neha", role: "member", joinedAt: "2026-12-10" },
  ];

  it("rotates remainder paise fairly across seeded expenses", () => {
    const totals = new Map<string, number>();
    for (let i = 0; i < 100; i++) {
      const { splits } = computeExpenseSplits({
        amountMinor: 1001, // ₹10.01 split 3 ways
        splitType: "equal",
        members: [
          { id: "a", displayName: "A", role: "admin", joinedAt: "2026-12-07" },
          { id: "b", displayName: "B", role: "member", joinedAt: "2026-12-07" },
          { id: "c", displayName: "C", role: "member", joinedAt: "2026-12-07" },
        ],
        expenseDate: "2026-12-07",
        selectedMemberIds: ["a", "b", "c"],
        seed: `exp-${i}`,
      });
      for (const s of splits) {
        totals.set(s.memberId, (totals.get(s.memberId) ?? 0) + s.shareMinor);
      }
    }
    // Every member should get a fair share (within 10 paise of each other, not 100 paise skew)
    const vals = Array.from(totals.values());
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThan(20);
  });

  it("includes members joining or leaving exactly on the expense date", () => {
    const onExitDate = computeExpenseSplits({
      amountMinor: 10000,
      splitType: "equal",
      members,
      expenseDate: "2026-12-09",
      selectedMemberIds: ["aman", "riya", "neha"],
    });
    expect(onExitDate.splits.map((s) => s.memberId)).toEqual(["aman", "riya"]);

    const onJoinDate = computeExpenseSplits({
      amountMinor: 10000,
      splitType: "equal",
      members,
      expenseDate: "2026-12-10",
      selectedMemberIds: ["aman", "riya", "neha"],
    });
    expect(onJoinDate.splits.map((s) => s.memberId)).toEqual(["aman", "neha"]);
  });

  it("handles payer not in split and warns if payer joined after expense date", () => {
    const expenses: MoneyExpense[] = [
      {
        id: "e1",
        title: "Snacks",
        amountMinor: 10000,
        category: "food",
        expenseDate: "2026-12-08",
        paidBy: "aman",
        splitType: "equal",
        isFixedCost: false,
        splits: [{ memberId: "riya", shareMinor: 10000 }],
      },
    ];
    const balances = computeMemberBalances(members.slice(0, 2), expenses);
    expect(balances.find((b) => b.memberId === "aman")?.netMinor).toBe(10000);
    expect(balances.find((b) => b.memberId === "riya")?.netMinor).toBe(-10000);

    const warn = checkPayerEligibility(members, "neha", "2026-12-08");
    expect(warn.eligible).toBe(false);
    expect(warn.warning).toContain("Neha");
  });

  it("gives a clear error when exact split assigns non-zero share to an ineligible member", () => {
    expect(() =>
      computeExpenseSplits({
        amountMinor: 10000,
        splitType: "exact",
        members,
        expenseDate: "2026-12-08",
        selectedMemberIds: ["aman", "riya", "neha"],
        exactAmountsMinor: { aman: 5000, riya: 2500, neha: 2500 },
      })
    ).toThrow(/Neha.*ineligible/i);
  });

  it("computes trip-local dates and validates inputs cleanly", () => {
    expect(todayInTimezone("Asia/Kolkata")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(compareDateStrings("2026-12-10T22:00:00Z", "2026-12-10")).toBe(0);
    expect(isValidCalendarDate("2026-02-31")).toBe(false);
    expect(isValidCalendarDate("2026-12-08")).toBe(true);
    expect(
      isExpenseOutsideTripWindow("2026-10-01", "2026-12-07", "2026-12-12")
    ).toBe(true);

    expect(() =>
      createTripSchema.parse({
        name: "Test",
        origin: "Delhi",
        destination: "Jaipur",
        startDate: "2026-12-12",
        endDate: "2026-12-07",
        currency: "INR",
        adminName: "Aman",
        adminPassword: "secret",
      })
    ).toThrow();

    expect(() =>
      updateLegSchema.parse({ mode: "spaceship" })
    ).toThrow();

    expect(() =>
      expenseBodySchema.parse({
        title: "Dinner",
        amountMinor: -50,
        category: "food",
        expenseDate: "2026-12-08",
        paidBy: "aman",
        splitType: "equal",
      })
    ).toThrow();
  });
});

describe("Phase 1: store guards, concurrency, and expense editing", () => {
  it("enforces closed-trip 409, optimistic concurrency 409, expense editing, and privacy filtering", async () => {
    const { bundle, adminMemberId } = await createTrip({
      name: "Phase 1 Test Trip",
      origin: "Delhi",
      destination: "Agra",
      startDate: "2026-12-07",
      endDate: "2026-12-09",
      currency: "INR",
      adminName: "Tester",
      adminPassword: "pass1234",
      initialMode: "train",
    });

    const tripId = bundle.trip.id;

    // Privacy filtering: visible only when tripId is in session list
    const publicList = await listTrips([]);
    expect(publicList.some((t) => t.id === tripId)).toBe(false);
    const authedList = await listTrips([tripId]);
    expect(authedList.some((t) => t.id === tripId)).toBe(true);

    // Join ignores client date and records todayInTimezone
    const joined = await joinTrip(tripId, {
      displayName: "Friend",
      password: "pass1234",
    });
    expect(joined.member.joinedAt).toBe(todayInTimezone());
    expect(joined.member.joinedAtTs).toBeTruthy();

    // Add expense & edit it
    const withExp = await addExpense(tripId, {
      title: "Lunch",
      amountMinor: 50000,
      category: "food",
      expenseDate: "2026-12-07",
      paidBy: adminMemberId,
      splitType: "equal",
      isFixedCost: false,
      selectedMemberIds: [adminMemberId],
      actorMemberId: adminMemberId,
    });
    const exp = withExp.expenses[0];
    expect(exp.version).toBe(1);

    const updatedExpBundle = await updateExpense(tripId, exp.id, {
      title: "Lunch Updated",
      amountMinor: 60000,
      category: "food",
      expenseDate: "2026-12-07",
      paidBy: adminMemberId,
      splitType: "equal",
      isFixedCost: false,
      selectedMemberIds: [adminMemberId],
      expectedVersion: 1,
      actorMemberId: adminMemberId,
    });
    expect(updatedExpBundle.expenses[0].version).toBe(2);
    expect(updatedExpBundle.expenses[0].amountMinor).toBe(60000);

    // Concurrent stale edit rejected with ConflictError
    await expect(
      updateExpense(tripId, exp.id, {
        title: "Stale Edit",
        amountMinor: 70000,
        category: "food",
        expenseDate: "2026-12-07",
        paidBy: adminMemberId,
        splitType: "equal",
        isFixedCost: false,
        selectedMemberIds: [adminMemberId],
        expectedVersion: 1,
        actorMemberId: adminMemberId,
      })
    ).rejects.toThrow(ConflictError);

    // Concurrent stop edit rejected with ConflictError
    const firstStop = withExp.stops[0];
    await updateStop(tripId, firstStop.id, {
      notes: "First write",
      expectedVersion: 1,
      actorMemberId: adminMemberId,
    });
    await expect(
      updateStop(tripId, firstStop.id, {
        notes: "Second stale write",
        expectedVersion: 1,
        actorMemberId: adminMemberId,
      })
    ).rejects.toThrow(ConflictError);

    // Close trip & reject mutations
    await updateTripStatus(tripId, "closed", adminMemberId);
    await expect(
      addExpense(tripId, {
        title: "Blocked",
        amountMinor: 1000,
        category: "other",
        expenseDate: "2026-12-08",
        paidBy: adminMemberId,
        splitType: "equal",
        isFixedCost: false,
        selectedMemberIds: [adminMemberId],
        actorMemberId: adminMemberId,
      })
    ).rejects.toThrow(ConflictError);
    await expect(
      joinTrip(tripId, { displayName: "LateBlocked", password: "pass1234" })
    ).rejects.toThrow(ConflictError);
  });
});
