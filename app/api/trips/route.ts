import { NextResponse } from "next/server";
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
      initialMode,
    } = body;

    if (!name || !origin || !destination || !startDate || !endDate || !adminName) {
      return NextResponse.json(
        { error: "All required trip fields must be provided." },
        { status: 400 }
      );
    }

    const bundle = await createTrip({
      name,
      origin,
      destination,
      startDate,
      endDate,
      currency: currency || "INR",
      adminName,
      initialMode,
    });

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create trip" },
      { status: 400 }
    );
  }
}
