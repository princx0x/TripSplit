import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { setSessionMemberId } from "@/lib/auth/session";
import { joinTrip } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { displayName, joinedAt, password, upiId } = body;

    if (!displayName || !displayName.trim()) {
      return NextResponse.json(
        { error: "Display name is required." },
        { status: 400 }
      );
    }
    if (!password || String(password).length < 4) {
      return NextResponse.json(
        { error: "Please choose a password (at least 4 characters)." },
        { status: 400 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const result = await joinTrip(id, {
      displayName,
      joinedAt: joinedAt || today,
      password: String(password),
      upiId,
    });

    await setSessionMemberId(result.bundle.trip.id, result.member.id);

    return NextResponse.json(result);
  } catch (err) {
    return apiErrorResponse(err, "Failed to join trip");
  }
}
