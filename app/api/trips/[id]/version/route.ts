import { NextResponse } from "next/server";
import { getTripVersionByIdOrCode } from "@/lib/store/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const info = await getTripVersionByIdOrCode(id);
    if (!info) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }
    return NextResponse.json({ version: info.version });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch version" },
      { status: 500 }
    );
  }
}
