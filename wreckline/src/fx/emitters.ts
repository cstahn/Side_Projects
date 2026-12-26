/**
 * Everything that keeps flowing: what cars leave behind (tyre smoke, marks, spray, boost flames, damage smoke, fire, sparks),
 * the light they carry (underglow, headlight pools, lamp halos, beams in fog), and things in the world (steam from manholes,
 * burning wrecks, broken hydrants, sputtering cables).
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import { PLAYER, type V3, type Vehicle } from '../core/types';
import type { Glow } from '../render/glow';
import { clamp01, headingOf, lerp, rotate, smooth } from '../core/math';
import type { Bursts } from './bursts';
import { D, type Decals } from './decals';
import { T, type Sprites } from './sprites';
import type { Trails } from './trails';
import { budget } from '../core/tier';
import { detail, rr, seaAt, sgn } from './shared';

const RANGE = 130, GLOW_RANGE = 170, LAMP_RANGE = 340, /** height of a light trail over the road */ LIE = .12, v = (): V3 => ({ x: 0, y: 0, z: 0 });
interface Meta { rear: V3[]; exhaust: V3[]; lamps: V3[]; tails: V3[]; /** The lit graphics of the lamps as lines: the glow follows them without a gap. */ tailLines: V3[][]; lampLines: V3[][]; hood: V3; hx: number; hz: number }
/** Two lines on each side meet in a corner, or the lamp is one long bar: lines that the row of points in the pack (left to right, one height each) cannot say. Right side; the left one is its mirror picture. */
const DRAWN: Record<string, { tail?: number[][][]; lamp?: number[][][] }> = { switchblade: { tail: [[[.30, .828, 2.335], [.62, .828, 2.325], [.915, .822, 2.255]], [[.345, .660, 2.325], [.62, .730, 2.322], [.915, .806, 2.255]]] }, boxtruck: { lamp: [[[0, 1.140, -3.367], [.265, 1.139, -3.361], [.60, 1.138, -3.30], [.839, 1.128, -3.22]]] } };
interface VState { v: Vehicle; seen: number; smoke: number; spray: number; dmg: number; fire: number; spark: number; ember: number; boost: number; trail: number; seed: number; skid: { x: number; y: number; z: number; sx: number; sz: number; on: boolean; k: number }[]; flame: ReturnType<Game['gfx']['light']> | null; /** Lies in the sea; steam for so many seconds more. */ wet: boolean; steam: number; puff: number }
interface Source { kind: 'burn' | 'geyser' | 'arc' | 'jet' | 'column'; p: V3; left: number; total: number; k: number; acc: number; next: number; lit: number; /** Which way a jet of gas burns, and what carries it along. */ dx: number; dy: number; dz: number; vx: number; vy: number; vz: number }
/** A fire that lights the street round it: one lamp that flickers, not a new one every tenth of a second. Two at most. */
interface Lamp { key: number; h: ReturnType<Game['gfx']['light']> | null; k: number; want: number; x: number; y: number; z: number; r: number }

export class Emitters {
  private metas = new Map<string, Meta>(); private st = new Map<number, VState>(); private frame = 0;
  private src: Source[] = Array.from({ length: 20 }, () => ({ kind: 'burn', p: v(), left: 0, total: 1, k: 1, acc: 0, next: 0, lit: 0, dx: 0, dy: 1, dz: 0, vx: 0, vy: 0, vz: 0 })); private lamps: Lamp[] = [0, 1].map(() => ({ key: -1, h: null, k: 0, want: 0, x: 0, y: 0, z: 0, r: 8 })); private asks: { key: number; k: number; x: number; y: number; z: number; r: number }[] = []; private asked = 0; private vents: { x: number; y: number; z: number; acc: number; s: number }[] | null = null;
  private col = new THREE.Color(); private P = v(); private Q = { x: 0, y: 0, z: 0, w: 1 }; private f = v(); private r = v(); private w = v(); private o = v(); private budget = 1; private bank = 0;
  constructor(private g: Game, private sp: Sprites, private de: Decals, private bu: Bursts, private tr?: Trails) {}
  private get glow(): Glow | undefined { return (this.g.gfx as unknown as { glow?: Glow }).glow; }

  private meta(model: string): Meta {
    let m = this.metas.get(model); if (m) return m; const V = (a: number[]): V3 => ({ x: a[0], y: a[1], z: a[2] });
    try {
      const a = this.g.assets.mesh(model), t = a.meta, p = t.piv ?? {}, lamps = (t.lamps ?? []).map(V) as V3[], hx = (a.hi.x - a.lo.x) / 2, hz = (a.hi.z - a.lo.z) / 2, y = lamps[0]?.y ?? .7;
      const wh = (n: string, sx: number): V3 => { const q = p[n]; return q ? { x: q[0], y: 0, z: q[2] } : { x: sx * hx * .8, y: 0, z: hz * .6 }; };
      const lines = (k: 'tail' | 'lamp'): V3[][] => { const own = DRAWN[model]?.[k]; if (own) return own.flatMap((l) => [l.map(V), l.map((q) => V([-q[0], q[1], q[2]]))]); const l = ((t as Record<string, number[][] | undefined>)[k + 'Line'] ?? []).map(V), n = l.length; /* an even number: a gap in the middle */ return n < 2 ? [] : n % 2 ? [l] : [l.slice(0, n / 2), l.slice(n / 2)]; };
      m = { rear: [wh('wheelRL', -1), wh('wheelRR', 1)], exhaust: (t.exhaust ?? [[-.4, .35, a.hi.z], [.4, .35, a.hi.z]]).map(V), lamps, tails: t.tails ? t.tails.map(V) : lamps.map((l) => ({ x: l.x * 1.12, y: y + .08, z: a.hi.z - .06 })), tailLines: lines('tail'), lampLines: lines('lamp'), hood: p.hood ? V(p.hood) : { x: 0, y: y + .4, z: a.lo.z * .55 }, hx, hz };
    } catch { m = { rear: [{ x: -.8, y: 0, z: 1.3 }, { x: .8, y: 0, z: 1.3 }], exhaust: [{ x: -.4, y: .35, z: 2.3 }], lamps: [{ x: -.55, y: .65, z: -2.3 }, { x: .55, y: .65, z: -2.3 }], tails: [{ x: -.6, y: .75, z: 2.3 }, { x: .6, y: .75, z: 2.3 }], tailLines: [], lampLines: [], hood: { x: 0, y: 1, z: -1.2 }, hx: 1, hz: 2.4 }; }
    this.metas.set(model, m); return m;
  }
  private state(c: Vehicle): VState { let s = this.st.get(c.id); if (!s || s.v !== c) { s = { v: c, seen: 0, smoke: 0, spray: 0, dmg: 0, fire: 0, spark: 0, ember: 0, boost: 0, trail: 0, seed: Math.random(), skid: [0, 1].map(() => ({ x: 0, y: 0, z: 0, sx: 0, sz: 0, on: false, k: 0 })), flame: null, wet: false, steam: 0, puff: 0 }; this.st.set(c.id, s); } s.seen = this.frame; return s; }
  /** Place of a point fixed to the car, in the world, at the drawn (blended) pose. */
  private at(p: V3, out: V3): V3 { rotate(out, this.Q, p); out.x += this.P.x; out.y += this.P.y; out.z += this.P.z; return out; }

  /** Something that goes on for a while. burn = fire and black smoke, geyser = broken hydrant, arc = electric sputter, jet = burning gas out of a pipe (k = metres), column = the smoke of a great fire, seen from two streets away. */
  start(kind: Source['kind'], p: V3, seconds: number, k = 1): void {
    const one = kind === 'burn' ? 2.5 : kind === 'column' ? 26 : 0; if (one) for (const q of this.src) if (q.left > 0 && q.kind === kind && Math.hypot(q.p.x - p.x, q.p.z - p.z) < one) { /* the same place burns again: one fire, not two in each other */ q.k = Math.min(kind === 'column' ? 1.5 : 1.9, Math.max(q.k, k) * 1.08); q.left = Math.max(q.left, seconds); q.total = Math.max(q.total, q.left); return; }
    let s: Source | null = null; for (const q of this.src) if (q.left <= 0) { s = q; break; } if (!s) for (const q of this.src) if (q.kind !== 'column' && (!s || q.left < s.left)) s = q; if (!s) return; s.kind = kind; s.p.x = p.x; s.p.y = p.y; s.p.z = p.z; s.left = s.total = seconds; s.k = k; s.acc = 0; s.next = 0; s.lit = 0; s.dx = s.dz = s.vx = s.vy = s.vz = 0; s.dy = 1; }
  /** Burning gas under pressure: asked for again every tenth of a second or so while it burns (bursts 'gasjet'). The one that is there moves and grows, so it is one steady flame. dir = which way, k = metres long. */
  jet(p: V3, dir: V3, vel: V3, k: number, seconds: number): void { let s = this.src.find((q) => q.kind === 'jet' && q.left > 0 && Math.hypot(q.p.x - p.x, q.p.y - p.y, q.p.z - p.z) < 4); if (!s) { this.start('jet', p, seconds, k * .3); s = this.src.find((q) => q.kind === 'jet' && q.p.x === p.x && q.p.z === p.z && q.left === seconds); if (!s) return; } const l = Math.hypot(dir.x, dir.y, dir.z) || 1; s.p.x = p.x; s.p.y = p.y; s.p.z = p.z; s.left = Math.max(s.left, seconds); s.lit = k; s.dx = dir.x / l; s.dy = dir.y / l; s.dz = dir.z / l; s.vx = vel.x; s.vy = vel.y; s.vz = vel.z; }
  /** This picture's fires say how bright they are; the two that count most for this camera get a lamp and keep it while they burn. */
  private glows(/** A car: its number. A fire on the ground: from a million on, which no car ever gets to. */ key: number, x: number, y: number, z: number, k: number, r: number): void { const c = this.g.gfx.camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z); if (d > 150) return; const a = (this.asks[this.asked++] ??= { key: 0, k: 0, x: 0, y: 0, z: 0, r: 0 }); a.key = key; a.k = k; a.x = x; a.y = y; a.z = z; a.r = r; }
  private light(dt: number): void {
    const A = this.asks, n = this.asked, c = this.g.gfx.camera.position, N = this.g.sky.night, t = this.g.time.now, worth = (a: { k: number; r: number; x: number; y: number; z: number }): number => a.k * a.r / (12 + Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z)); this.asked = 0;
    for (const l of this.lamps) { l.want = 0; for (let i = 0; i < n; i++) if (A[i].key === l.key) { l.want = A[i].k; l.x = A[i].x; l.y = A[i].y; l.z = A[i].z; l.r = A[i].r; A[i].k = 0; } }
    for (let i = 0; i < n; i++) { const a = A[i]; if (a.k <= 0) continue; let b: Lamp | null = null; for (const l of this.lamps) if (l.key < 0 || (l.want <= 0 && l.k < .05)) { b = l; break; } if (!b) { const w = this.lamps[0].want && worth({ ...this.lamps[0], k: this.lamps[0].want }) < worth({ ...this.lamps[1], k: this.lamps[1].want }) ? this.lamps[0] : this.lamps[1]; if (worth(a) < worth({ ...w, k: w.want }) * 1.8) continue; b = w; } b.key = a.key; b.want = a.k; b.k = 0; b.x = a.x; b.y = a.y; b.z = a.z; b.r = a.r; }
    for (const l of this.lamps) { if (l.key < 0) continue; l.k += (l.want - l.k) * Math.min(1, dt * 7); if (l.want <= 0 && l.k < .04) { l.h?.kill(); l.h = null; l.key = -1; continue; } this.w.x = l.x; this.w.y = l.y; this.w.z = l.z; if (!l.h?.alive) l.h = this.g.gfx.light(this.w, 0xff8230, 0, l.r); const f = .84 + .10 * Math.sin(t * 17 + l.key * 5) + .08 * Math.sin(t * 29.3 + l.key) ; l.h.pos.x = l.x; l.h.pos.y = l.y; l.h.pos.z = l.z; l.h.radius = l.r * (.66 + .34 * N); l.h.intensity = l.k * f * (.3 + .7 * N); }
  }
  clear(): void { for (const s of this.src) s.left = 0; for (const l of this.lamps) { l.h?.kill(); l.h = null; l.key = -1; l.k = 0; } this.asked = 0; for (const s of this.st.values()) s.flame?.kill(); this.st.clear(); }
  /** The world changed: find the manholes again. */
  rescan(): void { this.vents = null; }

  update(dt: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, cx = cam.position.x, cz = cam.position.z, wet = g.sky.w.wet, fog = g.sky.w.fog; this.frame++; this.budget = Math.max(0, 1 - Math.max(0, this.sp.live / this.sp.cap - .55) * 2.6) * (1 - .85 * smooth(8, 16, this.sp.fill)) * (this.sp.ration ? 1 - .6 * smooth(4, 9, this.sp.want.soft) : 1) * detail(g); // thick smoke close by leaves less room for more of it
    for (const c of g.vehicles.list) {
      const dx = c.pos.x - cx, dz = c.pos.z - cz, d2 = dx * dx + dz * dz; if (d2 > LAMP_RANGE * LAMP_RANGE) continue;
      const a = alpha, b = c.prevPos, q = c.prevRot, R = c.rot; this.P.x = lerp(b.x, c.pos.x, a); this.P.y = lerp(b.y, c.pos.y, a); this.P.z = lerp(b.z, c.pos.z, a); const sg = q.x * R.x + q.y * R.y + q.z * R.z + q.w * R.w < 0 ? -1 : 1; this.Q.x = lerp(q.x, R.x * sg, a); this.Q.y = lerp(q.y, R.y * sg, a); this.Q.z = lerp(q.z, R.z * sg, a); this.Q.w = lerp(q.w, R.w * sg, a); const l = Math.hypot(this.Q.x, this.Q.y, this.Q.z, this.Q.w) || 1; this.Q.x /= l; this.Q.y /= l; this.Q.z /= l; this.Q.w /= l;
      this.o.x = 0; this.o.y = 0; this.o.z = -1; rotate(this.f, this.Q, this.o); this.o.x = 1; this.o.z = 0; rotate(this.r, this.Q, this.o); const m = this.meta(c.def.model), s = this.state(c), dist = Math.sqrt(d2);
      this.carry(c, m, s, dist, fog); if (d2 < RANGE * RANGE) this.burning(c, m, s, dist); if (d2 < RANGE * RANGE && dt > 0) this.leave(c, m, s, dt, wet, dist); this.jets(c, m, s, dt, dist); if (this.tr && dt > 0 && c.kind !== 'traffic') this.trails(c, m, s, this.tr);
    }
    if ((this.frame & 63) === 0) for (const [k, s] of this.st) if (s.seen < this.frame - 60) { s.flame?.kill(); this.st.delete(k); }
    for (const s of this.src) if (s.left > 0) { if (s.kind === 'burn') this.hearth(s); else if (s.kind === 'jet') this.torch(s); }
    this.light(dt); if (dt > 0) { this.sources(dt); this.steam(dt, cx, cz); this.banks(dt, fog); }
  }

  /** The glow along a drawn-out lamp: one even line, however many points it has. A hand in front of the body, so that no half of it drowns in the paint. */
  private along(lines: V3[][], cam: V3, color: number, size: number, k: number): void {
    const G = this.glow; if (!G || k < .012) return; const a = this.la, b = this.lb;
    for (const l of lines) for (let i = 0; i < l.length; i++) { this.at(l[i], b); const x = cam.x - b.x, y = cam.y - b.y, z = cam.z - b.z, q = .28 / (Math.hypot(x, y, z) || 1); b.x += x * q; b.y += y * q; b.z += z * q; if (i) G.line(a.x, a.y, a.z, b.x, b.y, b.z, color, size, k); a.x = b.x; a.y = b.y; a.z = b.z; }
  }
  private la = v(); private lb = v();
  /** Light the car carries with it, drawn fresh every frame. */
  private carry(c: Vehicle, m: Meta, s: VState, dist: number, fog: number): void {
    const G = this.glow; if (!G) return; const g = this.g, night = g.sky.night, far = smooth(GLOW_RANGE, GLOW_RANGE * .6, dist), /* lamps are seen much further than the light they throw */ lampK = smooth(LAMP_RANGE, LAMP_RANGE * .8, dist), h = headingOf(this.f.x, this.f.z), y = g.world.groundY(this.P.x, this.P.z), lift = Math.max(0, this.P.y - y), low = smooth(2.2, .1, lift) * clamp01(c.up.y * 2), sz = c.mods?.scale ?? 1, t = g.time.now;
    if (c.glow && far > .02 && night > .05 && !c.wrecked) { const pul = .88 + .12 * Math.sin(t * 2.2 + s.seed * 9); G.pool(this.P.x, y + .035, this.P.z, h, (m.hx + .5) * sz, (m.hz + .42) * sz, c.glow, .62 * pul * low * far * (.25 + .75 * night), 2, this.f.y * (m.hz + .42) * sz); }
    const dead = c.wrecked ? (c.wreckTime < 2.5 && Math.sin(c.wreckTime * 37 + s.seed * 50) > .1 ? .6 : 0) : c.health < .25 ? .55 + .45 * Math.sign(Math.sin(t * 23 + Math.sin(t * 7) * 5)) : 1, lit = smooth(.08, .5, night + g.sky.w.storm * .5 + fog * .5), on = dead * lit;
    if (c.id === PLAYER) this.beams(m, lit * (c.wrecked ? .5 * smooth(2.5, 0, c.wreckTime) : lerp(dead, 1, .75))); // broken lamps may sputter, but the light on the whole road never strobes
    const cam = g.gfx.camera.position, vx = cam.x - this.P.x, vy = cam.y - this.P.y, vz = cam.z - this.P.z, vl = Math.hypot(vx, vy, vz) || 1, face = (vx * this.f.x + vy * this.f.y + vz * this.f.z) / vl, hazy = 1 + fog * lerp(1.7, .9, night) + g.sky.w.rain * .3;
    // close by the lamps themselves are there to look at: the light round them steps back, and it floats a hand in front of the body so that no half of it drowns in the paint
    const close = lerp(.28, 1, smooth(5, 20, dist)), near = smooth(44, 26, dist), front = (w: V3): void => { const x = cam.x - w.x, y = cam.y - w.y, z = cam.z - w.z, q = .28 / (Math.hypot(x, y, z) || 1); w.x += x * q; w.y += y * q; w.z += z * q; };
    if (on > .02) {
      const LEN = 8.5; if (dist < 110 && low > .1 && c.id !== PLAYER) G.pool(this.P.x + this.f.x * (m.hz + LEN), y + .05 + this.f.y * (m.hz + LEN), this.P.z + this.f.z * (m.hz + LEN), h, 3.4, LEN, 0xffeccc, .30 * on * low * far, 1, this.f.y * LEN);
      if (face > .05) { const k = Math.pow(face, 1.6) * on * lampK, off = smooth(20, 185, dist); /* far away two lamps are smaller than a dot: they grow to a cold white pair you can tell from street lamps. Close by they stay small, so the body shows and nothing dazzles */ const line = m.lampLines; if (line.length && near > 0) this.along(line, cam, 0xe6f0ff, .24, .62 * k * near); if (!line.length || near < 1) for (const p of m.lamps) { this.at(p, this.w); front(this.w); G.halo(this.w.x, this.w.y, this.w.z, 0xe6f0ff, (.36 + .32 * k) * lerp(1, hazy, .5) * (1 + 2.4 * off), .55 * k * (1 + 3.4 * off) * close * (line.length ? 1 - near : 1)); } }
      const thick = Math.max(smooth(.2, .9, fog), g.sky.w.rain * .28); if (thick > .06 && dist < 80) { const k = thick * on * smooth(80, 40, dist) * (c.id === PLAYER ? .5 : .30 * smooth(8, 30, dist)), /* a hint of a beam: it never hides the road or the car it belongs to */ n = m.lamps.length, len = 8.5; for (let i = 0; i < n; i++) { this.at(m.lamps[i], this.w); const j = this.sp.add(T.BEAM, this.w.x + this.f.x * len, this.w.y + this.f.y * len - .25, this.w.z + this.f.z * len, 0, 0, 0, 1, 2.3, 2.3, 1.7, 1.5, 1.2, k); this.sp.axis(j, this.f.x * len, this.f.y * len - .35, this.f.z * len); this.sp.once(j, .3, (s.seed + i * .37) % 1); } }
    }
    const br = c.rig.brakeLight && !c.wrecked, tl = Math.max(on * .5, br ? 1 : 0) * dead; if (tl > .02 && face < -.02) { const k = Math.pow(-face, 1.2) * lampK; const off = 1 + 1.0 * smooth(30, 200, dist); /* two lamps on a car that can be seen, not one red ball */ const day = lerp(.4, 1, night), line = m.tailLines; if (line.length && near > 0) this.along(line, cam, 0xff1206, br ? .85 : .32, (br ? 3.6 : .55) * tl * k * near * day); if (!line.length || near < 1) for (const p of m.tails) { this.at(p, this.w); front(this.w); G.halo(this.w.x, this.w.y, this.w.z, 0xff1408, (br ? .62 : .42) * lerp(1, 1 + fog * .9 + g.sky.w.rain * .3, .5) * off, (br ? 1.5 : .62) * tl * k * off * close * day * (line.length ? 1 - near : 1) * (c.id === PLAYER ? 1 - .55 * fog * (1 - night) : 1)); } } // your own never cover the road in the mist
    const wet = g.sky.w.wet, red = (br ? .26 + .16 * wet : .08 + .13 * wet) * tl * low * night, long = br ? 3.2 : 2.2; if (red > .01 && dist < 90) G.pool(this.P.x - this.f.x * (m.hz + long * .6), y + .04 - this.f.y * (m.hz + long * .6), this.P.z - this.f.z * (m.hz + long * .6), h, m.hx * 1.25, long, 0xff1206, red, 0, this.f.y * long); // a red shine on the road: only after dark, clear only where it is wet, brightest at the bumper
    const ind = c.wrecked && c.wreckTime < 9 ? 2 : c.rig.indicator; if (ind && dist < 90 && Math.sin(t * 8.4 + s.seed * 6) > 0) for (let i = 0; i < m.lamps.length; i++) { const side = m.lamps[i].x < 0 ? -1 : 1; if (ind !== 2 && ind !== side) continue; const p = face > 0 ? m.lamps[i] : m.tails[i]; if (!p) continue; let e = p; for (const l of face > 0 ? m.lampLines : m.tailLines) for (const q of l) if (q.x * side > e.x * side) e = q; /* at the outer end of the lamp */ this.at(e, this.w); front(this.w); G.halo(this.w.x, this.w.y, this.w.z, 0xff8a14, .30, .95 * far * lerp(.6, 1, night)); }
  }

  /** How far the road is below a point of the car (P, in the world now). It is what the back wheels on that side stand on (the rays of vehicle/sim.ts): a body sits up to 20 cm lower at speed than the model says (the monster truck 60 cm),
   *  and a line that lies 10 cm too low is under the asphalt. Right on bridges and in tunnels too, where the height of the land would be wrong. Without a wheel on the ground: from the model. */
  private below(c: Vehicle, p: V3, P: V3): number {
    const m = p.y / Math.max(.5, c.up.y), w = c as Vehicle & { plane?: Float32Array; hit?: Uint8Array }; if (!w.plane || !w.hit) return m;
    const side = p.x < 0 ? 0 : 1; for (const i of [2 + side, 3 - side, side, 1 - side]) { const n = w.plane, q = i * 4; if (!w.hit[i] || !n[q + 3]) continue; /* 0 = this tyre rolls over another car */ const d = P.y - (n[q + 3] - n[q] * P.x - n[q + 2] * P.z) / Math.max(.2, n[q + 1]); if (Math.abs(d - m) < 1.2) return d; } return m;
  }
  /** Lamps smear into lines on boost and in drifts. In the air there is no road, and no line. */
  private trails(c: Vehicle, m: Meta, s: VState, tr: Trails): void {
    const drift = c.drifting && c.grounded > 0 ? smooth(.12, .5, Math.abs(c.driftAngle)) : 0, k = c.wrecked ? 0 : Math.max(s.boost, drift * .38) * smooth(12, 26, c.speed) * this.g.sky.night * smooth(.3, .8, this.g.sky.w.wet) /* only a wet road at night draws a lamp out into a line */ * (c.grounded > 0 ? smooth(.5, .85, c.up.y) : 0); s.trail += (k - s.trail) * .18; const q = s.trail;
    for (let i = 0; i < m.tails.length && i < 4; i++) { const p = m.tails[i]; this.at(p, this.w); tr.put(c.id * 8 + i, this.w.x, this.w.y, this.w.z, this.below(c, p, this.w) - LIE, q, .24, .013, .015); }
  }
  /** The player's real headlights (one light in the world shader). */
  private beams(m: Meta, on: number): void {
    const H = (this.g.gfx as unknown as { head?: { pos: V3; dir: V3; k: number } }).head; if (!H) return; const a = m.lamps[0], b = m.lamps[m.lamps.length - 1]; H.k = on; if (!a || on <= 0) return;
    this.o.x = (a.x + b.x) / 2; this.o.y = a.y; this.o.z = a.z; this.at(this.o, H.pos); H.dir.x = this.f.x; H.dir.y = this.f.y - .045; H.dir.z = this.f.z;
  }
  /** Boost flames: drawn fresh each frame so they stick to the pipe, plus a light that follows. */
  private jets(c: Vehicle, m: Meta, s: VState, dt: number, dist: number): void {
    const on = c.boosting && !c.wrecked; s.boost += ((on ? 1 : 0) - s.boost) * Math.min(1, dt * (on ? 14 : 9)); const k = s.boost; if (k < .04 || dist > RANGE) { if (s.flame) { s.flame.kill(); s.flame = null; } return; }
    const G = this.glow, n = m.exhaust.length;
    for (let i = 0; i < n; i++) {
      this.at(m.exhaust[i], this.w); const len = (.46 + .20 * Math.random()) * k, x = this.w.x, y = this.w.y, z = this.w.z; let j = this.sp.add(T.JET, x - this.f.x * len, y - this.f.y * len, z - this.f.z * len, 0, 0, 0, 1, .115 + .025 * Math.random(), .115, .62, .74, 1.45, .9 * k); this.sp.axis(j, -this.f.x * len, -this.f.y * len, -this.f.z * len); this.sp.once(j, .3, (s.seed + i * .31) % 1);
      j = this.sp.add(T.FLASH, x - this.f.x * .08, y, z - this.f.z * .08, 0, 0, 0, 1, .13, .13, 1.9, 1.85, 2.2, .5 * k, 0, 0, .35); this.sp.once(j, 0, .5); G?.halo(x - this.f.x * .2, y, z - this.f.z * .2, 0xc4d0ff, .42 * k, .16 * k);
    }
    const gy = this.g.world.groundY(this.w.x, this.w.z); if (G && this.w.y - gy < 1.6) G.pool(this.P.x - this.f.x * (m.hz + 1.5), gy + .045, this.P.z - this.f.z * (m.hz + 1.5), headingOf(this.f.x, this.f.z), 1.2, 1.5, 0xc2c8dc, .06 * k * rr(.85, 1), 0);
    if (c.id === PLAYER || dist < 45) { if (!s.flame?.alive) s.flame = this.g.gfx.light(this.w, 0xc8d4ff, 0, 4.2); const L = s.flame, p = L.pos; p.x = this.P.x - this.f.x * (m.hz + .9); p.y = this.P.y + .55; p.z = this.P.z - this.f.z * (m.hz + .9); L.intensity = .42 * k * rr(.85, 1.1); }
    s.ember += dt * 7 * this.budget; while (s.ember > 1) { s.ember--; const e = m.exhaust[Math.floor(Math.random() * n)]; this.at(e, this.w); const j = this.sp.add(T.STREAK, this.w.x, this.w.y, this.w.z, c.vel.x * .80 - this.f.x * rr(2, 7) + sgn() * 1.5, c.vel.y + rr(-.5, 1.4), c.vel.z * .80 - this.f.z * rr(2, 7) + sgn() * 1.5, rr(.10, .26), .003, .002, 4, 1.9, .5, .8, 1, 8); this.sp.streak(j, Math.min(.010, .42 / Math.max(1, c.speed)), this.P.y); }
  }

  /** Fire that stays: a few pictures of a real fire that go round, drawn fresh every frame, so that it sticks to what burns. x y z = foot, h = height, lean = metres the tip is blown back. */
  private fireAt(x: number, y: number, z: number, h: number, k: number, seed: number, lx = 0, lz = 0): void { const sway = Math.sin(this.g.time.now * 5.1 + seed * 40) * .05 * h, j = this.sp.add(T.LICK, x + lx * .5, y + h * .47, z + lz * .5, 0, 0, 0, 1, h * .27, h * .27, 1, 1, 1, clamp01(k * 1.6), 0, 0, .75 + .35 * clamp01(k)); this.sp.axis(j, lx * .5 + sway, h * .5, lz * .5); this.sp.once(j, .3, seed % 1); }
  /** Flames on a burning engine. */
  private burning(c: Vehicle, m: Meta, s: VState, dist: number): void {
    if (s.wet) return; const hurt = c.wrecked ? 1 : smooth(.55, .12, c.health), burn = hurt > .02 ? this.burnOf(c) : 0; if (burn < .05) return; const mine = c.id === PLAYER ? .72 : 1, big = c.heavy ? 1.6 : 1, spd = Math.max(c.speed, 1), back = clamp01(spd / 34) * .9, n = dist > 60 ? 2 : 3;
    this.at(m.hood, this.w); for (let i = 0; i < n; i++) { const e = (s.seed * 7.3 + i * .37) % 1, h = (1.7 + 1.0 * e) * (.45 + .65 * burn) * mine * big, a = (i - (n - 1) / 2) * .42 * big, b = (e - .5) * .8 * big; this.fireAt(this.w.x + this.r.x * a + this.f.x * b, this.w.y - .12, this.w.z + this.r.z * a + this.f.z * b, h, burn, e + i * .29, -c.vel.x / spd * h * back, -c.vel.z / spd * h * back); }
  }
  private burnOf(c: Vehicle): number { return c.wrecked ? smooth(10, 1, c.wreckTime) : smooth(.2, .05, c.health) * (c.id === PLAYER ? .38 : 1); } // one's own burning engine is right where one looks: small flames
  /** A burning place in the street. */
  private hearth(s: Source): void { const f = clamp01(s.left / s.total), k = (.35 + .65 * f) * smooth(0, 1, s.left), n = s.k > 1.4 ? 9 : s.k > 1.1 ? 5 : 4, age = s.total - s.left, p = s.p, cam = this.g.gfx.camera.position; if (Math.hypot(p.x - cam.x, p.z - cam.z) > 170) return; for (let i = 0; i < n; i++) { const a = i * 2.4 + s.total * 3.1, e = (i * .37 + s.total * .13) % 1, big = s.k > 1.4 && i > 1 /* round a great one stands a ring of small ones */, d = big ? s.k * (2.4 + 2.2 * e) : (i ? .45 + .5 * e : 0) * s.k, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, hold = 2.4 - 2 * this.sp.hurry.value, stay = age < hold ? 1 : 1 - this.sp.before(x, z) * smooth(hold, hold + .5, age) /* no fire on the road one is about to take */; if (stay > .04) this.fireAt(x, p.y - .06, z, (big ? 1.7 + 2.1 * ((e * 7.3) % 1) : i ? 1.7 + 1.1 * e : 3.1) * (big ? 1 : s.k) * (.45 + .55 * f) * (.4 + .6 * stay), k * stay, e); }
    this.glows(1e6 + this.src.indexOf(s), p.x, p.y + 1.3 + .5 * s.k, p.z, 3 * s.k * (.3 + .7 * f) * k * (age < 2.4 ? 1 : 1 - .8 * this.sp.before(p.x, p.z)), 13 * s.k); }
  /** Burning gas: a thin blue foot, a long yellow flame that leans with the wind of its own speed. */
  private torch(s: Source): void { const p = s.p, l = s.k * (.92 + .12 * Math.random()), k = Math.min(1, s.left * 9), x = p.x + s.dx * l * .5, y = p.y + s.dy * l * .5, z = p.z + s.dz * l * .5; let j = this.sp.add(T.JET, p.x + s.dx * l * .34, p.y + s.dy * l * .34, p.z + s.dz * l * .34, 0, 0, 0, 1, .10 * l + .05, .10 * l + .05, 3.2, 1.35, .22, .9 * k); this.sp.axis(j, s.dx * l * .34, s.dy * l * .34, s.dz * l * .34); this.sp.once(j, .3, (p.x * .37) % 1); for (let i = 0; i < 3; i++) { const m = l * [1.05, .82, .62][i], w = m * .24; j = this.sp.add(T.LICK, p.x + s.dx * m * .5, p.y + s.dy * m * .5, p.z + s.dz * m * .5, 0, 0, 0, 1, w, w, 1, 1, 1, k, 0, 0, 1.05); this.sp.axis(j, s.dx * m * .52 + sgn() * .02 * m, s.dy * m * .52, s.dz * m * .52 + sgn() * .02 * m); this.sp.once(j, .3, (i * .37 + p.z * .13) % 1); } j = this.sp.add(T.FLASH, p.x + s.dx * .2, p.y + s.dy * .2, p.z + s.dz * .2, 0, 0, 0, 1, .22, .22, 1.2, 1.7, 3.4, .8 * k, 0, 0, .5); this.sp.once(j, 0, .5); this.glows(1e6 + this.src.indexOf(s), x, y, z, 1.1 * s.k * k, 7 + 3 * s.k); }

  /** What the car leaves behind it. */
  private leave(c: Vehicle, m: Meta, s: VState, dt: number, wet: number, dist: number): void {
    const g = this.g, sp = this.sp, near = smooth(RANGE, 45, dist), B = this.budget * near, ground = c.grounded > 0, spd = c.speed, slip = ground ? Math.max(c.drifting ? smooth(4, 16, spd) * lerp(.55, 1, clamp01(Math.abs(c.driftAngle) * 1.6)) : 0, smooth(3.5, 11, Math.abs(c.latSpeed)), c.input.brake > .8 && spd > 14 && c.fwdSpeed > 0 ? .5 : 0) : 0, dry = 1 - smooth(.25, .62, wet);
    // tyre marks (dry road) and smoke
    for (let i = 0; i < 2; i++) {
      const k = s.skid[i], on = slip > .22 && dry > .12 && c.up.y > .6 && dist < 90; this.at(m.rear[i], this.w); const x = this.w.x, z = this.w.z;
      if (!on) { k.on = false; continue; } const y = g.world.groundY(x, z), hv = Math.hypot(c.vel.x, c.vel.z) || 1, hw = .13, sx = -c.vel.z / hv * hw, sz = c.vel.x / hv * hw; if (this.w.y - y > .5) { k.on = false; continue; }
      if (!k.on) { k.on = true; k.x = x; k.y = y; k.z = z; k.sx = sx; k.sz = sz; k.k = 0; continue; } const d2 = (x - k.x) ** 2 + (z - k.z) ** 2; if (d2 > 25) { k.on = false; continue; } if (d2 < .18) continue;
      const str = clamp01(slip * 1.15) * dry; this.de.tyre(k.x, k.y, k.z, x, y, z, k.sx, k.sz, sx, sz, str * .9); k.x = x; k.y = y; k.z = z; k.sx = sx; k.sz = sz; k.k = str;
    }
    if (slip > .16) {
      // the hero's smoke rides along beside the car and rolls off to the outside of the slide: seen by the driver, and the road ahead stays clear
      const me = g.vehicles.player, hero = c.id === PLAYER, straight = hero && !c.drifting && Math.abs(c.latSpeed) < 3.5, out = hero ? clamp01(Math.abs(c.latSpeed) / 9) * Math.sign(c.latSpeed || 1) : 0, push = hero ? .8 : 1.0, thin = hero ? 1 : lerp(.85, .5, clamp01(.5 + ((c.pos.x - me.pos.x) * me.fwd.x + (c.pos.z - me.pos.z) * me.fwd.z) / 16)) /* of others: in front of the player less than half as thick */, dark = g.sky.night, l = lerp(.62, 1.15, dark), tr = l * (1 + .06 * dark), tg = l, tb = l * (1.01 - .04 * dark); // burnt rubber is nearly white; at night the tail lamps warm it a little
      s.smoke += dt * (hero ? 14 + 34 * slip : (8 + 24 * slip) * thin) * B * (.42 + .58 * dry); while (s.smoke > 1) {
        s.smoke--; const p = m.rear[Math.random() < .5 ? 0 : 1], e = Math.random(), tight = !hero && Math.random() < .5; /* some of it boils in the wheel arch and rides along, the rest stays where the tyre left it */ this.at(p, this.w); const keep = tight ? .80 : straight ? rr(.45, .62) : hero ? rr(.62, .78) : .35, sz = (tight ? rr(.42, .72) : straight ? rr(.28, .5) : rr(.7, 1.15)) * (.6 + slip * .6), side = sgn() * push + out * rr(.5, 3.8), wh = hero ? (p.x < 0 ? -.22 : .22) + out * .5 : 0 /* beside the body and behind it, never between it and the camera */, bx = hero ? this.r.x * wh - this.f.x * .75 : 0, bz = hero ? this.r.z * wh - this.f.z * .75 : 0;
        const j = sp.add(T.SMOKE, this.w.x - c.vel.x * dt * e + bx, this.w.y + .16, this.w.z - c.vel.z * dt * e + bz, c.vel.x * keep + this.r.x * side + sgn() * .7, rr(.3, 1.3), c.vel.z * keep + this.r.z * side + sgn() * .7, (hero ? rr(.9, 1.8) : rr(1.2, 2.6) * lerp(.45, 1, thin)) * (.6 + .5 * slip), sz * .55, sz * 2.5, tr, tg, tb, (tight ? .95 : straight ? .38 : .82) * (.40 + .60 * slip) * (.58 + .42 * dry) * (hero ? 1 : .5 + .5 * thin), hero ? .35 : 1.3, straight ? -.05 : -.28); if (!hero) sp.yield(j);
      }
    } else s.smoke = Math.random() * .5;
    // spray from a wet road: a grey rooster tail that stands behind and beside the back wheels. It is thrown outwards and starts behind the body, so it never lies over the car; a truck pulls a wall of it along
    const ws = ground ? smooth(.28, .75, wet) * smooth(8, 36, spd) : 0; if (ws > .02) {
      const mine = c.id === PLAYER, tall = clamp01((c.def.half.y - .62) / .9), big = 1 + .75 * tall, red = g.sky.night * (c.wrecked ? 0 : c.rig.brakeLight ? 1 : .45) * smooth(12, 4, m.hz) /* the tail lamps shine into it */, rx = this.r.x, rz = this.r.z, fx = this.f.x, fz = this.f.z;
      s.spray += dt * (mine ? 28 + 74 * ws : 12 + 34 * ws) * B; while (s.spray > 1) {
        s.spray--; const i = Math.random() < .5 ? 0 : 1, sd = i ? 1 : -1, p = m.rear[i], e = dt * Math.random(), u = Math.random(); this.at(p, this.w); const px = this.w.x - c.vel.x * e, pz = this.w.z - c.vel.z * e, py = this.w.y;
        if (u < .86) { // a third: the sheet the tread throws straight out to the side, low; the rest: the tail, from the back edge of the body
          const side = u < (mine ? .42 : .30), back = side ? .45 : Math.max(0, m.hz - p.z) + rr(.25, .9), out = side ? .24 : rr(-.30, .16), keep = mine ? (side ? rr(.84, .93) : rr(.78, .92)) /* your own hangs in the wake, between the car and the lens but never on it */ : side ? rr(.70, .84) : rr(.56, .78), sz = (side ? rr(.27, .46) : rr(.40, .64)) * big * (.65 + .5 * ws), life = (side ? rr(.5, .85) : mine ? rr(.45, .9) : rr(.7, 1.25)) * (1 + .35 * tall), l = side ? 1 : rr(.82, 1);
          sp.add(T.MIST, px + rx * sd * out - fx * back, py + (side ? .12 : rr(.10, .34) * big), pz + rz * sd * out - fz * back, c.vel.x * keep + rx * sd * (side ? rr(2.2, 4.8) : rr(.4, 2.6)), (side ? rr(.8, 2.2) : rr(1.4, 3.6) * big) * (.45 + .65 * ws), c.vel.z * keep + rz * sd * (side ? rr(2.2, 4.8) : rr(.4, 2.6)), life, sz * .9, sz * (side ? (mine ? 2.4 : 2.7) : mine ? 2.2 : 3.2), (.86 + .14 * red) * l, (.88 - .10 * red) * l, (.90 - .12 * red) * l, (mine ? .84 : .88) * ws, 1.0, side ? 2.4 : 1.7);
        } else if (dist < 40) { const j = sp.add(T.DROP, px + rx * sd * .2, py + .1, pz + rz * sd * .2, c.vel.x * .82 + rx * sd * rr(1.6, 4), rr(1, 3.4) * (.5 + ws * .6), c.vel.z * .82 + rz * sd * rr(1.6, 4), rr(.18, .4), rr(.004, .009), .004, .95, .98, 1, .42, .8, 13); sp.streak(j, .007, py - .5); } }
      if (slip > .35 && Math.random() < dt * 20 * B) { this.at(m.rear[Math.random() < .5 ? 0 : 1], this.w); this.de.mark(D.RIPPLE, this.w.x, this.w.y, this.w.z, .4, .35, 0, 0, 0, .3); }
    }
    // water puts it out: a hiss and white steam instead of fire
    const hot = c.wrecked || c.health < .3; if (hot && (this.frame + c.id) % 6 === 0) { const y = seaAt(g, c.pos), was = s.wet; s.wet = y !== null; if (s.wet && !was) { s.steam = 3.4; g.audio?.play('water_hydrant', { pos: c.pos, vol: .7, rate: 1.7 }); } } else if (!hot) s.wet = false;
    if (s.steam > 0) { s.steam -= dt; s.puff += dt * 34 * clamp01(s.steam / 2) * B; while (s.puff > 1) { s.puff--; const sz = rr(.5, .9); sp.add(T.SMOKE, c.pos.x + sgn() * m.hx, c.pos.y + .7, c.pos.z + sgn() * m.hz * .7, sgn() * .7, rr(2.2, 4.2), sgn() * .7, rr(1.1, 2.3), sz * .6, sz * 3, .86, .88, .90, .5, .9, -.5); } }
    if (s.wet) return;
    // damage smoke, then fire
    const mine = c.wrecked && c.id === PLAYER ? .4 : 1, hurt = (c.wrecked ? 1 : smooth(.55, .12, c.health)) * (!c.wrecked && c.id === PLAYER ? .5 : 1); // you still have to see where your own wreck is going
    if (hurt > .02) {
      s.dmg += dt * mine * (c.wrecked ? 9 * smooth(14, 3, c.wreckTime) : 5 + 11 * hurt) * B; const dark = c.wrecked ? .055 : lerp(.55, .045, hurt); if (c.wrecked && c.wreckTime < 18) this.column(this.at(m.hood, this.w), .8 * smooth(18, 7, c.wreckTime) * mine, dt, dist); while (s.dmg > 1) { s.dmg--; this.at(m.hood, this.w); const sz = rr(.45, .8) * (.7 + hurt * .7); sp.add(T.SMOKE, this.w.x + sgn() * .3 - c.vel.x * dt * Math.random(), this.w.y, this.w.z + sgn() * .3 - c.vel.z * dt * Math.random(), c.vel.x * .38 + sgn() * .5, rr(1.2, 2.6), c.vel.z * .38 + sgn() * .5, rr(1.4, 3.0), sz * .55, sz * 2.9, dark, dark * .96, dark * .92, .46 + .40 * hurt, 1.0, -.6); } }
    const burn = this.burnOf(c); if (burn > .05) {
      { this.at(m.hood, this.w); this.glows(c.id, this.w.x, this.w.y + .8, this.w.z, (.8 + 1.9 * mine) * burn, 9); } if (Math.random() < dt * 12 * B) { this.at(m.hood, this.w); const j = sp.add(T.STREAK, this.w.x, this.w.y, this.w.z, c.vel.x * .6 + sgn() * 2, rr(2, 5), c.vel.z * .6 + sgn() * 2, rr(.6, 1.6), rr(.003, .007), .003, 7, 2.2, .35, 1, .8, -.5); sp.streak(j, .022, -1e6); } }
    // loose bumpers and bare wheels drag sparks out of the road
    let drag = 0; if (ground && spd > 9 && dist < 70) { if (c.parts[1] === 1) drag += .6; if (c.parts[2] === 1) drag += .8; if (c.parts[5] === 1 || c.parts[6] === 1) drag += .2; for (let i = 10; i < 14; i++) if (c.parts[i] === 2) drag += .7; }
    if (drag > 0) { s.spark += dt * 26 * drag * smooth(9, 30, spd) * B * (1 - wet * .4); if (s.spark > 1) { this.o.x = sgn() * m.hx * .8; this.o.y = .06; this.o.z = c.parts[1] === 1 ? -m.hz * .85 : m.hz * .9; this.at(this.o, this.w); this.o.x = -this.f.x * .5; this.o.y = .3; this.o.z = -this.f.z * .5; const n = Math.floor(s.spark); s.spark -= n; this.w.y = Math.max(this.w.y, c.pos.y + .05); this.o.y = .32; VEL.x = c.vel.x * .55; VEL.y = 0; VEL.z = c.vel.z * .55; this.bu.sparks(this.w, this.o, VEL, n / Math.max(.3, detail(g)), 6, .35, .55); if (Math.random() < .25) this.bu.light(this.w, .2, 0xffa24a, 1.5, 5, .1); } }
  }

  /** Thick smoke that stands over a fire for a long time: slow, wide, still orange at the foot. In Crash Mode in full, elsewhere thinner and only from a distance, so it never hides the road. */
  private column(p: V3, k: number, dt: number, dist: number): void {
    const crash = this.g.modes?.view?.mode === 'pileup', q = k * (crash ? 1 : .6 * smooth(9, 24, dist)); if (q < .04 || Math.random() > dt * 4.5 * Math.min(1.5, .5 + q) * this.budget) return;
    const s = rr(.8, 1.25) * Math.sqrt(Math.max(.35, k)); this.sp.add(T.BALL, p.x + sgn() * .5 * s, p.y + 1.1 * s, p.z + sgn() * .5 * s, sgn() * .5, rr(2.2, 3.4), sgn() * .5, rr(5, 8.5), 1.0 * s, rr(3.8, 5.8) * s, .062 + .05 * this.g.sky.night, .057 + .046 * this.g.sky.night, .053 + .044 * this.g.sky.night, Math.min(.9, .46 + .40 * q), .16, -.05, rr(.03, .20));
  }
  private sources(dt: number): void {
    for (const s of this.src) {
      if (s.left <= 0) continue; s.left -= dt; const f = clamp01(s.left / s.total), B = this.budget, p = s.p; s.lit -= dt;
      if (s.kind === 'burn') {
        const cam = this.g.gfx.camera.position; this.column(p, s.k * (.45 + .55 * f) * 1.5, dt, Math.hypot(p.x - cam.x, p.z - cam.z));
        if (Math.random() < dt * 9 * s.k * B) { const j = this.sp.add(T.STREAK, p.x + sgn() * s.k, p.y + rr(.4, 2), p.z + sgn() * s.k, sgn() * 1.6, rr(2.5, 5.5), sgn() * 1.6, rr(1.6, 3.6), rr(.004, .010), .004, 8, 2.4, .35, 1, .5, -.6); this.sp.streak(j, .03, -1e6); }
      } else if (s.kind === 'jet') { s.k += (s.lit - s.k) * Math.min(1, dt * 6); p.x += s.vx * dt; p.y += s.vy * dt; p.z += s.vz * dt; if (s.left < .02) { const e = s.k; if (e > 1) this.sp.add(T.SMOKE, p.x + s.dx * e * .6, p.y + s.dy * e * .6, p.z + s.dz * e * .6, s.dx * 2, 1.5, s.dz * 2, .9, .4, 1.5, .3, .29, .28, .3, 1.2, -.3); }
        if (Math.random() < dt * 14 * B) { const j = this.sp.add(T.STREAK, p.x, p.y, p.z, s.vx + s.dx * 9 + sgn() * 2, s.vy + s.dy * 9 + sgn() * 1.5, s.vz + s.dz * 9 + sgn() * 2, rr(.3, .8), .006, .004, 7, 3, .6, 1, .9, 5); this.sp.streak(j, .025, -1e6); }
      } else if (s.kind === 'column') { const few = this.g.gfx.quality === 'low' || budget.light === 2, N = this.g.sky.night, up = clamp01((s.total - s.left) / 6); s.acc += dt * (few ? .85 : 1.9) * (up < .5 ? 1.7 : 1) * (s.left > 2 ? 1 : 0); while (s.acc > 1) { s.acc--; /* slow, wide, old: about 18 of them are alive, and they are far away */ const g = rr(.85, 1.15) * (.055 + .10 * N), z = s.k * rr(.85, 1.15), j = this.sp.add(T.BALL, p.x + sgn() * 1.6 * s.k, p.y + rr(3, 5), p.z + sgn() * 1.6 * s.k, sgn() * .6, rr(6.2, 7.4), sgn() * .6, few ? 8.5 : rr(8.5, 10.5), 3.4 * z, 10.5 * z, g, g * .96, g * .92, .94, .11, .03, .16 + .08 * f); this.sp.hold(j); }
      } else if (s.kind === 'geyser') {
        const pr = smooth(0, .25, f); s.acc += dt * 120 * B; while (s.acc > 1) { s.acc--; const j = this.sp.add(T.DROP, p.x + sgn() * .08, p.y + .2, p.z + sgn() * .08, sgn() * 1.3, rr(8, 13) * (.35 + .65 * pr), sgn() * 1.3, rr(.9, 1.5), rr(.010, .026), .012, .95, .98, 1, .9, .3, 13); this.sp.streak(j, .030, p.y - .2); }
        s.next += dt * 24 * B; while (s.next > 1) { s.next--; const h = Math.random(); this.sp.add(T.MIST, p.x, p.y + .3 + h * 3.4 * pr, p.z, sgn() * 1.1, rr(1, 5) * pr, sgn() * 1.1, rr(.7, 1.3), .40, 1.6, .88, .91, .93, .85, 1.2, 5); if (Math.random() < .13) this.bu.crown(p.x + sgn() * .7, p.y - .05, p.z + sgn() * .7, rr(.7, 1.3), rr(.6, .9), .8 * pr); if (Math.random() < .5) this.de.mark(D.RIPPLE, p.x + sgn() * 1.8, p.y, p.z + sgn() * 1.8, rr(.4, .9), .4, 0, 0, 0, .6); }
      } else if (s.left < s.total && (s.next -= dt) <= 0) { s.next = rr(.12, .55); const n = 8 + Math.random() * 14; UPV.y = -.2; this.bu.sparks(p, UPV, ZERO, n, 4.5, .9, .7, 1.1); this.sp.add(T.FLASH, p.x, p.y, p.z, 0, 0, 0, .06, .26, .5, 4.5, 5.6, 7.5, 1, 0, 0, 1); this.bu.light(p, 0, 0xa8d4ff, 2.6, 9, .09); }
    }
  }
  /** Steam rising from manholes, picked once from the lanes of the two damp districts. */
  private steam(dt: number, cx: number, cz: number): void {
    if (!this.vents) { this.vents = []; const w = this.g.world; let seen = 0; for (const l of w.lanes ?? []) { const d = l.pts[0] && w.districtAt(l.pts[0].x, l.pts[0].z); if (d !== 'glasshouse' && d !== 'rustwater') continue; for (let i = 0; i < l.pts.length - 1; i++) { const a = l.pts[i], b = l.pts[i + 1]; seen += Math.hypot(b.x - a.x, b.z - a.z); if (seen > (d === 'glasshouse' ? 210 : 420) && this.vents.length < 96) { seen = 0; const nx = b.z - a.z, nz = a.x - b.x, k = 1.7 / (Math.hypot(nx, nz) || 1); this.vents.push({ x: a.x + nx * k, y: 0, z: a.z + nz * k, acc: 0, s: .7 + ((i * 7 + l.id * 13) % 10) * .06 }); } } } for (const e of this.vents) e.y = w.groundY(e.x, e.z); }
    for (const e of this.vents) { const d2 = (e.x - cx) ** 2 + (e.z - cz) ** 2; if (d2 > 9000) continue; e.acc += dt * 4.5 * this.budget; while (e.acc > 1) { e.acc--; const a = Math.random() * 6.283; this.sp.add(T.SMOKE, e.x + Math.cos(a) * .22, e.y + .15, e.z + Math.sin(a) * .22, sgn() * .25, rr(1.3, 2.2) * e.s, sgn() * .25, rr(2.6, 4.4), .42, rr(1.5, 2.3) * e.s, rr(.72, .9), rr(.73, .9), rr(.74, .91), .035 + .16 * this.g.sky.night, .35, -.05); /* thin: it rises out of the lane you drive in */ } }
  }
  /** Banks of low mist drifting through the street in fog; they catch every neon colour they pass. */
  private banks(dt: number, fog: number): void {
    if (fog < .3) return; this.bank += dt * 5.5 * smooth(.3, 1, fog) * this.budget; const c = this.g.gfx.camera, e = c.matrixWorld.elements; while (this.bank > 1) { this.bank--; const a = Math.atan2(-e[8], -e[10]) + sgn() * 1.0, r = rr(9, 46), x = c.position.x + Math.sin(a) * r, z = c.position.z + Math.cos(a) * r, s = rr(2.4, 4.6), lane = this.g.world.nearestLane({ x, y: c.position.y, z }, 16); if (lane && lane.dist < 2.3 + s * .8) continue; /* beside the road, never on it */ this.sp.add(T.SMOKE, x, this.g.world.groundY(x, z) + rr(.5, 1.7), z, sgn() * .5, .05, sgn() * .5, rr(3.5, 6), s, s * 1.5, .80, .82, .85, .22, .2, 0); }
  }
  /** Extra steam source, for scenery and set pieces that want one. */
  addVent(x: number, y: number, z: number, s = 1): void { (this.vents ??= []).push({ x, y, z, acc: 0, s }); }
}
const VEL = v(), ZERO = v(), UPV = v();
