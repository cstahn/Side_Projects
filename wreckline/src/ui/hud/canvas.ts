/** A canvas that knows its CSS size and pixel ratio. Setting width/height clears it, so that only happens in resize(). */
export class Surface {
  readonly c: HTMLCanvasElement; readonly x: CanvasRenderingContext2D;
  /** CSS pixels */ w = 0; h = 0; k = 1;
  constructor(cls: string) {
    this.c = document.createElement('canvas'); this.c.className = cls;
    this.x = this.c.getContext('2d')!;
  }
  /** Returns true when the backing store changed. */
  fit(w: number, h: number, maxRatio = 2): boolean {
    const k = Math.min(maxRatio, window.devicePixelRatio || 1), pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    if (pw === this.c.width && ph === this.c.height && this.w === w) return false;
    this.c.width = pw; this.c.height = ph; this.w = w; this.h = h; this.k = k;
    return true;
  }
  begin(): CanvasRenderingContext2D { const x = this.x; x.setTransform(this.k, 0, 0, this.k, 0, 0); x.clearRect(0, 0, this.w, this.h); return x; }
}
export const TAU = Math.PI * 2;
export const deg = (d: number) => (d * Math.PI) / 180;
