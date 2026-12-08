"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Footprints,
  List,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plane,
  Plus,
  Train,
  Trash2,
} from "lucide-react";
import type { TravelMode } from "@/lib/money";
import type { MemberRecord, StopRecord, TripBundle } from "@/lib/store/types";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[380px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
      Loading OpenStreetMap view...
    </div>
  ),
});

const TRAVEL_MODES: Array<{
  value: TravelMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "car", label: "Car / Cab", icon: Car },
  { value: "train", label: "Train", icon: Train },
  { value: "bus", label: "Bus", icon: Bus },
  { value: "flight", label: "Flight", icon: Plane },
  { value: "bike", label: "Bike / Scooter", icon: Bike },
  { value: "walking", label: "Walking", icon: Footprints },
];

function getModeMeta(mode: TravelMode) {
  return TRAVEL_MODES.find((m) => m.value === mode) ?? TRAVEL_MODES[0];
}

interface RouteTabProps {
  bundle: TripBundle;
  activeMember: MemberRecord | null;
  onUpdate: (next: TripBundle) => void;
  onRequireAuth: () => void;
}

export function RouteTab({
  bundle,
  activeMember,
  onUpdate,
  onRequireAuth,
}: RouteTabProps) {
  const [insertingAfterIndex, setInsertingAfterIndex] = useState<number | null>(
    null
  );
  const [newStopName, setNewStopName] = useState("");
  const [newStayDuration, setNewStayDuration] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newMode, setNewMode] = useState<TravelMode | "">("");

  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [editingExpectedVersion, setEditingExpectedVersion] = useState<number>(1);
  const [editForm, setEditForm] = useState({
    name: "",
    arrivalAt: "",
    departureAt: "",
    stayDuration: "",
    notes: "",
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  const isClosed = bundle.trip.status === "closed";
  const canEdit = Boolean(activeMember) && !isClosed;

  async function refreshLatestBundle() {
    const res = await fetch(`/api/trips/${bundle.trip.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const latest = (await res.json()) as TripBundle;
      onUpdate(latest);
      if (editingStopId) {
        const refreshedStop = latest.stops.find((s) => s.id === editingStopId);
        if (refreshedStop) {
          setEditingExpectedVersion(refreshedStop.version ?? 1);
        }
      }
    }
  }

  async function handleInsertStop(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember) return onRequireAuth();
    if (!newStopName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const insertAtPosition =
        insertingAfterIndex !== null
          ? insertingAfterIndex + 1
          : bundle.stops.length;

      const res = await fetch(`/api/trips/${bundle.trip.id}/stops`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newStopName.trim(),
          insertAtPosition,
          stayDuration: newStayDuration.trim(),
          notes: newNotes.trim(),
          ...(newMode ? { modeFromPrev: newMode } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add stop");
      onUpdate(data);
      setNewStopName("");
      setNewStayDuration("");
      setNewNotes("");
      setNewMode("");
      setInsertingAfterIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add stop");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(stop: StopRecord) {
    setEditingStopId(stop.id);
    setEditingExpectedVersion(stop.version ?? 1);
    setEditForm({
      name: stop.name,
      arrivalAt: stop.arrivalAt,
      departureAt: stop.departureAt,
      stayDuration: stop.stayDuration,
      notes: stop.notes,
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember) return onRequireAuth();
    if (!editingStopId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/stops`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stopId: editingStopId,
          ...editForm,
          expectedVersion: editingExpectedVersion,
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
      if (!res.ok) throw new Error(data.error || "Failed to update stop");
      onUpdate(data);
      setEditingStopId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update stop");
    } finally {
      setBusy(false);
    }
  }

  async function handleReorder(index: number, direction: -1 | 1) {
    if (!activeMember) return onRequireAuth();
    const target = index + direction;
    if (target < 0 || target >= bundle.stops.length) return;
    const ids = bundle.stops.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/stops`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder",
          orderedStopIds: ids,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reorder stops");
      onUpdate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reorder stops");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStop(stopId: string) {
    if (!activeMember) return onRequireAuth();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/trips/${bundle.trip.id}/stops?stopId=${encodeURIComponent(
          stopId
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove stop");
      onUpdate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove stop");
    } finally {
      setBusy(false);
    }
  }

  async function handleModeChange(legId: string, mode: TravelMode) {
    if (!activeMember) return onRequireAuth();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/legs/${legId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update travel mode");
      onUpdate(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update travel mode"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Shared Multi-Stop Route
          </h2>
          <p className="text-sm text-slate-500">
            {bundle.stops.map((s) => s.name).join(" → ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                viewMode === "list"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                viewMode === "map"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Map
            </button>
          </div>

          {!isClosed &&
            (canEdit ? (
              <button
                type="button"
                onClick={() => setInsertingAfterIndex(bundle.stops.length - 1)}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" />
                Add Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireAuth}
                className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
              >
                Sign in to Edit Route
              </button>
            ))}
        </div>
      </div>

      {viewMode === "map" && (
        <RouteMap stops={bundle.stops} legs={bundle.legs} />
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {insertingAfterIndex !== null && (
        <form
          onSubmit={handleInsertStop}
          className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">
              {insertingAfterIndex < bundle.stops.length - 1
                ? `Insert stop after ${bundle.stops[insertingAfterIndex]?.name}`
                : "Add stop to route"}
            </h3>
            <button
              type="button"
              onClick={() => setInsertingAfterIndex(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Stop city / place (e.g. Ajmer)"
              value={newStopName}
              onChange={(e) => setNewStopName(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
            <input
              type="text"
              placeholder="Stay duration (e.g. 4 hours, 1 night)"
              value={newStayDuration}
              onChange={(e) => setNewStayDuration(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as TravelMode | "")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
            >
              <option value="">
                {insertingAfterIndex < bundle.stops.length - 1
                  ? "Inherit existing leg mode"
                  : "Default mode (Car / Cab)"}
              </option>
              {TRAVEL_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  Travel via {m.label}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            placeholder="Notes (places to visit, station info, etc.)"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Stop"}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        {bundle.stops.map((stop, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === bundle.stops.length - 1;
          const nextStop = !isLast ? bundle.stops[idx + 1] : null;
          const leg = nextStop
            ? bundle.legs.find(
                (l) => l.fromStopId === stop.id && l.toStopId === nextStop.id
              )
            : null;
          const modeMeta = leg ? getModeMeta(leg.mode) : null;
          const ModeIcon = modeMeta?.icon ?? Car;

          return (
            <div key={stop.id} className="space-y-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300">
                {editingStopId === stop.id ? (
                  <form onSubmit={handleSaveEdit} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm({ ...editForm, name: e.target.value })
                        }
                        placeholder="Stop name"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={editForm.stayDuration}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            stayDuration: e.target.value,
                          })
                        }
                        placeholder="Duration of stay"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="datetime-local"
                        value={editForm.arrivalAt}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            arrivalAt: e.target.value,
                          })
                        }
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="datetime-local"
                        value={editForm.departureAt}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            departureAt: e.target.value,
                          })
                        }
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      value={editForm.notes}
                      onChange={(e) =>
                        setEditForm({ ...editForm, notes: e.target.value })
                      }
                      placeholder="Stop notes"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingStopId(null)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          isFirst
                            ? "bg-teal-600 text-white"
                            : isLast
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900">
                            {stop.name}
                          </h3>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            {isFirst
                              ? "Origin"
                              : isLast
                                ? "Destination"
                                : stop.stayDuration || "Stopover"}
                          </span>
                          {(isFirst || isLast) && stop.stayDuration && (
                            <span className="text-xs text-slate-400">
                              • {stop.stayDuration}
                            </span>
                          )}
                        </div>
                        {(stop.arrivalAt || stop.departureAt) && (
                          <p className="mt-1 text-xs text-slate-500">
                            {stop.arrivalAt && (
                              <span>
                                Arr: {stop.arrivalAt.replace("T", " ")}
                              </span>
                            )}
                            {stop.arrivalAt && stop.departureAt && " · "}
                            {stop.departureAt && (
                              <span>
                                Dep: {stop.departureAt.replace("T", " ")}
                              </span>
                            )}
                          </p>
                        )}
                        {stop.notes && (
                          <p className="mt-1.5 text-sm text-slate-600">
                            {stop.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1 self-end sm:self-start">
                        <button
                          type="button"
                          title="Move up"
                          disabled={isFirst || busy}
                          onClick={() => handleReorder(idx, -1)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Move down"
                          disabled={isLast || busy}
                          onClick={() => handleReorder(idx, 1)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Edit stop"
                          onClick={() => startEdit(stop)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {bundle.stops.length > 2 && (
                          <button
                            type="button"
                            title="Remove stop"
                            disabled={busy}
                            onClick={() => handleDeleteStop(stop.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {leg && nextStop && (
                <div className="ml-4 flex flex-wrap items-center justify-between gap-2 border-l-2 border-dashed border-slate-300 pl-6 py-1.5">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                      <ModeIcon className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-medium">
                      {stop.name} → {nextStop.name}
                    </span>
                    <select
                      aria-label={`Travel mode from ${stop.name} to ${nextStop.name}`}
                      disabled={!canEdit || busy}
                      value={leg.mode}
                      onChange={(e) =>
                        handleModeChange(leg.id, e.target.value as TravelMode)
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 outline-none focus:border-teal-500 disabled:opacity-60"
                    >
                      {TRAVEL_MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setInsertingAfterIndex(idx)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-teal-300 hover:text-teal-700"
                    >
                      <MapPin className="h-3 w-3" />
                      Insert stop here
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
