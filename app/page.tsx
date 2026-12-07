import { HomeClient } from "@/components/HomeClient";
import { listTrips } from "@/lib/store/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const trips = await listTrips();
  return <HomeClient initialTrips={trips} />;
}
