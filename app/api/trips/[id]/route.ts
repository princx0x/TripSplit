import { NextResponse } from "next/server";
import {
  getTripBundleByIdOrCode,
  resetDemoTrip,
  updateTripStatus,
} from "@/lib/store/db";
import { DEMO_TRIP_ID } from "@/lib/store/seed";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const bundle = await getTripBundleByIdOrCode(id);
    if (!bundle) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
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

    if (body.action === "reset_demo" && id === DEMO_TRIP_ID) {
      const bundle = await resetDemoTrip();
      return NextResponse.json(bundle);
    }

    if (body.status === "active" || body.status === "closed") {
      const bundle = await updateTripStatus(
        id,
        body.status,
        body.actorName || "Admin"
      );
      return NextResponse.json(bundle);
    }

    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update trip" },
      { status: 400 }
    );
  }
}
