import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getSessionMemberId } from "@/lib/auth/session";
import { updateMember } from "@/lib/store/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { id, memberId } = await context.params;
    const body = await request.json();
    const actorMemberId = await getSessionMemberId(id);

    const bundle = await updateMember(id, memberId, {
      role: body.role,
      leftAt: body.leftAt,
      joinedAt: body.joinedAt,
      upiId: body.upiId,
      actorMemberId,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to update member");
  }
}
