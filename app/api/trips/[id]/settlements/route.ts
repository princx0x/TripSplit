import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getSessionMemberId } from "@/lib/auth/session";
import { toggleSettlementPaid } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const actorMemberId = await getSessionMemberId(id);

    const bundle = await toggleSettlementPaid(id, {
      fromMemberId: body.fromMemberId,
      toMemberId: body.toMemberId,
      amountMinor: Number(body.amountMinor),
      isPaid: Boolean(body.isPaid),
      actorMemberId,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to toggle settlement");
  }
}
