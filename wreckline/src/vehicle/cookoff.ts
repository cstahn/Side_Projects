/**
 * COOK-OFF: what burns goes up. Wrecked traffic and wrecked rivals, parked cars that were hit hard, the fuel tanker and the lorry with gas bottles.
 *
 * Always the same story, so that one learns to read it in the first minute: it burns, the flames grow, it hisses for the last half second, bang. The car hops, bonnet, door and two wheels fly, the rest is black.
 * When and in which order things go off is the conductor's business (world/chain.ts); a fuse here is one of its places that moves along with the wreck.
 * Never the player's own car, and nothing at all in Crash Mode: that has a fire of its own (modes/crash/show.ts).
 */
import type { ActorId, V3, Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import { clamp } from '../core/math';
import { sizeOf, type Conductor, type Slot } from '../world/chain';
import { PART, recordDent } from './damage';
import type { Car } from './sim';

export const COOK = {
  /** A wreck counts from this force on. */ force: 0.9, /** Chance of a fuse when it will be in the picture as it goes up, and when one is past it by then: together about 60 % of the hard ones, and more than half of the bangs are seen. */ seen: 1, past: 0.3, /** In a race nobody looks back. */ pastRace: 0.12, /** Asked so many seconds after the blow: only then the wreck is on its way. */ think: 0.12,
  /** Wrecks further away than this only burn: nobody would see it, and it would cost one of the fourteen. */ far: 120,
  fuse: [0.9, 1.8], parked: [0.7, 1.1], /** Fuses at a time, and cook-offs a minute. */ most: 4, minute: 14, radius: 7, power: 8.9 /* a giant falls from 9 on: a burnt car beside it is not enough */, /** Seconds of hissing before it goes. */ hiss: 0.5, /** What a blast lights beyond its own radius. */ jump: 4,
  tanker: { fuse: 1, radius: 16, power: 20 }, bottles: { from: 5, to: 7, radius: 4.5, power: 6, fuse: 0.8, beat: 0.34 },
  /** Parked cars: from this speed of the thing that hit them on they catch fire; below it the alarm goes, for so long. */ hard: 14, alarm: 6, /** Metres a second the wreck hops. */ hop: [3, 5],
} as const;
/** The lorry with gas bottles is an ordinary box truck in this colour (traffic/traffic.ts sends one now and then). */
export const BOTTLE_PAINT = 0xf0690f;
export const isBottles = (v: Vehicle): boolean => v.def.id === 'boxtruck' && v.paint === BOTTLE_PAINT;
export const isTanker = (v: Vehicle): boolean => v.def.id === 'tanker';

/** A parked car on its way through the air: one of the loose bodies of world/props.ts. */
export interface Loose { on: boolean; uid: number; p: V3; vel: V3; r: number; g: number; b: number; body: { linvel(): V3; setLinvel(v: V3, wake: boolean): void; setAngvel(v: V3, wake: boolean): void } }
interface Part { s: Slot; x: number; y: number; z: number }
interface Fuse { what: 'car' | 'tanker' | 'bottles' | 'parked'; v: Car | null; id: number; r: Loose | null; uid: number; parts: Part[]; by: ActorId; t: number; len: number; puff: number; hissed: boolean }
const Q: V3 = { x: 0, y: 0, z: 0 }, W: V3 = { x: 0, y: 0, z: 0 };
const at = (v: Vehicle, x: number, y: number, z: number, o: V3): V3 => { const r = v.right, u = v.up, f = v.fwd; o.x = v.pos.x + r.x * x + u.x * y - f.x * z; o.y = v.pos.y + r.y * x + u.y * y - f.y * z; o.z = v.pos.z + r.z * x + u.z * y - f.z * z; return o; };

export class Cookoff {
  readonly fuses: Fuse[] = []; private times: number[] = []; private burnt = new WeakMap<Vehicle, number>(); private hops: Fuse[] = []; private alarms: { r: Loose; uid: number; p: V3; t: number; /** Which of the two voices; both taken: only the lamps blink. */ voice: string }[] = []; /** Parked cars that lie about and have not burned yet. */ private strays: { r: Loose; uid: number }[] = [];
  /** A gas bottle takes off (world/propboom.ts). */ rocket: (p: V3, by: ActorId) => void = () => {};
  constructor(private g: Game, private c: Conductor) {
    g.events.on('wreck', (e) => { const v = e.victim as Car; if (isTanker(v) || isBottles(v)) this.light(v, e.by, true); else if (e.force > COOK.force && this.live && v.kind !== 'player') this.fresh.push({ v, id: v.id, by: e.by, t: 0 }); });
    g.events.on('explosion', (e) => { if (!this.live) return; for (const v of g.vehicles?.list ?? []) if (v.wrecked && v.kind !== 'player' && Math.hypot(v.pos.x - e.pos.x, v.pos.y - e.pos.y, v.pos.z - e.pos.z) < e.radius + COOK.jump) this.light(v as Car, e.instigator, true);
      for (let i = this.strays.length - 1; i >= 0; i--) { const { r, uid } = this.strays[i]; if (!r.on || r.uid !== uid) { this.strays.splice(i, 1); continue; } if (Math.hypot(r.p.x - e.pos.x, r.p.y - e.pos.y, r.p.z - e.pos.z) < e.radius + COOK.jump) { this.strays.splice(i, 1); this.parked(r, r.p, e.instigator, true); } } });
  }
  /** Has it gone up already? */ private open = new WeakMap<Vehicle, number>(); spent(v: Vehicle): boolean { return this.open.get(v) === v.rig.repaired; }
  /** Is anything allowed to go up by itself right now? */
  get live(): boolean { const m = this.g.modes?.view; return !!this.g.playing && (!m || (m.mode !== 'pileup' && m.phase === 'play')); }
  private room(): boolean { const t = this.g.time.now; while (this.times.length && (t - this.times[0] > 60 || this.times[0] > t)) this.times.shift(); return this.fuses.length < COOK.most && this.times.length < COOK.minute; }
  /** Wrecks of the last moment. */ private fresh: { v: Car; id: number; by: ActorId; t: number }[] = [];
  /** Will one see it when the shortest fuse is over? Where the wreck and the player are going to be then, looked at from the camera behind the car. */
  private seen(p: V3, vel: V3): boolean { const P = this.g.vehicles.player, t = COOK.fuse[0] - COOK.think, k = t * 0.85 /* it rubs along the road */, x = p.x + vel.x * k - P.pos.x - P.vel.x * t, z = p.z + vel.z * k - P.pos.z - P.vel.z * t, on = x * P.fwd.x + z * P.fwd.z + 7, side = Math.abs(x * P.fwd.z - z * P.fwd.x); return on > 1 && on < 110 && side < on * 1.1; }
  /** Seconds of fuse: short enough that it goes up while one is still driving towards it. */
  private fuse(p: V3, vel: V3, [a, b]: readonly [number, number] | readonly number[]): number { const P = this.g.vehicles.player, d = (p.x - P.pos.x) * P.fwd.x + (p.z - P.pos.z) * P.fwd.z, u = P.speed - (vel.x * P.fwd.x + vel.z * P.fwd.z), T = this.g.rng.range(a, b); return d > 0 && u > 1 ? clamp((d / u) * 0.6, a, T) : T; }
  /** Sets fire to a wreck. `sure` = a blast has caught it, or it carries something that always burns. */
  light(v: Car, by: ActorId, sure: boolean): boolean {
    if (!this.live || v.kind === 'player' || !v.wrecked || this.burnt.get(v) === v.rig.repaired) return false; const tank = isTanker(v), load = isBottles(v); if (!this.room() && !((tank || load) && this.fuses.length <= COOK.most)) return false;
    if (!sure) { const P = this.g.vehicles.player.pos; if (Math.hypot(v.pos.x - P.x, v.pos.z - P.z) > COOK.far || !this.g.rng.chance(this.seen(v.pos, v.vel) ? COOK.seen : this.g.modes?.view?.mode === 'race' ? COOK.pastRace : COOK.past)) return false; } if (this.wet(v.pos)) return false;
    this.burnt.set(v, v.rig.repaired); this.times.push(this.g.time.now); const f: Fuse = { what: tank ? 'tanker' : load ? 'bottles' : 'car', v, id: v.id, r: null, uid: 0, parts: [], by, t: 0, len: 0, puff: 0, hissed: false }, T = COOK.tanker, B = COOK.bottles;
    if (load) { const n = this.g.rng.int(B.from, B.to), h = v.def.half; f.len = B.fuse + n * B.beat; for (let i = 0; i < n; i++) this.part(f, B.fuse + i * B.beat, B.radius, B.power, (i % 2 ? -0.5 : 0.5) * h.x, h.y * 1.7, h.z * (0.1 + 0.75 * ((i * 0.618) % 1)), (s) => this.rocket(s.pos, by)); this.part(f, f.len, COOK.radius, COOK.power, 0, 0.8, 0, () => this.burst(f)); }
    else if (tank) { f.len = T.fuse; this.part(f, f.len, T.radius, T.power, 0, 1.4, v.def.half.z * 0.3, () => this.burst(f)); }
    else { f.len = this.fuse(v.pos, v.vel, COOK.fuse) - (sure ? 0 : COOK.think); this.part(f, f.len, COOK.radius, COOK.power, 0, 0.6, 0, () => this.burst(f)); }
    this.fuses.push(f); return true;
  }
  /** A parked car was hit (world/propboom.ts): hard enough, or by a blast, and it burns; only pushed, and the alarm goes. */
  parked(r: Loose | null, p: V3, by: ActorId, hard: boolean): void {
    if (!this.live) return; if (!hard) { if (r) this.strays.push({ r, uid: r.uid }); if (r && this.alarms.length < 3) this.alarms.push({ r, uid: r.uid, p: { ...p }, t: COOK.alarm, voice: ['alarm_a', 'alarm_b'].find((n) => !this.alarms.some((a) => a.voice === n)) ?? '' }); return; } if (!this.room() || this.wet(p)) { if (r) this.strays.push({ r, uid: r.uid }); return; }
    this.times.push(this.g.time.now); const f: Fuse = { what: 'parked', v: null, id: 0, r, uid: r?.uid ?? 0, parts: [], by, t: 0, len: 0, puff: 0, hissed: false }; f.len = this.fuse(p, r?.vel ?? W, COOK.parked); Q.x = p.x; Q.y = p.y; Q.z = p.z; this.part(f, f.len, COOK.radius, COOK.power, 0, 0, 0, () => this.burst(f), Q); this.fuses.push(f);
  }
  private part(f: Fuse, wait: number, radius: number, power: number, x: number, y: number, z: number, then: (s: Slot) => void, p?: V3): void {
    const s: Slot = this.c.add({ pos: p ?? (f.v ? at(f.v, x, y, z, Q) : f.r!.p), radius, power, by: f.by, kind: f.what === 'tanker' ? 'tanker' : 'car', size: sizeOf(radius), shot: !!(this.g.harm as { shot?: boolean } | undefined)?.shot, wait, then: () => then(s) }); f.parts.push({ s, x, y, z });
  }
  private wet(p: V3): boolean { const y = (this.g.world as unknown as { horizon?: { waterAt?(x: number, z: number): number | null } } | undefined)?.horizon?.waterAt?.(p.x, p.z) ?? null; return y !== null && p.y < y + 0.2; }
  private gone(f: Fuse): boolean { return f.v ? this.g.vehicles.byId(f.id) !== f.v || !f.v.wrecked : !!f.r && (!f.r.on || f.r.uid !== f.uid); }
  /** Just before the bang: what is going to fly is hanging by a thread, the blast itself tears it off (vehicles.ts). */
  private burst(f: Fuse): void {
    this.hops.push(f); const v = f.v, rng = this.g.rng; if (!v) return; this.open.set(v, v.rig.repaired); const w = v.wear, a = rng.int(0, 3); w[PART.hood] = w[PART.trunk] = 3; w[rng.chance(0.5) ? PART.doorL : PART.doorR] = 3; w[PART.wheelFL + a] = w[PART.wheelFL + ((a + 1 + rng.int(0, 2)) % 4)] = 3; w[PART.glassF] = w[PART.glassR] = 3;
    if (f.what === 'tanker') { const h = v.def.half; for (let i = 0; i < 6; i++) recordDent(v, (i % 2 ? 1 : -1) * h.x * (i < 4 ? 1 : 0.2), h.y * (i < 4 ? 1.2 : 2), h.z * (-0.1 + 0.28 * (i >> 1)), i % 2 ? -1 : 1, i < 4 ? 0 : -1, 0, 3); } // the tank is torn open
  }
  /** Before the conductor: every fuse sits on its wreck, and one can see it burn. */
  step(dt: number): void {
    const g = this.g; for (let i = this.fresh.length - 1; i >= 0; i--) { const q = this.fresh[i]; if ((q.t += dt) < COOK.think) continue; this.fresh.splice(i, 1); if (g.vehicles.byId(q.id) === q.v) this.light(q.v, q.by, false); }
    for (let i = this.fuses.length - 1; i >= 0; i--) {
      const f = this.fuses[i], v = f.v; f.t += dt; const lost = this.gone(f), wet = !lost && this.wet(v ? v.pos : f.parts[0].s.pos); if (lost || wet || !f.parts.some((p) => p.s.on)) { for (const p of f.parts) p.s.on = false; this.fuses.splice(i, 1); continue; } // a car that is taken away takes its fuse with it, and water puts it out
      for (const p of f.parts) if (p.s.on) { if (v) at(v, p.x, p.y, p.z, p.s.pos); else if (f.r) { p.s.pos.x = f.r.p.x; p.s.pos.y = f.r.p.y; p.s.pos.z = f.r.p.z; } }
      const k = clamp(f.t / f.len, 0, 1); if (!f.hissed && f.len - f.t < (f.what === 'tanker' ? 0.95 : COOK.hiss)) { f.hissed = true; g.audio?.play('fuse', { pos: f.parts[0].s.pos, vol: f.what === 'tanker' ? 1.2 : 1, rate: f.what === 'tanker' ? 0.95 : 1.45 }); }
      if ((f.puff -= dt) > 0) continue; f.puff = f.what === 'tanker' ? 0.05 : 0.1; const p = v ? at(v, 0, v.def.half.y * 1.5, f.what === 'car' ? -v.def.half.z * 0.6 : v.def.half.z * 0.35, Q) : ((Q.x = f.parts[0].s.pos.x), (Q.y = f.parts[0].s.pos.y + 0.5), (Q.z = f.parts[0].s.pos.z), Q), vel = v ? v.vel : f.r ? f.r.vel : W;
      if (f.what === 'tanker') { const s = v!.right.y < -0.2 ? -1 : 1, d = { x: v!.right.x * s * 0.8 + v!.up.x * 0.6, y: v!.right.y * s * 0.8 + v!.up.y * 0.6, z: v!.right.z * s * 0.8 + v!.up.z * 0.6 }; g.fx?.burst('gasjet', at(v!, s * 1.1, 2.3, 1.6, Q), { dir: d, vel, power: 1 + k }); g.audio?.play('gasjet', { pos: Q, vol: 0.7 + 0.5 * k }); } // the valve: a jet of fire, to the side that is not on the road
      g.fx?.burst('fire', p, { vel, power: 0.5 + 1.3 * k * k, count: 2 + Math.round(2 * k), size: 0.7 + 0.8 * k }); if (k > 0.6) g.fx?.burst('sparks', p, { vel, power: 0.5 * k, count: 5 });
    }
    for (let i = this.alarms.length - 1; i >= 0; i--) { const a = this.alarms[i]; a.t -= dt; if (a.t <= 0 || !a.r.on || a.r.uid !== a.uid) { this.alarms.splice(i, 1); continue; } a.p.x = a.r.p.x; a.p.y = a.r.p.y; a.p.z = a.r.p.z; if (a.voice && a.t > 0.9) g.audio?.play(a.voice, { pos: a.p }); /* a loop: it goes on for as long as it is asked for, and 0.9 s */ }
  }
  /** After the conductor: whoever has gone up hops, once and not to the moon. The blast has pushed the body already. */
  after(): void {
    const rng = this.g.rng; for (const f of this.hops) {
      const up = rng.range(COOK.hop[0], COOK.hop[1]), b = f.v ? f.v.body : f.r && !this.gone(f) ? f.r.body : null; if (!b) continue; const l = b.linvel(); b.setLinvel({ x: l.x, y: up, z: l.z }, true); const big = f.v?.heavy ? 0.35 : 1; b.setAngvel({ x: rng.range(-2.5, 2.5) * big, y: rng.range(-1.5, 1.5) * big, z: rng.range(-2.5, 2.5) * big }, true);
      if (f.r) { f.r.r *= 0.1; f.r.g *= 0.09; f.r.b *= 0.09; f.r.uid++; } // black, and drawn again in that colour
    } this.hops.length = 0;
  }
  /** Lamps of the alarms, once per picture. */
  update(): void { const G = this.g.gfx?.glow, t = this.g.time.now; if (G) for (const a of this.alarms) if (Math.floor(t * 2.6) % 2) { G.halo(a.p.x, a.p.y + 0.3, a.p.z, 0xffa01e, 1.5, 0.9); } }
  reset(): void { for (const f of this.fuses) for (const p of f.parts) p.s.on = false; this.fresh.length = this.fuses.length = this.times.length = this.hops.length = this.alarms.length = this.strays.length = 0; }
}
