/** A whole game without pictures or sound for the side task tests: real physics, cars, map, props, traffic and score, plus a pilot that drives the player. */
import type { Game } from '../src/core/contracts';
import type { EventMap, V3, Vehicle } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { clamp, headingOf, wrapPi } from '../src/core/math';
import { initRapier, Physics } from '../src/physics/physics';
import { createVehicles } from '../src/vehicle/vehicles';
import { createWorld } from '../src/world/world';
import { createProps } from '../src/world/props';
import { createTraffic } from '../src/traffic/traffic';
import { createScore } from '../src/score/score';
import { graphLanes, type LaneGraph } from '../src/world/lanes';
import { createTasks, type Tasks } from '../src/tasks/tasks';
/** A player who has driven before: the first two runs have rules of their own. */
const seasoned = (s: ReturnType<typeof createSave>): ReturnType<typeof createSave> => { s.d.stats.runs = 9; return s; };

export const DT = 1 / 60;
/** How a decent player would go about each job. */
export function tactics(r: Rig, id: string): void {
  const p = r.pilot, cur = () => r.tasks.current, tgt = () => cur()?.target ?? null; p.goal = tgt; p.pace = 46; p.boost = true; p.direct = 45; p.drift = false; p.chase = null; const j = () => r.tasks.debug.job as any;
  if (id === 'cargo') { p.pace = 34; p.direct = 34; }
  if (id === 'repo') { p.goal = null; p.pace = 58; }
  if (id === 'runaway') { p.pace = 58; p.direct = 42; p.chase = () => j()?.pod; }
  if (id === 'roadboss') { p.pace = 58; const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; p.direct = 400; p.goal = () => { const b = j(); return b?.r ? b.r.at(r.g, b.d + 9 + r.me.speed * 0.5, o).pos : null; }; }
  if (id === 'showtime') { p.drift = true; p.pace = 34; p.direct = 20; if (j()?.act === 'near') { p.pace = 40; p.direct = 130; p.drift = false; p.goal = () => skim(r); } }
  if (id === 'bowling') { p.pace = 50; p.direct = 60; }
  if (id === 'lightsout') { p.direct = 60; p.pace = 36; p.boost = false; }
  if (id === 'domino') { p.pace = 58; p.direct = 40; p.chase = () => j()?.pods.find((v: Vehicle) => !v.wrecked && v.pos === tgt()); }
}
/** Aim just past the side of the next pod ahead: a near miss, not a hit. */
const past = { x: 0, y: 0, z: 0 };
function skim(r: Rig): V3 | null {
  const v = r.me; let best: Vehicle | null = null, bd = 120; for (const o of r.g.vehicles.list) { if (o === v || o.wrecked) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, al = dx * v.fwd.x + dz * v.fwd.z, la = Math.abs(dx * v.right.x + dz * v.right.z); if (al < 5 || la > al * 0.5 + 4 || al > bd) continue; bd = al; best = o; }
  if (!best) return r.tasks.current?.target ?? null; const la = (best.pos.x - v.pos.x) * v.right.x + (best.pos.z - v.pos.z) * v.right.z, s = (la > 0 ? -1 : 1) * (best.def.half.x + v.def.half.x + 0.75), k = Math.min(1, bd / 50); past.x = best.pos.x + best.vel.x * k + v.right.x * s; past.z = best.pos.z + best.vel.z * k + v.right.z * s; return past;
}
export interface Rig {
  g: Game & { [k: string]: any }; tasks: Tasks; me: Vehicle; graph: LaneGraph; said: { text: string; sub?: string; tone?: string }[]; heard: string[]; ends: EventMap['taskEnd'][]; starts: EventMap['taskStart'][]; toasts: EventMap['toast'][]; log: { k: string; e: any }[];
  pilot: Pilot; auto: boolean; steps: number; view: { mode: string; phase: string; timeLeft: number | null; route?: V3[]; next?: V3 };
  step(n?: number): void; secs(s: number, until?: () => boolean): boolean; put(x: number, z: number, h: number, speed?: number): void; road(id: string, s: number, speed?: number): void; run(): void;
}
export async function rig(o: { traffic?: number; seed?: number; car?: string } = {}): Promise<Rig> {
  await initRapier(); const events = new Events(), rng = new Rng(o.seed ?? 5), said: Rig['said'] = [], heard: string[] = [], view: Rig['view'] = { mode: 'roam', phase: 'play', timeLeft: null };
  const g: any = {
    events, rng, time: { now: 0, real: 0, scale: 1, frame: 0 }, settings: { v: { flashes: true } }, save: seasoned(createSave(null)), playing: true, paused: false, modes: { view }, setpieces: { list: [], armed: null },
    assets: { has: () => false }, rivals: { list: [] }, powerups: { held: () => null, active: () => null }, fx: { burst() {}, shake() {}, slowmo() {}, impactFrame() {} }, audio: { play: (n: string) => heard.push(n) }, haptics: { pulse() {} },
    ui: { callout: (text: string, sub?: string, tone?: string) => said.push({ text, sub, tone }), tag() {}, hint() {} }, camera: {}, input: { pressed: () => false },
  };
  g.physics = new Physics(events); g.vehicles = createVehicles(g); g.props = createProps(g);
  const lamps: { x: number; y: number; z: number; prop: number; off: boolean }[] = [], add = g.props.add.bind(g.props); g.props.add = (type: string, p: V3, ...rest: any[]) => { const i = add(type, p, ...rest); if (/lamp|light|neon/.test(type)) lamps.push({ x: p.x, y: p.y, z: p.z, prop: i, off: false }); return i; };
  const world = createWorld(g) as any; g.world = world; g.gfx = { lamps };
  g.traffic = createTraffic(g); g.traffic.density = o.traffic ?? 1; if (o.traffic === 0) g.traffic.setEnabled(false); g.score = createScore(g); const tasks = createTasks(g); g.tasks = tasks; if (o.car) g.vehicles.setPlayerCar(o.car);
  const S = [world, g.traffic, tasks, g.vehicles, g.props, g.score], R = { g, tasks, me: g.vehicles.player, graph: world.graph, said, heard, ends: [], starts: [], toasts: [], log: [], auto: false, steps: 0, view } as unknown as Rig;
  events.on('taskEnd', (e) => R.ends.push(e)); events.on('taskStart', (e) => R.starts.push(e)); events.on('toast', (e) => R.toasts.push(e)); R.pilot = new Pilot(R); let down = 0;
  R.step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      R.steps++; if (R.auto) R.pilot.step(DT); for (const s of S) s.fixedUpdate?.(DT); g.physics.step(DT); for (const s of S) s.postPhysics?.(DT); g.time.now += DT; g.time.real += DT;
      if (R.me.wrecked) { down += DT; if (down > 1.6) { const p = world.resetPoint(R.me.pos, headingOf(R.me.fwd.x, R.me.fwd.z)); g.vehicles.place(R.me, p.pos, p.heading, 21, true); } } else down = 0;
    }
  };
  R.secs = (s, until) => { for (let i = 0; i < s / DT; i++) { R.step(); if (until?.()) return true; } return false; };
  R.put = (x, z, h, speed = 0) => { g.vehicles.place(R.me, { x, y: world.groundY(x, z), z }, h, speed, true); R.pilot.clear(); };
  R.road = (id, s, speed = 20) => { const l = graphLanes(world.lanes).find((q) => q.road === id && q.kind === 'road' && q.len > s)!, a = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; world.laneAt(l, s, a); R.put(a.pos.x, a.pos.z, headingOf(a.dir.x, a.dir.z), speed); };
  R.run = () => { for (const s of S) s.reset?.(); const p = world.spawn('start'); R.put(p.pos.x, p.pos.z, p.heading, 25); g.time.now = 0; events.emit('runStart', { mode: view.mode as any }); };
  R.run(); return R;
}

/** Drives like a decent player: takes the lanes to get somewhere, goes straight for things that are close. */
export class Pilot {
  goal: (() => V3 | null | undefined) | null = null; /** m/s it dares. */ pace = 40; boost = false; /** The car it is after, if any. */ chase: (() => Vehicle | null | undefined) | null = null; direct = 45; drift = false; hold = false;
  private pts: V3[] = []; private i = 0; private plan = 0; private rev = 0; private stuck = 0; private roam: number | null = null;
  constructor(private r: Rig) {}
  clear(): void { this.pts.length = 0; this.plan = 0; this.i = 0; }
  step(dt: number): void {
    const { me: v, graph } = this.r, inp = v.input; inp.drift = false; inp.boost = false; inp.brake = 0; if (this.hold) { inp.throttle = 0; inp.brake = v.speed > 0.5 ? 1 : 0; inp.steer = 0; return; }
    const t = this.goal?.() ?? null; let x: number, z: number, far = 1e3; const h = headingOf(v.fwd.x, v.fwd.z);
    if (t && (far = Math.hypot(t.x - v.pos.x, t.z - v.pos.z)) < this.direct) { const o = this.chase?.() ?? null, lead = o ? Math.min(1.2, far / 45) : 0; x = t.x + (o ? o.vel.x * lead : 0); z = t.z + (o ? o.vel.z * lead : 0); this.plan = 0; }
    else {
      this.plan -= dt; if (this.plan <= 0 || this.i >= this.pts.length - 1) {
        this.plan = 1.2; const a = graph.nearestLane(v.pos, 60, h); let to = this.roam; if (t) to = graph.nearestLane(t, 60, undefined, true)?.lane.id ?? null; else if (to === null || this.i >= this.pts.length - 2) to = this.roam = Math.floor(this.r.g.rng.next() * graph.lanes.length);
        const path = a && to !== null ? graph.path(a.lane.id, to, { fromS: a.s }) : null; this.pts = path ? graph.pathPoints(path.ids, 7) : []; this.i = 0; let bd = 1e9; for (let k = 0; k < Math.min(60, this.pts.length); k++) { const d = Math.hypot(this.pts[k].x - v.pos.x, this.pts[k].z - v.pos.z); if (d < bd) { bd = d; this.i = k; } }
      }
      const look = 7 + v.speed * 0.45; while (this.i < this.pts.length - 1 && Math.hypot(this.pts[this.i].x - v.pos.x, this.pts[this.i].z - v.pos.z) < look) this.i++;
      const p = this.pts[this.i]; if (!p) { inp.throttle = 0.6; inp.steer = 0; return; } x = p.x; z = p.z;
    }
    const e = wrapPi(headingOf(x - v.pos.x, z - v.pos.z) - h), a = Math.abs(e); inp.steer = clamp(-e * 2.4, -1, 1); const o = this.chase?.() ?? null, near = o && far < 45; const want = a > 1 ? 11 : a > 0.45 ? 18 : a > 0.25 ? 28 : near ? Math.min(this.pace, o.speed + 9 + far * 0.8) : this.pace;
    inp.throttle = v.speed < want ? 1 : 0; inp.brake = v.speed > want + 5 ? 0.8 : 0; inp.boost = this.boost && a < 0.25 && v.boost > 0.1; inp.drift = this.drift && a > 0.4 && v.speed > 15;
    this.stuck = v.speed < 1.5 ? this.stuck + dt : 0; if (this.stuck > 1) { this.rev = 1; this.stuck = 0; } if (this.rev > 0) { this.rev -= dt; inp.throttle = 0; inp.brake = 1; inp.steer = -inp.steer; }
    void far;
  }
}
