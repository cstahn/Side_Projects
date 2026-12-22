/**
 * RACE: grid, lights, laps, places, gaps. Checkpoints only mark progress and point the way: they never stop you and never
 * cost you anything, and a shortcut that rejoins the course counts. Progress comes from the same Track the rivals drive on.
 * One Route Breaker per course: when its set piece falls, the road ahead changes for everybody, for the rest of the race.
 */
import type { RunResult } from '../core/contracts';
import type { SetPieceInfo, V3, Vehicle } from '../core/types';
import { Track, type Course, type Where } from '../rivals/course';
import { clamp, headingOf } from '../core/math';
import { buildCourse, gridFor } from './courses';
import { tierFor, type EventDef } from './events';
import type { Modes, Rules, Spot } from './modes';
import { headline, ordinal } from './voice';

export interface Racer { id: number; name: string; color: number; v: Vehicle; w: Where; done: boolean; time: number; place: number; you: boolean; gap: number; lap: number }
const GATE = 170, MARK = 10; // metres between checkpoints; metres between the time marks that gaps are read from

export class Race implements Rules {
  readonly grid = true; readonly outro = 3.4; readonly wreckShow = 3;
  course: Course | null = null; track!: Track; readonly racers: Racer[] = []; me!: Racer; order: Racer[] = [];
  private cache = new Map<string, { course: Course; track: Track; src: unknown; grid: ReturnType<typeof gridFor>; routes: [V3[], V3[]] }>(); private routes: [V3[], V3[]] = [[], []];
  private e!: EventDef; private t = 0; private n = 0; private gate = 0; private gates = 1; private marks = new Float32Array(0); private marked = 0; private wrongT = 0; private wrong = false; private offSaid = false; private lastPlace = 0; private placeT = 0; private bestPlace = 9; private left = -1; private wreckedHome = false; private dnf = false; private broke = false; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 }; private near: V3 = { x: 0, y: 0, z: 0 }; private tmp: V3 = { x: 0, y: 0, z: 0 };
  constructor(private m: Modes) {
    m.g.events.on('setPieceFired', (x) => { if (x.routeBreaker || x.id === this.course?.routeBreaker?.setPiece) this.break_(x.id); });
  }

  begin(e: EventDef): void {
    const g = this.m.g, view = this.m.view; this.e = e; let c = this.cache.get(e.id);
    if (!c || c.src !== g.world.lanes) {
      const course = buildCourse(g.world, e.id, e.name, e.district, e.course!, g.setpieces.list.filter((s) => s.routeBreaker || s.id === e.course?.made?.routeBreaker?.setPiece)); if (!course) throw new Error('No streets to race on');
      const track = new Track(course); track.prepare(); const a = this.trace(track); track.broken = !!course.routeBreaker; const b = this.trace(track); track.broken = false;
      this.cache.set(e.id, (c = { course, track, src: g.world.lanes, grid: gridFor(g.world, track, 8), routes: [a, b] }));
    }
    this.course = c.course; this.track = c.track; this.routes = c.routes; this.track.restore(); const T = this.track, keys = (e.rivals ?? []).slice(0, 7), P = g.vehicles.player, mine = Math.min(keys.length, c.grid.length - 1);
    // you start at the back: everybody you are about to pass is in the picture
    this.arm(true); this.tell(); (g.rivals as { tier?: string }).tier = tierFor(e, g.save.d.level); g.rivals.spawnGrid(keys, c.grid.slice(0, keys.length)); this.m.place(P, c.grid[mine], 0);
    this.racers.length = 0; for (const r of g.rivals.list) this.racers.push({ id: r.id, name: r.name, color: r.color, v: r.vehicle, w: T.start(r.vehicle.pos), done: false, time: 0, place: r.place, you: false, gap: 0, lap: 1 });
    this.me = { id: P.id, name: 'You', color: P.paint, v: P, w: T.start(P.pos), done: false, time: 0, place: this.racers.length + 1, you: true, gap: 0, lap: 1 }; this.racers.push(this.me);
    for (const r of this.racers) { if (r.w.total > 0) T.jump(r.w, Math.min(0, r.w.total - T.len)); this.m.hold(r.v, r.v.pos.x, r.v.pos.z); }
    this.order = [...this.racers]; this.t = this.n = this.gate = this.marked = 0; this.wrongT = 0; this.wrong = this.offSaid = this.wreckedHome = this.dnf = this.broke = false; this.lastPlace = 0; this.placeT = 0; this.bestPlace = this.racers.length; this.left = -1;
    this.gates = Math.max(1, Math.round(T.distance / GATE)); const need = Math.ceil(T.distance / MARK) + 2; if (this.marks.length < need) this.marks = new Float32Array(need); this.marks.fill(-1);
    view.laps = T.course.laps; view.lap = 1; view.racers = this.racers.length; view.route = this.routes[0]; view.objective = T.course.closed ? `${T.course.laps} laps. First one home wins` : 'First one there wins'; this.sort(); this.publish(); this.aim();
  }
  /** In a race the piece that changes the route is a Route Breaker: three cells, and the HUD says so. Elsewhere it is an ordinary set piece. */
  private arm(on: boolean): void {
    if (this.piece) { this.piece.info.cost = this.piece.cost; this.piece.info.routeBreaker = this.piece.flag; this.piece = null; } const id = this.course?.routeBreaker?.setPiece, info = on && id ? this.m.g.setpieces.list.find((s) => s.id === id) : undefined; if (!info) return;
    this.piece = { info, cost: info.cost, flag: info.routeBreaker }; info.cost = 3; info.routeBreaker = true;
  }
  private piece: { info: SetPieceInfo; cost: 1 | 3; flag: boolean } | null = null;
  /** Rivals drive the same course object. */
  private tell(): void { const r = this.m.g.rivals as { setCourse?: (c: Course | null, t?: Track) => void }; r.setCourse?.(this.course, this.track); }
  private trace(T: Track): V3[] { const S = T.strip(-1), out: V3[] = [], n = Math.max(8, Math.round(S.len / 9)); for (let i = 0; i < n + (S.closed ? 1 : 1); i++) out.push(S.place((S.len * Math.min(i, n)) / n, 0, { x: 0, y: 0, z: 0 })); return out; }
  private break_(id: string): void {
    const T = this.track; if (!this.m.live || this.m.event.mode !== 'race' || !T || this.broke || T.course.routeBreaker?.setPiece !== id) return; this.broke = true; T.breakRoute(); // the rivals may have told the shared track already
     this.m.view.route = this.routes[1]; this.m.say('route', 'hot'); this.m.g.audio.play('mayhem_ready'); this.aim();
  }

  go(launch: number): void {
    const g = this.m.g; this.m.view.objective = ''; for (const r of this.racers) if (!r.you) { const v = r.v, s = g.rng.range(8, 17); this.tmp.x = v.fwd.x * s; this.tmp.y = 0; this.tmp.z = v.fwd.z * s; v.body.setLinvel(this.tmp, true); } void launch;
    for (const r of this.racers) g.events.emit('raceLap', { v: r.v, lap: 1 });
  }

  step(dt: number): void {
    const T = this.track, g = this.m.g, view = this.m.view, play = view.phase === 'play'; this.t += dt; this.n++;
    for (const r of this.racers) {
      if (r.done) continue; T.follow(r.w, r.v.pos, dt); if (r.w.total >= T.distance) { this.home(r); continue; }
      const lap = clamp(Math.floor(r.w.total / T.len) + 1, 1, T.course.laps); if (T.course.closed && lap > r.lap) { r.lap = lap; g.events.emit('raceLap', { v: r.v, lap }); if (r.you) { view.lap = lap; g.score.addMayhem(0.35); } }
    }
    // time marks: when did the leader pass here? Everybody else's gap is read from them.
    const lead = this.order[0]; let done = 0; for (const r of this.racers) done = Math.max(done, r.done ? T.distance : r.w.best); for (let i = Math.floor(done / MARK); this.marked <= i && this.marked < this.marks.length; this.marked++) this.marks[this.marked] = this.t; void lead;
    if (this.n % 6 === 0) { this.sort(); this.publish(); } if (!play) return;
    this.places(dt); this.checkpoints(); this.sense(dt);
    // the others are all home: a fair while to finish, then the lights go out
    if (this.left < 0 && this.racers.length > 1 && this.racers.every((r) => r.done || r.you)) { this.left = 45; this.m.say('lastOrders', 'bad'); } if (this.left >= 0) { view.timeLeft = this.left; if ((this.left -= dt) <= 0) { this.dnf = true; this.m.flag(); } }
  }
  private home(r: Racer): void {
    const g = this.m.g, T = this.track; r.done = true; r.time = this.t; let n = 1; for (const q of this.racers) if (q !== r && q.done) n++; r.place = n; g.events.emit('raceFinish', { v: r.v, place: n }); const info = g.rivals.list.find((q) => q.id === r.id); if (info) { info.finished = true; info.place = n; }
    if (!r.you) return; this.sort(); this.publish(); if (this.m.view.phase !== 'play') return; this.wreckedHome = r.v.wrecked; const behind = this.racers.some((q) => q !== r && q.done && this.t - q.time < 0.35), P = ordinal(n);
    g.fx.slowmo(0.22, 1.15, 0.6); g.fx.impactFrame(0.5); if (n === 1) g.audio.play('applause'); g.haptics.pulse(1, 90);
    if (this.wreckedHome) this.m.say('wreckedHome', 'hot'); else if (behind) this.m.say('photo', 'bad'); else if (n === 1) this.m.say('win', 'good'); else if (n <= 3) this.m.say('podium', 'good', 0, P); else this.m.say('finish', 'cool', 0, P);
    if (n === 1) this.confetti(T); this.m.flag();
  }
  private confetti(T: Track): void { const S = T.strip(-1); for (const k of [-1, 1]) { S.place(S.closed ? 4 : S.len - 2, k * 7, this.tmp); this.tmp.y += 2.5; this.m.g.fx.burst('confetti', this.tmp, { power: 1.6, count: 40 }); } }

  // ---------------------------------------------------------------- who is where
  private sort(): void { // insertion sort: the order hardly ever changes
    const a = this.order; const before = (p: Racer, q: Racer) => (p.done !== q.done ? p.done : p.done ? p.time < q.time : p.w.total > q.w.total);
    for (let i = 1; i < a.length; i++) { const r = a[i]; let k = i - 1; while (k >= 0 && before(r, a[k])) { a[k + 1] = a[k]; k--; } a[k + 1] = r; }
    for (let i = 0; i < a.length; i++) a[i].place = i + 1;
  }
  private publish(): void {
    const view = this.m.view, L = this.m.g.rivals.list, T = this.track;
    this.order.forEach((r, i) => {
      if (i === 0) r.gap = 0; else if (r.done) r.gap = r.time - this.order[0].time; else { const k = Math.floor(Math.max(0, r.w.total) / MARK), at = this.marks[k]; r.gap = at >= 0 && r.w.total > 0 ? Math.max(0.1, this.t - at) : i * 0.1; }
      const s = this.m.row(i); s.id = r.id; s.name = r.name; s.color = r.color; s.place = i + 1; s.score = Math.round(r.w.total); s.you = r.you; s.out = false; s.gap = Math.round(r.gap * 10) / 10;
      if (r.you) view.place = i + 1;
    });
    view.standings.length = this.order.length; for (const q of L) { const r = this.racers.find((x) => x.id === q.id); if (r) { q.place = r.place; q.lap = r.lap; q.progress = r.w.total; q.finished = r.done; } } void T;
  }
  private places(dt: number): void {
    const p = this.me.place, n = this.racers.length; this.placeT -= dt; if (this.t < 1.5) { this.lastPlace = p; return; } if (p === this.lastPlace || this.placeT > 0 || this.me.v.wrecked) return; const was = this.lastPlace, up = p < was; this.lastPlace = p; this.placeT = 1.2;
    if (up) { if (p < this.bestPlace) { this.bestPlace = p; this.m.g.score.addMayhem(0.25); } if (p === 1) this.m.say('lead', 'good', 1.2); else if (p <= 3 || p < n - 2) this.m.say('up', 'good', 3.5, ordinal(p)); }
    else if (was === 1) this.m.say('lostLead', 'bad', 1.5); else if (p === n && n > 2) this.m.say('last', 'bad', 4); else this.m.say('down', 'bad', 6, ordinal(p));
  }

  // ---------------------------------------------------------------- the way
  private gateAt(i: number): number { return (this.track.distance * (i + 1)) / this.gates; }
  private aim(): void {
    const T = this.track, S = T.strip(-1), d = this.gateAt(Math.min(this.gate, this.gates - 1)), m = T.course.closed ? d % T.len : Math.min(d, T.len), last = this.gate >= this.gates - 1; S.place(S.fromMain(m), 0, this.near); this.m.view.next = this.near;
    this.m.gates.show(this.near, S.heading(S.fromMain(m)), S.read(S.half, S.fromMain(m)), last);
  }
  private checkpoints(): void { let hit = false; while (this.gate < this.gates - 1 && this.me.w.total >= this.gateAt(this.gate)) { this.gate++; hit = true; } if (!hit) return; this.m.g.audio.play('collect', { vol: 0.55, rate: 1.1 }); this.m.gates.passed(); this.aim(); }
  /** Wrong way, or off the map. A hint, never a punishment. */
  private sense(dt: number): void {
    const w = this.me.w, v = this.me.v, S = w.strip, sp = v.speed, along = v.vel.x * S.read(S.tx, w.s) + v.vel.z * S.read(S.tz, w.s), g = this.m.g;
    this.wrongT = !v.wrecked && !w.off && sp > 8 && along < -0.5 * sp ? this.wrongT + dt : Math.max(0, this.wrongT - dt * 3);
    if (!this.wrong && this.wrongT > 1.1) { this.wrong = true; this.m.say('wrongWay', 'bad'); g.audio.play('ui_error'); g.ui.hint('WRONG WAY. TURN ROUND'); } else if (this.wrong && this.wrongT === 0) { this.wrong = false; g.ui.hint(null); }
    const lost = w.off && w.offT > 2.5; if (lost && !this.offSaid) { this.offSaid = true; g.ui.hint('THE RACE IS THAT WAY. RESET PUTS YOU BACK', g.input.device === 'keyboard' ? 'R' : undefined); } else if (this.offSaid && !w.off) { this.offSaid = false; g.ui.hint(null); }
  }
  /** Back on the course where you left it, facing the right way, on the emptiest side of the road. */
  spot(): Spot {
    const T = this.track, w = this.me.w, g = this.m.g, o = this.spot_, S = T.strip(-1), done = Math.min(w.total, T.distance - 1); let best = 0, room = -1; const s0 = S.fromMain(T.course.closed ? ((done % T.len) + T.len) % T.len : clamp(done, 0, T.len)), half = Math.min(6, S.read(S.half, s0) - 2.2);
    for (const side of [clamp(w.side, -half, half), 0, half * 0.6, -half * 0.6]) { S.place(s0, side, this.tmp); let d = 40; for (const q of g.vehicles.list) if (q !== this.me.v) d = Math.min(d, Math.hypot(q.pos.x - this.tmp.x, q.pos.z - this.tmp.z)); if (d > room + 1) { room = d; best = side; } if (d > 9) break; }
    S.place(s0, best, o.pos); o.pos.y = Math.max(o.pos.y, g.world.groundY(o.pos.x, o.pos.z)) + 0.05; o.heading = headingOf(S.read(S.tx, s0), S.read(S.tz, s0)); o.speed = 24; if (w.off) T.jump(w, w.total); return o;
  }

  // ---------------------------------------------------------------- the end
  flag(): void { this.m.honour.lap(this.track, this.me.w); if (this.dnf) { this.m.g.audio.play('finish_lose'); this.m.g.ui.callout('LIGHTS OUT', 'They went home without you', 'bad'); } }
  result(r: RunResult): void {
    const n = this.me.place; r.place = n; const goal = this.e.goals?.[0] ?? Infinity;
    // finish, podium and win are one star each, and so is a good night's wrecking: any three of them will do
    r.stars = this.dnf ? (r.score >= goal ? 1 : 0) : Math.min(3, 1 + (n <= 3 ? 1 : 0) + (n === 1 ? 1 : 0) + (r.score >= goal ? 1 : 0)); r.headline = headline({ mode: 'race', place: n, stars: r.stars, wreckedHome: this.wreckedHome, dnf: this.dnf });
  }
  clear(): void { this.arm(false); this.course = null; this.racers.length = 0; this.order.length = 0; }
}
