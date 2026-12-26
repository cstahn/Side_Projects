/**
 * Which taps count after a screen has changed.
 *   Out of the driving view (pause): every tap that BEGINS after the screen opened, at once. A thumb that was already down does nothing when it lifts.
 *   From one screen to the next, and to the results: in the first quarter of a second a tap in the same place as the one before is ignored, because the
 *   second half of a double tap (or a thumb that still hammers BOOST) would press whatever the new screen has there. A tap anywhere else is meant: it counts.
 * Times are milliseconds on the page clock (performance.now, event.timeStamp).
 */
export const GUARD = 250;
export class Taps {
  private down = -Infinity; private from = -Infinity; private open = -Infinity; private x = 0; private y = 0; private again = false;
  /** A finger or mouse button went down. */ press(t: number, x = 0, y = 0): void { this.again = t - this.down < 600 && Math.hypot(x - this.x, y - this.y) < 60; this.down = t; this.x = x; this.y = y; }
  /** A screen appeared. */ opened(t: number, guard: boolean): void { this.open = t; this.from = guard ? t + GUARD : t; }
  /** Does the click that belongs to the last press count? */ get counts(): boolean { return this.down >= this.open && (this.down >= this.from || !this.again); }
}
