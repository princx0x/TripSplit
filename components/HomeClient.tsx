"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  MapPin,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import type { TravelMode } from "@/lib/money";
import { DEMO_JOIN_CODE, DEMO_TRIP_ID } from "@/lib/store/seed";

interface TripSummaryCard {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  joinCode: string;
  status: string;
  memberCount: number;
  stopCount: number;
  expenseCount: number;
}

export function HomeClient({
  initialTrips,
}: {
  initialTrips: TripSummaryCard[];
}) {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("2026-12-07");
  const [endDate, setEndDate] = useState("2026-12-12");
  const [currency, setCurrency] = useState("INR");
  const [adminName, setAdminName] = useState("");
  const [initialMode, setInitialMode] = useState<TravelMode>("train");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          origin,
          destination,
          startDate,
          endDate,
          currency,
          adminName,
          initialMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create trip");
      router.push(`/trip/${data.trip.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create trip");
      setBusy(false);
    }
  }

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim();
    if (!cleaned) return;
    router.push(`/join/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-teal-50/40">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
              <Compass className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              TripSplit
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/trip/${DEMO_TRIP_ID}`}
              className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-100"
            >
              Demo: {DEMO_JOIN_CODE}
            </Link>
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              New Trip
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 space-y-10">
        {/* Hero */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
              <Sparkles className="h-3.5 w-3.5" />
              Collaborative Multi-Stop Trip & Expense Planner
            </span>
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Plan every stop together. Settle fairly in seconds.
            </h1>
            <p className="max-w-xl text-base text-slate-600">
              Build multi-stop routes with travel modes per leg, collaborate
              with friends who join late or leave early, track shared costs in
              integer minor units, and settle up with minimized transfers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={`/trip/${DEMO_TRIP_ID}`}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
              >
                Try the Demo Trip (Rajasthan)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" />
                Create a Trip
              </button>
            </div>
          </div>

          {/* Join Box */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Join an Ongoing Trip
              </h2>
              <p className="text-sm text-slate-500">
                Got an invite code? Enter it below to join mid-trip (your join
                date is recorded automatically so you aren&apos;t charged for
                earlier days).
              </p>
              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter code (e.g. DEMO123)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm uppercase outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Join
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Create Trip Form */}
        {showCreate && (
          <section className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Create a New Trip
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Cancel
              </button>
            </div>
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}
            <form
              onSubmit={handleCreateTrip}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Trip Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Himachal Roadtrip"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Your Name (Admin)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Aman"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Origin
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Delhi"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Destination
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Manali"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Start Date
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  End Date
                </label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Initial Leg Mode
                </label>
                <select
                  value={initialMode}
                  onChange={(e) =>
                    setInitialMode(e.target.value as TravelMode)
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  <option value="car">Car / Cab</option>
                  <option value="train">Train</option>
                  <option value="bus">Bus</option>
                  <option value="flight">Flight</option>
                  <option value="bike">Bike / Scooter</option>
                  <option value="walking">Walking</option>
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3 flex items-end justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {busy ? "Creating..." : "Create Trip & Open Workspace"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Active Trips */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Trips on This Local Workspace
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {initialTrips.map((trip) => (
              <Link
                key={trip.id}
                href={`/trip/${trip.id}`}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-teal-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900 group-hover:text-teal-700">
                      {trip.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {trip.origin} → {trip.destination}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                    {trip.joinCode}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-teal-600" />
                    {trip.stopCount} stops
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-indigo-600" />
                    {trip.memberCount} members
                  </span>
                  <span>{trip.expenseCount} expenses</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
