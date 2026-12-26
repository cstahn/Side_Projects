/**
 * The right-hand buttons as ONE surface: which finger holds what. Pure, no page and no clock of its own, so every rule is a test (tests/thumbs.test.ts). touch.ts draws it and passes the fingers in.
 *
 *  TOGETHER   a thumb between GAS and DRIFT, or DRIFT and BRAKE, holds both. BRAKE and GAS never, FIRE and GAS never: the nearer one.
 *  ROLL       a thumb that comes from GAS keeps the gas while it is on FIRE and for a quarter of a second after it, and a turbo that burns goes on. The way back is no new press, so it is never half of a double tap.
 *             A finger that lands on FIRE gives no gas.
 *  SLIDE      onto GAS from another button: gas, and never a tap.
 *  TURBO      in its first quarter of a second a turbo press is GAS alone, also where the pad meets DRIFT: a thumb that taps twice lands a little beside itself.
 *  OTHER      in a wreck the big button is RESET, in a pile-up BOOM. The thumb nearly always lies on it, so it is deaf for half a second after the change. What was held stays gas, and a RESET that is still held when the car is back is gas at once.
 *  STAGE      when the page changes its size the buttons move and the finger does not: it keeps what it holds until it really moves.
 */
export type Hold = 'gas' | 'drift' | 'brake' | 'fire';
export interface Spot { x: number; y: number; r: number; /** It is there. */ use: boolean; /** Fingers on it. */ n: number }
/** What the thumbs do to the game. Times are those of the touch events in ms, 0 = none: that is no tap. */
export interface Hands { gas(down: boolean, t: number, slid: boolean): void; hold(id: 'drift' | 'brake', down: boolean): void; /** `again` = still held. */ fire(again: boolean): void; /** RESET or BOOM. */ big(): void; pedal(): string; /** The finger came down on, or left, this button. */ felt(id: Hold, down: boolean): void }
export const RULES = { /** Gas after FIRE. */ keep: 0.25, /** Turbo press alone. */ solo: 0.25, /** RESET and BOOM after the change. */ deaf: 0.5, /** FIRE again while held. */ again: 0.35 } as const;
/** From the lower outer corner: across, up, radius. In units (1 = 1 px on 844 x 390). */
export const PLACES: Record<Hold, readonly [number, number, number]> = { gas: [52, 53, 45], drift: [137, 41, 35], brake: [128, 112, 32], fire: [48, 146, 34] };

interface Finger { on: ReadonlySet<Hold>; x: number; y: number; /** It has been on GAS and may roll over FIRE. */ gas: boolean; solo: number; pin: 0 | 1 | 2 }
const ORDER: readonly Hold[] = ['gas', 'drift', 'brake', 'fire'], NONE: ReadonlySet<Hold> = new Set();
export class Thumbs {
  readonly pads: Record<Hold, Spot>; u = 1; /** What the game has been told about the gas. */ gasOn = false; /** The big button is RESET or BOOM. */ other = false; private F = new Map<number, Finger>(); private clock = 0; private tail = 0; private deaf = 0; private again = 0;
  constructor(private out: Hands) { this.pads = Object.fromEntries(ORDER.map((id) => [id, { x: 0, y: 0, r: 40, use: true, n: 0 }])) as Record<Hold, Spot>; }
  has(id: number): boolean { return this.F.has(id); }
  /** The buttons have moved under the fingers. */ moved(): void { for (const f of this.F.values()) f.pin = 1; }
  /** What lies under this point. `was` = what the finger holds: it stays when the finger only slid off the edge. */
  hit(x: number, y: number, was?: ReadonlySet<Hold>): ReadonlySet<Hold> {
    const s = new Set<Hold>(), P = this.pads, near = (id: Hold): number => Math.hypot(x - P[id].x, y - P[id].y) / P[id].r; let best: Hold | null = null, bd = 1e9;
    for (const id of ORDER) { const p = P[id]; if (!p.use) continue; const d = near(id); if ((d - 1) * p.r < 10 * this.u) s.add(id); if (d < bd) { bd = d; best = id; } }
    if (s.has('gas')) for (const id of ['brake', 'fire'] as const) if (s.has(id)) s.delete(near(id) < near('gas') ? 'gas' : id);
    if (!s.size && best && bd < 1.75) s.add(best);          // close enough counts
    return !s.size && was ? was : s;
  }
  down(id: number, x: number, y: number, t: number): boolean { const s = this.hit(x, y); if (!s.size) return false; const f: Finger = { on: NONE, x, y, gas: false, solo: 0, pin: 0 }; this.F.set(id, f); this.set(f, s, t, true); return true; }
  move(id: number, x: number, y: number, t: number): void {
    const f = this.F.get(id); if (!f) return; if (f.pin === 1) { f.pin = 2; f.x = x; f.y = y; return; } if (f.pin === 2) { if (Math.hypot(x - f.x, y - f.y) < 14 * this.u) return; f.pin = 0; } f.x = x; f.y = y; this.look(f, t);
  }
  /** `t` 0 = the phone took the finger away. */
  up(id: number, t: number): void { const f = this.F.get(id); if (!f) return; this.set(f, NONE, t, false); this.F.delete(id); }
  release(): void { this.F.clear(); this.tail = 0; for (const id of ORDER) { const p = this.pads[id]; if (!p.n) continue; p.n = 0; if (id === 'drift' || id === 'brake') this.out.hold(id, false); this.out.felt(id, false); } if (this.gasOn) { this.gasOn = false; this.out.gas(false, 0, false); } }
  /** The big button turns into RESET or BOOM, or back. */
  change(other: boolean): void { this.other = other; this.deaf = other ? RULES.deaf : 0; this.sync(0, true); }
  /** FIRE comes and goes. A thumb that rolled there lies on GAS again. */
  show(id: Hold, on: boolean): void { const p = this.pads[id]; if (p.use === on) return; p.use = on; if (!on) for (const f of this.F.values()) if (f.on.has(id)) { const s = new Set(f.on); s.delete(id); if (id === 'fire' && f.gas) s.add('gas'); this.set(f, s, 0, false); } }
  step(dt: number): void {
    this.clock += dt; if (this.deaf > 0) this.deaf -= dt; if (this.tail > 0 && (this.tail -= dt) <= 0) this.sync(0, false);
    for (const f of this.F.values()) if (f.solo && this.clock >= f.solo) { f.solo = 0; if (!f.pin) this.look(f, 0); }
    if (this.pads.fire.n > 0 && (this.again -= dt) <= 0) { this.again += RULES.again; this.out.fire(true); }
  }
  private look(f: Finger, t: number): void { let s = this.hit(f.x, f.y, f.on); if (f.solo && s.has('gas') && s.has('drift')) s = new Set<Hold>(['gas']); if (s.size === f.on.size && [...s].every((k) => f.on.has(k))) return; this.set(f, s, t, false); }
  private set(f: Finger, s: ReadonlySet<Hold>, t: number, landed: boolean): void {
    const had = f.on; if (s.has('gas')) f.gas = true; else if (!s.has('fire')) { if (f.gas && had.has('fire') && !s.size) this.tail = RULES.keep; f.gas = false; }
    f.on = s; if (this.count('gas', had, s) > 0 && this.other && this.deaf <= 0) this.out.big(); this.sync(t, !landed);
    if (landed && s.has('gas') && !this.other && this.out.pedal() === 'turbo') { f.solo = this.clock + RULES.solo; if (s.has('drift')) f.on = s = new Set<Hold>(['gas']); }
    for (const id of ['drift', 'brake'] as const) { const q = this.count(id, had, s); if (q) this.out.hold(id, q > 0); } if (this.count('fire', had, s) > 0) { this.again = RULES.again; this.out.fire(false); }
  }
  /** +1 = this button is held now, -1 = let go, 0 = no change. */
  private count(id: Hold, had: ReadonlySet<Hold>, s: ReadonlySet<Hold>): number { const a = had.has(id) ? 1 : 0, b = s.has(id) ? 1 : 0, p = this.pads[id], was = p.n > 0; if (a === b) return 0; p.n += b - a; if (was === p.n > 0) return 0; this.out.felt(id, !was); return was ? -1 : 1; }
  private sync(t: number, slid: boolean): void {
    const n = this.pads.gas.n > 0; let on = n; for (const f of this.F.values()) if (f.gas && f.on.has('fire')) on = true; if (n) this.tail = 0;
    const want = this.other ? this.gasOn && on : on || this.tail > 0; if (want === this.gasOn) return; this.gasOn = want; this.out.gas(want, t, slid);
  }
}
