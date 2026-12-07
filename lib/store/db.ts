import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { hashPassword, verifyPassword } from "@/lib/auth/session";
import {
  computeExpenseSplits,
  computeTripSummary,
  type ExpenseCategory,
  type MemberRole,
  type SplitType,
  type TravelMode,
} from "@/lib/money";
import {
  createDemoSeedData,
  DEMO_PASSWORD,
  DEMO_TRIP_ID,
} from "./seed";
import type {
  DatabaseSchema,
  LegRecord,
  MemberRecord,
  StopRecord,
  TripBundle,
  TripStatus,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "tripsplit.json");

let writeQueue: Promise<unknown> = Promise.resolve();

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionError";
  }
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function generateJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

async function readDb(): Promise<DatabaseSchema> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as DatabaseSchema;

    // Auto-migrate pre-auth demo members if needed
    let migrated = false;
    for (const m of parsed.members) {
      if (m.tripId === DEMO_TRIP_ID && !m.passwordHash) {
        m.passwordHash = hashPassword(DEMO_PASSWORD);
        migrated = true;
      }
    }
    if (migrated) {
      await writeDb(parsed);
    }
    return parsed;
  } catch {
    const seeded = createDemoSeedData();
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(seeded, null, 2), "utf-8");
    return seeded;
  }
}

async function writeDb(data: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpFile, DATA_FILE);
}

function withLock<T>(fn: (db: DatabaseSchema) => Promise<T> | T): Promise<T> {
  const next = writeQueue.then(async () => {
    const db = await readDb();
    const result = await fn(db);
    await writeDb(db);
    return result;
  });
  writeQueue = next.catch(() => undefined);
  return next;
}

function sanitizeMember(member: MemberRecord): MemberRecord {
  const { passwordHash, ...rest } = member;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
  };
}

function requireActorMember(
  db: DatabaseSchema,
  tripId: string,
  actorMemberId: string | null | undefined
): MemberRecord {
  if (!actorMemberId) {
    throw new AuthError("Sign in with your member password to make changes.");
  }
  const actor = db.members.find(
    (m) => m.id === actorMemberId && m.tripId === tripId
  );
  if (!actor) {
    throw new AuthError("Your session is not valid for this trip. Please sign in again.");
  }
  return actor;
}

function buildBundle(
  db: DatabaseSchema,
  tripId: string,
  authenticatedMemberId?: string | null
): TripBundle | null {
  const trip = db.trips.find((t) => t.id === tripId);
  if (!trip) return null;

  const rawMembers = db.members.filter((m) => m.tripId === tripId);
  const members = rawMembers.map(sanitizeMember);
  const stops = db.stops
    .filter((s) => s.tripId === tripId)
    .sort((a, b) => a.position - b.position);
  const legs = db.legs.filter((l) => l.tripId === tripId);
  const expenses = db.expenses
    .filter((e) => e.tripId === tripId)
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  const settlementPayments = db.settlementPayments.filter(
    (p) => p.tripId === tripId
  );
  const activityLog = db.activityLog
    .filter((a) => a.tripId === tripId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const summary = computeTripSummary(members, expenses);

  const validAuthId =
    authenticatedMemberId &&
    members.some((m) => m.id === authenticatedMemberId)
      ? authenticatedMemberId
      : null;

  return {
    trip,
    members,
    stops,
    legs,
    expenses,
    settlementPayments,
    activityLog,
    summary,
    authenticatedMemberId: validAuthId,
  };
}

function rebuildLegsForStops(
  db: DatabaseSchema,
  tripId: string,
  orderedStops: StopRecord[],
  defaultMode: TravelMode = "car"
) {
  const existingLegs = db.legs.filter((l) => l.tripId === tripId);
  const modeByPair = new Map<string, TravelMode>();
  for (const leg of existingLegs) {
    modeByPair.set(`${leg.fromStopId}->${leg.toStopId}`, leg.mode);
  }

  db.legs = db.legs.filter((l) => l.tripId !== tripId);

  for (let i = 0; i < orderedStops.length - 1; i++) {
    const from = orderedStops[i];
    const to = orderedStops[i + 1];
    const preservedMode =
      modeByPair.get(`${from.id}->${to.id}`) ?? defaultMode;
    const leg: LegRecord = {
      id: uid("leg"),
      tripId,
      fromStopId: from.id,
      toStopId: to.id,
      mode: preservedMode,
    };
    db.legs.push(leg);
  }
}

export async function listTrips() {
  const db = await readDb();
  return db.trips.map((trip) => ({
    ...trip,
    memberCount: db.members.filter((m) => m.tripId === trip.id).length,
    stopCount: db.stops.filter((s) => s.tripId === trip.id).length,
    expenseCount: db.expenses.filter((e) => e.tripId === trip.id).length,
  }));
}

export async function getTripBundleByIdOrCode(
  idOrCode: string,
  authenticatedMemberId?: string | null
): Promise<TripBundle | null> {
  const db = await readDb();
  const normalized = idOrCode.trim();
  const trip = db.trips.find(
    (t) =>
      t.id === normalized ||
      t.joinCode.toUpperCase() === normalized.toUpperCase()
  );
  if (!trip) return null;
  return buildBundle(db, trip.id, authenticatedMemberId);
}

export async function authenticateMember(
  idOrCode: string,
  memberId: string,
  password: string
): Promise<{ bundle: TripBundle; member: MemberRecord }> {
  const db = await readDb();
  const normalized = idOrCode.trim();
  const trip = db.trips.find(
    (t) =>
      t.id === normalized ||
      t.joinCode.toUpperCase() === normalized.toUpperCase()
  );
  if (!trip) throw new Error("Trip not found.");

  const member = db.members.find(
    (m) => m.id === memberId && m.tripId === trip.id
  );
  if (!member) throw new Error("Member not found.");

  if (!member.passwordHash) {
    throw new AuthError("This member has no password configured.");
  }

  if (!verifyPassword(password, member.passwordHash)) {
    throw new AuthError("Incorrect password for this member.");
  }

  const sanitized = sanitizeMember(member);
  return {
    bundle: buildBundle(db, trip.id, member.id)!,
    member: sanitized,
  };
}

export async function createTrip(input: {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  adminName: string;
  adminPassword: string;
  initialMode?: TravelMode;
}): Promise<{ bundle: TripBundle; adminMemberId: string }> {
  if (!input.adminPassword || input.adminPassword.length < 4) {
    throw new Error("Admin password must be at least 4 characters.");
  }

  return withLock((db) => {
    const tripId = uid("trip");
    let joinCode = generateJoinCode();
    while (db.trips.some((t) => t.joinCode === joinCode)) {
      joinCode = generateJoinCode();
    }

    const now = new Date().toISOString();
    const adminId = uid("mem");

    db.trips.push({
      id: tripId,
      name: input.name.trim(),
      origin: input.origin.trim(),
      destination: input.destination.trim(),
      startDate: input.startDate,
      endDate: input.endDate,
      currency: input.currency || "INR",
      joinCode,
      status: "active",
      version: 1,
      createdAt: now,
    });

    db.members.push({
      id: adminId,
      tripId,
      displayName: input.adminName.trim(),
      role: "admin",
      joinedAt: input.startDate,
      leftAt: null,
      upiId: null,
      passwordHash: hashPassword(input.adminPassword),
    });

    const originStop: StopRecord = {
      id: uid("stop"),
      tripId,
      position: 0,
      name: input.origin.trim(),
      arrivalAt: `${input.startDate}T08:00`,
      departureAt: `${input.startDate}T09:00`,
      stayDuration: "Origin",
      notes: "Trip starting point",
    };

    const destStop: StopRecord = {
      id: uid("stop"),
      tripId,
      position: 1,
      name: input.destination.trim(),
      arrivalAt: `${input.endDate}T12:00`,
      departureAt: `${input.endDate}T18:00`,
      stayDuration: "Destination",
      notes: "Final destination",
    };

    db.stops.push(originStop, destStop);
    db.legs.push({
      id: uid("leg"),
      tripId,
      fromStopId: originStop.id,
      toStopId: destStop.id,
      mode: input.initialMode ?? "car",
    });

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: input.adminName.trim(),
      action: "trip_created",
      detail: `Created ${input.name.trim()} (${input.origin.trim()} → ${input.destination.trim()})`,
      createdAt: now,
    });

    return {
      bundle: buildBundle(db, tripId, adminId)!,
      adminMemberId: adminId,
    };
  });
}

export async function joinTrip(
  idOrCode: string,
  input: {
    displayName: string;
    joinedAt: string;
    password: string;
    upiId?: string | null;
  }
): Promise<{ bundle: TripBundle; member: MemberRecord }> {
  if (!input.password || input.password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }

  return withLock((db) => {
    const trip = db.trips.find(
      (t) =>
        t.id === idOrCode ||
        t.joinCode.toUpperCase() === idOrCode.trim().toUpperCase()
    );
    if (!trip) {
      throw new Error("Trip not found for that join code.");
    }

    const cleanName = input.displayName.trim();
    const existing = db.members.find(
      (m) =>
        m.tripId === trip.id &&
        m.displayName.toLowerCase() === cleanName.toLowerCase()
    );

    if (existing) {
      if (
        !existing.passwordHash ||
        !verifyPassword(input.password, existing.passwordHash)
      ) {
        throw new AuthError(
          `A member named "${existing.displayName}" already exists. Enter their password to sign in.`
        );
      }
      return {
        bundle: buildBundle(db, trip.id, existing.id)!,
        member: sanitizeMember(existing),
      };
    }

    const member: MemberRecord = {
      id: uid("mem"),
      tripId: trip.id,
      displayName: cleanName,
      role: "member",
      joinedAt: input.joinedAt,
      leftAt: null,
      upiId: input.upiId ? input.upiId.trim() : null,
      passwordHash: hashPassword(input.password),
    };

    db.members.push(member);
    trip.version += 1;
    db.activityLog.push({
      id: uid("act"),
      tripId: trip.id,
      actorName: cleanName,
      action: "member_joined",
      detail: `${cleanName} joined the trip (effective ${input.joinedAt})`,
      createdAt: new Date().toISOString(),
    });

    return {
      bundle: buildBundle(db, trip.id, member.id)!,
      member: sanitizeMember(member),
    };
  });
}

export async function updateMember(
  tripId: string,
  memberId: string,
  input: {
    role?: MemberRole;
    leftAt?: string | null;
    joinedAt?: string;
    upiId?: string | null;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, input.actorMemberId);
    const member = db.members.find(
      (m) => m.id === memberId && m.tripId === tripId
    );
    if (!member) throw new Error("Member not found.");

    const isAdmin = actor.role === "admin";
    const isSelf = actor.id === memberId;

    if (
      (input.role !== undefined ||
        input.leftAt !== undefined ||
        input.joinedAt !== undefined) &&
      !isAdmin
    ) {
      throw new PermissionError(
        "Only a Trip Admin can change roles, join dates, or exit status."
      );
    }

    if (input.upiId !== undefined && !isSelf && !isAdmin) {
      throw new PermissionError(
        "You can only edit your own UPI ID unless you are a Trip Admin."
      );
    }

    const changes: string[] = [];
    if (input.role && input.role !== member.role) {
      member.role = input.role;
      changes.push(`role → ${input.role}`);
    }
    if (input.leftAt !== undefined) {
      member.leftAt = input.leftAt;
      changes.push(
        input.leftAt ? `marked left on ${input.leftAt}` : "reactivated member"
      );
    }
    if (input.joinedAt && input.joinedAt !== member.joinedAt) {
      member.joinedAt = input.joinedAt;
      changes.push(`join date → ${input.joinedAt}`);
    }
    if (input.upiId !== undefined) {
      const cleaned = input.upiId ? input.upiId.trim() : null;
      if (cleaned !== (member.upiId ?? null)) {
        member.upiId = cleaned;
        changes.push(cleaned ? "UPI ID updated" : "UPI ID cleared");
      }
    }

    if (changes.length > 0) {
      trip.version += 1;
      db.activityLog.push({
        id: uid("act"),
        tripId,
        actorName: actor.displayName,
        action: "member_updated",
        detail: `Updated ${member.displayName}: ${changes.join(", ")}`,
        createdAt: new Date().toISOString(),
      });
    }

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function updateTripStatus(
  tripId: string,
  status: TripStatus,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, actorMemberId);
    if (actor.role !== "admin") {
      throw new PermissionError(
        "Only a Trip Admin can close or reopen the trip."
      );
    }

    trip.status = status;
    trip.version += 1;
    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: status === "closed" ? "trip_closed" : "trip_reopened",
      detail:
        status === "closed"
          ? "Closed the trip and generated final settlement"
          : "Reopened the trip for editing",
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function addStop(
  tripId: string,
  input: {
    name: string;
    insertAtPosition?: number;
    arrivalAt?: string;
    departureAt?: string;
    stayDuration?: string;
    notes?: string;
    modeFromPrev?: TravelMode;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, input.actorMemberId);

    const stops = db.stops
      .filter((s) => s.tripId === tripId)
      .sort((a, b) => a.position - b.position);

    const pos =
      input.insertAtPosition !== undefined
        ? Math.max(0, Math.min(input.insertAtPosition, stops.length))
        : stops.length;

    const newStop: StopRecord = {
      id: uid("stop"),
      tripId,
      position: pos,
      name: input.name.trim(),
      arrivalAt: input.arrivalAt ?? "",
      departureAt: input.departureAt ?? "",
      stayDuration: input.stayDuration ?? "",
      notes: input.notes ?? "",
    };

    const updated = [...stops];
    updated.splice(pos, 0, newStop);
    updated.forEach((s, idx) => {
      s.position = idx;
    });

    db.stops = [...db.stops.filter((s) => s.tripId !== tripId), ...updated];
    rebuildLegsForStops(db, tripId, updated, input.modeFromPrev ?? "car");

    trip.origin = updated[0]?.name ?? trip.origin;
    trip.destination = updated[updated.length - 1]?.name ?? trip.destination;
    trip.version += 1;

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "stop_added",
      detail: `Added stop "${newStop.name}" at position #${pos + 1}`,
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function updateStop(
  tripId: string,
  stopId: string,
  input: {
    name?: string;
    arrivalAt?: string;
    departureAt?: string;
    stayDuration?: string;
    notes?: string;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, input.actorMemberId);
    const stop = db.stops.find((s) => s.id === stopId && s.tripId === tripId);
    if (!stop) throw new Error("Stop not found.");

    if (input.name !== undefined) stop.name = input.name.trim();
    if (input.arrivalAt !== undefined) stop.arrivalAt = input.arrivalAt;
    if (input.departureAt !== undefined) stop.departureAt = input.departureAt;
    if (input.stayDuration !== undefined) stop.stayDuration = input.stayDuration;
    if (input.notes !== undefined) stop.notes = input.notes;

    const stops = db.stops
      .filter((s) => s.tripId === tripId)
      .sort((a, b) => a.position - b.position);
    trip.origin = stops[0]?.name ?? trip.origin;
    trip.destination = stops[stops.length - 1]?.name ?? trip.destination;
    trip.version += 1;

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "stop_updated",
      detail: `Updated stop "${stop.name}"`,
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function reorderStops(
  tripId: string,
  orderedStopIds: string[],
  actorMemberId: string | null
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, actorMemberId);
    const currentStops = db.stops.filter((s) => s.tripId === tripId);
    const byId = new Map(currentStops.map((s) => [s.id, s]));

    if (orderedStopIds.length !== currentStops.length) {
      throw new Error("Reorder list must contain all stops.");
    }

    const reordered = orderedStopIds.map((id, idx) => {
      const stop = byId.get(id);
      if (!stop) throw new Error(`Unknown stop ID: ${id}`);
      stop.position = idx;
      return stop;
    });

    rebuildLegsForStops(db, tripId, reordered);
    trip.origin = reordered[0]?.name ?? trip.origin;
    trip.destination = reordered[reordered.length - 1]?.name ?? trip.destination;
    trip.version += 1;

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "stops_reordered",
      detail: `Reordered route: ${reordered.map((s) => s.name).join(" → ")}`,
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function deleteStop(
  tripId: string,
  stopId: string,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, actorMemberId);

    const existing = db.stops
      .filter((s) => s.tripId === tripId)
      .sort((a, b) => a.position - b.position);
    if (existing.length <= 2) {
      throw new Error("A route must keep at least an origin and a destination.");
    }

    const target = existing.find((s) => s.id === stopId);
    if (!target) throw new Error("Stop not found.");

    const remaining = existing.filter((s) => s.id !== stopId);
    remaining.forEach((s, idx) => {
      s.position = idx;
    });

    db.stops = [...db.stops.filter((s) => s.tripId !== tripId), ...remaining];
    rebuildLegsForStops(db, tripId, remaining);

    trip.origin = remaining[0]?.name ?? trip.origin;
    trip.destination = remaining[remaining.length - 1]?.name ?? trip.destination;
    trip.version += 1;

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "stop_removed",
      detail: `Removed stop "${target.name}"`,
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function updateLegMode(
  tripId: string,
  legId: string,
  mode: TravelMode,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, actorMemberId);
    const leg = db.legs.find((l) => l.id === legId && l.tripId === tripId);
    if (!leg) throw new Error("Leg not found.");

    leg.mode = mode;
    trip.version += 1;

    const fromStop = db.stops.find((s) => s.id === leg.fromStopId);
    const toStop = db.stops.find((s) => s.id === leg.toStopId);

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "leg_mode_changed",
      detail: `Changed travel mode for ${fromStop?.name ?? "?"} → ${
        toStop?.name ?? "?"
      } to ${mode}`,
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function addExpense(
  tripId: string,
  input: {
    title: string;
    amountMinor: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidBy: string;
    splitType: SplitType;
    isFixedCost: boolean;
    selectedMemberIds: string[];
    overrideMemberIds?: string[];
    exactAmountsMinor?: Record<string, number>;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, input.actorMemberId);

    if (
      input.overrideMemberIds &&
      input.overrideMemberIds.length > 0 &&
      actor.role !== "admin"
    ) {
      throw new PermissionError(
        "Only a Trip Admin can override late-joiner or early-leaver eligibility."
      );
    }

    const members = db.members.filter((m) => m.tripId === tripId);
    if (!members.some((m) => m.id === input.paidBy)) {
      throw new Error("Payer must be a member of this trip.");
    }

    const { splits } = computeExpenseSplits({
      amountMinor: input.amountMinor,
      splitType: input.splitType,
      members,
      expenseDate: input.expenseDate,
      selectedMemberIds: input.selectedMemberIds,
      overrideMemberIds: input.overrideMemberIds,
      exactAmountsMinor: input.exactAmountsMinor,
    });

    const now = new Date().toISOString();
    db.expenses.push({
      id: uid("exp"),
      tripId,
      title: input.title.trim(),
      amountMinor: input.amountMinor,
      category: input.category,
      expenseDate: input.expenseDate,
      paidBy: input.paidBy,
      splitType: input.splitType,
      isFixedCost: input.isFixedCost,
      selectedMemberIds: input.selectedMemberIds,
      overrideMemberIds: input.overrideMemberIds ?? [],
      splits,
      createdByMemberId: actor.id,
      createdAt: now,
    });

    trip.version += 1;
    const overrideNote =
      input.overrideMemberIds && input.overrideMemberIds.length > 0
        ? ` (Admin override applied for ${input.overrideMemberIds.length} member)`
        : "";

    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "expense_added",
      detail: `Added "${input.title.trim()}" (${(input.amountMinor / 100).toFixed(2)} ${trip.currency})${overrideNote}`,
      createdAt: now,
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function deleteExpense(
  tripId: string,
  expenseId: string,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, actorMemberId);

    const target = db.expenses.find(
      (e) => e.id === expenseId && e.tripId === tripId
    );
    if (!target) throw new Error("Expense not found.");

    const canModify =
      actor.role === "admin" ||
      target.paidBy === actor.id ||
      target.createdByMemberId === actor.id;

    if (!canModify) {
      throw new PermissionError(
        "You can only delete expenses you paid for or logged (unless you are a Trip Admin)."
      );
    }

    db.expenses = db.expenses.filter((e) => e.id !== expenseId);
    trip.version += 1;
    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "expense_deleted",
      detail: `Removed expense "${target.title}"`,
      createdAt: new Date().toISOString(),
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function toggleSettlementPaid(
  tripId: string,
  input: {
    fromMemberId: string;
    toMemberId: string;
    amountMinor: number;
    isPaid: boolean;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withLock((db) => {
    const trip = db.trips.find((t) => t.id === tripId);
    if (!trip) throw new Error("Trip not found.");

    const actor = requireActorMember(db, tripId, input.actorMemberId);
    const canToggle =
      actor.role === "admin" ||
      actor.id === input.fromMemberId ||
      actor.id === input.toMemberId;

    if (!canToggle) {
      throw new PermissionError(
        "Only the payer, payee, or a Trip Admin can mark this settlement as paid."
      );
    }

    const existing = db.settlementPayments.find(
      (p) =>
        p.tripId === tripId &&
        p.fromMemberId === input.fromMemberId &&
        p.toMemberId === input.toMemberId &&
        p.amountMinor === input.amountMinor
    );

    const now = new Date().toISOString();
    if (existing) {
      existing.isPaid = input.isPaid;
      existing.paidAt = input.isPaid ? now : null;
    } else {
      db.settlementPayments.push({
        id: uid("settle"),
        tripId,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amountMinor: input.amountMinor,
        isPaid: input.isPaid,
        paidAt: input.isPaid ? now : null,
      });
    }

    trip.version += 1;
    db.activityLog.push({
      id: uid("act"),
      tripId,
      actorName: actor.displayName,
      action: "settlement_toggled",
      detail: `${input.isPaid ? "Marked settled" : "Marked pending"}: ${(
        input.amountMinor / 100
      ).toFixed(2)} ${trip.currency}`,
      createdAt: now,
    });

    return buildBundle(db, tripId, actor.id)!;
  });
}

export async function resetDemoTrip(
  authenticatedMemberId?: string | null
): Promise<TripBundle> {
  return withLock((db) => {
    const seeded = createDemoSeedData();
    db.trips = [
      ...db.trips.filter((t) => t.id !== DEMO_TRIP_ID),
      ...seeded.trips,
    ];
    db.members = [
      ...db.members.filter((m) => m.tripId !== DEMO_TRIP_ID),
      ...seeded.members,
    ];
    db.stops = [
      ...db.stops.filter((s) => s.tripId !== DEMO_TRIP_ID),
      ...seeded.stops,
    ];
    db.legs = [
      ...db.legs.filter((l) => l.tripId !== DEMO_TRIP_ID),
      ...seeded.legs,
    ];
    db.expenses = [
      ...db.expenses.filter((e) => e.tripId !== DEMO_TRIP_ID),
      ...seeded.expenses,
    ];
    db.settlementPayments = db.settlementPayments.filter(
      (p) => p.tripId !== DEMO_TRIP_ID
    );
    db.activityLog = [
      ...db.activityLog.filter((a) => a.tripId !== DEMO_TRIP_ID),
      ...seeded.activityLog,
    ];

    return buildBundle(db, DEMO_TRIP_ID, authenticatedMemberId)!;
  });
}
