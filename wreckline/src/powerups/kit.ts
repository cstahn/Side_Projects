/** Shared tools for the effects: who is who, pushing things, finding targets. No visuals in here. */
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActorId, V3, Vehicle } from '../core/types';
import { PLAYER } from '../core/types';
import type { Game } from '../core/contracts';
import { Layer } from '../core/contracts';
import { clamp } from '../core/math';
import type { PowerId } from './defs';
import type { Art } from './art';

export type EndReason = 'time' | 'done' | 'broken' | 'wreck' | 'gone' | 'reset';

/** One power-up at work. The manager steps it, asks it to draw, and tears it down. */
export interface Effect {
  readonly id: PowerId;
  readonly owner: Vehicle; readonly ownerId: ActorId;
  /** Seconds since it started. */ t: number;
  /** Seconds left on the clock the player sees. */ left: number;
  /** Ends with its owner (plate, magnet) or lives on its own (tornado, parcel). */ readonly tied: boolean;
  /** Set by anyone, at any time, even in a physics callback. The manager then calls end() at a safe moment. */ over: EndReason | null;
  /** 60 Hz, before the vehicles move. */ fixed(dt: number): void;
  /** Right after the physics step. */ post?(dt: number): void;
  /** Once per frame. */ draw?(dt: number, alpha: number): void;
  /** Pressing the button again. True = it did something. */ again?(): boolean;
  /** Is this vehicle its victim right now? (for warnings and AI) */ threatens?(v: Vehicle): boolean;
  /** The victim did what the warning said: let go of it, and leave it alone from now on. */ shaken?(v: Vehicle): void;
  /** Give everything back: bodies, meshes, lights, modified cars. Called exactly once. */ end(why: EndReason): void;
}

/** What an effect may use. One object for the whole module. */
export interface Ctx {
  readonly g: Game; readonly art: Art;
  /** Module clock in game seconds. Never jumps back, not even on a restart. */ now: number;
  /** Power-up modifiers of a car: rebuilt from 1 every step, so effects MULTIPLY into it each step and never have to undo it. */
  mod(v: Vehicle): Vehicle['mods'];
  readonly effects: readonly Effect[];
  /** Score for the player only; everybody else does it for love. */
  pay(by: ActorId, label: string, points: number, pos?: V3, mult?: number): void;
  /** Pull the camera back while something swings around the player. Call with the same v to undo. */ wide(v: Vehicle, on: boolean): void;
  say(v: Vehicle, text: string, sub?: string, tone?: 'good' | 'bad' | 'hot' | 'cool'): void;
}

const O: V3 = { x: 0, y: 0, z: 0 }, D: V3 = { x: 0, y: 0, z: 0 };
const LV: V3 = { x: 0, y: 0, z: 0 }, AV: V3 = { x: 0, y: 0, z: 0 }, J: V3 = { x: 0, y: 0, z: 0 };

/** Still the same car as when we met? Cars are pooled, so the object alone proves nothing. */
export const same = (g: Game, v: Vehicle, id: ActorId): boolean => v.id === id && g.vehicles.byId(id) === v;
/** How easily a car is thrown about: 1 = a family car, less for trucks. */
export const heft = (v: Vehicle): number => clamp(Math.pow(1500 / v.body.mass(), 0.6), 0.16, 1.2);
export const isHero = (v: Vehicle): boolean => v.kind !== 'traffic';
/** Height of the wheels above the ground, for "were you in the air?" */
export function height(g: Game, v: Vehicle): number {
  if (v.grounded > 1) return 0; O.x = v.pos.x; O.y = v.pos.y + 0.8; O.z = v.pos.z; D.x = 0; D.y = -1; D.z = 0; const h = g.physics.ray(O, D, 40, Layer.WORLD | Layer.SETPIECE, v.body); if (h) return h.dist - 0.8;
  const y = g.world.groundY(v.pos.x, v.pos.z); return Number.isFinite(y) ? v.pos.y - y : 0;
}
/** Ground height, but only if it is near the height we were at: on the skyway the street far below does not count. */
export function floorAt(g: Game, x: number, z: number, near: number): number { const y = g.world.groundY(x, z); return Number.isFinite(y) && Math.abs(y - near) < 4.5 ? y : near; }
export const airborne = (g: Game, v: Vehicle, over: number): boolean => v.grounded === 0 && (height(g, v) > over || v.airTime > 0.28);

/** Change a car's speed by dv, with credit, going through the vehicles module so stun and "loose" are right. */
export function shove(g: Game, v: Vehicle, x: number, y: number, z: number, by: ActorId): void {
  if (v.kind === 'player' && by && by !== v.id && (g.powerups as { blow?(by: ActorId, dv: number): boolean } | null)?.blow?.(by, Math.hypot(x, y, z)) === false) return; // it wants to know who that was
  const m = v.body.mass(); J.x = x * m; J.y = y * m; J.z = z * m; if (by) g.vehicles.credit(v, by); g.vehicles.kick(v, J);
}
export function spin(v: Vehicle, x: number, y: number, z: number): void { v.body.angvel(AV); AV.x += x; AV.y += y; AV.z += z; v.body.setAngvel(AV, true); }
/** Take a pod off its rails: from now on only physics moves it. */
export function unhitch(g: Game, v: Vehicle, by: ActorId): void { if (by) g.vehicles.credit(v, by); if (v.kind === 'traffic' && !v.loose) { v.loose = true; v.rig.indicator = 2; v.body.wakeUp(); } }

/** Ghost: passes through other cars (but not through walls) while it is being carried. ALWAYS undo it, cars are pooled. */
export function ghost(g: Game, v: Vehicle, on: boolean): void { v.collider.setCollisionGroups(g.physics.groups(Layer.VEHICLE, on ? Layer.WORLD | Layer.SETPIECE | Layer.PROP : Layer.ALL)); }

/** Steer a body's velocity toward a wanted one, never faster than `max` per second. */
export function servo(b: RAPIER.RigidBody, wx: number, wy: number, wz: number, max: number, dt: number): void {
  b.linvel(LV); let dx = wx - LV.x, dy = wy - LV.y, dz = wz - LV.z; const l = Math.hypot(dx, dy, dz), m = max * dt; if (l > m) { dx *= m / l; dy *= m / l; dz *= m / l; }
  LV.x += dx; LV.y += dy; LV.z += dz; b.setLinvel(LV, true);
}

const P: V3 = { x: 0, y: 0, z: 0 };
/** Loose physical junk near a place: props that were smashed, car parts. Never cars, set pieces or `skip`. */
export function chunksNear(g: Game, pos: V3, r: number, max: number, skip: Set<number>, out: RAPIER.RigidBody[]): RAPIER.RigidBody[] {
  out.length = 0; const ph = g.physics, r2 = r * r;
  ph.world.bodies.forEach((b) => {
    if (out.length >= max || !b.isDynamic() || !b.isEnabled() || skip.has(b.handle) || b.numColliders() === 0) return;
    b.translation(P); const dx = P.x - pos.x, dy = P.y - pos.y, dz = P.z - pos.z; if (dx * dx + dy * dy + dz * dz > r2) return;
    const ref = ph.ref(b.collider(0).handle); if (ref?.kind === 'debris' && ref.until !== Infinity /* a bowling ball or an iron ball stays its owner's as long as it rolls */) out.push(b);
  });
  return out;
}
export const alive = (b: RAPIER.RigidBody): boolean => b.isValid() && b.isEnabled();
/** Give loose junk our name, so what it hits next still pays. */
export function brand(g: Game, b: RAPIER.RigidBody, by: ActorId): void { const ref = g.physics.ref(b.collider(0).handle); if (ref?.kind === 'debris') { ref.instigator = by; ref.until = g.time.now + 8; } }

// ------------------------------------------------------------------ targets
/** How good a target `o` is for `v`: near and ahead is best. 0 = no. */
function appeal(v: Vehicle, o: Vehicle, range: number, behind: number): number {
  const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d > range || d < 0.5) return 0;
  const front = (dx * v.fwd.x + dz * v.fwd.z) / d; return (1 - d / range) * (front > 0.2 ? 0.55 + 0.45 * front : behind) + 0.001;
}
/** The racer (or, on an empty road, the juiciest pod) this car most wants to annoy. */
export function rivalOf(g: Game, v: Vehicle, range: number, pods = true): Vehicle | null {
  let best: Vehicle | null = null, score = 0;
  for (const o of g.vehicles.list) { if (o === v || o.wrecked || !isHero(o)) continue; const s = appeal(v, o, range, 0.3); if (s > score) { score = s; best = o; } }
  if (best || !pods) return best;
  for (const o of g.vehicles.list) { if (o === v || o.wrecked || isHero(o)) continue; const s = appeal(v, o, range, 0.08) * (1 + o.def.value / 4000); if (s > score) { score = s; best = o; } }
  return best;
}
/** Who leads the race, not counting `v`. Without a race: the best target ahead. */
export function leaderBut(g: Game, v: Vehicle, range = 400): Vehicle | null {
  const list = g.rivals.list, view = g.modes?.view; let best: Vehicle | null = null, place = 1e9;
  if (view && view.racers > 1) {
    const p = g.vehicles.player; if (p !== v && !p.wrecked && view.place > 0) { best = p; place = view.place; }
    for (const r of list) if (r.vehicle !== v && !r.vehicle.wrecked && !r.finished && r.place > 0 && r.place < place) { best = r.vehicle; place = r.place; }
    if (best && Math.hypot(best.pos.x - v.pos.x, best.pos.z - v.pos.z) < range) return best;
  }
  return rivalOf(g, v, 160);
}

/** Outline of car `v` against car `o`: roughly how far apart the bodies are, metres. Cheap, good to about 0.3 m. */
export function gap(a: Vehicle, b: Vehicle): number {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dy = Math.abs(b.pos.y - a.pos.y), sa = a.mods.scale, sb = b.mods.scale;
  const sep = (v: Vehicle, s: number, o: Vehicle, so: number) => {                                  // along v's own axes
    const f = Math.abs(dx * v.fwd.x + dz * v.fwd.z), r = Math.abs(dx * v.right.x + dz * v.right.z), c = Math.abs(o.fwd.x * v.fwd.x + o.fwd.z * v.fwd.z), n = Math.sqrt(Math.max(0, 1 - c * c));
    return Math.max(f - v.def.half.z * s - (o.def.half.z * c + o.def.half.x * n) * so, r - v.def.half.x * s - (o.def.half.z * n + o.def.half.x * c) * so);
  };
  return Math.max(sep(a, sa, b, sb), sep(b, sb, a, sa), dy - (a.def.half.y * sa + b.def.half.y * sb) * 1.6);
}

/** Is there something solid within `max` metres in this ground direction? */
export function wallNear(g: Game, from: V3, up: number, dx: number, dz: number, max: number): boolean {
  O.x = from.x; O.y = from.y + up; O.z = from.z; D.x = dx; D.y = 0; D.z = dz; const h = g.physics.ray(O, D, max, Layer.WORLD | Layer.SETPIECE); return !!h && Math.abs(h.normal.y) < 0.5;
}
export const isPlayer = (id: ActorId): boolean => id === PLAYER;
/** It is over, well done: a small green line where the warning was, never a call-out (ui/hud/alarm.ts). */
export function relief(g: Game, text: string): void { (g.ui as { relief?(t: string): void } | null)?.relief?.(text); }
/** A rival's power-up and the player's car, outside the arena: that may cost places, but never the car, and nobody is carried about for longer than TAKEN seconds. */
export const gentle = (g: Game, v: Vehicle, by: ActorId): boolean => v.kind === 'player' && by !== 0 && by !== v.id && g.modes?.view?.mode !== 'arena';
export const TAKEN = 2;
/** Wrecked by a power-up, for whom that is allowed. */
export function finishOff(g: Game, v: Vehicle, by: ActorId, force: number): void { if (gentle(g, v, by)) { v.health = Math.max(v.health, 0.3); (g.powerups as { blow?(by: ActorId, dv: number): boolean } | null)?.blow?.(by, 9); return; } g.vehicles.wreck(v, by, 'powerup', force); }
/** Whose fault is it, for the player to read. */
export function nameOf(g: Game, id: ActorId): string { if (isPlayer(id)) return 'you'; const r = g.rivals?.list.find((q) => q.id === id); return r ? r.name : g.vehicles.byId(id)?.kind === 'traffic' ? 'a stranger' : id >= 60 && id < 90 && g.vehicles.byId(id) ? 'City Recovery' /* the trucks of modes/pursuit.ts */ : 'somebody'; }
