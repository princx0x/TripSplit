import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { setSessionMemberId } from "@/lib/auth/session";
import { createTrip, listTrips } from "@/lib/store/db";

export async function GET() {
  try {
    const trips = await listTrips();
    return NextResponse.json({ trips });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list trips" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      name,
      origin,
      destination,
      startDate,
      endDate,
      currency,
      adminName,
      adminPassword,
      initialMode,
    } = body;

    if (
      !name ||
      !origin ||
      !destination ||
      !startDate ||
      !endDate ||
      !adminName ||
      !adminPassword
    ) {
      return NextResponse.json(
        { error: "All required trip fields including admin password must be provided." },
        { status: 400 }
      );
    }

    const { bundle, adminMemberId } = await createTrip({
      name,
      origin,
      destination,
      startDate,
      endDate,
      currency: currency || "INR",
      adminName,
      adminPassword,
      initialMode,
    });

    await setSessionMemberId(bundle.trip.id, adminMemberId);

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "Failed to create trip");
  }
}
