/**
 * When does the game slow down? Only here. Slow motion is a spice: it marks the hits you would want to see again and stays
 * away the rest of the time (one budget for all of them, plus a cool-down per kind).
 */
import type { Game, IFxSystem } from '../core/contracts';
import { PLAYER, type V3 } from '../core/types';
import type { TimeWarp } from './timewarp';

type Kind = 'wrecked' | 'bigwreck' | 'streak' | 'setpiece' | 'payback' | 'heavy' | 'inferno';
/** scale, seconds, ease out, own cool-down, rank (a higher rank may cut into the shared rest time). */
const RULES: Record<Kind, [number, number, number, number, number]> = {
  wrecked: [.26, .95, .55, 4, 3], bigwreck: [.34, .38, .32, 9, 1], streak: [.30, .55, .4, 10, 2], setpiece: [.27, .85, .55, 6, 3], payback: [.20, .60, .5, 3, 3], heavy: [.28, .70, .45, 8, 2], inferno: [.35, .50, .40, 20, 2],
};
export const REST = 5;      // real seconds between two ordinary slow-downs
export const SHARE = 0.16;  // never slower than normal for more than this part of the last minute

export class Drama {
  private last: Record<Kind, number> = { wrecked: -99, bigwreck: -99, streak: -99, setpiece: -99, payback: -99, heavy: -99, inferno: -99 }; private any = -99; private used = 0; private paid = false; private off: (() => void)[] = [];
  constructor(private g: Game, private fx: IFxSystem, private warp: TimeWarp) {
    const e = g.events;
    this.off.push(
      e.on('wreck', (w) => {
        if (w.victim.id === PLAYER) { this.paid = false; if (this.ask('wrecked')) this.fx.impactFrame(.9); return; }
        if (w.by !== PLAYER || this.far(w.pos) > 70) return;
        if (w.victim.heavy) { if (this.ask('heavy')) this.fx.impactFrame(1); } else if (w.force >= 1.9 && this.ask('bigwreck')) this.fx.impactFrame(.75);
      }),
      e.on('streak', (s) => { if (s.count >= 3 && this.ask('streak')) this.fx.impactFrame(.8); }),
      e.on('setPieceLanded', (s) => { if (this.far(s.pos) < 95 && this.ask('setpiece')) this.fx.impactFrame(1); }),
      e.on('explosion', (x) => { const m = this.g.modes?.view?.mode; if (x.instigator !== PLAYER || m === 'race' || m === 'pileup' || x.kind === 'crash' || (x.size ? x.size !== 'XL' : x.radius <= 15) || this.far(x.pos) > 70) return; this.ask('inferno'); }),   // the biggest there is, and you lit it. Never in a race, where the next corner waits, and Crash Mode has a director of its own
      e.on('impact', (i) => { const me = i.a.id === PLAYER ? i.a : i.b?.id === PLAYER ? i.b : null; if (!me || !me.wrecked || this.paid || !i.b || i.speed < 3) return; this.paid = true; if (this.ask('payback')) this.fx.impactFrame(1); }),   // first touch while you steer your own wreck
      e.on('playerReset', () => { this.paid = false; this.warp.cancel(); }),
    );
  }
  private far(p: V3): number { const c = this.g.gfx.camera.position; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); }
  /** May this moment slow time? If so, do it. */
  ask(k: Kind): boolean {
    const now = this.g.time.real, [scale, sec, ease, cool, rank] = RULES[k]; if (now - this.last[k] < cool || (rank < 3 && now - this.any < REST) || (rank < 3 && this.used > 60 * SHARE)) return false;
    this.last[k] = this.any = now; this.warp.request(scale, sec, ease); return true;
  }
  update(realDt: number): void { this.used = Math.max(0, this.used + (this.warp.scale < .95 ? realDt : 0) - this.used * realDt / 60); }
  reset(): void { for (const k of Object.keys(this.last) as Kind[]) this.last[k] = -99; this.any = -99; this.used = 0; this.paid = false; }
  dispose(): void { this.off.forEach((f) => f()); }
}
