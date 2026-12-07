import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getSessionMemberId } from "@/lib/auth/session";
import { DEMO_TRIP_ID } from "@/lib/store/constants";
import {
  getTripBundleByIdOrCode,
  resetDemoTrip,
  updateTripStatus,
} from "@/lib/store/db";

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
    const authMemberId = await getSessionMemberId(base.trip.id);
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
    const authMemberId = await getSessionMemberId(id);

    if (body.action === "reset_demo" && id === DEMO_TRIP_ID) {
      const bundle = await resetDemoTrip(authMemberId);
      return NextResponse.json(bundle);
    }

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
