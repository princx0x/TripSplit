import { NextResponse } from "next/server";
import { AuthError, PermissionError } from "@/lib/store/db";

export function apiErrorResponse(err: unknown, fallback = "Request failed") {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof PermissionError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  return NextResponse.json(
    { error: err instanceof Error ? err.message : fallback },
    { status: 400 }
  );
}
