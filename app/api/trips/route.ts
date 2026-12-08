import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getAllSessionTripIds, setSessionMemberId } from "@/lib/auth/session";
import { createTrip, listTrips } from "@/lib/store/db";
import { createTripSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const allowedTripIds = await getAllSessionTripIds();
    const trips = await listTrips(allowedTripIds);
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
    const raw = await request.json();
    const body = createTripSchema.parse(raw);

    const { bundle, adminMemberId } = await createTrip({
      name: body.name,
      origin: body.origin,
      destination: body.destination,
      startDate: body.startDate,
      endDate: body.endDate,
      currency: body.currency,
      adminName: body.adminName,
      adminPassword: body.adminPassword,
      initialMode: body.initialMode,
    });

    await setSessionMemberId(bundle.trip.id, adminMemberId);

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "Failed to create trip");
  }
}
