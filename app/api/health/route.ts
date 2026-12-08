import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/store/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await checkDbHealth();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Database health check failed",
      },
      { status: 503 }
    );
  }
}
