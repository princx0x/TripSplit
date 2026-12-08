import { DbErrorCard } from "@/components/DbErrorCard";
import { HomeClient } from "@/components/HomeClient";
import { getAllSessionTripIds } from "@/lib/auth/session";
import { listTrips } from "@/lib/store/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const allowedTripIds = await getAllSessionTripIds();
    const trips = await listTrips(allowedTripIds);
    return <HomeClient initialTrips={trips} />;
  } catch (err) {
    console.error("[TripSplit HomePage SSR error]", err);
    return <DbErrorCard error={err} />;
  }
}
