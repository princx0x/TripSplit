"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Compass, Eye, EyeOff, Lock, Users } from "lucide-react";
import type { TripBundle } from "@/lib/store/types";

export default function JoinTripPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = params.code;

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [upiId, setUpiId] = useState("");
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
    if (!bundle || !displayName.trim() || password.length < 4) {
      setError("Enter your name and a password of at least 4 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          password,
          upiId: upiId.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to join trip");
      router.push(`/trip/${bundle.trip.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join trip");
      setBusy(false);
    }
  }

  const isClosed = bundle?.trip.status === "closed";

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-teal-50/50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-md space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Join TripSplit</h1>
            <p className="text-xs text-slate-500">
              Invite code:{" "}
              <span className="font-mono font-semibold text-slate-800">
                {code}
              </span>
            </p>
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

            {isClosed ? (
              <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-semibold">This trip is closed.</p>
                <p className="text-xs">
                  New members cannot join a closed trip. Ask a Trip Admin to
                  reopen it, or open the trip in read-only mode to view the
                  final settlement.
                </p>
                <div className="flex gap-2">
                  <Link
                    href={`/trip/${bundle.trip.id}`}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                  >
                    View Trip Summary
                  </Link>
                  <Link
                    href="/"
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Home
                  </Link>
                </div>
              </div>
            ) : (
              <>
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
                      maxLength={80}
                      placeholder="e.g. Neha (or your existing name to sign in)"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Personal Password (min 4 chars — protects your expenses)
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type={showPass ? "text" : "password"}
                        required
                        minLength={4}
                        placeholder="Choose or enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-9 text-sm outline-none focus:border-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                      >
                        {showPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      UPI ID (optional — for receiving settlements)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      placeholder="e.g. neha@okaxis"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
                    />
                  </div>

                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    Your join date is recorded automatically by the server in
                    the trip timezone so you aren&apos;t charged for earlier
                    expenses.
                  </p>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
                  >
                    {busy ? "Joining..." : "Join Trip & Sign In"}
                  </button>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
