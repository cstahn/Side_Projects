/**
 * HOUSES THAT FALL (plan in docs/PLAN-v0.4.md, contract in core/contracts.ts).
 *
 * A house is a list of parts (houses-kinds.ts) that stand in the table of props: standing or in ruins it costs no draw call. The sweep in props.ts breaks its walls like any prop, BEFORE the car touches them, and says so here (broke()).
 * What is under a part carries it. A part falls when fewer than half of its carriers stand, so nothing ever hangs in the air.
 *
 *   0 whole     one box for the whole house (or a few, for a car wash), nothing to do for anybody
 *   1 wounded   from the first broken wall on: the box is gone in that same step, every wall that still stands gets a box of its own from a pool. The roof above the hole sags
 *   2 coming down   1.6 seconds: a groan, then the side that was hit goes first and the rest follows. Falling parts have no collisions with cars at all
 *   3 ruin      a low heap one drives over. It rises out of the ground slowly, so that a car that stands there is lifted and not thrown
 *
 * How badly a house is hurt = share of its carriers that are gone + shock (the hardest hit, measured against `tough` of its kind). From half on it comes down; a second hit, a blast or the third knock by the player finishes any wounded house.
 * Rivals and traffic break walls, but only the player, a weapon or a chain of bangs brings a house down.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game, HouseInfo, IHouses, LampDef } from '../core/contracts';
import { Layer } from '../core/contracts';
import { PLAYER, type ActorId, type V3, type Vehicle } from '../core/types';
import { clamp, quatFromHeading, v3 } from '../core/math';
import { SHAPES, type Role } from './houseparts';
import { footOf, plan, RECIPES, type HouseKind, type Recipe, type Spot } from './houses-kinds';
import { HOUSES, LOTS, type HouseSpot } from './houses-list';
import { DOWN, type PartKeeper, type Props } from './props';

export const RULES = {
  /** From here on it comes down. */ falls: .5, /** Shock per hit speed over `tough`, and the most one car can do. */ shock: .22, shockMax: .45, /** What a blast adds, from this power on, this near, metres. */ blast: .25, power: 10, reach: 6,
  /** Another hit after so many seconds is a second hit, not the back wall of the first. */ again: 1.1, /** Three knocks by the player (so many seconds apart: a front wall and a back wall in one go are two), however soft, or so many pieces of wall in all, and it comes down: nobody may hit a house three times and see it stand. */ thrice: 3, apart: .3, pieces: 5, /** The most speed one house may cost a car in one go. */ toll: .22,
  /** Seconds: the first wall goes, the last one, the ruin is there, all is quiet. After a blast there is no car to wait for. */ first: .45, blastFirst: .2, last: 1.2, ruin: .95, quiet: 1.45,
  /** Boxes for single walls, ruins that are solid, real bodies per house. */ boxes: 96, hulls: 24, real: 8,
  /** Free roam: a ruin so old, seconds, and so far away, metres, is rebuilt when nobody looks. */ old: 240, far: 350, /** Slow motion at most once in so many seconds. */ rest: 12,
  /** Who drives through at speed (m/s) is out again in half a second: then everything begins so many seconds sooner, while they can still see it. */ quick: 14, sooner: .3,
  /** Let the player see it: how much slower, seconds, seconds back; a shot counts up to so many metres; small ones only when another one fell so many seconds before. */ watch: { scale: .5, secs: 1.2, ease: .5, near: 40, also: 2.5 },
} as const;
/** Height of a ruin for wheels, and how far in its edge slopes: 9 degrees, a hop and no ramp. */ const HEAP = .4, EDGE = 2.4;

interface Part { i: number; s: string; role: Role; x: number; y: number; z: number; h: number; k: number; hx: number; hy: number; hz: number; up: boolean; on: number[]; kids: number[]; /** The leaning roof that takes its place. */ sag: number; box: number; /** Weight among the carriers. */ w: number }
/** At rest a house is no more than its line in `list` and the numbers of its props, `from` up to `to`. What carries what is worked out when it is hit (open) and forgotten when it stands again: a hundred houses with every part on a list of its own would be megabytes. */
export interface House { info: HouseInfo; r: Recipe; from: number; to: number; parts: Part[]; late: number[]; ruin: number; floor: number; cos: number; sin: number; boxes: RAPIER.Collider[]; hull: RAPIER.Collider | null; rise: number; shock: number; last: number; by: ActorId; t: number; since: number; queue: { t: number; k: number }[]; real: number; /** Which way it was hit, in its own frame. */ dx: number; dz: number; heap: boolean; /** Pieces of wall that the player has knocked out, and in how many goes. */ pieces: number; knocks: number; toll: Map<ActorId, { t: number; spent: number }>; sum: number; dust: number }
const Q = { x: 0, y: 0, z: 0, w: 1 }, P = v3(), WALL: ColliderRef = { kind: 'world', surface: 'wall' }, STONE: ColliderRef = { kind: 'world', surface: 'concrete' };
const TINT = { brick: 0xa8958a, wood: 0x9c8f7a, metal: 0x9a9a98, glass: 0xa9b0ae } as const, SOUND = { brick: 'bricks', wood: 'timber', metal: 'sheet', glass: 'glass_big' } as const, BIG = { S: .6, M: 1, L: 1.35, XL: 1.6 } as const;
const NONE: never[] = [];
/** Every part in the order in which it stands in the table, each leaning roof right after the straight one. */
const each = (kind: HouseKind, name: string, f: (p: Spot, shape: string) => void): void => { for (const p of plan(kind, name)) { f(p, p.s); if (SHAPES[p.s + '~']) f(p, p.s + '~'); } };
/** Which numbers a place gives: the same place always gives the same house. */ const dice = (x: number, z: number): number => Math.abs(Math.round(x * 7.3) * 31 + Math.round(z * 13.7) * 17);

export class Houses implements IHouses, PartKeeper {
  readonly id = 'houses'; readonly all: House[] = []; private infos: HouseInfo[] = []; private busy: House[] = []; private pool: { c: RAPIER.Collider; owner: Part | null; h: House | null }[] = []; private hulls: House[] = [];
  readonly downs: number[] = []; private look = 0; private slowAt = -99; private quietly = false;
  constructor(readonly g: Game) { const p = g.props as Props | undefined; if (p) p.keeper = this; }
  get list(): readonly HouseInfo[] { return this.infos; }
  private get props(): Props { return this.g.props as Props; }

  // ================================================================== building
  /** Called once by world.ts, before the lamps are lit: every house of the list. In the address: ?houses = one of each kind on test lots, ?houses=all = every free place the scout found. */
  unfold(b: { lamps: LampDef[]; groundY(x: number, z: number): number }): void {
    const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('houses'); for (const s of q === null ? HOUSES : [...HOUSES, ...(q === 'all' ? LOTS : LOTS.filter((l) => l.test))]) this.place(s, b.lamps, b.groundY);
  }
  /** Puts one house into the table of props. y = its floor: the highest ground under it. */
  place(s: HouseSpot, lamps?: LampDef[], ground: (x: number, z: number) => number = (x, z) => this.g.world?.groundY?.(x, z) ?? 0): House {
    const r = RECIPES[s.kind], [hx, hz] = footOf(s.kind), n = this.all.length, d = dice(s.x, s.z), same = this.all.filter((h) => h.info.kind === s.kind).length, name = s.name ?? r.names[(same + d) % r.names.length], look = typeof s.look === 'object' ? s.look : r.looks[(s.look ?? d) % r.looks.length], cos = Math.cos(s.h), sin = Math.sin(s.h), at = (x: number, z: number): [number, number] => [s.x + cos * x + sin * z, s.z - sin * x + cos * z];
    let y = s.y ?? -1e9; if (s.y === undefined) for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) { const [x, z] = at(a * hx, c * hz); y = Math.max(y, ground(x, z)); }
    const P0 = this.props, late = (S: { role: Role }): boolean => S.role === 'ruin' || S.role === 'sag' || (S.role === 'in' && !r.open), from = P0.total;
    each(s.kind, name, (p, shape) => { const [x, z] = at(p.x, p.z), i = P0.add('h_' + shape, v3(x, y + p.y, z), s.h + p.h, p.k, look[p.c]); if (late(SHAPES[shape])) P0.veil(i); }); for (const [t, x, z, a] of r.things ?? []) { const [X, Z] = at(x, z); P0.add(t, v3(X, y + .05, Z), s.h + a); }
    const h: House = { info: { id: n, kind: s.kind, name, pos: v3(s.x, y, s.z), size: r.size, stage: 0, hx, hz, heading: s.h }, r, from, to: P0.total, parts: NONE, late: NONE, ruin: -1, floor: -1, cos, sin, boxes: [], hull: null, rise: 0, shock: 0, last: -99, by: 0, t: 0, since: 0, queue: [], real: 0, dx: 0, dz: 1, heap: false, pieces: 0, knocks: 0, toll: new Map(), sum: 0, dust: 0 };
    const ph = this.g.physics, R = ph.R; for (const [x, z, a, c, H] of r.solid ?? [[0, 0, hx - .04, hz - .04, r.k * 3] as const]) { const [X, Z] = at(x, z), c0 = ph.world.createCollider(R.ColliderDesc.cuboid(a, H / 2, c).setTranslation(X, y + H / 2, Z).setRotation(quatFromHeading(Q, s.h)).setFriction(.25).setRestitution(.05).setCollisionGroups(this.solid)); ph.tag(c0, WALL); h.boxes.push(c0); }
    if (lamps && r.lamps) { this.open(h); for (const l of r.lamps) { const [x, z] = at(l.x, l.z); let best = 0, bd = 1e9; for (const p of h.parts) if (p.role === 'wall' || p.role === 'up') { const e = Math.hypot(p.x - l.x, p.y + p.hy - l.y, p.z - l.z); if (e < bd) { bd = e; best = p.i; } } lamps.push({ ...l, x, y: y + l.y, z, prop: best }); } this.shut(h); }
    this.all.push(h); this.infos.push(h.info); return h;
  }
  /** Works out its parts and who carries whom. */
  open(h: House): House {
    if (h.parts !== NONE) return h; h.parts = []; h.late = []; h.sum = 0; let i = h.from, q: Part | null = null; each(h.info.kind as HouseKind, h.info.name, (p, shape) => {
      const S = SHAPES[shape], n = i++; if (S.role === 'ruin') { h.ruin = n; h.late.push(n); return; } if (S.role === 'floor') { h.floor = n; return; } if (S.role === 'sag') { q!.sag = n; h.late.push(n); return; }
      q = { i: n, s: p.s, role: S.role, x: p.x, y: p.y, z: p.z, h: p.h, k: p.k, hx: S.h[0] * p.k, hy: S.h[1] * p.k, hz: S.h[2] * p.k, up: true, on: [], kids: [], sag: -1, box: -1, w: S.role === 'wall' ? (S.h[0] > 1 ? 1 : .5) : 0 }; h.parts.push(q); h.sum += q.w; if (S.role === 'in' && !h.r.open) h.late.push(n); /* nobody can see it before there is a hole */
    }); carry(h.parts); return h;
  }
  private shut(h: House): void { h.parts = NONE; h.late = NONE; }
  /** The house that prop i belongs to: they stand in the table one after the other. */
  private of(i: number): House | null { let a = 0, b = this.all.length - 1; while (a <= b) { const m = (a + b) >> 1, h = this.all[m]; if (i < h.from) b = m - 1; else if (i >= h.to) a = m + 1; else return h; } return null; }
  /** Things and set pieces at once: the camera, rivals and traffic see them, and the corner help does not steer the player away from them. */ private get solid(): number { return this.g.physics.groups(Layer.PROP | Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS); }
  /** The house whose footprint (and `more` metres round it) holds this point. */
  at(p: V3, more = 0): House | null { for (const h of this.all) { const x = p.x - h.info.pos.x, z = p.z - h.info.pos.z; if (x * x + z * z > 20 ** 2 + more * more) continue; if (Math.abs(h.cos * x - h.sin * z) <= h.info.hx + more && Math.abs(h.sin * x + h.cos * z) <= h.info.hz + more) return h; } return null; }

  // ================================================================== being hit
  /** How far it is from a point to the box of a part. */
  private gap(h: House, q: Part, p: V3): number { const dx = p.x - h.info.pos.x, dz = p.z - h.info.pos.z, X = h.cos * dx - h.sin * dz - q.x, Z = h.sin * dx + h.cos * dz - q.z, c = Math.cos(q.h), s = Math.sin(q.h), y = p.y - h.info.pos.y - q.y; return Math.hypot(Math.max(0, Math.abs(c * X - s * Z) - q.hx), Math.max(0, -y, y - q.hy * 2), Math.max(0, Math.abs(s * X + c * Z) - q.hz)); }
  strike(pos: V3, dir: V3, radius: number, power: number, by: ActorId, how: 'car' | 'blast' | 'shot'): boolean {
    let any = false;
    if (how === 'blast') { // props.smashInRadius has been here and broken what it could; here is the shock
      if (power < RULES.power) return false; for (const h of this.all) { const s = h.info.stage; if (s > 1) continue; const p = h.info.pos, X = pos.x - p.x, Z = pos.z - p.z; if (X * X + Z * Z > 900) continue; const x = h.cos * X - h.sin * Z, z = h.sin * X + h.cos * Z, d = Math.hypot(Math.max(0, Math.abs(x) - h.info.hx), Math.max(0, Math.abs(z) - h.info.hz), Math.max(0, pos.y - p.y - 6)); if (d > Math.min(RULES.reach, radius)) continue; this.open(h);
        any = true; if (this.mode === 'arena') continue; const l = Math.hypot(x, z) || 1; h.dx = -x / l; h.dz = -z / l; const now = this.now, wounded = s === 1 && now - h.last > .05; h.shock += RULES.blast * clamp(power / 14, .8, 1.6); h.last = now; if (s === 0) this.wound(h); this.judge(h, by, power, wounded, true); } return any;
    }
    for (const h of this.all) { // one point
      if (h.info.stage > 1) continue; const p = h.info.pos; if ((pos.x - p.x) ** 2 + (pos.z - p.z) ** 2 > 400) continue; if (!this.at(pos, radius + 1.5)) continue; this.open(h); let best: Part | null = null, bd = radius; for (const q of h.parts) if (q.up && (q.role === 'wall' || q.role === 'up')) { const d = this.gap(h, q, pos); if (d < bd) { bd = d; best = q; } } if (!best) continue;
      const l = Math.hypot(dir.x, dir.z) || 1, s = clamp(power, 4, 24); any = true; if (power < SHAPES[best.s].brk * .62) continue; h.dx = (h.cos * dir.x - h.sin * dir.z) / l; h.dz = (h.sin * dir.x + h.cos * dir.z) / l; const second = h.info.stage === 1; this.props.smash(best.i, v3((dir.x / l) * s, 1.5, (dir.z / l) * s), power / 16, by); if (second && (h.info.stage as number) === 1 && power >= RULES.power) this.judge(h, by, power, true, true); return true;
    } return any;
  }
  /** Inside it, or slow against a wounded one: whoever got in must get out. */
  ease(i: number, v: Vehicle): number { const h = this.of(i); if (!h || !h.info.stage) return 1; return this.inside(h, v, .5) ? .3 : .8; }
  private inside(h: House, v: Vehicle, more: number): boolean { const x = v.pos.x - h.info.pos.x, z = v.pos.z - h.info.pos.z; return Math.abs(h.cos * x - h.sin * z) < h.info.hx + more && Math.abs(h.sin * x + h.cos * z) < h.info.hz + more; }
  toll(i: number, v: Vehicle, share: number): number { const h = this.of(i); if (!h) return share; let t = h.toll.get(v.id); const now = this.now; if (!t) h.toll.set(v.id, (t = { t: now, spent: 0 })); if (now - t.t > 3) t.spent = 0; t.t = now; const s = Math.min(share, Math.max(0, RULES.toll - t.spent)); t.spent += s; return s; }
  /** A part has just been knocked out (props.fell). */
  broke(i: number, vel: V3, eff: number, by: ActorId, how: 'car' | 'blast' | 'shot'): void {
    const h = this.of(i), q = h && this.open(h).parts.find((p) => p.i === i); if (!h || !q) return; if (q.role === 'hang') { q.up = false; if (!h.info.stage) this.shut(h); return; } /* only the board with the permit */ q.up = false; this.free(q); if (h.info.stage > 1) return; const now = this.now, l = Math.hypot(vel.x, vel.z), gap = now - h.last, second = h.info.stage === 1 && gap > RULES.again;
    if (l > .5 && how !== 'blast') { h.dx = (h.cos * vel.x - h.sin * vel.z) / l; h.dz = (h.sin * vel.x + h.cos * vel.z) / l; } if (!h.info.stage) this.wound(h); h.last = now; h.by = by; if (how === 'car' && q.role === 'wall') h.shock = Math.max(h.shock, clamp((eff / h.r.tough - 1) * RULES.shock, 0, RULES.shockMax));
    this.g.events.emit('houseHit', { id: h.info.id, kind: h.info.kind, name: h.info.name, pos: v3(this.X(h, q.x, q.z), h.info.pos.y + q.y + q.hy, this.Z(h, q.x, q.z)), by, left: this.left(h) }); this.settle(h, by); if (by === PLAYER && how !== 'blast') { h.pieces++; if (gap > RULES.apart) h.knocks++; } this.judge(h, by, eff, (second && q.role === 'wall') || (by === PLAYER && (h.knocks >= RULES.thrice || h.pieces >= RULES.pieces)), how !== 'car');
  }
  /** Share of the carriers that stand. */ private left(h: House): number { let n = 0; for (const p of h.parts) if (p.up) n += p.w; return n / (h.sum || 1); }
  private judge(h: House, by: ActorId, power: number, finish: boolean, weapon: boolean): void {
    if (h.info.stage > 1) return; const lost = 1 - this.left(h), may = this.mode !== 'arena' && (weapon || by === PLAYER); if ((may && (finish || lost + h.shock >= RULES.falls)) || lost > .8) this.down(h, by, power, weapon);
  }
  private get mode(): string { return this.g.modes?.view?.mode ?? ''; } private get now(): number { return this.g.time.now; }
  /** Its own frame to the world. */ private X(h: House, x: number, z: number): number { return h.info.pos.x + h.cos * x + h.sin * z; } private Z(h: House, x: number, z: number): number { return h.info.pos.z - h.sin * x + h.cos * z; }

  /** The first wall is out: from this very step on there is no big box any more. */
  private wound(h: House): void {
    this.open(h); h.info.stage = 1; h.since = 0; h.dust = 0; for (const c of h.boxes) c.setEnabled(false); if (!h.r.open) for (const p of h.parts) if (p.role === 'in') this.props.come(p.i); if (!this.busy.includes(h)) this.busy.push(h); this.fence(h); if (this.quietly) return;
    this.g.audio?.play(SOUND[h.r.stuff], { pos: h.info.pos, vol: .9, rate: .9 }); if (h.r.stuff !== 'glass') this.g.audio?.play('glass', { pos: h.info.pos, vol: .5, rate: .8 });
  }
  /** Boxes for its walls that still stand, out of the pool: the houses nearest to the player have them. */
  private fence(h: House): void {
    const ph = this.g.physics, R = ph.R; for (const q of h.parts) { if (!q.up || q.role !== 'wall' || q.box >= 0) continue; let k = this.pool.findIndex((b) => !b.owner);
      if (k < 0 && this.pool.length < RULES.boxes) { const c = ph.world.createCollider(R.ColliderDesc.cuboid(1, 1, 1).setTranslation(0, -500, 0).setFriction(.25).setRestitution(.05).setCollisionGroups(this.solid)); ph.tag(c, WALL); k = this.pool.push({ c, owner: null, h: null }) - 1; }
      if (k < 0) { const me = this.g.vehicles?.player?.pos, far = (x: House | null): number => x && me ? (x.info.pos.x - me.x) ** 2 + (x.info.pos.z - me.z) ** 2 : 0; let w = far(h); this.pool.forEach((b, j) => { if (b.h !== h && far(b.h) > w) { w = far(b.h); k = j; } }); if (k < 0) return; this.pool[k].owner!.box = -1; }
      const b = this.pool[k]; b.owner = q; b.h = h; q.box = k; b.c.setHalfExtents({ x: q.hx, y: q.hy, z: q.hz }); b.c.setTranslation({ x: this.X(h, q.x, q.z), y: h.info.pos.y + q.y + q.hy, z: this.Z(h, q.x, q.z) }); b.c.setRotation(quatFromHeading(Q, h.info.heading + q.h)); b.c.setEnabled(true); }
  }
  private free(q: Part): void { if (q.box < 0) return; const b = this.pool[q.box]; q.box = -1; b.owner = b.h = null; b.c.setEnabled(false); b.c.setTranslation({ x: 0, y: -500, z: 0 }); }

  // ================================================================== coming down
  /** Takes down what has lost its hold, and lets the roof lean over a hole. */
  private settle(h: House, by: ActorId): void {
    for (let more = true; more;) { more = false; for (const q of h.parts) { if (!q.up || q.role === 'wall' || !q.on.length) continue; let n = 0; for (const k of q.on) if (h.parts[k].up) n++; if (n * 2 < q.on.length) { this.drop(h, q, by, .02 + this.g.rng.next() * .1); more = true; } } }
    if (h.info.stage === 1) for (const q of h.parts) if (q.up && q.sag >= 0 && q.on.some((k) => !h.parts[k].up && h.parts[k].w === 1)) { this.props.take(q.i); this.props.come(q.sag); q.sag = -2 - q.sag; } // the leaning one is there instead
  }
  /** Prop that stands for this part right now: itself, or its leaning twin. */ private shown(q: Part): number { return q.sag < -1 ? -2 - q.sag : q.i; }
  /** One part that hung on something: it falls straight down and comes to rest on the heap. */
  private drop(h: House, q: Part, by: ActorId, wait: number): void {
    q.up = false; this.free(q); const i = this.shown(q), P0 = this.props; if (this.quietly) { P0.take(i); return; } const big = q.hx * q.hy * q.hz, rng = this.g.rng, y = h.info.pos.y, down = h.info.stage > 1, a = rng.next() * 6.283, real = h.real < RULES.real && big > .06 && big < 2.6 && q.role === 'up' && q.y > 3.5;
    if (real) { h.real++; P0.loosen(i, by, { real, dx: Math.cos(a), dz: Math.sin(a), lean: rng.range(.4, 1.8), vx: rng.range(-1.5, 1.5) + (this.X(h, h.dx, h.dz) - h.info.pos.x) * 1.6, vy: -1, vz: rng.range(-1.5, 1.5) + (this.Z(h, h.dx, h.dz) - h.info.pos.z) * 1.6 }); return; }
    const letter = q.s[0] === '=', small = letter || big < .05, flat = !letter && q.hy > q.hz * 1.4 && q.hy > .2 /* a fascia or a board does not stay on its edge */, b = h.info.heading + q.h + (rng.chance(.6) ? Math.PI : 0); P0.loosen(i, by, { wait: down ? wait * .6 : wait, dx: flat ? -Math.sin(b) : Math.cos(a), dz: flat ? -Math.cos(b) : Math.sin(a), lean: flat ? rng.range(1.25, 1.55) : letter ? rng.range(1.2, 1.7) : small ? rng.range(.3, 1.3) : rng.range(.05, .3), low: y + (letter ? .1 : down ? .12 + rng.next() * .35 : .06 + rng.next() * .1), vx: small ? rng.range(-1.2, 1.2) : 0, vz: small ? rng.range(-1.2, 1.2) : 0, life: small ? 4 : undefined });
  }
  /** It comes down. weapon = nobody has to drive out of it first. */
  private down(h: House, by: ActorId, power: number, weapon: boolean): void {
    const I = h.info; if (I.stage > 1) return; if (!I.stage) this.wound(h); I.stage = 2; h.by = by; h.real = 0; h.queue.length = 0; const W = h.parts.map((q, k) => ({ q, k })).filter((e) => e.q.up && e.q.role === 'wall'), along = (q: Part): number => q.x * h.dx + q.z * h.dz; W.sort((a, b) => along(a.q) - along(b.q)); const t0 = weapon ? RULES.blastFirst : RULES.first; W.forEach((e, n) => h.queue.push({ t: t0 + ((RULES.last - t0) * n) / Math.max(1, W.length), k: e.k }));
    if (!this.busy.includes(h)) this.busy.push(h); this.downs.push(DOWN + I.id); const g = this.g, m = g.modes?.view, mine = by === PLAYER; g.events.emit('houseDown', { id: I.id, kind: I.kind, name: I.name, size: I.size, pos: { ...I.pos }, power: BIG[I.size], by }); g.traffic?.panic?.(I.pos, 40);
    g.audio?.play('groan', { pos: I.pos, vol: 1, rate: I.size === 'S' ? 1.2 : I.size === 'M' ? 1 : .85 }); g.audio?.play(SOUND[h.r.stuff], { pos: I.pos, vol: 1, rate: .85 });
    const me = g.vehicles?.player, far = me ? Math.hypot(I.pos.x - me.pos.x, I.pos.z - me.pos.z) : 999; h.t = !weapon && me && me.speed > RULES.quick && far < 40 ? RULES.sooner : 0; if (h.t) { this.puff(h, h.dx * -I.hx * .6, 2.6, h.dz * -I.hz * .6, 2, .8); g.fx?.shake(.12 * BIG[I.size], I.pos); }
    if (mine) this.watch(h, far, weapon);
  }
  /** In free roam and Rush the player sees what they have done: time slows, and the camera waits for the roof (render/camera.ts, hang). In a race only the big ones take a moment, and nobody touches the camera. Goes with the switch for slow motion. */
  private watch(h: House, far: number, weapon: boolean): void {
    const g = this.g, m = g.modes?.view, I = h.info, big = I.size === 'L' || I.size === 'XL', W = RULES.watch, now = g.time.real, more = now - this.lastDown < W.also; this.lastDown = now; if (!g.settings?.v?.slowmo || now - this.slowAt <= RULES.rest || m?.mode === 'pileup') return;
    if (m?.mode !== 'roam' || m.phase === 'outro') { if (big && !(m?.mode === 'race' && (m.left ?? 999) < 150 && (m.race?.left ?? 9) <= 1)) { this.slowAt = now; g.fx?.slowmo(.55, .45); } return; }
    if ((I.size === 'S' && !more) || (weapon && far > W.near)) return; const cam = g.camera as { hang?(p: V3, r: number, h: number): boolean } | undefined, on = !!cam?.hang?.(I.pos, Math.max(I.hx, I.hz), this.top(h)); this.slowAt = now; if (on) g.fx?.slowmo(W.scale, W.secs, W.ease); else if (big) g.fx?.slowmo(.55, .45);
  }
  private lastDown = -99; /** Height of its roof over the floor. */ private top(h: House): number { let y = 3; for (const p of this.open(h).parts) if (p.role !== 'hang') y = Math.max(y, p.y + p.hy * 2); return Math.min(y, 8); }
  /** A wall goes: into the house as a rule, never towards the road in front of it. */
  private topple(h: House, q: Part, by: ActorId): void {
    q.up = false; this.free(q); const rng = this.g.rng, y = h.info.pos.y; let nx = -Math.sin(q.h), nz = -Math.cos(q.h); const out = nz > -.5 && rng.chance(.3) && nx * h.dx + nz * h.dz > -.2; if (!out) { nx = -nx; nz = -nz; } if (q.hx < 1) { nx = h.dx; nz = Math.max(.15, h.dz); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
    this.props.loosen(this.shown(q), by, { tip: true, dx: h.cos * nx + h.sin * nz, dz: -h.sin * nx + h.cos * nz, lean: 1.571 - rng.range(.05, .3), low: y + (out ? .03 : rng.range(.05, .3)) }); if (rng.chance(.6)) this.puff(h, q.x, q.y + .6, q.z, 3, 1.1); if (rng.chance(.35)) this.chips(h, q);
  }
  private chips(h: House, q: Part): void { P.x = this.X(h, q.x, q.z); P.y = h.info.pos.y + q.y + q.hy; P.z = this.Z(h, q.x, q.z); const s = h.r.stuff; this.g.fx?.burst(s === 'wood' ? 'splinters' : s === 'metal' ? 'metal' : s === 'glass' ? 'glass' : 'chunks', P, { power: 1.2, size: 1.5 }); }
  /** Dust rolls away from the road: every house has its front to it. */
  private puff(h: House, x: number, y: number, z: number, count: number, size: number): void { const f = Math.max(z, -h.info.hz * .35), a = this.g.rng.range(-1, 1) * 3, b = 2.5 + this.g.rng.next() * 3; P.x = this.X(h, x, f); P.y = h.info.pos.y + y; P.z = this.Z(h, x, f); this.g.fx?.burst('dust', P, { count, size: size * 1.5, power: 1.6, color: TINT[h.r.stuff], vel: { x: h.cos * a + h.sin * b, y: .6, z: -h.sin * a + h.cos * b } }); }
  /** A big piece has hit the ground. */
  landed(p: V3, half: V3): void { const k = clamp(half.x * Math.max(half.y, half.z) / 2.2, .2, 1); this.g.fx?.shake(.16 * k, p); if (k > .5 && this.g.rng.chance(.5)) this.g.audio?.play('debris', { pos: p, vol: .7 * k, rate: .7 }); }

  fixedUpdate(dt: number): void {
    for (let n = this.busy.length - 1; n >= 0; n--) { const h = this.busy[n], s = h.info.stage; h.since += dt; if (s === 1 || s === 2) this.knock(h); if (s === 1) this.groan(h, dt); else if (s === 2) this.fall(h, dt); else if (s === 3 && !this.lift(h, dt)) this.busy.splice(n, 1); else if (!s) this.busy.splice(n, 1); }
    if ((this.look -= dt) <= 0) { this.look = 1; this.tidy(); }
  }
  /** Cars go through counters, benches and shelves: those fly, and cost nothing. */
  private knock(h: House): void {
    for (const v of this.g.vehicles?.list ?? []) { if (v.speed < 3 || !this.inside(h, v, 2)) continue; const f = v.fwd, H = v.def.half; for (const q of h.parts) { if (q.role !== 'in' || !q.up) continue; const x = this.X(h, q.x, q.z) - v.pos.x, z = this.Z(h, q.x, q.z) - v.pos.z, e = Math.max(q.hx, q.hz) * .75, a = x * f.x + z * f.z, b = x * v.right.x + z * v.right.z; if (Math.abs(b) > H.x + e || a > H.z + e + v.speed * .03 || a < -H.z - e) continue;
      q.up = false; const r = this.g.rng, k = r.range(.55, .95), s = Math.sign(b || 1) * (1 + v.speed * .09); this.props.loosen(q.i, v.id, { dx: f.x, dz: f.z, lean: r.range(1.2, 2.6), low: h.info.pos.y + .1, vx: v.vel.x * k + v.right.x * s, vy: 2 + v.speed * .07, vz: v.vel.z * k + v.right.z * s, life: 5 }); P.x = v.pos.x + x; P.y = h.info.pos.y + .8; P.z = v.pos.z + z; this.g.fx?.burst(SHAPES[q.s].mat === 'plant' ? 'leaves' : 'splinters', P, { vel: { x: v.vel.x * .5, y: 2, z: v.vel.z * .5 }, power: .8 }); this.g.audio?.play('wood', { pos: P, vol: .7 }); } }
  }
  /** Wounded: dust trickles for a while, something creaks. */
  private groan(h: House, dt: number): void { if (h.since > 7 || (h.dust -= dt) > 0) return; const r = this.g.rng; h.dust = .5 + r.next() * .9; this.puff(h, r.range(-.8, .8) * h.info.hx, 2.7, r.range(-.2, .8) * h.info.hz, 1, .5); if (r.chance(.25)) this.g.audio?.play(h.r.stuff === 'wood' ? 'wood' : Math.random() < .4 ? 'groan' : 'debris', { pos: h.info.pos, vol: .35, rate: 1.2 }); }
  private fall(h: House, dt: number): void {
    const was = h.t, t = (h.t += dt), I = h.info, g = this.g, k = BIG[I.size], at = (x: number): boolean => was < x && t >= x, q = h.queue; if (at(.1)) { this.puff(h, h.dx * -I.hx * .6, 2.6, h.dz * -I.hz * .6, 2, .8); g.fx?.shake(.12 * k, I.pos); }
    while (q.length && q[0].t <= t) { const p = h.parts[q.shift()!.k]; if (p.up) { this.topple(h, p, h.by); this.settle(h, h.by); if (q.length % 2) g.audio?.play(SOUND[h.r.stuff], { pos: I.pos, vol: .75, rate: .8 + Math.random() * .35 }); } }
    if (at(RULES.first + .12)) { g.audio?.play('collapse', { pos: I.pos, vol: .55 + .35 * k, rate: I.size === 'S' ? 1.25 : I.size === 'M' ? 1.1 : 1 }); g.fx?.shake(.35 * k, I.pos); }
    if (at(RULES.ruin)) this.heap(h); if (t < RULES.quiet) return;
    for (const p of h.parts) if (p.up) { if (p.role === 'wall') this.topple(h, p, h.by); else this.drop(h, p, h.by, 0); } I.stage = 3; h.since = 0; const n = Math.round(4 * k); for (let i = 0; i < n; i++) this.puff(h, ((i + .5) / n * 2 - 1) * I.hx * .9, .7, (i % 2 ? .6 : .1) * I.hz, 4, 1.7 * Math.sqrt(k)); g.fx?.burst('chunks', { x: I.pos.x, y: I.pos.y + .8, z: I.pos.z }, { power: 1.6 * k, size: 2 }); g.fx?.shake(.7 * k, I.pos); g.audio?.play('slump', { pos: I.pos, vol: .7 + .3 * Math.min(1, k), rate: I.size === 'S' ? 1.25 : I.size === 'M' ? 1.08 : .92 }); const me = g.vehicles?.player; if (me && Math.hypot(me.pos.x - I.pos.x, me.pos.z - I.pos.z) < 70) g.haptics?.pulse(Math.min(1, .45 + .35 * k), 140);
    for (const v of [...(g.vehicles?.list ?? [])]) if (v.kind === 'traffic' && !v.wrecked && Math.abs(v.pos.y - I.pos.y) < 5 && this.inside(h, v, 2)) g.vehicles.wreck(v, h.by, 'setpiece', 1.6); // who drives a race is never wrecked by a house: he got out, or he is lucky
  }
  /** The ruin is there, under the dust; floor and furniture are under it. */
  private heap(h: House): void { if (h.heap) return; h.heap = true; const P0 = this.props; if (h.floor >= 0 && h.ruin >= 0) P0.take(h.floor); for (const p of h.parts) if (p.role === 'in' && p.up) { p.up = false; P0.take(p.i); } if (h.ruin < 0) return; P0.come(h.ruin);
    const ph = this.g.physics, X = h.info.hx + .4, Z = h.info.hz + .4, e = Math.min(EDGE, Z * .6), pts: number[] = []; for (const [x, y, z] of [[X, -.12, Z], [X, -.9, Z], [X - e, HEAP, Z - e]]) for (const a of [-1, 1]) for (const c of [-1, 1]) pts.push(a * x, y, c * z);
    if (this.hulls.length >= RULES.hulls) { const me = this.g.vehicles?.player?.pos ?? h.info.pos, far = (o: House): number => Math.hypot(o.info.pos.x - me.x, o.info.pos.z - me.z); this.smooth(this.hulls.reduce((a, c) => (far(c) > far(a) ? c : a))); }
    h.rise = this.quietly ? 0 : -HEAP - .25; const c = ph.world.createCollider(ph.R.ColliderDesc.convexHull(new Float32Array(pts))!.setTranslation(h.info.pos.x, h.info.pos.y + h.rise, h.info.pos.z).setRotation(quatFromHeading(Q, h.info.heading)).setFriction(.7).setRestitution(0).setCollisionGroups(ph.groups(Layer.SETPIECE, Layer.ALL))); ph.tag(c, STONE); h.hull = c; this.hulls.push(h); }
  private smooth(h: House): void { if (!h.hull) return; this.g.physics.untag(h.hull); this.g.physics.world.removeCollider(h.hull, false); h.hull = null; this.hulls.splice(this.hulls.indexOf(h), 1); }
  /** The heap comes up under whoever stands there, half a metre in a second. False = done. */
  private lift(h: House, dt: number): boolean { if (!h.hull || h.rise >= 0) return false; h.rise = Math.min(0, h.rise + .5 * dt); h.hull.setTranslation({ x: h.info.pos.x, y: h.info.pos.y + h.rise, z: h.info.pos.z }); return h.rise < 0; }

  // ================================================================== standing up again
  /** Everything stands. Called by props.restore, and once more by the game. */
  restore(): void { for (const h of this.all) if (h.info.stage) this.raise(h); this.busy.length = 0; this.downs.length = 0; this.slowAt = this.lastDown = -99; }
  private raise(h: House): void {
    for (const p of h.parts) { this.free(p); p.up = true; if (p.sag < -1) p.sag = -2 - p.sag; } for (const c of h.boxes) c.setEnabled(true); this.smooth(h); this.props.rebuild(h.from, h.to, h.late); this.shut(h); h.info.stage = 0; h.heap = false; h.shock = h.real = h.t = h.since = h.knocks = h.pieces = 0; h.last = -99; h.by = 0; h.queue.length = 0; h.toll.clear(); const d = this.downs.indexOf(DOWN + h.info.id); if (d >= 0) this.downs.splice(d, 1); const b = this.busy.indexOf(h); if (b >= 0) this.busy.splice(b, 1);
  }
  /** Free roam goes on after an event: what lay in ruins still does, what had holes has them. */
  clear(list: readonly number[]): void {
    this.quietly = true; for (const n of list) { const h = n >= DOWN ? this.all[n - DOWN] : undefined; if (!h || h.info.stage === 3) continue; if (!h.info.stage) this.wound(h); for (const p of h.parts) { this.props.take(this.shown(p)); p.up = false; this.free(p); } this.heap(h); h.info.stage = 3; h.since = 0; this.downs.push(n); }
    const P0 = this.props; const hurt = new Set<House>(); for (const n of list) if (n >= 0 && n < DOWN) { const h = this.of(n); if (h && h.info.stage < 2) hurt.add(h); } for (const h of hurt) { let hit = false; for (const p of this.open(h).parts) if (p.sag >= 0 && !P0.isStanding(p.i)) { P0.come(p.sag); p.sag = -2 - p.sag; hit = true; } /* it leaned, or it fell: settle() knows */ else if (p.up && p.role !== 'in' && !P0.isStanding(this.shown(p))) { p.up = false; this.free(p); if (p.role !== 'hang') hit = true; } if (hit) { if (!h.info.stage) this.wound(h); this.settle(h, 0); h.last = -99; h.since = 99; } else if (!h.info.stage) this.shut(h); } this.quietly = false;
  }
  /** Once a second: walls near the player are solid, and in free roam old ruins far away stand up again, so that the city never runs empty. */
  private tidy(): void {
    const me = this.g.vehicles?.player?.pos; if (!me) return; const roam = this.mode === 'roam', cam = this.g.gfx?.camera, C = cam?.position ?? me;
    for (const h of this.all) { const s = h.info.stage; if (!s) continue; const I = h.info.pos, d = Math.hypot(I.x - me.x, I.z - me.z); if (s === 1 && d < 90) this.fence(h); if (this.busy.indexOf(h) < 0) h.since += 1; else if (s === 3) continue; if (!roam || h.since < RULES.old || d < RULES.far || Math.hypot(I.x - C.x, I.z - C.z) < RULES.far) continue; if (cam) { const e = cam.matrixWorld.elements, x = I.x - C.x, z = I.z - C.z; if (-(x * e[8] + z * e[10]) > 0) continue; /* in front of the lens: not now */ } this.raise(h); return; }
  }
  reset(): void { this.look = 0; }
}
/** Who carries whom, from where things lie: what a part rests on begins lower down, reaches up to its foot and lies under it. What hangs is held by the nearest wall or roof. What stands on the floor by itself falls with the house. */
export function carry(L: Part[]): void {
  const rect = (p: Part): [number, number] => { const c = Math.abs(Math.cos(p.h)), s = Math.abs(Math.sin(p.h)); return [p.hx * c + p.hz * s, p.hx * s + p.hz * c]; }, F = L.map(rect);
  L.forEach((p, a) => {
    if (p.role === 'up') L.forEach((q, b) => { if ((q.role === 'wall' || q.role === 'up') && a !== b && q.y < p.y - .05 && q.y + q.hy * 2 > p.y - .32 && Math.abs(p.x - q.x) < F[a][0] + F[b][0] + .35 && Math.abs(p.z - q.z) < F[a][1] + F[b][1] + .35) p.on.push(b); });
    else if (p.role === 'hang' && !(p.y < .06)) { let best = -1, bd = 1.6; L.forEach((q, b) => { if (q.role !== 'wall' && q.role !== 'up') return; const d = Math.hypot(Math.max(0, Math.abs(p.x - q.x) - F[a][0] - F[b][0]), Math.max(0, Math.abs(p.y + p.hy - q.y - q.hy) - p.hy - q.hy), Math.max(0, Math.abs(p.z - q.z) - F[a][1] - F[b][1])) + (q.y > p.y + p.hy ? .1 : 0); if (d < bd) { bd = d; best = b; } }); if (best >= 0) p.on.push(best); }
    for (const b of p.on) L[b].kids.push(a);
  });
}
export const createHouses = (g: Game): Houses => new Houses(g);
