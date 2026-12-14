import { describe, expect, it } from "vitest";
import { stackPins } from "./pins";

describe("stackPins", () => {
  it("keeps pins that are far apart in one row", () => {
    expect(stackPins([10, 50, 90], 24)).toEqual({
      spots: [
        { x: 10, row: 0 },
        { x: 50, row: 0 },
        { x: 90, row: 0 },
      ],
      rows: 1,
    });
  });

  it("drops a pin that would overlap to the next row, at the same x", () => {
    const { spots, rows } = stackPins([100, 110, 120], 24);
    expect(spots.map((s) => s.row)).toEqual([0, 1, 2]);
    expect(spots.map((s) => s.x)).toEqual([100, 110, 120]);
    expect(rows).toBe(3);
  });

  it("goes back to the first row once there's room", () => {
    const { spots, rows } = stackPins([100, 110, 130], 24);
    expect(spots.map((s) => s.row)).toEqual([0, 1, 0]);
    expect(rows).toBe(2);
  });

  it("works whatever order the pins come in", () => {
    const { spots } = stackPins([130, 100, 110], 24);
    expect(spots).toEqual([
      { x: 130, row: 0 },
      { x: 100, row: 0 },
      { x: 110, row: 1 },
    ]);
  });

  it("uses one row when there are no pins", () => {
    expect(stackPins([], 24)).toEqual({ spots: [], rows: 1 });
  });
});
