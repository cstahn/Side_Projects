/** A tiny headless game: real physics, real vehicles, a test track. Used by tests/vehicle*.test.ts and tools/telemetry/run.mjs. */
import { Events } from '../../src/core/events';
import { Rng } from '../../src/core/rng';
import type { Game, SurfaceKind } from '../../src/core/contracts';
import { Layer } from '../../src/core/contracts';
import type { DriveInput, V3 } from '../../src/core/types';
import { initRapier, Physics } from '../../src/physics/physics';
import { createVehicles, type Vehicles } from '../../src/vehicle/vehicles';
import type { Car } from '../../src/vehicle/sim';
import type { FEEL } from '../../src/vehicle/feel';

export const DT = 1 / 60, KMH = 3.6, DEG = 180 / Math.PI;
export interface Lab { g: Game; p: Physics; vs: Vehicles; ev: Events; log: { k: string; e: any; t: number }[]; car: Car; jsMs: number; steps: number }
export interface TrackOpts { car?: string; floor?: boolean; seed?: number; log?: boolean }

/** Which mode's profile (src/vehicle/feel.ts) every new lab runs under. 'plain' = no mode at all. Set it, measure, set it back. */
export const track: { mode: keyof typeof FEEL } = { mode: 'plain' };
/** Pretend that a mode is being played. */
export const play = (L: Lab, mode: keyof typeof FEEL): void => { Object.assign(L.g, mode === 'plain' ? { modes: undefined, playing: false } : { playing: true, modes: { view: { mode: mode === 'crash' ? 'pileup' : mode === 'duel' ? 'race' : mode === 'rush' ? 'roam' : mode, phase: 'play', timeLeft: mode === 'rush' ? 60 : null, race: mode === 'duel' ? { type: 'duel' } : null, crash: { phase: mode === 'crash' ? 'crash' : 'cruise' } } } }); };

export async function lab(o: TrackOpts = {}): Promise<Lab> {
  await initRapier();
  const ev = new Events(), p = new Physics(ev), rng = new Rng(o.seed ?? 7), time = { now: 0, real: 0, scale: 1, frame: 0 };
  const g = { events: ev, physics: p, rng, time, save: { d: { car: o.car ?? 'rivet', upgrades: {} } }, world: { groundY: () => 0, resetPoint: (q: V3, h?: number) => ({ pos: { x: q.x, y: 0, z: q.z }, heading: h ?? 0 }) } } as unknown as Game;
  const L = { g, p, ev, log: [], jsMs: 0, steps: 0 } as unknown as Lab; play(L, track.mode);
  if (o.floor !== false) box(L, 0, -1, 0, 3000, 1, 3000, 'asphalt');
  const vs = createVehicles(g); (g as any).vehicles = vs; L.vs = vs; L.car = vs.player as Car;
  if (o.log !== false) for (const k of ['impact', 'scrape', 'wreck', 'partLoose', 'partGone', 'glass', 'land', 'jumpStart', 'driftEnd', 'boostStart', 'boostEnd', 'playerReset'] as const)
    ev.on(k, (e: any) => L.log.push({ k, e: k === 'scrape' ? { speed: e.speed } : e, t: time.now }));
  p.step(DT); vs.place(L.car, { x: 0, y: 0, z: 0 }, 0, 0, true); L.log.length = 0;
  return L;
}
/** Solid box: centre, half sizes, rotation about X (pitch, + = front edge up toward -Z) then Y. */
export function box(L: Lab, x: number, y: number, z: number, hx: number, hy: number, hz: number, surface: SurfaceKind = 'wall', pitch = 0, yaw = 0, roll = 0) {
  const R = L.p.R, cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  // yaw * pitch * roll
  const ax = cy * sp, ay = sy * cp, az = -sy * sp, aw = cy * cp, q = { x: ax * cr + ay * sr, y: ay * cr - ax * sr, z: aw * sr + az * cr, w: aw * cr - az * sr };
  const c = L.p.world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q).setFriction(0.8).setCollisionGroups(L.p.groups(Layer.WORLD, Layer.ALL)));
  L.p.tag(c, { kind: 'world', surface }); L.p.step(DT); return c;                      // a step, so rays can see it
}
export function mesh(L: Lab, verts: number[], idx: number[], surface: SurfaceKind = 'asphalt') {
  const c = L.p.world.createCollider(L.p.R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)).setFriction(0.8).setCollisionGroups(L.p.groups(Layer.WORLD, Layer.ALL)));
  L.p.tag(c, { kind: 'world', surface }); L.p.step(DT); return c;
}
export function step(L: Lab, n = 1, each?: (i: number) => boolean | void): number {
  for (let i = 0; i < n; i++) {
    L.vs.fixedUpdate!(DT); L.p.step(DT); L.vs.postPhysics!(DT); (L.g.time as any).now += DT; L.jsMs += L.vs.stats.ms; L.steps++;
    if (each && each(i) === true) return i + 1;
  }
  return n;
}
export const drive = (v: { input: DriveInput }, d: Partial<DriveInput>) => Object.assign(v.input, { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, d);
export const heading = (v: Car) => Math.atan2(-v.fwd.x, -v.fwd.z);
export const velHeading = (v: Car) => Math.atan2(-v.vel.x, -v.vel.z);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const count = (L: Lab, k: string) => L.log.filter((x) => x.k === k).length;
export const finite = (v: Car) => [v.pos.x, v.pos.y, v.pos.z, v.vel.x, v.vel.y, v.vel.z, v.rot.x, v.rot.y, v.rot.z, v.rot.w, v.ang.x, v.ang.y, v.ang.z].every(Number.isFinite);
