import { HomeClient } from "@/components/HomeClient";
import { getAllSessionTripIds } from "@/lib/auth/session";
import { listTrips } from "@/lib/store/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const allowedTripIds = await getAllSessionTripIds();
  const trips = await listTrips(allowedTripIds);
  return <HomeClient initialTrips={trips} />;
}
