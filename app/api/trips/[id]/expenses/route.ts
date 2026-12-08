import { NextResponse } from "next/server";
import { apiErrorResponse, getEffectiveActorMemberId } from "@/lib/auth/http";
import { addExpense, deleteExpense, updateExpense } from "@/lib/store/db";
import { expenseBodySchema, updateExpenseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await request.json();
    const body = expenseBodySchema.parse(raw);
    const actorMemberId = await getEffectiveActorMemberId(id);

    const bundle = await addExpense(id, {
      title: body.title,
      amountMinor: body.amountMinor,
      category: body.category,
      expenseDate: body.expenseDate,
      paidBy: body.paidBy,
      splitType: body.splitType,
      isFixedCost: body.isFixedCost,
      selectedMemberIds: body.selectedMemberIds,
      overrideMemberIds: body.overrideMemberIds,
      exactAmountsMinor: body.exactAmountsMinor,
      splitWeights: body.splitWeights,
      actorMemberId,
    });

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err, "Failed to add expense");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await request.json();
    const body = updateExpenseSchema.parse(raw);
    const actorMemberId = await getEffectiveActorMemberId(id);

    const bundle = await updateExpense(id, body.expenseId, {
      title: body.title,
      amountMinor: body.amountMinor,
      category: body.category,
      expenseDate: body.expenseDate,
      paidBy: body.paidBy,
      splitType: body.splitType,
      isFixedCost: body.isFixedCost,
      selectedMemberIds: body.selectedMemberIds,
      overrideMemberIds: body.overrideMemberIds,
      exactAmountsMinor: body.exactAmountsMinor,
      splitWeights: body.splitWeights,
      expectedVersion: body.expectedVersion,
      actorMemberId,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return apiErrorResponse(err, "Failed to update expense");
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
    const actorMemberId = await getEffectiveActorMemberId(id);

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
