/**
 * Three maps from one set of streets (g.world.lanes):
 *   CourseMap  the whole race area, north up, every checkpoint and every racer with a place number
 *   MiniMap    round street map that turns with you
 *   BigMap     the whole bay on the full screen, with pan and zoom
 * Every kind of mark has its own shape, so colour is never the only signal. Streets are baked once and only copied per frame.
 */
import { budget } from '../../core/tier';
import type { CheckpointView, Game, IWorld, RivalInfo } from '../../core/contracts';
import type { Lane, V3 } from '../../core/types';
import { DISTRICT, GILT, NIGHT, pal, palVersion, rgba } from '../palette';
import { Surface, TAU } from './canvas';
import { hex, title } from '../dom';
import { font } from '../fonts';
import { openSea } from '../../world/horizon';
import type { Terrain } from '../../world/terrain';
import { WILDS } from '../../world/districts/wilds-road';
import { dirtLanes, hidden, landmarks, starts, trucks, type Hidden, type Seen, type SiteCard } from '../places';
import type { Collectible } from '../../tasks/collect';

/** Which kinds of marks are on. One choice for the big map and the round one, kept until it is changed again. */
export const filters = { start: true, site: true, landmark: true, piece: true, hidden: true, rival: true };
try { Object.assign(filters, JSON.parse(localStorage.getItem('wl.mapmarks') ?? '{}')); } catch { /* private mode, tests */ }
export function keepFilters(): void { try { localStorage.setItem('wl.mapmarks', JSON.stringify(filters)); } catch { /* not stored */ } }

export interface MapLook { wide: number; /** Quiet streets under busy marks. */ calm?: boolean }
/** The dark edge round every mark, the glass under the maps, the ground of the big one. */ const INK = NIGHT, GLASS = 'rgba(12,14,18,.76)';

/** Draw all lanes with the context already in world space (1 unit = 1 m, z down). Plain light lines on dark ground, like a good satnav: big roads are lighter and a little wider. */
export function streets(x: CanvasRenderingContext2D, w: IWorld, scale: number, look: MapLook): void {
  const road = new Map(w.roads.map((r) => [r.id, r])), big: Lane[] = [], small: Lane[] = []; x.lineCap = 'round'; x.lineJoin = 'round'; for (const l of w.lanes) (/write-off|motorway|highway/i.test(road.get(l.road)?.name ?? '') ? big : small).push(l);
  const trace = (ls: Lane[]) => { x.beginPath(); for (const l of ls) { x.moveTo(l.pts[0].x, l.pts[0].z); for (let i = 1; i < l.pts.length; i++) x.lineTo(l.pts[i].x, l.pts[i].z); } }, px = 1 / scale;
  trace(small); x.strokeStyle = look.calm ? '#565e6a' : '#677080'; x.lineWidth = look.wide; x.stroke(); trace(big); x.strokeStyle = look.calm ? '#6c7482' : '#8b94a3'; x.lineWidth = look.wide * 1.12; x.stroke();
  // dirt tracks across the country: a dashed line, because they are not streets
  const wild = ((w as unknown as { skyway?: { lanes: Lane[] } }).skyway?.lanes ?? []).filter((l) => l.road.startsWith('wild-')); if (wild.length) { trace(wild); x.setLineDash([14, 11]); x.strokeStyle = '#8a7a63'; x.globalAlpha = 0.85; x.lineWidth = Math.max(4, px * 1.5); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; }
}

// ------------------------------------------------------------------ marks
/** A find on the map: seen from the road once, or all of a district after ten of them (tasks/hunt.ts). */
const shown = (g: Game, seen: Seen | null, h: Hidden): boolean => !!seen?.has(h.id) || !!(g.tasks as unknown as { collect?: { hunt?: { shows(c: Collectible): boolean } } }).collect?.hunt?.shows(h as Collectible);
/** The sign of its own that a find gets once it is yours. */
const emblem = (h: Hidden): MarkKind => ((h as { secret?: boolean }).secret ? 'key' : h.kind);
/** rival = arrow, set piece = diamond, job = ring with a dot, start line = flag, crash site = burst in a triangle, landmark = pin. A find that is still open = ? in a disc; found: a broken board, an open gate, a leap over a ramp, a key. */
export type MarkKind = 'ask' | 'billboard' | 'gate' | 'jump' | 'key' | 'pin' | 'rival' | 'piece' | 'breaker' | 'target' | 'start' | 'site' | 'hidden' | 'got' | 'mark';
export function mark(x: CanvasRenderingContext2D, k: MarkKind, px: number, py: number, r: number, color: string, turn = 0, pulse = 0): void {
  x.save(); x.translate(px, py); x.lineJoin = 'round';
  if (k === 'ask') { x.beginPath(); x.arc(0, 0, r * 1.5, 0, TAU); x.fillStyle = INK; x.fill(); x.lineWidth = r * 0.25; x.strokeStyle = color; x.stroke(); x.fillStyle = color; x.font = font('w', 700, r * 2.1); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 0, r * 0.12); }
  else if (k === 'billboard' || k === 'gate' || k === 'jump' || k === 'key') {   // lines on a dark edge, one shape each
    const L = new Path2D(); if (k === 'billboard') { L.moveTo(-r * 1.3, -r); L.lineTo(-r * 0.1, -r); L.lineTo(-r * 0.5, 0); L.lineTo(-r * 1.3, 0); L.closePath(); L.moveTo(r * 0.45, -r * 1.05); L.lineTo(r * 1.3, -r); L.lineTo(r * 1.3, 0); L.lineTo(r * 0.1, 0); L.closePath(); L.moveTo(0, r * 0.2); L.lineTo(0, r * 1.2); }
    else if (k === 'gate') { L.moveTo(-r * 1.1, r); L.lineTo(-r * 1.1, -r); L.moveTo(r * 1.1, r); L.lineTo(r * 1.1, -r); L.moveTo(-r * 1.1, -r * 0.6); L.lineTo(-r * 0.3, 0); L.lineTo(-r * 0.3, r); L.moveTo(r * 1.1, -r * 0.6); L.lineTo(r * 0.3, 0); L.lineTo(r * 0.3, r); }
    else if (k === 'jump') { L.moveTo(-r * 1.3, r); L.lineTo(r * 0.1, r); L.lineTo(r * 0.1, r * 0.2); L.closePath(); L.moveTo(-r * 0.6, -r * 0.1); L.quadraticCurveTo(r * 0.5, -r * 1.6, r * 1.3, r * 0.1); }
    else { L.arc(-r * 0.6, 0, r * 0.6, 0, TAU); L.moveTo(0, 0); L.lineTo(r * 1.4, 0); L.lineTo(r * 1.4, r * 0.7); L.moveTo(r * 0.8, 0); L.lineTo(r * 0.8, r * 0.55); }
    x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = r * 1.15; x.stroke(L); x.strokeStyle = color; x.lineWidth = r * 0.42; x.stroke(L);
  } else if (k === 'pin') { const t = () => { x.beginPath(); x.arc(0, -r * 0.7, r, Math.PI * 0.82, Math.PI * 0.18); x.lineTo(0, r * 1.2); x.closePath(); }; t(); x.strokeStyle = INK; x.lineWidth = r * 0.8; x.stroke(); x.fillStyle = color; x.fill(); x.beginPath(); x.arc(0, -r * 0.7, r * 0.38, 0, TAU); x.fillStyle = INK; x.fill(); }
  else if (k === 'rival') { x.rotate(turn); x.beginPath(); x.moveTo(0, -r * 1.25); x.lineTo(r, r); x.lineTo(0, r * 0.45); x.lineTo(-r, r); x.closePath(); x.lineWidth = r * 0.7; x.strokeStyle = INK; x.stroke(); x.fillStyle = color; x.fill(); }
  else if (k === 'piece' || k === 'breaker') {
    const s = r * (k === 'breaker' ? 1.35 : 1) * 0.75; x.rotate(Math.PI / 4); x.lineWidth = r * 0.8; x.strokeStyle = INK; x.strokeRect(-s, -s, s * 2, s * 2); x.fillStyle = color; x.fillRect(-s, -s, s * 2, s * 2); if (k === 'breaker') { x.fillStyle = '#fff'; x.fillRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8); }
  } else if (k === 'target') {
    x.beginPath(); x.arc(0, 0, r * (1.3 + pulse * 0.9), 0, TAU); x.strokeStyle = rgba(color, 0.75 - pulse * 0.6); x.lineWidth = r * 0.45; x.stroke(); x.beginPath(); x.arc(0, 0, r * 0.75, 0, TAU); x.lineWidth = r * 0.6; x.strokeStyle = INK; x.stroke(); x.fillStyle = color; x.fill();
  } else if (k === 'start') {
    const a = -r * 0.7, b = -r * 1.5, w = r * 1.9, h = r * 1.35; x.strokeStyle = INK; x.lineWidth = r * 0.9; x.strokeRect(a, b, w, h); x.beginPath(); x.moveTo(a, b); x.lineTo(a, r * 1.1); x.stroke(); x.fillStyle = '#fff'; x.fillRect(a, b, w, h);
    x.fillStyle = color; x.fillRect(a, b, w / 2, h / 2); x.fillRect(a + w / 2, b + h / 2, w / 2, h / 2); x.strokeStyle = '#fff'; x.lineWidth = r * 0.35; x.beginPath(); x.moveTo(a, b); x.lineTo(a, r * 1.1); x.stroke();
  } else if (k === 'site') {
    const t = () => { x.beginPath(); x.moveTo(0, -r * 1.35); x.lineTo(r * 1.35, r); x.lineTo(-r * 1.35, r); x.closePath(); }; t(); x.strokeStyle = INK; x.lineWidth = r * 0.9; x.stroke(); x.fillStyle = color; x.fill(); x.strokeStyle = color; x.lineWidth = r * 0.3; x.stroke();
    x.fillStyle = INK; x.fillRect(-r * 0.19, -r * 0.62, r * 0.38, r * 0.85); x.fillRect(-r * 0.19, r * 0.42, r * 0.38, r * 0.36);
  } else if (k === 'got') { x.strokeStyle = INK; x.lineWidth = r * 1.5; const t = () => { x.beginPath(); x.moveTo(-r, 0); x.lineTo(-r * 0.25, r * 0.75); x.lineTo(r, -r * 0.8); x.stroke(); }; t(); x.strokeStyle = color; x.lineWidth = r * 0.6; t(); }
  else { x.rotate(k === 'mark' ? 0 : 0.2); x.fillStyle = INK; x.fillRect(-r * 1.1, -r * 1.1, r * 2.2, r * 2.2); x.fillStyle = color; x.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4); }
  x.restore();
}
/** A racer: a disc with the place in it and a nose that shows the direction. */
function racer(x: CanvasRenderingContext2D, px: number, py: number, r: number, color: string, turn: number, place: number, you: boolean, font: string): void {
  x.save(); x.translate(px, py); x.rotate(turn); x.lineJoin = 'round'; x.beginPath(); x.arc(0, 0, r, deg(-28), deg(208)); x.lineTo(0, -r * 1.85); x.closePath();
  x.strokeStyle = INK; x.lineWidth = you ? 3 : 2.4; x.stroke(); x.fillStyle = color; x.fill(); x.rotate(-turn);
  if (place > 0) { x.fillStyle = INK; x.font = font; x.fillText(String(place), 0, r * 0.06); } x.restore();
}
const deg = (d: number) => (d * Math.PI) / 180;
export function you(x: CanvasRenderingContext2D, r: number): void {
  x.beginPath(); x.moveTo(0, -r * 1.35); x.lineTo(r, r); x.lineTo(0, r * 0.4); x.lineTo(-r, r); x.closePath(); x.lineJoin = 'round'; x.lineWidth = r * 0.6; x.strokeStyle = INK; x.stroke(); x.fillStyle = '#fff'; x.fill();
}
export const headingOf = (f: V3) => Math.atan2(f.x, -f.z); // 0 = up the map (-Z), clockwise
export const medalColor = (m: number) => [pal.heat, '#d09468', '#d5dbe4', GILT][m] ?? pal.heat;
/** Slow enough to be safe for everyone (under three flashes a second). */
const blink = (t: number) => (t * 4.6) % 2 < 1.2;

// ------------------------------------------------------------------ the race map
interface Dot { id: number; x: number; y: number; r: number; place: number; color: string; turn: number; you: boolean; out: boolean; /** A checkpoint among the cars: it keeps its place and they move over. */ gate: CheckpointView | null; /** Who moves over for whom: the lower one stays. */ rank: number }
/** From a place to a place: how many checkpoints are drawn besides the finish, how much closer the map may look, and the least it shows, metres. */ const SOON = 3, CLOSER = 2.4, VIEW = 420;
/** What of a sprint is worth drawing: the next three and the finish. Sixteen numbers in a box of three centimetres are a heap. */
export function soon(C: readonly CheckpointView[]): CheckpointView[] { const n = C.findIndex((c) => c.state === 'next'); return n < 0 ? C.slice(-1) : [...C.slice(n, n + SOON), ...(n + SOON < C.length ? C.slice(-1) : [])]; }
export class CourseMap {
  readonly s = new Surface('course-c'); private bake = new Surface(''); private w = 0; private h = 0; private key = ''; private k = 1; private tx = 0; private ty = 0; private t = 0; private wait = 0; private dots: Dot[] = []; private n = 0;
  /** How much closer it looks right now (1 = the whole race), and the middle of the picture in pixels of the whole one. Only sprints look closer. */ private z = 1; private mx = 0; private my = 0; private over = 1;
  resize(w: number, h: number): void { if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.key = ''; } }
  private prepare(g: Game, b: { minX: number; maxX: number; minZ: number; maxZ: number }): void {
    const W = this.w, H = this.h, m = 13 * (W / 150), o = this.over; this.s.fit(W, H); this.bake.fit(W * o, H * o); this.z = 1; this.mx = W / 2; this.my = H / 2; const x = this.bake.begin();
    this.k = Math.min((W - m * 2) / Math.max(60, b.maxX - b.minX), (H - m * 2) / Math.max(60, b.maxZ - b.minZ)); this.tx = W / 2 - ((b.minX + b.maxX) / 2) * this.k; this.ty = H / 2 - ((b.minZ + b.maxZ) / 2) * this.k;
    x.fillStyle = GLASS; x.fillRect(0, 0, W * o, H * o); const q = this.bake.k * o; x.setTransform(this.k * q, 0, 0, this.k * q, this.tx * q, this.ty * q); const far = this.k < 0.14; streets(x, g.world, this.k * q, { wide: Math.max(11, (far ? 1.1 : 2.6) / this.k / o), calm: true });   // a race across the whole city gets fine lines, so the marks stay on top
  }
  private dot(i: number): Dot { const d = (this.dots[i] ??= { id: 0, x: 0, y: 0, r: 0, place: 0, color: '', turn: 0, you: false, out: false, gate: null, rank: 3 }); d.gate = null; d.rank = 3; return d; }
  /** Sprints: the car, the next three places and the cars around in the picture, never less than some streets of it. Glides, never jumps. */
  private look(g: Game, S: readonly CheckpointView[], dt: number): void {
    const W = this.w, H = this.h, k = this.k, p = g.vehicles.player.pos; let x0 = p.x, x1 = p.x, y0 = p.z, y1 = p.z; for (let i = 0; i < Math.min(SOON, S.length); i++) { const q = S[i].pos; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.z); y1 = Math.max(y1, q.z); }
    const m = 22 * (W / 150), z = Math.min(CLOSER, Math.max(1, Math.min((W - m * 2) / (Math.max(VIEW, x1 - x0) * k), (H - m * 2) / (Math.max(VIEW * 0.6, y1 - y0) * k)))), f = Math.min(1, dt * 2.2); this.z += (z - this.z) * f;
    const hx = W / 2 / this.z, hy = H / 2 / this.z, X = Math.min(W - hx, Math.max(hx, ((x0 + x1) / 2) * k + this.tx)), Y = Math.min(H - hy, Math.max(hy, ((y0 + y1) / 2) * k + this.ty)); this.mx += (X - this.mx) * f; this.my += (Y - this.my) * f; this.mx = Math.min(W - hx, Math.max(hx, this.mx)); this.my = Math.min(H - hy, Math.max(hy, this.my));
  }

  update(g: Game, dt: number): void {
    const R = g.modes.view.race; this.t += dt; if (!R || !this.w || !g.world.lanes.length) return; if ((this.wait += dt) < 0.032) return; const gone = this.wait; this.wait = 0; const line = R.type === 'sprint' || R.type === 'duel';
    const b = R.bounds, key = `${Math.round(b.minX)} ${Math.round(b.maxX)} ${Math.round(b.minZ)} ${Math.round(b.maxZ)} ${g.world.lanes.length} ${palVersion} ${this.w} ${line}`; this.over = line ? 2 : 1; if (key !== this.key) { this.key = key; this.prepare(g, b); }
    const C = line ? soon(R.checkpoints) : R.checkpoints; if (line) this.look(g, C, gone); const x = this.s.begin(), W = this.w, H = this.h, u = W / 150, z = this.z, k = this.k * z, tx = W / 2 + (this.tx - this.mx) * z, ty = H / 2 + (this.ty - this.my) * z; x.drawImage(this.bake.c, W / 2 - this.mx * z, H / 2 - this.my * z, W * z, H * z); x.textAlign = 'center'; x.textBaseline = 'middle';
    // the way through the checkpoints, thin, so the order can be read at a glance. Any order has no line.
    if (R.type !== 'scramble' && C.length > 1) { x.beginPath(); C.forEach((c, i) => { const px = c.pos.x * k + tx, py = c.pos.z * k + ty; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); if (R.type === 'circuit') x.closePath(); x.strokeStyle = 'rgba(255,255,255,.42)'; x.lineWidth = 1; x.setLineDash([2.5, 3.5]); x.stroke(); x.setLineDash([]); }
    const way = g.modes.view.route; if (way && way.length > 1) { x.beginPath(); way.forEach((q, i) => (i ? x.lineTo(q.x * k + tx, q.z * k + ty) : x.moveTo(q.x * k + tx, q.z * k + ty))); x.lineJoin = 'round'; x.strokeStyle = pal.boost; x.lineWidth = 2 * u; x.stroke(); }   // only with route help
    const small = font('n', 700, 7.6 * u); let next: CheckpointView | null = null;
    for (let i = 0; i < C.length; i++) { const c = C[i]; if (line) continue; if (c.state === 'next') next = c; else this.gate(x, c, c.pos.x * k + tx, c.pos.z * k + ty, u, small, i === C.length - 1 && R.type !== 'scramble', R.type === 'scramble'); }
    if (next && !line) this.gate(x, next, next.pos.x * k + tx, next.pos.z * k + ty, u, small, false, R.type === 'scramble' && R.left > 1);
    for (const q of trucks(g)) { const on = (this.t * 2.2) % 1 < 0.6; x.beginPath(); x.arc(q.pos.x * k + tx, q.pos.z * k + ty, 3.6 * u, 0, TAU); x.lineWidth = 2; x.strokeStyle = INK; x.stroke(); x.fillStyle = on ? GILT : '#ffffff'; x.fill(); }
    // racers: leader first, so the ones in front lie on top; you last of all
    const L = g.rivals.list, S = g.modes.view.standings, p = g.vehicles.player; this.n = 0;
    for (const r of L) this.fill(r, S, k, tx, ty, u); const me = this.dot(this.n++); me.id = p.id; me.x = p.pos.x * k + tx; me.y = p.pos.z * k + ty; me.r = 7.6 * u; me.place = g.modes.view.place; me.color = '#ffffff'; me.turn = headingOf(p.fwd); me.you = true; me.rank = 0; me.out = p.wrecked;
    if (line) C.forEach((c, i) => { const d = this.dot(this.n++); d.id = -1 - i; d.x = c.pos.x * k + tx; d.y = c.pos.z * k + ty; d.r = 6.4 * u; d.gate = c; d.rank = i === 0 ? 1 : 2; d.you = d.out = false; d.place = 0; });
    this.spread(W, H); if (line) for (let i = this.n - 1; i >= 0; i--) { const d = this.dots[i], c = d.gate; if (c) this.gate(x, c, d.x, d.y, u, small, c.state !== 'next' && c === R.checkpoints[R.checkpoints.length - 1]); } const f1 = font('n', 750, 8.4 * u), f2 = font('n', 800, 11 * u);
    for (let pass = 9; pass >= 0; pass--) for (let i = 0; i < this.n; i++) { const d = this.dots[i]; if (d.gate) continue; if ((d.you ? 0 : Math.min(9, Math.max(1, d.place))) !== pass || (d.out && !blink(this.t))) continue; racer(x, d.x, d.y, d.r, d.color, d.turn, d.place, d.you, d.you ? f2 : f1); }
  }
  private fill(r: RivalInfo, S: Game['modes']['view']['standings'], k: number, tx: number, ty: number, u: number): void {
    const d = this.dot(this.n++); d.id = r.id; d.x = r.vehicle.pos.x * k + tx; d.y = r.vehicle.pos.z * k + ty; d.r = (this.k < 0.14 ? 5.2 : 5.6) * u; d.color = hex(r.color); d.turn = headingOf(r.vehicle.fwd); d.you = false; d.out = r.vehicle.wrecked; d.place = r.place; for (const s of S) if (s.id === r.id) { d.place = s.place; break; }
  }
  /** Checkpoints keep their place and cars move over. Cars that drive side by side are nudged apart, never by more than a few pixels, so every number stays readable. */
  private spread(W: number, H: number): void {
    const D = this.dots, n = this.n; for (let it = 0; it < 14; it++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = D[i], b = D[j]; let dx = b.x - a.x, dy = b.y - a.y; const want = (a.r + b.r) * 1.02; let l = Math.hypot(dx, dy); if (l >= want) continue; if (l < 0.5) { const q = (i * 2.4 + j) * 1.3; dx = Math.cos(q); dy = Math.sin(q); l = 1; }
      const m = (want - l) / l, wa = a.rank === b.rank ? 0.5 : a.rank < b.rank ? 0 : 1; a.x -= dx * m * wa; a.y -= dy * m * wa; b.x += dx * m * (1 - wa); b.y += dy * m * (1 - wa);
    }
    for (let i = 0; i < n; i++) { const d = D[i], m = d.r * 1.35; d.x = Math.min(W - m, Math.max(m, d.x)); d.y = Math.min(H - m, Math.max(m, d.y)); }
  }
  /** Any order: a diamond without a number. Numbers and discs are cars. The one on the sign is large and bright. */
  private place(x: CanvasRenderingContext2D, px: number, py: number, u: number, next: boolean): void {
    const r = (next ? 6.4 : 4) * u; if (next) { const q = (this.t * 1.1) % 1; x.beginPath(); x.arc(px, py, r * (1.2 + q), 0, TAU); x.strokeStyle = rgba(pal.boost, 0.9 * (1 - q)); x.lineWidth = 2; x.stroke(); }
    x.beginPath(); x.moveTo(px, py - r * 1.25); x.lineTo(px + r * 1.25, py); x.lineTo(px, py + r * 1.25); x.lineTo(px - r * 1.25, py); x.closePath(); x.lineJoin = 'round'; x.lineWidth = 3; x.strokeStyle = INK; x.stroke(); x.fillStyle = next ? pal.boost : '#aab1bd'; x.fill();
  }
  private gate(x: CanvasRenderingContext2D, c: CheckpointView, px: number, py: number, u: number, font: string, last = false, any = false): void {
    const st = last ? 'finish' : c.state; if (any && st !== 'done' && st !== 'finish') { this.place(x, px, py, u, st === 'next'); return; } const r = (st === 'next' ? 7 : st === 'after' || st === 'finish' ? 5.8 : st === 'done' ? 3.8 : 5.2) * u;
    if (st === 'done') { mark(x, 'got', px, py, r * 0.8, '#8b93a0'); return; }
    if (st === 'next') { const q = (this.t * 1.1) % 1; x.beginPath(); x.arc(px, py, r * (1.2 + q * 1.1), 0, TAU); x.strokeStyle = rgba(pal.boost, 0.9 * (1 - q)); x.lineWidth = 2; x.stroke(); }
    if (st === 'finish') { // chequered square, so it is never taken for a number
      x.fillStyle = INK; x.fillRect(px - r - 1.2, py - r - 1.2, r * 2 + 2.4, r * 2 + 2.4); const q = r / 1.5; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) & 1 ? '#3a404a' : '#fff'; x.fillRect(px - r + i * q, py - r + j * q, q, q); } return;
    }
    x.beginPath(); x.arc(px, py, r, 0, TAU); x.fillStyle = st === 'next' ? pal.boost : '#1c2027'; x.fill(); x.strokeStyle = st === 'next' ? INK : st === 'after' ? '#fff' : 'rgba(255,255,255,.55)'; x.lineWidth = 1.1; x.stroke();
    x.fillStyle = st === 'next' ? INK : '#fff'; x.font = font; x.fillText(String(c.n), px, py + u * 0.4);
  }
}

// ------------------------------------------------------------------ the street map
/** Round, heading-up map in the corner of the HUD. */
/** The sea, from the same 20 m cells the water sheet is made of (world.terrain.seaCells), with rounded shores and a light edge. Drawn once. */
let seaT: unknown = null, seaCells: Uint8Array | null = null, seaOf: unknown = null, seaPic: HTMLCanvasElement | null = null;
function sea(x: CanvasRenderingContext2D, w: IWorld): void {
  const T = (w as unknown as { terrain?: Terrain & { seaCells?: Uint8Array | null } }).terrain; if (!T) return; if (seaT !== T) { seaT = T; try { seaCells = T.seaCells ?? openSea(T); } catch { seaCells = null; } } const c = seaCells; if (!c) return; const n = Math.round(Math.sqrt(c.length)), M = 40, half = n * 10 + M * 20;   // M cells of open sea or land all round, so that the map has no edge
  if (seaOf !== c) {
    seaOf = c; const p = !budget.phone ? 6 : budget.light ? 2 : 4 /* 9 MB, 4 or 1. Even, or the rows of the sea meet in the middle of a dot */, C = (seaPic = document.createElement('canvas')); C.width = C.height = (n + M * 2) * p; const q = C.getContext('2d')!, at = (i: number, j: number) => c[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))] > 0; q.fillStyle = '#17242f'; const shores: Path2D[] = [];
    // open water in long strips, only the shore cell by cell, and a path of its own for every row: one path for all of it took the browser 4.5 seconds in the first picture of the first drive
    for (let j = -M; j < n + M; j++) {
      const F = new Path2D(), E = new Path2D(), Y = (j + M + 0.5) * p; let from: number | null = null, coast = false; const strip = (i: number) => { if (from !== null) q.fillRect((from + M + 0.5) * p, Y, (i - from) * p, p); from = null; };
      for (let i = -M; i < n + M; i++) {   // marching squares between the middles of the cells
        const v = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; if (v[0] && v[1] && v[2] && v[3]) { from ??= i; continue; } strip(i); if (!v[0] && !v[1] && !v[2] && !v[3]) continue; coast = true; const X = (i + M + 0.5) * p, K: [number, number][] = [[X, Y], [X + p, Y], [X + p, Y + p], [X, Y + p]], out: [number, number][] = [], cut: [number, number][] = [];
        for (let k = 0; k < 4; k++) { const a = K[k], b = K[(k + 1) % 4]; if (v[k]) out.push(a); if (v[k] !== v[(k + 1) % 4]) { const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; out.push(m); cut.push(m); } }
        out.forEach((o, k) => (k ? F.lineTo(o[0], o[1]) : F.moveTo(o[0], o[1]))); F.closePath(); for (let k = 0; k + 1 < cut.length; k += 2) { E.moveTo(cut[k][0], cut[k][1]); E.lineTo(cut[k + 1][0], cut[k + 1][1]); }
      }
      strip(n + M); if (coast) { q.fill(F); shores.push(E); }
    }
    q.lineCap = 'round'; q.strokeStyle = '#33505f'; q.lineWidth = 1.6 * p / 6; for (const E of shores) q.stroke(E);
  }
  x.drawImage(seaPic!, -half, -half, half * 2, half * 2);
}
export class MiniMap {
  readonly s = new Surface('map-c');
  private bake: HTMLCanvasElement | null = null; private bakeK = 0; private ox = 0; private oz = 0;
  private size = 0; private lanes: unknown = null; private pv = -1; private rim = new Surface(''); private skip = 0; private t = 0; private turn = 0; private range = 170;
  constructor(private seen: Seen) {}
  resize(px: number): void { this.size = px; this.pv = -1; }

  /** Behind the loading bar: the picture of the city is ready before the first drive. */
  prime(w: IWorld): void { if (this.lanes !== w.lanes && w.lanes.length) { this.prepare(w); this.lanes = w.lanes; } }
  private prepare(w: IWorld): void {
    const b = w.bounds, W = Math.max(1, b.maxX - b.minX), H = Math.max(1, b.maxZ - b.minZ), pad = 60, k = Math.min(0.62, (!budget.phone ? 1500 : budget.light ? 900 : 1200) / Math.max(W + pad * 2, H + pad * 2));
    const c = (this.bake ??= document.createElement('canvas')); c.width = Math.ceil((W + pad * 2) * k); c.height = Math.ceil((H + pad * 2) * k); this.ox = b.minX - pad; this.oz = b.minZ - pad; this.bakeK = k;
    const x = c.getContext('2d')!; x.setTransform(k, 0, 0, k, -this.ox * k, -this.oz * k); sea(x, w); if (budget.phone && seaPic) { seaPic.width = seaPic.height = 0; seaPic = null; seaOf = null; } /* it is in the picture now; the big map makes it again */ streets(x, w, k, { wide: 12 });
  }
  private drawRim(): void {
    const S = this.size; this.rim.fit(S, S); const x = this.rim.begin(), c = S / 2, R = S / 2 - 1;
    const v = x.createRadialGradient(c, c, R * 0.72, c, c, R); v.addColorStop(0, 'rgba(12,14,18,0)'); v.addColorStop(1, 'rgba(12,14,18,.6)'); x.fillStyle = v; x.beginPath(); x.arc(c, c, R, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 1; x.beginPath(); x.arc(c, c, R, 0, TAU); x.stroke();
  }

  update(g: Game, dt: number): void {
    if (!this.size || !g.world.lanes.length) return; this.t += dt; if ((this.skip = (this.skip + 1) & 1) && dt < 0.03) return;   // 30 times a second is plenty for a map
    const fresh = this.s.fit(this.size, this.size); if (this.lanes !== g.world.lanes || this.pv !== palVersion || fresh) { if (this.lanes !== g.world.lanes) this.prepare(g.world); this.lanes = g.world.lanes; this.pv = palVersion; this.drawRim(); }
    const S = this.size, c = S / 2, cy = S * 0.62, x = this.s.begin(), p = g.vehicles.player, R = S / 2 - 1, V = g.modes.view, race = V.race;
    let d = headingOf(p.fwd) - this.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); this.turn += d * Math.min(1, dt * 14); this.range += ((150 + Math.min(130, p.speed * 1.7)) - this.range) * Math.min(1, dt * 1.6);   // zoom out with speed
    const k = S / 2 / this.range, cs = Math.cos(-this.turn), sn = Math.sin(-this.turn), u = S / 96;
    x.save(); x.beginPath(); x.arc(c, c, R, 0, TAU); x.clip(); x.fillStyle = GLASS; x.fillRect(0, 0, S, S); x.translate(c, cy); x.rotate(-this.turn); x.scale(k, k); x.translate(-p.pos.x, -p.pos.z);
    if (this.bake) x.drawImage(this.bake, this.ox, this.oz, this.bake.width / this.bakeK, this.bake.height / this.bakeK); if (V.route && V.route.length > 1) this.route(x, V.route, k); x.restore();
    // marks stay upright and the important ones stick to the rim when they are far away
    const far = this.range * 1.9, put = (o: V3, kind: MarkKind, r: number, col: string, h = 0, stick = true, pulse = 0, num = 0) => {
      const wx = o.x - p.pos.x, wz = o.z - p.pos.z; if (!stick && Math.abs(wx) + Math.abs(wz) > far) return; const dx = wx * k, dz = wz * k; let mx = c + dx * cs - dz * sn, my = cy + dx * sn + dz * cs;
      const ex = mx - c, ey = my - c, l = Math.hypot(ex, ey), lim = R - r * 1.3; if (l > lim) { if (!stick) return; mx = c + (ex / l) * lim; my = c + (ey / l) * lim; r *= 0.8; }
      if (num) racer(x, mx, my, r * 1.35, col, h - this.turn, num, false, num_); else mark(x, kind, mx, my, r, col, h - this.turn, pulse);
    };
    const pulse = (this.t * 1.1) % 1, num_ = font('n', 750, 8 * u); x.textAlign = 'center'; x.textBaseline = 'middle';
    if (!race) {
      const roam = V.mode === 'roam' || !!V.crash, F = filters; if (F.hidden) for (const h of hidden(g)) { const ax = Math.abs(h.pos.x - p.pos.x), az = Math.abs(h.pos.z - p.pos.z); if (ax + az > this.range * 1.9) continue; if (this.seen.got(h.id)) put(h.pos, emblem(h), 2.3 * u, '#aab2be', 0, false); else if ((roam && ax < 120 && az < 120 && Math.hypot(ax, az) < 120) || shown(g, this.seen, h)) put(h.pos, 'ask', 3.4 * u, '#ffffff', 0, false); }
      if (roam && F.start) for (const s of starts(g)) if (s.open) put(s.pos, 'start', 3 * u, pal.boost, 0, false);
      const cr = V.crash; if (!F.site) { /* switched off */ } else if (cr) for (const s of cr.sites) put(s.pos, 'site', (s.id === cr.suggest ? 4.2 : 3.2) * u, medalColor(s.medal), 0, s.id === cr.suggest); else if (roam) for (const s of g.world.data?.sites ?? []) put(s.ring as V3, 'site', 3.2 * u, pal.heat, 0, false);
    }
    if (filters.piece || race) for (const s of g.setpieces.list) if (!s.fired) put(s.pos, s.routeBreaker ? 'breaker' : 'piece', 3 * u, pal.mayhem, 0, false);
    if (race) for (const q of race.checkpoints) { if (q.state === 'next') continue; if (q.state !== 'done') put(q.pos, 'target', 2.6 * u, '#ffffff', 0, false, 0.4); }
    const n = V.next; if (n) put(n, 'target', 4 * u, pal.boost, 0, true, pulse);
    for (const q of trucks(g)) put(q.pos, 'mark', 3 * u, (this.t * 2.2) % 1 < 0.6 ? GILT : '#ffffff', 0, true);
    for (const r of g.rivals.list) if (!r.vehicle.wrecked || blink(this.t)) put(r.vehicle.pos, 'rival', 3.4 * u, hex(r.color), headingOf(r.vehicle.fwd), true, 0, race ? r.place : 0);
    const t = g.tasks.current?.target; if (t) put(t, 'target', 4.4 * u, pal.heat, 0, true, pulse);
    x.save(); x.translate(c, cy); you(x, 5.6 * u); x.restore(); x.drawImage(this.rim.c, 0, 0, S, S);
    const na = -this.turn - Math.PI / 2; const nr = R - 5.5 * u, nx = c + Math.cos(na) * nr, ny = c + Math.sin(na) * nr; x.fillStyle = INK; x.beginPath(); x.arc(nx, ny, 5 * u, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.font = font('n', 750, 7.4 * u); x.fillText('N', nx, ny + 0.4 * u);
  }
  private route(x: CanvasRenderingContext2D, r: V3[], k: number): void {
    x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(r[0].x, r[0].z); for (let i = 1; i < r.length; i++) x.lineTo(r[i].x, r[i].z); x.strokeStyle = pal.boost; x.lineWidth = 3.6 / k; x.stroke();
  }
}

// ------------------------------------------------------------------ the whole bay
export interface Pick { kind: 'start' | 'site' | 'landmark' | 'hidden' | 'rival' | 'piece' | 'point'; id: string; pos: V3 }
/** North up, with pan and zoom. `show` holds the layers that are switched on. */
/** The names beside marks. */ const LABEL = (): string => font('n', 600, 12);
/** Metres in the city. `tall`: where they stand on a screen that has no sea left and right of the city. */ const REGIONS: readonly { id: string; name: string; at: readonly [number, number]; tall?: readonly [number, number] }[] = [{ id: 'redrock', name: 'Redrock', at: [1080, -640], tall: [800, -790] }, { id: 'rustwater', name: 'Rustwater', at: [-1200, 100], tall: [-1000, -560] }, { id: 'glasshouse', name: 'Glasshouse', at: [205, -335] }, { id: 'candy', name: 'Candy Coast', at: [-315, 940] }, { id: 'hill', name: 'Reservoir|Hill', at: [1160, 120], tall: [760, 925] }];
export class BigMap {
  readonly s = new Surface('bigmap-c'); cx = 0; cz = 0; zoom = 1; /** Pixels the middle is moved right and down, to clear header and card. */ ox = 0; oy = 0; sites: SiteCard[] = []; picked: Pick | null = null; readonly show = filters; /** Where your own arrow is drawn: x, y, width, height. No name goes under it. */ private keep: [number, number, number, number] | null = null; private taken: number[] = []; private lw = 0;
  private fitK = 0.2; private dirty = true; private t = 0; private last = -1; private layer = new Surface(''); private mids: { lanes: unknown; list: { name: string; x: number; z: number; a: number; len: number }[] } = { lanes: null, list: [] }; private goal: { x: number; z: number } | null = null; private boxes: number[] = [];
  constructor(private seen: Seen | null, private plain = false) {}
  touch(): void { this.dirty = true; }
  private ext: { lanes: unknown; minX: number; maxX: number; minZ: number; maxZ: number } = { lanes: null, minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
  /** Where the streets are. The land around them is much bigger and nearly empty. */
  private area(w: IWorld): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const e = this.ext; if (e.lanes === w.lanes) return e; e.lanes = w.lanes; e.minX = e.minZ = 1e9; e.maxX = e.maxZ = -1e9; for (const l of w.lanes) for (const p of l.pts) { e.minX = Math.min(e.minX, p.x); e.maxX = Math.max(e.maxX, p.x); e.minZ = Math.min(e.minZ, p.z); e.maxZ = Math.max(e.maxZ, p.z); } if (!w.lanes.length) Object.assign(e, w.bounds); return e;
  }
  open(g: Game): void { const b = this.area(g.world); this.zoom = 1; this.cx = (b.minX + b.maxX) / 2; this.cz = (b.minZ + b.maxZ) / 2; this.goal = null; this.dirty = true; }
  scaleNow(): number { return this.fitK * this.zoom; }
  move(dx: number, dz: number, g: Game): void { const k = this.scaleNow(), b = this.area(g.world); this.goal = null; this.cx = Math.min(b.maxX, Math.max(b.minX, this.cx - dx / k)); this.cz = Math.min(b.maxZ, Math.max(b.minZ, this.cz - dz / k)); this.dirty = true; }
  zoomBy(f: number): void { this.zoom = Math.min(7, Math.max(1, this.zoom * f)); this.dirty = true; }
  /** Glide to a place. */
  go(p: { x: number; z: number }, zoom = 0): void { this.goal = { x: p.x, z: p.z }; if (zoom > this.zoom) this.zoom = zoom; this.dirty = true; }
  /** Street names lie along their street and appear once there is room for them. */
  private dirt: Lane[] = [];
  private names(w: IWorld, k: number, tx: number, tz: number, W: number, H: number): void {
    if (this.mids.lanes !== w.lanes) {
      const best = new Map<string, Lane>(); for (const l of [...w.lanes, ...this.dirt]) { const b = best.get(l.road); if (!b || l.len > b.len) best.set(l.road, l); }
      this.mids = { lanes: w.lanes, list: [...w.roads, ...WILDS].flatMap((r) => { const l = best.get(r.id); if (!l || !r.name) return []; const i = Math.max(1, l.pts.length >> 1), p = l.pts[i - 1], q = l.pts[i]; let a = Math.atan2(q.z - p.z, q.x - p.x); if (a > Math.PI / 2) a -= Math.PI; else if (a <= -Math.PI / 2) a += Math.PI; return [{ name: r.name, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a, len: l.len }]; }) };
    }
    const x = this.layer.x, r = this.layer.k; x.setTransform(r, 0, 0, r, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = font('n', 550, 11.5);
    for (const n of this.mids.list) {
      const px = n.x * k + tx, py = n.z * k + tz; if (px < 0 || py < 0 || px > W || py > H || n.len * k < n.name.length * 6.2 + 16) continue;
      const w = x.measureText(n.name).width / 2 + 5, c = Math.abs(Math.cos(n.a)), s = Math.abs(Math.sin(n.a)), hw = c * w + s * 7, hh = s * w + c * 7; if (px - hw < 0 || px + hw > W || !this.free(px - hw, py - hh, hw * 2, hh * 2)) continue;
      x.save(); x.translate(px, py); x.rotate(n.a); x.strokeStyle = 'rgba(18,21,26,.95)'; x.lineWidth = 4; x.strokeText(n.name, 0, 0); x.fillStyle = 'rgba(214,219,227,.82)'; x.fillText(n.name, 0, 0); x.restore();
    }
  }
  /** District names with the whole city on the screen: small, always in the same empty corner or out at sea, and painted under the streets and marks. */
  private regions(x: CanvasRenderingContext2D, k: number, tx: number, tz: number, w: number): void {
    const r = this.layer.k, S = Math.max(11, Math.min(16, k * 72)), tall = w - k * 2000 < 40; x.setTransform(r, 0, 0, r, 0, 0); x.font = font('w', 650, S * 0.94); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    for (const q of REGIONS) { const L = q.name.split('|'), hw = Math.max(...L.map((t) => x.measureText(t).width)) / 2 + 4, at = (tall && q.tall) || q.at, X = Math.min(w - hw - 2, Math.max(hw + 2, at[0] * k + tx)), Y = at[1] * k + tz; L.forEach((t, i) => { const y = Y + (i - (L.length - 1) / 2) * S * 1.1; x.lineWidth = 4; x.strokeStyle = 'rgba(18,21,26,.9)'; x.strokeText(t, X, y); x.fillStyle = q.id === 'hill' ? '#c3cad6' : DISTRICT[q.id]?.neon ?? '#fff'; x.fillText(t, X, y); }); this.named.push(X - hw, Y - (S * L.length) / 2 - 3, hw * 2, S * L.length + 6); }
  }
  private named: number[] = [];
  /** Room for a street name? Then it is taken. */
  private free(x: number, y: number, w: number, h: number): boolean { const T = this.taken; for (let i = 0; i < T.length; i += 4) if (x < T[i] + T[i + 2] && x + w > T[i] && y < T[i + 1] + T[i + 3] && y + h > T[i + 1]) return false; T.push(x, y, w, h); return true; }
  /** Marks and their names come first: the streets write around them. */
  private reserve(g: Game, k: number, tx: number, tz: number): void {
    const T = this.taken; T.length = 0; T.push(...this.named); this.named.length = 0; if (this.zoom < 1.45 || this.plain) return; const x = this.layer.x; x.font = LABEL(); const put = (p: V3, n: string) => { const w = x.measureText(title(n)).width + 24, a = p.x * k + tx; T.push(a + w > this.lw ? a - w + 9 : a - 9, p.z * k + tz - 9, w, 18); };
    if (this.show.start) for (const s of starts(g)) put(s.pos, s.name); if (this.show.site) for (const s of this.sites) if (s.pos) put(s.pos, s.name); if (this.show.landmark) for (const l of landmarks(g)) if (!l.secret || this.seen?.has(l.id)) put(l.pos, l.name);
  }
  /** A name next to a mark, unless another name is already there. */
  private label(x: CanvasRenderingContext2D, text: string, px: number, py: number, col: string, force = false): void {
    const w = x.measureText(text).width + 8, B = this.boxes, K = this.keep, W = this.lw; if (px < 0 || px > W) return; if (px + w > W) px -= w + 16; if (!force) { /* right of the mark, else left, above or below: never on another mark or name */ const hit = (a: number, b: number) => { if (a < 2 || a + w > W) return true; for (let i = 0; i < B.length; i += 3) if (Math.abs(B[i + 1] - b) < 13 && a < B[i] + B[i + 2] && a + w > B[i]) return true; return false; }; const at = ([[px, py], [px - w - 22, py], [px - w / 2 - 8, py - 15], [px - w / 2 - 8, py + 15]] as const).find((q) => !hit(q[0], q[1])); if (!at) return; px = at[0]; py = at[1]; } if (K && !force && px + w > K[0] && px < K[0] + K[2] && py + 7 > K[1] && py - 7 < K[1] + K[3]) return; for (let i = 0; !force && i < B.length; i += 3) if (Math.abs(B[i + 1] - py) < 13 && px < B[i] + B[i + 2] && px + w > B[i]) return;
    B.push(px, py, w); x.lineWidth = 3.4; x.strokeStyle = 'rgba(18,21,26,.95)'; x.strokeText(text, px, py); x.fillStyle = col; x.fillText(text, px, py);
  }
  update(g: Game, w: number, h: number, dt: number): void {
    if (!w || !h) return; this.t += dt; this.lw = w; if (this.s.fit(w, h)) this.dirty = true;
    if (this.goal) { const q = Math.min(1, dt * 9), dx = this.goal.x - this.cx, dz = this.goal.z - this.cz; this.cx += dx * q; this.cz += dz * q; this.dirty = true; if (Math.abs(dx) + Math.abs(dz) < 1) this.goal = null; }
    const b = this.area(g.world), B = g.world.bounds; { /* zoomed out, the whole city stands in the middle; the closer you are, the further you may move */ const f = 1 - 1 / this.zoom, mx = (b.minX + b.maxX) / 2, mz = (b.minZ + b.maxZ) / 2, rx = ((b.maxX - b.minX) / 2 + 60) * f, rz = ((b.maxZ - b.minZ) / 2 + 60) * f, X0 = Math.min(mx + rx, Math.max(mx - rx, this.cx)), Z0 = Math.min(mz + rz, Math.max(mz - rz, this.cz)); if (X0 !== this.cx || Z0 !== this.cz) { this.cx = X0; this.cz = Z0; this.dirty = true; if (this.goal) { this.goal.x = Math.min(mx + rx, Math.max(mx - rx, this.goal.x)); this.goal.z = Math.min(mz + rz, Math.max(mz - rz, this.goal.z)); } } }
    this.fitK = Math.min((w - 40) / (b.maxX - b.minX + 60), (h - 20 - this.oy * 2) / (b.maxZ - b.minZ + 60)); const k = this.scaleNow(), tx = w / 2 + this.ox - this.cx * k, tz = h / 2 + this.oy - this.cz * k;
    if (this.dirty) {
      this.dirty = false; this.layer.fit(w, h); const x = this.layer.begin(); x.strokeStyle = 'rgba(255,255,255,.035)'; x.lineWidth = 1; x.beginPath();   // printed grid
      for (let gx = Math.ceil(B.minX / 200) * 200; gx <= B.maxX; gx += 200) { x.moveTo(gx * k + tx, 0); x.lineTo(gx * k + tx, h); } for (let gz = Math.ceil(B.minZ / 200) * 200; gz <= B.maxZ; gz += 200) { x.moveTo(0, gz * k + tz); x.lineTo(w, gz * k + tz); } x.stroke();
      const r = this.layer.k; x.setTransform(k * r, 0, 0, k * r, tx * r, tz * r); sea(x, g.world); if (!this.plain && this.zoom < 1.45) this.regions(x, k, tx, tz, w); x.setTransform(k * r, 0, 0, k * r, tx * r, tz * r); streets(x, g.world, k * r, { wide: Math.max(13, (this.plain ? 1.6 : 2) / k) });
      const route = g.modes.view.route; if (!this.plain && route && route.length > 1) { x.beginPath(); x.moveTo(route[0].x, route[0].z); for (const p of route) x.lineTo(p.x, p.z); x.strokeStyle = pal.boost; x.lineWidth = 3.6 / k; x.stroke(); }
      this.reserve(g, k, tx, tz); this.dirt = dirtLanes(g); this.names(g.world, k, tx, tz, w, h);
    } else if (this.t - this.last < 0.05) return;
    this.last = this.t; const x = this.s.begin(); x.drawImage(this.layer.c, 0, 0, w, h); const u = Math.min(1.6, 1.3 + (this.zoom - 1) * 0.08), pulse = (this.t * 1.1) % 1, X = (p: V3) => p.x * k + tx, Y = (p: V3) => p.z * k + tz, Z = this.show, sel = this.picked, is = (kind: Pick['kind'], id: string) => sel?.kind === kind && sel.id === id;
    x.font = LABEL(); x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineJoin = 'round'; this.boxes.length = 0; const wide = this.zoom >= 1.45 && !g.modes.view.race, own = !this.plain && g.playing ? g.vehicles.player.pos : null; this.keep = own ? [X(own) - 24, Y(own) - 24, 48, 62] : null;
    // names keep clear of marks, and the name of what you picked comes first
    const spot = (p: V3) => this.boxes.push(X(p) - 5, Y(p), 10); if (wide && !this.plain) { if (Z.start) for (const s of starts(g)) spot(s.pos); if (Z.site) for (const s of this.sites) if (s.pos) spot(s.pos); if (Z.landmark) for (const l of landmarks(g)) if (!l.secret || this.seen?.has(l.id)) spot(l.pos); if (Z.piece) for (const s of g.setpieces.list) spot(s.pos); if (Z.hidden) for (const h of hidden(g)) if (!this.seen?.got(h.id) && shown(g, this.seen, h)) spot(h.pos); }
    if (sel) { const n = sel.kind === 'start' ? starts(g).find((s) => s.id === sel.id)?.name : sel.kind === 'site' ? this.sites.find((s) => s.id === sel.id)?.name : ''; if (n) this.boxes.push(X(sel.pos) - 6, Y(sel.pos), x.measureText(title(n)).width + 24 * u); }
    if (!this.plain) {
      if (Z.hidden) { const F = hidden(g), n = Math.min(1, 0.72 + (this.zoom - 1) * 0.3); /* the whole city: smaller, so that the streets can still be seen */ for (const c of F) if (this.seen?.got(c.id)) mark(x, emblem(c), X(c.pos), Y(c.pos), 3.3 * u * n, pal.bank); for (const c of F) if (!this.seen?.got(c.id) && shown(g, this.seen, c)) mark(x, 'ask', X(c.pos), Y(c.pos), 4.2 * u * n, '#ffffff'); }
      if (Z.landmark) for (const l of landmarks(g)) { if (l.secret && !this.seen?.has(l.id)) continue; const a = X(l.pos), c = Y(l.pos); mark(x, 'pin', a, c, 2.7 * u, '#c3cad6'); if (wide || is('landmark', l.id)) this.label(x, title(l.name), a + 7, c, '#c3cad6'); }
      if (Z.piece) for (const s of g.setpieces.list) { const a = X(s.pos), c = Y(s.pos), on = is('piece', s.id); x.globalAlpha = s.fired && !on ? 0.3 : 1; mark(x, s.routeBreaker ? 'breaker' : 'piece', a, c, (on ? 5 : 3.6) * u, pal.mayhem); x.globalAlpha = 1; if (on || this.zoom >= 2.4) this.label(x, title(s.name), a + (on ? 15 : 9) * u, c, on ? '#fff' : '#eab6d3', on); }
    }
    if (Z.start && !this.plain) for (const s of starts(g)) { const a = X(s.pos), c = Y(s.pos), on = is('start', s.id); x.globalAlpha = s.open ? 1 : 0.4; mark(x, 'start', a, c, (on ? 6 : 4.6) * u, pal.boost); x.globalAlpha = 1; if (on || wide) this.label(x, title(s.name), a + 9 * u, c, '#fff', on); }
    if (Z.site || this.plain) for (const last of [false, true]) for (const s of this.sites) { if (!s.pos || is('site', s.id) !== last) continue; /* the chosen one on top of all others, with its whole name */ const a = X(s.pos), c = Y(s.pos), on = is('site', s.id); if (on) { x.beginPath(); x.arc(a, c, (9 + pulse * 13) * u, 0, TAU); x.strokeStyle = rgba(pal.heat, 0.9 * (1 - pulse)); x.lineWidth = 2; x.stroke(); } x.globalAlpha = s.open ? 1 : 0.4; mark(x, 'site', a, c, (on ? 6.4 : 5) * u, medalColor(s.medal)); x.globalAlpha = 1; if (on || (wide && !this.plain)) this.label(x, title(s.name), a + 10 * u, c, on ? '#fff' : '#e6e9ee', on); }
    if (Z.rival && !this.plain) for (const r of g.rivals.list) { const a = X(r.vehicle.pos), c = Y(r.vehicle.pos); mark(x, 'rival', a, c, 5 * u, hex(r.color), headingOf(r.vehicle.fwd)); if (wide) this.label(x, title(r.name), a + 9 * u, c, hex(r.color)); }
    if (!this.plain && g.playing) {
      const race = g.modes.view.race; if (race) for (const c of race.checkpoints) if (c.state !== 'done') { mark(x, 'target', X(c.pos), Y(c.pos), 4.4 * u, c.state === 'next' ? pal.boost : '#ffffff', 0, c.state === 'next' ? pulse : 0.3); }
      const n = g.modes.view.next; if (n && !race) mark(x, 'target', X(n), Y(n), 6 * u, pal.boost, 0, pulse); const t = g.tasks.current?.target; if (t) mark(x, 'target', X(t), Y(t), 6 * u, pal.heat, 0, pulse);
    }
    const G = g.modes.goal; if (G) { const a = X(G.pos), c = Y(G.pos); for (const r of [11, 11 + pulse * 9]) { x.beginPath(); x.arc(a, c, r * u, 0, TAU); x.lineWidth = 6; x.strokeStyle = 'rgba(12,14,18,.6)'; if (r === 11) x.stroke(); x.lineWidth = 2.6; x.strokeStyle = rgba(pal.boost, r === 11 ? 1 : 1 - pulse); x.stroke(); } }
    if (sel?.kind === 'point' || sel?.kind === 'hidden' || sel?.kind === 'rival' || sel?.kind === 'piece') { const a = X(sel.pos), c = Y(sel.pos); x.strokeStyle = INK; x.lineWidth = 5; x.beginPath(); x.arc(a, c, 10 * u, 0, TAU); x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.stroke(); if (sel.kind === 'point') { x.fillStyle = '#fff'; x.beginPath(); x.arc(a, c, 2.6 * u, 0, TAU); x.fill(); } }
    if (!g.playing || !this.plain) return;   // on the big map your arrow is an element of its own, above every name
    const p = g.vehicles.player, a = X(p.pos), c = Y(p.pos); x.beginPath(); x.arc(a, c, (8 + pulse * 16) * u, 0, TAU); x.strokeStyle = `rgba(255,255,255,${0.7 * (1 - pulse)})`; x.lineWidth = 2; x.stroke(); x.save(); x.translate(a, c); x.rotate(headingOf(p.fwd)); you(x, 6 * u); x.restore();
  }
  /** Everything that can be chosen on the map, left to right, for the arrow keys and for taps. */
  picks(g: Game, all = false): Pick[] {
    const Z = this.show, L: Pick[] = []; if (Z.start && !this.plain) for (const s of starts(g)) L.push({ kind: 'start', id: s.id, pos: s.pos }); if (Z.site || this.plain) for (const s of this.sites) if (s.pos) L.push({ kind: 'site', id: s.id, pos: s.pos });
    if (Z.landmark && !this.plain) for (const l of landmarks(g)) if (!l.secret || this.seen?.has(l.id)) L.push({ kind: 'landmark', id: l.id, pos: l.pos });
    if (Z.rival && !this.plain && g.playing) for (const r of g.rivals.list) L.push({ kind: 'rival', id: String(r.id), pos: r.vehicle.pos }); if (all && Z.hidden && !this.plain) for (const h of hidden(g)) if (shown(g, this.seen, h)) L.push({ kind: 'hidden', id: h.id, pos: h.pos }); if (Z.piece && !this.plain) for (const s of g.setpieces.list) L.push({ kind: 'piece', id: s.id, pos: s.pos }); return L.sort((a, b) => a.pos.x - b.pos.x || a.pos.z - b.pos.z);
  }
}

