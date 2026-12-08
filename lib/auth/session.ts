import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";

const COOKIE_NAME = "tripsplit_sessions";
const DATA_DIR = path.join(process.cwd(), "data");
const SECRET_FILE = path.join(DATA_DIR, ".auth-secret");

let cachedSecret: string | null = null;

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET;
  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET environment variable (at least 32 characters) is required in production."
    );
  }

  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (cachedSecret) return cachedSecret;

  try {
    const existing = fs.readFileSync(SECRET_FILE, "utf-8").trim();
    if (existing.length >= 32) {
      cachedSecret = existing;
      return existing;
    }
  } catch {
    // create dev-only local secret below
  }

  const generated = crypto.randomBytes(32).toString("hex");
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SECRET_FILE, generated, "utf-8");
  } catch {
    // fallback to in-memory secret in dev/test if read-only
  }
  cachedSecret = generated;
  return generated;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hexHash] = storedHash.split(":");
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

type SessionMap = Record<string, string>; // tripId -> memberId

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSessionCookie(sessions: SessionMap): string {
  const payloadB64 = Buffer.from(JSON.stringify(sessions), "utf-8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function decodeSessionCookie(raw?: string | null): SessionMap {
  if (!raw) return {};
  const parts = raw.split(".");
  if (parts.length !== 2) return {};
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return {};
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return {};

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as SessionMap;
  } catch {
    return {};
  }
}

export async function getAllSessionTripIds(): Promise<string[]> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  return Object.keys(decodeSessionCookie(raw));
}

export async function getSessionMemberId(
  tripId: string
): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  const map = decodeSessionCookie(raw);
  return map[tripId] ?? null;
}

export async function setSessionMemberId(
  tripId: string,
  memberId: string
): Promise<void> {
  const store = await cookies();
  const existing = decodeSessionCookie(store.get(COOKIE_NAME)?.value);
  const next: SessionMap = { ...existing, [tripId]: memberId };
  store.set(COOKIE_NAME, encodeSessionCookie(next), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

export async function clearSessionMemberId(tripId: string): Promise<void> {
  const store = await cookies();
  const existing = decodeSessionCookie(store.get(COOKIE_NAME)?.value);
  if (!(tripId in existing)) return;
  const next = { ...existing };
  delete next[tripId];
  store.set(COOKIE_NAME, encodeSessionCookie(next), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}
