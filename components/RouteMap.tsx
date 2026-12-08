"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { TravelMode } from "@/lib/money";
import type { LegRecord, StopRecord } from "@/lib/store/types";

const MODE_STYLE: Record<
  TravelMode,
  { color: string; emoji: string; label: string; dashArray?: string }
> = {
  train: { color: "#4f46e5", emoji: "🚆", label: "Train" },
  car: { color: "#0d9488", emoji: "🚗", label: "Car / Cab" },
  bus: { color: "#f59e0b", emoji: "🚌", label: "Bus" },
  flight: {
    color: "#0284c7",
    emoji: "✈️",
    label: "Flight",
    dashArray: "8, 6",
  },
  bike: { color: "#10b981", emoji: "🛵", label: "Bike / Scooter" },
  walking: {
    color: "#64748b",
    emoji: "🚶",
    label: "Walking",
    dashArray: "4, 6",
  },
};

interface RouteMapProps {
  stops: StopRecord[];
  legs: LegRecord[];
}

export default function RouteMap({ stops, legs }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const geocodedStops = useMemo(
    () =>
      stops.filter(
        (s): s is StopRecord & { lat: number; lng: number } =>
          typeof s.lat === "number" &&
          Number.isFinite(s.lat) &&
          typeof s.lng === "number" &&
          Number.isFinite(s.lng)
      ),
    [stops]
  );

  const missingStops = useMemo(
    () =>
      stops.filter(
        (s) =>
          typeof s.lat !== "number" ||
          !Number.isFinite(s.lat) ||
          typeof s.lng !== "number" ||
          !Number.isFinite(s.lng)
      ),
    [stops]
  );

  useEffect(() => {
    if (!containerRef.current || geocodedStops.length === 0) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const first = geocodedStops[0];
    const map = L.map(containerRef.current, {
      center: [first.lat, first.lng],
      zoom: 6,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const stopById = new Map(stops.map((s) => [s.id, s]));
    const boundsPoints: L.LatLngExpression[] = [];

    // Draw legs first so markers sit on top
    for (const leg of legs) {
      const from = stopById.get(leg.fromStopId);
      const to = stopById.get(leg.toStopId);
      if (
        !from ||
        !to ||
        typeof from.lat !== "number" ||
        typeof from.lng !== "number" ||
        typeof to.lat !== "number" ||
        typeof to.lng !== "number"
      ) {
        continue;
      }

      const style = MODE_STYLE[leg.mode] ?? MODE_STYLE.car;
      const latlngs: L.LatLngExpression[] = [
        [from.lat, from.lng],
        [to.lat, to.lng],
      ];

      L.polyline(latlngs, {
        color: style.color,
        weight: 4,
        opacity: 0.9,
        dashArray: style.dashArray,
      })
        .bindPopup(`${from.name} → ${to.name} (${style.label})`)
        .addTo(map);

      const midLat = (from.lat + to.lat) / 2;
      const midLng = (from.lng + to.lng) / 2;
      const midIcon = L.divIcon({
        className: "",
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#ffffff;border:2px solid ${style.color};display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 2px 6px rgba(15,23,42,0.18);">${style.emoji}</div>`,
      });
      L.marker([midLat, midLng], { icon: midIcon })
        .bindTooltip(`${from.name} → ${to.name}: ${style.label}`)
        .addTo(map);
    }

    // Draw numbered stop markers
    stops.forEach((stop, index) => {
      if (
        typeof stop.lat !== "number" ||
        !Number.isFinite(stop.lat) ||
        typeof stop.lng !== "number" ||
        !Number.isFinite(stop.lng)
      ) {
        return;
      }

      const isFirst = index === 0;
      const isLast = index === stops.length - 1;
      const bg = isFirst ? "#0d9488" : isLast ? "#4f46e5" : "#0f172a";

      const markerIcon = L.divIcon({
        className: "",
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: `<div style="width:30px;height:30px;border-radius:9999px;background:${bg};color:#ffffff;border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 2px 8px rgba(15,23,42,0.28);">${
          index + 1
        }</div>`,
      });

      const marker = L.marker([stop.lat, stop.lng], { icon: markerIcon });
      marker
        .bindPopup(
          `<div style="font-size:12px;"><strong>#${index + 1} ${
            stop.name
          }</strong><br/>${stop.stayDuration || "Stop"}${
            stop.notes ? `<br/><span style="color:#475569">${stop.notes}</span>` : ""
          }</div>`
        )
        .addTo(map);

      boundsPoints.push([stop.lat, stop.lng]);
    });

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 10);
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40] });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [stops, legs, geocodedStops]);

  if (geocodedStops.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
        <h3 className="font-semibold text-slate-900">
          Map Coordinates Unavailable — Route List Fallback
        </h3>
        <p className="text-xs text-slate-500">
          Stops could not be geocoded right now (OpenStreetMap Nominatim may be
          unavailable or stop names were ambiguous). Your route remains intact:
        </p>
        <ol className="space-y-2 text-sm">
          {stops.map((s, idx) => {
            const next = stops[idx + 1];
            const leg = next
              ? legs.find((l) => l.fromStopId === s.id && l.toStopId === next.id)
              : null;
            const style = leg ? MODE_STYLE[leg.mode] : null;
            return (
              <li
                key={s.id}
                className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-bold text-slate-700">#{idx + 1}</span>
                <span className="font-semibold text-slate-900">{s.name}</span>
                {style && (
                  <span className="rounded-full bg-white px-2 py-0.5 border border-slate-200 text-slate-600">
                    {style.emoji} Next via {style.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">
          Interactive Route Map ({geocodedStops.length}/{stops.length} stops
          mapped)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(MODE_STYLE).map(([mode, meta]) => (
            <span
              key={mode}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              {meta.emoji} {meta.label}
            </span>
          ))}
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-[380px] w-full overflow-hidden rounded-xl border border-slate-200 z-0"
      />

      {missingStops.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
          Coordinates missing for:{" "}
          <strong>{missingStops.map((s) => s.name).join(", ")}</strong>. Edit
          the stop name with a clearer city/region name to re-geocode.
        </div>
      )}
    </div>
  );
}
