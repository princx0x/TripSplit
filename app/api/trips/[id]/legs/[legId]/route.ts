import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getSessionMemberId } from "@/lib/auth/session";
import { updateLegMode } from "@/lib/store/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; legId: string }> }
) {
  try {
    const { id, legId } = await context.params;
    const body = await request.json();
    const actorMemberId = await getSessionMemberId(id);

    if (!body.mode) {
      return NextResponse.json(
        { error: "Travel mode is required." },
        { status: 400 }
      );
    }

    const bundle = await updateLegMode(id, legId, body.mode, actorMemberId);
    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to update leg");
  }
}
