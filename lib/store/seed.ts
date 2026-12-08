import { hashPassword } from "@/lib/auth/session";
import { computeExpenseSplits } from "@/lib/money";
import {
  DEMO_JOIN_CODE,
  DEMO_PASSWORD,
  DEMO_TRIP_ID,
} from "./constants";
import type { DatabaseSchema, MemberRecord } from "./types";

export { DEMO_JOIN_CODE, DEMO_PASSWORD, DEMO_TRIP_ID };

export function createDemoSeedData(): DatabaseSchema {
  const tripId = DEMO_TRIP_ID;
  const demoHash = hashPassword(DEMO_PASSWORD);

  const members: MemberRecord[] = [
    {
      id: "mem-aman",
      tripId,
      displayName: "Aman",
      role: "admin",
      joinedAt: "2026-12-07",
      joinedAtTs: "2026-12-07T08:00:00.000Z",
      leftAt: null,
      upiId: "aman.tripsplit@okaxis",
      passwordHash: demoHash,
      version: 1,
    },
    {
      id: "mem-riya",
      tripId,
      displayName: "Riya",
      role: "member",
      joinedAt: "2026-12-07",
      joinedAtTs: "2026-12-07T08:05:00.000Z",
      leftAt: null,
      upiId: "riya.tripsplit@okicici",
      passwordHash: demoHash,
      version: 1,
    },
    {
      id: "mem-karan",
      tripId,
      displayName: "Karan",
      role: "member",
      joinedAt: "2026-12-07",
      joinedAtTs: "2026-12-07T08:10:00.000Z",
      leftAt: null,
      upiId: "karan.tripsplit@okhdfcbank",
      passwordHash: demoHash,
      version: 1,
    },
    {
      id: "mem-neha",
      tripId,
      displayName: "Neha",
      role: "member",
      joinedAt: "2026-12-10", // Day 4 late joiner
      joinedAtTs: "2026-12-10T08:15:00.000Z",
      leftAt: null,
      upiId: null,
      passwordHash: demoHash,
      version: 1,
    },
  ];

  const stops = [
    {
      id: "stop-delhi",
      tripId,
      position: 0,
      name: "Delhi",
      arrivalAt: "2026-12-07T06:00",
      departureAt: "2026-12-07T07:30",
      stayDuration: "Origin",
      notes: "Morning Shatabdi Express departure from New Delhi station.",
      lat: 28.6139,
      lng: 77.209,
      version: 1,
    },
    {
      id: "stop-jaipur",
      tripId,
      position: 1,
      name: "Jaipur",
      arrivalAt: "2026-12-07T12:00",
      departureAt: "2026-12-09T09:00",
      stayDuration: "2 nights",
      notes: "Amber Fort, Hawa Mahal, and Pink City dinner.",
      lat: 26.9124,
      lng: 75.7873,
      version: 1,
    },
    {
      id: "stop-ajmer",
      tripId,
      position: 2,
      name: "Ajmer",
      arrivalAt: "2026-12-09T11:30",
      departureAt: "2026-12-09T15:00",
      stayDuration: "3.5 hours",
      notes: "Mid-route stop added on Day 3 for lunch & sightseeing.",
      lat: 26.4499,
      lng: 74.6399,
      version: 1,
    },
    {
      id: "stop-pushkar",
      tripId,
      position: 3,
      name: "Pushkar",
      arrivalAt: "2026-12-09T16:00",
      departureAt: "2026-12-11T08:00",
      stayDuration: "2 nights",
      notes: "Neha joins on Day 4 (Dec 10). Scooter rental to Brahma Temple & sunset point.",
      lat: 26.4899,
      lng: 74.5511,
      version: 1,
    },
    {
      id: "stop-udaipur",
      tripId,
      position: 4,
      name: "Udaipur",
      arrivalAt: "2026-12-11T15:00",
      departureAt: "2026-12-12T18:00",
      stayDuration: "1 night",
      notes: "Lake Pichola boat ride & final group settlement.",
      lat: 24.5854,
      lng: 73.7125,
      version: 1,
    },
  ];

  const legs = [
    {
      id: "leg-1",
      tripId,
      fromStopId: "stop-delhi",
      toStopId: "stop-jaipur",
      mode: "train" as const,
    },
    {
      id: "leg-2",
      tripId,
      fromStopId: "stop-jaipur",
      toStopId: "stop-ajmer",
      mode: "car" as const,
    },
    {
      id: "leg-3",
      tripId,
      fromStopId: "stop-ajmer",
      toStopId: "stop-pushkar",
      mode: "car" as const,
    },
    {
      id: "leg-4",
      tripId,
      fromStopId: "stop-pushkar",
      toStopId: "stop-udaipur",
      mode: "bus" as const,
    },
  ];

  const allIds = members.map((m) => m.id);

  const hotelSplits = computeExpenseSplits({
    amountMinor: 900000,
    splitType: "equal",
    members,
    expenseDate: "2026-12-07",
    selectedMemberIds: allIds,
  }).splits;

  const dinnerSplits = computeExpenseSplits({
    amountMinor: 240000,
    splitType: "equal",
    members,
    expenseDate: "2026-12-08",
    selectedMemberIds: allIds,
  }).splits;

  const scooterSplits = computeExpenseSplits({
    amountMinor: 120000,
    splitType: "equal",
    members,
    expenseDate: "2026-12-10",
    selectedMemberIds: allIds,
  }).splits;

  const expenses = [
    {
      id: "exp-hotel",
      tripId,
      title: "Jaipur Hotel Booking (Fixed)",
      amountMinor: 900000,
      category: "stay" as const,
      expenseDate: "2026-12-07",
      paidBy: "mem-aman",
      splitType: "equal" as const,
      isFixedCost: true,
      selectedMemberIds: allIds,
      overrideMemberIds: [],
      splits: hotelSplits,
      createdByMemberId: "mem-aman",
      version: 1,
      createdAt: "2026-12-07T09:00:00.000Z",
    },
    {
      id: "exp-dinner",
      tripId,
      title: "Jaipur Dinner (Day 2)",
      amountMinor: 240000,
      category: "food" as const,
      expenseDate: "2026-12-08",
      paidBy: "mem-riya",
      splitType: "equal" as const,
      isFixedCost: false,
      selectedMemberIds: allIds,
      overrideMemberIds: [],
      splits: dinnerSplits,
      createdByMemberId: "mem-riya",
      version: 1,
      createdAt: "2026-12-08T21:00:00.000Z",
    },
    {
      id: "exp-scooter",
      tripId,
      title: "Pushkar Scooter Rental (Day 4)",
      amountMinor: 120000,
      category: "transport" as const,
      expenseDate: "2026-12-10",
      paidBy: "mem-karan",
      splitType: "equal" as const,
      isFixedCost: false,
      selectedMemberIds: allIds,
      overrideMemberIds: [],
      splits: scooterSplits,
      createdByMemberId: "mem-karan",
      version: 1,
      createdAt: "2026-12-10T10:30:00.000Z",
    },
  ];

  const activityLog = [
    {
      id: "act-1",
      tripId,
      actorName: "Aman",
      action: "trip_created",
      detail: "Created Rajasthan Trip (Delhi → Jaipur → Pushkar → Udaipur)",
      createdAt: "2026-12-07T08:00:00.000Z",
    },
    {
      id: "act-2",
      tripId,
      actorName: "Aman",
      action: "expense_added",
      detail: "Added Jaipur Hotel Booking (₹9,000) as fixed cost",
      createdAt: "2026-12-07T09:00:00.000Z",
    },
    {
      id: "act-3",
      tripId,
      actorName: "Riya",
      action: "expense_added",
      detail: "Added Jaipur Dinner (₹2,400)",
      createdAt: "2026-12-08T21:00:00.000Z",
    },
    {
      id: "act-4",
      tripId,
      actorName: "Aman",
      action: "stop_inserted",
      detail: "Inserted stop Ajmer between Jaipur and Pushkar",
      createdAt: "2026-12-09T09:30:00.000Z",
    },
    {
      id: "act-5",
      tripId,
      actorName: "Neha",
      action: "member_joined",
      detail: "Neha joined the trip on Day 4 (2026-12-10)",
      createdAt: "2026-12-10T08:15:00.000Z",
    },
    {
      id: "act-6",
      tripId,
      actorName: "Karan",
      action: "expense_added",
      detail: "Added Pushkar Scooter Rental (₹1,200) split among 4 members",
      createdAt: "2026-12-10T10:30:00.000Z",
    },
  ];

  return {
    trips: [
      {
        id: tripId,
        name: "Rajasthan Trip",
        origin: "Delhi",
        destination: "Udaipur",
        startDate: "2026-12-07",
        endDate: "2026-12-12",
        currency: "INR",
        joinCode: DEMO_JOIN_CODE,
        status: "active",
        version: 1,
        createdAt: "2026-12-07T08:00:00.000Z",
      },
    ],
    members,
    stops,
    legs,
    expenses,
    settlementPayments: [],
    activityLog,
  };
}
