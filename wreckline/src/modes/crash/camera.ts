/**
 * THE DIRECTOR: every picture of Crash Mode that is not plain driving. Guide shots from site data, the show after the first hit, and the
 * slow turn over the mess while the bill adds up.
 *
 * THE SHOW is one flight, hardly ever a cut: close behind the car at the first hit, then back and up as the pile-up grows. In the picture are
 * the player's wreck (always), what broke in the last seconds (note), set pieces until they lie still (piece, landed), the next car that
 * arrives (interest) and, less strongly, every wreck near by. frame.ts works out the distance; `scout` tries places all round, a few per
 * frame, and the picture swings to the one that sees most of it. Rules: never inside or behind a wall, never a fast turn while the player
 * steers, a cut only when the wreck cannot be seen any more. Something big that falls too far away gets a picture of its own until it lies.
 */
import type { PerspectiveCamera } from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Game } from '../../core/contracts';
import { Layer } from '../../core/contracts';
import type { V3, Vehicle } from '../../core/types';
import { clamp, damp, headingOf, lerp, rotate, smooth, wrapPi } from '../../core/math';
import { U } from '../../render/midnight';
import type { At, CrashSite } from '../../world/districts/data';
import { Dots, fit, hold, inside, place, type Rig } from './frame';
import { Veil } from './veil';

type Shot = CrashSite['shots'][number];
const ease = (t: number) => t * t * (3 - 2 * t), noise = (t: number, s: number) => Math.sin(t + s) * 0.5 + Math.sin(t * 2.3 + s * 1.7) * 0.3 + Math.sin(t * 4.1 + s * 2.9) * 0.2;
const v3 = (): V3 => ({ x: 0, y: 0, z: 0 }), rig = (): Rig => ({ r: 0, u: 0, d: NEAR });
const SOLID = Layer.WORLD | Layer.SETPIECE;
/** Metres. Things farther from the wreck than TOGETHER do not share a picture with it. NEAR is the first picture, FAR and WIDE the longest distances of the show and of the last look. */
const TOGETHER = 70, NEAR = 7.5, FAR = 52, WIDE = 54, /** ... the same for a set piece while it falls: that is worth a longer step back. */ APART = 88, FALL = 60;
/** The scout tries headings all round at three heights, and once from low down (under roofs), so many per frame. */
const TURNS = 16, TRIES = TURNS * 4, PER_FRAME = 4, LIFT = 0.27, LOW = 0.15;
interface Hot { x: number; y: number; z: number; w: number; t: number }
interface Piece { id: string; at: V3; t: number; /** Seconds since it landed, -1 = still falling. */ down: number; cols: RAPIER.Collider[]; /** Something that rolls on through the city: where it is now. */ roll: { pos: V3 } | null; /** Seconds out of the picture. */ out: number; /** Middle of its moving parts. */ mid: V3 }

export class Director {
  mode: 'off' | 'shot' | 'wreck' | 'orbit' = 'off'; /** Which way the picture looks, flat. */ yaw = 0;
  /** What the stick is read against: the picture, except that a held stick keeps its meaning when the picture jumps. */ get hand(): number { return this.yaw + this.grip; } private grip = 0;
  /** The picture has left the wreck, for something big that falls elsewhere. */ get away(): boolean { return !!this.far; }
  /** The last look at everything before the bill. */ all = false;
  private p = v3(); private look = v3(); private pitch = 0.34; private fov = 52; private free = 1; private trauma = 0; private t = 0; private snap = true;
  private shot: Shot | null = null; private shotT = 0; private around = v3(); /** The middle of the site. */ private heart = v3(); private o = v3(); private c = v3(); private d = v3(); private v = v3();
  /** Something worth having in the picture: the next car that will hit. */ interest: V3 | null = null; /** Extra drama right after the first hit, 1 to 0. */ punch = 0;
  private hot: Hot[] = []; private pieces: Piece[] = []; private far: Piece | null = null; private parts = new Map<string, RAPIER.Collider[]>(); private dots = new Dots(); private keys = Array.from({ length: 6 }, () => ({ x: 0, y: 0, z: 0, w: 0 }));
  private rig = rig(); private want = rig(); private trial = rig(); private age = 0; private grown = 0; private back = 0; private blind = 0; /** Seconds during which most of the fresh damage lay outside the picture. */ private away_ = 0; /** How much better the place is that the picture is turning to. */ private gain = 0; private cutAge = 9; private steering = false;
  private goal = 0; private lift = 0; private i = 0; private base = 0; private top = -1e9; private topYaw = 0; private topLift = 0;
  /** Knows the things without colliders. */ readonly veil: Veil;
  constructor(private g: Game) {
    this.veil = new Veil(g);
    const hit = (k: number, at: V3) => { if (this.mode === 'off') return; const d = Math.hypot(at.x - this.p.x, at.z - this.p.z), f = clamp(1.25 - d / 70, 0, 1); this.trauma = Math.min(1, this.trauma + k * f); };
    g.events.on('explosion', (e) => hit(clamp(e.radius / 22, 0.25, 0.8), e.pos)); g.events.on('setPieceLanded', (e) => hit(1, e.pos)); g.events.on('wreck', (e) => hit(0.1 + 0.08 * e.force, e.pos)); g.events.on('impact', (e) => { const me = e.a.kind === 'player' || e.b?.kind === 'player'; if (e.speed > 6) hit((me ? 0.5 : 0.16) * clamp(e.speed / 26, 0, 1), e.point); });
  }
  off(): void { if (this.mode === 'off') return; this.mode = 'off'; this.shot = this.far = null; this.trauma = 0; this.all = false; this.mirrors(0); this.pieces.length = this.hot.length = 0; if (this.g.playing) { this.g.camera.mode = 'chase'; this.g.camera.cut(); } }
  /** From high up the wet road mirrors next to nothing, but the mirror costs a quarter of the draw calls: off above 18 m, on again below 15 m. */
  private mirrors(up: number): void { const G = this.g.gfx as unknown as { quality?: string } | undefined, off = up > (this.dull ? 15 : 18); if (off || off !== this.dull) U.uReflOn.value = off || G?.quality === 'low' ? 0 : 1; this.dull = off; }
  private dull = false;
  private cut(): void { this.snap = true; this.cutAge = 0; this.g.camera.cut(); }
  /** One move of the guide. */
  play(s: Shot): void { this.mode = 'shot'; this.shot = s; this.shotT = 0; this.cut(); }
  /** The first hit: from here on the show, starting from where the driver was looking. */
  follow(heart: V3): void {
    Object.assign(this.heart, heart);
    const P = this.g.vehicles.player, f = Math.hypot(P.preVel.x, P.preVel.z) > 4 ? P.preVel : P.fwd; if (this.mode === 'wreck') return; this.yaw = this.goal = headingOf(f.x, f.z); this.pitch = 0.2; this.free = 1; this.fov = 58; this.extra = Math.max(0, P.def.half.z - 3) * 1.1; this.rig.d = NEAR + this.extra; this.rig.r = 0; this.rig.u = 1; this.lift = 0; this.i = 0;
    this.mode = 'wreck'; this.punch = 1; this.all = false; this.far = null; this.hot.length = this.pieces.length = 0; this.age = this.grown = this.back = this.blind = this.away_ = this.gain = this.grip = 0; this.held = 0; this.g.camera.cut(); this.cutAge = 0; this.snap = false;
  }
  /** The show is over: one wide look at all of it. */
  wide(centre: V3): void { if (this.mode !== 'wreck') return; const far = this.far; Object.assign(this.around, centre); this.all = true; this.far = null; this.back = 0; if (far) this.fresh(); }
  /** The bill is being added up: the same picture turns slowly round the mess. */
  orbit(centre: V3): void { const cold = this.mode !== 'wreck'; Object.assign(this.around, centre); this.mode = 'orbit'; this.all = true; this.far = null; if (cold) this.fresh(); }
  /** Something broke here and cost this many dollars, before the multiplier: the picture opens until it is in. */
  note(at: V3, dollars: number): void {
    if (this.mode !== 'wreck') return; const w = clamp(dollars / 60_000, 0, 4), H = this.hot; let old = 0; for (let i = 0; i < H.length; i++) { const h = H[i]; if (Math.hypot(h.x - at.x, h.z - at.z) < 5) { h.w = Math.min(4, h.w * Math.max(0, 1 - h.t / 3) + w); h.t = Math.min(h.t, 0.4); return; } if (h.t > H[old].t) old = i; }
    if (H.length >= 40) H.splice(old, 1); H.push({ x: at.x, y: at.y, z: at.z, w, t: 0 });
  }
  /** A set piece lets go: it stays in the picture until landed(), and a moment longer. */
  piece(id: string, at: V3): void {
    if (this.mode !== 'wreck' || this.pieces.some((q) => q.id === id)) return; const F = this.g.physics; let cols = this.parts.get(id); if (!cols) { cols = []; F.world.forEachCollider((c) => { const r = F.ref(c.handle); if (r?.kind === 'setpiece' && r.id === id) cols!.push(c); }); this.parts.set(id, cols); }
    const q: Piece = { id, at: { ...at }, t: 0, down: -1, cols, roll: null, out: 0, mid: { ...at } }, P = this.g.vehicles.player.pos; const s = (this.g.setpieces as unknown as { find?(id: string): { state?: { pos?: V3; s?: number } } | undefined }).find?.(id)?.state; if (s?.pos && s.s !== undefined) q.roll = (this.g.setpieces as unknown as { find(id: string): { state: { pos: V3 } } }).find(id).state; this.pieces.push(q); if (Math.hypot(at.x - P.x, at.z - P.z) > APART && !this.all) this.leave(q);
  }
  landed(id: string, at: V3): void { const q = this.pieces.find((x) => x.id === id); if (!q) return; q.down = 0; Object.assign(q.at, at); }
  /** A wheel that rolls through half the city is not waited for: it counts as down when it has been seen rolling for a while. */
  overdue(): { id: string; at: V3 } | null { for (const q of this.pieces) if (q.roll && q.down < 0 && q.t > 3) return q; return null; }
  /** Is a set piece still coming down? */
  get falling(): boolean { return this.pieces.some((q) => q.down < 0); }
  private leave(q: Piece | null): void { this.far = q; this.fresh(); }
  /** Cut to the best place there is for what the picture belongs to now. */
  private fresh(): void { this.i = 0; this.rig.d = 40; this.gather(this.home(1)); this.sweep(true); this.yaw = this.goal; this.cut(); }
  /** Step back quickly, to see everything fly. */
  recoil(): void { this.punch = 0; this.back = 1.5; }

  private q = v3();
  /** Share of the picture that something near stands in front of, 0..1: a few rays of L metres all over it; streets and squares do not count, roofs do. One ray to the middle does not see the edge of a house or a sign. */
  private cover(c: V3, yaw: number, pitch: number, L: number): number {
    const q = this.q, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), t = this.tan; let n = 0; for (let k = 0; k < 8; k++) {
      const a = ((k & 3) - 1.5) * 0.58 * t * this.aspect, b = (k < 4 ? -0.62 : 0.3) * t; q.x = -sy * cp + cy * a - sy * sp * b; q.y = -sp + cp * b; q.z = -cy * cp - sy * a - cy * sp * b; const l = Math.hypot(q.x, q.y, q.z); q.x /= l; q.y /= l; q.z /= l;
      const h = this.g.physics.ray(c, q, L, SOLID); if ((h && (Math.abs(h.normal.y) < 0.75 || h.point.y > this.g.world.groundY(h.point.x, h.point.z) + 2.4)) || this.veil.ray(c, q.x, q.y, q.z, L) >= 0) n++;
    } return n / 8;
  }

  // ---------------------------------------------------------------- what is in the picture
  /** The thing the picture belongs to: the wreck, a set piece that falls elsewhere, or the middle of the mess at the end. */
  private home(alpha: number): V3 {
    const o = this.o, v = this.g.vehicles.player; if (this.far) { Object.assign(o, this.far.at); o.y += 3; } else if (this.all) { Object.assign(o, this.around); o.y += 1; } else { o.x = lerp(v.prevPos.x, v.pos.x, alpha); o.y = lerp(v.prevPos.y, v.pos.y, alpha) + 1; o.z = lerp(v.prevPos.z, v.pos.z, alpha); } return o;
  }
  private put(o: V3, x: number, y: number, z: number, w: number, key = 0, reach = TOGETHER): void {
    const d = Math.hypot(x - o.x, z - o.z); if (d > reach) w *= clamp(1 - (d - reach) / 14, 0, 1); this.dots.add(o, x, y, z, w); if (!(key *= w)) return; let low = this.keys[0]; for (const k of this.keys) { if (k.w > 0 && Math.hypot(k.x - x, k.z - z) < 4) { k.w = Math.max(k.w, key); return; } if (k.w < low.w) low = k; } if (key > low.w) { low.x = x; low.y = y; low.z = z; low.w = key; }
  }
  private gather(o: V3): void {
    const me = this.g.vehicles.player, near = smooth(0.5, 2.6, this.age), M = me.pos, lean = this.falling ? 0.45 : 1; /* while something big falls, everything else counts less */ this.dots.clear(); for (const k of this.keys) k.w = 0;
    for (const q of this.pieces) { const w = q.down < 0 ? 1 : this.all ? 0.8 : clamp(1.9 - q.down / 1.1, 0, 1); if (!w || (this.far && q !== this.far)) continue; if (q.roll) { q.at.x = q.roll.pos.x; q.at.z = q.roll.pos.z; for (const s of [-13, 13]) this.put(o, q.at.x + s, q.at.y + 13, q.at.z + s, w, 1, APART); } this.put(o, q.at.x, q.at.y + 2, q.at.z, w, 2, APART); if (q.down < 0) { this.sum.x = this.sum.z = this.sumN = 0; for (const c of q.cols) this.ends(o, c, q.at.y); if (this.sumN) { q.mid.x = this.sum.x / this.sumN; q.mid.z = this.sum.z / this.sumN; } } }
    for (const h of this.hot) this.put(o, h.x, h.y + 1, h.z, clamp(1.9 - h.t / 1.4, 0, 1) * clamp(h.w * 3, 0, 1), 0.5 + h.w * 0.3);
    let n = 0; for (const v of this.g.vehicles.list) if (v.wrecked && v !== me) { const d = Math.hypot(v.pos.x - o.x, v.pos.z - o.z); if (d < 40) n++; if (this.all) { this.put(o, v.pos.x, v.pos.y + 1, v.pos.z, clamp(2 - d / 26, 0, 1), d < 30 ? 0.6 : 0); } else this.put(o, v.pos.x, v.pos.y + 1, v.pos.z, 0.5 * near * lean * clamp(1.6 - d / 32, 0, 1)); } else if (v.kind === 'traffic' && !this.all) this.put(o, v.pos.x, v.pos.y + 1, v.pos.z, 0.45 * near * lean * clamp(1.7 - Math.min(Math.hypot(v.pos.x - o.x, v.pos.z - o.z) / 20, Math.hypot(v.pos.x - this.heart.x, v.pos.z - this.heart.z) / 24), 0, 1)); this.grown = n;
    if (this.all) { if (Math.hypot(M.x - o.x, M.z - o.z) < 52) this.put(o, M.x, M.y + 1, M.z, 1, 1); return; } if (this.far) return;
    const i = this.interest; if (i) this.put(o, i.x, i.y + 1, i.z, 0.75 * near, 0.6); this.put(o, M.x + me.vel.x * 0.45, M.y + 1, M.z + me.vel.z * 0.45, 0.8);
  }
  private sum = v3(); private sumN = 0;
  /** Both ends of a falling beam, or the middle of anything else. Tall things count up to a third of a house: their feet matter more than their tops. */
  private ends(o: V3, c: RAPIER.Collider, floor: number): void {
    const b = c.parent(); if (!c.isEnabled() || (b && !b.isEnabled())) return; const p = c.translation(); if (b && !b.isFixed()) { this.sum.x += p.x; this.sum.z += p.z; this.sumN++; } const h = (c.shape as { halfExtents?: V3 }).halfExtents, top = floor + 15; if (!h || Math.max(h.x, h.y, h.z) < 4) { this.put(o, p.x, Math.min(top, p.y), p.z, 1, 0, APART); return; }
    const q = this.q; q.x = q.y = q.z = 0; if (h.x > h.y && h.x > h.z) q.x = h.x; else if (h.y > h.z) q.y = h.y; else q.z = h.z; rotate(this.v, c.rotation(), q); for (const s of [-0.9, 0.9]) this.put(o, p.x + this.v.x * s, clamp(p.y + this.v.y * s, floor, top), p.z + this.v.z * s, 1, 0.8, APART);
  }
  private get tan(): number { return Math.tan((this.fov * this.squash * Math.PI) / 360); } private get aspect(): number { return (this.g.gfx.camera as PerspectiveCamera).aspect || 2; } private get squash(): number { return this.aspect > 1.9 ? 0.94 : 1; }
  /** The shortest distance that is allowed now: it grows with the seconds and with the wrecks. */
  private get least(): number { return this.all ? 36 : this.far ? 26 : Math.max(this.back > 0 ? 34 : 0, NEAR + this.extra + 7.5 * smooth(0.1, 1.6, this.age) + Math.min(15, this.grown * 0.6)); }
  private get most(): number { return this.all ? WIDE : this.far || this.falling ? FALL : FAR; }
  /** Looking down a little more from farther away. */
  private tilt(d: number, lift: number): number { return lift < 0 || this.under ? LOW : Math.min(1.25, 0.24 + 0.32 * smooth(7, 38, d) + (this.all ? 0.05 : 0) + lift); }

  // ---------------------------------------------------------------- where to stand
  private line(a: V3, x: number, y: number, z: number, short: number, layers: number): number { const d = this.d; d.x = x - a.x; d.y = y - a.y; d.z = z - a.z; const l = Math.hypot(d.x, d.y, d.z); if (l < short + 0.5) return 0; d.x /= l; d.y /= l; d.z /= l; const h = this.g.physics.ray(a, d, l - short, layers); return h ? l - h.dist : 0; }
  /** Can this place see that one? 1 = yes, 0.5 = past something that is only there for a while, 0 = no. */
  private sees(c: V3, x: number, y: number, z: number): number { if (this.line(c, x, y, z, 2.2, Layer.WORLD)) return 0; const l = Math.hypot(x - c.x, y - c.y, z - c.z); if (l > 4 && this.veil.ray(c, (x - c.x) / l, (y - c.y) / l, (z - c.z) / l, l - 2.6) >= 0) return 0; return this.line(c, x, y, z, 2.6, Layer.SETPIECE) ? 0.5 : 1; }
  /** How good a place is. 5.5 = close, sees the wreck and everything that matters, hardly any turn. */
  private view(o: V3, yaw: number, lift: number): number {
    const d0 = this.rig.d, q = fit(o, this.dots, yaw, this.tilt(d0, lift), this.tan, this.aspect, this.least, this.most, this.trial), c = place(o, yaw, this.tilt(q.d, lift), q, this.c), M = this.g.vehicles.player.pos, out = this.far || (this.all && Math.hypot(M.x - o.x, M.z - o.z) > 52);
    let s = 0, me = 1; if (!this.under && c.y < this.g.world.groundY(c.x, c.z) + 1.4 && c.y > this.g.world.groundY(c.x, c.z) - 6) s -= 2; if (this.veil.inside(c)) s -= 3; if (!out) { me = this.sees(c, M.x, M.y + 1, M.z); s += 3.6 * me; } else s += 3.6;
    let w = 0, k = 0; for (const e of this.keys) if (e.w > 0.05) { w += e.w; k += e.w * (me && inside(o, yaw, this.tilt(d0, lift), q, this.tan, this.aspect, e.x, e.y, e.z) ? this.sees(c, e.x, e.y + 0.6, e.z) : 0); } s += 2.5 * (w ? k / w : 1); if (me) s -= this.cover(c, yaw, this.tilt(q.d, lift), clamp(q.d * 0.72, 5, 38)) * 3.6; for (const v of this.g.vehicles.list) if (Math.abs(v.pos.x - c.x) < 9 && Math.abs(v.pos.z - c.z) < 9 && Math.abs(v.pos.y - c.y) < 9) s -= 0.8;
    return s - q.d / 40 - Math.abs(wrapPi(yaw - this.yaw)) * (this.steering ? 0.5 : 0.24) - (lift < 0 ? 0.9 : lift * 1.1);
  }
  /** Try some more places; after a full round the picture heads for the best one, if it is clearly better than the one it has. */
  private sweep(now = false): void {
    const o = this.o; for (let k = now ? TRIES : this.blind > 0.03 ? PER_FRAME * 4 : PER_FRAME; k > 0; k--) {
      if (this.i === 0) { this.top = -1e9; this.base = this.goal; } const h = Math.floor(this.i / TURNS), yaw = this.base + ((this.i % TURNS) / TURNS) * Math.PI * 2, lift = h === 3 ? -1 : h * LIFT, s = this.view(o, yaw, lift); if (s > this.top) { this.top = s; this.topYaw = yaw; this.topLift = lift; }
      if (++this.i < TRIES) continue; this.i = 0; const was = this.view(o, this.goal, this.lift); if (now || this.top > was + (this.mode === 'orbit' ? 2 : this.steering ? 0.9 : 0.5)) { this.goal = wrapPi(this.topYaw); this.lift = this.topLift; this.gain = this.top - was; }
    }
  }

  update(realDt: number, dt: number, alpha: number, steering: boolean): void {
    const cam = this.g.gfx?.camera as PerspectiveCamera | undefined; if (this.mode === 'off' || !cam) return; this.g.camera.mode = 'free'; this.t += realDt; const snap = this.snap; this.snap = false; this.g.gfx.post.wreck = 0;
    const cdt = Math.min(0.05, lerp(dt, realDt, 0.5)); let fov = 50, roll = 0;
    if (this.mode === 'shot' && this.shot) {
      const s = this.shot; this.shotT = Math.min(1, this.shotT + realDt / s.seconds); const k = ease(clamp(this.shotT * 0.9 + 0.05, 0, 1)), L = s.lookTo ?? s.look, y = (a: At & { y: number }) => a.y;
      this.p.x = lerp(s.from.x, s.to.x, k); this.p.y = lerp(y(s.from), y(s.to), k); this.p.z = lerp(s.from.z, s.to.z, k); this.look.x = lerp(s.look.x, L.x, k); this.look.y = lerp(s.look.y, L.y, k); this.look.z = lerp(s.look.z, L.z, k); fov = 46; this.fov = fov; roll = Math.sin(this.shotT * 3) * 0.012;
    } else { this.show(cdt, dt, realDt, alpha, steering, snap); fov = this.mode === 'orbit' ? 48 : 52 + this.punch * 8; }
    this.fov = snap ? fov : damp(this.fov, fov, 4, realDt);
    // out of the ground
    const gy = this.g.world.groundY(this.p.x, this.p.z); if (!this.under && this.p.y < gy + 0.9 && this.p.y > gy - 5) this.p.y = gy + 0.9;
    this.mirrors(this.mode === 'shot' ? 0 : this.p.y - gy); cam.position.set(this.p.x, this.p.y, this.p.z); cam.up.set(0, 1, 0); cam.lookAt(this.look.x, this.look.y, this.look.z);
    this.trauma = Math.max(0, this.trauma - realDt * 1.5); const q = this.trauma * this.trauma * this.g.settings.v.shake, T = this.t * 22;
    if (q > 0.0005) { cam.position.x += noise(T, 1) * q * 0.35; cam.position.y += noise(T, 5) * q * 0.3; cam.position.z += noise(T, 9) * q * 0.35; cam.rotateX(noise(T, 13) * q * 0.03); cam.rotateY(noise(T, 17) * q * 0.03); roll += noise(T, 21) * q * 0.05; } if (roll) cam.rotateZ(roll);
    const f = this.fov * (cam.aspect > 1.9 ? 0.94 : 1); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  private show(cdt: number, dt: number, realDt: number, alpha: number, steering: boolean, snap: boolean): void {
    this.steering = steering; this.age += realDt; this.cutAge += realDt; this.punch = Math.max(0, this.punch - realDt * 0.8); this.back = Math.max(0, this.back - realDt); if (!steering) this.grip = 0;
    for (let i = this.hot.length - 1; i >= 0; i--) if ((this.hot[i].t += cdt) > 2.7) this.hot.splice(i, 1);
    for (let i = this.pieces.length - 1; i >= 0; i--) { const q = this.pieces[i]; q.t += dt; if (q.down >= 0) q.down += dt; else if (q.t > 6) q.down = 0; q.out = q.down < 0 && q.t > 0.4 && !this.far && !this.all && !inside(this.was, this.yaw, this.pitch, this.rig, this.tan * 0.9, this.aspect, (q.roll ? q.at : q.mid).x, q.at.y + 4, (q.roll ? q.at : q.mid).z) ? q.out + realDt : 0; if (q.down > 2.2 && !this.all) this.pieces.splice(i, 1); }
    const F = this.far; if (F && (F.down > 0.7 || !this.pieces.includes(F))) { this.leave(null); snap = true; this.snap = false; }
    else if (!F) for (const q of this.pieces) if (q.out > 0.5) { this.leave(q); snap = true; this.snap = false; break; }
    // the picture may change hands (the wreck, the middle of it all): the camera itself does not jump
    const o = this.home(alpha), h = this.was; if (!snap && this.held !== this.kind) { const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), x = h.x - o.x, y = h.y - o.y, z = h.z - o.z, q = this.rig; q.r += x * cy - z * sy; q.u += -x * sy * sp + y * cp - z * cy * sp; q.d -= -x * sy * cp - y * sp - z * cy * cp; } this.held = this.kind; Object.assign(h, o);
    this.under = !this.far && !this.all && o.y - 1 < this.g.world.groundY(o.x, o.z) - 1; this.gather(o); if (this.age > 0.35) this.sweep(); if (this.all) this.turn(o, realDt);
    // turn, gently; a hidden wreck is a reason to hurry, or to cut
    let e = wrapPi(this.goal - this.yaw), rate = (steering ? 0.4 : 0.6) + clamp(this.gain - 0.6, 0, 1.4) * (steering ? 0.2 : 0.4); if (this.blind > 0.08) rate = 1.9; if (this.punch > 0.55) rate = 0;
    if (snap) { this.yaw = this.goal; e = 0; } this.yaw = wrapPi(this.yaw + clamp(e * 1.8, -rate, rate) * cdt);
    const tan = this.tan, W = this.want, R = this.rig, pitch = this.tilt(R.d, this.lift); fit(o, this.dots, this.yaw, this.pitch, tan, this.aspect, this.least, this.most, W); if (this.all) W.d = Math.min(WIDE + 8, Math.max(W.d, R.d + 1.5)); // the last look only ever opens
    if (snap) { Object.assign(R, W); this.pitch = this.tilt(W.d, this.lift); this.free = 1; } else {
      this.pitch = damp(this.pitch, pitch, this.blind > 0.08 ? 6 : 2.2, cdt); const out = W.d > R.d, k = 1 - Math.exp(-(out ? (this.back > 0.6 ? 5 : this.all ? 1.7 : 2.3) : 0.7) * cdt), m = 1 - Math.exp(-2.6 * cdt); R.d += (W.d - R.d) * k; R.r += (W.r - R.r) * m; R.u += (W.u - R.u) * m;
    }
    if (!this.far && !this.all) hold(R, tan, this.aspect); place(o, this.yaw, this.pitch, R, this.p);
    // something right in front of the lens: come forward past it at once, go back slowly. A roof or a sign farther off may hide the wreck for a moment, the arrow over it does not go away
    const p = this.p, L = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) || 1, shut = this.veil.inside(p) || this.cover(p, this.yaw, this.pitch, 9) >= 0.45; let wall = 1; if (shut || this.free < 0.99) { const back = this.line(o, p.x, p.y, p.z, -0.8, Layer.WORLD); if (back) wall = clamp((L - back - 1) / L, Math.min(1, 5.5 / L), 1); else if (shut) wall = Math.min(1, Math.max(0.6, 8 / L)); }
    this.free = snap || wall < this.free ? wall : damp(this.free, wall, 1.6, realDt); const k = Math.min(this.free, wall); if (k < 1) { p.x = o.x + (p.x - o.x) * k; p.y = o.y + (p.y - o.y) * k; p.z = o.z + (p.z - o.z) * k; }
    const cp = Math.cos(this.pitch); this.look.x = p.x - Math.sin(this.yaw) * cp * 10; this.look.y = p.y - Math.sin(this.pitch) * 10; this.look.z = p.z - Math.cos(this.yaw) * cp * 10;
    // still nothing to see? Then somewhere else, at once, if there is such a place
    const lost = this.age < 0.6 ? 0 : k * L < Math.min(11, L * 0.7) ? (this.all ? 1 : 2) : !this.far && !this.all && !this.sees(p, o.x, o.y, o.z) ? 1 : 0; if (lost && !this.blind) this.i = 0; this.blind = lost ? this.blind + realDt * lost : Math.max(0, this.blind - realDt * 2);
    // dear things break behind the camera: turn round with a cut, not with a long swing
    let miss = 0, have = 0; for (const x of this.hot) if (x.t < 1.8) { if (inside(o, this.yaw, this.pitch, R, tan, this.aspect, x.x, x.y + 1, x.z)) have += x.w; else miss += x.w; } this.away_ = !this.far && !this.all && miss > have * 1.4 + (steering ? 3 : 1.5) ? this.away_ + realDt : 0;
    if (this.away_ > 0.3 && this.cutAge > 2.4) { this.away_ = 0; const goal = this.goal, lift = this.lift, now = this.view(o, this.yaw, lift); this.i = 0; this.sweep(true); if (this.top < now + 1 || Math.abs(wrapPi(this.goal - this.yaw)) < 0.6) { this.goal = goal; this.lift = lift; } else { if (steering) this.grip = wrapPi(this.hand - this.goal); this.yaw = this.goal; this.cut(); return; } }
    if (this.blind > 0.3 && this.cutAge > (lost > 1 ? 1.2 : 2.4)) { this.blind = 0; const goal = this.goal, lift = this.lift; this.i = 0; this.sweep(true); if (this.top < this.view(o, this.yaw, lift) + 0.3 && lost < 2) { this.goal = goal; this.lift = lift; } else if (Math.abs(wrapPi(this.goal - this.yaw)) > 0.4 || k < 0.7) { if (steering) this.grip = wrapPi(this.hand - this.goal); this.yaw = this.goal; this.cut(); } }
  }
  /** The slow turn at the end, away from walls: it goes the other way when the next few metres are not free, and stops between two of them. */
  private turn(o: V3, realDt: number): void {
    if ((this.probe -= realDt) <= 0) { this.probe = 0.25; const free = (s: number): boolean => { const y = this.yaw + s * 0.3, c = place(o, y, this.pitch, this.rig, this.c); return !this.veil.inside(c) && !this.line(o, c.x, c.y, c.z, -1.5, Layer.WORLD) && this.cover(c, y, this.pitch, 10) < 0.3; }; if (!this.spin || !free(this.spin)) { const other = this.spin ? -this.spin : 1; this.spin = free(other) ? other : this.spin ? 0 : free(-other) ? -other : 0; } }
    this.goal = wrapPi(this.goal + this.spin * realDt * 0.1);
  }
  /** Metres farther back for a bus or a tanker. */ private extra = 0; private probe = 0; private spin = 1; /** The wreck is below a pier or a deck: stay down there with it. */ private under = false;
  private was = v3(); private held = 0; private get kind(): number { return this.far ? 2 : this.all ? 1 : 0; }
}
