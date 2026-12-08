import { NextResponse } from "next/server";
import { apiErrorResponse, getEffectiveActorMemberId } from "@/lib/auth/http";
import { updateLegMode } from "@/lib/store/db";
import { updateLegSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; legId: string }> }
) {
  try {
    const { id, legId } = await context.params;
    const raw = await request.json();
    const body = updateLegSchema.parse(raw);
    const actorMemberId = await getEffectiveActorMemberId(id);

    const bundle = await updateLegMode(id, legId, body.mode, actorMemberId);
    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to update leg");
  }
}
