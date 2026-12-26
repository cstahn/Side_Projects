/** Shared by the mode tests: real physics, world, props, set pieces, cars, traffic, jobs, scoring, rivals, modes and respawn; pretend picture and sound. */
import type { Game, IInput, InputAction, IWorld, SpawnPoint } from '../src/core/contracts';
import type { DriveInput, EventMap, GameSystem, ModeId, SetPieceInfo, V3 } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { BRAKE, BrakePedal, dry, GasPedal, type BrakeFeel } from '../src/core/pedals';
import { initRapier, Physics } from '../src/physics/physics';
import { createVehicles } from '../src/vehicle/vehicles';
import { createTraffic, type Traffic } from '../src/traffic/traffic';
import { createScore } from '../src/score/score';
import { TimeWarp } from '../src/fx/timewarp';
import { createWorld } from '../src/world/world';
import { createProps } from '../src/world/props';
import { createHouses } from '../src/world/houses';
import { createSetPieces } from '../src/world/setpieces';
import { createTasks } from '../src/tasks/tasks';
import type { LaneGraph, RoadGraphDef } from '../src/world/lanes';
import { Bot, type BotStyle } from '../src/debug/bot';
import { Modes } from '../src/modes/modes';
import { Respawn } from '../src/modes/respawn';
import { createRivals, type Rivals } from '../src/rivals/rivals';

export function grid(n = 4, gap = 150, lanes = 2): RoadGraphDef {
  const nodes = [], roads = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) nodes.push({ id: `n${i}_${k}`, x: i * gap, z: k * gap, signal: true });
  for (let i = 0; i < n; i++) {
    roads.push({ id: `av${i}`, name: `Avenue ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${i}_${k}`) });
    roads.push({ id: `st${i}`, name: `Street ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${k}_${i}`) });
  }
  return { nodes, roads };
}
export function flatWorld(graph: LaneGraph, spawns: Record<string, SpawnPoint> = {}): IWorld {
  const start = spawns.start ?? graph.resetPoint({ x: graph.bounds.minX + 60, y: 0, z: graph.bounds.minZ }, -Math.PI / 2);
  return {
    id: 'world', data: { sites: [], races: [], collectibles: [], landmarks: [] }, lanes: graph.lanes, roads: graph.roads, bounds: graph.bounds, spawn: (n) => spawns[n] ?? start, groundY: () => 0, districtAt: () => 'glasshouse',
    nearestLane: (p: V3, m?: number) => graph.nearestLane(p, m), laneAt: (l, s, out) => graph.laneAt(l, s, out), resetPoint: (p, h) => graph.resetPoint(p, h), signal: (g, p) => graph.signal(g, p), fixedUpdate: (dt) => graph.tick(dt),
  };
}

// ------------------------------------------------------------------ pretend parts
/** `drive` is set by the test, or by the bot with the pedals of core/pedals.ts (touchGas and the others), as the real one does. */
class FakeInput implements IInput {
  readonly id = 'input'; readonly drive: DriveInput = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; readonly device: IInput['device'] = 'keyboard'; override: IInput['override'] = null; private q: InputAction[] = []; private now = new Set<InputAction>(); private gas = new GasPedal(); private foot = new BrakePedal(); private t = { on: false, steer: 0, drift: false, brake: false, news: false }; private was = false; private isNew = false; brakes: BrakeFeel = BRAKE.road;
  pressed(a: InputAction): boolean { return this.now.has(a); } press(a: InputAction): void { this.q.push(a); } touchSteer(v: number): void { this.t.on = true; this.t.steer = v; } touchHold(b: string, down: boolean): void { this.t.on = true; if (b === 'drift' || b === 'brake') this.t[b] = down; if (b === 'brake' && down) this.gas.spent(); } touchGas(down: boolean, t: number, slid = false): void { this.t.on = true; if (down) { this.gas.down(t, slid); this.t.news = true; } else this.gas.up(t); } get pedal() { return this.t.on ? this.gas.state : this.drive.boost ? 'turbo' : this.drive.throttle > 0.05 ? 'gas' : 'up'; } spent(): void { this.gas.spent(); } fresh(): boolean { return this.isNew || (this.drive.boost && !this.was); } flush(): void { this.q.length = 0; this.now.clear(); }
  /** Back to a test that sets `drive` itself. */ hands(): void { this.t = { on: false, steer: 0, drift: false, brake: false, news: false }; this.gas.cancel(); }
  fixedUpdate(): void { this.now.clear(); for (const a of this.q) this.now.add(a); this.q.length = 0; this.was = this.drive.boost; this.isNew = this.t.news; this.t.news = false; const o = this.override; if (o) { Object.assign(this.drive, { steer: o.steer, throttle: o.throttle, brake: o.brake, drift: o.drift, boost: o.boost, pitch: o.pitch }); if (o.actions) { for (const a of o.actions) this.now.add(a); o.actions.length = 0; } } else if (this.t.on) { const T = this.t, s = this.gas.state; Object.assign(this.drive, { steer: T.steer, throttle: s === 'up' ? 0 : 1, brake: this.foot.step(T.brake, 1 / 60, this.brakes), drift: T.drift, boost: s === 'turbo', pitch: 0 }); } }
}
export interface Rig {
  /** The test driver behind bot(). */ robot: Bot;
  /** From now on the player's car is driven by touch: automatic gas and steering help, both through the real function in game.ts. Use it with drive(), which then only sets input.drive. */ thumb(on?: boolean): Promise<void>;
  g: Game; modes: Modes; respawn: Respawn; input: FakeInput; rivals: Rivals; calls: string[]; sounds: string[]; hints: (string | null)[]; log: { k: keyof EventMap; e: any }[]; warp: TimeWarp; crane: SetPieceInfo;
  start(mode: ModeId, id?: string): void; frame(n?: number, /** Seconds per picture. */ real?: number): void; secs(s: number): void; until(f: () => boolean, max: number): boolean; menu(): void; drive(f: ((dt: number) => void) | null): void; /** The real test driver from src/debug. */ bot(style: BotStyle | null, seed?: number): void; of<K extends keyof EventMap>(k: K): EventMap[K][]; listeners(): number;
}
let ready: Promise<unknown> | null = null, one: (Rig & { renew(seed: number): void }) | null = null;
/** The whole game without a picture. Building the city takes seconds, so a test file has one and every test gets it wiped clean. */
export async function rig(seed = 3, /** With the houses that fall. Only counts for the first call in a test file. */ houses = false): Promise<Rig> { if (one) { one.renew(seed); return one; } return (one = await build(seed, houses)); }
async function build(seed: number, withHouses = false): Promise<Rig & { renew(seed: number): void }> {
  await (ready ??= initRapier()); const events = new Events(), physics = new Physics(events), rng = new Rng(seed), time = { now: 0, real: 0, scale: 1, frame: 0 }, input = new FakeInput(), calls: string[] = [], sounds: string[] = [], hints: (string | null)[] = [], log: Rig['log'] = [];
  const warp = new TimeWarp({ v: { slowmo: true } } as never), noop = () => {};
  const g = {
    events, rng, time, physics, input, playing: false, paused: false, save: createSave(null), settings: { v: { slowmo: true, autoDrive: false, steerHelp: false } } /* as after renew(): by hand */, rivals: null, powerups: { held: () => null, active: () => null }, tasks: null,
    props: { defs: {}, smashInRadius: () => 0 }, setpieces: null, sky: { w: { hour: 0, rain: 0, wet: 0, storm: 0, fog: 0, cloud: 0, wind: 0 }, setHour(h: number) { this.w.hour = h; }, setWeather: noop }, fx: { burst: noop, shake: noop, impactFrame: noop, slowmo: (s: number, t: number, e?: number) => warp.request(s, t, e), rush: (s: number, t: number) => warp.rush(s, t) },
    audio: { play: (n: string) => sounds.push(n), setMusicEnergy: noop }, haptics: { pulse: noop }, camera: { mode: 'chase', look: { yaw: 0, pitch: 0, dist: 7 }, addShake: noop, cut: noop }, gfx: undefined,
    ui: { screen: 'menu', callout: (a: string, b?: string) => calls.push(b ? `${a} | ${b}` : a), hint: (t: string | null) => hints.push(t), tag: noop }, startRun, endRun, setPaused(p: boolean) { (g as any).paused = p; },
  } as any as Game;
  g.save.d.stats.runs = 9; g.save.d.found = ['an-old-find'];
  const I4 = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
  const gfx = { post: { fade: 0, wreck: 0 }, camera: { matrixWorld: I4, matrixWorldInverse: I4, projectionMatrix: I4, updateMatrixWorld: noop, position: { x: 0, y: 2, z: 0, set: noop }, up: { set: noop }, lookAt: noop, rotateX: noop, rotateY: noop, rotateZ: noop, fov: 50, updateProjectionMatrix: noop } };
  (g as any).vehicles = createVehicles(g); (g as any).props = createProps(g); (g as any).setpieces = createSetPieces(g); if (withHouses) (g as any).houses = createHouses(g); (g as any).world = createWorld(g); (g as any).traffic = createTraffic(g); (g as any).tasks = createTasks(g); (g as any).score = createScore(g); (g as any).gfx = gfx; const rivals = createRivals(g); (g as any).rivals = rivals; const modes = new Modes(g); (g as any).modes = modes; const respawn = new Respawn(g);
  for (const k of ['record', 'raceLap', 'raceFinish', 'playerWrecked', 'playerReset', 'runEnd', 'toast'] as (keyof EventMap)[]) events.on(k, (e) => log.push({ k, e }));
  let ease: ((p: any) => void) | null = null, driver: ((dt: number) => void) | null = null, seedNow = seed; const robot = new Bot(g), bot = { id: 'bot', fixedUpdate: (dt: number) => (driver ? driver(dt) : robot.fixedUpdate(dt)), reset: () => robot.reset() }, cam = { id: 'cam', update: () => { const p = g.vehicles.player; g.gfx.camera.position.x = p.pos.x - p.fwd.x * 6; g.gfx.camera.position.z = p.pos.z - p.fwd.z * 6; } };
  const hands = { id: 'driver', fixedUpdate: () => { const p = g.vehicles.player; if (g.playing) { Object.assign(p.input, input.drive); input.brakes = (p as any).feel.brakes; if (ease) ease.call(g, p); else if (g.settings.v.autoDrive === false && dry(p as any, input)) input.spent(); } else { p.input.throttle = p.input.steer = 0; p.input.brake = 1; p.input.boost = p.input.drift = false; } } };
  const S: GameSystem[] = [input, bot, hands, modes, respawn, g.world, g.traffic, rivals, g.tasks, g.vehicles, g.props, g.setpieces, ...(withHouses ? [g.houses as unknown as GameSystem] : []), g.score, cam]; let acc = 0;
  /** The same steps in the same order as src/game.ts. */
  function startRun(mode: ModeId, id?: string): void {
    rng.seed((seedNow = (seedNow * 48271) % 2147483647)); time.now = 0; acc = 0; (g as any).paused = false; (g as any).playing = true; const s = g.world.spawn('start'), p = g.vehicles.player; g.setpieces.restore(); g.props.restore(); g.houses?.restore(); g.vehicles.place(p, s.pos, s.heading, 25, true);
    for (const y of S) y.reset?.(); modes.start(mode, id); g.camera.mode = 'chase'; input.flush(); (g.ui as any).screen = 'hud'; events.emit('runStart', { mode });
  }
  function endRun(): void { if (!g.playing) return; (g as any).playing = false; events.emit('runEnd', { mode: modes.view.mode }); (g.ui as any).screen = 'results'; }
  function step(): void { const dt = 1 / 60; for (const s of S) s.fixedUpdate?.(dt); physics.step(dt); for (const s of S) s.postPhysics?.(dt); if (g.playing) time.now += dt; }
  const r: Rig & { renew(seed: number): void } = {
    async thumb(on = true) { ease = on ? ((await import('../src/game')).WreckGame.prototype as any).easeCorner : null; (g as any).leanT = 0; (input as any).device = on ? 'touch' : 'keyboard'; Object.assign(g.settings.v, { autoDrive: on, steerHelp: on }); },
    renew(sd) { void r.thumb(false); r.menu(); r.frame(3); driver = null; robot.enable(false); input.override = null; input.hands(); input.flush(); seedNow = sd; rng.seed(sd); calls.length = sounds.length = hints.length = log.length = 0; g.save.reset(); g.save.d.stats.runs = 9; g.save.d.found = ['an-old-find']; /* nobody's first drive and nobody's first free roam: those have rules of their own */ g.settings.v.routeHelp = undefined as never; (g.vehicles as any).setPlayerCar('rivet'); g.rivals.clear(); rivals.visitors = 3; modes.result = null; (modes as any).seen.clear(); modes.fromRoam = modes.fromMenu = false; (modes as any).session = null; modes.setGoal(null); g.setpieces.restore(); g.props.restore(); g.houses?.restore(); },
    robot,
    g, modes, respawn, input, rivals, calls, sounds, hints, log, warp, get crane() { return g.setpieces.list.find((x) => x.id === 'crane')!; }, start: startRun,
    frame(n = 1, real = 1 / 60) { for (let i = 0; i < n; i++) { time.real += real; time.frame++; time.scale = g.paused ? 0 : warp.update(real); acc += real * time.scale; while (acc >= 1 / 60 - 1e-9) { step(); acc -= 1 / 60; } for (const s of S) s.update?.(real * time.scale, real, 1); } },
    secs(s) { r.frame(Math.round(s * 60)); }, until(f, max) { for (let i = 0; i < max * 60; i++) { if (f()) return true; r.frame(); } return f(); }, menu() { (g as any).playing = false; (g as any).paused = false; (g.ui as any).screen = 'menu'; },
    drive(f) { driver = f; input.hands(); if (!f) input.override = null; }, bot(style, sd = 7) { driver = null; robot.enable(!!style, style ?? 'racer', sd); }, of: (k) => log.filter((x) => x.k === k).map((x) => x.e), listeners: () => { let n = 0; for (const a of (events as any).map.values()) n += a.length; return n; },
  };
  physics.step(1 / 60); return r;
}
