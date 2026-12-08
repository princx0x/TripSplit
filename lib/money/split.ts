import type {
  ExpenseSplit,
  MemberEligibility,
  MoneyMember,
  SplitType,
} from "./types";

function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function toDayString(value: string): string {
  return value.trim().slice(0, 10);
}

/**
 * Compares two date/datetime strings.
 * If either value is a calendar date (YYYY-MM-DD), compares by calendar day
 * so an expense logged on Day 4 includes a member who joined on Day 4.
 * Otherwise compares exact timestamps.
 */
export function compareDateStrings(a: string, b: string): number {
  if (isDateOnly(a) || isDateOnly(b)) {
    const dayA = toDayString(a);
    const dayB = toDayString(b);
    if (dayA < dayB) return -1;
    if (dayA > dayB) return 1;
    return 0;
  }
  const timeA = Date.parse(a);
  const timeB = Date.parse(b);
  if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
    return a.localeCompare(b);
  }
  return timeA - timeB;
}

/**
 * Evaluates which members are eligible for an expense on `expenseDate`,
 * respecting joinedAt / leftAt timestamps and optional Admin overrides.
 */
export function evaluateMemberEligibility(params: {
  members: MoneyMember[];
  expenseDate: string;
  selectedMemberIds: string[];
  overrideMemberIds?: string[];
}): MemberEligibility[] {
  const selectedSet = new Set(params.selectedMemberIds);
  const overrideSet = new Set(params.overrideMemberIds ?? []);

  return params.members.map((member) => {
    const joinedBeforeOrOn =
      compareDateStrings(member.joinedAt, params.expenseDate) <= 0;
    const notLeftYet =
      !member.leftAt ||
      compareDateStrings(params.expenseDate, member.leftAt) <= 0;
    const dateEligible = joinedBeforeOrOn && notLeftYet;

    const isSelected = selectedSet.has(member.id);
    const isOverridden = overrideSet.has(member.id);

    if (!isSelected && !isOverridden) {
      return {
        memberId: member.id,
        eligible: dateEligible,
        included: false,
        reason: "not_selected",
      };
    }

    if (!joinedBeforeOrOn) {
      if (isOverridden) {
        return {
          memberId: member.id,
          eligible: false,
          included: true,
          reason: "admin_override",
        };
      }
      return {
        memberId: member.id,
        eligible: false,
        included: false,
        reason: "joined_after",
      };
    }

    if (!notLeftYet) {
      if (isOverridden) {
        return {
          memberId: member.id,
          eligible: false,
          included: true,
          reason: "admin_override",
        };
      }
      return {
        memberId: member.id,
        eligible: false,
        included: false,
        reason: "left_before",
      };
    }

    return {
      memberId: member.id,
      eligible: true,
      included: true,
      reason: "included",
    };
  });
}

export interface ComputeSplitsInput {
  amountMinor: number;
  splitType: SplitType;
  members: MoneyMember[];
  expenseDate: string;
  selectedMemberIds: string[];
  overrideMemberIds?: string[];
  exactAmountsMinor?: Record<string, number>;
  /** Optional deterministic seed (e.g. expense ID) to rotate remainder paise fairly. */
  seed?: string | number;
}

export interface ComputeSplitsResult {
  splits: ExpenseSplit[];
  eligibility: MemberEligibility[];
}

function hashSeed(seed: string | number | undefined): number {
  if (seed === undefined || seed === 0 || seed === "") return 0;
  if (typeof seed === "number") return Math.abs(Math.trunc(seed));
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Checks whether the payer was an active member on `expenseDate`.
 * Returns a non-blocking warning so Admins can still log historical expenses.
 */
export function checkPayerEligibility(
  members: MoneyMember[],
  paidBy: string,
  expenseDate: string
): { eligible: boolean; warning?: string } {
  const payer = members.find((m) => m.id === paidBy);
  if (!payer) {
    return { eligible: false, warning: "Payer is not a member of this trip." };
  }
  if (compareDateStrings(payer.joinedAt, expenseDate) > 0) {
    return {
      eligible: false,
      warning: `Warning: Payer ${payer.displayName} joined on ${payer.joinedAt}, which is after this expense date (${expenseDate}).`,
    };
  }
  if (payer.leftAt && compareDateStrings(expenseDate, payer.leftAt) > 0) {
    return {
      eligible: false,
      warning: `Warning: Payer ${payer.displayName} left on ${payer.leftAt}, which is before this expense date (${expenseDate}).`,
    };
  }
  return { eligible: true };
}

/**
 * Computes integer minor-unit splits for an expense.
 * Guarantees splits sum exactly to `amountMinor`.
 */
export function computeExpenseSplits(
  input: ComputeSplitsInput
): ComputeSplitsResult {
  const { amountMinor, splitType } = input;

  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error("Expense amount must be a positive integer in minor units.");
  }

  const eligibility = evaluateMemberEligibility({
    members: input.members,
    expenseDate: input.expenseDate,
    selectedMemberIds: input.selectedMemberIds,
    overrideMemberIds: input.overrideMemberIds,
  });

  const includedIds = eligibility
    .filter((item) => item.included)
    .map((item) => item.memberId);

  if (includedIds.length === 0) {
    throw new Error("At least one eligible participant must be included.");
  }

  if (splitType === "equal") {
    const count = includedIds.length;
    const base = Math.floor(amountMinor / count);
    const remainder = amountMinor % count;
    const startOffset = hashSeed(input.seed) % count;

    const extraIndices = new Set<number>();
    for (let k = 0; k < remainder; k++) {
      extraIndices.add((startOffset + k) % count);
    }

    const splits: ExpenseSplit[] = includedIds.map((memberId, index) => ({
      memberId,
      shareMinor: extraIndices.has(index) ? base + 1 : base,
    }));

    return { splits, eligibility };
  }

  // Exact split: verify no ineligible/excluded member was assigned a non-zero amount
  const exactMap = input.exactAmountsMinor ?? {};
  const memberById = new Map(input.members.map((m) => [m.id, m]));
  const includedSet = new Set(includedIds);

  for (const [memberId, rawShare] of Object.entries(exactMap)) {
    if (!Number.isInteger(rawShare) || rawShare < 0) {
      throw new Error("Exact split amounts must be non-negative integers.");
    }
    if (rawShare > 0 && !includedSet.has(memberId)) {
      const m = memberById.get(memberId);
      const elig = eligibility.find((e) => e.memberId === memberId);
      const name = m?.displayName ?? memberId;
      const reasonText =
        elig?.reason === "joined_after"
          ? `joined on ${m?.joinedAt} (after expense date ${input.expenseDate})`
          : elig?.reason === "left_before"
            ? `left on ${m?.leftAt} (before expense date ${input.expenseDate})`
            : "not selected for this expense";
      throw new Error(
        `${name} cannot be assigned an exact split amount because they are ineligible (${reasonText}).`
      );
    }
  }

  const splits: ExpenseSplit[] = includedIds.map((memberId) => {
    const shareMinor = exactMap[memberId] ?? 0;
    if (!Number.isInteger(shareMinor) || shareMinor < 0) {
      throw new Error("Exact split amounts must be non-negative integers.");
    }
    return { memberId, shareMinor };
  });

  const sum = splits.reduce((acc, item) => acc + item.shareMinor, 0);
  if (sum !== amountMinor) {
    throw new Error(
      `Exact split total (${sum}) does not match expense amount (${amountMinor}).`
    );
  }

  return { splits, eligibility };
}
