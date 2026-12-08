import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { setSessionMemberId } from "@/lib/auth/session";
import { joinTrip } from "@/lib/store/db";
import { joinTripSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await request.json();
    const body = joinTripSchema.parse(raw);

    const result = await joinTrip(id, {
      displayName: body.displayName,
      password: body.password,
      upiId: body.upiId ?? null,
    });

    await setSessionMemberId(result.bundle.trip.id, result.member.id);

    return NextResponse.json(result);
  } catch (err) {
    return apiErrorResponse(err, "Failed to join trip");
  }
}
