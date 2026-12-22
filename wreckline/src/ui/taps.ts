/**
 * Which taps count after a screen has changed.
 *   Out of the driving view (pause): every tap that BEGINS after the screen opened, at once. A thumb that was already down does nothing when it lifts.
 *   From one screen to the next, and to the results: the first quarter of a second is ignored, because the second half of a double tap
 *   would press whatever the new screen has in the same place (QUIT on the pause screen, SETTINGS in the main menu).
 * Times are milliseconds on the page clock (performance.now, event.timeStamp).
 */
export const GUARD = 250;
export class Taps {
  private down = -Infinity; private from = -Infinity; private open = -Infinity;
  /** A finger or mouse button went down. */ press(t: number): void { this.down = t; }
  /** A screen appeared. */ opened(t: number, guard: boolean): void { this.open = t; this.from = guard ? t + GUARD : t; }
  /** Does the click that belongs to the last press count? */ get counts(): boolean { return this.down >= this.open && this.down >= this.from; }
}
