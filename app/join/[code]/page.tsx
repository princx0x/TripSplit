"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Compass, Users } from "lucide-react";
import type { TripBundle } from "@/lib/store/types";

export default function JoinTripPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = params.code;

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [joinedAt, setJoinedAt] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/trips/${encodeURIComponent(code)}`);
        if (!res.ok) {
          setError("Invalid or expired join code.");
        } else {
          const data = (await res.json()) as TripBundle;
          setBundle(data);
          setJoinedAt(data.trip.startDate);
        }
      } catch {
        setError("Failed to load trip details.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [code]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!bundle || !displayName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          joinedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to join trip");
      try {
        window.localStorage.setItem(
          `tripsplit-actor-${bundle.trip.id}`,
          data.member.id
        );
      } catch {
        // ignore
      }
      router.push(`/trip/${bundle.trip.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join trip");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Join TripSplit</h1>
            <p className="text-xs text-slate-500">Invite code: {code}</p>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Loading trip details...
          </p>
        ) : !bundle ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-rose-600">{error || "Trip not found."}</p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Back to Home
            </Link>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <h2 className="font-semibold text-slate-900">
                {bundle.trip.name}
              </h2>
              <p className="text-xs text-slate-600">
                Route: {bundle.stops.map((s) => s.name).join(" → ")}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Users className="h-3.5 w-3.5" />
                Current members:{" "}
                {bundle.members.map((m) => m.displayName).join(", ")}
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Your Display Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Neha"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Join Date (You won&apos;t be charged for expenses before this
                  date)
                </label>
                <input
                  type="date"
                  required
                  value={joinedAt}
                  onChange={(e) => setJoinedAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {busy ? "Joining..." : "Join Trip"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
