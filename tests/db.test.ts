import { describe, expect, it } from "vitest";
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

const hasTestDb = Boolean(process.env.TEST_DATABASE_URL);
if (hasTestDb) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

describe.skipIf(!hasTestDb)("Postgres store integration tests", () => {
  it("enforces closed-trip 409, optimistic concurrency 409, expense editing, and privacy filtering", async () => {
    const { bundle, adminMemberId } = await createTrip({
      name: "Phase 2 DB Test Trip",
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

    const publicList = await listTrips([]);
    expect(publicList.some((t) => t.id === tripId)).toBe(false);
    const authedList = await listTrips([tripId]);
    expect(authedList.some((t) => t.id === tripId)).toBe(true);

    const joined = await joinTrip(tripId, {
      displayName: "Friend",
      password: "pass1234",
    });
    expect(joined.member.joinedAt).toBe(todayInTimezone());
    expect(joined.member.joinedAtTs).toBeTruthy();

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
  });
});
