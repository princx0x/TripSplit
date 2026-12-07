import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/auth/http";
import {
  clearSessionMemberId,
  setSessionMemberId,
} from "@/lib/auth/session";
import { authenticateMember, getTripBundleByIdOrCode } from "@/lib/store/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { memberId, password } = body;

    if (!memberId || !password) {
      return NextResponse.json(
        { error: "Member and password are required." },
        { status: 400 }
      );
    }

    const result = await authenticateMember(id, memberId, password);
    await setSessionMemberId(result.bundle.trip.id, result.member.id);

    return NextResponse.json(result);
  } catch (err) {
    return apiErrorResponse(err, "Authentication failed");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const bundle = await getTripBundleByIdOrCode(id, null);
    if (!bundle) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    await clearSessionMemberId(bundle.trip.id);
    return NextResponse.json({ ...bundle, authenticatedMemberId: null });
  } catch (err) {
    return apiErrorResponse(err, "Sign out failed");
  }
}
