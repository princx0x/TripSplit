import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import { getSessionMemberId } from "@/lib/auth/session";
import { addExpense, deleteExpense } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const actorMemberId = await getSessionMemberId(id);

    const bundle = await addExpense(id, {
      title: body.title,
      amountMinor: Number(body.amountMinor),
      category: body.category || "other",
      expenseDate: body.expenseDate,
      paidBy: body.paidBy,
      splitType: body.splitType || "equal",
      isFixedCost: Boolean(body.isFixedCost),
      selectedMemberIds: body.selectedMemberIds || [],
      overrideMemberIds: body.overrideMemberIds || [],
      exactAmountsMinor: body.exactAmountsMinor,
      actorMemberId,
    });

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "Failed to add expense");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const expenseId = searchParams.get("expenseId");
    const actorMemberId = await getSessionMemberId(id);

    if (!expenseId) {
      return NextResponse.json(
        { error: "expenseId query param is required." },
        { status: 400 }
      );
    }

    const bundle = await deleteExpense(id, expenseId, actorMemberId);
    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to delete expense");
  }
}
