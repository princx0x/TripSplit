import { NextResponse } from "next/server";
import {
  addStop,
  deleteStop,
  reorderStops,
  updateStop,
} from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    if (body.action === "reorder" && Array.isArray(body.orderedStopIds)) {
      const bundle = await reorderStops(
        id,
        body.orderedStopIds,
        body.actorName || "Member"
      );
      return NextResponse.json(bundle);
    }

    if (!body.name || !body.name.trim()) {
      return NextResponse.json(
        { error: "Stop name is required." },
        { status: 400 }
      );
    }

    const bundle = await addStop(id, {
      name: body.name,
      insertAtPosition: body.insertAtPosition,
      arrivalAt: body.arrivalAt,
      departureAt: body.departureAt,
      stayDuration: body.stayDuration,
      notes: body.notes,
      modeFromPrev: body.modeFromPrev,
      actorName: body.actorName || "Member",
    });

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update stops" },
      { status: 400 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (!body.stopId) {
      return NextResponse.json(
        { error: "stopId is required." },
        { status: 400 }
      );
    }

    const bundle = await updateStop(id, body.stopId, {
      name: body.name,
      arrivalAt: body.arrivalAt,
      departureAt: body.departureAt,
      stayDuration: body.stayDuration,
      notes: body.notes,
      actorName: body.actorName || "Member",
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update stop" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const stopId = searchParams.get("stopId");
    const actorName = searchParams.get("actorName") || "Member";

    if (!stopId) {
      return NextResponse.json(
        { error: "stopId query param is required." },
        { status: 400 }
      );
    }

    const bundle = await deleteStop(id, stopId, actorName);
    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete stop" },
      { status: 400 }
    );
  }
}
