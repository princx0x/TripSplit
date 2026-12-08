import type {
  ExpenseCategory,
  ExpenseSplit,
  MemberRole,
  SplitType,
  TravelMode,
  TripSummary,
} from "@/lib/money";

export type TripStatus = "active" | "closed";

export interface TripRecord {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  currency: string;
  joinCode: string;
  status: TripStatus;
  version: number;
  createdAt: string;
}

export interface MemberRecord {
  id: string;
  tripId: string;
  displayName: string;
  role: MemberRole;
  joinedAt: string; // YYYY-MM-DD (trip-local date)
  joinedAtTs?: string | null; // ISO timestamp for audit
  leftAt: string | null;
  upiId?: string | null;
  passwordHash?: string | null;
  hasPassword?: boolean;
  version: number;
}

export interface StopRecord {
  id: string;
  tripId: string;
  position: number;
  name: string;
  arrivalAt: string;
  departureAt: string;
  stayDuration: string;
  notes: string;
  lat?: number | null;
  lng?: number | null;
  version: number;
}

export interface LegRecord {
  id: string;
  tripId: string;
  fromStopId: string;
  toStopId: string;
  mode: TravelMode;
}

export interface ExpenseRecord {
  id: string;
  tripId: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseDate: string; // YYYY-MM-DD
  paidBy: string;
  splitType: SplitType;
  isFixedCost: boolean;
  selectedMemberIds: string[];
  overrideMemberIds: string[];
  splits: ExpenseSplit[];
  splitWeights?: Record<string, number> | null;
  createdByMemberId?: string;
  outsideTripWindow?: boolean;
  version: number;
  createdAt: string;
}

export interface SettlementPaymentRecord {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  isPaid: boolean;
  paidAt: string | null;
}

export interface ActivityLogRecord {
  id: string;
  tripId: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface TripBundle {
  trip: TripRecord;
  members: MemberRecord[];
  stops: StopRecord[];
  legs: LegRecord[];
  expenses: ExpenseRecord[];
  settlementPayments: SettlementPaymentRecord[];
  activityLog: ActivityLogRecord[];
  summary: TripSummary;
  authenticatedMemberId?: string | null;
  warnings?: string[];
}

export interface DatabaseSchema {
  trips: TripRecord[];
  members: MemberRecord[];
  stops: StopRecord[];
  legs: LegRecord[];
  expenses: ExpenseRecord[];
  settlementPayments: SettlementPaymentRecord[];
  activityLog: ActivityLogRecord[];
}
