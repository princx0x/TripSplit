"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  Receipt,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  evaluateMemberEligibility,
  formatCurrency,
  type ExpenseCategory,
  type SplitType,
} from "@/lib/money";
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
  activeMember: MemberRecord;
  onUpdate: (next: TripBundle) => void;
}

export function ExpensesTab({
  bundle,
  activeMember,
  onUpdate,
}: ExpensesTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [expenseDate, setExpenseDate] = useState(bundle.trip.startDate);
  const [paidBy, setPaidBy] = useState(activeMember.id);
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [isFixedCost, setIsFixedCost] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(
    bundle.members.map((m) => m.id)
  );
  const [overrideIds, setOverrideIds] = useState<string[]>([]);
  const [exactAmountsMajor, setExactAmountsMajor] = useState<
    Record<string, string>
  >({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isClosed = bundle.trip.status === "closed";
  const isAdmin = activeMember.role === "admin";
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

  const includedMembers = liveEligibility.filter((e) => e.included);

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
    setError(null);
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

    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
          actorName: activeMember.displayName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add expense");
      onUpdate(data);
      setTitle("");
      setAmountMajor("");
      setOverrideIds([]);
      setExactAmountsMajor({});
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add expense");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/trips/${bundle.trip.id}/expenses?expenseId=${encodeURIComponent(
          expenseId
        )}&actorName=${encodeURIComponent(activeMember.displayName)}`,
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

  function renderWhyCharged(exp: ExpenseRecord) {
    const elig = evaluateMemberEligibility({
      members: bundle.members,
      expenseDate: exp.expenseDate,
      selectedMemberIds: exp.selectedMemberIds,
      overrideMemberIds: exp.overrideMemberIds,
    });
    const splitByMember = new Map(
      exp.splits.map((s) => [s.memberId, s.shareMinor])
    );

    return (
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Split Breakdown — Why was I charged?
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {bundle.members.map((m) => {
            const share = splitByMember.get(m.id) ?? 0;
            const status = elig.find((x) => x.memberId === m.id);
            let reasonLabel = "Included in split";
            let badgeClass = "bg-emerald-100 text-emerald-700";

            if (status?.reason === "joined_after") {
              reasonLabel = `Joined on ${m.joinedAt} (after expense)`;
              badgeClass = "bg-amber-100 text-amber-800";
            } else if (status?.reason === "left_before") {
              reasonLabel = `Left on ${m.leftAt} (before expense)`;
              badgeClass = "bg-amber-100 text-amber-800";
            } else if (status?.reason === "not_selected") {
              reasonLabel = "Not part of this expense";
              badgeClass = "bg-slate-200 text-slate-600";
            } else if (status?.reason === "admin_override") {
              reasonLabel = "Admin override included";
              badgeClass = "bg-indigo-100 text-indigo-700";
            }

            return (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs border border-slate-200"
              >
                <div>
                  <span className="font-medium text-slate-800">
                    {m.displayName}
                  </span>
                  <span
                    className={`ml-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                  >
                    {reasonLabel}
                  </span>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(share, bundle.trip.currency)}
                </span>
              </div>
            );
          })}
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
        {!isClosed && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            {showForm ? "Close Form" : "Add Expense"}
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {showForm && !isClosed && (
        <form
          onSubmit={handleAddExpense}
          className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900">
            New Expense
          </h3>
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
                onChange={(e) => setSplitType(e.target.value as SplitType)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="equal">Equal Split</option>
                <option value="exact">Exact Amounts</option>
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
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Participants & Late-Joiner / Early-Leaver Eligibility
            </p>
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

      {bundle.expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Receipt className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 font-medium text-slate-700">No expenses yet</p>
          <p className="text-sm text-slate-500">
            Add your first hotel, food, or transport cost above.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {bundle.expenses.map((exp) => {
            const payer = memberById.get(exp.paidBy);
            const isExpanded = expandedId === exp.id;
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
                    </div>
                    <p className="text-xs text-slate-500">
                      {exp.expenseDate} · Paid by{" "}
                      <span className="font-medium text-slate-700">
                        {payer?.displayName ?? "Unknown"}
                      </span>{" "}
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      {isExpanded ? (
                        <>
                          Hide <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Split info <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                    {!isClosed && (
                      <button
                        type="button"
                        title="Delete expense"
                        disabled={busy}
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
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
