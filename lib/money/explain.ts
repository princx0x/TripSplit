import { evaluateMemberEligibility } from "./split";
import type {
  ExclusionReason,
  MoneyExpense,
  MoneyMember,
} from "./types";

export interface MemberChargeExplanation {
  memberId: string;
  displayName: string;
  included: boolean;
  reason: ExclusionReason;
  shareMinor: number;
  paidMinor: number;
  netImpactMinor: number;
  headline: string;
  explanation: string;
}

export interface ExpenseChargeReport {
  expenseId: string;
  formulaSummary: string;
  eligibleCount: number;
  memberExplanations: MemberChargeExplanation[];
}

function fmt(amountMinor: number, currency: string): string {
  const major = amountMinor / 100;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}

/**
 * Generates deterministic, human-readable explanations for why every member
 * was charged (or excluded from) a given expense.
 */
export function explainExpenseCharges(params: {
  expense: MoneyExpense;
  members: MoneyMember[];
  selectedMemberIds: string[];
  overrideMemberIds?: string[];
  currency?: string;
}): ExpenseChargeReport {
  const {
    expense,
    members,
    selectedMemberIds,
    overrideMemberIds = [],
    currency = "INR",
  } = params;

  const eligibility = evaluateMemberEligibility({
    members,
    expenseDate: expense.expenseDate,
    selectedMemberIds,
    overrideMemberIds,
  });

  const splitByMember = new Map(
    expense.splits.map((s) => [s.memberId, s.shareMinor])
  );
  const includedCount = expense.splits.length;

  let formulaSummary = "";
  if (expense.splitType === "equal" && includedCount > 0) {
    const base = Math.floor(expense.amountMinor / includedCount);
    const remainder = expense.amountMinor % includedCount;
    if (remainder === 0) {
      formulaSummary = `${fmt(
        expense.amountMinor,
        currency
      )} ÷ ${includedCount} ${
        includedCount === 1 ? "person" : "people"
      } = ${fmt(base, currency)} each`;
    } else {
      formulaSummary = `${fmt(
        expense.amountMinor,
        currency
      )} ÷ ${includedCount} people = ${fmt(
        base + 1,
        currency
      )} (first ${remainder}) + ${fmt(base, currency)} (remaining ${
        includedCount - remainder
      })`;
    }
  } else if (expense.splitType === "percent") {
    formulaSummary = `Percentage split across ${includedCount} ${
      includedCount === 1 ? "person" : "people"
    } totaling ${fmt(expense.amountMinor, currency)}`;
  } else if (expense.splitType === "shares") {
    formulaSummary = `Weighted shares split across ${includedCount} ${
      includedCount === 1 ? "person" : "people"
    } totaling ${fmt(expense.amountMinor, currency)}`;
  } else {
    formulaSummary = `Exact split across ${includedCount} ${
      includedCount === 1 ? "person" : "people"
    } totaling ${fmt(expense.amountMinor, currency)}`;
  }

  const memberExplanations: MemberChargeExplanation[] = members.map((m) => {
    const elig = eligibility.find((e) => e.memberId === m.id);
    const reason: ExclusionReason = elig?.reason ?? "not_selected";
    const included = Boolean(elig?.included);
    const shareMinor = splitByMember.get(m.id) ?? 0;
    const paidMinor = expense.paidBy === m.id ? expense.amountMinor : 0;
    const netImpactMinor = paidMinor - shareMinor;

    let headline = "";
    let explanation = "";

    switch (reason) {
      case "joined_after":
        headline = `Excluded (Joined ${m.joinedAt})`;
        explanation = `${m.displayName} joined the trip on ${m.joinedAt}, which is after this expense date (${expense.expenseDate}), so they were automatically excluded (${fmt(0, currency)}).`;
        break;
      case "left_before":
        headline = `Excluded (Left ${m.leftAt})`;
        explanation = `${m.displayName} left the trip on ${m.leftAt}, before this expense date (${expense.expenseDate}), so they were automatically excluded (${fmt(0, currency)}).`;
        break;
      case "not_selected":
        headline = "Excluded (Not selected)";
        explanation = `${m.displayName} was not selected as a participant for "${expense.title}" (${fmt(0, currency)}).`;
        break;
      case "admin_override":
        headline = `Included via Admin Override (${fmt(shareMinor, currency)})`;
        explanation = `A Trip Admin explicitly overrode date eligibility to include ${m.displayName} in "${expense.title}" for a share of ${fmt(shareMinor, currency)}.`;
        break;
      case "included":
      default: {
        headline = `Charged ${fmt(shareMinor, currency)}`;
        const baseDesc =
          expense.splitType === "equal"
            ? `${m.displayName} was active on ${expense.expenseDate} (joined ${m.joinedAt}) and included in the equal split among ${includedCount} ${
                includedCount === 1 ? "person" : "people"
              } (${fmt(shareMinor, currency)}).`
            : expense.splitType === "percent"
              ? `${m.displayName} was active on ${expense.expenseDate} and charged ${fmt(shareMinor, currency)} by percentage share.`
              : expense.splitType === "shares"
                ? `${m.displayName} was active on ${expense.expenseDate} and charged ${fmt(shareMinor, currency)} by weighted shares.`
                : `${m.displayName} was active on ${expense.expenseDate} and assigned an exact share of ${fmt(shareMinor, currency)}.`;

        if (paidMinor > 0) {
          explanation = `${baseDesc} Because ${m.displayName} paid ${fmt(
            paidMinor,
            currency
          )}, their own share of ${fmt(
            shareMinor,
            currency
          )} is subtracted, leaving ${fmt(
            netImpactMinor,
            currency
          )} owed by the group.`;
        } else {
          explanation = baseDesc;
        }
        break;
      }
    }

    return {
      memberId: m.id,
      displayName: m.displayName,
      included,
      reason,
      shareMinor,
      paidMinor,
      netImpactMinor,
      headline,
      explanation,
    };
  });

  return {
    expenseId: expense.id,
    formulaSummary,
    eligibleCount: includedCount,
    memberExplanations,
  };
}
