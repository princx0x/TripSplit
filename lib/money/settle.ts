import type {
  CategoryTotal,
  DayTotal,
  ExpenseCategory,
  MemberBalance,
  MoneyExpense,
  MoneyMember,
  SettlementTransfer,
  TripSummary,
} from "./types";

const ALL_CATEGORIES: ExpenseCategory[] = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
];

const EXACT_SUBSET_LIMIT = 14;

/**
 * Computes paid, consumed, and net minor-unit balances for every member.
 * Positive netMinor => group owes this member.
 * Negative netMinor => this member owes the group.
 */
export function computeMemberBalances(
  members: MoneyMember[],
  expenses: MoneyExpense[]
): MemberBalance[] {
  const paidMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    consumedMap.set(m.id, 0);
  }

  for (const exp of expenses) {
    paidMap.set(exp.paidBy, (paidMap.get(exp.paidBy) ?? 0) + exp.amountMinor);
    for (const split of exp.splits) {
      consumedMap.set(
        split.memberId,
        (consumedMap.get(split.memberId) ?? 0) + split.shareMinor
      );
    }
  }

  return members.map((m) => {
    const paidMinor = paidMap.get(m.id) ?? 0;
    const consumedMinor = consumedMap.get(m.id) ?? 0;
    return {
      memberId: m.id,
      displayName: m.displayName,
      paidMinor,
      consumedMinor,
      netMinor: paidMinor - consumedMinor,
    };
  });
}

function greedySettle(
  group: Array<{ memberId: string; netMinor: number }>
): SettlementTransfer[] {
  const creditors: Array<{ memberId: string; amount: number }> = [];
  const debtors: Array<{ memberId: string; amount: number }> = [];

  for (const item of group) {
    if (item.netMinor > 0) {
      creditors.push({ memberId: item.memberId, amount: item.netMinor });
    } else if (item.netMinor < 0) {
      debtors.push({ memberId: item.memberId, amount: -item.netMinor });
    }
  }

  const transfers: SettlementTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(
      (a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId)
    );
    debtors.sort(
      (a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId)
    );

    const creditor = creditors[0];
    const debtor = debtors[0];
    const transferAmount = Math.min(creditor.amount, debtor.amount);

    if (transferAmount > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountMinor: transferAmount,
      });
    }

    creditor.amount -= transferAmount;
    debtor.amount -= transferAmount;

    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }

  return transfers;
}

/**
 * Optimal debt simplification:
 * - Filters out zero balances.
 * - For <= 14 non-zero members, uses bitmask DP to maximize disjoint
 *   zero-sum subsets, producing the exact mathematical minimum number
 *   of transfers (nonZeroCount - maxGroups).
 * - Above 14 non-zero members, falls back to largest-debtor/largest-creditor greedy matching.
 */
export function simplifyDebts(balances: MemberBalance[]): SettlementTransfer[] {
  const nonZero = balances
    .filter((b) => b.netMinor !== 0)
    .map((b) => ({ memberId: b.memberId, netMinor: b.netMinor }))
    .sort((a, b) => a.memberId.localeCompare(b.memberId));

  const n = nonZero.length;
  if (n === 0) return [];

  if (n > EXACT_SUBSET_LIMIT) {
    return greedySettle(nonZero);
  }

  const totalMasks = 1 << n;
  const subsetSum = new Int32Array(totalMasks);
  // Note: for amounts larger than 32-bit signed ints, use Float64Array (exact up to 2^53)
  const exactSum = new Float64Array(totalMasks);
  for (let mask = 1; mask < totalMasks; mask++) {
    const lsb = mask & -mask;
    const bit = Math.clz32(lsb) ^ 31;
    exactSum[mask] = exactSum[mask ^ lsb] + nonZero[bit].netMinor;
  }
  void subsetSum;

  const dp = new Int16Array(totalMasks);
  dp.fill(-1);
  dp[0] = 0;

  const choice = new Int32Array(totalMasks);

  for (let mask = 1; mask < totalMasks; mask++) {
    if (exactSum[mask] !== 0) continue;

    const lsb = mask & -mask;
    const rest = mask ^ lsb;
    let s = rest;
    while (true) {
      const sub = s | lsb;
      if (exactSum[sub] === 0) {
        const rem = mask ^ sub;
        if (dp[rem] >= 0 && dp[rem] + 1 > dp[mask]) {
          dp[mask] = dp[rem] + 1;
          choice[mask] = sub;
        }
      }
      if (s === 0) break;
      s = (s - 1) & rest;
    }
  }

  const fullMask = totalMasks - 1;
  if (dp[fullMask] <= 0) {
    return greedySettle(nonZero);
  }

  const transfers: SettlementTransfer[] = [];
  let cur = fullMask;
  while (cur !== 0) {
    const sub = choice[cur] || cur;
    const group: Array<{ memberId: string; netMinor: number }> = [];
    for (let i = 0; i < n; i++) {
      if ((sub & (1 << i)) !== 0) {
        group.push(nonZero[i]);
      }
    }
    transfers.push(...greedySettle(group));
    cur ^= sub;
  }

  transfers.sort(
    (a, b) =>
      b.amountMinor - a.amountMinor ||
      a.fromMemberId.localeCompare(b.fromMemberId) ||
      a.toMemberId.localeCompare(b.toMemberId)
  );

  return transfers;
}

/**
 * Aggregates full end-of-trip analytics and settlement plan.
 */
export function computeTripSummary(
  members: MoneyMember[],
  expenses: MoneyExpense[]
): TripSummary {
  const balances = computeMemberBalances(members, expenses);
  const settlements = simplifyDebts(balances);

  let totalMinor = 0;
  const catMap = new Map<
    ExpenseCategory,
    { amountMinor: number; count: number }
  >();
  for (const c of ALL_CATEGORIES) {
    catMap.set(c, { amountMinor: 0, count: 0 });
  }

  const dayMap = new Map<string, { amountMinor: number; count: number }>();

  for (const exp of expenses) {
    totalMinor += exp.amountMinor;

    const catEntry = catMap.get(exp.category) ?? { amountMinor: 0, count: 0 };
    catEntry.amountMinor += exp.amountMinor;
    catEntry.count += 1;
    catMap.set(exp.category, catEntry);

    const dayKey = exp.expenseDate.slice(0, 10);
    const dayEntry = dayMap.get(dayKey) ?? { amountMinor: 0, count: 0 };
    dayEntry.amountMinor += exp.amountMinor;
    dayEntry.count += 1;
    dayMap.set(dayKey, dayEntry);
  }

  const byCategory: CategoryTotal[] = ALL_CATEGORIES.map((category) => {
    const entry = catMap.get(category) ?? { amountMinor: 0, count: 0 };
    return {
      category,
      amountMinor: entry.amountMinor,
      count: entry.count,
    };
  });

  const byDay: DayTotal[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, entry]) => ({
      date,
      amountMinor: entry.amountMinor,
      count: entry.count,
    }));

  return {
    totalMinor,
    expenseCount: expenses.length,
    balances,
    settlements,
    byCategory,
    byDay,
  };
}
