import { NextResponse } from "next/server";
import { updateMember } from "@/lib/store/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const { id, memberId } = await context.params;
    const body = await request.json();

    const bundle = await updateMember(id, memberId, {
      role: body.role,
      leftAt: body.leftAt,
      joinedAt: body.joinedAt,
      actorName: body.actorName || "Admin",
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update member" },
      { status: 400 }
    );
  }
}
