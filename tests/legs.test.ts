import { describe, expect, it } from "vitest";
import { rebuildLegs } from "@/lib/route/legs";
import type { LegRecord, StopRecord } from "@/lib/store/types";

const makeStop = (id: string, position: number, name = id): StopRecord => ({
  id,
  tripId: "t1",
  position,
  name,
  arrivalAt: "",
  departureAt: "",
  stayDuration: "",
  notes: "",
  version: 1,
});

describe("lib/route/legs rebuildLegs", () => {
  const baseStops = [
    makeStop("delhi", 0, "Delhi"),
    makeStop("jaipur", 1, "Jaipur"),
    makeStop("pushkar", 2, "Pushkar"),
  ];

  const baseLegs: LegRecord[] = [
    { id: "leg-dj", tripId: "t1", fromStopId: "delhi", toStopId: "jaipur", mode: "train" },
    { id: "leg-jp", tripId: "t1", fromStopId: "jaipur", toStopId: "pushkar", mode: "bus" },
  ];

  let seq = 0;
  const createId = () => `new-${++seq}`;

  it("inherits old A->B mode on both new legs when inserting in the middle and keeps untouched leg IDs", () => {
    const ajmer = makeStop("ajmer", 2, "Ajmer");
    const nextStops = [
      baseStops[0],
      baseStops[1],
      ajmer,
      { ...baseStops[2], position: 3 },
    ];

    const legs = rebuildLegs(baseLegs, nextStops, {
      tripId: "t1",
      insertedStopId: "ajmer",
      createId,
    });

    expect(legs[0]).toEqual(baseLegs[0]); // untouched Delhi->Jaipur keeps id & mode
    expect(legs[1]).toMatchObject({
      fromStopId: "jaipur",
      toStopId: "ajmer",
      mode: "bus",
    });
    expect(legs[2]).toMatchObject({
      fromStopId: "ajmer",
      toStopId: "pushkar",
      mode: "bus",
    });
  });

  it("allows explicit mode for the first new leg on mid-route insertion while keeping second leg inherited", () => {
    const ajmer = makeStop("ajmer", 2, "Ajmer");
    const nextStops = [
      baseStops[0],
      baseStops[1],
      ajmer,
      { ...baseStops[2], position: 3 },
    ];

    const legs = rebuildLegs(baseLegs, nextStops, {
      tripId: "t1",
      insertedStopId: "ajmer",
      explicitModeForInserted: "car",
      createId,
    });

    expect(legs[1].mode).toBe("car");
    expect(legs[2].mode).toBe("bus");
  });

  it("preserves existing leg IDs when inserting at the end", () => {
    const udaipur = makeStop("udaipur", 3, "Udaipur");
    const nextStops = [...baseStops, udaipur];

    const legs = rebuildLegs(baseLegs, nextStops, {
      tripId: "t1",
      insertedStopId: "udaipur",
      explicitModeForInserted: "flight",
      createId,
    });

    expect(legs[0]).toEqual(baseLegs[0]);
    expect(legs[1]).toEqual(baseLegs[1]);
    expect(legs[2]).toMatchObject({
      fromStopId: "pushkar",
      toStopId: "udaipur",
      mode: "flight",
    });
  });

  it("inherits A->X mode when deleting middle stop X between A and B", () => {
    const nextStops = [baseStops[0], { ...baseStops[2], position: 1 }];
    const legs = rebuildLegs(baseLegs, nextStops, {
      tripId: "t1",
      createId,
    });

    expect(legs).toHaveLength(1);
    expect(legs[0]).toMatchObject({
      fromStopId: "delhi",
      toStopId: "pushkar",
      mode: "train", // inherited from Delhi->Jaipur
    });
  });

  it("keeps untouched leg IDs when deleting the last stop", () => {
    const nextStops = [baseStops[0], baseStops[1]];
    const legs = rebuildLegs(baseLegs, nextStops, {
      tripId: "t1",
      createId,
    });

    expect(legs).toEqual([baseLegs[0]]);
  });

  it("preserves adjacent pairs and falls back to incoming destination mode on reorder", () => {
    // Reorder Delhi -> Pushkar -> Jaipur
    const nextStops = [
      baseStops[0],
      { ...baseStops[2], position: 1 },
      { ...baseStops[1], position: 2 },
    ];

    const legs = rebuildLegs(baseLegs, nextStops, {
      tripId: "t1",
      createId,
    });

    expect(legs[0]).toMatchObject({
      fromStopId: "delhi",
      toStopId: "pushkar",
      mode: "bus", // previously led into Pushkar
    });
    expect(legs[1]).toMatchObject({
      fromStopId: "pushkar",
      toStopId: "jaipur",
      mode: "train", // previously led into Jaipur
    });
  });
});
