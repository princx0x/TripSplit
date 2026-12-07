import { NextResponse } from "next/server";
import { toggleSettlementPaid } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const bundle = await toggleSettlementPaid(id, {
      fromMemberId: body.fromMemberId,
      toMemberId: body.toMemberId,
      amountMinor: Number(body.amountMinor),
      isPaid: Boolean(body.isPaid),
      actorName: body.actorName || "Member",
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle settlement" },
      { status: 400 }
    );
  }
}
