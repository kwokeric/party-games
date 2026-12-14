// Laying out the reveal's guess pins along one horizontal axis. Each pin
// sits at its guess's x, so pins for close guesses would overlap; those
// drop to a lower row instead (a longer stem, same x).

export type PinSpot = { x: number; row: number };

/**
 * A row for each pin, given each pin's x in px: the first row where it
 * clears the last pin placed in that row by `minGap`. Keeps the input
 * order. Returns the spots and the number of rows used (at least 1).
 */
export function stackPins(xs: number[], minGap: number): { spots: PinSpot[]; rows: number } {
  const order = xs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
  const rowEnds: number[] = [];
  const spots: PinSpot[] = new Array(xs.length);
  for (const { x, i } of order) {
    let row = rowEnds.findIndex((end) => x - end >= minGap);
    if (row === -1) {
      row = rowEnds.length;
      rowEnds.push(x);
    } else {
      rowEnds[row] = x;
    }
    spots[i] = { x, row };
  }
  return { spots, rows: Math.max(1, rowEnds.length) };
}
