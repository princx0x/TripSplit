import { NextResponse } from "next/server";
import { joinTrip } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { displayName, joinedAt } = body;

    if (!displayName || !displayName.trim()) {
      return NextResponse.json(
        { error: "Display name is required." },
        { status: 400 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const result = await joinTrip(id, {
      displayName,
      joinedAt: joinedAt || today,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to join trip" },
      { status: 400 }
    );
  }
}
