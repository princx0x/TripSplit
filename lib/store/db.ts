import crypto from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { hashPassword, verifyPassword } from "@/lib/auth/session";
import {
  checkPayerEligibility,
  computeExpenseSplits,
  computeTripSummary,
  type ExpenseCategory,
  type ExpenseSplit,
  type MemberRole,
  type SplitType,
  type TravelMode,
} from "@/lib/money";
import { geocodeStopName } from "@/lib/route/geocode";
import { rebuildLegs } from "@/lib/route/legs";
import { todayInTimezone } from "@/lib/time";
import { isExpenseOutsideTripWindow } from "@/lib/validation";
import { getPool } from "./pool";
import { createDemoSeedData, DEMO_TRIP_ID } from "./seed";
import type {
  ActivityLogRecord,
  ExpenseRecord,
  LegRecord,
  MemberRecord,
  SettlementPaymentRecord,
  StopRecord,
  TripBundle,
  TripRecord,
  TripStatus,
} from "./types";

type Queryable = Pool | PoolClient;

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

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

export class RateLimitError extends Error {
  retryAfterSec: number;
  constructor(message: string, retryAfterSec = 30) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterSec = retryAfterSec;
  }
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function generateJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val ?? "");
}

function toNullableIso(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return toIsoString(val);
}

function mapTrip(row: Record<string, unknown>): TripRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    origin: String(row.origin),
    destination: String(row.destination),
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    currency: String(row.currency),
    joinCode: String(row.join_code),
    status: row.status as TripStatus,
    version: Number(row.version),
    createdAt: toIsoString(row.created_at),
  };
}

function mapMember(row: Record<string, unknown>): MemberRecord {
  const passwordHash = row.password_hash ? String(row.password_hash) : null;
  return {
    id: String(row.id),
    tripId: String(row.trip_id),
    displayName: String(row.display_name),
    role: row.role as MemberRole,
    joinedAt: String(row.joined_at),
    joinedAtTs: toNullableIso(row.joined_at_ts),
    leftAt: row.left_at ? String(row.left_at) : null,
    upiId: row.upi_id ? String(row.upi_id) : null,
    hasPassword: Boolean(passwordHash),
    version: Number(row.version ?? 1),
  };
}

function mapStop(row: Record<string, unknown>): StopRecord {
  return {
    id: String(row.id),
    tripId: String(row.trip_id),
    position: Number(row.position),
    name: String(row.name),
    arrivalAt: String(row.arrival_at ?? ""),
    departureAt: String(row.departure_at ?? ""),
    stayDuration: String(row.stay_duration ?? ""),
    notes: String(row.notes ?? ""),
    lat:
      row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
    lng:
      row.lng !== null && row.lng !== undefined ? Number(row.lng) : null,
    version: Number(row.version ?? 1),
  };
}

function mapLeg(row: Record<string, unknown>): LegRecord {
  return {
    id: String(row.id),
    tripId: String(row.trip_id),
    fromStopId: String(row.from_stop_id),
    toStopId: String(row.to_stop_id),
    mode: row.mode as TravelMode,
  };
}

function mapSettlement(row: Record<string, unknown>): SettlementPaymentRecord {
  return {
    id: String(row.id),
    tripId: String(row.trip_id),
    fromMemberId: String(row.from_member_id),
    toMemberId: String(row.to_member_id),
    amountMinor: Number(row.amount_minor),
    isPaid: Boolean(row.is_paid),
    paidAt: toNullableIso(row.paid_at),
  };
}

function mapActivity(row: Record<string, unknown>): ActivityLogRecord {
  return {
    id: String(row.id),
    tripId: String(row.trip_id),
    actorName: String(row.actor_name),
    action: String(row.action),
    detail: String(row.detail),
    createdAt: toIsoString(row.created_at),
  };
}

function requireOpenTrip(trip: TripRecord): void {
  if (trip.status === "closed") {
    throw new ConflictError(
      "This trip is closed. Ask a Trip Admin to reopen it."
    );
  }
}

async function resolveTripId(
  q: Queryable,
  idOrCode: string
): Promise<string | null> {
  const normalized = idOrCode.trim();
  const res = await q.query<{ id: string }>(
    `select id from trips where id = $1 or upper(join_code) = upper($1) limit 1`,
    [normalized]
  );
  return res.rows[0]?.id ?? null;
}

let schemaUpgradedPromise: Promise<void> | null = null;

async function ensureSchemaUpgrades(pool: Pool): Promise<void> {
  if (!schemaUpgradedPromise) {
    schemaUpgradedPromise = (async () => {
      await pool.query(`
        alter table stops add column if not exists lat double precision;
        alter table stops add column if not exists lng double precision;
        alter table expenses add column if not exists split_weights jsonb;
      `);
      // Backfill demo stop coordinates if already seeded before map feature
      await pool.query(`
        update stops set lat = 28.6139, lng = 77.2090 where id = 'stop-delhi' and lat is null;
        update stops set lat = 26.9124, lng = 75.7873 where id = 'stop-jaipur' and lat is null;
        update stops set lat = 26.4499, lng = 74.6399 where id = 'stop-ajmer' and lat is null;
        update stops set lat = 26.4899, lng = 74.5511 where id = 'stop-pushkar' and lat is null;
        update stops set lat = 24.5854, lng = 73.7125 where id = 'stop-udaipur' and lat is null;
      `);
    })().catch((err) => {
      schemaUpgradedPromise = null;
      throw err;
    });
  }
  return schemaUpgradedPromise;
}

async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  await ensureSchemaUpgrades(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function withTrip<T>(
  idOrCode: string,
  fn: (client: PoolClient, trip: TripRecord) => Promise<T>
): Promise<T> {
  return withTransaction(async (client) => {
    const normalized = idOrCode.trim();
    const res = await client.query<Record<string, unknown>>(
      `select * from trips where id = $1 or upper(join_code) = upper($1) limit 1 for update`,
      [normalized]
    );
    if (res.rows.length === 0) {
      throw new Error("Trip not found.");
    }
    const trip = mapTrip(res.rows[0]);
    return fn(client, trip);
  });
}

async function requireActorMember(
  client: PoolClient,
  tripId: string,
  actorMemberId: string | null | undefined
): Promise<MemberRecord> {
  if (!actorMemberId) {
    throw new AuthError("Sign in with your member password to make changes.");
  }
  const res = await client.query<Record<string, unknown>>(
    `select * from members where id = $1 and trip_id = $2 limit 1`,
    [actorMemberId, tripId]
  );
  if (res.rows.length === 0) {
    throw new AuthError(
      "Your session is not valid for this trip. Please sign in again."
    );
  }
  return mapMember(res.rows[0]);
}

async function buildBundle(
  q: Queryable,
  tripId: string,
  authenticatedMemberId?: string | null,
  warnings?: string[]
): Promise<TripBundle | null> {
  const [
    tripRes,
    membersRes,
    stopsRes,
    legsRes,
    expensesRes,
    splitsRes,
    settlementsRes,
    activityRes,
  ] = await Promise.all([
    q.query<Record<string, unknown>>(`select * from trips where id = $1`, [
      tripId,
    ]),
    q.query<Record<string, unknown>>(
      `select * from members where trip_id = $1 order by joined_at asc, id asc`,
      [tripId]
    ),
    q.query<Record<string, unknown>>(
      `select * from stops where trip_id = $1 order by position asc`,
      [tripId]
    ),
    q.query<Record<string, unknown>>(`select * from legs where trip_id = $1`, [
      tripId,
    ]),
    q.query<Record<string, unknown>>(
      `select * from expenses where trip_id = $1 order by expense_date desc, created_at desc`,
      [tripId]
    ),
    q.query<Record<string, unknown>>(
      `select * from expense_splits where trip_id = $1`,
      [tripId]
    ),
    q.query<Record<string, unknown>>(
      `select * from settlement_payments where trip_id = $1`,
      [tripId]
    ),
    q.query<Record<string, unknown>>(
      `select * from activity_log where trip_id = $1 order by created_at desc`,
      [tripId]
    ),
  ]);

  if (tripRes.rows.length === 0) return null;

  const trip = mapTrip(tripRes.rows[0]);
  const members = membersRes.rows.map(mapMember);
  const stops = stopsRes.rows.map(mapStop);
  const legs = legsRes.rows.map(mapLeg);

  const splitsByExpense = new Map<string, ExpenseSplit[]>();
  for (const row of splitsRes.rows) {
    const expId = String(row.expense_id);
    const list = splitsByExpense.get(expId) ?? [];
    list.push({
      memberId: String(row.member_id),
      shareMinor: Number(row.share_minor),
    });
    splitsByExpense.set(expId, list);
  }

  const expenses: ExpenseRecord[] = expensesRes.rows.map((row) => ({
    id: String(row.id),
    tripId: String(row.trip_id),
    title: String(row.title),
    amountMinor: Number(row.amount_minor),
    category: row.category as ExpenseCategory,
    expenseDate: String(row.expense_date),
    paidBy: String(row.paid_by),
    splitType: row.split_type as SplitType,
    isFixedCost: Boolean(row.is_fixed_cost),
    selectedMemberIds: Array.isArray(row.selected_member_ids)
      ? (row.selected_member_ids as string[])
      : [],
    overrideMemberIds: Array.isArray(row.override_member_ids)
      ? (row.override_member_ids as string[])
      : [],
    splitWeights:
      row.split_weights && typeof row.split_weights === "object"
        ? (row.split_weights as Record<string, number>)
        : undefined,
    splits: splitsByExpense.get(String(row.id)) ?? [],
    createdByMemberId: row.created_by_member_id
      ? String(row.created_by_member_id)
      : undefined,
    outsideTripWindow: Boolean(row.outside_trip_window),
    version: Number(row.version ?? 1),
    createdAt: toIsoString(row.created_at),
  }));

  const settlementPayments = settlementsRes.rows.map(mapSettlement);
  const activityLog = activityRes.rows.map(mapActivity);
  const summary = computeTripSummary(members, expenses);

  let validAuthId =
    authenticatedMemberId &&
    members.some((m) => m.id === authenticatedMemberId)
      ? authenticatedMemberId
      : null;

  if (!validAuthId && trip.id === DEMO_TRIP_ID) {
    const aman = members.find((m) => m.id === "mem-aman") ?? members[0];
    validAuthId = aman?.id ?? null;
  }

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
    ...(warnings && warnings.length > 0 ? { warnings } : {}),
  };
}

async function replaceLegs(
  client: PoolClient,
  tripId: string,
  legs: LegRecord[]
): Promise<void> {
  await client.query(`delete from legs where trip_id = $1`, [tripId]);
  for (const leg of legs) {
    await client.query(
      `insert into legs (id, trip_id, from_stop_id, to_stop_id, mode) values ($1, $2, $3, $4, $5)`,
      [leg.id, tripId, leg.fromStopId, leg.toStopId, leg.mode]
    );
  }
}

async function logActivity(
  client: PoolClient,
  tripId: string,
  actorName: string,
  action: string,
  detail: string
): Promise<void> {
  await client.query(
    `insert into activity_log (id, trip_id, actor_name, action, detail, created_at) values ($1, $2, $3, $4, $5, now())`,
    [uid("act"), tripId, actorName, action, detail]
  );
}

export async function checkDbHealth(): Promise<boolean> {
  const pool = getPool();
  await pool.query("select 1");
  return true;
}

export async function listTrips(allowedTripIds: string[] = []) {
  const pool = getPool();
  const allowed = Array.from(new Set([DEMO_TRIP_ID, ...allowedTripIds]));
  const res = await pool.query<Record<string, unknown>>(
    `
    select
      t.*,
      (select count(*)::int from members m where m.trip_id = t.id) as member_count,
      (select count(*)::int from stops s where s.trip_id = t.id) as stop_count,
      (select count(*)::int from expenses e where e.trip_id = t.id) as expense_count
    from trips t
    where t.id = any($1::text[])
    order by (t.id = $2) desc, t.created_at desc
    `,
    [allowed, DEMO_TRIP_ID]
  );

  return res.rows.map((row) => ({
    ...mapTrip(row),
    memberCount: Number(row.member_count ?? 0),
    stopCount: Number(row.stop_count ?? 0),
    expenseCount: Number(row.expense_count ?? 0),
  }));
}

export async function getTripVersionByIdOrCode(
  idOrCode: string
): Promise<{ id: string; version: number } | null> {
  const pool = getPool();
  const normalized = idOrCode.trim();
  const res = await pool.query<{ id: string; version: number }>(
    `select id, version from trips where id = $1 or upper(join_code) = upper($1) limit 1`,
    [normalized]
  );
  return res.rows[0] ?? null;
}

export async function getTripBundleByIdOrCode(
  idOrCode: string,
  authenticatedMemberId?: string | null
): Promise<TripBundle | null> {
  const pool = getPool();
  await ensureSchemaUpgrades(pool);
  const tripId = await resolveTripId(pool, idOrCode);
  if (!tripId) return null;
  return buildBundle(pool, tripId, authenticatedMemberId);
}

export async function authenticateMember(
  idOrCode: string,
  memberId: string,
  password: string
): Promise<{ bundle: TripBundle; member: MemberRecord }> {
  const pool = getPool();
  const tripId = await resolveTripId(pool, idOrCode);
  if (!tripId) throw new Error("Trip not found.");

  const res = await pool.query<Record<string, unknown>>(
    `select * from members where id = $1 and trip_id = $2 limit 1`,
    [memberId, tripId]
  );
  if (res.rows.length === 0) throw new Error("Member not found.");

  const raw = res.rows[0];
  const storedHash = raw.password_hash ? String(raw.password_hash) : null;
  if (!storedHash) {
    throw new AuthError("This member has no password configured.");
  }
  if (!verifyPassword(password, storedHash)) {
    throw new AuthError("Incorrect password for this member.");
  }

  const member = mapMember(raw);
  const bundle = (await buildBundle(pool, tripId, member.id))!;
  return { bundle, member };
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

  const originCoords = await geocodeStopName(input.origin.trim());
  const destCoords = await geocodeStopName(input.destination.trim());

  return withTransaction(async (client) => {
    const tripId = uid("trip");
    let joinCode = generateJoinCode();
    for (let attempt = 0; attempt < 10; attempt++) {
      const existing = await client.query(
        `select 1 from trips where join_code = $1`,
        [joinCode]
      );
      if (existing.rows.length === 0) break;
      joinCode = generateJoinCode();
    }

    const adminId = uid("mem");
    const originId = uid("stop");
    const destId = uid("stop");
    const legId = uid("leg");
    const cleanName = input.name.trim();
    const cleanOrigin = input.origin.trim();
    const cleanDest = input.destination.trim();
    const cleanAdmin = input.adminName.trim();

    await client.query(
      `insert into trips (id, name, origin, destination, start_date, end_date, currency, join_code, status, version, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'active', 1, now())`,
      [
        tripId,
        cleanName,
        cleanOrigin,
        cleanDest,
        input.startDate,
        input.endDate,
        input.currency || "INR",
        joinCode,
      ]
    );

    await client.query(
      `insert into members (id, trip_id, display_name, role, joined_at, joined_at_ts, left_at, upi_id, password_hash, version)
       values ($1, $2, $3, 'admin', $4, now(), null, null, $5, 1)`,
      [adminId, tripId, cleanAdmin, input.startDate, hashPassword(input.adminPassword)]
    );

    await client.query(
      `insert into stops (id, trip_id, position, name, arrival_at, departure_at, stay_duration, notes, lat, lng, version)
       values
         ($1, $2, 0, $3, $4, $5, 'Origin', 'Trip starting point', $10, $11, 1),
         ($6, $2, 1, $7, $8, $9, 'Destination', 'Final destination', $12, $13, 1)`,
      [
        originId,
        tripId,
        cleanOrigin,
        `${input.startDate}T08:00`,
        `${input.startDate}T09:00`,
        destId,
        cleanDest,
        `${input.endDate}T12:00`,
        `${input.endDate}T18:00`,
        originCoords?.lat ?? null,
        originCoords?.lng ?? null,
        destCoords?.lat ?? null,
        destCoords?.lng ?? null,
      ]
    );

    await client.query(
      `insert into legs (id, trip_id, from_stop_id, to_stop_id, mode) values ($1, $2, $3, $4, $5)`,
      [legId, tripId, originId, destId, input.initialMode ?? "car"]
    );

    await logActivity(
      client,
      tripId,
      cleanAdmin,
      "trip_created",
      `Created ${cleanName} (${cleanOrigin} → ${cleanDest})`
    );

    const bundle = (await buildBundle(client, tripId, adminId))!;
    return { bundle, adminMemberId: adminId };
  });
}

export async function joinTrip(
  idOrCode: string,
  input: {
    displayName: string;
    password: string;
    upiId?: string | null;
  }
): Promise<{ bundle: TripBundle; member: MemberRecord }> {
  if (!input.password || input.password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }

  return withTrip(idOrCode, async (client, trip) => {
    const cleanName = input.displayName.trim();
    const existingRes = await client.query<Record<string, unknown>>(
      `select * from members where trip_id = $1 and lower(display_name) = lower($2) limit 1`,
      [trip.id, cleanName]
    );

    if (existingRes.rows.length > 0) {
      const existingRaw = existingRes.rows[0];
      const storedHash = existingRaw.password_hash
        ? String(existingRaw.password_hash)
        : null;
      if (!storedHash || !verifyPassword(input.password, storedHash)) {
        throw new AuthError(
          `A member named "${String(
            existingRaw.display_name
          )}" already exists. Enter their password to sign in.`
        );
      }
      const member = mapMember(existingRaw);
      const bundle = (await buildBundle(client, trip.id, member.id))!;
      return { bundle, member };
    }

    requireOpenTrip(trip);

    const serverJoinedAt = todayInTimezone();
    const memberId = uid("mem");
    const upi = input.upiId ? input.upiId.trim() : null;

    await client.query(
      `insert into members (id, trip_id, display_name, role, joined_at, joined_at_ts, left_at, upi_id, password_hash, version)
       values ($1, $2, $3, 'member', $4, now(), null, $5, $6, 1)`,
      [memberId, trip.id, cleanName, serverJoinedAt, upi, hashPassword(input.password)]
    );

    await client.query(`update trips set version = version + 1 where id = $1`, [
      trip.id,
    ]);
    await logActivity(
      client,
      trip.id,
      cleanName,
      "member_joined",
      `${cleanName} joined the trip (effective ${serverJoinedAt})`
    );

    const bundle = (await buildBundle(client, trip.id, memberId))!;
    const member = bundle.members.find((m) => m.id === memberId)!;
    return { bundle, member };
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
    expectedVersion?: number;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, input.actorMemberId);
    requireOpenTrip(trip);

    const mRes = await client.query<Record<string, unknown>>(
      `select * from members where id = $1 and trip_id = $2 limit 1`,
      [memberId, trip.id]
    );
    if (mRes.rows.length === 0) throw new Error("Member not found.");
    const member = mapMember(mRes.rows[0]);

    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== member.version
    ) {
      throw new ConflictError(
        "Someone else just changed this. We've refreshed it so you can review and retry."
      );
    }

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

    let nextRole = member.role;
    let nextLeftAt = member.leftAt;
    let nextJoinedAt = member.joinedAt;
    let nextUpiId = member.upiId ?? null;
    const changes: string[] = [];

    if (input.role && input.role !== member.role) {
      nextRole = input.role;
      changes.push(`role → ${input.role}`);
    }
    if (input.leftAt !== undefined && input.leftAt !== member.leftAt) {
      nextLeftAt = input.leftAt;
      changes.push(
        input.leftAt ? `marked left on ${input.leftAt}` : "reactivated member"
      );
    }
    if (input.joinedAt && input.joinedAt !== member.joinedAt) {
      nextJoinedAt = input.joinedAt;
      changes.push(`join date → ${input.joinedAt}`);
    }
    if (input.upiId !== undefined) {
      const cleaned = input.upiId ? input.upiId.trim() : null;
      if (cleaned !== (member.upiId ?? null)) {
        nextUpiId = cleaned;
        changes.push(cleaned ? "UPI ID updated" : "UPI ID cleared");
      }
    }

    if (changes.length > 0) {
      await client.query(
        `update members set role = $1, left_at = $2, joined_at = $3, upi_id = $4, version = version + 1 where id = $5 and trip_id = $6`,
        [nextRole, nextLeftAt, nextJoinedAt, nextUpiId, member.id, trip.id]
      );
      await client.query(
        `update trips set version = version + 1 where id = $1`,
        [trip.id]
      );
      await logActivity(
        client,
        trip.id,
        actor.displayName,
        "member_updated",
        `Updated ${member.displayName}: ${changes.join(", ")}`
      );
    }

    return (await buildBundle(client, trip.id, actor.id))!;
  });
}

export async function updateTripStatus(
  tripId: string,
  status: TripStatus,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, actorMemberId);
    if (actor.role !== "admin") {
      throw new PermissionError(
        "Only a Trip Admin can close or reopen the trip."
      );
    }

    await client.query(
      `update trips set status = $1, version = version + 1 where id = $2`,
      [status, trip.id]
    );
    await logActivity(
      client,
      trip.id,
      actor.displayName,
      status === "closed" ? "trip_closed" : "trip_reopened",
      status === "closed"
        ? "Closed the trip and generated final settlement"
        : "Reopened the trip for editing"
    );

    return (await buildBundle(client, trip.id, actor.id))!;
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
  const coords = await geocodeStopName(input.name.trim());

  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, input.actorMemberId);
    requireOpenTrip(trip);

    const stopsRes = await client.query<Record<string, unknown>>(
      `select * from stops where trip_id = $1 order by position asc`,
      [trip.id]
    );
    const legsRes = await client.query<Record<string, unknown>>(
      `select * from legs where trip_id = $1`,
      [trip.id]
    );
    const stops = stopsRes.rows.map(mapStop);
    const existingLegs = legsRes.rows.map(mapLeg);

    const pos =
      input.insertAtPosition !== undefined
        ? Math.max(0, Math.min(input.insertAtPosition, stops.length))
        : stops.length;

    const newStop: StopRecord = {
      id: uid("stop"),
      tripId: trip.id,
      position: pos,
      name: input.name.trim(),
      arrivalAt: input.arrivalAt ?? "",
      departureAt: input.departureAt ?? "",
      stayDuration: input.stayDuration ?? "",
      notes: input.notes ?? "",
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      version: 1,
    };

    const updated = [...stops];
    updated.splice(pos, 0, newStop);
    updated.forEach((s, idx) => {
      s.position = idx;
    });

    await client.query(
      `insert into stops (id, trip_id, position, name, arrival_at, departure_at, stay_duration, notes, lat, lng, version)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1)`,
      [
        newStop.id,
        trip.id,
        newStop.position,
        newStop.name,
        newStop.arrivalAt,
        newStop.departureAt,
        newStop.stayDuration,
        newStop.notes,
        newStop.lat ?? null,
        newStop.lng ?? null,
      ]
    );

    for (const s of updated) {
      if (s.id !== newStop.id) {
        await client.query(
          `update stops set position = $1 where id = $2 and trip_id = $3`,
          [s.position, s.id, trip.id]
        );
      }
    }

    const nextLegs = rebuildLegs(existingLegs, updated, {
      tripId: trip.id,
      insertedStopId: newStop.id,
      explicitModeForInserted: input.modeFromPrev,
    });
    await replaceLegs(client, trip.id, nextLegs);

    const newOrigin = updated[0]?.name ?? trip.origin;
    const newDest = updated[updated.length - 1]?.name ?? trip.destination;
    await client.query(
      `update trips set origin = $1, destination = $2, version = version + 1 where id = $3`,
      [newOrigin, newDest, trip.id]
    );

    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "stop_added",
      `Added stop "${newStop.name}" at position #${pos + 1}`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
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
    expectedVersion?: number;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  const newCoords =
    input.name !== undefined
      ? await geocodeStopName(input.name.trim())
      : undefined;

  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, input.actorMemberId);
    requireOpenTrip(trip);

    const sRes = await client.query<Record<string, unknown>>(
      `select * from stops where id = $1 and trip_id = $2 limit 1`,
      [stopId, trip.id]
    );
    if (sRes.rows.length === 0) throw new Error("Stop not found.");
    const stop = mapStop(sRes.rows[0]);

    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== stop.version
    ) {
      throw new ConflictError(
        "Someone else just changed this. We've refreshed it so you can review and retry."
      );
    }

    const nextName = input.name !== undefined ? input.name.trim() : stop.name;
    const nextArr =
      input.arrivalAt !== undefined ? input.arrivalAt : stop.arrivalAt;
    const nextDep =
      input.departureAt !== undefined ? input.departureAt : stop.departureAt;
    const nextDur =
      input.stayDuration !== undefined ? input.stayDuration : stop.stayDuration;
    const nextNotes = input.notes !== undefined ? input.notes : stop.notes;
    const nextLat =
      newCoords !== undefined && nextName !== stop.name
        ? newCoords?.lat ?? null
        : stop.lat ?? null;
    const nextLng =
      newCoords !== undefined && nextName !== stop.name
        ? newCoords?.lng ?? null
        : stop.lng ?? null;

    await client.query(
      `update stops set name = $1, arrival_at = $2, departure_at = $3, stay_duration = $4, notes = $5, lat = $6, lng = $7, version = version + 1
       where id = $8 and trip_id = $9`,
      [
        nextName,
        nextArr,
        nextDep,
        nextDur,
        nextNotes,
        nextLat,
        nextLng,
        stop.id,
        trip.id,
      ]
    );

    const stopsRes = await client.query<Record<string, unknown>>(
      `select name from stops where trip_id = $1 order by position asc`,
      [trip.id]
    );
    const names = stopsRes.rows.map((r) => String(r.name));
    await client.query(
      `update trips set origin = $1, destination = $2, version = version + 1 where id = $3`,
      [names[0] ?? trip.origin, names[names.length - 1] ?? trip.destination, trip.id]
    );

    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "stop_updated",
      `Updated stop "${nextName}"`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
  });
}

export async function reorderStops(
  tripId: string,
  orderedStopIds: string[],
  actorMemberId: string | null
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, actorMemberId);
    requireOpenTrip(trip);

    const stopsRes = await client.query<Record<string, unknown>>(
      `select * from stops where trip_id = $1`,
      [trip.id]
    );
    const legsRes = await client.query<Record<string, unknown>>(
      `select * from legs where trip_id = $1`,
      [trip.id]
    );
    const currentStops = stopsRes.rows.map(mapStop);
    const existingLegs = legsRes.rows.map(mapLeg);
    const byId = new Map(currentStops.map((s) => [s.id, s]));

    if (orderedStopIds.length !== currentStops.length) {
      throw new Error("Reorder list must contain all stops.");
    }

    const reordered = orderedStopIds.map((id, idx) => {
      const stop = byId.get(id);
      if (!stop) throw new Error(`Unknown stop ID: ${id}`);
      return { ...stop, position: idx };
    });

    for (const s of reordered) {
      await client.query(
        `update stops set position = $1, version = version + 1 where id = $2 and trip_id = $3`,
        [s.position, s.id, trip.id]
      );
    }

    const nextLegs = rebuildLegs(existingLegs, reordered, { tripId: trip.id });
    await replaceLegs(client, trip.id, nextLegs);

    await client.query(
      `update trips set origin = $1, destination = $2, version = version + 1 where id = $3`,
      [
        reordered[0]?.name ?? trip.origin,
        reordered[reordered.length - 1]?.name ?? trip.destination,
        trip.id,
      ]
    );

    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "stops_reordered",
      `Reordered route: ${reordered.map((s) => s.name).join(" → ")}`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
  });
}

export async function deleteStop(
  tripId: string,
  stopId: string,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, actorMemberId);
    requireOpenTrip(trip);

    const stopsRes = await client.query<Record<string, unknown>>(
      `select * from stops where trip_id = $1 order by position asc`,
      [trip.id]
    );
    const legsRes = await client.query<Record<string, unknown>>(
      `select * from legs where trip_id = $1`,
      [trip.id]
    );
    const existing = stopsRes.rows.map(mapStop);
    const existingLegs = legsRes.rows.map(mapLeg);

    if (existing.length <= 2) {
      throw new Error("A route must keep at least an origin and a destination.");
    }

    const target = existing.find((s) => s.id === stopId);
    if (!target) throw new Error("Stop not found.");

    const remaining = existing
      .filter((s) => s.id !== stopId)
      .map((s, idx) => ({ ...s, position: idx }));

    // Delete legs first (referencing stops), then delete stop, then insert rebuilt legs
    await client.query(`delete from legs where trip_id = $1`, [trip.id]);
    await client.query(`delete from stops where id = $1 and trip_id = $2`, [
      stopId,
      trip.id,
    ]);

    for (const s of remaining) {
      await client.query(
        `update stops set position = $1 where id = $2 and trip_id = $3`,
        [s.position, s.id, trip.id]
      );
    }

    const nextLegs = rebuildLegs(existingLegs, remaining, { tripId: trip.id });
    for (const leg of nextLegs) {
      await client.query(
        `insert into legs (id, trip_id, from_stop_id, to_stop_id, mode) values ($1, $2, $3, $4, $5)`,
        [leg.id, trip.id, leg.fromStopId, leg.toStopId, leg.mode]
      );
    }

    await client.query(
      `update trips set origin = $1, destination = $2, version = version + 1 where id = $3`,
      [
        remaining[0]?.name ?? trip.origin,
        remaining[remaining.length - 1]?.name ?? trip.destination,
        trip.id,
      ]
    );

    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "stop_removed",
      `Removed stop "${target.name}"`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
  });
}

export async function updateLegMode(
  tripId: string,
  legId: string,
  mode: TravelMode,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, actorMemberId);
    requireOpenTrip(trip);

    const legRes = await client.query<Record<string, unknown>>(
      `select * from legs where id = $1 and trip_id = $2 limit 1`,
      [legId, trip.id]
    );
    if (legRes.rows.length === 0) throw new Error("Leg not found.");
    const leg = mapLeg(legRes.rows[0]);

    await client.query(
      `update legs set mode = $1 where id = $2 and trip_id = $3`,
      [mode, leg.id, trip.id]
    );
    await client.query(`update trips set version = version + 1 where id = $1`, [
      trip.id,
    ]);

    const stopNamesRes = await client.query<{ id: string; name: string }>(
      `select id, name from stops where id in ($1, $2)`,
      [leg.fromStopId, leg.toStopId]
    );
    const nameMap = new Map(stopNamesRes.rows.map((r) => [r.id, r.name]));

    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "leg_mode_changed",
      `Changed travel mode for ${nameMap.get(leg.fromStopId) ?? "?"} → ${
        nameMap.get(leg.toStopId) ?? "?"
      } to ${mode}`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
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
    splitWeights?: Record<string, number>;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, input.actorMemberId);
    requireOpenTrip(trip);

    if (
      input.overrideMemberIds &&
      input.overrideMemberIds.length > 0 &&
      actor.role !== "admin"
    ) {
      throw new PermissionError(
        "Only a Trip Admin can override late-joiner or early-leaver eligibility."
      );
    }

    const membersRes = await client.query<Record<string, unknown>>(
      `select * from members where trip_id = $1`,
      [trip.id]
    );
    const members = membersRes.rows.map(mapMember);
    if (!members.some((m) => m.id === input.paidBy)) {
      throw new Error("Payer must be a member of this trip.");
    }

    const expenseId = uid("exp");
    const { splits } = computeExpenseSplits({
      amountMinor: input.amountMinor,
      splitType: input.splitType,
      members,
      expenseDate: input.expenseDate,
      selectedMemberIds: input.selectedMemberIds,
      overrideMemberIds: input.overrideMemberIds,
      exactAmountsMinor: input.exactAmountsMinor,
      splitWeights: input.splitWeights,
      seed: expenseId,
    });

    const warnings: string[] = [];
    const payerCheck = checkPayerEligibility(
      members,
      input.paidBy,
      input.expenseDate
    );
    if (!payerCheck.eligible && payerCheck.warning) {
      warnings.push(payerCheck.warning);
    }

    const outsideWindow = isExpenseOutsideTripWindow(
      input.expenseDate,
      trip.startDate,
      trip.endDate
    );
    if (outsideWindow) {
      warnings.push(
        `Expense date ${input.expenseDate} is more than 30 days outside trip dates (${trip.startDate} to ${trip.endDate}).`
      );
    }

    const storedSplitWeights =
      input.splitWeights &&
      (input.splitType === "percent" || input.splitType === "shares")
        ? JSON.stringify(input.splitWeights)
        : null;

    await client.query(
      `insert into expenses (id, trip_id, title, amount_minor, category, expense_date, paid_by, split_type, is_fixed_cost, selected_member_ids, override_member_ids, split_weights, created_by_member_id, outside_trip_window, version, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 1, now())`,
      [
        expenseId,
        trip.id,
        input.title.trim(),
        input.amountMinor,
        input.category,
        input.expenseDate,
        input.paidBy,
        input.splitType,
        input.isFixedCost,
        input.selectedMemberIds,
        input.overrideMemberIds ?? [],
        storedSplitWeights,
        actor.id,
        outsideWindow,
      ]
    );

    for (const s of splits) {
      await client.query(
        `insert into expense_splits (id, expense_id, trip_id, member_id, share_minor) values ($1, $2, $3, $4, $5)`,
        [uid("spl"), expenseId, trip.id, s.memberId, s.shareMinor]
      );
    }

    await client.query(`update trips set version = version + 1 where id = $1`, [
      trip.id,
    ]);

    const overrideNote =
      input.overrideMemberIds && input.overrideMemberIds.length > 0
        ? ` (Admin override applied for ${input.overrideMemberIds.length} member)`
        : "";

    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "expense_added",
      `Added "${input.title.trim()}" (${(input.amountMinor / 100).toFixed(2)} ${trip.currency})${overrideNote}`
    );

    return (await buildBundle(client, trip.id, actor.id, warnings))!;
  });
}

export async function updateExpense(
  tripId: string,
  expenseId: string,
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
    splitWeights?: Record<string, number>;
    expectedVersion?: number;
    actorMemberId: string | null;
  }
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, input.actorMemberId);
    requireOpenTrip(trip);

    const expRes = await client.query<Record<string, unknown>>(
      `select * from expenses where id = $1 and trip_id = $2 limit 1`,
      [expenseId, trip.id]
    );
    if (expRes.rows.length === 0) throw new Error("Expense not found.");
    const target = expRes.rows[0];
    const targetVersion = Number(target.version ?? 1);
    const targetPaidBy = String(target.paid_by);
    const targetCreatedBy = target.created_by_member_id
      ? String(target.created_by_member_id)
      : undefined;

    const canModify =
      actor.role === "admin" ||
      targetPaidBy === actor.id ||
      targetCreatedBy === actor.id;

    if (!canModify) {
      throw new PermissionError(
        "You can only edit expenses you paid for or logged (unless you are a Trip Admin)."
      );
    }

    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== targetVersion
    ) {
      throw new ConflictError(
        "Someone else just changed this. We've refreshed it so you can review and retry."
      );
    }

    if (
      input.overrideMemberIds &&
      input.overrideMemberIds.length > 0 &&
      actor.role !== "admin"
    ) {
      throw new PermissionError(
        "Only a Trip Admin can override late-joiner or early-leaver eligibility."
      );
    }

    const membersRes = await client.query<Record<string, unknown>>(
      `select * from members where trip_id = $1`,
      [trip.id]
    );
    const members = membersRes.rows.map(mapMember);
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
      splitWeights: input.splitWeights,
      seed: expenseId,
    });

    const warnings: string[] = [];
    const payerCheck = checkPayerEligibility(
      members,
      input.paidBy,
      input.expenseDate
    );
    if (!payerCheck.eligible && payerCheck.warning) {
      warnings.push(payerCheck.warning);
    }

    const outsideWindow = isExpenseOutsideTripWindow(
      input.expenseDate,
      trip.startDate,
      trip.endDate
    );
    if (outsideWindow) {
      warnings.push(
        `Expense date ${input.expenseDate} is more than 30 days outside trip dates (${trip.startDate} to ${trip.endDate}).`
      );
    }

    const oldTitle = String(target.title);
    const oldAmount = (Number(target.amount_minor) / 100).toFixed(2);
    const newTitle = input.title.trim();
    const newAmount = (input.amountMinor / 100).toFixed(2);

    const storedSplitWeights =
      input.splitWeights &&
      (input.splitType === "percent" || input.splitType === "shares")
        ? JSON.stringify(input.splitWeights)
        : null;

    await client.query(
      `update expenses
       set title = $1, amount_minor = $2, category = $3, expense_date = $4, paid_by = $5,
           split_type = $6, is_fixed_cost = $7, selected_member_ids = $8, override_member_ids = $9,
           split_weights = $10, outside_trip_window = $11, version = version + 1
       where id = $12 and trip_id = $13`,
      [
        newTitle,
        input.amountMinor,
        input.category,
        input.expenseDate,
        input.paidBy,
        input.splitType,
        input.isFixedCost,
        input.selectedMemberIds,
        input.overrideMemberIds ?? [],
        storedSplitWeights,
        outsideWindow,
        expenseId,
        trip.id,
      ]
    );

    await client.query(`delete from expense_splits where expense_id = $1`, [
      expenseId,
    ]);
    for (const s of splits) {
      await client.query(
        `insert into expense_splits (id, expense_id, trip_id, member_id, share_minor) values ($1, $2, $3, $4, $5)`,
        [uid("spl"), expenseId, trip.id, s.memberId, s.shareMinor]
      );
    }

    await client.query(`update trips set version = version + 1 where id = $1`, [
      trip.id,
    ]);
    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "expense_updated",
      `Updated "${oldTitle}" (${oldAmount} ${trip.currency}) → "${newTitle}" (${newAmount} ${trip.currency})`
    );

    return (await buildBundle(client, trip.id, actor.id, warnings))!;
  });
}

export async function deleteExpense(
  tripId: string,
  expenseId: string,
  actorMemberId: string | null
): Promise<TripBundle> {
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, actorMemberId);
    requireOpenTrip(trip);

    const expRes = await client.query<Record<string, unknown>>(
      `select * from expenses where id = $1 and trip_id = $2 limit 1`,
      [expenseId, trip.id]
    );
    if (expRes.rows.length === 0) throw new Error("Expense not found.");
    const target = expRes.rows[0];
    const targetPaidBy = String(target.paid_by);
    const targetCreatedBy = target.created_by_member_id
      ? String(target.created_by_member_id)
      : undefined;

    const canModify =
      actor.role === "admin" ||
      targetPaidBy === actor.id ||
      targetCreatedBy === actor.id;

    if (!canModify) {
      throw new PermissionError(
        "You can only delete expenses you paid for or logged (unless you are a Trip Admin)."
      );
    }

    await client.query(`delete from expenses where id = $1 and trip_id = $2`, [
      expenseId,
      trip.id,
    ]);
    await client.query(`update trips set version = version + 1 where id = $1`, [
      trip.id,
    ]);
    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "expense_deleted",
      `Removed expense "${String(target.title)}"`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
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
  return withTrip(tripId, async (client, trip) => {
    const actor = await requireActorMember(client, trip.id, input.actorMemberId);
    const canToggle =
      actor.role === "admin" ||
      actor.id === input.fromMemberId ||
      actor.id === input.toMemberId;

    if (!canToggle) {
      throw new PermissionError(
        "Only the payer, payee, or a Trip Admin can mark this settlement as paid."
      );
    }

    await client.query(
      `
      insert into settlement_payments (id, trip_id, from_member_id, to_member_id, amount_minor, is_paid, paid_at)
      values ($1, $2, $3, $4, $5, $6, case when $6 then now() else null end)
      on conflict (trip_id, from_member_id, to_member_id, amount_minor)
      do update set is_paid = excluded.is_paid, paid_at = excluded.paid_at
      `,
      [
        uid("settle"),
        trip.id,
        input.fromMemberId,
        input.toMemberId,
        input.amountMinor,
        input.isPaid,
      ]
    );

    await client.query(`update trips set version = version + 1 where id = $1`, [
      trip.id,
    ]);
    await logActivity(
      client,
      trip.id,
      actor.displayName,
      "settlement_toggled",
      `${input.isPaid ? "Marked settled" : "Marked pending"}: ${(
        input.amountMinor / 100
      ).toFixed(2)} ${trip.currency}`
    );

    return (await buildBundle(client, trip.id, actor.id))!;
  });
}

export async function insertDemoTripInTx(client: PoolClient): Promise<void> {
  const seeded = createDemoSeedData();
  const trip = seeded.trips[0];

  await client.query(
    `insert into trips (id, name, origin, destination, start_date, end_date, currency, join_code, status, version, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      trip.id,
      trip.name,
      trip.origin,
      trip.destination,
      trip.startDate,
      trip.endDate,
      trip.currency,
      trip.joinCode,
      trip.status,
      trip.version,
      trip.createdAt,
    ]
  );

  for (const m of seeded.members) {
    await client.query(
      `insert into members (id, trip_id, display_name, role, joined_at, joined_at_ts, left_at, upi_id, password_hash, version)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        m.id,
        m.tripId,
        m.displayName,
        m.role,
        m.joinedAt,
        m.joinedAtTs ?? null,
        m.leftAt,
        m.upiId ?? null,
        m.passwordHash ?? null,
        m.version,
      ]
    );
  }

  for (const s of seeded.stops) {
    await client.query(
      `insert into stops (id, trip_id, position, name, arrival_at, departure_at, stay_duration, notes, lat, lng, version)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        s.id,
        s.tripId,
        s.position,
        s.name,
        s.arrivalAt,
        s.departureAt,
        s.stayDuration,
        s.notes,
        s.lat ?? null,
        s.lng ?? null,
        s.version,
      ]
    );
  }

  for (const l of seeded.legs) {
    await client.query(
      `insert into legs (id, trip_id, from_stop_id, to_stop_id, mode)
       values ($1, $2, $3, $4, $5)`,
      [l.id, l.tripId, l.fromStopId, l.toStopId, l.mode]
    );
  }

  for (const e of seeded.expenses) {
    await client.query(
      `insert into expenses (id, trip_id, title, amount_minor, category, expense_date, paid_by, split_type, is_fixed_cost, selected_member_ids, override_member_ids, created_by_member_id, outside_trip_window, version, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        e.id,
        e.tripId,
        e.title,
        e.amountMinor,
        e.category,
        e.expenseDate,
        e.paidBy,
        e.splitType,
        e.isFixedCost,
        e.selectedMemberIds,
        e.overrideMemberIds,
        e.createdByMemberId ?? null,
        Boolean(e.outsideTripWindow),
        e.version,
        e.createdAt,
      ]
    );

    for (const sp of e.splits) {
      await client.query(
        `insert into expense_splits (id, expense_id, trip_id, member_id, share_minor)
         values ($1, $2, $3, $4, $5)`,
        [uid("spl"), e.id, e.tripId, sp.memberId, sp.shareMinor]
      );
    }
  }

  for (const a of seeded.activityLog) {
    await client.query(
      `insert into activity_log (id, trip_id, actor_name, action, detail, created_at)
       values ($1, $2, $3, $4, $5, $6)`,
      [a.id, a.tripId, a.actorName, a.action, a.detail, a.createdAt]
    );
  }
}

export async function resetDemoTrip(
  authenticatedMemberId?: string | null
): Promise<TripBundle> {
  return withTransaction(async (client) => {
    await client.query(`delete from trips where id = $1`, [DEMO_TRIP_ID]);
    await insertDemoTripInTx(client);
    return (await buildBundle(
      client,
      DEMO_TRIP_ID,
      authenticatedMemberId ?? "mem-aman"
    ))!;
  });
}
