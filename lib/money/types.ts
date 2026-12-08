export type MemberRole = "admin" | "member";

export type TravelMode =
  | "car"
  | "bus"
  | "train"
  | "flight"
  | "bike"
  | "walking";

export type ExpenseCategory =
  | "stay"
  | "food"
  | "transport"
  | "activities"
  | "shopping"
  | "other";

export type SplitType = "equal" | "exact" | "percent" | "shares";

export interface MoneyMember {
  id: string;
  displayName: string;
  role: MemberRole;
  joinedAt: string; // ISO date (YYYY-MM-DD) or ISO datetime
  leftAt?: string | null;
}

export interface ExpenseSplit {
  memberId: string;
  shareMinor: number;
}

export interface MoneyExpense {
  id: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseDate: string; // YYYY-MM-DD or ISO datetime
  paidBy: string;
  splitType: SplitType;
  isFixedCost: boolean;
  splits: ExpenseSplit[];
}

export type ExclusionReason =
  | "included"
  | "admin_override"
  | "not_selected"
  | "joined_after"
  | "left_before";

export interface MemberEligibility {
  memberId: string;
  eligible: boolean;
  included: boolean;
  reason: ExclusionReason;
}

export interface MemberBalance {
  memberId: string;
  displayName: string;
  paidMinor: number;
  consumedMinor: number;
  netMinor: number;
}

export interface SettlementTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

export interface CategoryTotal {
  category: ExpenseCategory;
  amountMinor: number;
  count: number;
}

export interface DayTotal {
  date: string;
  amountMinor: number;
  count: number;
}

export interface TripSummary {
  totalMinor: number;
  expenseCount: number;
  balances: MemberBalance[];
  settlements: SettlementTransfer[];
  byCategory: CategoryTotal[];
  byDay: DayTotal[];
}
