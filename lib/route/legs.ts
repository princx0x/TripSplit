import crypto from "node:crypto";
import type { TravelMode } from "@/lib/money";
import type { LegRecord, StopRecord } from "@/lib/store/types";

export interface RebuildLegsOptions {
  tripId: string;
  insertedStopId?: string;
  explicitModeForInserted?: TravelMode;
  createId?: () => string;
}

/**
 * Pure leg reconciliation when stops are inserted, deleted, or reordered.
 * - Untouched consecutive pairs keep their exact existing LegRecord id & mode.
 * - Inserting stop S between A and B inherits A->B's mode for both A->S and S->B
 *   (unless explicitModeForInserted is supplied for A->S).
 * - Deleting middle stop X between A and B inherits A->X's mode for A->B.
 * - Reordering keeps adjacent pairs and otherwise falls back to the mode that
 *   previously led into the destination stop, or "car".
 */
export function rebuildLegs(
  existingLegs: LegRecord[],
  orderedStops: StopRecord[],
  options: RebuildLegsOptions
): LegRecord[] {
  const makeId =
    options.createId ?? (() => `leg-${crypto.randomUUID().slice(0, 8)}`);

  const pairToLeg = new Map<string, LegRecord>();
  const legsByFrom = new Map<string, LegRecord[]>();
  const legByTo = new Map<string, LegRecord>();

  for (const leg of existingLegs) {
    pairToLeg.set(`${leg.fromStopId}->${leg.toStopId}`, leg);
    const list = legsByFrom.get(leg.fromStopId) ?? [];
    list.push(leg);
    legsByFrom.set(leg.fromStopId, list);
    legByTo.set(leg.toStopId, leg);
  }

  const orderedIds = new Set(orderedStops.map((s) => s.id));
  const result: LegRecord[] = [];

  // Pre-compute split mode when a single stop was inserted between A and B
  let insertedPrevStopId: string | null = null;
  let insertedNextStopId: string | null = null;
  let splitSourceMode: TravelMode | null = null;

  if (options.insertedStopId) {
    const idx = orderedStops.findIndex((s) => s.id === options.insertedStopId);
    if (idx > 0 && idx < orderedStops.length - 1) {
      insertedPrevStopId = orderedStops[idx - 1].id;
      insertedNextStopId = orderedStops[idx + 1].id;
      const oldSpanLeg = pairToLeg.get(
        `${insertedPrevStopId}->${insertedNextStopId}`
      );
      if (oldSpanLeg) {
        splitSourceMode = oldSpanLeg.mode;
      }
    }
  }

  for (let i = 0; i < orderedStops.length - 1; i++) {
    const from = orderedStops[i];
    const to = orderedStops[i + 1];

    // 1. Exact consecutive pair existed previously -> reuse id and mode
    const existing = pairToLeg.get(`${from.id}->${to.id}`);
    if (existing) {
      result.push(existing);
      continue;
    }

    // 2. Insertion between A and B: A->S and S->B
    if (options.insertedStopId) {
      if (to.id === options.insertedStopId) {
        const mode: TravelMode =
          options.explicitModeForInserted ?? splitSourceMode ?? "car";
        result.push({
          id: makeId(),
          tripId: options.tripId,
          fromStopId: from.id,
          toStopId: to.id,
          mode,
        });
        continue;
      }
      if (from.id === options.insertedStopId && to.id === insertedNextStopId) {
        const mode: TravelMode = splitSourceMode ?? "car";
        result.push({
          id: makeId(),
          tripId: options.tripId,
          fromStopId: from.id,
          toStopId: to.id,
          mode,
        });
        continue;
      }
    }

    // 3. Deletion of a middle stop X between A and B -> inherit A->X's mode
    const outgoingFromA = legsByFrom.get(from.id) ?? [];
    const deletedIntermediateLeg = outgoingFromA.find(
      (l) => !orderedIds.has(l.toStopId)
    );
    if (deletedIntermediateLeg) {
      result.push({
        id: makeId(),
        tripId: options.tripId,
        fromStopId: from.id,
        toStopId: to.id,
        mode: deletedIntermediateLeg.mode,
      });
      continue;
    }

    // 4. Reorder fallback: mode of the leg that previously led into destination `to`
    const incomingToB = legByTo.get(to.id);
    result.push({
      id: makeId(),
      tripId: options.tripId,
      fromStopId: from.id,
      toStopId: to.id,
      mode: incomingToB?.mode ?? "car",
    });
  }

  return result;
}
