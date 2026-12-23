import type { EventMap, V3 } from '../core/types';
import { Tint } from './gear';
import { Job, type Finish } from './job';
import { Route } from './road';

/** From here on street lamps are plainly lit (Sky.lamps): from sunset to sunrise, in a storm and in fog. */ const LAMPS_ON = 0.5;
const LIT = /lamp|light|neon|vending|phonebox|kiosk|shelter|shop_window/i;
interface Lamp { x: number; y: number; z: number; prop?: number; off?: boolean }
/** LIGHTS OUT: the city is condemned, the electricity bill is not. Knock out the street, lamp by lamp, until the whole grid gives up. */
export class LightsOut extends Job {
  readonly id = 'lightsout'; readonly title = 'Lights Out'; protected override readonly farewell = 'The grid breathes again.'; override readonly race = true;
  private r = new Route(); private n = 0; private look = 0; private marks: V3[] = [0, 1, 2].map(() => ({ x: 0, y: 0, z: 0 })); private shown = 0; private at: V3 = { x: 0, y: 0, z: 0 };
  private get lamps(): readonly Lamp[] { return ((this.g.gfx as any)?.lamps ?? []) as Lamp[]; }

  plan(force: boolean): boolean {
    if (((this.g.sky as { lamps?: number } | undefined)?.lamps ?? 1) < LAMPS_ON) return false; // by day the lamps are off and there is nothing to knock out, whoever asks
    const w = this.k.way(); if (!this.r.build(this.g, this.me.pos, w.x, w.z, 420, 'calm')) return false; const need = this.need(this.k.skill(this.id)); let have = 0;
    for (const l of this.lamps) { if (l.prop === undefined || l.off || this.near(l) > 420) continue; const d = this.r.project(this.g, l, this.near(l)); if (d > 25 && this.r.off(this.g, l, d) < 26) have++; }
    return have >= need + 4 || force;
  }
  /** Downtown the shop windows count too, and there are a lot of them. */ private need(s: number): number { const p = this.me?.pos; return 5 + Math.round(4 * s) + (p && this.g.world?.districtAt?.(p.x, p.z) === 'glasshouse' ? 4 : 0); }
  begin(): void { this.n = this.look = this.shown = 0; this.aimed = null; this.view.goal = this.need(this.skill); this.view.timeLeft = 30; this.view.hint = this.want(); this.mark(); }
  private want(): string { const left = Math.max(1, this.view.goal - this.n); return this.n ? `${left} to go. The grid is sweating.` : `Knock out ${left} street lamps.`; }
  step(dt: number): Finish | null {
    this.view.progress = Math.min(this.n, this.view.goal); if (this.n >= this.view.goal) return { won: true, text: 'LIGHTS OUT', sub: 'Meter reading: finally zero.', quality: 1 + this.view.timeLeft / 30, at: this.at };
    this.look -= dt; if (this.look <= 0) { this.look = 0.2; this.mark(); } this.view.hint = this.want(); return null;
  }
  /** The lamp the arrow points at: it stays the one until it is out or the car has passed it. */ private aimed: Lamp | null = null; private goal: V3 = { x: 0, y: 0, z: 0 };
  private aim(near: Lamp | null): void { const A = this.aimed, m = this.me.pos, w = this.k.way(); if (A && !A.off && (A.x - m.x) * w.x + (A.z - m.z) * w.z > -2 && this.near(A) < 150) return; const L = near ?? this.closest(); this.aimed = L; if (L) { this.goal = { x: L.x, y: this.g.world.groundY(L.x, L.z), z: L.z }; this.view.target = this.goal; } }
  /** None in front: then the nearest one, wherever it is. */
  private closest(): Lamp | null { let b: Lamp | null = null, bd = 1e9; for (const l of this.lamps) { if (l.prop === undefined || l.off) continue; const d = this.near(l); if (d < bd) { bd = d; b = l; } } return b; }
  /** The next few lamps in front of the car. */
  private mark(): void {
    const m = this.me, w = this.k.way(), D = [1e9, 1e9, 1e9], M = this.marks; let first: Lamp | null = null; for (const l of this.lamps) {
      if (l.prop === undefined || l.off) continue; const dx = l.x - m.pos.x, dz = l.z - m.pos.z, al = dx * w.x + dz * w.z; if (al < 6 || al > 130) continue; const d = al + Math.abs(dx * w.z - dz * w.x) * 2.5; let i = 0; while (i < 3 && d >= D[i]) i++; if (i > 2) continue; if (!i) first = l;
      const last = M[2]; for (let k = 2; k > i; k--) { D[k] = D[k - 1]; M[k] = M[k - 1]; } M[i] = last; D[i] = d; last.x = l.x; last.z = l.z; last.y = this.g.world.groundY(l.x, l.z);
    }
    this.shown = D.filter((d) => d < 1e9).length; this.aim(first);
  }
  override smash(e: EventMap['smash']): void { if (e.instigator !== 1 || !LIT.test(e.type)) return; this.n++; Object.assign(this.at, e.pos); this.g.fx?.burst('sparks', e.pos, { power: 1.4 }); this.look = 0; if (this.n < this.view.goal) this.g.audio?.play('zap', { pos: e.pos, rate: 0.9 + this.n * 0.05 }); }
  late(): Finish { return { won: false, text: 'STILL GLOWING', sub: this.n ? 'The bill will be itemised.' : 'The street thanks you for your service.' }; }
  override draw(): void { for (let i = 0; i < this.shown; i++) this.k.gear.beacon(this.marks[i], Tint.target, i ? 0.7 : 0.95, 'pin'); }
}

/** The finale of LIGHTS OUT: every lamp in town dies, stutters, and comes back. Runs after the sky has set its values, so it undoes itself. */
export class Blackout {
  private t = 99; start(): void { this.t = 0; } stop(): void { this.t = 99; }
  update(g: { gfx: any; settings?: any }, realDt: number): void {
    const f = g.gfx?.glow?.fixed?.mesh; if (this.t > 2.4) return; this.t += realDt; if (this.t > 2.4) { if (f) f.visible = true; return; }
    const t = this.t, flash = g.settings?.v?.flashes !== false, dead = t < 1.5; let k = dead ? 0.04 : flash ? (t < 1.64 ? 0.7 : t < 1.95 ? 0.12 : 1) : (t - 1.5) / 0.9; k = Math.min(1, k);
    const u = g.gfx?.uniforms?.uLampK; if (u) u.value = Math.min(u.value, 1) * k; if (f) f.visible = k > 0.3; const P = g.gfx?.post; if (P) P.fade = Math.max(P.fade, (1 - k) * 0.7); // signs and windows go dark with the lamps
  }
}
