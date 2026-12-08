"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Shield,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import type { MemberRole } from "@/lib/money";
import type { MemberRecord, TripBundle } from "@/lib/store/types";

interface MembersTabProps {
  bundle: TripBundle;
  activeMember: MemberRecord | null;
  onUpdate: (next: TripBundle) => void;
  onRequestSignIn: (memberId?: string) => void;
}

export function MembersTab({
  bundle,
  activeMember,
  onUpdate,
  onRequestSignIn,
}: MembersTabProps) {
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);
  const [joinedDates, setJoinedDates] = useState<Record<string, string>>({});
  const [leaveDates, setLeaveDates] = useState<Record<string, string>>({});
  const [upiInputs, setUpiInputs] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = activeMember?.role === "admin";
  const isClosed = bundle.trip.status === "closed";

  async function refreshLatestBundle() {
    const res = await fetch(`/api/trips/${bundle.trip.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      onUpdate((await res.json()) as TripBundle);
    }
  }

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/join/${bundle.trip.joinCode}`
      : `/join/${bundle.trip.joinCode}`;

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || newPassword.length < 4) {
      setError("Enter member name and password (at least 4 characters).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: newName.trim(),
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add member");
      onUpdate(data.bundle);
      setNewName("");
      setNewPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add member");
    } finally {
      setBusy(false);
    }
  }

  async function patchMember(
    member: MemberRecord,
    payload: Record<string, unknown>,
    fallbackMsg: string
  ) {
    if (!activeMember) return onRequestSignIn();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/trips/${bundle.trip.id}/members/${member.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            expectedVersion: member.version ?? 1,
          }),
        }
      );
      const data = await res.json();
      if (res.status === 409) {
        await refreshLatestBundle();
        setError(
          data.error ||
            "Someone else just changed this. We've refreshed it so you can review and retry."
        );
        return;
      }
      if (!res.ok) throw new Error(data.error || fallbackMsg);
      onUpdate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkLeft(member: MemberRecord, leftAt: string | null) {
    await patchMember(member, { leftAt }, "Failed to update member");
  }

  async function handleUpdateJoinedAt(member: MemberRecord, joinedAt: string) {
    await patchMember(member, { joinedAt }, "Failed to update join date");
  }

  async function handleRoleChange(member: MemberRecord, role: MemberRole) {
    await patchMember(member, { role }, "Failed to update role");
  }

  async function handleSaveUpi(member: MemberRecord) {
    if (!activeMember) return onRequestSignIn(member.id);
    const val = (upiInputs[member.id] ?? member.upiId ?? "").trim();
    await patchMember(member, { upiId: val || null }, "Failed to save UPI ID");
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Invite &amp; Collaborate
            </h2>
            <p className="text-sm text-slate-500">
              Share join code{" "}
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-800">
                {bundle.trip.joinCode}
              </span>{" "}
              or invite link so friends can join mid-trip with their own
              password.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Copied Link!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Invite Link
              </>
            )}
          </button>
        </div>

        {!isClosed && (
          <form
            onSubmit={handleAddMember}
            className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3"
          >
            <input
              type="text"
              required
              maxLength={80}
              placeholder="New member name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
            <div className="relative">
              <input
                type={showNewPass ? "text" : "password"}
                required
                minLength={4}
                placeholder="Password (min 4 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2 pl-3 pr-9 text-sm outline-none focus:border-teal-500"
              />
              <button
                type="button"
                onClick={() => setShowNewPass((v) => !v)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showNewPass ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              Join &amp; Sign In
            </button>
          </form>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-teal-600" />
          <h3 className="font-semibold text-slate-900">
            Group Members ({bundle.members.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {bundle.members.map((m) => {
            const isActiveUser = m.id === activeMember?.id;
            const leaveInput = leaveDates[m.id] ?? bundle.trip.endDate;
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {m.displayName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        m.role === "admin"
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {m.role === "admin" && <Shield className="h-3 w-3" />}
                      {m.role === "admin" ? "Trip Admin" : "Member"}
                    </span>
                    {isActiveUser && (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                        Signed in
                      </span>
                    )}
                    {m.leftAt && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Left on {m.leftAt}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Joined: {m.joinedAt}
                    {m.leftAt ? ` · Left: ${m.leftAt}` : " · Active"}
                    {m.upiId ? ` · UPI: ${m.upiId}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(isActiveUser || isAdmin) && !isClosed && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        placeholder="UPI ID (name@upi)"
                        value={upiInputs[m.id] ?? m.upiId ?? ""}
                        onChange={(e) =>
                          setUpiInputs((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        className="w-40 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono outline-none focus:border-teal-500"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveUpi(m)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Save UPI
                      </button>
                    </div>
                  )}

                  {!isActiveUser && (
                    <button
                      type="button"
                      onClick={() => onRequestSignIn(m.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3 w-3 text-indigo-600" />
                      Sign in as {m.displayName}
                    </button>
                  )}

                  {isAdmin && !isClosed && (
                    <>
                      <div
                        className="flex items-center gap-1"
                        title="Admin: adjust join date to simulate late joiners or fix history"
                      >
                        <span className="text-[11px] font-medium text-slate-500">
                          Joined:
                        </span>
                        <input
                          type="date"
                          aria-label={`Join date for ${m.displayName}`}
                          value={joinedDates[m.id] ?? m.joinedAt}
                          onChange={(e) =>
                            setJoinedDates((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleUpdateJoinedAt(
                              m,
                              joinedDates[m.id] ?? m.joinedAt
                            )
                          }
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          Set Join
                        </button>
                      </div>

                      <select
                        aria-label={`Role for ${m.displayName}`}
                        value={m.role}
                        disabled={busy}
                        onChange={(e) =>
                          handleRoleChange(m, e.target.value as MemberRole)
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                      >
                        <option value="admin">Admin</option>
                        <option value="member">Member</option>
                      </select>

                      {m.leftAt ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleMarkLeft(m, null)}
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          Reactivate
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <input
                            type="date"
                            value={leaveInput}
                            onChange={(e) =>
                              setLeaveDates((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleMarkLeft(m, leaveInput)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Mark Left
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-indigo-600" />
          <h3 className="font-semibold text-slate-900">Activity Log</h3>
        </div>
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {bundle.activityLog.map((act) => (
            <div
              key={act.id}
              className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold text-slate-800">
                  {act.actorName}
                </span>{" "}
                <span className="text-slate-600">{act.detail}</span>
              </div>
              <span className="shrink-0 text-[11px] text-slate-400">
                {act.createdAt.slice(0, 10)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
