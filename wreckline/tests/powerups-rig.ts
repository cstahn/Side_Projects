/** A small honest world for power-up tests: real physics, real cars, a flat road grid, real scoring; drawing and sound are recorded, not shown. */
import * as THREE from 'three';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { Layer, type Game } from '../src/core/contracts';
import type { EventMap, V3, Vehicle } from '../src/core/types';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createVehicles, type Vehicles } from '../src/vehicle/vehicles';
import { createScore } from '../src/score/score';
import { buildLaneGraph } from '../src/world/lanes';
import { World } from '../src/world/world';
import { createTraffic, type Traffic } from '../src/traffic/traffic';
import { createPowerups, type Powerups } from '../src/powerups/powerups';
/** A player who has driven before: the first two runs have rules of their own. */
const seasoned = (s: ReturnType<typeof createSave>): ReturnType<typeof createSave> => { s.d.stats.runs = 9; return s; };

export const DT = 1 / 60;
export interface Rig {
  g: Game; p: Powerups; v: Vehicles; me: Vehicle; phys: Physics; lights: { alive: boolean }[]; smashed: { pos: V3; r: number; by: number }[]; calls: string[]; sounds: string[]; hints: (string | null)[]; log: { k: keyof EventMap; e: any }[];
  /** Every car keeps doing this. */ auto: Map<Vehicle, (v: Vehicle) => void>;
  step(n?: number): void; secs(s: number, until?: () => boolean): boolean; car(def: string, kind: Vehicle['kind'], x: number, z: number, heading?: number, speed?: number): Vehicle;
  /** Keep a car rolling at this speed, straight on. */ cruise(v: Vehicle, speed: number): void; wall(x: number, z: number, hx: number, hz: number): void; pole(x: number, z: number): number; labels(): string[]; of<K extends keyof EventMap>(k: K): EventMap[K][];
}
export async function rig(opts: { traffic?: boolean; city?: boolean } = {}): Promise<Rig> {
  await initRapier(); const events = new Events(), phys = new Physics(events), R = phys.R, rng = new Rng(5), lights: Rig['lights'] = [], calls: string[] = [], sounds: string[] = [], hints: Rig['hints'] = [], smashed: Rig['smashed'] = [], log: Rig['log'] = [], pressed = new Set<string>(), rivals: any[] = [];
  const city = opts.city ? new World({ physics: phys } as Partial<Game>) : null;
  if (!city) { const floor = phys.world.createCollider(R.ColliderDesc.cuboid(900, 1, 900).setTranslation(0, -1, 0).setCollisionGroups(phys.groups(Layer.WORLD, Layer.ALL)).setFriction(0.8)); phys.tag(floor, { kind: 'world', surface: 'asphalt' }); }
  const graph = buildLaneGraph({ nodes: [{ id: 'a', x: 0, z: 400 }, { id: 'b', x: 0, z: -400 }, { id: 'c', x: 300, z: -400 }, { id: 'd', x: 300, z: 400 }], roads: [['main', 'a', 'b'], ['top', 'b', 'c'], ['side', 'c', 'd'], ['low', 'd', 'a']].map(([id, a, b]) => ({ id, name: id, district: 'glasshouse', lanes: 2, path: [a, b] })) } as any);
  const poles: { x: number; z: number; up: boolean }[] = [], time = { now: 0, real: 0, scale: 1, frame: 0 }, view = { mode: 'race', racers: 1, place: 0 };
  const world = city ?? { id: 'world', lanes: graph.lanes, roads: graph.roads, bounds: graph.bounds, groundY: () => 0, nearestLane: (p: V3, m?: number) => graph.nearestLane(p, m), laneAt: (l: any, s: number, o: any) => graph.laneAt(l, s, o), resetPoint: (p: V3, h = 0) => ({ pos: { ...p, y: 0 }, heading: h }), signal: () => 'go' };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const g = {
    events, rng, time, physics: phys, world, playing: true, paused: false, save: seasoned(createSave(null as never)), settings: { v: { slowmo: false, shake: 0, haptics: false, quality: 'high' } }, sky: { w: { wet: 0, rain: 0, storm: 0 } },
    gfx: { scene, camera, renderer: {}, quality: 'high', material: () => new THREE.MeshBasicMaterial(), castShadow() {}, reflect() {}, light: (_p: V3, _c: number, _i: number, _r: number, seconds?: number) => { const l = { pos: { x: 0, y: 0, z: 0 }, intensity: 1, radius: 1, alive: true, kill() { l.alive = false; } }; if (seconds === undefined) lights.push(l); return l; } },
    props: { defs: {}, smash: (i: number) => { calls.push('smash ' + i); if (poles[i]) poles[i].up = false; }, smashInRadius: (pos: V3, r: number, _p: number, by: number) => { smashed.push({ pos: { ...pos }, r, by }); return 0; } }, setpieces: { list: [], armed: null }, traffic: { panic: () => calls.push('panic'), density: 1, count: 0 }, rivals: { list: rivals }, modes: { view }, input: { pressed: (a: string) => pressed.delete(a), press: (a: string) => pressed.add(a) },
    fx: { burst: (k: string) => calls.push('fx ' + k), shake() {}, slowmo() {}, impactFrame() {} }, audio: { play: (n: string) => sounds.push(n) }, haptics: { pulse() {} }, camera: {}, ui: { tag() {}, relief: (t: string) => calls.push('relief ' + t), callout: (t: string) => calls.push('say ' + t), hint: (t: string | null) => hints.push(t) },
  } as unknown as Game;
  const G = g as any; const v = createVehicles(g); G.vehicles = v; let tr: Traffic | null = null; if (opts.traffic) { tr = createTraffic(g); if (!city) tr.streaming = false; G.traffic = tr; } G.score = createScore(g); const p = createPowerups(g); G.powerups = p; p.autoRivals = false; v.autoReset = false; p.pickups.enabled = false;
  for (const k of ['chainAction', 'wreck', 'impact', 'explosion', 'powerupGet', 'powerupUse', 'powerupEnd', 'honk', 'toast'] as (keyof EventMap)[]) events.on(k, (e) => log.push({ k, e: e && typeof e === 'object' ? { ...(e as object) } : e }));
  const auto: Rig['auto'] = new Map(); v.place(v.player, { x: 0, y: 0, z: 0 }, 0, 0, true);
  const r: Rig = {
    g, p, v, me: v.player, phys, lights, calls, sounds, hints, smashed, log, auto,
    step(n = 1) { for (let i = 0; i < n; i++) { for (const [c, f] of auto) if (v.byId(c.id) === c) f(c); G.score.fixedUpdate?.(DT); city?.fixedUpdate(DT); tr?.fixedUpdate(DT); p.fixedUpdate!(DT); v.fixedUpdate!(DT); phys.step(DT); p.postPhysics!(DT); v.postPhysics!(DT); G.score.postPhysics?.(DT); time.now += DT; p.update!(DT, DT, 1); } },
    secs(s, until) { for (let i = 0; i < Math.round(s / DT); i++) { r.step(); if (until?.()) return true; } return false; },
    car(def, kind, x, z, heading = 0, speed = 0) { const id = kind === 'rival' ? 2 + rivals.length : undefined, c = v.spawn(def, kind, { x, y: 0, z }, heading, { speed, id }); if (kind === 'rival') { rivals.push({ id: c.id, key: 'r' + c.id, name: 'Rival ' + c.id, vehicle: c, place: rivals.length + 1, lap: 0, progress: 0, grudge: 0, finished: false }); } return c; },
    cruise(c, speed) { auto.set(c, (q) => { if (q.wrecked) return; q.input.throttle = q.fwdSpeed < speed ? 1 : 0; q.input.brake = q.fwdSpeed > speed + 1.5 ? 0.6 : 0; if (q.kind !== 'traffic' && speed > 58) q.boost = 1; q.input.boost = speed > 58; }); },
    wall(x, z, hx, hz) { const c = phys.world.createCollider(R.ColliderDesc.cuboid(hx, 4, hz).setTranslation(x, 4, z).setCollisionGroups(phys.groups(Layer.WORLD, Layer.ALL))); phys.tag(c, { kind: 'world', surface: 'wall' }); },
    pole(x, z) { const i = poles.push({ x, z, up: true }) - 1, c = phys.world.createCollider(R.ColliderDesc.cylinder(3, 0.15).setTranslation(x, 3, z).setCollisionGroups(phys.groups(Layer.PROP, Layer.DEBRIS))); phys.tag(c, { kind: 'prop', index: i }); return i; },
    labels: () => log.filter((l) => l.k === 'chainAction').map((l) => l.e.label), of: (k) => log.filter((l) => l.k === k).map((l) => l.e),
  };
  r.step(30); log.length = calls.length = sounds.length = 0; return r;
}
/** Nothing left behind: bodies, joints, colliders, meshes, lights. */
export const census = (r: Rig) => { let bodies = 0; r.phys.world.bodies.forEach(() => bodies++); return { bodies, colliders: r.phys.world.colliders.len(), joints: r.phys.world.impulseJoints.len(), out: r.p['art' as never]['stats' as never]['out' as never] as number, lights: r.lights.filter((l) => l.alive).length }; };
export const flat = (v: Vehicle) => Math.hypot(v.vel.x, v.vel.z);
export const apart = (a: Vehicle, b: Vehicle) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
