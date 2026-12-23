/**
 * DEMOLITION ARENA: three minutes, no road. Damage pays, wrecks pay a lot, wrecks in a row pay more, being wrecked costs.
 * Bodywork grows back when you keep out of trouble for a few seconds, or at once with any power-up.
 * Whoever leads has a price on his head (wrecking him pays half as much again), and small cars earn more for wrecking big ones.
 * Last half minute: double damage. Never wrecked at all: a bonus worth a wreck and a half.
 * Nobody leaves: high on the bank everybody is pushed back down, and who hangs there is put on the floor. The arrow stays on the nearest enemy, a car
 * that comes back stands in front of one, and whoever has had no contact for six seconds gets a visit.
 */
import { Layer, type RunResult } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import { buildBowl, type Bowl } from './courses';
import { tierFor, type EventDef } from './events';
import type { Modes, Rules, Spot } from './modes';
import { headline } from './voice';
import { has, Sweep } from '../vehicle/talents';

export interface Fighter { id: number; name: string; color: number; v: Vehicle; score: number; wrecks: number; downs: number; row: number; rowT: number; you: boolean; downT: number; calm: number; place_: number }
/** Arena points. Damage is paid per unit of scoring force (0..3 per hit). */
export const PAY = { damage: 90, /** Part of it for a hit that was somebody else's idea: they are dented too. */ back: 0.35, pod: 60, wreck: 500, heavy: 900, rowStep: 0.5, rowMax: 2.5, bounty: 1.5, rowTime: 10, downed: 250, whole: 750, double: 30 } as const;
/** Below a quarter of your weight it is no fight any more, and pays accordingly. Only the bus and the tanker are that big. */ const THUG = 0.24;
const EYE: V3 = { x: 0, y: 0, z: 0 };
/** How far behind, and how far off the tail (radians), an enemy may be for the car to find him by itself. */ const TAIL = { far: 34, wide: 0.75 } as const;
const HEAL = { wait: 4.5, rate: 0.07, power: 0.35 } as const;

/** Seconds the arrow stays on one enemy at the very least, unless that one is wrecked. */
const HOLD = 6;
export class Arena implements Rules {
  readonly grid = true; readonly outro = 3; readonly wreckShow = 2.6;
  bowl!: Bowl; readonly fighters: Fighter[] = []; private order: Fighter[] = []; private byId = new Map<number, Fighter>(); private me!: Fighter;
  double = false; private sweep_ = new Sweep(); private e!: EventDef; private n = 0; private lead = 0; private outT = 0; private told = false; private src: unknown = null; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 }; private heavyT = 0; private guests: Vehicle[] = []; private alone = 0; private foe: Fighter | null = null; private foeT = 0; private foeAge = 0; private hangT = new Map<number, number>(); private kingT = 0; private scoldT = -99; private tv: V3 = { x: 0, y: 0, z: 0 };
  constructor(private m: Modes) {
    const g = m.g, on = () => m.live && m.event.mode === 'arena' && m.view.phase === 'play';
    g.events.on('impact', (e) => {
      if (!on() || !e.b) return; const by = this.byId.get(e.instigator); if (!by) return; const P = this.me?.v; if (P && (e.a === P || e.b === P) && this.byId.has(e.a === P ? e.b.id : e.a.id)) { this.alone = 0; if (!by.you && !P.wrecked) this.pay(this.me, PAY.damage * PAY.back * clamp(e.force, 0, 3)); } const hit = e.a.id === by.id ? e.b : e.b.id === by.id ? e.a : e.b; if (hit.id === by.id || hit.wrecked) return; const f = this.byId.get(hit.id);
      this.pay(by, (f ? PAY.damage : PAY.pod * 0.5) * clamp(e.force, 0, 3));
    });
    g.events.on('wreck', (e) => {
      if (!on()) return; const f = this.byId.get(e.victim.id), by = this.byId.get(e.by);
      if (by && by !== f) {
        by.wrecks++; by.row = by.rowT > 0 ? by.row + 1 : 1; by.rowT = PAY.rowTime; const k = Math.min(PAY.rowMax, 1 + (by.row - 1) * PAY.rowStep), top = !!f && this.order[0] === f && f.score > 1000, worth = (f ? PAY.wreck * this.pluck(by.v, f.v) * (top ? PAY.bounty : 1) : e.victim.heavy ? PAY.heavy : PAY.pod) * k; this.pay(by, has(by.v, 'longvehicle') ? this.sweep_.pay(g.time.now, worth) : worth); if (by.you && top) this.m.say('bounty', 'hot', 1);
        if (by.you && f && by.row >= 2) this.m.say('hatTrick', 'hot', 2, String(by.row));
      }
      if (f) { f.downs++; f.row = 0; f.rowT = 0; f.downT = 0; f.score = Math.max(0, f.score - PAY.downed); if (f.you) g.ui.tag(`-${PAY.downed}`, f.v.pos); }
    });
    g.events.on('powerupGet', (e) => { if (!on()) return; const f = this.byId.get(e.v.id); if (!f || e.v.wrecked) return; g.vehicles.repair(e.v, HEAL.power); if (f.you && e.v.health < 0.9) this.m.say('patched', 'good', 4); });
  }
  /** Picking on somebody your own size: an armoured van gets less for squashing a hatchback than the other way round. */
  private pluck(a: Vehicle, b: Vehicle): number { const k = b.def.handling.mass / a.def.handling.mass; return clamp(Math.pow(k, 0.4) * (k < THUG ? Math.pow(k / THUG, 2) : 1), 0.12, 1.6); }
  private pay(f: Fighter, p: number): void { const n = Math.round(p * (this.double ? 2 : 1)); f.score += n; if (f.you && n >= 40) this.m.g.ui.tag(`+${n}`, f.v.pos); }

  begin(e: EventDef): void {
    const g = this.m.g, view = this.m.view, P = g.vehicles.player; this.e = e; if (this.src !== g.world.lanes) { this.src = g.world.lanes; this.bowl = buildBowl(g.world, e.district, 8); this.sweep(this.bowl); }
    const B = this.bowl, keys = (e.rivals ?? []).slice(0, Math.min(7, B.spawns.length - 1)); g.traffic.density = B.walled ? e.traffic : Math.max(e.traffic, 0.3);
    this.m.place(P, B.spawns[0], 0); (g.rivals as { tier?: string }).tier = tierFor(e, g.save.d.level); (g.rivals as { push?: number }).push = 0; g.rivals.spawnGrid(keys, B.spawns.slice(1, keys.length + 1));
    const F = this.fighters; F.length = 0; this.byId.clear(); this.guests.length = 0; const add = (id: number, name: string, color: number, v: Vehicle, you: boolean) => { const f: Fighter = { id, name, color, v, score: 0, wrecks: 0, downs: 0, row: 0, rowT: 0, you, downT: 0, calm: 0, place_: 1 }; F.push(f); this.byId.set(id, f); this.m.hold(v, v.pos.x, v.pos.z); return f; };
    this.me = add(P.id, 'You', P.paint, P, true); for (const r of g.rivals.list) add(r.id, r.name, r.color, r.vehicle, false);
    const R = g.rivals as { setArena?: (centre: V3, radius: number, walled?: boolean) => void }; R.setArena?.(B.centre, B.radius, B.walled);
    this.order = [...F]; this.n = 0; this.double = this.told = false; this.sweep_.reset(); this.lead = 0; this.outT = 0; this.heavyT = 20; this.alone = 0; this.foe = null; this.foeT = this.foeAge = 0; this.hangT.clear(); this.kingT = 0; this.scoldT = -99; view.racers = F.length; view.objective = 'Wrecks pay. Full speed, or hold BRAKE and ram tail first'; this.tipT = this.waitT = 0; this.tips = Object.entries(g.save.d.events).reduce((n, [k, x]) => n + (k.startsWith('arena-') ? x.stars : 0), 0) < 4 ? 2 : 0; this.publish();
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
    if (!this.double && view.timeLeft! <= PAY.double) { this.double = true; view.objective = 'DOUBLE DAMAGE'; this.m.say('double', 'hot'); g.audio.play('mayhem_ready'); g.audio.setMusicEnergy(1); }
    if (this.m.clock(dt)) {
      if (this.me.downs === 0 && this.me.score > 0) this.me.score += PAY.whole; this.publish(); const n = this.me.place_; g.fx.slowmo(0.25, 1.2, 0.5); g.audio.play(n <= 3 ? 'finish_win' : 'finish_lose');
      if (this.me.downs === 0) this.m.say('whole', 'good'); else if (n === 1) this.m.say('king', 'good'); else this.m.say('time', 'cool'); this.m.flag();
    }
  }
  /** Steering help: with the wheel let go the car leans gently towards the nearest one in front of the bonnet, 25 degrees and 40 m at most. */
  private lean(): void {
    const g = this.m.g, p = this.me.v, I = p.input; if (!g.settings.v.steerHelp || g.input.override || p.wrecked || p.grounded < 3 || p.fwdSpeed < 6 || I.drift || Math.abs(I.steer) > 0.08) return; let e = 0, bd = 40;
    for (const f of this.fighters) { if (f.you || f.v.wrecked) continue; const dx = f.v.pos.x - p.pos.x, dz = f.v.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d >= bd || Math.abs(f.v.pos.y - p.pos.y) > 5) continue; const t = Math.min(0.5, d / Math.max(12, p.speed)), a = wrapPi(headingOf(dx + f.v.vel.x * t, dz + f.v.vel.z * t) - headingOf(p.fwd.x, p.fwd.z)); if (Math.abs(wrapPi(headingOf(dx, dz) - headingOf(p.fwd.x, p.fwd.z))) > 0.44) continue; bd = d; e = a; }
    if (bd < 40) I.steer = clamp(-e * 1.1, -0.38, 0.38);
  }
  /**
   * Going backwards, the thumb keeps its sides: right always turns the car to the right, on the brakes, through standstill and in reverse. By then the
   * picture looks back (camera.ts), so right is also right on the screen. Nothing turns round while the thumb stays down. Thumb in the middle: the tail
   * finds whoever is behind by itself. Robots and the other drivers steer like a real car and are left alone.
   */
  private backwards(): void {
    const v = this.me.v, I = v.input; if (this.m.g.input.override || v.wrecked || v.fwdSpeed > -0.3) return; const hand = I.steer, free = 1 - clamp(Math.abs(hand) / 0.3, 0, 1); I.steer = -hand;
    if (free > 0) { const o = this.behind(TAIL.far, TAIL.wide); if (o) { const t = clamp(this.d / Math.max(10, v.speed), 0, 0.8), x = o.pos.x + o.vel.x * t - v.pos.x, z = o.pos.z + o.vel.z * t - v.pos.z, l = Math.hypot(x, z) || 1; I.steer += clamp(((x * v.right.x + z * v.right.z) / l) * 2.4, -0.8, 0.8) * free; } }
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
  /** The upper half of the bank pushes back, harder the higher you are. The gates are no way out either. */
  private bank(dt: number): void {
    const O = this.bowl.oval!, g = this.m.g; for (const f of this.fighters) {
      const v = f.v, dx = v.pos.x - O.x, dz = v.pos.z - O.z, u = Math.hypot(dx / O.rx, dz / O.rz), over = u > 1 ? (1 - 1 / u) * Math.hypot(dx, dz) : 0; if (over < 1) { this.hangT.set(v.id, 0); continue; }
      let nx = dx / (O.rx * O.rx), nz = dz / (O.rz * O.rz); const l = Math.hypot(nx, nz); nx /= l; nz /= l; const k = clamp((over - 3) / 6, 0, 1.8);
      v.body.linvel(this.tv); if (this.tv.y > 7 && v.grounded > 0) { const q = 1 - (Math.min(1, 9 * dt) * (this.tv.y - 7)) / this.tv.y, o = (this.tv.x * nx + this.tv.z * nz) * (1 - q); this.tv.y *= q; this.tv.x -= nx * o; this.tv.z -= nz * o; v.body.setLinvel(this.tv, true); } // the bank is a wall for heavy cars, not a ramp
      if (k > 0) { const out = Math.max(0, this.tv.x * nx + this.tv.z * nz), push = Math.min(out + 4, (k * 26 + out * k * 5) * dt); this.tv.x -= nx * push; this.tv.z -= nz * push; if (over > 12 && this.tv.y > 0) this.tv.y *= 1 - 4 * dt; v.body.setLinvel(this.tv, true); }
      if (v.wrecked) continue; if (k > 0 && v.fwd.x * nx + v.fwd.z * nz > -0.35) { // the wall also turns the nose: along it at first, then back down to the others
        const tx = -nz, tz = nx, s = v.fwd.x * tx + v.fwd.z * tz < 0 ? -1 : 1, e = wrapPi(headingOf(tx * s - nx * 0.75, tz * s - nz * 0.75) - headingOf(v.fwd.x, v.fwd.z)); v.body.angvel(this.tv); this.tv.y += (clamp(e * 4, -3.4, 3.4) - this.tv.y) * Math.min(1, 6 * dt * Math.min(1, k + 0.35)); v.body.setAngvel(this.tv, true);
      }
      const slow = over > 3 && (v.speed < 4 || v.up.y < 0.4 || over > 12), t = slow ? (this.hangT.get(v.id) ?? 0) + dt : 0; this.hangT.set(v.id, t); if (t < (over > 12 ? 0.6 : 1.1)) continue; this.hangT.set(v.id, 0); const s = f.you ? this.spot() : this.quiet(v); this.m.place(v, s, s.speed); if (f.you) g.camera.cut();
    }
  }
  /** The arrow: the nearest enemy. It stays on them until they are out, for six seconds at least; after that it goes to somebody who has been clearly nearer for a second. */
  private enemy(dt: number): void {
    const v = this.m.view, p = this.me.v, far = (f: Fighter) => Math.hypot(f.v.pos.x - p.pos.x, f.v.pos.z - p.pos.z); let best: Fighter | null = null, bd = 1e9; for (const f of this.fighters) if (!f.you && !f.v.wrecked) { const d = far(f); if (d < bd) { bd = d; best = f; } }
    if (!this.foe || this.foe.v.wrecked || !this.byId.has(this.foe.id)) { this.foe = best; this.foeT = this.foeAge = 0; } else if ((this.foeAge += dt) >= HOLD && best && best !== this.foe && bd < far(this.foe) * 0.6 - 4) { if ((this.foeT += dt) > 1) { this.foe = best; this.foeT = this.foeAge = 0; } } else this.foeT = 0;
    v.next = this.foe?.v.pos; v.nextName = this.foe?.name; v.left = this.foe ? far(this.foe) : undefined;
  }
  /** Back in: a free starting place with an enemy in plain sight, facing them. */
  private front(): Spot {
    const B = this.bowl, o = this.spot_, g = this.m.g, me = this.me.v; let best = -1, bc = 1e9, bh = 0, who: Fighter | null = null; for (let i = 0; i < B.spawns.length; i++) { const s = B.spawns[i]; let near = 99, foe: Fighter | null = null, fd = 1e9; for (const f of g.vehicles.list) if (f !== me) near = Math.min(near, Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z)); for (const f of this.fighters) if (!f.you && !f.v.wrecked) { const d = Math.hypot(f.v.pos.x - s.pos.x, f.v.pos.z - s.pos.z); if (d < fd) { fd = d; foe = f; } }
      if (!foe) continue; const h = headingOf(foe.v.pos.x - s.pos.x, foe.v.pos.z - s.pos.z), c = Math.abs(fd - 30) + (near < 9 ? 60 : 0) + (this.sees(s.pos, foe.v) ? 0 : 35); if (c < bc) { bc = c; best = i; bh = h; who = foe; } }
    if (best < 0) return this.quiet(me); this.foe = who; this.foeT = this.foeAge = 0; if (who) { const V = this.m.view, w = who as Fighter; V.next = w.v.pos; V.nextName = w.name; V.left = Math.hypot(w.v.pos.x - B.spawns[best].pos.x, w.v.pos.z - B.spawns[best].pos.z); } /* the arrow knows at once */ Object.assign(o.pos, B.spawns[best].pos); o.heading = B.walled ? bh : headingOf(B.centre.x - o.pos.x, B.centre.z - o.pos.z); o.speed = 18; return o;
  }
  private sees(p: V3, v: Vehicle): boolean { const d = this.tv, l = Math.hypot(v.pos.x - p.x, v.pos.y - p.y, v.pos.z - p.z) || 1; d.x = (v.pos.x - p.x) / l; d.y = (v.pos.y - p.y) / l; d.z = (v.pos.z - p.z) / l; EYE.x = p.x; EYE.y = p.y + 1.3; EYE.z = p.z; return !this.m.g.physics.ray(EYE, d, l - 3, Layer.WORLD | Layer.SETPIECE); }
  /** Without a wall round it, the Bowl is a place you may leave, but nobody will pay you out there. */
  private leash(dt: number): void {
    const p = this.me.v, B = this.bowl, d = Math.hypot(p.pos.x - B.centre.x, p.pos.z - B.centre.z), out = d > B.radius + (B.walled ? 18 : 30); if (out) { this.m.view.next = B.centre; this.m.view.nextName = 'Back inside'; this.m.view.left = d; } if (!out) { if (this.told) { this.told = false; this.m.g.ui.hint(null); } this.outT = 0; return; }
    this.outT += dt; if (!this.told && this.outT > 1) { this.told = true; if (this.m.view.timeUsed - this.scoldT > 20) { this.scoldT = this.m.view.timeUsed; this.m.say('outside', 'bad', 2); } this.m.g.ui.hint('BACK TO THE BOWL'); } if (this.outT > (B.walled ? 2.5 : 5) && !p.wrecked) { const s = this.front(); this.m.place(p, s, 16); this.m.g.camera.cut(); this.outT = 0; }
  }
  /** Heavy events: every so often a gold-striped lorry drives in and wonders where it is. */
  private visitors(dt: number): void {
    if (!this.e.heavies || (this.heavyT -= dt) > 0) return; this.heavyT = 26; const g = this.m.g, old = this.guests[0]; if (this.guests.length >= 2 && old) { if (g.vehicles.byId(old.id) === old) g.vehicles.despawn(old); this.guests.shift(); }
    const s = this.quiet(null), v = g.vehicles.spawn(g.rng.chance(0.5) ? 'mixer' : 'tanker', 'traffic', s.pos, s.heading, { speed: 14, paint: 0xe8ecf5, paint2: 0xffb21e }); v.input.throttle = 0.7; this.guests.push(v);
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
