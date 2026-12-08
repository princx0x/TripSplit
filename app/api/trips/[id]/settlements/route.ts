import { NextResponse } from "next/server";
import { apiErrorResponse, getEffectiveActorMemberId } from "@/lib/auth/http";
import { toggleSettlementPaid } from "@/lib/store/db";
import { toggleSettlementSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await request.json();
    const body = toggleSettlementSchema.parse(raw);
    const actorMemberId = await getEffectiveActorMemberId(id);

    const bundle = await toggleSettlementPaid(id, {
      fromMemberId: body.fromMemberId,
      toMemberId: body.toMemberId,
      amountMinor: body.amountMinor,
      isPaid: body.isPaid,
      actorMemberId,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to toggle settlement");
  }
}
