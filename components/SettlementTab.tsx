"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  Share2,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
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
import { buildUpiPayLink, formatCurrency } from "@/lib/money";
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
  activeMember: MemberRecord | null;
  onUpdate: (next: TripBundle) => void;
  onRequireAuth: () => void;
}

export function SettlementTab({
  bundle,
  activeMember,
  onUpdate,
  onRequireAuth,
}: SettlementTabProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showSummaryPreview, setShowSummaryPreview] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [openQrKey, setOpenQrKey] = useState<string | null>(null);
  const [editingUpiMemberId, setEditingUpiMemberId] = useState<string | null>(
    null
  );
  const [upiDraft, setUpiDraft] = useState("");
  const [upiSaving, setUpiSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const memberById = useMemo(
    () => new Map(bundle.members.map((m) => [m.id, m])),
    [bundle.members]
  );

  const settlementStats = useMemo(() => {
    let totalToSettleMinor = 0;
    let paidMinor = 0;
    let paidCount = 0;
    const totalCount = bundle.summary.settlements.length;

    const enriched = bundle.summary.settlements.map((t) => {
      const fromMember = memberById.get(t.fromMemberId);
      const toMember = memberById.get(t.toMemberId);
      const paymentRecord = bundle.settlementPayments.find(
        (p) =>
          p.fromMemberId === t.fromMemberId &&
          p.toMemberId === t.toMemberId &&
          p.amountMinor === t.amountMinor
      );
      const isPaid = Boolean(paymentRecord?.isPaid);
      totalToSettleMinor += t.amountMinor;
      if (isPaid) {
        paidMinor += t.amountMinor;
        paidCount += 1;
      }

      const upiLink = buildUpiPayLink({
        upiId: toMember?.upiId,
        payeeName: toMember?.displayName ?? "TripSplit Member",
        amountMinor: t.amountMinor,
        note: `TripSplit: ${bundle.trip.name} (${
          fromMember?.displayName ?? "?"
        } to ${toMember?.displayName ?? "?"})`,
      });

      return {
        transfer: t,
        key: `${t.fromMemberId}-${t.toMemberId}-${t.amountMinor}`,
        fromName: fromMember?.displayName ?? "Unknown",
        toName: toMember?.displayName ?? "Unknown",
        toMember,
        isPaid,
        paidAt: paymentRecord?.paidAt ?? null,
        upiLink,
      };
    });

    const remainingMinor = Math.max(0, totalToSettleMinor - paidMinor);
    const progressPct =
      totalToSettleMinor > 0
        ? Math.round((paidMinor / totalToSettleMinor) * 100)
        : 100;

    return {
      enriched,
      totalToSettleMinor,
      paidMinor,
      remainingMinor,
      paidCount,
      totalCount,
      progressPct,
    };
  }, [
    bundle.summary.settlements,
    bundle.settlementPayments,
    bundle.trip.name,
    memberById,
  ]);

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

  const shareableSummaryText = useMemo(() => {
    const tripUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/trip/${bundle.trip.id}`
        : "";

    const lines: string[] = [
      `*TripSplit Summary — ${bundle.trip.name}*`,
      `Route: ${bundle.stops.map((s) => s.name).join(" → ")}`,
      `Dates: ${bundle.trip.startDate} to ${bundle.trip.endDate}`,
      `Total Spend: ${formatCurrency(
        bundle.summary.totalMinor,
        bundle.trip.currency
      )} (${bundle.summary.expenseCount} expenses)`,
      "",
      "*Member Balances (Paid / Share / Net):*",
      ...bundle.summary.balances.map((b) => {
        const netPrefix = b.netMinor > 0 ? "+" : "";
        return `• ${b.displayName}: Paid ${formatCurrency(
          b.paidMinor,
          bundle.trip.currency
        )} | Share ${formatCurrency(
          b.consumedMinor,
          bundle.trip.currency
        )} | Net ${netPrefix}${formatCurrency(
          b.netMinor,
          bundle.trip.currency
        )}`;
      }),
      "",
      `*Settlement Plan (${settlementStats.paidCount}/${settlementStats.totalCount} paid · Remaining: ${formatCurrency(
        settlementStats.remainingMinor,
        bundle.trip.currency
      )}):*`,
    ];

    if (settlementStats.enriched.length === 0) {
      lines.push("• Everyone is completely settled!");
    } else {
      for (const item of settlementStats.enriched) {
        const statusTag = item.isPaid ? "[PAID]" : "[PENDING]";
        const upiNote =
          !item.isPaid && item.toMember?.upiId
            ? ` (UPI: ${item.toMember.upiId})`
            : "";
        lines.push(
          `• ${statusTag} ${item.fromName} pays ${item.toName}: ${formatCurrency(
            item.transfer.amountMinor,
            bundle.trip.currency
          )}${upiNote}`
        );
      }
    }

    if (tripUrl) {
      lines.push("", `View live trip: ${tripUrl}`);
    }
    return lines.join("\n");
  }, [bundle, settlementStats]);

  async function handleTogglePaid(
    fromMemberId: string,
    toMemberId: string,
    amountMinor: number,
    currentlyPaid: boolean
  ) {
    if (!activeMember) return onRequireAuth();
    const key = `${fromMemberId}-${toMemberId}-${amountMinor}`;
    setBusyKey(key);
    setActionError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/settlements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromMemberId,
          toMemberId,
          amountMinor,
          isPaid: !currentlyPaid,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Failed to update settlement status");
      } else {
        onUpdate(data);
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveUpi(memberId: string) {
    if (!activeMember) return onRequireAuth();
    setUpiSaving(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/trips/${bundle.trip.id}/members/${memberId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            upiId: upiDraft.trim() || null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Failed to save UPI ID");
      } else {
        onUpdate(data);
        setEditingUpiMemberId(null);
        setUpiDraft("");
      }
    } finally {
      setUpiSaving(false);
    }
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(shareableSummaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore
    }
  }

  function handleDownloadTxt() {
    const blob = new Blob([shareableSummaryText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${bundle.trip.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-settlement.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handlePrintPdf() {
    window.print();
  }

  return (
    <div className="space-y-6">
      {/* Print-only header */}
      <div className="hidden print:block border-b border-slate-300 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">
          TripSplit Settlement Report — {bundle.trip.name}
        </h1>
        <p className="text-sm text-slate-600">
          Route: {bundle.stops.map((s) => s.name).join(" → ")} ·{" "}
          {bundle.trip.startDate} to {bundle.trip.endDate}
        </p>
      </div>

      {/* KPI Cards */}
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
            Remaining to Settle
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              settlementStats.remainingMinor === 0
                ? "text-emerald-600"
                : "text-teal-600"
            }`}
          >
            {formatCurrency(
              settlementStats.remainingMinor,
              bundle.trip.currency
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {settlementStats.paidCount} of {settlementStats.totalCount}{" "}
            transfers paid (max {Math.max(0, bundle.members.length - 1)})
          </p>
        </div>
      </div>

      {/* Settlement Plan + Remaining Progress + UPI Links & QR + Share */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Minimized Settlement Plan
            </h2>
            <p className="text-sm text-slate-500">
              Pay directly via UPI link or QR code, then mark each transfer as
              paid.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copiedSummary ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Summary
                </>
              )}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                shareableSummaryText
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              .txt
            </button>
          </div>
        </div>

        {/* Live Remaining-to-Settle Progress Bar */}
        {settlementStats.totalCount > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Settlement Progress ({settlementStats.progressPct}%)
              </span>
              <div className="flex flex-wrap items-center gap-3 text-slate-600">
                <span>
                  Paid:{" "}
                  <strong className="text-emerald-700">
                    {formatCurrency(
                      settlementStats.paidMinor,
                      bundle.trip.currency
                    )}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Remaining:{" "}
                  <strong
                    className={
                      settlementStats.remainingMinor === 0
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }
                  >
                    {formatCurrency(
                      settlementStats.remainingMinor,
                      bundle.trip.currency
                    )}
                  </strong>
                </span>
              </div>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  settlementStats.remainingMinor === 0
                    ? "bg-emerald-500"
                    : "bg-teal-600"
                }`}
                style={{ width: `${settlementStats.progressPct}%` }}
              />
            </div>
            {settlementStats.remainingMinor === 0 && (
              <p className="text-xs font-semibold text-emerald-700">
                All transfers settled! Remaining balance is{" "}
                {formatCurrency(0, bundle.trip.currency)}.
              </p>
            )}
          </div>
        )}

        {/* Transfers List */}
        {actionError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            {actionError}
          </div>
        )}
        {settlementStats.enriched.length === 0 ? (
          <div className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
            Everyone is completely settled! No transfers needed.
          </div>
        ) : (
          <div className="space-y-3">
            {settlementStats.enriched.map((item) => {
              const {
                transfer: t,
                key,
                fromName,
                toName,
                toMember,
                isPaid,
                paidAt,
                upiLink,
              } = item;
              const isQrOpen = openQrKey === key;
              const isEditingUpi =
                editingUpiMemberId === (toMember?.id ?? "");

              return (
                <div
                  key={key}
                  className={`rounded-xl border p-4 transition ${
                    isPaid
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 text-sm">
                        <span className="font-semibold text-slate-900">
                          {fromName}
                        </span>
                        <ArrowRight className="h-4 w-4 text-slate-400" />
                        <span className="font-semibold text-slate-900">
                          {toName}
                        </span>
                        {toMember?.upiId && (
                          <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-slate-500 border border-slate-200">
                            {toMember.upiId}
                          </span>
                        )}
                      </div>
                      {isPaid && paidAt && (
                        <p className="text-[11px] font-medium text-emerald-700">
                          Settled on {paidAt.slice(0, 10)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`mr-1 text-base font-bold ${
                          isPaid
                            ? "line-through text-slate-400"
                            : "text-slate-900"
                        }`}
                      >
                        {formatCurrency(t.amountMinor, bundle.trip.currency)}
                      </span>

                      {!isPaid && bundle.trip.currency === "INR" && (
                        <div className="flex items-center gap-1.5 print:hidden">
                          {upiLink ? (
                            <>
                              <a
                                href={upiLink}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                                Pay {toName}{" "}
                                {formatCurrency(
                                  t.amountMinor,
                                  bundle.trip.currency
                                )}
                                <ExternalLink className="h-3 w-3 opacity-80" />
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenQrKey(isQrOpen ? null : key)
                                }
                                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                                  isQrOpen
                                    ? "border-teal-600 bg-teal-50 text-teal-700"
                                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                QR
                              </button>
                            </>
                          ) : (
                            toMember &&
                            activeMember &&
                            (activeMember.id === toMember.id ||
                              activeMember.role === "admin") && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUpiMemberId(toMember.id);
                                  setUpiDraft(toMember.upiId ?? "");
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-teal-400 hover:text-teal-700"
                              >
                                + Add {toName}&apos;s UPI ID
                              </button>
                            )
                          )}
                        </div>
                      )}

                      {(() => {
                        const canMarkPaid =
                          Boolean(activeMember) &&
                          (activeMember?.role === "admin" ||
                            activeMember?.id === t.fromMemberId ||
                            activeMember?.id === t.toMemberId);
                        return (
                          <button
                            type="button"
                            disabled={busyKey === key || (Boolean(activeMember) && !canMarkPaid)}
                            title={
                              !activeMember
                                ? "Sign in to mark as paid"
                                : !canMarkPaid
                                  ? "Only payer, payee, or Trip Admin can mark paid"
                                  : undefined
                            }
                            onClick={() =>
                              handleTogglePaid(
                                t.fromMemberId,
                                t.toMemberId,
                                t.amountMinor,
                                isPaid
                              )
                            }
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition print:hidden disabled:opacity-50 ${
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
                        );
                      })()}
                    </div>
                  </div>

                  {/* Inline UPI ID Setter */}
                  {isEditingUpi && toMember && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 print:hidden">
                      <input
                        type="text"
                        placeholder={`Enter ${toName}'s UPI ID (e.g. name@okaxis)`}
                        value={upiDraft}
                        onChange={(e) => setUpiDraft(e.target.value)}
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-teal-500"
                      />
                      <button
                        type="button"
                        disabled={upiSaving}
                        onClick={() => void handleSaveUpi(toMember.id)}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                      >
                        {upiSaving ? "Saving..." : "Save UPI"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUpiMemberId(null)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Inline UPI QR Panel */}
                  {isQrOpen && upiLink && (
                    <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl border border-teal-200 bg-white p-4 print:hidden">
                      <div className="rounded-xl border border-slate-200 bg-white p-2">
                        <QRCodeSVG value={upiLink} size={136} />
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <p className="font-semibold text-slate-900">
                          Scan with any UPI app (GPay / PhonePe / Paytm)
                        </p>
                        <p className="text-slate-600">
                          Payee: <strong>{toName}</strong> ({toMember?.upiId})
                        </p>
                        <p className="text-slate-600">
                          Amount:{" "}
                          <strong>
                            {formatCurrency(
                              t.amountMinor,
                              bundle.trip.currency
                            )}
                          </strong>
                        </p>
                        <p className="break-all font-mono text-[11px] text-slate-400">
                          {upiLink}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Shareable Text Preview */}
        <div className="border-t border-slate-100 pt-3 print:hidden">
          <button
            type="button"
            onClick={() => setShowSummaryPreview((v) => !v)}
            className="text-xs font-semibold text-teal-600 hover:underline"
          >
            {showSummaryPreview
              ? "Hide Shareable Summary Preview"
              : "Preview Shareable WhatsApp Summary Text"}
          </button>
          {showSummaryPreview && (
            <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700">
              {shareableSummaryText}
            </pre>
          )}
        </div>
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
