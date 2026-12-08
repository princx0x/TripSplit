"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lock,
  Pencil,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  checkPayerEligibility,
  evaluateMemberEligibility,
  explainExpenseCharges,
  formatCurrency,
  type ExpenseCategory,
  type SplitType,
} from "@/lib/money";
import { todayInTimezone } from "@/lib/time";
import type {
  ExpenseRecord,
  MemberRecord,
  TripBundle,
} from "@/lib/store/types";

const CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: "stay", label: "Stay / Hotel" },
  { value: "food", label: "Food & Dining" },
  { value: "transport", label: "Transport" },
  { value: "activities", label: "Activities" },
  { value: "shopping", label: "Shopping" },
  { value: "other", label: "Other" },
];

interface ExpensesTabProps {
  bundle: TripBundle;
  activeMember: MemberRecord | null;
  onUpdate: (next: TripBundle) => void;
  onRequireAuth: () => void;
}

export function ExpensesTab({
  bundle,
  activeMember,
  onUpdate,
  onRequireAuth,
}: ExpensesTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editingExpectedVersion, setEditingExpectedVersion] =
    useState<number>(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [chargeFilter, setChargeFilter] = useState<
    "all" | "charged" | "excluded"
  >("all");
  const [guestInspectId, setGuestInspectId] = useState<string>(
    bundle.members[0]?.id ?? ""
  );

  const [title, setTitle] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [expenseDate, setExpenseDate] = useState(() => todayInTimezone());
  const [paidBy, setPaidBy] = useState(
    activeMember?.id ?? bundle.members[0]?.id ?? ""
  );
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [isFixedCost, setIsFixedCost] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(
    bundle.members.map((m) => m.id)
  );
  const [overrideIds, setOverrideIds] = useState<string[]>([]);
  const [exactAmountsMajor, setExactAmountsMajor] = useState<
    Record<string, string>
  >({});
  const [percentValues, setPercentValues] = useState<Record<string, string>>(
    {}
  );
  const [shareWeights, setShareWeights] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const isClosed = bundle.trip.status === "closed";
  const isAdmin = activeMember?.role === "admin";
  const inspectMember = useMemo(
    () =>
      activeMember ??
      bundle.members.find((m) => m.id === guestInspectId) ??
      bundle.members[0],
    [activeMember, bundle.members, guestInspectId]
  );
  const memberById = useMemo(
    () => new Map(bundle.members.map((m) => [m.id, m])),
    [bundle.members]
  );

  const liveEligibility = useMemo(() => {
    return evaluateMemberEligibility({
      members: bundle.members,
      expenseDate,
      selectedMemberIds: selectedIds,
      overrideMemberIds: overrideIds,
    });
  }, [bundle.members, expenseDate, selectedIds, overrideIds]);

  const livePayerCheck = useMemo(
    () => checkPayerEligibility(bundle.members, paidBy, expenseDate),
    [bundle.members, paidBy, expenseDate]
  );

  const includedMembers = liveEligibility.filter((e) => e.included);

  function resetFormToNew() {
    setEditingExpenseId(null);
    setEditingExpectedVersion(1);
    setTitle("");
    setAmountMajor("");
    setCategory("food");
    setExpenseDate(todayInTimezone());
    setPaidBy(activeMember?.id ?? bundle.members[0]?.id ?? "");
    setSplitType("equal");
    setIsFixedCost(false);
    setSelectedIds(bundle.members.map((m) => m.id));
    setOverrideIds([]);
    setExactAmountsMajor({});
    setPercentValues({});
    setShareWeights({});
  }

  function startEditExpense(exp: ExpenseRecord) {
    setEditingExpenseId(exp.id);
    setEditingExpectedVersion(exp.version ?? 1);
    setTitle(exp.title);
    setAmountMajor((exp.amountMinor / 100).toString());
    setCategory(exp.category);
    setExpenseDate(exp.expenseDate);
    setPaidBy(exp.paidBy);
    setSplitType(exp.splitType);
    setIsFixedCost(exp.isFixedCost);
    setSelectedIds(exp.selectedMemberIds);
    setOverrideIds(exp.overrideMemberIds ?? []);
    const exactMap: Record<string, string> = {};
    for (const s of exp.splits) {
      exactMap[s.memberId] = (s.shareMinor / 100).toString();
    }
    setExactAmountsMajor(exactMap);
    const pctMap: Record<string, string> = {};
    const shMap: Record<string, string> = {};
    if (exp.splitType === "percent" && exp.splitWeights) {
      for (const [mid, val] of Object.entries(exp.splitWeights)) {
        pctMap[mid] = String(val);
      }
    } else if (exp.splitType === "shares" && exp.splitWeights) {
      for (const [mid, val] of Object.entries(exp.splitWeights)) {
        shMap[mid] = String(val);
      }
    }
    setPercentValues(pctMap);
    setShareWeights(shMap);
    setError(null);
    setShowForm(true);
  }

  async function refreshLatestBundle() {
    const res = await fetch(`/api/trips/${bundle.trip.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const latest = (await res.json()) as TripBundle;
      onUpdate(latest);
      if (editingExpenseId) {
        const refreshedExp = latest.expenses.find(
          (x) => x.id === editingExpenseId
        );
        if (refreshedExp) {
          setEditingExpectedVersion(refreshedExp.version ?? 1);
        }
      }
    }
  }

  function toggleMemberSelection(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleOverride(id: string) {
    setOverrideIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember) return onRequireAuth();
    setError(null);
    setWarnings([]);
    const parsedAmount = Number(amountMajor);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a valid positive amount.");
      return;
    }
    const amountMinor = Math.round(parsedAmount * 100);

    const exactAmountsMinor: Record<string, number> = {};
    if (splitType === "exact") {
      for (const item of includedMembers) {
        const val = Number(exactAmountsMajor[item.memberId] || "0");
        if (!Number.isFinite(val) || val < 0) {
          setError("Exact split amounts must be valid non-negative numbers.");
          return;
        }
        exactAmountsMinor[item.memberId] = Math.round(val * 100);
      }
      const sum = Object.values(exactAmountsMinor).reduce((a, b) => a + b, 0);
      if (sum !== amountMinor) {
        setError(
          `Exact split sum (${formatCurrency(
            sum,
            bundle.trip.currency
          )}) must equal total (${formatCurrency(
            amountMinor,
            bundle.trip.currency
          )}).`
        );
        return;
      }
    }

    let splitWeightsPayload: Record<string, number> | undefined;
    if (splitType === "percent") {
      const weights: Record<string, number> = {};
      let totalBps = 0;
      for (const item of includedMembers) {
        const val = Number(percentValues[item.memberId] || "0");
        if (!Number.isFinite(val) || val < 0) {
          setError("Percentages must be valid non-negative numbers.");
          return;
        }
        weights[item.memberId] = val;
        totalBps += Math.round(val * 100);
      }
      if (totalBps !== 10000) {
        setError(
          `Percentages must sum to 100% (currently ${(totalBps / 100).toFixed(2)}%).`
        );
        return;
      }
      splitWeightsPayload = weights;
    } else if (splitType === "shares") {
      const weights: Record<string, number> = {};
      let totalScaled = 0;
      for (const item of includedMembers) {
        const raw = (shareWeights[item.memberId] ?? "").trim();
        const val = Number(raw === "" ? "1" : raw);
        if (!Number.isFinite(val) || val < 0) {
          setError("Shares must be valid non-negative numbers.");
          return;
        }
        weights[item.memberId] = val;
        totalScaled += Math.round(val * 100);
      }
      if (totalScaled <= 0) {
        setError("Total shares must be greater than zero.");
        return;
      }
      splitWeightsPayload = weights;
    }

    setBusy(true);
    try {
      const isEditing = Boolean(editingExpenseId);
      const res = await fetch(`/api/trips/${bundle.trip.id}/expenses`, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing
            ? {
                expenseId: editingExpenseId,
                expectedVersion: editingExpectedVersion,
              }
            : {}),
          title: title.trim(),
          amountMinor,
          category,
          expenseDate,
          paidBy,
          splitType,
          isFixedCost,
          selectedMemberIds: selectedIds,
          overrideMemberIds: isAdmin ? overrideIds : [],
          exactAmountsMinor:
            splitType === "exact" ? exactAmountsMinor : undefined,
          splitWeights: splitWeightsPayload,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        await refreshLatestBundle();
        setError(
          data.error ||
            "Someone else just changed this. We've refreshed it so you can review and retry."
        );
        return;
      }
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isEditing ? "Failed to update expense" : "Failed to add expense")
        );
      }
      onUpdate(data);
      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        setWarnings(data.warnings);
      }
      resetFormToNew();
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save expense");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    if (!activeMember) return onRequireAuth();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/trips/${bundle.trip.id}/expenses?expenseId=${encodeURIComponent(
          expenseId
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete expense");
      onUpdate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete expense");
    } finally {
      setBusy(false);
    }
  }

  const reportsByExpenseId = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof explainExpenseCharges>
    >();
    for (const exp of bundle.expenses) {
      map.set(
        exp.id,
        explainExpenseCharges({
          expense: exp,
          members: bundle.members,
          selectedMemberIds: exp.selectedMemberIds,
          overrideMemberIds: exp.overrideMemberIds,
          currency: bundle.trip.currency,
        })
      );
    }
    return map;
  }, [bundle.expenses, bundle.members, bundle.trip.currency]);

  const personalStats = useMemo(() => {
    let chargedCount = 0;
    let excludedCount = 0;
    let totalShareMinor = 0;
    let totalPaidMinor = 0;

    for (const exp of bundle.expenses) {
      const report = reportsByExpenseId.get(exp.id);
      const mine = report?.memberExplanations.find(
        (m) => m.memberId === inspectMember?.id
      );
      if (mine?.included) {
        chargedCount += 1;
        totalShareMinor += mine.shareMinor;
      } else {
        excludedCount += 1;
      }
      if (exp.paidBy === inspectMember?.id) {
        totalPaidMinor += exp.amountMinor;
      }
    }

    return {
      chargedCount,
      excludedCount,
      totalShareMinor,
      totalPaidMinor,
    };
  }, [bundle.expenses, reportsByExpenseId, inspectMember?.id]);

  const filteredExpenses = useMemo(() => {
    if (chargeFilter === "all") return bundle.expenses;
    return bundle.expenses.filter((exp) => {
      const report = reportsByExpenseId.get(exp.id);
      const mine = report?.memberExplanations.find(
        (m) => m.memberId === inspectMember?.id
      );
      return chargeFilter === "charged" ? Boolean(mine?.included) : !mine?.included;
    });
  }, [bundle.expenses, chargeFilter, reportsByExpenseId, inspectMember?.id]);

  function getReasonBadgeClass(reason: string) {
    if (reason === "included") return "bg-emerald-100 text-emerald-700";
    if (reason === "admin_override") return "bg-indigo-100 text-indigo-700";
    if (reason === "joined_after" || reason === "left_before") {
      return "bg-amber-100 text-amber-800";
    }
    return "bg-slate-200 text-slate-600";
  }

  function renderWhyCharged(exp: ExpenseRecord) {
    const report = reportsByExpenseId.get(exp.id);
    if (!report) return null;

    const mine = report.memberExplanations.find(
      (m) => m.memberId === inspectMember?.id
    );

    return (
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <HelpCircle className="h-3.5 w-3.5 text-teal-600" />
            Why was I charged? — Split Breakdown
          </p>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
            {report.formulaSummary}
          </span>
        </div>

        {mine && inspectMember && (
          <div
            className={`rounded-xl border p-3 text-xs ${
              mine.included
                ? "border-teal-200 bg-teal-50/70 text-teal-950"
                : "border-amber-200 bg-amber-50/70 text-amber-950"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                For {inspectMember.displayName}: {mine.headline}
              </span>
              {mine.paidMinor > 0 && (
                <span className="font-semibold">
                  Paid {formatCurrency(mine.paidMinor, bundle.trip.currency)} ·
                  Net{" "}
                  {mine.netImpactMinor >= 0 ? "+" : ""}
                  {formatCurrency(mine.netImpactMinor, bundle.trip.currency)}
                </span>
              )}
            </div>
            <p className="mt-1 leading-relaxed opacity-90">
              {mine.explanation}
            </p>
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          {report.memberExplanations.map((item) => (
            <div
              key={item.memberId}
              className={`rounded-lg border bg-white p-3 text-xs ${
                item.memberId === inspectMember?.id
                  ? "border-teal-300 ring-1 ring-teal-200"
                  : "border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-900">
                    {item.displayName}
                  </span>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${getReasonBadgeClass(
                      item.reason
                    )}`}
                  >
                    {item.headline}
                  </span>
                </div>
                <span className="font-bold text-slate-900">
                  {formatCurrency(item.shareMinor, bundle.trip.currency)}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                {item.explanation}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Trip Expenses ({bundle.expenses.length})
          </h2>
          <p className="text-sm text-slate-500">
            Total logged:{" "}
            <span className="font-semibold text-slate-800">
              {formatCurrency(bundle.summary.totalMinor, bundle.trip.currency)}
            </span>
          </p>
        </div>
        {!isClosed &&
          (activeMember ? (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  resetFormToNew();
                  setShowForm(false);
                } else {
                  resetFormToNew();
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              {showForm ? "Close Form" : "Add Expense"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
            >
              Sign in to Add Expense
            </button>
          ))}
      </div>

      {warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {warnings.map((w, idx) => (
            <p key={idx} className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              {w}
            </p>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {showForm && !isClosed && activeMember && (
        <form
          onSubmit={handleAddExpense}
          className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {editingExpenseId ? "Edit Expense" : "New Expense"}
            </h3>
            {!livePayerCheck.eligible && livePayerCheck.warning && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200">
                <AlertTriangle className="h-3.5 w-3.5" />
                {livePayerCheck.warning}
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Title
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Jaipur dinner or Cab to Pushkar"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Amount ({bundle.trip.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="2400"
                value={amountMajor}
                onChange={(e) => setAmountMajor(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Date
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ExpenseCategory)
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Paid By
              </label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                {bundle.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Split Type
              </label>
              <select
                value={splitType}
                onChange={(e) => {
                  const next = e.target.value as SplitType;
                  setSplitType(next);
                  if (
                    next === "shares" &&
                    Object.keys(shareWeights).length === 0
                  ) {
                    const init: Record<string, string> = {};
                    for (const m of bundle.members) init[m.id] = "1";
                    setShareWeights(init);
                  }
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="equal">Equal Split</option>
                <option value="exact">Exact Amounts</option>
                <option value="percent">Percentage (%)</option>
                <option value="shares">Weighted Shares</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isFixedCost}
                  onChange={(e) => setIsFixedCost(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600"
                />
                Fixed / Advance cost
              </label>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Participants & Late-Joiner / Early-Leaver Eligibility
              </p>
              {splitType === "percent" && (() => {
                const totalPct = includedMembers.reduce(
                  (acc, item) => acc + (Number(percentValues[item.memberId] || "0") || 0),
                  0
                );
                const exact100 = Math.round(totalPct * 100) === 10000;
                return (
                  <span
                    className={`text-xs font-semibold ${
                      exact100 ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    Total: {totalPct.toFixed(1)}% / 100%
                  </span>
                );
              })()}
              {splitType === "shares" && (() => {
                const totalSh = includedMembers.reduce((acc, item) => {
                  const raw = (shareWeights[item.memberId] ?? "").trim();
                  return acc + (Number(raw === "" ? "1" : raw) || 0);
                }, 0);
                return (
                  <span className="text-xs font-semibold text-slate-600">
                    Total shares: {totalSh}
                  </span>
                );
              })()}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {bundle.members.map((m) => {
                const status = liveEligibility.find(
                  (x) => x.memberId === m.id
                );
                const dateIneligible =
                  status && !status.eligible && status.reason !== "not_selected";
                const isSelected = selectedIds.includes(m.id);
                const isOverridden = overrideIds.includes(m.id);

                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected || isOverridden}
                        disabled={Boolean(dateIneligible && !isAdmin)}
                        onChange={() => toggleMemberSelection(m.id)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600"
                      />
                      <span className="font-medium text-slate-800">
                        {m.displayName}
                      </span>
                    </label>

                    <div className="flex items-center gap-2">
                      {dateIneligible && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          {status.reason === "joined_after"
                            ? `Joined ${m.joinedAt}`
                            : `Left ${m.leftAt}`}
                        </span>
                      )}
                      {dateIneligible && isAdmin && (
                        <button
                          type="button"
                          onClick={() => toggleOverride(m.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                            isOverridden
                              ? "bg-indigo-600 text-white"
                              : "border border-indigo-200 bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          <ShieldAlert className="h-3 w-3" />
                          {isOverridden ? "Overridden" : "Admin Include"}
                        </button>
                      )}
                      {splitType === "exact" && status?.included && (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          value={exactAmountsMajor[m.id] ?? ""}
                          onChange={(e) =>
                            setExactAmountsMajor((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs"
                        />
                      )}
                      {splitType === "percent" && status?.included && (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="100"
                            placeholder="0"
                            value={percentValues[m.id] ?? ""}
                            onChange={(e) =>
                              setPercentValues((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs"
                          />
                          <span className="text-xs text-slate-500">%</span>
                        </div>
                      )}
                      {splitType === "shares" && status?.included && (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="1"
                            value={shareWeights[m.id] ?? "1"}
                            onChange={(e) =>
                              setShareWeights((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs"
                          />
                          <span className="text-xs text-slate-500">sh</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Expense"}
            </button>
          </div>
        </form>
      )}

      {bundle.expenses.length > 0 && inspectMember && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-teal-600" />
              {!activeMember ? (
                <select
                  aria-label="Inspect charges as member"
                  value={inspectMember.id}
                  onChange={(e) => setGuestInspectId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-900"
                >
                  {bundle.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}&apos;s Charges
                    </option>
                  ))}
                </select>
              ) : (
                `${inspectMember.displayName}'s Charges:`
              )}
            </span>
            <span>
              Total charged:{" "}
              <strong className="text-slate-900">
                {formatCurrency(
                  personalStats.totalShareMinor,
                  bundle.trip.currency
                )}
              </strong>
            </span>
            <span>·</span>
            <span>
              Paid:{" "}
              <strong className="text-slate-900">
                {formatCurrency(
                  personalStats.totalPaidMinor,
                  bundle.trip.currency
                )}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setChargeFilter("all")}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                chargeFilter === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All ({bundle.expenses.length})
            </button>
            <button
              type="button"
              onClick={() => setChargeFilter("charged")}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                chargeFilter === "charged"
                  ? "bg-teal-600 text-white"
                  : "bg-teal-50 text-teal-700 hover:bg-teal-100"
              }`}
            >
              Charged to me ({personalStats.chargedCount})
            </button>
            <button
              type="button"
              onClick={() => setChargeFilter("excluded")}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                chargeFilter === "excluded"
                  ? "bg-amber-600 text-white"
                  : "bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
            >
              Excluded ({personalStats.excludedCount})
            </button>
          </div>
        </div>
      )}

      {bundle.expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Receipt className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 font-medium text-slate-700">No expenses yet</p>
          <p className="text-sm text-slate-500">
            Add your first hotel, food, or transport cost above.
          </p>
        </div>
      ) : filteredExpenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No expenses match the selected filter for{" "}
          {inspectMember?.displayName ?? "this member"}.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExpenses.map((exp) => {
            const payer = memberById.get(exp.paidBy);
            const creator = exp.createdByMemberId
              ? memberById.get(exp.createdByMemberId)
              : null;
            const isExpanded = expandedId === exp.id;
            const report = reportsByExpenseId.get(exp.id);
            const mine = report?.memberExplanations.find(
              (m) => m.memberId === inspectMember?.id
            );
            const canDelete =
              Boolean(activeMember) &&
              !isClosed &&
              (isAdmin ||
                exp.paidBy === activeMember?.id ||
                exp.createdByMemberId === activeMember?.id);

            return (
              <div
                key={exp.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-slate-900">
                        {exp.title}
                      </h4>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                        {exp.category}
                      </span>
                      {exp.isFixedCost && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                          <Lock className="h-3 w-3" />
                          Fixed Cost
                        </span>
                      )}
                      {mine && inspectMember && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getReasonBadgeClass(
                            mine.reason
                          )}`}
                        >
                          {inspectMember.displayName}: {mine.headline}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {exp.expenseDate} · Paid by{" "}
                      <span className="font-medium text-slate-700">
                        {payer?.displayName ?? "Unknown"}
                      </span>{" "}
                      {creator && creator.id !== payer?.id && (
                        <span>· Logged by {creator.displayName} </span>
                      )}
                      · Split ({exp.splitType}) among {exp.splits.length}{" "}
                      {exp.splits.length === 1 ? "person" : "people"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold text-slate-900">
                      {formatCurrency(exp.amountMinor, bundle.trip.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : exp.id)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-teal-600" />
                      {isExpanded ? (
                        <>
                          Hide <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Why was I charged?{" "}
                          <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                    {!isClosed &&
                      (canDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Edit expense"
                            disabled={busy}
                            onClick={() => startEditExpense(exp)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Delete expense"
                            disabled={busy}
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <span
                          title={
                            activeMember
                              ? "Protected — only creator, payer, or Trip Admin can delete"
                              : "Sign in to manage expenses"
                          }
                          className="rounded-lg p-1.5 text-slate-300"
                        >
                          <Lock className="h-4 w-4" />
                        </span>
                      ))}
                  </div>
                </div>

                {isExpanded && renderWhyCharged(exp)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
