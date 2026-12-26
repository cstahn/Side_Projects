/**
 * DEMOLITION ARENA: three minutes, no road. Damage pays, wrecks pay a lot, wrecks in a row pay more, being wrecked costs.
 * Bodywork grows back when you keep out of trouble for a few seconds, or at once with any power-up.
 * Whoever leads has a price on his head (wrecking him pays half as much again), and small cars earn more for wrecking big ones.
 * Last half minute: double damage. Never wrecked at all: a bonus worth a wreck and a half.
 * Nobody leaves: high on the bank everybody is pushed back down, and who hangs there is put on the floor (never a player by hand, unless the car is over the top). The arrow stays on the best enemy in front, a car
 * that comes back stands in front of one, and whoever has had no contact for six seconds gets a visit.
 */
import { Layer, type RunResult } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import { buildBowl, type Bowl } from './courses';
import { tierFor, type EventDef } from './events';
import type { Modes, Rules, Spot } from './modes';
import { headline } from './voice';
import type { Car } from '../vehicle/sim';
import { has, Sweep } from '../vehicle/talents';

export interface Fighter { id: number; name: string; color: number; v: Vehicle; score: number; wrecks: number; downs: number; row: number; rowT: number; you: boolean; downT: number; calm: number; place_: number }
/** Arena points. Damage is paid per unit of scoring force (0..3 per hit). */
export const PAY = { damage: 130, /** For the player, times: a ram into the one the needle points at, a ram with the tail, and what is left of a wreck when it was shot. */ marked: 1.3, tail: 1.6, shot: 0.4, /** Part of it for a hit that was somebody else's idea: they are dented too. */ back: 0.35, pod: 60, wreck: 500, heavy: 900, rowStep: 0.5, rowMax: 2.5, bounty: 1.5, rowTime: 10, downed: 250, whole: 750, double: 30 } as const;
/** Below a quarter of your weight it is no fight any more, and pays accordingly. Only the bus and the tanker are that big. */ const THUG = 0.24;
const EYE: V3 = { x: 0, y: 0, z: 0 };
/** How far behind, and how far off the tail (radians), an enemy may be for the car to find him by itself. */ const TAIL = { far: 34, wide: 0.75 } as const;
/** The bow in which the bank turns a car back: radius in metres, fastest turn in radians per second, the speed it keeps, and how much faster it goes the long way round. */ const TURN = { r: 10, most: 4.4, speed: 40, long: 1.6 } as const, smoothly = (over: number): number => clamp((over - 0.2) / 2, 0, 1);
const HEAL = { wait: 4.5, rate: 0.07, power: 0.35 } as const;

/**
 * Four nights in the same Bowl, and each has a rule of its own, said on its card and in the objective line, with things standing about that belong to it (put down once, cleared away for the others).
 * [kind of prop, metres from the middle, how many round the ring, turn of the ring in radians]
 */
interface Night { say: string; /** Seconds of double damage at the end. */ double: number; /** What wrecking the leader pays, times. */ bounty: number; /** What a lorry pays, times, how many are in there at once and seconds between two. */ lorry: number; lorries: number; every: number; dress: readonly (readonly [string, number, number, number])[] }
/** `say` stands beside the map above the ranking, 20 letters to a line: 38 at most, or a third line lies on the first row. */ const PLAIN: Night = { say: 'Wrecks pay. Ram them at full speed', double: PAY.double, bounty: PAY.bounty, lorry: 1, lorries: 2, every: 26, dress: [] };
const NIGHTS: Record<string, Night> = {
  'arena-heavy': { ...PLAIN, say: 'Lorries pay double. Drums go bang', lorry: 2, lorries: 3, every: 16, dress: [['barrel', 13, 12, 0], ['barrel', 14.2, 12, 0.13], ['pallet', 25, 6, 0.4], ['crate', 26.5, 6, 0.46]] },
  'arena-storm': { ...PLAIN, say: 'Wreck the leader for triple pay', bounty: 3, dress: [['tyre_stack', 9, 8, 0], ['tyre_stack', 24, 10, 0.3], ['cone', 17, 16, 0.1]] },
  'arena-last': { ...PLAIN, say: 'Double damage in the last 90 seconds', double: 90, lorries: 2, every: 20, dress: [['gas_pump', 11, 4, 0.8], ['barrel', 22, 8, 0], ['barrel', 23.3, 8, 0.07], ['bollard', 15.5, 12, 0.2]] },
};
/** Seconds the arrow stays on one enemy at the very least, unless that one is wrecked or (after the first of them) somebody in front is much nearer. */
const HOLD = 3, MUCH = 0.35;
/** Metres in front of the bonnet somebody waits at the start: nobody drives ten seconds round an empty bowl first. */ const FACE = [36, 32, 40, 28];
export class Arena implements Rules {
  readonly grid = true; readonly outro = 3; readonly wreckShow = 2.6;
  bowl!: Bowl; readonly fighters: Fighter[] = []; private order: Fighter[] = []; private byId = new Map<number, Fighter>(); private me!: Fighter;
  double = false; private sweep_ = new Sweep(); private e!: EventDef; private n = 0; private lead = 0; private outT = 0; private told = false; private src: unknown = null; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 }; private heavyT = 0; private guests: Vehicle[] = []; private alone = 0; private foe: Fighter | null = null; private foeAge = 0; private hangT = new Map<number, number>(); private kingT = 0; private scoldT = -99; private tv: V3 = { x: 0, y: 0, z: 0 };
  constructor(private m: Modes) {
    const g = m.g, on = () => m.live && m.event.mode === 'arena' && m.view.phase === 'play';
    g.events.on('impact', (e) => {
      if (!on() || !e.b) return; const by = this.byId.get(e.instigator); if (!by) return; const P = this.me?.v; if (P && (e.a === P || e.b === P) && this.byId.has(e.a === P ? e.b.id : e.a.id)) { this.alone = 0; if (!by.you && !P.wrecked) this.pay(this.me, PAY.damage * PAY.back * clamp(e.force, 0, 3)); } const hit = e.a.id === by.id ? e.b : e.b.id === by.id ? e.a : e.b; if (hit.id === by.id || hit.wrecked) return; const f = this.byId.get(hit.id);
      this.pay(by, (f ? PAY.damage : PAY.pod * 0.5) * clamp(e.force, 0, 3) * this.style(by, f));
    });
    g.events.on('wreck', (e) => {
      if (!on()) return; const f = this.byId.get(e.victim.id), by = this.byId.get(e.by);
      if (by && by !== f) {
        by.wrecks++; const shot = e.cause === 'weapon'; if (!shot) { by.row = by.rowT > 0 ? by.row + 1 : 1; by.rowT = PAY.rowTime; } /* a row is a row of rams */ const k = shot ? 1 : Math.min(PAY.rowMax, 1 + (by.row - 1) * PAY.rowStep), top = !!f && this.order[0] === f && f.score > 1000, worth = (f ? PAY.wreck * this.pluck(by.v, f.v) * (top ? this.night.bounty : 1) : e.victim.heavy ? PAY.heavy * this.night.lorry : PAY.pod) * k * (shot ? PAY.shot : this.style(by, f)) /* ramming always pays best, here too */; this.pay(by, has(by.v, 'longvehicle') ? this.sweep_.pay(g.time.now, worth) : worth); if (by.you && top) this.m.say('bounty', 'hot', 1);
        if (by.you && f && !shot && by.row >= 2) this.m.say('hatTrick', 'hot', 2, String(by.row));
      }
      if (f) { f.downs++; f.row = 0; f.rowT = 0; f.downT = 0; f.score = Math.max(0, f.score - PAY.downed); if (f.you) g.ui.tag(`-${PAY.downed}`, f.v.pos); }
    });
    g.events.on('powerupGet', (e) => { if (!on()) return; const f = this.byId.get(e.v.id); if (!f || e.v.wrecked) return; g.vehicles.repair(e.v, HEAL.power); if (f.you && e.v.health < 0.9) this.m.say('patched', 'good', 4); });
  }
  /** Picking on somebody your own size: an armoured van gets less for squashing a hatchback than the other way round. */
  private pluck(a: Vehicle, b: Vehicle): number { const k = b.def.handling.mass / a.def.handling.mass; return clamp(Math.pow(k, 0.4) * (k < THUG ? Math.pow(k / THUG, 2) : 1), 0.12, 1.6); }
  /** What a ram of the player is worth on top: the needle is no decoration, and going in backwards takes some doing. */
  private style(by: Fighter, f: Fighter | undefined): number { if (!by.you || !f) return 1; const v = by.v as Car, back = v.preVel.x * v.fwd.x + v.preVel.z * v.fwd.z < -4; return (f === this.foe ? PAY.marked : 1) * (back ? PAY.tail : 1); }
  private pay(f: Fighter, p: number): void { const n = Math.round(p * (this.double ? 2 : 1)); f.score += n; if (f.you && n >= 40) this.m.g.ui.tag(`+${n}`, f.v.pos); }

  begin(e: EventDef): void {
    const g = this.m.g, view = this.m.view, P = g.vehicles.player; this.e = e; if (this.src !== g.world.lanes) { this.src = g.world.lanes; this.bowl = buildBowl(g.world, e.district, 8); this.sweep(this.bowl); }
    this.night = NIGHTS[e.id] ?? PLAIN; this.dress(); const B = this.bowl, keys = (e.rivals ?? []).slice(0, Math.min(7, B.spawns.length - 1)); g.traffic.density = B.walled ? e.traffic : Math.max(e.traffic, 0.3);
    this.m.place(P, B.spawns[0], 0); { const t = tierFor(e, g.save.d.level); (g.rivals as { tier?: string }).tier = t === 'easy' ? 'normal' : t; } /* in here they ram with a run-up from the first night on: with careful ones the player had three times the points of the next */ g.rivals.spawnGrid(keys, B.spawns.slice(1, keys.length + 1)); if (B.oval) this.face(P);
    const F = this.fighters; F.length = 0; this.byId.clear(); this.guests.length = 0; const add = (id: number, name: string, color: number, v: Vehicle, you: boolean) => { const f: Fighter = { id, name, color, v, score: 0, wrecks: 0, downs: 0, row: 0, rowT: 0, you, downT: 0, calm: 0, place_: 1 }; F.push(f); this.byId.set(id, f); this.m.hold(v, v.pos.x, v.pos.z); return f; };
    this.me = add(P.id, 'You', P.paint, P, true); for (const r of g.rivals.list) add(r.id, r.name, r.color, r.vehicle, false);
    const R = g.rivals as { setArena?: (centre: V3, radius: number, walled?: boolean) => void }; R.setArena?.(B.centre, B.radius, B.walled);
    this.order = [...F]; this.n = 0; this.double = this.told = false; this.sweep_.reset(); this.lead = 0; this.outT = 0; this.heavyT = this.night.every - 6; this.alone = 0; this.foe = null; this.foeAge = 0; this.hangT.clear(); this.kingT = 0; this.scoldT = -99; view.racers = F.length; view.objective = this.night.say; this.turn.clear(); this.tipT = this.waitT = 0; this.tips = Object.entries(g.save.d.events).reduce((n, [k, x]) => n + (k.startsWith('arena-') ? x.stars : 0), 0) < 4 ? 2 : 0; this.publish();
  }
  /** The lightest of them stands in front of you, nose to nose, with nothing in between: the first hit is straight ahead. */
  private face(P: Vehicle): void {
    const g = this.m.g, L = g.rivals.list; let who: Vehicle | null = null; for (const q of L) if (!who || q.vehicle.def.handling.mass < who.def.handling.mass) who = q.vehicle; if (!who) return; const o: V3 = { x: P.pos.x + P.fwd.x * 3.2, y: P.pos.y + 0.6, z: P.pos.z + P.fwd.z * 3.2 }, d: V3 = { x: P.fwd.x, y: 0, z: P.fwd.z }, O = this.bowl.oval!;
    for (const f of FACE) { const x = P.pos.x + P.fwd.x * f, z = P.pos.z + P.fwd.z * f; if (Math.hypot((x - O.x) / O.rx, (z - O.z) / O.rz) > 0.85 || L.some((q) => q.vehicle !== who && Math.hypot(q.vehicle.pos.x - x, q.vehicle.pos.z - z) < 7) || g.physics.ray(o, d, f + 1, Layer.PROP | Layer.WORLD | Layer.SETPIECE)) continue; this.m.place(who, { pos: { x, y: g.world.groundY(x, z), z }, heading: headingOf(-d.x, -d.z) }, 0); return; }
  }
  private night: Night = PLAIN; /** Index of every thing of every night, once per city. */ private stuff = new Map<string, number[]>(); private stuffIn: object | null = null;
  /** What stands about tonight. The things of the other nights are put down as well, once, and taken away again before anybody sees them: a run begins with everything standing. */
  private dress(): void {
    const g = this.m.g, O = this.bowl.oval, P = g.props as unknown as { add?(t: string, p: V3, h: number): number; clear?(l: readonly number[]): void; defs?: Record<string, unknown> } & object; if (!O || !P?.add || !P.clear) return;
    if (this.stuffIn !== P) { this.stuffIn = P; this.stuff.clear(); for (const [id, q] of Object.entries(NIGHTS)) { const L: number[] = []; for (const [t, r, n, a] of q.dress) if (P.defs?.[t]) for (let i = 0; i < n; i++) { const w = a + (i / n) * Math.PI * 2, x = O.x + Math.cos(w) * r * 1.15, z = O.z + Math.sin(w) * r; L.push(P.add(t, { x, y: g.world.groundY(x, z), z }, w)); } this.stuff.set(id, L); } }
    for (const [id, L] of this.stuff) if (id !== this.e.id) P.clear(L);
  }
  /** Nobody starts on top of a crate: a starting place with something on it moves along the ring until it is free. */
  private sweep(B: Bowl): void {
    const g = this.m.g, o: V3 = { x: 0, y: 0, z: 0 }, d: V3 = { x: 0, y: 0, z: 0 }, free = (x: number, y: number, z: number): boolean => { for (let i = 0; i < 12; i++) for (const h of [0.35, 0.9]) { o.x = x; o.y = y + h; o.z = z; d.x = Math.sin((i / 6) * Math.PI); d.z = Math.cos((i / 6) * Math.PI); if (g.physics.ray(o, d, 3.6, Layer.PROP | Layer.WORLD | Layer.SETPIECE)) return false; } return true; };
    for (const s of B.spawns) {
      if (free(s.pos.x, s.pos.y, s.pos.z)) continue; const dx = s.pos.x - B.centre.x, dz = s.pos.z - B.centre.z, turn = s.heading - headingOf(-dx, -dz);
      search: for (let k = 1; k <= 16; k++) for (const w of [1, -1]) for (const f of [1, 0.88, 0.76]) { const a = (w * k * Math.PI) / 36, x = B.centre.x + (dx * Math.cos(a) - dz * Math.sin(a)) * f, z = B.centre.z + (dx * Math.sin(a) + dz * Math.cos(a)) * f, y = g.world.groundY(x, z); if (Math.abs(y - s.pos.y) > 1.5 || B.spawns.some((q) => q !== s && Math.hypot(q.pos.x - x, q.pos.z - z) < 9) || !free(x, y, z)) continue; s.pos = { x, y, z }; s.heading = headingOf(B.centre.x - x, B.centre.z - z) + turn; break search; }
    }
  }
  go(): void { this.m.open('bowlIn', 'hot'); }

  step(dt: number): void {
    const g = this.m.g, view = this.m.view; if (view.phase !== 'play') return; this.n++;
    for (const f of this.fighters) {
      if (f.rowT > 0 && (f.rowT -= dt) <= 0) f.row = 0; const v = f.v; if (v.wrecked) { f.calm = 0; f.downT += dt; if (!f.you && f.downT > 2.6) { const s = this.quiet(v); this.m.place(v, s, 16); f.downT = 0; } continue; }
      f.calm = v.sinceHit < 0.3 ? 0 : f.calm + dt; if (f.calm > HEAL.wait && v.health < 1 && (this.n + f.id) % 12 === 0) g.vehicles.repair(v, HEAL.rate * dt * 12);
    }
    this.backwards(); if (this.n % 6 === 0) { this.publish(); this.enemy(0.1); this.teach(0.1); } if (this.bowl.oval) this.bank(dt); this.lean(); this.leash(dt); this.visitors(dt);
    this.alone += dt; (g.rivals as unknown as { arena?: { lure: boolean } }).arena!.lure = (view.timeUsed < 25 && this.me.score < 300) || this.alone > 6;
    if (!this.double && view.timeLeft! <= this.night.double) { this.double = true; view.objective = 'DOUBLE DAMAGE'; this.m.say('double', 'hot'); g.audio.play('mayhem_ready'); g.audio.setMusicEnergy(1); }
    if (this.m.clock(dt)) {
      if (this.me.downs === 0 && this.me.score > 0) this.me.score += PAY.whole; this.publish(); const n = this.me.place_; g.fx.slowmo(0.25, 1.2, 0.5); g.audio.play(n <= 3 ? 'finish_win' : 'finish_lose');
      if (this.me.downs === 0) this.m.say('whole', 'good'); else if (n === 1) this.m.say('king', 'good'); else this.m.say('time', 'cool'); this.m.flag();
    }
  }
  /** Automatic driving with steering help (by hand nothing pulls): with the wheel let go the car leans gently towards the nearest one in front of the bonnet, 25 degrees and 40 m at most. */
  private lean(): void {
    const g = this.m.g, p = this.me.v, I = p.input; if ((p as Car).hand || !g.settings.v.steerHelp || g.input.override || p.wrecked || p.grounded < 3 || p.fwdSpeed < 6 || I.drift || Math.abs(I.steer) > 0.08) return; let e = 0, bd = 40;
    for (const f of this.fighters) { if (f.you || f.v.wrecked) continue; const dx = f.v.pos.x - p.pos.x, dz = f.v.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d >= bd || Math.abs(f.v.pos.y - p.pos.y) > 5) continue; const t = Math.min(0.5, d / Math.max(12, p.speed)), a = wrapPi(headingOf(dx + f.v.vel.x * t, dz + f.v.vel.z * t) - headingOf(p.fwd.x, p.fwd.z)); if (Math.abs(wrapPi(headingOf(dx, dz) - headingOf(p.fwd.x, p.fwd.z))) > 0.44) continue; bd = d; e = a; }
    if (bd < 40) I.steer = clamp(-e * 1.1, -0.38, 0.38);
  }
  /**
   * Going backwards, the thumb keeps its sides: right always turns the car to the right, on the brakes, through standstill and in reverse. By then the
   * picture looks back (camera.ts), so right is also right on the screen. Nothing turns round while the thumb stays down. Thumb in the middle, with Automatic driving: the tail
   * finds whoever is behind by itself. Robots and the other drivers steer like a real car and are left alone.
   */
  private backwards(): void {
    const v = this.me.v, I = v.input; if (this.m.g.input.override || v.wrecked || v.fwdSpeed > -0.3) return; const hand = I.steer, free = 1 - clamp(Math.abs(hand) / 0.3, 0, 1); I.steer = -hand;
    if (free > 0 && !(v as Car).hand) { const o = this.behind(TAIL.far, TAIL.wide); if (o) { const t = clamp(this.d / Math.max(10, v.speed), 0, 0.8), x = o.pos.x + o.vel.x * t - v.pos.x, z = o.pos.z + o.vel.z * t - v.pos.z, l = Math.hypot(x, z) || 1; I.steer += clamp(((x * v.right.x + z * v.right.z) / l) * 2.4, -0.8, 0.8) * free; } }
  }
  private d = 0;
  /** The nearest enemy within `far` metres and `wide` radians of straight behind. */
  private behind(far: number, wide: number): Vehicle | null {
    const v = this.me.v, c = Math.cos(wide); let best: Vehicle | null = null; this.d = far; for (const f of this.fighters) { if (f.you || f.v.wrecked) continue; const x = f.v.pos.x - v.pos.x, z = f.v.pos.z - v.pos.z, l = Math.hypot(x, z); if (l < this.d && x * v.fwd.x + z * v.fwd.z < -c * l) { this.d = l; best = f.v; } } return best;
  }
  /** In the first fights: somebody sits right behind you, and nobody has told you yet what the brake is for. Twice at most, and never again once you did it. */
  private teach(dt: number): void {
    const g = this.m.g, v = this.me.v; if (v.fwdSpeed < -4 && v.input.brake > 0.3) this.knows = true; if (this.tipT > 0) { if ((this.tipT -= dt) <= 0 || this.knows || v.wrecked) { this.tipT = 0; if (!this.told) g.ui.hint(null); } return; }
    if (this.knows || this.tips <= 0 || this.told || v.wrecked || this.m.view.timeUsed < 8 || (this.waitT -= dt) > 0 || !this.behind(30, 0.7)) return; this.tips--; this.tipT = 3.5; this.waitT = 20; g.ui.hint('HOLD BRAKE: RAM THEM TAIL FIRST');
  }
  private knows = false; private tips = 0; private tipT = 0; private waitT = 0;
  /** Which way round a car is being turned back while it is on the bank: -1 or 1, more = the long way. */ private turn = new Map<number, number>();
  /** THE BANK IS A TURNTABLE: whoever drives up it is led round in a tight bow and leaves it towards the middle with the speed they came with, by themselves and without a thumb (a player who drives by hand: with it). Before, a car with automatic gas climbed until it stood on its tail. nx, nz = outwards. */
  private swing(v: Vehicle, nx: number, nz: number, over: number, dt: number): void {
    const s = v.speed, vx = this.tv.x, vz = this.tv.z, hs = Math.hypot(vx, vz), out = hs > 0.1 ? (vx * nx + vz * nz) / hs : 0; if (v.fwdSpeed < -0.3 && Math.abs(v.input.steer) > 0.15) { this.turn.delete(v.id); return; } /* backing into somebody by thumb: the thumb decides */ const mine = v.kind === 'player' && (v as Car).hand > 0 && Math.abs(v.input.steer) > 0.15; const hangs = mine && hs < 5 && v.input.throttle > 0.3; /* by hand also from where it stands on the bank: the nose comes round first, then the engine does the rest */ if (v.wrecked || v.grounded < 1 || (!hangs && (hs < 5 || out < -0.55))) { if (over < 0.6 || out < -0.55) this.turn.delete(v.id); return; }
    let w = this.turn.get(v.id) ?? 0; if (!w) { const t = vx * -nz + vz * nx, st = v.input.steer * (v.fwdSpeed < 0 ? -1 : 1); w = Math.abs(t) > hs * 0.12 ? (t > 0 ? 1 : -1) : Math.abs(st) > 0.15 ? (st > 0 ? 1 : -1) : (v.fwd.x * -nz + v.fwd.z * nx) > 0 ? 1 : -1; this.turn.set(v.id, w); }
    if (mine) { const side = Math.sign(v.input.steer) * (v.fwdSpeed < 0 ? -1 : 1), long = (vx * -nz + vz * nx) * side < 0; if (long || side !== Math.sign(w)) this.turn.set(v.id, (w = long ? side * TURN.long : side)); } /* by hand the thumb picks the side, at any moment. Against the way the car slants that is the long way round, and it leads straight up the wall: at the usual pace the car ended there on its nose, so it comes round faster, and a slow car as fast as a quick one */
    const rate = clamp(Math.max(hs, Math.abs(w) > 1 || hangs ? 28 : 14) / (TURN.r - Math.min(3, over * 0.25)), 1.4, TURN.most) * smoothly(over), a = w * rate * dt, c = Math.cos(a), q = Math.sin(a), keep = Math.max(1, Math.min(1.02, Math.min(s, TURN.speed) / Math.max(1, hs))); this.tv.x = (vx * c - vz * q) * keep; this.tv.z = (vx * q + vz * c) * keep; if (this.tv.y > 3) this.tv.y *= 1 - Math.min(1, 7 * dt); v.body.setLinvel(this.tv, true);
    const back = v.fwdSpeed < -1 ? Math.PI : 0, e = hangs ? 0 : wrapPi(headingOf(this.tv.x, this.tv.z) + back - headingOf(v.fwd.x, v.fwd.z)); v.body.angvel(this.tv); this.tv.y += (clamp(e * 7 - w * rate, -6, 6) - this.tv.y) * Math.min(1, 12 * dt); v.body.setAngvel(this.tv, true); v.body.linvel(this.tv);
  }
  /** The upper half of the bank pushes back, harder the higher you are. The gates are no way out either. */
  private bank(dt: number): void {
    const O = this.bowl.oval!, g = this.m.g; for (const f of this.fighters) {
      const v = f.v, dx = v.pos.x - O.x, dz = v.pos.z - O.z, u = Math.hypot(dx / O.rx, dz / O.rz), over = u > 1 ? (1 - 1 / u) * Math.hypot(dx, dz) : 0; if (over < 0.4) { this.hangT.set(v.id, 0); this.turn.delete(v.id); continue; }
      let nx = dx / (O.rx * O.rx), nz = dz / (O.rz * O.rz); const l = Math.hypot(nx, nz); nx /= l; nz /= l; const k = clamp((over - 3) / 6, 0, 1.8);
      v.body.linvel(this.tv); if (this.tv.y > 7 && v.grounded > 0) { const q = 1 - (Math.min(1, 9 * dt) * (this.tv.y - 7)) / this.tv.y, o = (this.tv.x * nx + this.tv.z * nz) * (1 - q); this.tv.y *= q; this.tv.x -= nx * o; this.tv.z -= nz * o; v.body.setLinvel(this.tv, true); } // the bank is a wall for heavy cars, not a ramp
      const mine = f.you && !!(v as Car).hand, free = mine && Math.abs(v.input.steer) <= 0.15; /* by hand the thumb is the wheel here as well: no thumb, no turntable. The bank only takes the way out and lets the car roll back down */ if (free) this.turn.delete(v.id); else this.swing(v, nx, nz, over, dt); if (this.turn.has(v.id) && over < 9 && v.speed > 5) { this.hangT.set(v.id, 0); continue; }
      const go = this.tv.x * nx + this.tv.z * nz, climbs = free && v.input.throttle > 0.3, k1 = climbs ? clamp((over - 1.5) / 3, 0, 2) : k; if (climbs && v.grounded > 1 && over > 1) { const q = 1 - Math.min(1, 5 * dt); this.tv.x *= q; this.tv.y *= q; this.tv.z *= q; v.body.setLinvel(this.tv, true); } /* gas held and no thumb: it climbs as far as the engine carries it, two or three metres, and stays there with its wheels on the bank instead of floating up and down */
      if (k1 > 0 && !(climbs && go < -1)) { const out = Math.max(0, go), push = Math.min(out + 4, (k1 * 26 + out * k1 * 5) * dt); this.tv.x -= nx * push; this.tv.z -= nz * push; if (over > 12 && this.tv.y > 0) this.tv.y *= 1 - 4 * dt; v.body.setLinvel(this.tv, true); }
      if (v.wrecked) continue; if (k > 0 && !mine && v.fwd.x * nx + v.fwd.z * nz > -0.35) { // the wall also turns the nose: along it at first, then back down to the others
        const tx = -nz, tz = nx, s = v.fwd.x * tx + v.fwd.z * tz < 0 ? -1 : 1, e = wrapPi(headingOf(tx * s - nx * 0.75, tz * s - nz * 0.75) - headingOf(v.fwd.x, v.fwd.z)); v.body.angvel(this.tv); this.tv.y += (clamp(e * 4, -3.4, 3.4) - this.tv.y) * Math.min(1, 6 * dt * Math.min(1, k + 0.35)); v.body.setAngvel(this.tv, true);
      }
      const slow = over > 3 && (v.speed < 4 || v.up.y < 0.4 || over > 12), t = slow ? (this.hangT.get(v.id) ?? 0) + dt : 0; this.hangT.set(v.id, t); if (t < (over > 12 ? 0.6 : mine ? Infinity /* on its wheels nobody takes the car out of these hands: it rolls back down, and RESET is lit (respawn.ts) */ : 1.1)) continue; this.hangT.set(v.id, 0); const s = f.you ? this.spot() : this.quiet(v); this.m.place(v, s, mine ? 4 : s.speed); if (f.you) g.camera.cut(); if (mine) g.ui.callout('BACK ON THE FLOOR', 'That is as high as it goes', 'cool');
    }
  }
  /** What an enemy is worth to the arrow, in metres: near, and in front of the bonnet (of the tail, going backwards). Beside it they count two and a half times as far, behind it four times; the leader, when that pays, a little nearer. */
  private worth(f: Fighter): number {
    const p = this.me.v, dx = f.v.pos.x - p.pos.x, dz = f.v.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, on = ((dx * p.fwd.x + dz * p.fwd.z) / d) * (p.fwdSpeed < -3 ? -1 : 1); return (d + 4) * (on > 0.5 ? 1 : on > 0 ? 2.6 : 4) * (this.order[0] === f && f.score > 1000 ? 0.85 : 1);
  }
  /** The arrow: the best enemy in front. It stays on them until they are out, for three seconds at least; after that it goes to somebody in front who is clearly the better one. Nobody in front: it stays where it is. */
  private enemy(dt: number): void {
    const v = this.m.view, p = this.me.v; let best: Fighter | null = null, bd = 1e9; for (const f of this.fighters) if (!f.you && !f.v.wrecked) { const d = this.worth(f); if (d < bd) { bd = d; best = f; } } this.foeAge += dt;
    if (!this.foe || this.foe.v.wrecked || !this.byId.has(this.foe.id) || (best && best !== this.foe && this.better(best, this.foe, bd))) { this.foe = best; this.foeAge = 0; }
    v.next = this.foe?.v.pos; v.nextName = this.foe?.name; v.left = this.foe ? Math.hypot(this.foe.v.pos.x - p.pos.x, this.foe.v.pos.z - p.pos.z) : undefined;
  }
  private better(f: Fighter, old: Fighter, worth: number): boolean {
    if (!this.ahead(f)) return false; const was = this.ahead(old); return this.foeAge >= HOLD ? worth < this.worth(old) * (was ? 0.5 : 0.75) - 2 : this.foeAge >= 1 && !was && this.far(f) < this.far(old) * MUCH;
  }
  private far(f: Fighter): number { const p = this.me.v.pos; return Math.hypot(f.v.pos.x - p.x, f.v.pos.z - p.z); }
  private ahead(f: Fighter): boolean { const p = this.me.v; return ((f.v.pos.x - p.pos.x) * p.fwd.x + (f.v.pos.z - p.pos.z) * p.fwd.z) * (p.fwdSpeed < -3 ? -1 : 1) > 0.5 * this.far(f); }
  /** Back in: a free starting place with an enemy in plain sight, facing them. */
  private front(): Spot {
    const B = this.bowl, o = this.spot_, g = this.m.g, me = this.me.v; let best = -1, bc = 1e9, bh = 0, who: Fighter | null = null; for (let i = 0; i < B.spawns.length; i++) { const s = B.spawns[i]; let near = 99, foe: Fighter | null = null, fd = 1e9; for (const f of g.vehicles.list) if (f !== me) near = Math.min(near, Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z)); for (const f of this.fighters) if (!f.you && !f.v.wrecked) { const d = Math.hypot(f.v.pos.x - s.pos.x, f.v.pos.z - s.pos.z); if (d < fd) { fd = d; foe = f; } }
      if (!foe) continue; const h = headingOf(foe.v.pos.x - s.pos.x, foe.v.pos.z - s.pos.z), c = Math.abs(fd - 30) + (near < 9 ? 60 : 0) + (this.sees(s.pos, foe.v) ? 0 : 35) + 40 * Math.abs(wrapPi(this.facing(s.pos, h) - h)); if (c < bc) { bc = c; best = i; bh = h; who = foe; } }
    if (best < 0) return this.quiet(me); this.foe = who; this.foeAge = 0; if (who) { const V = this.m.view, w = who as Fighter; V.next = w.v.pos; V.nextName = w.name; V.left = Math.hypot(w.v.pos.x - B.spawns[best].pos.x, w.v.pos.z - B.spawns[best].pos.z); } /* the arrow knows at once */ Object.assign(o.pos, B.spawns[best].pos); o.heading = this.facing(o.pos, B.walled ? bh : headingOf(B.centre.x - o.pos.x, B.centre.z - o.pos.z)); o.speed = 18; return o;
  }
  /** The heading nearest to `h` with 22 m of open floor in front of it: nobody comes back facing a ramp. `h` itself when there is none. */
  private facing(p: V3, h: number): number {
    const d = this.tv; EYE.x = p.x; EYE.z = p.z; for (const a of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2]) { d.x = -Math.sin(h + a); d.y = 0; d.z = -Math.cos(h + a); let ok = true; for (const y of [0.35, 0.9]) { EYE.y = p.y + y; if (this.m.g.physics.ray(EYE, d, 22, Layer.PROP | Layer.WORLD | Layer.SETPIECE)) ok = false; } if (ok) return h + a; } return h;
  }
  private sees(p: V3, v: Vehicle): boolean { const d = this.tv, l = Math.hypot(v.pos.x - p.x, v.pos.y - p.y, v.pos.z - p.z) || 1; d.x = (v.pos.x - p.x) / l; d.y = (v.pos.y - p.y) / l; d.z = (v.pos.z - p.z) / l; EYE.x = p.x; EYE.y = p.y + 1.3; EYE.z = p.z; return !this.m.g.physics.ray(EYE, d, l - 3, Layer.WORLD | Layer.SETPIECE); }
  /** Without a wall round it, the Bowl is a place you may leave, but nobody will pay you out there. */
  private leash(dt: number): void {
    const p = this.me.v, B = this.bowl, d = Math.hypot(p.pos.x - B.centre.x, p.pos.z - B.centre.z), out = d > B.radius + (B.walled ? 18 : 30); if (out) { this.m.view.next = B.centre; this.m.view.nextName = 'Back inside'; this.m.view.left = d; } if (!out) { if (this.told) { this.told = false; this.m.g.ui.hint(null); } this.outT = 0; return; }
    this.outT += dt; if (!this.told && this.outT > 1) { this.told = true; if (this.m.view.timeUsed - this.scoldT > 20) { this.scoldT = this.m.view.timeUsed; this.m.say('outside', 'bad', 2); } this.m.g.ui.hint('BACK TO THE BOWL'); } if (this.outT > (B.walled ? 2.5 : 5) && !p.wrecked) { const s = this.front(); this.m.place(p, s, 16); this.m.g.camera.cut(); this.outT = 0; }
  }
  /** Heavy events: every so often a gold-striped lorry drives in and wonders where it is. */
  private visitors(dt: number): void {
    if (!this.e.heavies || (this.heavyT -= dt) > 0) return; this.heavyT = this.night.every; const g = this.m.g, old = this.guests[0]; if (this.guests.length >= this.night.lorries && old) { if (g.vehicles.byId(old.id) === old) g.vehicles.despawn(old); this.guests.shift(); }
    const s = this.quiet(null), v = g.vehicles.spawn(g.rng.chance(0.5) ? 'mixer' : 'tanker', 'traffic', s.pos, s.heading, { speed: 14, paint: 0xe2e3e0, paint2: 0xd99a1c }); v.input.throttle = 0.7; this.guests.push(v);
  }
  /** The starting place with the most room round it, facing the middle. */
  private quiet(me: Vehicle | null): Spot {
    const B = this.bowl, o = this.spot_, g = this.m.g; let best = B.spawns[0], room = -1; for (const s of B.spawns) { let d = 80; for (const f of g.vehicles.list) if (f !== me) d = Math.min(d, Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z)); if (d > room) { room = d; best = s; } }
    Object.assign(o.pos, best.pos); o.heading = B.walled ? best.heading : headingOf(B.centre.x - best.pos.x, B.centre.z - best.pos.z); o.speed = 18; return o;
  }
  spot(): Spot { return this.front(); }
  private publish(): void {
    const a = this.order; for (let i = 1; i < a.length; i++) { const f = a[i]; let k = i - 1; while (k >= 0 && a[k].score < f.score) { a[k + 1] = a[k]; k--; } a[k + 1] = f; }
    a.forEach((f, i) => { const s = this.m.row(i); s.id = f.id; s.name = f.name; s.color = f.color; s.place = i + 1; s.score = f.score; s.you = f.you; s.out = f.v.wrecked; s.gap = undefined; f.place_ = i + 1; if (f.you) this.m.view.place = i + 1; }); this.m.view.standings.length = a.length;
    for (const q of this.m.g.rivals.list) { const f = this.byId.get(q.id); if (f) { q.place = f.place_; q.progress = f.score; } }
    if (a[0].score > 0 && a[0].id !== this.lead) { this.lead = a[0].id; if (a[0].you && this.m.view.timeUsed - this.kingT > 12) { this.kingT = this.m.view.timeUsed; this.m.say('king', 'good', 2.5); } }
  }
  flag(): void { this.m.honour.donut(); }
  result(r: RunResult): void {
    const n = this.me.place_, s = this.me.score, g = this.e.goals!; r.place = n; r.score = s; // arena points, the number everybody saw. Bests from before that were chain points, far beyond them: they start again
    const old = this.m.g.save.d.events[this.e.id]; if (old && old.best > 40000) old.best = 0; const byScore = g.filter((x) => s >= x).length;
    // the star line may be crossed by points, or by simply being better than everybody else in there
    r.stars = Math.min(3, Math.max(byScore, s > 0 ? (n === 1 ? 2 : n <= 4 ? 1 : 0) : 0) + (n === 1 && this.me.downs === 0 ? 1 : 0)); r.headline = headline({ mode: 'arena', place: n, stars: r.stars, whole: this.me.downs === 0 && s > 0 }); r.title = `${this.e.name}: ${s.toLocaleString('en-US')} arena points`;
  }
  clear(): void { const V = this.m.g.vehicles; if (this.tipT > 0) { this.tipT = 0; this.m.g.ui.hint(null); } for (const v of this.guests) if (V.byId(v.id) === v) V.despawn(v); this.guests.length = 0; this.fighters.length = 0; this.order.length = 0; this.byId.clear(); this.foe = null; this.hangT.clear(); }
}
