let lastNominatimCallAt = 0;

/**
 * Geocodes a stop name via OpenStreetMap Nominatim (free, no API key).
 * Enforces max 1 request/sec and a 3-second timeout.
 * Returns null on any error so core route saving never fails.
 */
export async function geocodeStopName(
  name: string
): Promise<{ lat: number; lng: number } | null> {
  const query = name.trim();
  if (!query) return null;

  try {
    const now = Date.now();
    const waitMs = Math.max(0, 1000 - (now - lastNominatimCallAt));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastNominatimCallAt = Date.now();

    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "TripSplit-Hackathon/1.0 (https://github.com/princx0x/TripSplit)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    if (!Array.isArray(data) || data.length === 0) return null;

    const lat = Number(data[0].lat);
    const lng = Number(data[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}
