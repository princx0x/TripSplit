import { NextResponse } from "next/server";
import { updateLegMode } from "@/lib/store/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; legId: string }> }
) {
  try {
    const { id, legId } = await context.params;
    const body = await request.json();

    if (!body.mode) {
      return NextResponse.json(
        { error: "Travel mode is required." },
        { status: 400 }
      );
    }

    const bundle = await updateLegMode(
      id,
      legId,
      body.mode,
      body.actorName || "Member"
    );

    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update leg" },
      { status: 400 }
    );
  }
}
