/**
 * RACE: midnight, the whole city is the track, nobody tells you which way to go. Checkpoints are columns of light; between them every
 * way is allowed. Who has taken what is booked by OpenRace (src/rivals/open.ts), which rivals read too. This file runs the event around it:
 * grid, places, gaps, columns, route help, what the map shows, pursuit, the finish. No wrong-way nagging, no walls.
 */
import { pathOf } from './path';
import { Cost } from './cost';
import type { CheckpointView, Game, RaceView, RunResult } from '../core/contracts';
import type { SetPieceInfo, V3, Vehicle } from '../core/types';
import type { SpawnPoint } from '../core/contracts';
import type { RaceDef } from '../world/districts/data';
import { Layer } from '../core/contracts';
import { clamp, headingOf, wrapPi } from '../core/math';
import { navOf, type Nav, type Taste } from '../rivals/nav';
import { facing, guided, OpenRace, WIDE, Way, type Entry } from '../rivals/open';
import { tasteOf } from '../rivals/taste';
import type { Car } from '../vehicle/sim';
import { SHOT } from '../vehicle/sim';
import { HOT } from '../vehicle/talents';
import { Mark } from './columns';
import { tierFor, type EventDef } from './events';
import { bandOf, edgeOf, formOf, nextForm, paceOf } from './form';
import { Guide } from './guide';
import { ahead, Bends, firstBend, forward, Metres, Net, Rejoin, Sign, slalom, under } from './lead';
import { Steady } from './steady';
import { ladderResult, stake, tierOfDuel, winsOf } from './duel';
import type { Modes, Rules, Spot } from './modes';
import { Pursuit } from './pursuit';
import { SHOWN } from './races';
import { backUp, footing, inSight, settle, straightOn } from './streets';
import { headline, ordinal } from './voice';

export interface Racer { id: number; name: string; color: number; v: Vehicle; e: Entry; done: boolean; place: number; you: boolean; gap: number; /** Seconds in front of the player, as it is told: follows the real thing without jumping. */ shown: number; /** Metres in front of the player, - = behind: what the order goes by. `bias` = what the eye knew better than the roads, fading. */ rel: number; bias: number; lap: number; /** Speed off the line, still to be given: the grid holds everybody for up to 0.3 seconds after GO, and what they had before that is gone. */ kick?: number }
/** What the map and HUD get beyond the contract. */
export type RaceExtras = RaceView & { pursuit: { pos: V3; heading: number }[]; /** Six seconds further and further away: the arrow may pulse. */ lost: boolean; /** Three seconds away from the race at speed, whatever the sign says: BACK TO THE RACE is the loudest thing on the screen. */ loud: boolean; /** The next sharp bend on the way there: metres to it, radians, + = right. */ corner: { dist: number; angle: number } | null };
/** What the player's sign likes: streets, few corners, and in some races a short cut everybody takes. */ export const signTaste = (id: string): Taste => { const t = tasteOf('guide', 1), S = SHOWN[id]; return S ? { ...t, cut: (c) => (S.includes(c.name) ? 1 : t.cut!(c)) } : t; };
/** Races this player has finished at least once. */ const raced = (g: Game): number => Object.keys(g.save.d.events).filter((k) => !/^(roam|rush|pile|crash|arena)/.test(k)).length;
const LAST_ORDERS = 60;
/** So many metres more to go than at best, and the car is off the course. */ const FAR = 120;
/** For finding a place beside the car: any road, a track or a river bed if that is where the race goes, and as few corners as possible. */ const BESIDE: Taste = { cut: () => 1.5, turn: 1.2 }; const NEARBY: readonly (readonly [metres: number, tracks: boolean])[] = [[45, false], [110, false], [60, true], [220, true]]; const BED: typeof NEARBY = [[45, true], ...NEARBY]; type Near = ReturnType<Nav['around']>[number];

/** Lets the network find out what stands in its shortcuts. Costs a few milliseconds, once per map. */
export function feel(g: Game, nav: Nav): void {
  const d: V3 = { x: 0, y: 0, z: 0 }, o: V3 = { x: 0, y: 0, z: 0 }, e: V3 = { x: 0, y: 0, z: 0 }, hit = (a: V3, b: V3): boolean => { d.x = b.x - a.x; d.y = b.y - a.y; d.z = b.z - a.z; const l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l; const h = g.physics.ray(a, d, l, Layer.WORLD); return !!h && Math.abs(h.normal.y) < 0.6; };
  // a track may be drawn up to a metre under the ground it really runs on. Then the ray runs into the ground, not into a wall: look again from the true height
  const lift = (p: V3, q: V3): void => { o.x = p.x; o.y = p.y + 1.7; o.z = p.z; const h = g.physics.ray(o, { x: 0, y: -1, z: 0 }, 4, Layer.WORLD); q.x = p.x; q.z = p.z; q.y = h && h.normal.y > 0.6 ? h.point.y + 0.8 : p.y; }, A: V3 = { x: 0, y: 0, z: 0 };
  nav.probe((a, b) => { if (!hit(a, b)) return false; lift(a, A); lift(b, e); return hit(A, e); });
}

/** A corner to be driven: the place 40 m before it, where it ends and which way it goes on, the checkpoints that must have been taken then, and the plan it belongs to. */
interface Gate { on: boolean; pos: V3; h: number; half: number; /** Metres of race done at `pos`. */ total: number; end: V3; out: number; need: number; plan: number }
const gate = (): Gate => ({ on: false, pos: { x: 0, y: 0, z: 0 }, h: 0, half: 0, total: 0, end: { x: 0, y: 0, z: 0 }, out: 0, need: 0, plan: 0 });
/** A place on the road that was driven: the middle of it, its direction and half its width, and how much of the race was done there. */ interface Step { x: number; y: number; z: number; h: number; half: number; total: number; edge: number }
const copy = (a: Gate, b: Gate): void => { Object.assign(a.pos, b.pos); Object.assign(a.end, b.end); a.on = true; a.h = b.h; a.half = b.half; a.total = b.total; a.out = b.out; a.need = b.need; a.plan = b.plan; };
export class Race implements Rules {
  readonly grid = true; get outro(): number { return this.me?.done && this.me.place <= 3 ? 5 : 3.6; } readonly wreckShow = 1.7;
  open: OpenRace | null = null; nav: Nav | null = null; readonly racers: Racer[] = []; me!: Racer; order: Racer[] = []; /** The way the arrows show, also used by resets. */ way: Way | null = null; readonly guide: Guide; readonly pursuit: Pursuit; helped = false;
  private cache = new Map<string, { race: OpenRace; src: unknown; def: RaceDef }>(); private e!: EventDef; private t = 0; private n = 0; private lastPlace = 0; private placeT = 0; private bestPlace = 9; private left = -1; private wreckedHome = false; private dnf = false; private awayT = 0; private awayD = 1e9; private hold = 0;
  private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 }; private near: V3 = { x: 0, y: 0, z: 0 }; private tmp: V3 = { x: 0, y: 0, z: 0 }; private cv: CheckpointView[] = [];
  readonly view: RaceExtras = { type: 'circuit', checkpoints: this.cv, left: 0, shots: 0, shotsMax: 3, shotFill: 0, burning: 0, slip: 0, slipReady: 0, rev: 0, heat: 0, escape: 0, wrongWay: false, finishIn: null, bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, pursuit: [], lost: false, loud: false, corner: null }; private bends = new Bends(() => this.m.g.world); private metres = new Metres(); private bend = { dist: 0, angle: 0 }; private aimP: V3 = { x: 0, y: 0, z: 0 }; private pace = 28;
  private wrongT = 0; private wrongD = 0; private newPlace = 0; private newT = 0;
  constructor(private m: Modes) {
    this.guide = new Guide(m.g); this.pursuit = new Pursuit(m);
    m.g.events.on('wreck', (e) => { if (e.victim.kind === 'player') { this.fell = e.cause === 'fall'; if (this.mine) this.cost.blame('wreck'); } });
    m.g.events.on('impact', (e) => { if (!this.mine || (e.a.kind !== 'player' && e.b?.kind !== 'player')) return; if (!e.b) { if (e.speed > 6 && Math.abs(e.normal.y) < 0.6) this.cost.blame('wall'); } else if (e.speed > 8 && (e.a.kind === 'traffic' || e.b.kind === 'traffic')) this.cost.blame('car'); });
    m.g.events.on('playerReset', () => { if (!this.mine || this.m.view.phase !== 'play' || !this.way || this.me.e.finished) return; this.cost.blame('reset'); this.pursuit.hush(this.me.v.pos); this.me.e.near.fill(1e9); this.me.e.from.fill(-1); this.me.e.mc = -1; /* the metres of a car that was put on a road count at once: the patience with cars in the air and in the sea (open.ts) would show it hundreds of metres back for a second */ /* it was put there: how near it had come before does not count */ this.net.clear(); this.sign.clear(); this.steady.clear(true); this.wild = false; this.strayT = this.loudT = 0; this.view.loud = this.gone_ = false; if (this.way) this.way.wild = false; this.bends.clear(); this.metres.clear(); this.gate.on = false; if (this.way.plan(this.me.v, 'back', true)) this.aim(); this.watch(); this.corner(0); }); // the arrow knows at once, and it points where the car does
    m.g.events.on('setPieceFired', (x) => { if (this.mine && x.by === 1 && this.m.view.phase === 'play') this.shot = { name: x.name, pos: { ...x.pos }, t: 9, hits: [] }; }); m.g.events.on('wreck', (x) => { const S = this.shot; if (!this.mine || !S || x.victim.kind !== 'rival' || (x.cause !== 'setpiece' && !(x.by === 1 && Math.hypot(x.pos.x - S.pos.x, x.pos.z - S.pos.z) < 60))) return; const r = this.racers.find((q) => q.v === x.victim); if (r && !S.hits.includes(r.name)) S.hits.push(r.name); });
    m.g.events.on('setPieceLanded', (x) => { if (this.mine && this.shot) { this.shot.t = Math.min(this.shot.t, 1.4); Object.assign(this.shot.pos, x.pos); } if (!this.mine || !this.nav) return; if (this.e.race?.breaker?.setPiece === x.id) { this.nav.fire(x.id); m.say('route', 'hot', 1); } this.rubble = { x: x.pos.x, y: x.pos.y, z: x.pos.z, t: 1.4 }; });
  }
  /** Something big the player has set off: whom it hit. Told a moment after it came down, when nobody could see it. */ private shot: { name: string; pos: V3; t: number; hits: string[] } | null = null;
  private report(dt: number): void {
    const S = this.shot, v = this.me.v; if (!S || (S.t -= dt) > 0) return; this.shot = null; const dx = S.pos.x - v.pos.x, dz = S.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 70 && (dx * v.fwd.x + dz * v.fwd.z) / d > 0.2) return; // that was in plain sight
    const H = S.hits, who = H.length > 1 ? `${H.slice(0, -1).join(', ')} and ${H[H.length - 1]}` : H[0]; this.m.g.ui.callout(`${S.name.toUpperCase()} DOWN`, who ? `Hit ${who}` : 'Missed everybody', who ? 'good' : 'cool');
  }
  private piece: { info: SetPieceInfo; cost: 1 | 3; flag: boolean } | null = null;
  /** In a race the piece that changes the streets is a Route Breaker: three cells, and the HUD says so. Elsewhere it is an ordinary set piece. */
  private arm(id: string | undefined): void {
    if (this.piece) { this.piece.info.cost = this.piece.cost; this.piece.info.routeBreaker = this.piece.flag; this.piece = null; } const info = id ? this.m.g.setpieces.list.find((s) => s.id === id) : undefined; if (!info) return; this.piece = { info, cost: info.cost, flag: info.routeBreaker }; info.cost = 3; info.routeBreaker = true;
  }
  /** The road driven so far, a place every ten metres or so: on the way, on four wheels, facing along it. Resets and wrecks lead back to one of these and nowhere else. */
  private trail: Step[] = Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: 0, h: 0, half: 8, total: 0, edge: -1 })); private kept = 0; private fell = false;
  /** The next corner, while the car is near it. See missed(). */ private gate: Gate = gate();
  private rubble: (V3 & { t: number }) | null = null;
  /** The dust has settled: feel with short rays what lies on the roads around. No way past: the road is closed for this race and everybody looks for another. */
  private survey(p: V3): void {
    const g = this.m.g, nav = this.nav!, shut: number[] = [], out = (g.rivals as unknown as { debris?: { x: number; z: number; r: number; t: number }[] }).debris, a: V3 = { x: 0, y: 0, z: 0 }, o: V3 = { x: 0, y: 0, z: 0 }, d: V3 = { x: 0, y: 0, z: 0 };
    for (const e of nav.edges) {
      if (e.back >= 0 && e.id > e.back) continue; const n = nav.touch(e, p); if (n.d > 45) continue; const lanes = Math.max(3, Math.floor((e.half * 2 - 1.6) / 2.1)), rows: boolean[][] = [];
      for (let s = Math.max(0, n.s - 42); s < Math.min(e.len, n.s + 42); s += 11) { const hit = new Array<boolean>(lanes + 1).fill(false); rows.push(hit); nav.pointAt(e, s, a); const h = nav.headingAt(e, s); d.x = -Math.sin(h); d.z = -Math.cos(h); for (let k = 0; k <= lanes; k++) { const side = -e.half + 0.8 + ((e.half * 2 - 1.6) * k) / lanes; o.x = a.x - d.z * side; o.y = a.y + 0.75; o.z = a.z + d.x * side; const r = g.physics.ray(o, d, 11.5, Layer.SETPIECE); if (!r) continue; hit[k] = true; if (out && out.length < 40) out.push({ x: r.point.x, z: r.point.z, r: 1.2, t: 1e9 }); } }
      if (!slalom(rows)) shut.push(e.id);
    }
    if (!shut.length) return; nav.close(shut); // never cut the race in half: then it is only wreckage, and there is a way past it somewhere
    const C = this.open!.cps, free = { cut: () => 1 }, ok = C.every((c, i) => { const b = C[(i + 1) % C.length], s = c.goal.spots.find((q) => nav.open(q.edge)); return (i === C.length - 1 && this.open!.need <= C.length) || (!!s && c.goal !== b.goal && !!nav.find(s, b.goal, free, 0)); });
    if (!ok) nav.reopen(shut); else if (!this.e.race?.breaker) this.m.say('route', 'hot', 1);
  }
  private get mine(): boolean { return this.m.live && this.m.event.mode === 'race' && !!this.open; }

  begin(e: EventDef): void {
    const g = this.m.g, view = this.m.view, def = e.race; this.e = e; if (!def) throw new Error(`No checkpoints for ${e.id}`); const nav = (this.nav = navOf(g.world as never)); if (!nav) throw new Error('No streets to race on'); feel(g, nav); nav.restore(); this.rubble = null; this.arm(def.breaker?.setPiece);
    let c = this.cache.get(e.id); if (!c || c.src !== g.world.lanes || c.def !== def) this.cache.set(e.id, (c = { race: new OpenRace(nav, def, (x, z) => g.world.groundY(x, z)), src: g.world.lanes, def })); const O = (this.open = c.race); O.entries.clear();
    const keys = (e.duel ? [e.duel] : this.shuffle(e.rivals ?? [])).slice(0, 7), slots = this.slots(def, keys.length + 1, !!e.duel), P = g.vehicles.player as Car, R = g.rivals as unknown as { tier: string; pace: number | null; band: number; honest: boolean; aim: number; setRace(o: OpenRace | null): void };
    // you start at the back: everybody you are about to pass is in the picture
    const mine = slots[slots.length - 1]; this.m.place(P, mine, 0); O.enter(P.id, mine.pos); this.kept = 0; this.peakAt(mine.pos); this.keep(mine.pos.x, mine.pos.y, mine.pos.z, mine.heading, 6, -1e9); this.fast = 14; R.tier = e.duel ? tierOfDuel(g.save.d, e.duel) : tierFor(e, g.save.d.level); R.pace = paceOf(formOf(g.save.d), e.duel, e.duel ? winsOf(g.save.d, e.duel) : 0, e.id); R.band = bandOf(raced(g), e.level, !!e.duel); R.honest = !!e.duel && winsOf(g.save.d, e.duel) >= 2; R.aim = e.duel ? edgeOf(formOf(g.save.d), winsOf(g.save.d, e.duel)) : 0; R.setRace(O); g.rivals.spawnGrid(keys, slots);
    this.racers.length = 0; for (const r of g.rivals.list) this.racers.push({ id: r.id, name: r.name, color: r.color, v: r.vehicle, e: O.entries.get(r.id) ?? O.enter(r.id, r.vehicle.pos), done: false, place: r.place, you: false, gap: 0, shown: 0, rel: 0, bias: 0, lap: 1 });
    this.me = { id: P.id, name: 'You', color: P.paint, v: P, e: O.entries.get(P.id)!, done: false, place: this.racers.length + 1, you: true, gap: 0, shown: 0, rel: 0, bias: 0, lap: 1 }; this.racers.push(this.me);
    for (const r of this.racers) { const v = r.v as Car; v.boostMax = 1; v.boost = 1; v.shotMode = true; v.boostHeld = true; v.shotsFired = v.slipsUsed = 0; this.m.hold(v, v.pos.x, v.pos.z); }
    this.order = [...this.racers]; this.t = this.n = 0; this.wreckedHome = this.dnf = false; this.lastPlace = 0; this.placeT = 0; this.bestPlace = this.racers.length; this.left = -1; this.awayT = 0; this.awayD = 1e9; this.hold = 0; this.strayT = this.loudT = 0; this.view.loud = this.gone_ = false; this.airKey = -1;
    const help = g.settings.v.routeHelp ?? 'auto'; this.helped = help === 'on' || (help === 'auto' && raced(g) < 3); this.way = new Way(O, this.me.e, signTaste(e.id), true); this.way.foot = (v, h) => footing(g, nav, v, h, 110); this.way.begin(P);
    view.laps = O.laps; view.lap = 1; view.racers = this.racers.length; view.objective = e.duel ? `You against ${this.racers[0]?.name ?? 'nobody'}, for ${stake(g.save.d, e.duel)}` : def.type === 'scramble' ? `${O.need - 1} places, any order, then the finish` : def.type === 'circuit' ? `${O.laps} laps. Any way you like` : 'Any way you like. First one there wins';
    const V = this.view, B = V.bounds; V.done = 0; V.total = O.need; V.type = e.duel ? 'duel' : def.type; B.minX = B.minZ = 1e9; B.maxX = B.maxZ = -1e9; for (const p of [...O.cps, def.start]) { B.minX = Math.min(B.minX, p.x); B.maxX = Math.max(B.maxX, p.x); B.minZ = Math.min(B.minZ, p.z); B.maxZ = Math.max(B.maxZ, p.z); } B.minX -= 70; B.maxX += 70; B.minZ -= 70; B.maxZ += 70; V.lost = V.wrongWay = this.wrong = this.wild = false; this.net.clear(); this.rejoin.clear(); this.sign.clear(); this.steady.clear(); this.backT = 0; this.m.view.lost = false; V.finishIn = null; V.corner = null; this.cost.clear(); this.shot = null; this.lastT = -99; this.plans = 0; this.at = -1; this.miss.cp = -1; this.wrongT = 0; this.wrongD = 1e9; this.newPlace = this.newT = 0; this.fixed = false; this.gate.on = this.owed.on = false; this.m.view.newTarget = null; this.metres.clear(); this.bends.clear(); this.fell = false; view.race = V;
    this.cv.length = 0; for (const p of O.cps) this.cv.push({ n: p.i + 1, name: p.name, pos: { x: p.x, y: p.y, z: p.z }, state: 'todo' }); this.pursuit.begin(def.pursuit ?? (e.level >= 5 ? 1 : 0)); this.sort(); this.publish(); this.aim(); this.gauges(); this.watch(); this.corner(0); // the first corner can be read while the lights count
  }
  /** Two columns behind the line, following the road; you stand behind them in the middle, with a free lane through. A duel stands side by side. */
  private slots(d: RaceDef, n: number, duel: boolean): SpawnPoint[] {
    const nav = this.nav!, w = this.m.g.world, h0 = d.start.heading, out: SpawnPoint[] = [], y0 = d.start.y ?? w.groundY(d.start.x, d.start.z), s = nav.snap({ x: d.start.x, y: y0, z: d.start.z }, h0, 40), e = s ? nav.edges[s.edge] : null, along = !!e && Math.abs(wrapPi(nav.headingAt(e, s!.s) - h0)) < 0.6;
    for (let i = 0; i < n; i++) {
      const you = !duel && i === n - 1, back = duel ? 6 : 7 + i * 4.5 + (i >> 1) * 4.5, side = you ? 0 : (i & 1 ? 1 : -1) * (duel ? 3 : Math.min(4.7, (e?.half ?? 10) - 2.4)), p: V3 = { x: 0, y: 0, z: 0 }; let h = h0; if (along && s!.s - back > 2) { nav.pointAt(e!, s!.s - back, p); h = nav.headingAt(e!, s!.s - back); } else { p.x = d.start.x + Math.sin(h0) * back; p.z = d.start.z + Math.cos(h0) * back; p.y = y0; }
      p.x += Math.cos(h) * side; p.z -= Math.sin(h) * side; const g = w.groundY(p.x, p.z); if (Number.isFinite(g) && Math.abs(g - p.y) < 3) p.y = g; out.push({ pos: p, heading: h });
    }
    return out;
  }

  go(): void {
    const g = this.m.g; this.m.view.objective = ''; for (const r of this.racers) r.kick = r.you ? 0 : 15 + 7 * ((g.rivals.list.find((q) => q.id === r.id) as { lv?: { boost: number } } | undefined)?.lv?.boost ?? 0.5) + g.rng.range(-3.5, 3.5); // some of them are good at this: a perfect start wins places, not the race
    for (const r of this.racers) g.events.emit('raceLap', { v: r.v, lap: 1 });
  }

  // ---------------------------------------------------------------- every step
  step(dt: number): void {
    const O = this.open!, g = this.m.g, view = this.m.view, play = view.phase === 'play'; this.t += dt; this.n++; this.fast = Math.max(8, this.me.v.speed, this.fast - 5 * dt);
    for (const r of this.racers) {
      if (r.done) continue; const hit = O.follow(r.e, r.v.pos); if (hit < 0) continue; if (r.e.finished) { this.home(r); continue; }
      if (r.e.lap > r.lap) { r.lap = r.e.lap; g.events.emit('raceLap', { v: r.v, lap: r.lap }); if (r.you) { view.lap = r.lap; g.score.addMayhem(0.35); } } if (r.you) this.took(hit);
    }
    if (play && view.timeUsed > 0.31 && view.timeUsed < 1) for (const r of this.racers) if (r.kick) { const v = r.v, k = r.kick; r.kick = 0; if (v.speed < k && !v.wrecked) { this.tmp.x = v.fwd.x * k; this.tmp.y = 0; this.tmp.z = v.fwd.z * k; v.body.setLinvel(this.tmp, true); } }
    if (this.way && this.way.update(this.me.v, dt)) this.aim(); if (this.n % 6 === 0) { this.sort(); this.publish(); } if (play) this.pursuit.step(dt); if (!play) return;
    if (this.rubble && (this.rubble.t -= dt) <= 0) { const p = this.rubble; this.rubble = null; this.survey(p); }
    const N = this.m.view.newTarget; if (N && (N.t += dt) > 1.5) this.m.view.newTarget = null; this.report(dt); this.places(dt); if (this.n % 6 === 0) { this.watch(); this.high(); } this.corner(dt); if (this.n % 12 === 0) { this.note(); this.stray(); } if (this.n % 30 === 0) this.sense();
    // the winner is in: the others get a while to come home. The race clock itself always counts up
    if (this.left < 0) { const w = this.racers.length > 1 && !this.me.done ? this.racers.find((r) => r.done) : undefined; if (w) { this.left = Math.max(LAST_ORDERS, w.e.time * 0.45); this.m.say('lastOrders', 'bad', 1); } } if (this.left >= 0) { this.view.finishIn = this.left; if ((this.left -= dt) <= 0) { this.dnf = true; this.m.flag(); } }
  }
  /** The player went through a checkpoint. */
  private took(i: number): void { const c = this.open!.cps[i], g = this.m.g; this.peakAt(c); this.m.columns.passed(c.x, c.y, c.z, Mark.Next, c.r); g.audio.play('collect', { vol: 0.6, rate: 1 + 0.05 * Math.min(8, this.me.e.count) }); g.haptics.pulse(0.45, 35); g.score.addMayhem(0.1); this.awayD = 1e9; this.awayT = 0; this.wrongT = 0; this.wrongD = 1e9; this.view.lost = this.wrong = false; this.aim(); }
  private home(r: Racer): void {
    const g = this.m.g; r.done = true; r.e.time = this.t; let n = 1; for (const q of this.racers) if (q !== r && q.done) n++; r.place = n; if (r.you) { this.sort(); this.publish(); this.fixed = true; } /* first the list, then the news: banner, list and results read the same numbers, and those do not move any more */ g.events.emit('raceFinish', { v: r.v, place: n }); const info = g.rivals.list.find((q) => q.id === r.id); if (info) { info.finished = true; info.place = n; }
    if (!r.you || this.m.view.phase !== 'play') return; this.wreckedHome = r.v.wrecked; const behind = this.racers.some((q) => q !== r && q.done && this.t - q.e.time < 0.35), P = ordinal(n);
    // the moment it was all for: everything slows down, the place in big letters, the crowd, and somebody who is not amused
    const top = n <= 3 && this.racers.length > 2; g.fx.slowmo(n === 1 ? 0.18 : 0.25, n === 1 ? 2.2 : top ? 1.7 : 1.1, 0.7); g.fx.impactFrame(0.5); g.audio.play('applause', { vol: n === 1 ? 1 : top ? 0.8 : 0.35 }); if (n === 1) { g.audio.play('mayhem_ready', { vol: 0.8 }); g.audio.setMusicEnergy(1); } g.haptics.pulse(1, n === 1 ? 160 : 90); g.camera.addShake(n === 1 ? 0.5 : 0.25); this.cheer = n === 1 ? 7 : top ? 3 : 0; this.cheerT = 0;
    if (this.wreckedHome) this.m.say('wreckedHome', 'hot', 0, P); else if (behind) this.m.say('photo', 'bad', 0, P); else if (n === 1) this.m.say('win', 'good', 0, P); else if (n <= 3 && !this.e.duel) this.m.say('podium', 'good', 0, P); else this.m.say('finish', 'cool', 0, P);
    const L = g.rivals.list as unknown as { id: number; vehicle: Vehicle; speak(k: string): boolean }[], next = n === 1 ? this.order.find((q) => !q.done && !q.you) : this.racers.find((q) => q.done && q.place === n - 1); this.word = next ? { r: L.find((q) => q.id === next.id) ?? null, k: n === 1 ? 'beaten' : 'unbeaten', t: 0.9, n: 8 } : null;
    const f = this.open!.cps[this.open!.cps.length - 1]; if (n === 1) for (const k of [-1, 1]) { this.tmp.x = f.x + r.v.right.x * 7 * k; this.tmp.y = f.y + 2.5; this.tmp.z = f.z + r.v.right.z * 7 * k; g.fx.burst('confetti', this.tmp, { power: 1.8, count: 40, size: 2.6 }); } this.m.columns.passed(f.x, f.y, f.z, Mark.Finish, f.r); this.m.flag();
  }

  // ---------------------------------------------------------------- who is where
  /** The one and only order: the big number, the list, the map and the call-outs all read it. Two cars side by side do not swap places all the time. */
  private sort(): void { // insertion sort: the order hardly ever changes
    const a = this.order, O = this.open!; if (O.scramble) for (const r of a) O.again(r.e, r.v.pos); /* ranked by the place they head for now */ else for (const r of a) this.beside(r); for (let i = 1; i < a.length; i++) { const r = a[i]; let k = i - 1; while (k >= 0 && (O.scramble || r.e.finished || a[k].e.finished ? O.ahead(r.e, a[k].e) && (r.e.finished || r.e.count !== a[k].e.count || a[k].e.dist - r.e.dist > 45) : r.rel - a[k].rel > 2.5)) { a[k + 1] = a[k]; k--; } a[k + 1] = r; } for (let i = 0; i < a.length; i++) a[i].place = i + 1;
  }
  /**
   * Metres in front of the player. By road, as the race counts them. But the shortest way to the next place may lead back round the block: then the metres grow for the car that drives on, and the one in front would be second.
   * So two cars on the same stretch, going the same way, are measured from one to the other, and what that said fades only slowly when they part at a corner.
   */
  private beside(r: Racer): void {
    if (r.you) { r.rel = 0; return; } const to = this.apart(r), by = to - r.rel, most = Math.min(20, 5 + Math.abs(by) * 0.05); r.rel = this.t < 3 || r.done || this.me.done ? to : r.rel + clamp(by, -most, most); /* a checkpoint taken wide or another road next to this one is no overtaking: the metres run there, they do not jump */
  }
  private apart(r: Racer): number {
    const a = this.me, by = r.e.total - a.e.total, p = r.v, q = a.v, dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z; if (p.wrecked || q.wrecked || r.done || a.done || Math.abs(r.e.count - a.e.count) > 1 || dx * dx + dz * dz > 200 * 200 || Math.abs(by) > 900) { r.bias = 0; return by; }
    const h0 = facing(p, 4), h1 = facing(q, 4), turn = wrapPi(h0 - h1), h = h1 + turn / 2, on = -dx * Math.sin(h) - dz * Math.cos(h), side = Math.abs(dx * Math.cos(h) - dz * Math.sin(h));
    if (Math.abs(turn) < 0.7 && Math.abs(on) < 80 && side < 22 && Math.abs(p.pos.y - q.pos.y) < 5 && r.e.firm > 0 && a.e.firm > 0 && (r.e.count === a.e.count || on > 0 === r.e.count > a.e.count)) { r.bias = on - by; return on; } r.bias *= 0.985; return by + r.bias;
  }
  /** The player is home: the list stands as it is. */ private fixed = false;
  private publish(): void {
    if (this.fixed) return;
    // gaps are metres on the way, told in seconds at the pace of the field: they move as smoothly as the cars do and fit what you see
    const view = this.m.view, lead = this.order[0], O = this.open!; let v = 0; for (const r of this.racers) v += r.v.speed; this.pace += (clamp(v / this.racers.length, 20, 55) - this.pace) * 0.04; let floor = 0, told = 0; this.order.forEach((r, i) => {
      if (i === 0) r.gap = 0; else if (r.done) r.gap = r.e.time - lead.e.time; else r.gap = lead.done ? this.t - lead.e.time + (this.open!.length - r.e.total) / this.pace : (O.scramble ? lead.e.total - r.e.total : lead.rel - r.rel) / this.pace; floor = r.gap = i ? Math.max(floor + 0.1, r.gap) : 0;
    }); const mine = this.me.gap; /* told is how far everybody is from the player, eased: so nothing jumps either when somebody else takes the lead */ for (const r of this.racers) { const to = mine - r.gap, by = to - r.shown, most = Math.min(0.6, 0.12 + Math.abs(by) * 0.25 /* as quick as the order itself may change (beside), or the two change places while the number still says a second */); r.shown = this.t < 3 || this.me.done ? to : r.shown + clamp(by, -most, most); } this.order.forEach((r, i) => {
      const s = this.m.row(i); s.id = r.id; s.name = r.name; s.color = r.color; s.place = i + 1; s.score = Math.round(r.e.total); s.you = r.you; s.out = false; s.visited = r.e.count; told = i ? Math.max(told + 0.1, lead.shown - r.shown) : 0; s.gap = Math.round(told * 10) / 10; /* down the list it only grows */ if (r.you) view.place = i + 1;
    });
    view.standings.length = this.order.length; for (const q of this.m.g.rivals.list) { const r = this.racers.find((x) => x.id === q.id); if (r) { q.place = r.place; q.lap = r.lap; q.progress = r.e.total; q.finished = r.done; } }
  }
  /** A place counts, and is called out, when it has lasted two seconds, the lead after a good one. A wreck wins nothing. */
  private places(dt: number): void {
    const p = this.me.place, n = this.racers.length; this.placeT -= dt; if (this.t < 2.5) { this.lastPlace = this.newPlace = p; return; } if (p !== this.newPlace) { this.newPlace = p; this.newT = 0; } else this.newT += dt;
    if (p === this.lastPlace || this.placeT > 0 || this.newT < (p === 1 ? 1.3 : 2) || this.me.v.wrecked || this.wild || (p === 1 && this.me.e.firm < 1) /* nobody is told that they lead while they stand in a meadow */) return; const was = this.lastPlace, up = p < was; this.lastPlace = p; this.placeT = 1.6;
    if (up) { if (p < this.bestPlace) { this.bestPlace = p; this.m.g.score.addMayhem(0.25); } if (p === 1) this.m.say('lead', 'good', 1.2); else if (p <= 3) this.m.say('up', 'good', 5, ordinal(p)); }
    else if (was === 1 && p === 2) this.m.say('lostLead', 'bad', 1.5); /* every other place is on the panel, and it is never late there */
  }
  /** Ten times a second. WRONG WAY: the next checkpoint is behind you, it gets further by road, and the road you are on is no sensible way round either. */
  private watch(): void {
    const e = this.me.e, v = this.me.v, V = this.view, nav = this.nav!, c = this.open!.cps[e.next]; if (!c || e.finished) { this.wrong = false; this.m.view.aim = undefined; this.bends.clear(); return; } const dx = c.x - v.pos.x, dz = c.z - v.pos.z, l = Math.hypot(dx, dz) || 1, to = (v.vel.x * dx + v.vel.z * dz) / l, d = e.dist, more = d > this.wrongD + 0.1; this.wrongD = d;
    if (v.wrecked || l < 25 || (this.open!.scramble && this.open!.cps.some((q) => q.i !== c.i && this.open!.open(e, q.i) && (v.fwd.x * (q.x - v.pos.x) + v.fwd.z * (q.z - v.pos.z)) / (Math.hypot(q.x - v.pos.x, q.z - v.pos.z) || 1) > 0.5))) { this.wrongT = 0; this.wrong = false; /* in a scramble any open place ahead will do */ } else if (v.speed > 6 && to < -0.3 * v.speed) { if (more || this.wrongT > 1.4) this.wrongT = Math.min(2, this.wrongT + 0.1); } else this.wrongT = Math.max(0, this.wrongT - (to > 0 ? 0.4 : 0.1));
    if (!this.wrong && this.wrongT > 1.4) { const s = nav.snap(v.pos, headingOf(v.vel.x, v.vel.z), 40), r = s && nav.find(s, c.goal, { cut: () => 1.4 }, Infinity), E = nav.edges, turns = !!r && r.edges.some((q, i) => i > 0 && Math.abs(wrapPi(E[q].h0 - E[r.edges[i - 1]].h1)) > 2.3); /* turning round at the next crossing is still turning round */ if (r && !turns && r.len < d * 1.4 + 40) this.wrongT = 0.4; else this.wrong = true; } else if (this.wrong && this.wrongT < 0.7) this.wrong = false;
    this.eye = l < 220 && inSight(this.m.g, v, c);
    // the arrow: round the next corner in good time, also when that one follows the checkpoint (corner() does it). Else along the street, 60 to 90 m ahead, or at the checkpoint itself when nothing stands in between
    if (this.wild) return; const w = this.way, S = w?.strip, mv = this.m.view; if (!S || !w!.at) { mv.aim = undefined; this.bends.clear(); return; } const s = w!.at.s, m = w!.marks[0]?.s ?? S.len; this.bends.look(S, s, this.until); mv.aim = this.aimP;
    if (!mv.then && (ahead(S, s, v, this.aimP) >= m || (straightOn(l, m - s) && this.eye))) { this.aimP.x = c.x; this.aimP.y = c.y; this.aimP.z = c.z; }
  }
  /** Corners count up to the finish line. Behind it the road only runs out. */ private get until(): number { const w = this.way; return w && w.order.length <= 1 && w.marks[0] ? w.marks[0].s - 2 : Infinity; }

  /** Every step: metres to the next corner on the way, the arrow round it, and the metres to the checkpoint. The car lifts for it by itself when a thumb drives (game.ts), the coach says BRAKE. */
  private corner(dt: number): void {
    const V = this.view, mv = this.m.view, e = this.me.e, v = this.me.v, w = this.way, B = this.bends, G = this.sign, c = this.open!.cps[e.next], g = this.m.g, wild = this.net.step(this.nav, v, dt, G.turn ? Math.hypot(G.turn.x - v.pos.x, G.turn.z - v.pos.z) : 99) && !v.wrecked; if (w) { w.wild = wild; w.near = this.net.dist; } if (!wild && w?.strip && w.at && B.past(w.strip, w.at.s, v) && w.past(v)) { this.aim(); this.watch(); }
    const was = this.byRoad, seen = this.plans, key = this.at, a = w?.at, S = w?.strip; if (!a || !S || e.finished || !c) { mv.turn = mv.turn2 = mv.then = mv.missed = null; mv.around = mv.lost = mv.compass = V.wrongWay = V.loud = false; V.corner = null; mv.left = this.byRoad = undefined; mv.road = null; G.clear(); this.steady.clear(); return; }
    const air = Math.hypot(c.x - v.pos.x, c.z - v.pos.z), end = w!.marks[0]?.s ?? S.len, close = wild && air < 150 && this.eye; if (wild && !close) this.metre = this.rejoin.step(g, S, v, a.s, end, dt, this.nav, c); else this.rejoin.clear();
    let wall = 0; const t = v.wrecked || wild ? null : B.read(S, a.s, v, this.until); if (t && v.speed < 11 && t.dist < 30) { /* rolling along after a bump there is only wall until the street opens */ const h = S.heading(Math.max(0, B.from - 3)), open = (v.pos.x - t.x) * Math.sin(h) + (v.pos.z - t.z) * Math.cos(h) - t.half; if (open > t.dist && open < 40) t.dist = wall = open; } G.step(wild ? null : S, a.s, v, t, t ? B.second(a.s) : null, dt, close ? c : this.rejoin.p); mv.turn = G.turn; mv.turn2 = G.turn2; mv.around = G.around; V.wrongWay = this.wrong && G.around; if (t && t.dist < 160 && Math.abs(t.angle) > 0.87) { this.bend.dist = t.dist; this.bend.angle = -t.angle; V.corner = this.bend; } else V.corner = null;
    this.backT = G.around ? this.backT + dt : 0; this.jamT = !v.wrecked && v.speed < 2.5 && v.input.throttle > 0.3 && v.input.brake < 0.1 ? this.jamT + dt : 0; { const A = this.anchor; if (Math.hypot(v.pos.x - A.x, v.pos.z - A.z) > 9 || !(v.input.throttle > 0.3 || v.boosting)) { Object.assign(A, v.pos); this.stayT = 0; } else this.stayT += dt; } const K = (v as Car).corner, busy = !!G.turn && (K.on || K.order > 0) && K.held >= 30 /* the car is just doing what the sign says */, home = air < 70 && e.count + 1 >= this.open!.need && !G.around; /* the finish right in front */ this.nearer(dt, air, e.count * 100 + e.next); { /* beside the road is not lost: only whoever gets no nearer for a while as well. On a pavement or a car park, straight at the next place, nobody wants to be picked up (Rosa: from first to fifth by pressing it) */ const out = wild || this.backT > 0.6 || this.astray; this.strayT = out && !this.comes ? Math.min(2.4, this.strayT + dt) : Math.max(0, this.strayT - dt * (this.comes ? 4 : 1.5)); this.gone_ = this.strayT > (this.gone_ ? 0.3 : 1.3); }
    { const away = !v.wrecked && v.speed > 5 && this.closing < -2 && (G.around || this.wrong || wild || this.gone_); this.loudT = v.wrecked || this.comes ? 0 : away ? Math.min(4, this.loudT + dt) : Math.max(0, this.loudT - dt); V.loud = this.loudT > (V.loud ? 1 : 3); }
    mv.lost = !v.wrecked && (V.loud || this.stayT > 2.6 || this.jamT > 0.9 || (!busy && !home && this.gone_));
    mv.then = v.wrecked || wild || G.around ? null : B.then(S, a.s, v, this.until); if (mv.then && mv.then.dist < wall) mv.then.dist = wall; if (mv.then) { B.round(mv.then.dist, this.aimP); mv.aim = this.aimP; } if (wild) { Object.assign(this.aimP, close ? c : this.rejoin.p); mv.aim = this.aimP; } if (mv.aim) forward(v, G.around, this.aimP); this.wild = wild;
    const road = (!a.off || a.offT < 0.6) && w!.marks[0] ? end - a.s : e.dist; if (wild) { this.metres.clear(); mv.left = close ? air : this.metre; } else mv.left = this.metres.tell(w!.plans * 1e4 + e.count * 100 + e.next, Math.max(air, road), v.speed, dt); this.byRoad = mv.left; this.plans = w!.plans; this.at = e.count * 100 + e.next; if (was !== undefined && !wild && this.plans !== seen && key === this.at && (w!.why === 'past' || w!.why === 'off' || w!.why === 'missed' || w!.why === 'turned')) this.cost.longer(mv.left - was); if (!wild) this.gone(dt, air); this.cost.step(v.speed, v.wrecked, dt); this.missed(S, a.s, a.off || !t); mv.aim = this.aimP; mv.road = wild ? null : under(S, a.s, v, mv.turn, this.un); this.steady.step(v, mv, c, mv.left!, wild || (!!a.off && a.offT > 0.4), dt, this.eye ? null : a.s < w!.mouth ? S.place(Math.min(S.len, w!.mouth + 6), 0, this.byP) /* where the road begins */ : wild ? this.rejoin.p : S.place(Math.min(S.len, a.s + 34), 0, this.byP)); V.wrongWay = this.wrong && !!mv.around;
  }
  /** Does the car come nearer to the next place, at speed? Smoothed over a third of a second. */
  private nearer(dt: number, air: number, key: number): void { const v = this.me.v; if (key !== this.airKey || dt <= 0) { this.airKey = key; this.airWas = air; this.closing = 0; return; } const c = (this.airWas - air) / dt; this.airWas = air; if (Math.abs(c) < 150) this.closing += (c - this.closing) * Math.min(1, dt * 3); this.comes = v.speed > 7 && this.closing > v.speed * 0.3; }
  private airKey = -1; private airWas = 0; private closing = 0; private comes = false; private strayT = 0; private gone_ = false; /** Seconds on the way out of the race. */ private loudT = 0;
  private un = { h: 0, side: 0, half: 0 }; /** Going to and fro on the same few metres: a crane, a hole. */ private anchor: V3 = { x: 0, y: 0, z: 0 }; private stayT = 0;
  /** Seconds wedged with the engine pulling. */ private jamT = 0; private rejoin = new Rejoin(); private metre = 0; private byRoad: number | undefined;
  private lastT = -99; private lastAt: V3 = { x: 0, y: 0, z: 0 };
  /** The next place is in plain sight, and one could simply drive there. */ private eye = false; private byP: V3 = { x: 0, y: 0, z: 0 };
  private steady = new Steady(); private sign = new Sign(); private net = new Net(); private wild = false; private backT = 0; /** The next place is behind and gets further away. */ private wrong = false;
  /** What the player lost time with, for the results. */ private cost = new Cost(); private plans = 0; private at = -1;
  /** The checkpoint was right there and the car is past it: say so at once. The way back is on the sign by then. */ private miss = { cp: -1, plans: 0, view: { t: 0, left: 0 } };
  private gone(dt: number, air: number): void {
    const mv = this.m.view, e = this.me.e, w = this.way!, M = this.miss, i = e.next, near = e.near[i]; if (M.cp !== i || air < near + 1) { M.cp = i; M.plans = w.plans; if (mv.missed && air < near + 1 && mv.missed.t > 0.5) mv.missed = null; }
    if (mv.missed) { mv.missed.left = mv.left!; if ((mv.missed.t += dt) > 2.5) mv.missed = null; return; } if (near > 80 || w.plans === M.plans || air < near + 14 || mv.left! < 40 || this.me.v.wrecked || w.why === 'choice') return;
    M.plans = 1e9; M.view.t = 0; M.view.left = mv.left!; mv.missed = M.view; this.m.g.audio.play('ui_back', { vol: 0.7 });
  }
  /**
   * The last turn order. As long as it has not been carried out, RESET leads back to it: 60 m before that corner, facing it, whatever way has been planned
   * since. It is done when the car is through it, or through any later one, or has the checkpoint behind it.
   */
  private missed(S: NonNullable<Way['strip']>, s: number, lost: boolean): void {
    const G = this.gate, M = this.owed, B = this.bends, v = this.me.v, e = this.me.e; if (v.wrecked) return; const h = facing(v, 7), through = (g: Gate): boolean => { const x = v.pos.x - g.end.x, z = v.pos.z - g.end.z, on = -x * Math.sin(g.out) - z * Math.cos(g.out), d = Math.hypot(x, z); return e.count >= g.need && (d < 18 || (on > 0 && on < 70 && Math.abs(-x * Math.cos(g.out) + z * Math.sin(g.out)) < 14)) && Math.abs(wrapPi(h - g.out)) < 0.6; }; // round the corner, but past the checkpoint in it, is not through
    if (M.on && (through(M) || e.count > M.need)) M.on = false; if (G.on && through(G)) { G.on = false; M.on = false; }
    if (G.on && G.plan !== this.way!.plans) { const y = this.way!.why; if ((y === 'past' || y === 'off' || y === 'missed' || y === 'turned') && !(M.on && this.togo(M) < this.togo(G) - 40)) copy(M, G); /* whoever misses one corner after the other goes back to the one nearest to the place */ G.on = false; } // there is a new way: this one was not driven
    if (lost || B.from < 0 || s > B.from || B.from - s > 90) return; S.place(B.to, 0, this.tmp); if (G.on && Math.hypot(this.tmp.x - G.end.x, this.tmp.z - G.end.z) < 16) return; const at = Math.max(0, B.from - 3), p = S.place(at, 0, this.spot2), q = Math.max(3, B.from - 40); // a new one
    if (!backUp(this.nav!, p, S.heading(at), 38, G)) { S.place(q, 0, G.pos); G.h = S.heading(q); G.half = S.read(S.half, q); } G.on = true; G.total = e.total + Math.max(0, B.from - 40 - s); G.plan = this.way!.plans; Object.assign(G.end, this.tmp); G.out = S.heading(Math.min(S.len, B.to + 3)); const m = this.way!.marks[0]; G.need = e.count + (m && m.s < B.to + 6 ? 1 : 0);
  }
  /** Metres by road from that corner to the next place. */ private togo(q: Gate): number { const O = this.open!, c = O.cps[this.me.e.next] ?? O.cps[0]; return this.nav!.distance(c.field, c.goal, q.end); }
  /** The missed corner is a good deal nearer to the next place than the car is by now: driving on is no plan any more. Looked at five times a second, so that the button is there at once. */ private astray = false;
  private stray(): void { const O = this.open!, c = O.cps[this.me.e.next], M = this.owed, v = this.me.v; this.astray = !!c && M.on && !v.wrecked && Math.hypot(v.pos.x - M.end.x, v.pos.z - M.end.z) > 30 && this.togo(M) + 110 < (this.way?.marks[0] && this.way.at && !this.way.at.off ? this.way.marks[0].s - this.way.at.s : this.nav!.distance(c.field, c.goal, v.pos)); }
  private owed: Gate = gate(); private spot2: V3 = { x: 0, y: 0, z: 0 };

  // ---------------------------------------------------------------- the way
  /** Columns, arrow and map after anything changed. */
  private aim(): void {
    const O = this.open!, e = this.me.e, C = this.m.columns, n = O.cps.length, V = this.view, w = this.way, next = O.scramble && w?.order.length ? w.order[0] : e.next, after = O.scramble ? -1 : e.count + 1 < O.need ? (e.count + 1) % n : -1, lastLap = e.lap >= O.laps; if (O.scramble) e.next = next; V.left = O.need - e.count; V.done = e.count; V.total = O.need; C.begin();
    for (const c of O.cps) {
      const i = c.i, fin = i === n - 1 && (O.scramble || lastLap), v = this.cv[i]; v.state = i === next ? 'next' : e.taken[i] ? 'done' : i === after && !fin ? 'after' : fin ? 'finish' : 'todo'; if (e.finished) continue;
      if (i === next) C.put(c.x, c.y, c.z, fin ? Mark.Finish : Mark.Next, c.r); else if (e.taken[i]) continue; else if (fin) { if (i === after || O.scramble) C.put(c.x, c.y, c.z, Mark.FinishLater, c.r); } else if (i === after) C.put(c.x, c.y, c.z, Mark.After, c.r); else if (O.scramble) C.put(c.x, c.y, c.z, Mark.Todo, c.r);
    }
    C.end(); const c = O.cps[next]; Object.assign(this.near, { x: c.x, y: c.y, z: c.z }); this.m.view.next = e.finished ? undefined : this.near; this.lay();
  }
  /** The map in the corner always shows the way: to the next place, and paler to the one after it (in any order nobody knows that one). The arrows on the road (`route`) are only for those who asked for them. */
  private lay(): void { const w = this.way, S = w?.strip, m = w?.marks; this.m.view.path = S && w!.at && !this.me.e.finished ? pathOf(S, Math.max(0, w!.at.s - 60), m![0]?.s ?? S.len, this.open!.scramble ? 0 : m![1]?.s ?? 0) : undefined; if (!this.helped || !S || !w!.at) { this.m.view.route = undefined; return; } const out: V3[] = [], end = w!.marks[0]?.s ?? S.len; for (let s = Math.max(0, w!.at.s - 10); s < end; s += 14) out.push(S.place(s, 0, { x: 0, y: 0, z: 0 })); out.push(S.place(end, 0, { x: 0, y: 0, z: 0 })); this.m.view.route = out; }
  /** Twice a second: is the arrow being ignored, and in a scramble: has the player changed their mind? */
  private sense(): void {
    const e = this.me.e, O = this.open!, d = Math.hypot(this.near.x - this.me.v.pos.x, this.near.z - this.me.v.pos.z); if (d < this.awayD) { this.awayD = d; this.awayT = 0; } else if (d > this.awayD + 12) this.awayT += 0.5; this.view.lost = this.awayT >= 6;
    if (!O.scramble || !this.way || e.finished || this.me.v.wrecked) return; const v = this.me.v, passed = this.awayT >= 3 && d > this.awayD + 120 && this.t - this.chosenT > 10; if (!passed) return;
    // the place on the sign stays the place on the sign until it is taken or clearly left behind: then the best one ahead, if there is one. Never twice in ten seconds
    const h = facing(v, 7), m = O.drive(v.pos, h, v.speed, e.next); let b = -1, bd = m * 0.9; for (const c of O.cps) if (c.i !== e.next && O.open(e, c.i)) { const q = O.drive(v.pos, h, v.speed, c.i); if (q < bd) { bd = q; b = c.i; } } if (b < 0) return;
    e.next = b; if (this.way.choose(b, v)) { this.awayD = 1e9; this.awayT = 0; this.aim(); this.watch(); this.corner(0); /* place, arrow and metres change in one frame */ } this.m.view.newTarget = { name: O.cps[b].name ?? '', t: 0 }; this.chosenT = this.t;
  }
  private chosenT = -99;
  /** Nitro, slipstream, revs, pursuit. Every frame. */
  private gauges(): void {
    const V = this.view, v = this.me.v as Car, q = v.boost / SHOT.cost + 0.01; if (v.boostMax !== 1) v.boostMax = 1; V.shots = Math.min(3, Math.floor(q)); V.shotFill = V.shots >= 3 ? 1 : q - V.shots; V.shotsMax = v.freeShot > 0 ? 4 : 3; if (v.freeShot > 0) { V.shotFill = v.shotT > 0 && V.shots >= 3 ? v.freeShot / HOT.shot : V.shotFill; if (V.shots >= 3 && v.shotT <= 0) V.shots = 4; } /* the free one stands behind the full bar */ V.burning = v.shotT > 0 ? Math.max(0.02, V.shotFill) : 0; V.slip = v.slip; V.slipReady = v.slipReady; V.rev = this.m.view.phase === 'countdown' ? this.m.burnout.rev : 0;
    V.heat = this.pursuit.heat; V.escape = this.pursuit.escape; this.pursuit.show(V.pursuit);
  }
  private cheer = 0; private cheerT = 0; private word: { r: { speak(k: string): boolean } | null; k: string; t: number; /** Tries left when somebody else is still talking. */ n: number } | null = null;
  /** After the line: confetti in bursts round the car, and the word of the loser. */
  private party(dt: number): void {
    const v = this.me.v, g = this.m.g; if (this.word && (this.word.t -= dt) <= 0) { if (!this.word.r || this.word.r.speak(this.word.k) || --this.word.n < 0) this.word = null; else this.word.t = 0.3; } if (this.cheer <= 0 || (this.cheerT -= dt) > 0) return; this.cheerT = 0.32; this.cheer--; const k = this.cheer & 1 ? 1 : -1;
    this.tmp.x = v.pos.x + v.right.x * 5 * k + v.fwd.x * 6; this.tmp.y = v.pos.y + 1.5; this.tmp.z = v.pos.z + v.right.z * 5 * k + v.fwd.z * 6; g.fx.burst('confetti', this.tmp, { power: 1.2, count: 34, size: 2.6, vel: v.vel }); /* it travels with the car, or it is behind the camera at once */
  }
  frame(realDt: number): void { if (this.m.view.phase === 'outro') this.party(realDt); this.gauges(); this.guide.update(realDt, this.helped && this.m.view.phase !== 'outro' ? this.way : null); this.pursuit.draw(); }
  /** Five times a second: on the way, on four wheels, facing along it, on a street and not in the middle of a crossing? Then this is a place to come back to. */
  private note(): void {
    const v = this.me.v, w = this.way, a = w?.at, S = w?.strip, X = this.tmp; if (v.wrecked || v.grounded < 3 || !S || !a || a.off || this.wild || v.speed < 6 || Math.abs(a.side) > S.read(S.half, a.s) + 1) return; const h = S.heading(a.s); if (Math.abs(wrapPi(h - facing(v, 5))) > 0.7) return;
    if (Math.abs(wrapPi(S.heading(Math.min(S.len, a.s + 14)) - h)) > 0.35 || Math.abs(wrapPi(S.heading(Math.max(0, a.s - 8)) - h)) > 0.35) return; S.place(a.s, 0, X); const T = this.trail, last = T[this.kept - 1]; if (Math.abs(X.y - v.pos.y) > 2.5 || (last && Math.hypot(X.x - last.x, X.z - last.z) < 8)) return; if (!this.street(X)) return;
    this.keep(X.x, X.y, X.z, h, S.read(S.half, a.s), this.me.e.total);
  }
  private fell_ = false;
  /** Good to stand on: a street, no alley, and not in the middle of a crossing. */
  private street(p: V3): boolean { const N = this.nav!, q = N.snap(p, undefined, 9), e = q && N.edges[q.edge]; return !!q && !!e && !e.cut && q.s >= Math.min(N.nodes[e.a].trim, e.len / 3) && e.len - q.s >= Math.min(N.nodes[e.b].trim + 6, e.len / 3); }
  private keep(x: number, y: number, z: number, h: number, half: number, total: number): void { const T = this.trail; if (this.kept === T.length) T.push(T.shift()!); else this.kept++; const o = T[this.kept - 1]; o.x = x; o.y = y; o.z = z; o.h = h; o.half = half; o.total = total; o.edge = this.nav!.snap(o, h, 14, true)?.edge ?? -1; }
  /** Three quarters of what the others around are doing: nobody starts again from walking pace, and nobody gains by a wreck. */
  private rolling(): number { let sum = 0, n = 0; for (const r of this.racers) if (!r.you && !r.done && !r.v.wrecked && Math.abs(r.e.total - this.me.e.total) < 260) { sum += r.v.speed; n++; } return clamp((n ? sum / n : 26) * 0.75, 15, 24); }
  /** The furthest place on a road the car has been to on this leg, and the metres it had left there. Whoever is far off the course goes back to it: it was there already, so nobody gains by it. */ private peak = { pos: { x: 0, y: 0, z: 0 } as V3, left: 1e9, key: -1, /** The most metres of race it had done on this leg. A place taken wide may cost some, and those are nobody's any more. */ top: -1e9 };
  /** A new leg begins at its checkpoint, the race on the grid. */ private peakAt(p: V3): void { const K = this.peak; K.pos.x = p.x; K.pos.y = p.y; K.pos.z = p.z; K.key = -1; }
  private high(): void {
    const E = this.me.e, K = this.peak, v = this.me.v, c = this.open!.cps[E.next], key = E.count * 100 + E.next; if (!c || E.finished) return; if (K.key !== key) { K.key = key; K.left = this.nav!.distance(c.field, c.goal, K.pos); K.top = -1e9; } if (E.mn === E.next && E.total > K.top) K.top = E.total;
    if (E.mn === E.next && E.firm > 1 && !v.wrecked && v.grounded > 1 && E.dist < K.left && !(E.leap && E.leap < 9) && Math.hypot(v.pos.x - E.mx, v.pos.z - E.mz) < 20 /* the metres are looked up every eighth step, and a jump is not believed at once: a car that has just been put somewhere else still has those of the old place, and then no road here fits them */) { K.left = E.dist; Object.assign(K.pos, v.pos); }
  }
  /** So many metres back on the way to that place: the streets the car came along if they are known, else as straight as it goes. Round a corner too. */
  private before(q: Near, m: number, known: ReadonlySet<number>): Near {
    const N = this.nav!, E = N.edges; let e = E[q.edge], s = q.s - m;
    for (let k = 0; k < 6 && s < 3; k++) { let b = null as typeof e | null, bc = 2; for (const x of E) { if (x.b !== e.a || (x.cut && !known.has(x.id)) || x.id === e.back || !N.open(x.id)) continue; const a = Math.abs(wrapPi(x.h1 - e.h0)) - (known.has(x.id) ? 1.5 : 0); if (a < bc) { bc = a; b = x; } } if (!b) break; e = b; s += b.len; }
    return { edge: e.id, s: clamp(s, Math.min(3, e.len / 2), Math.max(e.len - 2, e.len / 2)), side: 0, dist: q.dist };
  }
  /**
   * Back on the course near a place: a road from where the race goes on without turning round, with at least `least` metres to go, outside the ring of the checkpoint and not in a crossing. And the next corner is three seconds away
   * at the speed the car will have, if that costs no more than 70 m: whoever is dropped right in front of a corner misses it. The way of the arrow itself is asked, so that the sign says the same afterwards.
   * Returns the metres to go from there, or Infinity.
   */
  /** Metres from there to the next corner. */ private clear_ = 0;
  private land(A: V3, least: number, most: number, speed: number, known: ReadonlySet<number>, o: Spot): number {
    const O = this.open!, N = this.nav!, v = this.me.v, w = this.way!, E = this.me.e, c = O.cps[E.next] ?? O.cps[0], ring = c.node < 0 ? c.r + 10 : Math.max(c.r + 10, WIDE + 3), P = this.spot2, need = speed * 3 + 4, F = this.dummy; let best = Infinity, bl = Infinity; const at: Near = { edge: -1, s: 0, side: 0, dist: 0 };
    const on = N.snap(A, undefined, 20), track = !!on && !!N.edges[on.edge].cut && known.has(on.edge); /* whoever drives in the river bed, as the race does, comes back there and not on the road above it */
    for (const [reach, cuts] of track ? BED : NEARBY) {
      const L: { q: Near; c: number }[] = []; for (const q of N.around(A, reach, cuts, 0.12)) { const e = N.edges[q.edge], r = N.find(q, c.goal, BESIDE, Infinity); if (r && r.len < N.distance(c.field, c.goal, N.pointAt(e, q.s, P)) + 90 /* else it leads away from there, and going back along it ends behind the checkpoint */) L.push({ q, c: q.dist + Math.abs(N.pointAt(e, q.s, P).y - A.y) * 3 + Math.abs(r.len - least) * 0.4 + (e.cut ? 10 : 0) + (known.has(e.id) ? 0 : 12) }); } L.sort((x, y) => x.c - y.c);
      let asked = 0; for (const { q, c: c0 } of L) {
        let p = q, mine = false; if (asked > 3 /* the way has been looked up from that many roads. One that gets no further back at all, on the far side of a loop, does not count: behind four of those the river bed was never looked at, and the car went back a third of a lap */ || c0 > best + 25) break;
        for (let k = 0; k < 7; k++) {
          const e = N.edges[p.edge]; N.pointAt(e, p.s, P); const left = N.distance(c.field, c.goal, P), short = Math.max(least - left, ring - Math.hypot(P.x - c.x, P.z - c.z), e.cut || this.street(P) ? 0 : 14); if (short > 170 || left > most) break; if (short > 2) { p = this.before(p, short + 1, known); continue; }
          const h = N.headingAt(e, p.s); Object.assign(F.pos, P); F.fwd.x = -Math.sin(h); F.fwd.z = -Math.cos(h); if (!mine) { mine = true; asked++; } if (!w.plan(F as unknown as Vehicle, 'back', true) || !w.strip || Math.abs(wrapPi(w.strip.heading(w.at!.s) - h)) > 0.6) { p = this.before(p, 14, known); continue; } // another road crosses here, or the race goes the other way
          const run = firstBend(w.strip, w.at!.s, 220), cost = c0 + (left - least) * 0.6 + Math.max(0, need - run) * 1.5; if (cost < best) { best = cost; bl = left; at.edge = p.edge; at.s = p.s; } const more = Math.min(need - run + 2, least + 74 - left); if (cost === best) this.clear_ = run; if (run >= need || more < 12) break; p = this.before(p, more, known);
        }
      } if (best < Infinity) break;
    }
    if (at.edge < 0) return Infinity; const e = N.edges[at.edge]; N.pointAt(e, at.s, P); settle(this.m.g, v, P, N.headingAt(e, at.s), e.half, o); return bl;
  }
  /** The last place near the car where it drove along its way, with no fewer metres to go than `least`: for when every road here seems to lead elsewhere, but the arrow led along it. Metres to go, or Infinity. */
  private driven(least: number, speed: number, o: Spot): number {
    const O = this.open!, N = this.nav!, v = this.me.v, w = this.way!, c = O.cps[this.me.e.next] ?? O.cps[0], ring = c.node < 0 ? c.r + 10 : Math.max(c.r + 10, WIDE + 3), F = this.dummy; let tries = 0;
    for (let k = this.kept - 1; k >= 0 && tries < 4; k--) { const p = this.trail[k]; if (Math.hypot(p.x - v.pos.x, p.z - v.pos.z) > 150 || Math.abs(p.y - v.pos.y) > 12) break; const left = N.distance(c.field, c.goal, p); if (left < least - 2 || Math.hypot(p.x - c.x, p.z - c.z) < ring) continue; tries++; Object.assign(F.pos, { x: p.x, y: p.y, z: p.z }); F.fwd.x = -Math.sin(p.h); F.fwd.z = -Math.cos(p.h); if (!w.plan(F as unknown as Vehicle, 'back', true) || !w.strip || Math.abs(wrapPi(w.strip.heading(w.at!.s) - p.h)) > 0.6) continue; this.clear_ = firstBend(w.strip, w.at!.s, 220); if (this.clear_ < speed * 2 && tries < 4) continue; Object.assign(this.spot2, F.pos); settle(this.m.g, v, this.spot2, p.h, p.half, o); return left; }
    return Infinity;
  }
  /** A car that is not there: for asking the way from a place before anybody is put there. */ private dummy = { pos: { x: 0, y: 0, z: 0 } as V3, fwd: { x: 0, y: 0, z: 0 } as V3, vel: { x: 0, y: 0, z: 0 } as V3, speed: 0, airTime: 0, wrecked: false, get body() { return undefined; } };
  /**
   * The road where it happened, or a few metres before it on the course: after a wreck with no fewer metres to go than the car had at best, after RESET with a car that still drives with no fewer than it had there. What it costs
   * is the time that was lost already, and some speed. Whoever is far off the course goes back onto it, 80 m and more before the furthest place they have been to: the road beside them may be half a mile from the race.
   */
  private course(o: Spot, speed: number, again: boolean): boolean {
    const O = this.open!, E = this.me.e, v = this.me.v, w = this.way, c = O.cps[E.next] ?? O.cps[0], K = this.peak; if (!w?.strip) return false; this.high(); const now = E.mn === E.next ? (O.scramble ? E.dist : E.left) : this.nav!.distance(c.field, c.goal, v.pos), top = O.scramble ? Math.min(now, K.left) : now + E.total - Math.max(E.total, K.top), known = new Set<number>(w.roadsNow); for (let k = Math.max(0, this.kept - 8); k < this.kept; k++) known.add(this.trail[k].edge);
    let pass = 0; if (!O.scramble) for (const q of this.racers) if (!q.you && !q.done && O.ahead(q.e, E)) pass = Math.max(pass, Math.min(40, E.total + now - top - q.e.total + 12)); /* behind whoever has gone past, as far as a few metres will do */
    const least = (v.wrecked ? top + Math.max(0, pass) : now) + (again ? 30 : 4); let l = v.wrecked || now - top < FAR ? this.land(v.pos, least, least + 160, speed, known, o) : Infinity; if (l - top < (v.wrecked ? 80 : FAR + 10) || (!v.wrecked && l - now < 100)) return true;
    const near = l < Infinity ? { ...o, pos: { ...o.pos }, run: this.clear_ } : null, from = clamp(top, K.left, K.left + 60 /* metres gained over open ground may be worth less than the road to the furthest place says */) + (v.wrecked || now - top < 40 /* off the road, but no further from the next place than it ever was */ || Math.hypot(K.pos.x - v.pos.x, K.pos.z - v.pos.z) < 90 /* it has only just missed that corner: the next road is a long way round on paper, not for the eye */ ? 4 : 80), l2 = this.land(K.pos, from, from + 180, speed, known, o), away = l2 < Infinity ? Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) : 0;
    // that place may be half the city from here (on the pier with the road under it measured, or another way round): then a road beside the car is worth up to 100 m more to go, and one is looked for however many metres it says
    const back = (q: Spot & { run: number }): true => { Object.assign(o.pos, q.pos); o.heading = q.heading; this.clear_ = q.run; return true; }; if (near && (l < l2 || (away > 150 && l < l2 + 100 && l - top < 140))) return back(near); if (l2 < Infinity) { if (away < 150) return true; const far = { ...o, pos: { ...o.pos }, run: this.clear_ }; if (this.driven(least, speed, o) < l2 + 100 || (!near && away > 250 && this.land(v.pos, least, Infinity, speed, known, o) < l2 + 100)) return true; return back(far); }
    const b = O.scramble || !E.count ? null : O.cps[(E.count - 1) % O.cps.length]; if (!b) return false; const d = this.nav!.distance(c.field, c.goal, b); return this.land(b, d, d + 180, speed, known, o) < Infinity; // the last checkpoint was taken for certain
  }
  /**
   * After a wreck, and when there is no road beside the car. Back on the road, facing the way the race goes, and never better off than before: in front of the corner that was missed or hit, else where the car was
   * on its way last. Always a place it has driven through before, never one metre nearer to the finish, slower than the others are going, and behind
   * everybody who has gone past meanwhile. A second try in a row gets a longer run-up.
   */
  spot(): Spot {
    const g = this.m.g, O = this.open!, nav = this.nav!, v = this.me.v, o = this.spot_, E = this.me.e, c = O.cps[E.next] ?? O.cps[0], G = this.gate, M = this.owed, T = this.trail, B = this.back_, crash = v.wrecked && !this.fell; this.fell_ = v.wrecked && this.fell; this.wrongT = 0; this.view.wrongWay = false; this.fell = false;
    const speed = Math.min(this.fast, crash ? this.rolling() : 14), again = this.t - this.lastT < 12 && Math.hypot(v.pos.x - this.lastAt.x, v.pos.z - this.lastAt.z) < 60, ring = c.node < 0 ? c.r + 10 : Math.max(c.r + 10, WIDE + 3); o.speed = speed;
    { const roll = this.fell_ ? speed : Math.min(this.fast, this.rolling()); if (this.course(o, roll, again)) { o.speed = Math.min(roll, Math.max(12, this.clear_ / 2.8)); this.owed.on = this.gate.on = false; this.lastT = this.t; Object.assign(this.lastAt, o.pos); return o; } } // below: the old notes, for the odd place without a road anywhere near
    // which corner? The one the car was at, or the one it still owes. That one counts from anywhere, but no more once the way in front of the car has become the shorter one
    const here = G.on && (this.wild || Math.hypot(v.pos.x - G.end.x, v.pos.z - G.end.z) < 75) ? G : null, now = nav.distance(c.field, c.goal, v.pos), pick = M.on && (Math.hypot(v.pos.x - M.end.x, v.pos.z - M.end.z) < 120 || this.togo(M) + 40 < now) && !(here && this.togo(here) < this.togo(M) - 40) ? M : here, due = pick && E.best >= pick.total /* a corner it never got near is no reason to be put in front of it */ && this.togo(pick) < now + 60 ? pick : null;
    // whoever is in front stays in front, however far they still have to come
    let last: Racer | null = null; if (!O.scramble) for (const q of this.racers) if (!q.you && !q.done && O.ahead(q.e, E) && (!last || q.e.total < last.e.total)) last = q;
    /** Nobody in one piece gets nearer by asking: not even to where they have been before. */ const most = v.wrecked ? E.best : Math.min(E.best, E.total);
    /** What a place is worth in this race right now, counted like the car's own metres. The notes were taken before the last checkpoint, and that one may have been cut wide. */ const worth = (q: V3): number => (O.scramble ? -1e9 : E.total + E.dist - nav.distance(c.field, c.goal, q));
    let k = this.kept - 1; if (due) while (k > 0 && T[k].total > due.total - 160 /* not the same corner a lap ago */ && (Math.hypot(T[k].x - due.pos.x, T[k].z - due.pos.z) > 45 || Math.abs(wrapPi(T[k].h - due.h)) > 0.6 || -(T[k].x - due.end.x) * Math.sin(due.h) - (T[k].z - due.end.z) * Math.cos(due.h) > -26)) k--; const lost = !!due && (k <= 0 || T[k].total <= due.total - 160); /* half a minute the wrong way: that corner is no longer in the notes, but the place before it is known */ if (lost) k = this.kept - 1;
    const at = T[Math.max(0, k)]; for (; k > 0; k--) { const p = T[k]; if (Math.hypot(p.x - c.x, p.z - c.z) < ring) continue; /* the ring of a place is driven through, not dropped into */ if (again && Math.hypot(p.x - at.x, p.z - at.z) < 30) continue; const w = worth(p); if (w > most || (last && w > last.e.total - 12)) continue; break; }
    const p = T[Math.max(0, k)]; B.pos.x = p.x; B.pos.y = p.y; B.pos.z = p.z; B.h = p.h; B.half = p.half; this.kept = Math.max(1, k + 1); if (lost && due && worth(due.pos) <= most && (!last || O.scramble || last.e.total - 18 > worth(due.pos)) && this.street(due.pos)) { Object.assign(B.pos, due.pos); B.h = due.h; B.half = due.half; } if (last && worth(B.pos) > last.e.total - 12) backUp(nav, B.pos, B.h, Math.min(220, worth(B.pos) - last.e.total + 14), B); /* the notes do not go back far enough */ if (again && Math.hypot(B.pos.x - this.lastAt.x, B.pos.z - this.lastAt.z) < 10) backUp(nav, B.pos, B.h, 30, B); if (last) o.speed = Math.min(speed, Math.max(8, last.v.speed * 0.9));
    { const over = Math.max(O.scramble ? 0 : worth(B.pos) - most, Math.hypot(B.pos.x - c.x, B.pos.z - c.z) < ring ? ring + 6 : 0); if (over > 3) backUp(nav, B.pos, B.h, Math.min(220, over + 4), B); } /* the oldest note is not good enough either */
    { const s = nav.snap(B.pos, B.h, 12, true), r = s && guided(nav, s, c.goal, this.way!.taste, 14); if (s && r && r.edges[0] !== s.edge && nav.edges[s.edge].back >= 0) B.h += Math.PI; } /* it came along here the other way, looking for the way back: now it faces the way the race goes */
    settle(g, v, B.pos, B.h, B.half, o); this.owed.on = false; this.lastT = this.t; Object.assign(this.lastAt, o.pos); return o;
  }
  private back_ = { pos: { x: 0, y: 0, z: 0 } as V3, h: 0, half: 8 };
  /** The speed of the last few seconds: nobody comes back faster than they were. */ private fast = 14;

  // ---------------------------------------------------------------- the end
  flag(): void { this.guide.hide(); this.pursuit.end(); this.m.honour.lap(); if (this.dnf) { this.m.g.audio.play('finish_lose'); this.m.g.ui.callout('LIGHTS OUT', 'They went home without you', 'bad'); } }
  /** What this race says about the next one: form.ts. */
  private learn(n: number): void {
    const d = this.m.g.save.d, me = this.me, best = this.order.find((q) => !q.you), t = me.e.time, v = 38; if (!best) return; const gap = this.dnf ? 0 : best.done ? best.e.time - t : (this.open!.length - best.e.total) / v + Math.max(0, this.t - t); // whoever is not home yet still has some metres to go
    d.form = Math.round(nextForm(formOf(d), { place: n, racers: this.racers.length, gap: n === 1 ? Math.max(0, gap) : Math.min(0, gap), time: t, dnf: this.dnf }) * 1000) / 1000; this.m.g.save.touch();
  }
  /** Another favourite and another one beside you every time. */
  private shuffle<K>(L: readonly K[]): K[] { const o = [...L], r = this.m.g.rng; for (let i = o.length - 1; i > 0; i--) { const k = r.int(0, i), t = o[i]; o[i] = o[k]; o[k] = t; } return o; }
  result(r: RunResult): void {
    const n = this.dnf ? this.racers.length : this.me.place; r.place = n; if (this.dnf) r.dnf = true; this.learn(n); if (this.e.duel) { ladderResult(this.m.g, this.e.duel, !this.dnf && n === 1, r); if (n > 1) r.tip = this.cost.tip(false); return; }
    // the place decides: a win is three stars, the podium two, coming home one. Who never crossed the line gets none
    r.tip = this.cost.tip(!this.dnf && n === 1); r.stars = this.dnf ? 0 : n === 1 ? 3 : n <= 3 && n < this.racers.length ? 2 : 1; r.headline = headline({ mode: 'race', place: n, stars: r.stars, wreckedHome: this.wreckedHome, dnf: this.dnf, day: (this.m.g.sky?.night ?? 1) < 0.6 });
  }
  clear(): void {
    const v = this.m.g.vehicles.player as Car; v.shotMode = false; v.shotT = 0; this.arm(undefined); this.guide.hide(); this.pursuit.end(); this.nav?.restore(); this.way = null; this.open = null; this.racers.length = 0; this.order.length = 0; this.m.view.race = null;
  }
}
