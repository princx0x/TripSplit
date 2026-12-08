import { z } from "zod";

export const ALLOWED_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "THB",
  "SGD",
] as const;

export const EXPENSE_CATEGORIES = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
] as const;

export const SPLIT_TYPES = ["equal", "exact", "percent", "shares"] as const;

export const TRAVEL_MODES = [
  "car",
  "bus",
  "train",
  "flight",
  "bike",
  "walking",
] as const;

export const MEMBER_ROLES = ["admin", "member"] as const;

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const dateSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, {
    message: "Must be a valid calendar date in YYYY-MM-DD format",
  });

const trimmedRequired = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

export const createTripSchema = z
  .object({
    name: trimmedRequired("Trip name", 80),
    origin: trimmedRequired("Origin", 80),
    destination: trimmedRequired("Destination", 80),
    startDate: dateSchema,
    endDate: dateSchema,
    currency: z.enum(ALLOWED_CURRENCIES).default("INR"),
    adminName: trimmedRequired("Admin name", 80),
    adminPassword: z
      .string()
      .min(4, "Admin password must be at least 4 characters")
      .max(128, "Password too long"),
    initialMode: z.enum(TRAVEL_MODES).optional().default("car"),
  })
  .refine((d) => d.endDate >= d.startDate, {
    path: ["endDate"],
    message: "End date must be on or after start date",
  });

export const joinTripSchema = z.object({
  displayName: trimmedRequired("Display name", 80),
  password: z
    .string()
    .min(4, "Password must be at least 4 characters")
    .max(128, "Password too long"),
  upiId: z
    .string()
    .trim()
    .max(100, "UPI ID must be at most 100 characters")
    .nullable()
    .optional(),
});

export const updateMemberSchema = z.object({
  role: z.enum(MEMBER_ROLES).optional(),
  leftAt: z
    .union([dateSchema, z.null()])
    .optional(),
  joinedAt: dateSchema.optional(),
  upiId: z
    .union([z.string().trim().max(100, "UPI ID too long"), z.null()])
    .optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

export const addStopSchema = z.object({
  name: trimmedRequired("Stop name", 80),
  insertAtPosition: z.number().int().min(0).optional(),
  arrivalAt: z.string().trim().max(40).optional().default(""),
  departureAt: z.string().trim().max(40).optional().default(""),
  stayDuration: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
  modeFromPrev: z.enum(TRAVEL_MODES).optional(),
});

export const updateStopSchema = z.object({
  stopId: trimmedRequired("stopId", 80),
  name: trimmedRequired("Stop name", 80).optional(),
  arrivalAt: z.string().trim().max(40).optional(),
  departureAt: z.string().trim().max(40).optional(),
  stayDuration: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(500).optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

export const reorderStopsSchema = z.object({
  action: z.literal("reorder"),
  orderedStopIds: z.array(z.string().min(1)).min(2),
});

export const updateLegSchema = z.object({
  mode: z.enum(TRAVEL_MODES),
});

export const expenseBodySchema = z.object({
  title: trimmedRequired("Title", 120),
  amountMinor: z
    .number()
    .int("Amount must be an integer in minor units")
    .min(1, "Amount must be at least 1 minor unit")
    .max(100_000_000_000, "Amount exceeds maximum limit"),
  category: z.enum(EXPENSE_CATEGORIES),
  expenseDate: dateSchema,
  paidBy: trimmedRequired("paidBy", 80),
  splitType: z.enum(SPLIT_TYPES),
  isFixedCost: z.boolean().default(false),
  selectedMemberIds: z.array(z.string().min(1)).default([]),
  overrideMemberIds: z.array(z.string().min(1)).optional().default([]),
  exactAmountsMinor: z
    .record(z.string(), z.number().int().min(0))
    .optional(),
  splitWeights: z
    .record(z.string(), z.number().min(0))
    .optional(),
});

export const updateExpenseSchema = expenseBodySchema.extend({
  expenseId: trimmedRequired("expenseId", 80),
  expectedVersion: z.number().int().min(1).optional(),
});

export const toggleSettlementSchema = z.object({
  fromMemberId: trimmedRequired("fromMemberId", 80),
  toMemberId: trimmedRequired("toMemberId", 80),
  amountMinor: z.number().int().min(1).max(100_000_000_000),
  isPaid: z.boolean(),
});

export function isExpenseOutsideTripWindow(
  expenseDate: string,
  startDate: string,
  endDate: string
): boolean {
  const expMs = Date.parse(`${expenseDate}T00:00:00Z`);
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  return expMs < startMs - thirtyDaysMs || expMs > endMs + thirtyDaysMs;
}

export function formatZodError(err: z.ZodError): string {
  return err.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");
}
