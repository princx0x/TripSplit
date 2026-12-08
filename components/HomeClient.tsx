"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Bus,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  MapPin,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Train,
  Users,
  X,
} from "lucide-react";
import type { TravelMode } from "@/lib/money";
import {
  DEMO_JOIN_CODE,
  DEMO_PASSWORD,
  DEMO_TRIP_ID,
} from "@/lib/store/constants";
import { todayInTimezone } from "@/lib/time";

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

  const today = todayInTimezone();
  const [name, setName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [currency, setCurrency] = useState("INR");
  const [adminName, setAdminName] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [initialMode, setInitialMode] = useState<TravelMode>("train");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    if (adminPassword.length < 4) {
      setError("Admin password must be at least 4 characters.");
      return;
    }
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
          adminPassword,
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
    // Support pasting either a join code or a full /join/CODE link
    const match = cleaned.match(/\/join\/([A-Za-z0-9]+)/);
    const extracted = match ? match[1] : cleaned;
    router.push(`/join/${encodeURIComponent(extracted)}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                TripSplit
              </span>
              <span className="ml-2 hidden rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 sm:inline-block">
                Collaborative Trips
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-teal-700 transition">
              Features
            </a>
            <a href="#trips" className="hover:text-teal-700 transition">
              Active Trips ({initialTrips.length})
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href={`/trip/${DEMO_TRIP_ID}`}
              className="hidden rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 sm:inline-flex"
            >
              Demo: {DEMO_JOIN_CODE}
            </Link>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              New Trip
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 space-y-14">
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-100/60 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-indigo-100/60 blur-3xl" />

          <div className="relative grid gap-10 lg:grid-cols-12 lg:items-center">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-1 text-xs font-semibold text-teal-800">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                Multi-Stop Routes · Deterministic Splits · Per-User Auth
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl leading-[1.12]">
                Plan every stop together.{" "}
                <span className="bg-gradient-to-r from-teal-600 to-indigo-600 bg-clip-text text-transparent">
                  Settle fairly in seconds.
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600">
                Build collaborative routes with travel modes per leg, protect
                each member&apos;s expenses with personal passwords, exclude
                late joiners automatically, and settle with minimized UPI
                payments.
              </p>

              <div className="flex flex-wrap items-center gap-3">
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
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" />
                  Create a Trip
                </button>
              </div>

              {/* Join Box */}
              <form
                onSubmit={handleJoinSubmit}
                className="max-w-md rounded-2xl border border-slate-200 bg-slate-50/80 p-3 space-y-2"
              >
                <label className="block text-xs font-semibold text-slate-600">
                  Have a join code or invite link?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter code (e.g. DEMO123)"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                  >
                    Join Trip
                  </button>
                </div>
              </form>
            </div>

            {/* Right Visual Preview Card */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                      Pre-Loaded Demo Scenario
                    </span>
                    <h2 className="text-base font-bold text-slate-900">
                      Rajasthan Trip (6 Days)
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700">
                    {DEMO_JOIN_CODE}
                  </span>
                </div>

                {/* Mini Route */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                  <span className="font-semibold text-slate-800">Delhi</span>
                  <Train className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="font-semibold text-slate-800">Jaipur</span>
                  <Car className="h-3.5 w-3.5 text-teal-600" />
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
                    Ajmer
                  </span>
                  <Car className="h-3.5 w-3.5 text-teal-600" />
                  <span className="font-semibold text-slate-800">Pushkar</span>
                  <Bus className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="font-semibold text-slate-800">Udaipur</span>
                </div>

                {/* Mini Balances */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                    <span className="font-medium text-slate-800">
                      Aman <span className="text-slate-400">(Admin)</span>
                    </span>
                    <span className="font-bold text-emerald-600">+₹4,900</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                    <span className="font-medium text-slate-800">Riya</span>
                    <span className="font-bold text-rose-600">−₹1,700</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                    <span className="font-medium text-slate-800">Karan</span>
                    <span className="font-bold text-rose-600">−₹2,900</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-slate-200/80">
                    <span className="font-medium text-slate-800">
                      Neha{" "}
                      <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        Joined Day 4
                      </span>
                    </span>
                    <span className="font-bold text-rose-600">−₹300</span>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-indigo-600" />
                    Demo Accounts Password:{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-indigo-700">
                      {DEMO_PASSWORD}
                    </code>
                  </p>
                  <p className="mt-1 text-[11px] text-indigo-800/80">
                    Switch between Aman (Admin), Riya, Karan & Neha to test
                    password auth & ownership permissions.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Create Trip Modal / Drawer */}
        {showCreate && (
          <section className="rounded-3xl border border-teal-200 bg-white p-6 shadow-md space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Create a New Trip
                </h2>
                <p className="text-xs text-slate-500">
                  Set up your route and protect your Admin account with a
                  password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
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
                  Your Name (Trip Admin)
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
                  Admin Password (min 4 chars)
                </label>
                <div className="relative">
                  <input
                    type={showAdminPass ? "text" : "password"}
                    required
                    minLength={4}
                    placeholder="Choose password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 py-2 pl-3 pr-9 text-sm outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass((v) => !v)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {showAdminPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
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
                  Base Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AED">AED</option>
                  <option value="THB">THB (฿)</option>
                  <option value="SGD">SGD (S$)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Initial Travel Mode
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
              <div className="sm:col-span-2 flex items-end justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
                >
                  {busy ? "Creating..." : "Create Trip & Sign In"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Features Grid */}
        <section id="features" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Built for Real Group Trips
              </h2>
              <p className="text-sm text-slate-500">
                Every edge case handled with deterministic integer math and
                server-verified permissions.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <MapPin className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">
                Multi-Stop Route Editor
              </h3>
              <p className="text-xs leading-relaxed text-slate-500">
                Insert stops mid-route, reorder anytime, add arrival/departure
                notes, and assign train, cab, bus, flight, bike, or walking per
                leg.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <HelpCircle className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">
                &ldquo;Why Was I Charged?&rdquo;
              </h3>
              <p className="text-xs leading-relaxed text-slate-500">
                Late joiners and early leavers are auto-excluded by date. Every
                expense shows the exact split formula and per-person reason.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">
                Per-User Password Auth
              </h3>
              <p className="text-xs leading-relaxed text-slate-500">
                Signed session cookies and per-member passwords ensure friends
                cannot edit or delete another person&apos;s expenses or admin
                settings.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <QrCode className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">
                UPI Links, QR &amp; PDF
              </h3>
              <p className="text-xs leading-relaxed text-slate-500">
                Minimizes circular debts to at most n−1 transfers with live
                remaining progress, UPI deep links, QR codes, WhatsApp &amp; PDF
                export.
              </p>
            </div>
          </div>
        </section>

        {/* Active Trips */}
        <section id="trips" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">
              Your Trips ({initialTrips.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="text-xs font-semibold text-teal-600 hover:underline"
            >
              + Start another trip
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {initialTrips.map((trip) => (
              <Link
                key={trip.id}
                href={`/trip/${trip.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 group-hover:text-teal-700">
                          {trip.name}
                        </h3>
                        {trip.status === "closed" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            <CheckCircle2 className="h-3 w-3" />
                            Closed
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {trip.origin} → {trip.destination}
                      </p>
                    </div>
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                      {trip.joinCode}
                    </span>
                  </div>

                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Calendar className="h-3.5 w-3.5" />
                    {trip.startDate} to {trip.endDate}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-teal-600" />
                      {trip.stopCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-indigo-600" />
                      {trip.memberCount}
                    </span>
                    <span>{trip.expenseCount} expenses</span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-teal-600 group-hover:translate-x-0.5 transition">
                    Open <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
