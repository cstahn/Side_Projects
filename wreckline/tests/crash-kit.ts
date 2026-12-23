/**
 * Plays crash sites headless with real physics, so that sites can be checked and medals tuned. How to use it: docs/CRASH-SITES-v0.1.md.
 *   checkSite(site, opts)   list of mistakes (empty = sound)
 *   playSite(site, skill, opts)   one run in detail
 *   tuneSite(site, opts)    clumsy, decent and great, three seeds each: table, suggested medals, problems
 * opts.districts = modules to build (left out: the whole map of the game).
 */
import * as THREE from 'three';
import type { Game, IInput, InputAction, ModeView } from '../src/core/contracts';
import type { DriveInput, EventMap, GameSystem, V3 } from '../src/core/types';
import { Layer } from '../src/core/contracts';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createVehicles } from '../src/vehicle/vehicles';
import { createTraffic } from '../src/traffic/traffic';
import { TimeWarp } from '../src/fx/timewarp';
import { createWorld } from '../src/world/world';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import type { CrashSite } from '../src/world/districts/data';
import { DISTRICTS, type DistrictModule } from '../src/world/districts/index';
import { CrashMode } from '../src/modes/crash/run';
import { CrashBot, type Skill } from '../src/modes/crash/bot';
import { crashEvent } from '../src/modes/crash/event';
import { findWays } from '../src/modes/crash/feed';
import { SITE_LIST, siteById, tryoutSites } from '../src/modes/crash/list';
import { money } from '../src/modes/crash/prices';

// breakable things of every district, even when only one district is built
import.meta.glob('../src/world/propdefs-*.ts', { eager: true });
class Pad implements IInput {
  readonly id = 'input'; readonly drive: DriveInput = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; device: IInput['device'] = 'keyboard'; override: IInput['override'] = null; private q: InputAction[] = []; private now = new Set<InputAction>();
  pressed(a: InputAction): boolean { return this.now.has(a); } press(a: InputAction): void { this.q.push(a); } touchSteer(): void {} touchHold(): void {}
  fixedUpdate(): void { this.now.clear(); for (const a of this.q) this.now.add(a); this.q.length = 0; const o = this.override; if (o) { Object.assign(this.drive, { steer: o.steer, throttle: o.throttle, brake: o.brake, drift: o.drift, boost: o.boost, pitch: o.pitch }); for (const a of o.actions ?? []) this.now.add(a); } }
}
export interface CrashRig { g: Game; crash: CrashMode; view: ModeView; pad: Pad; bot: CrashBot; calls: string[]; captions: string[]; warp: TimeWarp; camera: THREE.PerspectiveCamera; physMs: number; steps: number; start(id: string, seed?: number, again?: boolean): void; frame(n?: number): void; secs(s: number): void; until(f: () => boolean, max: number): boolean; log: { k: keyof EventMap; e: any }[] }
export interface Opts { districts?: DistrictModule[]; seed?: number }
let up: Promise<unknown> | null = null; const rigs = new Map<string, CrashRig>();

export async function crashRig(o: Opts = {}): Promise<CrashRig> {
  if (o.districts) DISTRICTS.splice(0, DISTRICTS.length, ...o.districts); const key = DISTRICTS.map((d) => d.id).join(), had = rigs.get(key); if (had) return had; await (up ??= initRapier());
  const events = new Events(), physics = new Physics(events), rng = new Rng(1), time = { now: 0, real: 0, scale: 1, frame: 0 }, pad = new Pad(), calls: string[] = [], captions: string[] = [], noop = () => {}, warp = new TimeWarp({ v: { slowmo: true } } as never), camera = new THREE.PerspectiveCamera(50, 844 / 390, 0.1, 2000), log: CrashRig['log'] = [];
  const view: ModeView = { mode: 'pileup', title: '', phase: 'play', countdown: 0, timeLeft: null, timeUsed: 0, lap: 0, laps: 0, place: 0, racers: 1, standings: [], objective: '' };
  const g = { events, rng, time, physics, input: pad, playing: true, paused: false, save: createSave(null), settings: { v: { slowmo: true, shake: 1 } }, sky: { w: { hour: 0, rain: 0, wet: 0, storm: 0, fog: 0, cloud: 0, wind: 0 } }, fx: { reset: () => warp.cancel(), burst: noop, shake: noop, impactFrame: noop, slowmo: (s: number, t: number, e?: number) => warp.request(s, t, e) }, audio: { play: noop }, haptics: { pulse: noop }, camera: { mode: 'chase', addShake: noop, cut: noop, look: {}, focus: null }, gfx: undefined, ui: { screen: 'hud', callout: (a: string, b?: string) => calls.push(b ? `${a} | ${b}` : a), hint: noop, tag: noop }, score: { mayhem: 0, spendMayhem: () => false } } as any as Game;
  const G = g as any; G.vehicles = createVehicles(g); G.props = createProps(g); G.setpieces = createSetPieces(g); G.world = createWorld(g); G.traffic = createTraffic(g); G.gfx = { camera, post: { fade: 0, wreck: 0 }, light: noop };
  G.vehicles.autoReset = false; const host = { g, view, live: true, event: crashEvent(), tally: { wrecks: 0, smashes: 0, bestChain: 0 } }, crash = new CrashMode(host as any), bot = new CrashBot(g, () => crash); for (const k of ['wreck', 'setPieceFired', 'explosion'] as (keyof EventMap)[]) events.on(k, (e) => log.push({ k, e }));
  const S: GameSystem[] = [pad, bot as unknown as GameSystem, { id: 'driver', fixedUpdate: () => { Object.assign(g.vehicles.player.input, pad.drive); } }, { id: 'modes', fixedUpdate: (dt) => crash.step(dt) }, g.world, g.traffic, g.vehicles, g.props, g.setpieces]; let acc = 0, said = '';
  const step = () => { const dt = 1 / 60; for (const s of S) s.fixedUpdate?.(dt); const t = performance.now(); physics.step(dt); r.physMs += performance.now() - t; r.steps++; for (const s of S) s.postPhysics?.(dt); time.now += dt; };
  const r: CrashRig = {
    g, crash, view, pad, bot, calls, captions, warp, camera, physMs: 0, steps: 0, log,
    start(id, seed = 1, again = false) { rng.seed(seed * 7919 + 13); time.now = 0; acc = 0; calls.length = captions.length = log.length = 0; warp.cancel(); r.physMs = r.steps = 0; crash.clear(); g.traffic.reset?.(); const p = g.world.spawn('start'); g.vehicles.place(g.vehicles.player, p.pos, p.heading, 25, true); const e = crashEvent(id); (host as any).event = e; crash.begin(e, again); },
    frame(n = 1) { for (let i = 0; i < n; i++) { const real = 1 / 60; time.real += real; time.frame++; time.scale = warp.update(real); acc += real * time.scale; while (acc >= 1 / 60 - 1e-9) { step(); acc -= 1 / 60; } crash.frame(real, 1, real * time.scale); camera.updateMatrixWorld(); if (crash.crash.caption !== said) { said = crash.crash.caption; if (said) captions.push(said); } } },
    secs(s) { r.frame(Math.round(s * 60)); }, until(f, max) { for (let i = 0; i < max * 60; i++) { if (f()) return true; r.frame(); } return f(); },
  };
  step(); rigs.set(key, r); return r;
}

export interface Played { skill: Skill; seed: number; bill: number; medal: number; wrecks: number; heavies: number; props: number; pieces: number; blasts: number; mult: number; plan: boolean[]; encores: number; direct: number; launch: number; seconds: number; topSpeed: number; missed: boolean; camInWall: number; squeezed: number; /** Frames more than 30 m outside the site, and frames in the water. */ away: number; wet: number; /** Longest time in seconds without any new wreck or smash. */ dull: number; frames: number; cars: number; physMs: number; end: V3; lines: { text: string; amount: number }[]; captions: string[]; tip: string; /** Paid to round a finished plan up to silver. */ round: number; /** Longest time in seconds in which nothing within 50 m of the wreck moved, itself included, before the last look round. */ idle: number }
export async function playSite(site: CrashSite | string, skill: Skill, o: Opts = {}): Promise<Played> {
  if (typeof site !== 'string') tryoutSites([site]); const r = await crashRig(o), id = typeof site === 'string' ? site : site.id, seed = o.seed ?? 1; r.start(id, seed, true); r.bot.start(skill, seed * 31 + 5); let inWall = 0, tight = 0, frames = 0, cars = 0, away = 0, wet = 0, dull = 0, still = 0, broke = 0, idle = 0, moved = 0; const c = r.crash, P = () => r.g.vehicles.player.pos, H = { x: 0, y: 0, z: 0 };
  r.until(() => { if (c.phase === 'crash') { frames++; cars = Math.max(cars, r.g.vehicles.list.length); if (frames % 5 === 0) { const F = c.site!.focus, sea = (r.g.world as any).horizon?.waterAt(P().x, P().z); if (Math.hypot(P().x - F.x, P().z - F.z) > c.site!.radius + 30) away++; if (sea != null && P().y < sea + 0.2) wet++; const n = c.bill.wrecks + c.bill.props; if (n !== broke || c.director.away) { broke = n; still = c.since; } dull = Math.max(dull, c.since - still); const over = c.crash.over && c.crash.quiet >= 3.9; if (over || c.director.away || r.g.vehicles.list.some((v) => v.speed > 2.2 && Math.hypot(v.pos.x - P().x, v.pos.z - P().z) < 50)) moved = c.since; idle = Math.max(idle, c.since - moved); const q = r.camera.position; H.x = P().x - q.x; H.y = P().y + 1 - q.y; H.z = P().z - q.z; const l = Math.hypot(H.x, H.y, H.z); if (!c.director.away && c.since > 1 && l < 5.2) tight++; if (!c.director.away && l > 2) { H.x /= l; H.y /= l; H.z /= l; if (r.g.physics.ray(q, H, l - 1.5, Layer.WORLD)) inWall++; } } } return c.phase === 'bill' || c.phase === 'done'; }, 150);
  const b = c.bill, p = P(), out: Played = { skill, seed, bill: b.total, medal: c.crash.medal, wrecks: b.wrecks, heavies: b.heavies, props: b.props, pieces: b.pieces, blasts: b.blasts, mult: b.mult, plan: c.crash.plan.map((q) => q.done), encores: c.log.encores, direct: c.log.direct, launch: c.log.hitAt, seconds: c.since, topSpeed: c.log.maxSpeed, missed: c.missed, camInWall: inWall * 5, squeezed: tight * 5, away: away * 5, wet: wet * 5, dull, frames, cars, physMs: r.physMs / Math.max(1, r.steps), end: { x: Math.round(p.x), y: Math.round(p.y * 10) / 10, z: Math.round(p.z) }, lines: b.lines(), captions: [...r.captions], tip: '', round: b.round, idle }; r.bot.stop(); r.until(() => c.phase === 'done', 14); out.tip = c.crash.tip ?? ''; return out;
}
const nice = (x: number): number => { const k = 10 ** Math.floor(Math.log10(Math.max(1, x)) - 1); return Math.round(x / k) * k; };
export const row = (p: Played): string => `${p.skill.padEnd(7)}#${p.seed} ${money(p.bill).padStart(13)} medal ${p.medal} | ${String(p.wrecks).padStart(2)} wrecks (${p.direct} direct) ${p.heavies} heavy ${String(p.props).padStart(3)} props ${p.pieces} piece ${p.blasts} blasts x${p.mult} plan ${p.plan.map((x) => (x ? 'Y' : '-')).join('')} enc ${p.encores} | hit at ${p.launch.toFixed(1)}s ${Math.round(p.topSpeed * 3.6)} km/h, ${p.seconds.toFixed(0)}s, ${p.cars} cars ${p.physMs.toFixed(1)} ms${p.missed ? ' MISSED' : ''} end ${p.end.x},${p.end.z}${p.camInWall ? ` cam blocked ${p.camInWall}/${p.frames}` : ''}${p.squeezed ? ` squeezed ${p.squeezed}` : ''}${p.away ? ` away ${Math.round((100 * p.away) / p.frames)}%` : ''}${p.wet ? ` wet ${p.wet}` : ''} dull ${p.dull.toFixed(1)}s idle ${p.idle.toFixed(1)}s${p.round ? ` rounded up ${money(p.round)}` : ""}`;
export async function tuneSite(site: CrashSite | string, o: Opts & { seeds?: number[] } = {}): Promise<{ table: string; medals: [number, number, number]; problems: string[]; runs: Played[] }> {
  const runs: Played[] = []; for (const k of ['clumsy', 'decent', 'great'] as Skill[]) for (const s of o.seeds ?? [1, 2, 3]) runs.push(await playSite(site, k, { ...o, seed: s }));
  const of = (k: Skill) => runs.filter((r) => r.skill === k).map((r) => r.bill).sort((a, b) => a - b), C = of('clumsy'), D = of('decent'), G = of('great'), mid = (a: number[]) => a[a.length >> 1]; const silver = nice(Math.min(mid(D) * 0.85, G[0] * 0.8)), gold = nice(Math.max(mid(G) * 0.8, mid(D) * 1.25)), bronze = nice(Math.max(mid(C) * 0.8, silver * 0.2)), medals: [number, number, number] = [Math.min(bronze, silver * 0.6), silver, gold];
  const problems: string[] = [], M = (k: Skill) => mid(runs.filter((r) => r.skill === k).map((r) => r.medal).sort()); if (M('clumsy') > 1) problems.push(`clumsy gets medal ${M('clumsy')}, wanted 0 or 1`); if (M('decent') !== 2) problems.push(`decent gets medal ${M('decent')}, wanted 2`); if (M('great') !== 3) problems.push(`great gets medal ${M('great')}, wanted 3`);
  for (const r of runs) { if (r.missed && r.skill !== 'clumsy') problems.push(`${r.skill} #${r.seed} missed everything`); if (r.camInWall > r.frames * 0.08) problems.push(`${r.skill} #${r.seed}: wreck hidden ${r.camInWall} of ${r.frames} frames`); if (r.squeezed > r.frames * 0.1) problems.push(`${r.skill} #${r.seed}: camera squeezed against a wall ${r.squeezed} of ${r.frames} frames`); if (r.skill === 'great' && !r.plan.some(Boolean)) problems.push(`great #${r.seed} did no step of the plan`); }
  const s = siteById(typeof site === 'string' ? site : site.id)!; return { table: `${s.name}  medals now ${s.medals.map(money).join(' / ')}\n${runs.map(row).join('\n')}\nsuggested medals: ${medals.map(money).join(' / ')}`, medals, problems, runs };
}
export async function checkSite(site: CrashSite | string, o: Opts = {}): Promise<string[]> {
  if (typeof site !== 'string') tryoutSites([site]); const r = await crashRig(o), g = r.g, s = siteById(typeof site === 'string' ? site : site.id)!, bad: string[] = [], y = (p: { x: number; z: number; y?: number }) => p.y ?? g.world.groundY(p.x, p.z), ray = (a: V3, b: V3) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1; return g.physics.ray(a, { x: dx / l, y: dy / l, z: dz / l }, l, Layer.WORLD); };
  const known = SITE_LIST.find((q) => q[0] === s.id); if (!known) bad.push(`id "${s.id}" is not one of the 14`); else if (known[2] !== s.district) bad.push(`district should be ${known[2]}`);
  const lane = g.world.nearestLane({ x: s.ring.x, y: y(s.ring), z: s.ring.z }, 30); if (!lane || lane.dist > 12) bad.push(`ring is ${lane ? Math.round(lane.dist) : '30+'} m from the nearest lane`);
  const run = Math.hypot(s.launch.x - s.focus.x, s.launch.z - s.focus.z); if (run < 95 || run > 330) bad.push(`run-up of ${Math.round(run)} m`); if (Math.hypot(s.line[0].x - s.launch.x, s.line[0].z - s.launch.z) > 6) bad.push('line does not start at the launch');
  const h = Math.atan2(-(s.line[1].x - s.line[0].x), -(s.line[1].z - s.line[0].z)); if (Math.abs(Math.atan2(Math.sin(h - s.launch.heading), Math.cos(h - s.launch.heading))) > 0.3) bad.push('launch heading does not look along the line');
  for (let i = 0; i + 1 < s.line.length; i++) for (const side of [-1, 0, 1]) { const a = s.line[i], b = s.line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ox = (-(b.z - a.z) / l) * side, oz = ((b.x - a.x) / l) * side, hit = ray({ x: a.x + ox, y: y(a) + 1.1, z: a.z + oz }, { x: b.x + ox, y: y(b) + 1.1, z: b.z + oz }); if (hit && hit.normal.y < 0.6) { bad.push(`line ${i}-${i + 1} hits something solid near ${Math.round(hit.point.x)}, ${Math.round(hit.point.z)}`); break; } }
  const W = findWays(g.world, s); if (W.length < 2) bad.push(`only ${W.length} feeders`); if (!W.some((w) => w.early)) bad.push('no traffic before the crash (all lanes blocked or crossing)');
  s.shots.forEach((q, i) => { for (const [n, p] of [['from', q.from], ['to', q.to]] as const) { const o2 = { x: p.x, y: p.y, z: p.z }; if (p.y < g.world.groundY(p.x, p.z) + 0.8) bad.push(`shot ${i} ${n} is under the ground`); let near = 0; for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, t = g.physics.ray(o2, { x: Math.sin(a), y: 0, z: Math.cos(a) }, 1, Layer.WORLD); if (t) near++; } if (near > 1) bad.push(`shot ${i} ${n} is in or at a wall`); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, t = g.physics.ray(o2, { x: Math.sin(a), y: 0, z: Math.cos(a) }, 1.6, Layer.PROP); if (t) { bad.push(`shot ${i} ${n} has a prop in front of the lens`); break; } } } { const dx = q.to.x - q.from.x, dy = q.to.y - q.from.y, dz = q.to.z - q.from.z, l = Math.hypot(dx, dy, dz) || 1, t = g.physics.ray(q.from, { x: dx / l, y: dy / l, z: dz / l }, l, Layer.PROP); if (t) bad.push(`shot ${i} flies through a prop near ${Math.round(t.point.x)}, ${Math.round(t.point.z)}`); } const m = ray(q.from, q.to); if (m) bad.push(`shot ${i} flies through a wall near ${Math.round(m.point.x)}, ${Math.round(m.point.z)}`); const L = q.lookTo ?? q.look, v = ray(q.to, L); if (v && v.dist < 8) bad.push(`shot ${i} ends looking at a wall ${v.dist.toFixed(1)} m away`); });
  const total = s.shots.reduce((n, q) => n + q.seconds, 0); if (total < 4.5 || total > 7.5) bad.push(`shots last ${total.toFixed(1)} s, wanted about 6`);
  for (const t of s.targets) { if (t.label.length > 22) bad.push(`label too long: ${t.label}`); if ((t.note?.length ?? 0) > 26) bad.push(`note too long: ${t.note}`); } for (const p of s.plan) { if (p.text.length > 30) bad.push(`plan too long: ${p.text}`); if (p.kind === 'jump' && p.at && (p.radius ?? 9) < 25) bad.push(`jump step "${p.text}": it counts after 0.6 s in the air, 30 to 45 m past the lip, so give it a radius of 40`); if (p.kind === 'setpiece' && !g.setpieces.list.some((q) => q.id === p.ref)) bad.push(`no set piece "${p.ref}"`); } if (s.plan.length < 2 || s.plan.length > 3) bad.push('plan needs 2 or 3 steps');
  let n = 0; for (const p of s.parked) { n += p.count ?? 1; if (!g.vehicles.defs[p.def]) bad.push(`no vehicle "${p.def}"`); } if (n > 14) bad.push(`${n} parked pods, 14 at most`); if (!(s.medals[0] < s.medals[1] && s.medals[1] < s.medals[2])) bad.push('medals must rise'); return bad;
}
