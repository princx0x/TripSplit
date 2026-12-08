import { NextResponse } from "next/server";
import { apiErrorResponse, getEffectiveActorMemberId } from "@/lib/auth/http";
import {
  addStop,
  deleteStop,
  reorderStops,
  updateStop,
} from "@/lib/store/db";
import {
  addStopSchema,
  reorderStopsSchema,
  updateStopSchema,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await request.json();
    const actorMemberId = await getEffectiveActorMemberId(id);

    if (raw && raw.action === "reorder") {
      const body = reorderStopsSchema.parse(raw);
      const bundle = await reorderStops(
        id,
        body.orderedStopIds,
        actorMemberId
      );
      return NextResponse.json(bundle);
    }

    const body = addStopSchema.parse(raw);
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
    const raw = await request.json();
    const body = updateStopSchema.parse(raw);
    const actorMemberId = await getEffectiveActorMemberId(id);

    const bundle = await updateStop(id, body.stopId, {
      name: body.name,
      arrivalAt: body.arrivalAt,
      departureAt: body.departureAt,
      stayDuration: body.stayDuration,
      notes: body.notes,
      expectedVersion: body.expectedVersion,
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
    const actorMemberId = await getEffectiveActorMemberId(id);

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
