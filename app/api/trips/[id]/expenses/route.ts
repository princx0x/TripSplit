import { NextResponse } from "next/server";
import { addExpense, deleteExpense } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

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
      actorName: body.actorName || "Member",
    });

    return NextResponse.json(bundle, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add expense" },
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
    const expenseId = searchParams.get("expenseId");
    const actorName = searchParams.get("actorName") || "Member";

    if (!expenseId) {
      return NextResponse.json(
        { error: "expenseId query param is required." },
        { status: 400 }
      );
    }

    const bundle = await deleteExpense(id, expenseId, actorName);
    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete expense" },
      { status: 400 }
    );
  }
}
