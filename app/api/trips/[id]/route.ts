import { NextResponse } from "next/server";
import { apiErrorResponse, getEffectiveActorMemberId } from "@/lib/auth/http";
import {
  checkDemoResetRateLimit,
  markDemoResetCalled,
} from "@/lib/auth/rateLimit";
import { DEMO_TRIP_ID } from "@/lib/store/constants";
import {
  getTripBundleByIdOrCode,
  RateLimitError,
  resetDemoTrip,
  updateTripStatus,
} from "@/lib/store/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const base = await getTripBundleByIdOrCode(id);
    if (!base) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    const authMemberId = await getEffectiveActorMemberId(base.trip.id);
    const bundle = await getTripBundleByIdOrCode(base.trip.id, authMemberId);
    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load trip" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    if (
      body.action === "reset_demo" &&
      (id === DEMO_TRIP_ID || id === "demo")
    ) {
      const rl = checkDemoResetRateLimit();
      if (!rl.allowed) {
        throw new RateLimitError(
          `Demo reset is rate-limited. Please wait ${rl.retryAfterSec}s before resetting again.`,
          rl.retryAfterSec
        );
      }
      const authMemberId = await getEffectiveActorMemberId(DEMO_TRIP_ID);
      const bundle = await resetDemoTrip(authMemberId);
      markDemoResetCalled();
      return NextResponse.json(bundle);
    }

    const authMemberId = await getEffectiveActorMemberId(id);

    if (body.status === "active" || body.status === "closed") {
      const bundle = await updateTripStatus(id, body.status, authMemberId);
      return NextResponse.json(bundle);
    }

    return NextResponse.json(
      { error: "Invalid update payload." },
      { status: 400 }
    );
  } catch (err) {
    return apiErrorResponse(err, "Failed to update trip");
  }
}
