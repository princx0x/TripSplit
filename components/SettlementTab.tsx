"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Copy,
  Check,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/money";
import type { MemberRecord, TripBundle } from "@/lib/store/types";

const CAT_COLORS: Record<string, string> = {
  stay: "#4f46e5",
  food: "#0d9488",
  transport: "#f59e0b",
  activities: "#ec4899",
  shopping: "#8b5cf6",
  other: "#64748b",
};

interface SettlementTabProps {
  bundle: TripBundle;
  activeMember: MemberRecord;
  onUpdate: (next: TripBundle) => void;
}

export function SettlementTab({
  bundle,
  activeMember,
  onUpdate,
}: SettlementTabProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const memberById = useMemo(
    () => new Map(bundle.members.map((m) => [m.id, m])),
    [bundle.members]
  );

  const categoryChartData = useMemo(
    () =>
      bundle.summary.byCategory
        .filter((c) => c.amountMinor > 0)
        .map((c) => ({
          name: c.category.charAt(0).toUpperCase() + c.category.slice(1),
          key: c.category,
          amount: c.amountMinor / 100,
        })),
    [bundle.summary.byCategory]
  );

  const dayChartData = useMemo(
    () =>
      bundle.summary.byDay.map((d) => ({
        date: d.date,
        amount: d.amountMinor / 100,
      })),
    [bundle.summary.byDay]
  );

  const paidVsConsumedData = useMemo(
    () =>
      bundle.summary.balances.map((b) => ({
        name: b.displayName,
        Paid: b.paidMinor / 100,
        Consumed: b.consumedMinor / 100,
      })),
    [bundle.summary.balances]
  );

  const perPersonAvgMinor =
    bundle.members.length > 0
      ? Math.round(bundle.summary.totalMinor / bundle.members.length)
      : 0;

  async function handleTogglePaid(
    fromMemberId: string,
    toMemberId: string,
    amountMinor: number,
    currentlyPaid: boolean
  ) {
    const key = `${fromMemberId}-${toMemberId}-${amountMinor}`;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/settlements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromMemberId,
          toMemberId,
          amountMinor,
          isPaid: !currentlyPaid,
          actorName: activeMember.displayName,
        }),
      });
      const data = await res.json();
      if (res.ok) onUpdate(data);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCopySummary() {
    const lines = [
      `TripSplit Summary — ${bundle.trip.name}`,
      `Route: ${bundle.stops.map((s) => s.name).join(" → ")}`,
      `Total Spend: ${formatCurrency(
        bundle.summary.totalMinor,
        bundle.trip.currency
      )}`,
      "",
      "Settlement Plan:",
      ...bundle.summary.settlements.map((s) => {
        const from = memberById.get(s.fromMemberId)?.displayName ?? "Unknown";
        const to = memberById.get(s.toMemberId)?.displayName ?? "Unknown";
        return `• ${from} pays ${to}: ${formatCurrency(
          s.amountMinor,
          bundle.trip.currency
        )}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total Trip Cost
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatCurrency(bundle.summary.totalMinor, bundle.trip.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {bundle.summary.expenseCount} expenses
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Avg Per Person
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatCurrency(perPersonAvgMinor, bundle.trip.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {bundle.members.length} members in group
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Minimized Transfers
          </p>
          <p className="mt-1 text-2xl font-bold text-teal-600">
            {bundle.summary.settlements.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Simplified from circular debts (max {Math.max(0, bundle.members.length - 1)})
          </p>
        </div>
      </div>

      {/* Settlement Plan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Minimized Settlement Plan
            </h2>
            <p className="text-sm text-slate-500">
              Exact deterministic transfers to settle every member to zero.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {copiedSummary ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy WhatsApp Summary
              </>
            )}
          </button>
        </div>

        {bundle.summary.settlements.length === 0 ? (
          <div className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
            Everyone is completely settled! No transfers needed.
          </div>
        ) : (
          <div className="space-y-2.5">
            {bundle.summary.settlements.map((t) => {
              const fromName =
                memberById.get(t.fromMemberId)?.displayName ?? "Unknown";
              const toName =
                memberById.get(t.toMemberId)?.displayName ?? "Unknown";
              const paymentRecord = bundle.settlementPayments.find(
                (p) =>
                  p.fromMemberId === t.fromMemberId &&
                  p.toMemberId === t.toMemberId &&
                  p.amountMinor === t.amountMinor
              );
              const isPaid = Boolean(paymentRecord?.isPaid);
              const key = `${t.fromMemberId}-${t.toMemberId}-${t.amountMinor}`;

              return (
                <div
                  key={key}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition ${
                    isPaid
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3 text-sm">
                    <span className="font-semibold text-slate-900">
                      {fromName}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                    <span className="font-semibold text-slate-900">
                      {toName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-base font-bold ${
                        isPaid
                          ? "line-through text-slate-400"
                          : "text-slate-900"
                      }`}
                    >
                      {formatCurrency(t.amountMinor, bundle.trip.currency)}
                    </span>
                    <button
                      type="button"
                      disabled={busyKey === key}
                      onClick={() =>
                        handleTogglePaid(
                          t.fromMemberId,
                          t.toMemberId,
                          t.amountMinor,
                          isPaid
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        isPaid
                          ? "bg-emerald-600 text-white"
                          : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {isPaid ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Paid
                        </>
                      ) : (
                        <>
                          <Circle className="h-3.5 w-3.5" />
                          Mark Paid
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Paid vs Consumed Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h3 className="font-semibold text-slate-900">
          Paid vs. Consumed per Person
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Member</th>
                <th className="py-2 px-4 text-right">Paid</th>
                <th className="py-2 px-4 text-right">Consumed</th>
                <th className="py-2 pl-4 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bundle.summary.balances.map((b) => (
                <tr key={b.memberId}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">
                    {b.displayName}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-700">
                    {formatCurrency(b.paidMinor, bundle.trip.currency)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-700">
                    {formatCurrency(b.consumedMinor, bundle.trip.currency)}
                  </td>
                  <td
                    className={`py-2.5 pl-4 text-right font-semibold ${
                      b.netMinor > 0
                        ? "text-emerald-600"
                        : b.netMinor < 0
                          ? "text-rose-600"
                          : "text-slate-500"
                    }`}
                  >
                    {b.netMinor > 0 ? "+" : ""}
                    {formatCurrency(b.netMinor, bundle.trip.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h3 className="font-semibold text-slate-900">
            Category-wise Breakdown
          </h3>
          {categoryChartData.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No category data yet.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {categoryChartData.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={CAT_COLORS[entry.key] ?? "#0d9488"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-teal-600" />
            <h3 className="font-semibold text-slate-900">
              Day-wise Spending Trend
            </h3>
          </div>
          {dayChartData.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No daily spending data yet.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dayChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="amount"
                    stroke="#0d9488"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 lg:col-span-2">
          <h3 className="font-semibold text-slate-900">
            Paid vs. Consumed Comparison
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paidVsConsumedData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Paid" fill="#0d9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Consumed" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
