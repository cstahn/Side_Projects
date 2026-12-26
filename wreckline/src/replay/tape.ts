/**
 * THE TAPE: the last seconds of play, written down 30 times a second into rings of fixed size (src/replay/replay.ts plays them).
 *
 * Nothing here simulates or draws. After every second physics step it looks at what can be seen round the player and notes it:
 *   cars       pose, wheels, doors, lamps, parts of up to CARS vehicles within REACH metres
 *   dents      every dent of every vehicle, as a list with times. A body can be made new and bent again up to any moment
 *   loose      the flying pieces of props.ts (84 real bodies, 96 light ones) and the lost parts of cars (view.ts)
 *   gone       which street furniture and shop windows broke when
 *   came       which parts of houses turned up when: a roof that sags, the ruin (world/houses.ts)
 *   giants     the moving nodes of set pieces that have been fired, only when they move
 *   ball       the bowling balls of GUTTER BALL, both of them: place, size, turn (weapons/ball.ts writes and shows them)
 *   events     what set off sparks, glass, fire and noise. It is set off again when the tape gets there
 * All rings are made once, behind the loading bar. While driving nothing is allocated except the first time an entry of a list is used.
 */
import type * as THREE from 'three';
import type { Dent, EventMap, Q4, V3, Vehicle, VehicleDef } from '../core/types';
import type { Game } from '../core/contracts';
import { PARTS } from '../render/midnight';
import { DENT_RING } from '../vehicle/damage';
import { BALL, BALL_TAPE } from '../weapons/ball';

/** Notes per second of game time, how many are kept (18 s), vehicles in each. */ export const HZ = 30, FRAMES = 540, CARS = 40;
/** Metres round the player: from here on a vehicle is on the tape, and from here on it is taken off again. */ export const REACH = 95, LEAVE = 112;
/** 84 rigid and 96 light pieces, see props.ts. */ export const RIGID = 84, LOOSE = 180;
export const DENTS = 1400 /* four times what a crash with thirty cars needs */, EVENTS = 1100, /** Wrecks, blasts, houses, giants: what the film is about has a ring of its own, so that no shower of sparks pushes it out. */ DEAR = 200, SPAWNS = 760, PIECES = 140, MOVES = 4800, NODES = 440, WHO = 512, GONES = 900, CAMES = 200;
/** Numbers of all balls in one note. */ export const BALLS = BALL.most * BALL_TAPE;
const CF = 4, CI = 14, CB = 24, CU = 12, LI = 6, PI = 7, POS = 128; export const NONE = 0xffff;

/** A vehicle as it was when it came on the tape. The real one may have been put away and used again since. */
export interface Actor { uid: number; v: Vehicle; id: number; kind: Vehicle['kind']; def: VehicleDef; paint: number; paint2: number; glow: number; heavy: boolean; finish?: string }
export interface Spawn { f: number; slot: number; uid: number; piece: unknown; kind: number; scale: number; r: number; g: number; b: number; dx: number; dy: number; dz: number }
export interface Lost { f: number; slot: number; uid: number; part: number }
export type Heard = 'impact' | 'scrape' | 'smash' | 'wreck' | 'glass' | 'explosion' | 'partGone' | 'land' | 'boostStart' | 'setPieceLanded' | 'setPieceFired' | 'burst' | 'houseDown' | /** Half a second later, made by replay.ts for the ear. */ 'rumble';
const RARE = new Set<Heard>(['wreck', 'explosion', 'houseDown', 'setPieceFired', 'setPieceLanded']);
/** One event. The fields mean what they mean in EventMap; x, y, k = numbers in the order of the event. */
export interface Note { f: number; /** Running number: several things happen in one note. */ q: number; kind: Heard; a: number; b: number; p: V3; n: V3; v: V3; x: number; y: number; k: number; by: number; s: string; m: string; /** Blasts: s = size, m = look, w = kind, k = number in the chain. Houses: s = size, m = name, w = kind, k = which. */ w: string; big: boolean; o?: object }
interface Mark { /** Which tape it belongs to: racers keep their number from run to run. */ gen: number; uid: number; id: number; seen: number; fixed: number; slot: number }
type Marked = Vehicle & { _tape?: Mark };
/** How a kind of piece in props.ts looks to the tape. */
interface Loose { on: boolean; uid: number; p: V3; q: Q4; shrink?: number; age: number; life: number; r: number; g: number; b: number; mesh?: unknown; piece?: unknown; kind?: number; scale?: number; dx?: number; dy?: number; dz?: number }
interface PropsTape { rigid: Loose[]; light: Loose[]; gone: number[]; came?: number[]; glass: { gone: readonly number[] } | null }
interface PieceTape { drops: { body: { translation(o: V3): V3; rotation(o: Q4): Q4 }; slot: number; life: number }[] }
interface Stage { p: { phase: string; info: { id: string; pos: V3 } }; objs: THREE.Object3D[] }
/** A thing that moves in a set piece: a node, or one copy in a small instanced mesh. */
export interface Node { o: THREE.Object3D; at: number; f: number; stage: Stage; /** How it was while nobody had touched the thing: twelve numbers, and visible. */ was: Float32Array; seen: boolean }

const clip = (x: number): number => (x > 32767 ? 32767 : x < -32768 ? -32768 : Math.round(x)), byte = (x: number): number => (x > 127 ? 127 : x < -127 ? -127 : Math.round(x)), TAU = Math.PI * 2, spun = (a: number): number => Math.round((((a % TAU) + TAU) % TAU) * 5000);
const P: V3 = { x: 0, y: 0, z: 0 }, Q: Q4 = { x: 0, y: 0, z: 0, w: 1 };

export class Tape {
  /** Notes written since the last cut, and the number of the first that still counts. Note f sits at f % FRAMES. */ n = 0; first = 0;
  /** Off on phones where it would cost more than it is worth. */ off = false; /** Milliseconds per note, smoothed. */ ms = 0; private odd = false; private slowFor = 0;
  /** Middle of every note (the player), and when it was in game time. */ readonly origin = new Float32Array(FRAMES * 3); readonly time = new Float32Array(FRAMES); /** Cars on the crash bill at that moment: the replay shows this number and counts nothing itself. */ readonly pile = new Uint8Array(FRAMES);
  readonly who = new Uint16Array(FRAMES * CARS); readonly cf = new Float32Array(FRAMES * CARS * CF); readonly ci = new Int16Array(FRAMES * CARS * CI); readonly cb = new Int8Array(FRAMES * CARS * CB); readonly cu = new Uint8Array(FRAMES * CARS * CU);
  readonly li = new Int16Array(FRAMES * LOOSE * LI); readonly lu = new Uint8Array(FRAMES * LOOSE); readonly pi = new Int16Array(FRAMES * PARTS * PI); readonly pu = new Uint8Array(FRAMES * PARTS);
  readonly dent = new Float32Array(DENTS * 8); readonly dentF = new Int32Array(DENTS); readonly dentUid = new Int32Array(DENTS); /** 0 dent, 1 dent in a wreck (goes deeper), 2 made whole again, 3 charred by a blast. */ readonly dentK = new Uint8Array(DENTS); dents = 0;
  readonly move = new Float32Array(MOVES * 12); readonly moveF = new Int32Array(MOVES); readonly moveN = new Int16Array(MOVES); readonly moveOn = new Uint8Array(MOVES); moves = 0; readonly nodes: Node[] = []; private last = new Float32Array(NODES * 13); private staged = new Set<Stage>();
  /** The bowling balls: place round the player like the pieces, size, turn. */ readonly balls = new Int16Array(FRAMES * BALLS); private ball = new Float32Array(BALLS);
  readonly actors: (Actor | null)[] = new Array<Actor | null>(WHO).fill(null); private actor = 0; private uids = 1; private gen = 1; private slots: { v: Marked | null; uid: number; at: number; far: number }[] = Array.from({ length: CARS }, () => ({ v: null, uid: 0, at: NONE, far: 0 }));
  readonly spawns: Spawn[] = []; spawned = 0; private uidOf = new Int32Array(LOOSE).fill(-1); readonly lost: Lost[] = []; losses = 0; private notes: Note[] = []; private noted = 0; private dear: Note[] = []; private dears = 0; private turn = 0;
  /** Props that broke and when; shop windows only when, because they are drawn in the order in which they broke. */ readonly gone = new Int32Array(GONES); readonly goneF = new Int32Array(GONES); gones = 0; private goneAt = 0; /** What appeared (props.came). */ readonly came = new Int32Array(CAMES); readonly cameF = new Int32Array(CAMES); cames = 0; private cameAt = 0; glassAt = 0; readonly glassF: number[] = []; /** How many were broken when the tape began. */ glassWas = 0;
  constructor(private g: Game) { this.listen(); }
  get bytes(): number { let n = 0; for (const a of Object.values(this)) if (ArrayBuffer.isView(a)) n += a.byteLength; return n + (EVENTS + DEAR + SPAWNS) * 200; }
  /** Everything that can still be heard, in the order in which it happened. */ get heard(): Note[] { const o: Note[] = [], f = this.start; for (const L of [this.notes, this.dear]) for (const n of L) if (n.f >= f && n.q >= this.from) o.push(n); return o.sort((a, b) => a.q - b.q); } /** What was noted before the last cut is not part of this film. */ private from = 0;
  /** Notes that can be played. */ get length(): number { return Math.min(this.n - this.first, FRAMES - 1); } /** The oldest of them. */ get start(): number { return this.n - this.length; }
  get seconds(): number { return this.length / HZ; }

  /** A new run, or the city stands whole again: what was before cannot be shown any more. */
  clear(): void {
    this.first = this.n; this.odd = false; for (const s of this.slots) { s.v = null; s.at = NONE; } this.actors.fill(null); this.uidOf.fill(-1); this.staged.clear(); this.nodes.length = 0; this.from = this.turn; this.moves = this.dents = this.spawned = this.losses = this.noted = this.dears = this.gones = this.cames = 0;
    const T = this.props; this.goneAt = T?.gone.length ?? 0; this.cameAt = T?.came?.length ?? 0; this.glassAt = this.glassWas = T?.glass?.gone.length ?? 0; this.glassF.length = 0; this.gen++;
  }
  /** A ruin far away was rebuilt (props.rebuild): so many old entries have left the two lists. What is on the tape is younger than that and stays. */ forget(gone: number, came: number): void { this.goneAt = Math.max(0, this.goneAt - gone); this.cameAt = Math.max(0, this.cameAt - came); }
  /** Entry i of the broken panes and holes has made room for a new one (shopglass.ts): those behind it have moved up. */ unglass(i: number): void { if (i >= this.glassAt) return; this.glassAt--; if (i < this.glassWas) this.glassWas--; else this.glassF.splice(i - this.glassWas, 1); }
  private get props(): PropsTape | null { const p = this.g.props as unknown as Partial<PropsTape>; return p?.rigid && p.gone ? (p as PropsTape) : null; }
  /** Can what happens now be shown later? Not the way there and not the bill. */
  private get live(): boolean { const g = this.g; if (!g.playing || this.off) return false; const c = g.modes?.view?.crash?.phase; return c === 'bill' || c === 'done' ? this.tail > 0 : c !== 'guide'; }
  /** Notes that are still written while the bill is printed: the last thing should have come down. */ private tail = 0;
  private phase = ''; /** How often the player's car had been made whole. */ private line = 0;

  /** After every physics step. */
  step(): void {
    if (!this.live) return; const c = this.g.modes?.view?.crash?.phase ?? ''; if (c === 'crash') this.tail = HZ * 2.2; else if (c === 'bill' || c === 'done') this.tail -= .5; const me = this.g.vehicles?.player?.rig.repaired ?? 0; if (c === 'launch' && (this.phase !== c || me !== this.line)) this.clear(); /* on the line again, also straight out of a lost crash or half way down the run-up: the drive before is not part of this film */ this.phase = c; this.line = me;
    if ((this.odd = !this.odd)) return; const t = performance.now(), pl = this.g.vehicles?.player; if (!pl) return; const T = this.props; if (T && T.gone.length < this.goneAt) this.clear();
    const f = this.n, i = f % FRAMES, o = pl.pos; this.origin[i * 3] = o.x; this.origin[i * 3 + 1] = o.y; this.origin[i * 3 + 2] = o.z; this.time[i] = this.g.time.now; this.pile[i] = this.g.modes?.view?.crash?.cars ?? 0;
    this.cars(f, i, o); if (T) this.loose(f, i, T); this.pieces(i); this.giants(f); this.bowl(i); this.n++;
    const d = performance.now() - t; this.ms += (d - this.ms) * .02; if (this.g.gfx?.quality === 'low' && this.n > 300) { this.slowFor = this.ms > .6 /* 0.3 per step: every second one writes */ ? this.slowFor + 1 : 0; if (this.slowFor > 150) { this.off = true; this.clear(); } }
  }

  // ---------------------------------------------------------------- cars
  private mark(v: Marked): Mark {
    let m = v._tape; if (!m) m = v._tape = { gen: 0, uid: 0, id: 0, seen: 0, fixed: 0, slot: -1 }; if (!m.uid || m.id !== v.id || m.gen !== this.gen) { m.gen = this.gen; m.uid = this.uids++; m.id = v.id; m.fixed = v.rig.repaired; m.seen = Math.max(v.rig.whole, v.rig.dentCount - DENT_RING) /* bent before the tape began, but never what was repaired since: that was the run before */; m.slot = -1; } return m;
  }
  private uid(v: Vehicle | null | undefined): number { return v ? this.mark(v).uid : 0; }
  private cars(f: number, i: number, o: V3): void {
    const L = this.g.vehicles.list, S = this.slots; let free = 0; for (const s of S) { const v = s.v; if (!v) continue; s.far = Math.hypot(v.pos.x - o.x, v.pos.z - o.z); if (v._tape!.uid !== s.uid || v.id !== v._tape!.id || !L.includes(v) || s.far > LEAVE) { if (v._tape!.uid === s.uid) v._tape!.slot = -1; s.v = null; } }
    for (let k = 0; k < L.length; k++) {
      const v = L[k] as Marked, m = this.mark(v), r = v.rig; if (m.fixed !== r.repaired) { m.fixed = r.repaired; m.seen = r.whole; this.press(f, m.uid, 2, null); } if (m.seen < r.dentCount - DENT_RING) m.seen = r.dentCount - DENT_RING; while (m.seen < r.dentCount) this.press(f, m.uid, v.wrecked ? 1 : 0, r.dents[m.seen++ % DENT_RING]);
      if (m.slot >= 0) continue; const d = v.kind === 'player' ? 0 : Math.hypot(v.pos.x - o.x, v.pos.z - o.z); if (d > REACH) continue; while (free < CARS && S[free].v) free++; let q = free; if (q >= CARS) { q = 0; for (let j = 1; j < CARS; j++) if (S[j].far > S[q].far) q = j; if (S[q].far < d + 12) continue; S[q].v!._tape!.slot = -1; }
      const s = S[q]; while (S.some((x) => x !== s && x.v && x.at === this.actor)) this.actor = (this.actor + 1) % WHO; /* round the ring, but never into the place of somebody who is still here: the player keeps the first one for the whole run */ s.v = v; s.uid = m.uid; s.far = d; s.at = this.actor; m.slot = q; this.actor = (this.actor + 1) % WHO; const a = (this.actors[s.at] ??= { uid: 0, v, id: 0, kind: 'traffic', def: v.def, paint: 0, paint2: 0, glow: 0, heavy: false }); a.uid = m.uid; a.v = v; a.id = v.id; a.kind = v.kind; a.def = v.def; a.paint = v.paint; a.paint2 = v.paint2; a.glow = v.glow; a.heavy = v.heavy; a.finish = (v as { finish?: string }).finish;
    }
    for (let s = 0; s < CARS; s++) { const at = i * CARS + s, v = S[s].v; if (!v) { this.who[at] = NONE; continue; } this.who[at] = S[s].at; this.car(at, v); }
  }
  private car(at: number, v: Vehicle): void {
    const F = this.cf, I = this.ci, B = this.cb, U = this.cu, r = v.rig; let o = at * CF; F[o] = v.pos.x; F[o + 1] = v.pos.y; F[o + 2] = v.pos.z; F[o + 3] = v.wreckTime;
    o = at * CI; I[o] = v.rot.x * 32767; I[o + 1] = v.rot.y * 32767; I[o + 2] = v.rot.z * 32767; I[o + 3] = v.rot.w * 32767; I[o + 4] = clip(v.vel.x * 64); I[o + 5] = clip(v.vel.y * 64); I[o + 6] = clip(v.vel.z * 64); for (let k = 0; k < 4; k++) I[o + 7 + k] = spun(r.spin[k]); I[o + 11] = clip(r.steer * 10000); I[o + 12] = clip(v.driftAngle * 5000); I[o + 13] = clip(v.latSpeed * 100);
    o = at * CB; for (let k = 0; k < 4; k++) B[o + k] = byte(r.susp[k] * 250); for (let k = 0; k < 20; k++) B[o + 4 + k] = byte(r.hinge[k] * 40);
    o = at * CU; for (let k = 0; k < 5; k++) { const p = v.parts, q = k * 4; U[o + k] = p[q] | p[q + 1] << 2 | p[q + 2] << 4 | p[q + 3] << 6; }
    U[o + 5] = (v.wrecked ? 1 : 0) | (v.boosting ? 2 : 0) | (v.drifting ? 4 : 0) | (r.brakeLight ? 8 : 0) | (r.reverse ? 16 : 0) | (v.input.brake > .8 ? 32 : 0); U[o + 6] = v.grounded | r.indicator + 1 << 3; U[o + 7] = Math.max(0, Math.min(255, v.health * 255)); U[o + 8] = (r.flat ?? 0) * 255; U[o + 9] = Math.min(255, v.mods.scale * 50);
  }
  private press(f: number, uid: number, kind: number, d: Dent | null, k = 0): void { const i = this.dents++ % DENTS, o = i * 8, D = this.dent; this.dentF[i] = f; this.dentUid[i] = uid; this.dentK[i] = kind; if (d) { D[o] = d.x; D[o + 1] = d.y; D[o + 2] = d.z; D[o + 3] = d.dx; D[o + 4] = d.dy; D[o + 5] = d.dz; D[o + 6] = d.r; D[o + 7] = d.depth; } else D[o] = k; }

  // ---------------------------------------------------------------- what view.ts tells: things that only the picture knows
  /** A blast chars a body, k = how much. */ blast(v: Vehicle, k: number): void { if (this.live) this.press(this.n, this.uid(v), 3, null, k); }
  /** ... and crumples it. */ crush(v: Vehicle, d: Dent): void { if (this.live) this.press(this.n, this.uid(v), v.wrecked ? 1 : 0, d); }
  /** A part has come off and lies in this slot of the heap. */ part(slot: number, v: Vehicle, part: number): void { if (!this.live) return; const e = (this.lost[this.losses++ % PIECES] ??= { f: 0, slot: 0, uid: 0, part: 0 }); e.f = this.n; e.slot = slot; e.uid = this.uid(v); e.part = part; }
  private pieces(i: number): void {
    const V = (this.g as unknown as { view?: PieceTape }).view, U = this.pu, I = this.pi, O = this.origin, a = i * PARTS; for (let s = 0; s < PARTS; s++) U[a + s] = 255; if (!V?.drops) return;
    for (const d of V.drops) { if (d.life <= 0) continue; const p = d.body.translation(P) ?? P, q = d.body.rotation(Q) ?? Q, o = (a + d.slot) * PI; U[a + d.slot] = d.life < .6 ? 254 - Math.round(d.life / .6 * 254) : 0; I[o] = clip((p.x - O[i * 3]) * POS); I[o + 1] = clip((p.y - O[i * 3 + 1]) * POS); I[o + 2] = clip((p.z - O[i * 3 + 2]) * POS); I[o + 3] = q.x * 32767; I[o + 4] = q.y * 32767; I[o + 5] = q.z * 32767; I[o + 6] = q.w * 32767; }
  }

  // ---------------------------------------------------------------- street furniture
  private loose(f: number, i: number, T: PropsTape): void {
    for (; this.goneAt < T.gone.length; this.goneAt++) { const k = this.gones++ % GONES; this.gone[k] = T.gone[this.goneAt]; this.goneF[k] = f; } for (const L = T.came ?? []; this.cameAt < L.length; this.cameAt++) { const k = this.cames++ % CAMES; this.came[k] = L[this.cameAt]; this.cameF[k] = f; } const w = T.glass?.gone.length ?? 0; for (; this.glassAt < w; this.glassAt++) this.glassF.push(f);
    for (let s = 0; s < RIGID; s++) this.bit(f, i, s, T.rigid[s], T.rigid[s].shrink ?? 0); for (let s = RIGID; s < LOOSE; s++) { const l = T.light[s - RIGID]; this.bit(f, i, s, l, l.on && l.age > l.life ? (l.age - l.life) / .45 : 0); }
  }
  private bit(f: number, i: number, s: number, l: Loose, shrink: number): void {
    const at = i * LOOSE + s; if (!l.on) { this.lu[at] = 255; return; }
    if (this.uidOf[s] !== l.uid) { this.uidOf[s] = l.uid; const e = (this.spawns[this.spawned++ % SPAWNS] ??= { f: 0, slot: 0, uid: 0, piece: null, kind: -1, scale: 1, r: 1, g: 1, b: 1, dx: 0, dy: 0, dz: 0 }); e.f = f; e.slot = s; e.uid = l.uid; e.piece = l.mesh ?? l.piece; e.kind = l.kind ?? -1; e.scale = l.scale ?? 1; e.r = l.r; e.g = l.g; e.b = l.b; e.dx = l.dx ?? 0; e.dy = l.dy ?? 0; e.dz = l.dz ?? 0; }
    const O = this.origin, I = this.li, o = at * LI, q = l.q, g = q.w < 0 ? -32767 : 32767; this.lu[at] = Math.min(254, shrink * 254); I[o] = clip((l.p.x - O[i * 3]) * POS); I[o + 1] = clip((l.p.y - O[i * 3 + 1]) * POS); I[o + 2] = clip((l.p.z - O[i * 3 + 2]) * POS); I[o + 3] = q.x * g; I[o + 4] = q.y * g; I[o + 5] = q.z * g;
  }

  private bowl(i: number): void {
    const B = this.ball, I = this.balls, O = this.origin, W = (this.g.weapons as { ball?: { note(o: Float32Array, at: number): void } } | undefined)?.ball; W?.note(B, 0);
    for (let k = 0; k < BALLS; k++) { const c = k % BALL_TAPE, a = i * BALLS + k; I[a] = c < 3 ? clip((B[k] - O[i * 3 + c]) * POS) : c === 3 ? clip(B[k] * 8192) : B[k] * 32767; }
  }
  /** One note of the balls as weapons/ball.ts wrote it. */
  bowled(i: number, o: Float32Array, at: number): void { for (let k = 0; k < BALLS; k++) { const c = k % BALL_TAPE, v = this.balls[i * BALLS + k]; o[at + k] = c < 3 ? v / POS + this.origin[i * 3 + c] : c === 3 ? v / 8192 : v / 32767; } }

  // ---------------------------------------------------------------- set pieces
  private giants(f: number): void {
    const S = (this.g.setpieces as unknown as { stages?: Stage[] })?.stages; if (!S) return; const o = this.g.vehicles.player.pos;
    // whole ones near by are looked at twice a second: how they stood is only known before they are fired
    if (f % 15 === 0) { for (const s of S) if (!this.staged.has(s) && Math.hypot(s.p.info.pos.x - o.x, s.p.info.pos.z - o.z) < 170) this.enrol(s); for (const n of this.nodes) if (n.stage.p.phase === 'idle') { const e = this.numbers(n), a = n.at < 0 ? 0 : n.at * 16; for (let c = 0, q = 0; c < 4; c++) for (let r = 0; r < 3; r++, q++) n.was[q] = e[a + c * 4 + r]; n.seen = n.o.visible; n.f = -1; } }
    const N = this.nodes, W = this.last; for (let k = 0; k < N.length; k++) {
      const n = N[k]; if (n.stage.p.phase === 'idle') continue; if (n.f === -1) { n.f = -2; continue; } /* it has not been drawn yet since it was let go: its parts still lie where the last one fell */ const e = this.numbers(n), a = n.at < 0 ? 0 : n.at * 16, w = k * 13, on = n.o.visible ? 1 : 0; let same = n.f >= 0 && W[w + 12] === on; if (same) for (let c = 0, q = 0; c < 4 && same; c++) for (let r = 0; r < 3; r++, q++) if (Math.abs(W[w + q] - e[a + c * 4 + r]) > 1e-4) { same = false; break; } if (same) continue; n.f = f;
      const m = this.moves++ % MOVES, M = this.move; this.moveF[m] = f; this.moveN[m] = k; this.moveOn[m] = on; W[w + 12] = on; for (let c = 0, q = 0; c < 4; c++) for (let r = 0; r < 3; r++, q++) W[w + q] = M[m * 12 + q] = e[a + c * 4 + r];
    }
  }
private numbers(n: Node): ArrayLike<number> { return n.at < 0 ? n.o.matrix.elements : ((n.o as THREE.InstancedMesh).instanceMatrix.array as Float32Array); }
  private enrol(s: Stage): void { this.staged.add(s); for (const o of s.objs) o.traverse((n) => { const im = n as THREE.InstancedMesh, few = im.isInstancedMesh ? im.instanceMatrix.count : 0; for (let at = -1; at < (few <= 8 ? few : 0); at++) if (this.nodes.length < NODES) this.nodes.push({ o: n, at, f: s.p.phase === 'idle' ? -1 : -2, stage: s, was: new Float32Array(12), seen: n.visible }); }); }

  // ---------------------------------------------------------------- what happens
  private note(kind: Heard, p: V3): Note { const own = RARE.has(kind), L = own ? this.dear : this.notes, e = (L[own ? this.dears++ % DEAR : this.noted++ % EVENTS] ??= { f: 0, q: 0, kind, a: 0, b: 0, p: { x: 0, y: 0, z: 0 }, n: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, x: 0, y: 0, k: 0, by: 0, s: '', m: '', w: '', big: false }); e.f = this.n; e.q = this.turn++; e.kind = kind; e.p.x = p.x; e.p.y = p.y; e.p.z = p.z; e.a = e.b = 0; e.o = undefined; return e; }
  private near(p: V3, r = 150): boolean { const o = this.g.vehicles?.player?.pos; return this.live && !!o && Math.abs(p.x - o.x) + Math.abs(p.z - o.z) < r * 1.4; }
  private listen(): void {
    const ev = this.g.events, on = <K extends keyof EventMap>(k: K, f: (e: EventMap[K]) => void): void => { ev.on(k, f); }, put = (o: V3, a: V3): void => { o.x = a.x; o.y = a.y; o.z = a.z; };
    on('impact', (e) => { if (e.speed < 2.5 || !this.near(e.point, 110)) return; const n = this.note('impact', e.point); n.a = this.uid(e.a); n.b = this.uid(e.b); put(n.n, e.normal); n.x = e.speed; n.y = e.force; n.by = e.instigator; });
    let turn = 0; on('scrape', (e) => { if (e.speed < 3 || (e.v.kind !== 'player' && ++turn % 3) || !this.near(e.point, 60)) return; const n = this.note('scrape', e.point); n.a = this.uid(e.v); n.x = e.speed; });
    on('smash', (e) => { if (!this.near(e.pos)) return; const n = this.note('smash', e.pos); put(n.v, e.vel); n.x = e.value; n.y = e.force; n.s = e.type; n.m = e.material; n.big = e.big; n.by = e.instigator; });
    on('wreck', (e) => { if (!this.near(e.pos)) return; const n = this.note('wreck', e.pos); n.a = this.uid(e.victim); n.y = e.force; n.by = e.by; n.s = e.cause; });
    on('glass', (e) => { if (!this.near(e.pos, 90)) return; const n = this.note('glass', e.pos); put(n.v, e.vel); n.x = e.amount; });
    on('explosion', (e) => { if (!this.near(e.pos, 300)) return; const n = this.note('explosion', e.pos); n.x = e.radius; n.y = e.power; n.by = e.instigator; n.s = e.size ?? ''; n.m = e.look ?? ''; n.w = e.kind ?? ''; n.k = e.chain ?? 0; });
    on('houseDown', (e) => { if (!this.near(e.pos, 300)) return; const n = this.note('houseDown', e.pos); n.x = e.power; n.k = e.id; n.by = e.by; n.s = e.size; n.m = e.name; n.w = e.kind; });
    on('partGone', (e) => { if (!this.near(e.pos, 90)) return; const n = this.note('partGone', e.pos); put(n.v, e.vel); n.a = this.uid(e.v); n.k = e.part; });
    on('land', (e) => { if (!this.near(e.v.pos, 90)) return; const n = this.note('land', e.v.pos); n.a = this.uid(e.v); n.x = e.impact; n.y = e.airTime; }); on('boostStart', (e) => { if (this.near(e.v.pos, 70)) this.note('boostStart', e.v.pos).a = this.uid(e.v); });
    on('setPieceLanded', (e) => { if (this.near(e.pos, 300)) { const n = this.note('setPieceLanded', e.pos); n.x = e.power; n.s = e.id; n.by = e.by; } }); on('setPieceFired', (e) => { if (this.near(e.pos, 300)) { const n = this.note('setPieceFired', e.pos); n.s = e.id; n.m = e.name; n.by = e.by; } });
  }
  /** Something asked for an effect directly (fx.burst). */
  burst(kind: string, p: V3, o?: { dir?: V3; vel?: V3 }): void { if (!this.near(p)) return; const n = this.note('burst', p); n.s = kind; if (o) n.o = { ...o, dir: o.dir && { ...o.dir }, vel: o.vel && { ...o.vel } }; }
}
/** Places of the numbers of one vehicle in the rings. */ export const AT = { CF, CI, CB, CU, LI, PI, POS } as const;
