import Link from "next/link";
import { DbErrorCard } from "@/components/DbErrorCard";
import { TripWorkspace } from "@/components/TripWorkspace";
import { getEffectiveActorMemberId } from "@/lib/auth/http";
import { getTripBundleByIdOrCode } from "@/lib/store/db";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  try {
    const { id } = await params;
    const base = await getTripBundleByIdOrCode(id);

    if (!base) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <h1 className="text-xl font-bold text-slate-900">Trip Not Found</h1>
            <p className="mt-2 text-sm text-slate-600">
              We couldn&apos;t find a trip matching &ldquo;{id}&rdquo;.
            </p>
            <Link
              href="/"
              className="mt-5 inline-block rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Back to Home
            </Link>
          </div>
        </div>
      );
    }

    const authMemberId = await getEffectiveActorMemberId(base.trip.id);
    const bundle = (await getTripBundleByIdOrCode(base.trip.id, authMemberId))!;

    return <TripWorkspace initialBundle={bundle} />;
  } catch (err) {
    console.error("[TripSplit TripPage SSR error]", err);
    return <DbErrorCard error={err} />;
  }
}
