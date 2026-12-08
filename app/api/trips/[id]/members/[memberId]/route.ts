import { NextResponse } from "next/server";
import { apiErrorResponse, getEffectiveActorMemberId } from "@/lib/auth/http";
import { updateMember } from "@/lib/store/db";
import { updateMemberSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { id, memberId } = await context.params;
    const raw = await request.json();
    const body = updateMemberSchema.parse(raw);
    const actorMemberId = await getEffectiveActorMemberId(id);

    const bundle = await updateMember(id, memberId, {
      role: body.role,
      leftAt: body.leftAt,
      joinedAt: body.joinedAt,
      upiId: body.upiId,
      expectedVersion: body.expectedVersion,
      actorMemberId,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to update member");
  }
}
