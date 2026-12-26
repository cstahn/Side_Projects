/** A pretend game for scoring tests: real event bus, fake cars that move in straight lines, no physics. */
import { Events } from '../src/core/events';
import type { Game } from '../src/core/contracts';
import type { EventMap, Vehicle, VehicleDef } from '../src/core/types';
import { DEFS } from '../src/vehicle/defs';
import { createSave } from '../src/core/save';
import { createScore, type Score } from '../src/score/score';
import { PAY } from '../src/score/tuning';

export const DT = 1 / 60;
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const mods = () => ({ mass: 1, scale: 1, ram: 1, bounce: 1, gravity: 1 });

export function car(id: number, kind: Vehicle['kind'], def: string | VehicleDef = 'sedan', x = 0, z = 0): Vehicle {
  const d = typeof def === 'string' ? DEFS[def] : def;
  return {
    id, kind, def: d, pos: v3(x, 0, z), vel: v3(), ang: v3(), preVel: v3(), prevPos: v3(x, 0, z), rot: { x: 0, y: 0, z: 0, w: 1 }, prevRot: { x: 0, y: 0, z: 0, w: 1 },
    fwd: v3(0, 0, -1), right: v3(1, 0, 0), up: v3(0, 1, 0), speed: 0, fwdSpeed: 0, latSpeed: 0, grounded: 4, airTime: 0, drifting: false, driftAngle: 0, driftTime: 0,
    boosting: false, boost: 0, boostMax: 1, wetGrip: 1, health: 1, wrecked: false, wreckTime: 0, loose: false, instigator: 0, instigatorUntil: 0, mods: mods(), parts: new Uint8Array(20),
    heavy: d.role === 'heavy', sinceHit: 9, stun: 0, input: { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, paint: 0, paint2: 0, glow: 0,
  } as unknown as Vehicle;
}
/** Point a car and set it rolling. Heading 0 looks along -Z, positive turns left. */
export function drive(v: Vehicle, speed: number, heading = 0): Vehicle {
  Object.assign(v.fwd, { x: -Math.sin(heading), y: 0, z: -Math.cos(heading) }); Object.assign(v.right, { x: Math.cos(heading), y: 0, z: -Math.sin(heading) });
  Object.assign(v.vel, { x: v.fwd.x * speed, y: 0, z: v.fwd.z * speed }); v.speed = Math.abs(speed); v.fwdSpeed = speed; return v;
}

export interface Fake {
  g: Game; score: Score; me: Vehicle; list: Vehicle[]; rivals: { id: number; name: string; vehicle: Vehicle }[];
  log: { k: keyof EventMap; e: any }[]; lane: { dir: { x: number; y: number; z: number }; dist: number } | null; tags: string[]; pressed: Set<string>;
  add(v: Vehicle): Vehicle; step(n?: number): void; secs(s: number): void; of<K extends keyof EventMap>(k: K): EventMap[K][]; labels(): string[];
  /** `value` is what it should pay at force 1. */ smash(type?: string, value?: number, o?: Partial<EventMap['smash']>): void; hit(o: Vehicle, force?: number, extra?: Partial<EventMap['impact']>): void; wreck(v: Vehicle, o?: Partial<EventMap['wreck']>): void;
  crash(by?: number): void; back(): void; mode: string;
}
const KINDS: (keyof EventMap)[] = ['chainAction', 'chainBank', 'chainLost', 'chainSaved', 'streak', 'mayhem', 'nearMiss', 'driftEnd', 'jumpStart', 'land'];

/** `talent` = with the talent of that vehicle. Left out: the rules everybody plays by. */
export function fake(def = 'rivet', talent = false): Fake {
  const events = new Events(), me = car(1, 'player', talent ? def : { ...DEFS[def], talent: undefined }), list = [me], rivals: Fake['rivals'] = [], log: Fake['log'] = [], tags: string[] = [], pressed = new Set<string>();
  const f = { me, list, rivals, log, tags, pressed, lane: null, mode: 'roam' } as unknown as Fake;
  const g = {
    events, playing: true, save: createSave(null), vehicles: { list, player: me, nearby: (p: any, r: number, out: Vehicle[]) => { out.length = 0; for (const v of list) if (Math.hypot(v.pos.x - p.x, v.pos.z - p.z) <= r) out.push(v); return out; } },
    world: { nearestLane: () => (f.lane ? { lane: {}, s: 0, dist: f.lane.dist } : null), laneAt: (_l: unknown, _s: number, out: any) => { Object.assign(out.dir, f.lane!.dir); } },
    props: { defs: {} }, setpieces: { list: [{ id: 'crane', name: 'Tower Crane', routeBreaker: false }] }, rivals: { list: rivals }, modes: { get view() { return { mode: f.mode }; } },
    ui: { tag: (t: string) => tags.push(t) }, input: { pressed: (a: string) => pressed.delete(a) },
  } as unknown as Game;
  f.g = g; for (const k of KINDS) events.on(k, (e) => { log.push({ k, e: { ...(e as object) } }); });
  f.score = createScore(g); f.score.reset!();
  f.add = (v) => { list.push(v); if (v.kind === 'rival') rivals.push({ id: v.id, name: 'Nana Torque', vehicle: v }); return v; };
  f.step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      f.score.fixedUpdate!(DT);
      for (const v of list) { v.prevPos.x = v.pos.x; v.prevPos.z = v.pos.z; Object.assign(v.preVel, v.vel); v.pos.x += v.vel.x * DT; v.pos.y += v.vel.y * DT; v.pos.z += v.vel.z * DT; }
      f.score.postPhysics!(DT);
    }
  };
  f.secs = (s) => f.step(Math.round(s / DT));
  f.of = (k) => log.filter((x) => x.k === k).map((x) => x.e); f.labels = () => f.of('chainAction').map((e) => e.label);
  f.smash = (type = 'cone', value = 20, o = {}) => events.emit('smash', { type, value: value / PAY.smash, force: 1, pos: { ...me.pos }, vel: v3(), material: 'plastic', big: false, instigator: 1, ...o });
  f.hit = (o, force = 1, extra = {}) => events.emit('impact', { a: me, b: o, point: { ...o.pos }, normal: v3(0, 0, 1), speed: 20, force, instigator: 1, ...extra });
  f.wreck = (v, o = {}) => { v.wrecked = true; events.emit('wreck', { victim: v, by: 1, cause: 'ram', force: 1, pos: { ...v.pos }, ...o }); f.score.postPhysics!(0); };
  f.crash = (by = 0) => { me.wrecked = true; events.emit('wreck', { victim: me, by, cause: 'wall', force: 2, pos: { ...me.pos } }); events.emit('playerWrecked', { by }); };
  f.back = () => { me.wrecked = false; events.emit('playerReset', { instant: false }); };
  return f;
}
