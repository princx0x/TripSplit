"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle,
  Compass,
  Copy,
  Lock,
  Map,
  PieChart,
  Receipt,
  RefreshCw,
  RotateCcw,
  Users,
  Wallet,
} from "lucide-react";
import { formatCurrency } from "@/lib/money";
import { DEMO_TRIP_ID } from "@/lib/store/seed";
import type { TripBundle } from "@/lib/store/types";
import { ExpensesTab } from "./ExpensesTab";
import { MembersTab } from "./MembersTab";
import { RouteTab } from "./RouteTab";
import { SettlementTab } from "./SettlementTab";

type TabId = "overview" | "route" | "expenses" | "members" | "settlement";

interface TripWorkspaceProps {
  initialBundle: TripBundle;
}

export function TripWorkspace({ initialBundle }: TripWorkspaceProps) {
  const [bundle, setBundle] = useState<TripBundle>(initialBundle);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [activeMemberId, setActiveMemberId] = useState<string>(
    initialBundle.members[0]?.id ?? ""
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Restore saved persona for this trip if present in localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        `tripsplit-actor-${bundle.trip.id}`
      );
      if (saved && bundle.members.some((m) => m.id === saved)) {
        setActiveMemberId(saved);
      }
    } catch {
      // ignore
    }
  }, [bundle.trip.id, bundle.members]);

  const handleSelectMember = (memberId: string) => {
    setActiveMemberId(memberId);
    try {
      window.localStorage.setItem(`tripsplit-actor-${bundle.trip.id}`, memberId);
    } catch {
      // ignore
    }
  };

  const activeMember = useMemo(
    () =>
      bundle.members.find((m) => m.id === activeMemberId) ?? bundle.members[0],
    [bundle.members, activeMemberId]
  );

  // Poll every 4s for multi-user collaboration across tabs/browsers
  const refreshTrip = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const latest = (await res.json()) as TripBundle;
        setBundle((prev) =>
          latest.trip.version !== prev.trip.version ? latest : prev
        );
      }
    } finally {
      setSyncing(false);
    }
  }, [bundle.trip.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      void refreshTrip();
    }, 4000);
    return () => clearInterval(timer);
  }, [refreshTrip]);

  async function handleToggleStatus() {
    if (!activeMember) return;
    const nextStatus = bundle.trip.status === "active" ? "closed" : "active";
    const res = await fetch(`/api/trips/${bundle.trip.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: nextStatus,
        actorName: activeMember.displayName,
      }),
    });
    if (res.ok) {
      const updated = (await res.json()) as TripBundle;
      setBundle(updated);
      if (nextStatus === "closed") {
        setActiveTab("settlement");
      }
    }
  }

  async function handleResetDemo() {
    const res = await fetch(`/api/trips/${DEMO_TRIP_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_demo" }),
    });
    if (res.ok) {
      const updated = (await res.json()) as TripBundle;
      setBundle(updated);
      setActiveMemberId(updated.members[0]?.id ?? "");
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(bundle.trip.joinCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  }

  if (!activeMember) return null;

  const isClosed = bundle.trip.status === "closed";
  const isAdmin = activeMember.role === "admin";

  const tabs: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Overview", icon: Compass },
    { id: "route", label: `Route (${bundle.stops.length})`, icon: Map },
    {
      id: "expenses",
      label: `Expenses (${bundle.expenses.length})`,
      icon: Receipt,
    },
    { id: "members", label: `Group (${bundle.members.length})`, icon: Users },
    { id: "settlement", label: "Settle & Charts", icon: PieChart },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                title="Back to Home"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold text-slate-900">
                    {bundle.trip.name}
                  </h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isClosed
                        ? "bg-slate-800 text-white"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {isClosed ? "Closed & Settled" : "Active Trip"}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {bundle.trip.origin} → {bundle.trip.destination} ·{" "}
                  {bundle.trip.startDate} to {bundle.trip.endDate}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Code:{" "}
                <span className="font-mono font-bold">
                  {bundle.trip.joinCode}
                </span>
              </button>

              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs">
                <span className="text-slate-500">Acting as:</span>
                <select
                  aria-label="Acting as member"
                  value={activeMember.id}
                  onChange={(e) => handleSelectMember(e.target.value)}
                  className="font-semibold text-slate-900 outline-none"
                >
                  {bundle.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => void refreshTrip()}
                title="Sync now"
                className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
              </button>

              {bundle.trip.id === DEMO_TRIP_ID && (
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={handleToggleStatus}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                    isClosed
                      ? "bg-slate-700 hover:bg-slate-800"
                      : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  {isClosed ? (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Reopen Trip
                    </>
                  ) : (
                    <>
                      <CheckCircle className="h-3.5 w-3.5" />
                      Close & Settle
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Tab Bar */}
          <nav className="mt-3 flex gap-1 overflow-x-auto pb-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-teal-600 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Total Spend
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatCurrency(
                    bundle.summary.totalMinor,
                    bundle.trip.currency
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {bundle.expenses.length} expenses logged
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Your Net Balance
                </p>
                {(() => {
                  const mine = bundle.summary.balances.find(
                    (b) => b.memberId === activeMember.id
                  );
                  const net = mine?.netMinor ?? 0;
                  return (
                    <>
                      <p
                        className={`mt-1 text-2xl font-bold ${
                          net > 0
                            ? "text-emerald-600"
                            : net < 0
                              ? "text-rose-600"
                              : "text-slate-700"
                        }`}
                      >
                        {net > 0 ? "+" : ""}
                        {formatCurrency(net, bundle.trip.currency)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {net > 0
                          ? "Group owes you"
                          : net < 0
                            ? "You owe the group"
                            : "All settled"}
                      </p>
                    </>
                  );
                })()}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Planned Stops
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {bundle.stops.length}
                </p>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {bundle.stops.map((s) => s.name).join(" → ")}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Travelers
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {bundle.members.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {bundle.members.filter((m) => !m.leftAt).length} currently
                  active
                </p>
              </div>
            </div>

            {/* Live Balances */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-teal-600" />
                    <h2 className="font-semibold text-slate-900">
                      Live Net Balances
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("settlement")}
                    className="text-xs font-semibold text-teal-600 hover:underline"
                  >
                    View Settlement Plan →
                  </button>
                </div>
                <div className="space-y-2.5">
                  {bundle.summary.balances.map((b) => (
                    <div
                      key={b.memberId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {b.displayName}
                        </p>
                        <p className="text-xs text-slate-500">
                          Paid {formatCurrency(b.paidMinor, bundle.trip.currency)}{" "}
                          · Share{" "}
                          {formatCurrency(b.consumedMinor, bundle.trip.currency)}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold ${
                          b.netMinor > 0
                            ? "text-emerald-600"
                            : b.netMinor < 0
                              ? "text-rose-600"
                              : "text-slate-500"
                        }`}
                      >
                        {b.netMinor > 0 ? "+" : ""}
                        {formatCurrency(b.netMinor, bundle.trip.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Route & Recent Expenses */}
              <div className="space-y-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-slate-900">
                      Route Snapshot
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("route")}
                      className="text-xs font-semibold text-teal-600 hover:underline"
                    >
                      Edit Route →
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {bundle.stops.map((s, idx) => (
                      <div key={s.id} className="flex items-center gap-2">
                        <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
                          {s.name}
                        </span>
                        {idx < bundle.stops.length - 1 && (
                          <span className="text-xs font-medium text-indigo-600">
                            —{bundle.legs[idx]?.mode ?? "car"}→
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-slate-900">
                      Recent Expenses
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("expenses")}
                      className="text-xs font-semibold text-teal-600 hover:underline"
                    >
                      Add / View All →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {bundle.expenses.slice(0, 3).map((exp) => {
                      const payer = bundle.members.find(
                        (m) => m.id === exp.paidBy
                      );
                      return (
                        <div
                          key={exp.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900">
                              {exp.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {exp.expenseDate} · {payer?.displayName ?? "?"}
                            </p>
                          </div>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(
                              exp.amountMinor,
                              bundle.trip.currency
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "route" && (
          <RouteTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
          />
        )}

        {activeTab === "expenses" && (
          <ExpensesTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
          />
        )}

        {activeTab === "members" && (
          <MembersTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
            onSelectMember={handleSelectMember}
          />
        )}

        {activeTab === "settlement" && (
          <SettlementTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
          />
        )}
      </main>
    </div>
  );
}
