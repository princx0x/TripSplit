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

/**
 * Greedy debt simplification matching largest debtor with largest creditor.
 * Collapses circular debts and produces at most (n - 1) transfers.
 */
export function simplifyDebts(balances: MemberBalance[]): SettlementTransfer[] {
  const creditors: Array<{ memberId: string; amount: number }> = [];
  const debtors: Array<{ memberId: string; amount: number }> = [];

  for (const b of balances) {
    if (b.netMinor > 0) {
      creditors.push({ memberId: b.memberId, amount: b.netMinor });
    } else if (b.netMinor < 0) {
      debtors.push({ memberId: b.memberId, amount: -b.netMinor });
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
 * Aggregates full end-of-trip analytics and settlement plan.
 */
export function computeTripSummary(
  members: MoneyMember[],
  expenses: MoneyExpense[]
): TripSummary {
  const balances = computeMemberBalances(members, expenses);
  const settlements = simplifyDebts(balances);

  let totalMinor = 0;
  const catMap = new Map<ExpenseCategory, { amountMinor: number; count: number }>();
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
