"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle,
  Compass,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Map,
  PieChart,
  Receipt,
  RefreshCw,
  RotateCcw,
  Shield,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/money";
import { DEMO_PASSWORD, DEMO_TRIP_ID } from "@/lib/store/constants";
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
  const [copiedCode, setCopiedCode] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"live" | "reconnecting">("live");
  const [lastCheckAt, setLastCheckAt] = useState<number>(0);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Sign-in modal state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loginMemberId, setLoginMemberId] = useState<string>(
    initialBundle.members[0]?.id ?? ""
  );
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const activeMember = useMemo(
    () =>
      bundle.members.find((m) => m.id === bundle.authenticatedMemberId) ??
      null,
    [bundle.members, bundle.authenticatedMemberId]
  );

  function openSignInModal(memberId?: string) {
    setLoginMemberId(memberId ?? activeMember?.id ?? bundle.members[0]?.id ?? "");
    setLoginPassword("");
    setAuthError(null);
    setAuthModalOpen(true);
  }

  const refreshTrip = useCallback(async (): Promise<boolean> => {
    setSyncing(true);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setSyncStatus("reconnecting");
        return false;
      }
      const latest = (await res.json()) as TripBundle;
      setBundle((prev) =>
        latest.trip.version !== prev.trip.version ||
        latest.authenticatedMemberId !== prev.authenticatedMemberId
          ? latest
          : prev
      );
      setSyncStatus("live");
      setLastCheckAt(Date.now());
      return true;
    } catch {
      setSyncStatus("reconnecting");
      return false;
    } finally {
      setSyncing(false);
    }
  }, [bundle.trip.id]);

  // Smart visibility-aware version polling with exponential backoff on errors
  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let failureCount = 0;
    let currentVersion = bundle.trip.version;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay =
        failureCount === 0
          ? 3000
          : Math.min(30000, 3000 * Math.pow(2, failureCount));
      timeoutId = setTimeout(() => {
        void checkVersion();
      }, delay);
    };

    const checkVersion = async () => {
      if (cancelled) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        scheduleNext();
        return;
      }

      try {
        const res = await fetch(`/api/trips/${bundle.trip.id}/version`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("version check failed");
        const data = (await res.json()) as { version: number };
        failureCount = 0;
        setSyncStatus("live");
        setLastCheckAt(Date.now());
        if (data.version !== currentVersion) {
          currentVersion = data.version;
          await refreshTrip();
        }
      } catch {
        failureCount += 1;
        setSyncStatus("reconnecting");
      }
      scheduleNext();
    };

    const onFocusOrVisible = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void checkVersion();
      }
    };

    scheduleNext();
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [bundle.trip.id, bundle.trip.version, refreshTrip]);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!loginMemberId || !loginPassword) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: loginMemberId,
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Invalid credentials");
      } else {
        setBundle(data.bundle);
        setAuthModalOpen(false);
        setLoginPassword("");
      }
    } catch {
      setAuthError("Failed to sign in.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleDemoSwitch(memberId: string) {
    setStatusError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, password: DEMO_PASSWORD }),
      });
      const data = await res.json();
      if (res.ok) {
        setBundle(data.bundle);
      } else {
        setStatusError(data.error || "Unable to switch demo user.");
      }
    } catch {
      setStatusError("Unable to switch demo user.");
    }
  }

  async function handleSignOut() {
    const res = await fetch(`/api/trips/${bundle.trip.id}/auth`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = (await res.json()) as TripBundle;
      setBundle(data);
    }
  }

  async function handleToggleStatus() {
    if (!activeMember) return openSignInModal();
    setStatusError(null);
    const nextStatus = bundle.trip.status === "active" ? "closed" : "active";
    const res = await fetch(`/api/trips/${bundle.trip.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (res.ok) {
      setBundle(data);
      if (nextStatus === "closed") {
        setActiveTab("settlement");
      }
    } else {
      setStatusError(data.error || "Unable to update trip status.");
    }
  }

  async function handleResetDemo() {
    setStatusError(null);
    const res = await fetch(`/api/trips/${DEMO_TRIP_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_demo" }),
    });
    const data = await res.json();
    if (res.ok) {
      setBundle(data as TripBundle);
    } else {
      setStatusError(data.error || "Unable to reset demo.");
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

  const isClosed = bundle.trip.status === "closed";
  const isAdmin = activeMember?.role === "admin";
  const isDemoTrip = bundle.trip.id === DEMO_TRIP_ID;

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
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm print:hidden">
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

              {isDemoTrip ? (
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-teal-200 bg-teal-50/70 p-1 text-xs">
                  <span className="px-1.5 font-medium text-teal-800">
                    Demo user:
                  </span>
                  {bundle.members.map((m) => {
                    const isCurrent = activeMember?.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => void handleDemoSwitch(m.id)}
                        className={`rounded-lg px-2 py-1 font-semibold transition ${
                          isCurrent
                            ? "bg-teal-600 text-white shadow-xs"
                            : "bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {m.displayName}
                        {m.role === "admin" ? " (Admin)" : ""}
                      </button>
                    );
                  })}
                </div>
              ) : activeMember ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs">
                  {isAdmin && <Shield className="h-3.5 w-3.5 text-indigo-600" />}
                  <span className="font-semibold text-slate-900">
                    {activeMember.displayName}
                  </span>
                  <span className="text-slate-500">({activeMember.role})</span>
                  <button
                    type="button"
                    onClick={() => openSignInModal()}
                    className="ml-1 rounded-md bg-white px-2 py-0.5 font-medium text-slate-700 border border-slate-200 hover:bg-slate-100"
                  >
                    Switch
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="Sign out"
                    className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-rose-600"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openSignInModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Member Sign In
                </button>
              )}

              <button
                type="button"
                onClick={() => void refreshTrip()}
                title={
                  lastCheckAt > 0
                    ? `Last synced ${new Date(lastCheckAt).toLocaleTimeString()}`
                    : "Syncing live"
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    syncStatus === "live"
                      ? "bg-emerald-500"
                      : "bg-amber-500 animate-pulse"
                  }`}
                />
                <span>{syncStatus === "live" ? "Live" : "Reconnecting…"}</span>
                <RefreshCw
                  className={`h-3 w-3 text-slate-400 ${
                    syncing ? "animate-spin" : ""
                  }`}
                />
              </button>

              {isDemoTrip && (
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
                      Close &amp; Settle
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
      <main className="mx-auto max-w-6xl px-4 py-6 space-y-5">
        {!activeMember && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 px-5 py-3.5 text-xs text-indigo-950 print:hidden">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-indigo-600" />
              <span>
                <strong>Read-only Guest Preview:</strong> Sign in with your
                personal member password to log expenses, edit stops, or mark
                settlements paid.
                {isDemoTrip && (
                  <span className="ml-1 text-indigo-700">
                    (Demo password: <code>{DEMO_PASSWORD}</code>)
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/join/${bundle.trip.joinCode}`}
                className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                New Member? Join
              </Link>
              <button
                type="button"
                onClick={() => openSignInModal()}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-700"
              >
                Sign In
              </button>
            </div>
          </div>
        )}

        {statusError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {statusError}
          </div>
        )}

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
                  {activeMember ? "Your Net Balance" : "Avg Spend / Person"}
                </p>
                {activeMember ? (
                  (() => {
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
                  })()
                ) : (
                  <>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {formatCurrency(
                        bundle.members.length > 0
                          ? Math.round(
                              bundle.summary.totalMinor / bundle.members.length
                            )
                          : 0,
                        bundle.trip.currency
                      )}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Sign in to view your personal net
                    </p>
                  </>
                )}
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
                          {b.memberId === activeMember?.id && (
                            <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          Paid{" "}
                          {formatCurrency(b.paidMinor, bundle.trip.currency)} ·
                          Share{" "}
                          {formatCurrency(
                            b.consumedMinor,
                            bundle.trip.currency
                          )}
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
                      View / Edit Route →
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
                      View All / Why Charged →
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
            onRequireAuth={() => openSignInModal()}
          />
        )}

        {activeTab === "expenses" && (
          <ExpensesTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
            onRequireAuth={() => openSignInModal()}
          />
        )}

        {activeTab === "members" && (
          <MembersTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
            onRequestSignIn={(id) => openSignInModal(id)}
          />
        )}

        {activeTab === "settlement" && (
          <SettlementTab
            bundle={bundle}
            activeMember={activeMember}
            onUpdate={setBundle}
            onRequireAuth={() => openSignInModal()}
          />
        )}
      </main>

      {/* Sign-In Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Member Sign In
                  </h2>
                  <p className="text-xs text-slate-500">
                    Verify your password to act as a trip member
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isDemoTrip && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs text-teal-900">
                <span>
                  Demo password: <code className="font-bold">{DEMO_PASSWORD}</code>
                </span>
                <button
                  type="button"
                  onClick={() => setLoginPassword(DEMO_PASSWORD)}
                  className="rounded-lg bg-teal-600 px-2.5 py-1 font-semibold text-white hover:bg-teal-700"
                >
                  Fill demo123
                </button>
              </div>
            )}

            {authError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {authError}
              </div>
            )}

            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Select Member
                </label>
                <select
                  value={loginMemberId}
                  onChange={(e) => setLoginMemberId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
                >
                  {bundle.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showLoginPass ? "text" : "password"}
                    required
                    autoFocus
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-3 pr-10 text-sm outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showLoginPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <Link
                  href={`/join/${bundle.trip.joinCode}`}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  New member? Join trip →
                </Link>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {authBusy ? "Verifying..." : "Sign In"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
