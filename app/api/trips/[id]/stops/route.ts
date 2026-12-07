import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getSessionMemberId } from "@/lib/auth/session";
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
    const actorMemberId = await getSessionMemberId(id);

    if (body.action === "reorder" && Array.isArray(body.orderedStopIds)) {
      const bundle = await reorderStops(
        id,
        body.orderedStopIds,
        actorMemberId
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
      actorMemberId,
    });

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "Failed to update stops");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const actorMemberId = await getSessionMemberId(id);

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
      actorMemberId,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to update stop");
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
    const actorMemberId = await getSessionMemberId(id);

    if (!stopId) {
      return NextResponse.json(
        { error: "stopId query param is required." },
        { status: 400 }
      );
    }

    const bundle = await deleteStop(id, stopId, actorMemberId);
    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to delete stop");
  }
}
