/** What a side task is made of, and the toolbox every side task gets. The director in tasks.ts runs them. */
import type { Game, SpawnOpts, TaskView } from '../core/contracts';
import { navOf } from '../rivals/nav';
import { PLAYER, type EventMap, type V3, type Vehicle } from '../core/types';
import type { Collect, CollectEvent } from './collect';
import { Gear, Tint } from './gear';
import type { LaneDriver, Route, Trail } from './road';

export interface Finish {
  won: boolean;
  /** Big words in the middle of the screen, and the joke under them. */ text: string; sub: string;
  /** 0.4 barely .. 1 good .. 2 spectacular. Scales the reward. */ quality?: number;
  /** The player drove off: no fuss, no lesson learned. */ quiet?: boolean;
  /** Where the points fly from. */ at?: V3;
}
export interface Kit {
  readonly g: Game; readonly gear: Gear; readonly trail: Trail; readonly collect: Collect; readonly scrap: Scrap;
  readonly race: boolean;
  /** 0 beginner .. 1 on fire, per task, from recent wins and losses. */ skill(id: string): number;
  /** First model that exists wins. The car belongs to the job until it is retired. */
  spawn(models: readonly string[], kind: 'rival' | 'traffic', pos: V3, heading: number, o?: SpawnOpts): Vehicle | null;
  /** Let a car go: it drives on (or lies there) and is removed once nobody is looking. */
  retire(v: Vehicle, driver?: LaneDriver | null): void;
  /** Still the car we spawned? Cars are pooled, so an old reference may belong to someone else by now. */
  mine(v: Vehicle | null): v is Vehicle;
  /** No other vehicle within r metres. */ clear(p: V3, r: number): boolean;
  /** In a race: is this on the way? Always true elsewhere. */ onCourse(p: V3): boolean;
  /** Nothing that starts another mode (crash-site rings) lies on this stretch of the route. */ open(r: Route, from: number, to: number): boolean;
  /** Which way the player is going, flat and normalised. Shared object. */ way(): V3;
}

/** A job whose place or car is further away than FAR metres, and getting further for LEAVE seconds, is over. */
const FAR = 350, LEAVE = 4;
export abstract class Job {
  abstract readonly id: string; abstract readonly title: string;
  /** May be offered in the middle of a race. */ readonly race: boolean = false;
  readonly view: TaskView = { id: '', title: '', hint: '', progress: 0, goal: 1, timeLeft: 0, target: undefined };
  protected skill = 0.35; protected t = 0; private away = 0; private lookT = 0; private was = 0; private growing = false; private wasRoad = 1e9; /** Where the arrow goes when a job has nothing to point at for a moment: never nowhere. */ private kept: V3 = { x: 0, y: 0, z: 0 };
  /** Said when the player has driven off. */ protected readonly farewell: string = 'It will manage without you.';
  constructor(protected readonly k: Kit) {}
  protected get g(): Game { return this.k.g; }
  protected get me(): Vehicle { return this.k.g.vehicles.player; }

  /** Is there a good place for this right here? Remembers it. `force` = the player or a test asked for it, so be less picky. */
  abstract plan(force: boolean): boolean;
  /** Seconds and first hint are set here. */ abstract begin(): void;
  abstract step(dt: number): Finish | null;
  /** The clock ran out. */ abstract late(): Finish;
  /** Every frame: what to show. */ draw(_alpha: number, _dt: number): void {}
  /** Always called once, however it ended. Give back every car. */ end(_won: boolean): void {}

  wreck?(e: EventMap['wreck']): void; smash?(e: EventMap['smash']): void; impact?(e: EventMap['impact']): void; nearMiss?(e: EventMap['nearMiss']): void;
  land?(e: EventMap['land']): void; bank?(lost: boolean): void; crashed?(): void; replaced?(): void; hitThing?(e: CollectEvent): void;

  open(skill: number): void { this.skill = skill; this.t = 0; this.away = this.lookT = 0; this.was = this.wasRoad = 1e9; this.growing = false; const v = this.view; v.id = this.id; v.title = this.title; v.progress = 0; v.goal = 1; v.target = undefined; v.hint = ''; }
  tick(dt: number): Finish | null { this.t += dt; this.view.timeLeft = Math.max(0, this.view.timeLeft - dt); const f = this.step(dt) ?? (this.view.timeLeft <= 0 ? this.late() : null); this.point(); return f ?? (this.strayed(dt) ? { won: false, quiet: true, text: 'TOO FAR AWAY', sub: this.farewell } : null); }
  /** A running job always points somewhere: `view.target` is never empty. */
  point(): void { const V = this.view; if (V.target) { this.kept.x = V.target.x; this.kept.y = V.target.y; this.kept.z = V.target.z; } else { if (this.t <= 0) Object.assign(this.kept, this.me.pos); V.target = this.kept; } }
  /** Metres to what this job is about. */ protected metres(): number { return this.view.target ? this.near(this.view.target) : 0; }
  /** Far away and getting further: they are not interested, and that is fine. Whoever gets nearer by road is on the way there, even while the road leads away for a while. */
  private strayed(dt: number): boolean {
    const d = this.metres(); if ((this.lookT -= dt) <= 0) { this.lookT = 0.5; this.growing = d > this.was + 0.5; this.was = d; const by = d > FAR ? this.byRoad() : 1e9; if (by < this.wasRoad - 0.5) this.growing = false; this.wasRoad = by; } this.away = d > FAR && this.growing ? this.away + dt : d > FAR ? Math.max(0, this.away - dt) : 0; return this.away > LEAVE;
  }
  /** Metres by road to it, for a place far away. */ private byRoad(): number { const p = this.view.target, n = navOf(this.g.world as never); if (!p || !n) return 1e9; const q = n.goal(p, 14); return n.distance(n.field(q), q, this.me.pos); }
  protected quiet(sub: string): Finish { return { won: false, quiet: true, text: this.title, sub }; }
  protected near(p: V3): number { const m = this.me.pos; return Math.hypot(p.x - m.x, p.z - m.z); }
  protected byMe(e: { a: Vehicle; b: Vehicle | null }, v: Vehicle): boolean { const m = this.me; return (e.a === m && e.b === v) || (e.b === m && e.a === v); }
}
export const lerpV = (o: V3, a: V3, b: V3, t: number): V3 => { o.x = a.x + (b.x - a.x) * t; o.y = a.y + (b.y - a.y) * t; o.z = a.z + (b.z - a.z) * t; return o; };

// ------------------------------------------------------------------ scrap
interface Nut { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; floor: number; a: number }
/** Glowing scrap on the road. Drive near it and it jumps into the car. Every nut is real money, right away. */
export class Scrap {
  static readonly WORTH = 3; private nuts: Nut[] = []; private free: Nut[] = []; private p: V3 = { x: 0, y: 0, z: 0 }; private combo = 0; private comboT = 0; private q = { x: 0, y: 0, z: 0, w: 1 };
  /** Collected since the last reset. */ taken = 0;
  constructor(private g: Game) {}
  get count(): number { return this.nuts.length; }
  clear(): void { while (this.nuts.length) this.free.push(this.nuts.pop()!); this.combo = this.comboT = 0; }
  drop(p: V3, vx: number, vz: number, up = 4): void {
    const g = this.g; if (this.nuts.length >= 48) this.free.push(this.nuts.shift()!); const n = this.free.pop() ?? ({} as Nut), r = g.rng;
    n.x = p.x; n.y = p.y + 0.8; n.z = p.z; n.vx = vx + r.range(-3, 3); n.vz = vz + r.range(-3, 3); n.vy = up * r.range(0.6, 1.3); n.life = 11; n.floor = g.world.groundY(p.x, p.z); n.a = r.range(0, 6.28); this.nuts.push(n);
  }
  step(dt: number): void {
    const v = this.g.vehicles.player; if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.pay();
    for (let i = this.nuts.length - 1; i >= 0; i--) {
      const n = this.nuts[i]; n.life -= dt; n.vy -= 19 * dt; n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt; n.a += dt * 3;
      if (n.y < n.floor + 0.65) { n.y = n.floor + 0.65; n.vy = n.vy < -2 ? -n.vy * 0.45 : 0; const k = Math.exp(-3 * dt); n.vx *= k; n.vz *= k; }
      const dx = v.pos.x - n.x, dy = v.pos.y + 0.6 - n.y, dz = v.pos.z - n.z, d = Math.hypot(dx, dy, dz);
      if (d < 2.6 && !v.wrecked) { this.p.x = n.x; this.p.y = n.y; this.p.z = n.z; this.take(); this.cut(i); continue; }
      if (d < 8.5 && !v.wrecked) { const k = (dt * (26 + v.speed)) / d; n.x += dx * k; n.y += dy * k; n.z += dz * k; }
      if (n.life <= 0) this.cut(i);
    }
  }
  private cut(i: number): void { this.free.push(this.nuts[i]); this.nuts[i] = this.nuts[this.nuts.length - 1]; this.nuts.pop(); }
  private take(): void {
    const g = this.g, v = g.vehicles.player; this.taken++; this.combo++; this.comboT = 0.7; g.save.d.scrap += Scrap.WORTH; g.save.touch(); v.boost = Math.min(v.boostMax, v.boost + 0.025);
    g.audio?.play('scrap', { rate: 1 + Math.min(12, this.combo) * 0.05, vol: 0.7 }); g.fx?.burst('sparks', this.p, { power: 0.3, count: 5, color: Tint.scrap });
  }
  private pay(): void { if (this.combo) { this.g.ui?.tag(`+${this.combo * Scrap.WORTH} SCRAP`, this.g.vehicles.player.pos); this.g.score?.action('task', this.combo > 1 ? `SCRAP x${this.combo}` : 'SCRAP', 40 * this.combo); } this.combo = 0; }
  draw(gear: Gear): void { for (const n of this.nuts) { const p = this.p, k = n.life < 2 ? (Math.floor(n.life * 6) & 1 ? 1 : 0.35) : 1; p.x = n.x; p.y = n.y; p.z = n.z; this.q.y = Math.sin(n.a / 2); this.q.w = Math.cos(n.a / 2); gear.put('scrap', p, this.q, k); gear.halo(p, Tint.scrap, 1.05, 0.4 * k); } }
}

// ------------------------------------------------------------------ things several jobs do
/** A big one, credited to the player. Cars, props, effects, traffic and sound all react to the event it sends. */
export function blast(g: Game, p: V3, radius: number, power: number): void { if (g.harm?.blast) g.harm.blast(p, radius, power, PLAYER, { kind: 'item' }); else g.physics.explode(p, radius, power, PLAYER); g.fx?.burst('shockwave', p, { power: radius / 11 }); }
/** Local point on a car (x right, y up, z back) in the world, blended between the last two steps. */
export function onCar(v: Vehicle, x: number, y: number, z: number, alpha: number, out: V3): V3 {
  const r = v.right, u = v.up, f = v.fwd, b = 1 - alpha;
  out.x = v.pos.x * alpha + v.prevPos.x * b + r.x * x + u.x * y - f.x * z; out.y = v.pos.y * alpha + v.prevPos.y * b + r.y * x + u.y * y - f.y * z; out.z = v.pos.z * alpha + v.prevPos.z * b + r.z * x + u.z * y - f.z * z; return out;
}
export const roofOf = (v: Vehicle): number => (v.def.half.y * 2 + 0.28) * v.mods.scale;
