/** An AudioParam that is only touched when the target really moves, so 60 updates a second stay cheap and click-free. */
export class Dial {
  private last: number;
  constructor(readonly p: AudioParam, v?: number, private eps = 0.004) { if (v !== undefined) p.value = v; this.last = p.value; }
  /** Glide to v with time constant tc. */
  to(v: number, now: number, tc = 0.03): void {
    if (!Number.isFinite(v)) return;
    if (Math.abs(v - this.last) <= this.eps * Math.max(this.eps, Math.abs(this.last)) && !(v === 0 && this.last !== 0)) return;
    this.last = v; this.p.setTargetAtTime(v, now, tc);
  }
  get target(): number { return this.last; }
}
