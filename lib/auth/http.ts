import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSessionMemberId } from "@/lib/auth/session";
import { DEMO_TRIP_ID } from "@/lib/store/constants";
import {
  AuthError,
  ConflictError,
  PermissionError,
  RateLimitError,
} from "@/lib/store/db";
import { formatZodError } from "@/lib/validation";

export async function getEffectiveActorMemberId(
  tripId: string
): Promise<string | null> {
  const fromCookie = await getSessionMemberId(tripId);
  if (fromCookie) return fromCookie;
  if (tripId === DEMO_TRIP_ID) return "mem-aman";
  return null;
}

export function apiErrorResponse(err: unknown, fallback = "Request failed") {
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: formatZodError(err) },
      { status: 400 }
    );
  }
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof PermissionError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  if (err instanceof ConflictError) {
    return NextResponse.json({ error: err.message }, { status: 409 });
  }
  if (err instanceof RateLimitError) {
    return NextResponse.json(
      { error: err.message },
      {
        status: 429,
        headers: err.retryAfterSec
          ? { "Retry-After": String(err.retryAfterSec) }
          : undefined,
      }
    );
  }
  return NextResponse.json(
    { error: err instanceof Error ? err.message : fallback },
    { status: 400 }
  );
}
