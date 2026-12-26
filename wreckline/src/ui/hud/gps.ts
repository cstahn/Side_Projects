/**
 * The map in the corner, for every mode: it turns with the car like the navigation of a phone. Heading up, tilted, the car in the lower third, the way as a thick line, the next turn as an arrow on it, all racers on it.
 * Everything is drawn from plain lines on one small canvas (gps-data.ts); marks are drawn once into a sheet and copied. Nothing new is made per picture.
 *   far down to far up   plate, water, bowl, tracks, streets, way, turn arrow, north, places, houses, checkpoints, racers, you
 */
import { budget } from '../../core/tier';
import type { CheckpointView, Game, IWorld, RivalInfo } from '../../core/contracts';
import type { V3, Vehicle } from '../../core/types';
import { hex } from '../dom';
import { font } from '../fonts';
import { GILT, NIGHT, SIGN, pal, palVersion, rgb, rgba } from '../palette';
import { hidden, starts, trucks, type Seen } from '../places';
import { Surface, TAU } from './canvas';
import { BOWL } from '../../world/districts/redrock-roads';
import { Along, Cam, Heading, Pins, Way, dist, gpsOf, reach, type GpsData, type Lines, type Pin } from './gps-data';
import { emblem, filters, headingOf, mark, medalColor, shown, you, type MarkKind } from './mapview';

/** What the banner says about the next turn; the arrow on the way has the same colour. */
export type Tone = 'news' | 'good' | 'ease' | 'brake';
/** Degrees of tilt. */ const TILT = 38, /** Arena: metres to the upper edge. */ ARENA = 70, /** Houses that can fall show from here on, metres. */ NEAR = 150;
/** Streets, big roads. The darker pair is for the colours in which the way is a darker blue (blue-yellow): 1.9 : 1 at least, and the way has a dark edge besides. */ const PAIRS = [['#6a7484', '#7f8a9b'], ['#535c69', '#616b7a']] as const;
const EDGE = '#1c2129', SEA = '#17242f', SHORE = '#33505f', TRACK = '#8a7a63', DRIVEN = '#59616e';
const DASH = [5, 4], NONE: number[] = [];

/** Marks drawn once and copied. A cell is 24 units; when the sheet is full it starts again. */
class Sheet {
  readonly s = new Surface(''); private at = new Map<string, Map<string, number[]>>(); private n = 0; private u = 1; private pv = -1; private fonts = 0; private x: CanvasRenderingContext2D | null = null;
  begin(u: number): void { const f = typeof document !== 'undefined' && document.fonts ? document.fonts.size * 2 + (document.fonts.status === 'loaded' ? 1 : 0) : 0; if (u === this.u && this.pv === palVersion && f === this.fonts && this.x) return; this.u = u; this.pv = palVersion; this.fonts = f; this.wipe(); }
  private wipe(): void { this.at.clear(); this.n = 0; this.s.fit(24 * COLS * this.u, 24 * ROWS * this.u); this.x = this.s.begin(); }
  /** Copies the mark to px, py; `turn` = clockwise. */
  put(x: CanvasRenderingContext2D, k: number, px: number, py: number, kind: string, color: string, n = 0, turn = 0): void {
    let a = this.at.get(kind); if (!a) this.at.set(kind, (a = new Map())); let b = a.get(color); if (!b) a.set(color, (b = [])); let c = b[n]; if (c === undefined) { if (this.n >= COLS * ROWS) { this.wipe(); this.put(x, k, px, py, kind, color, n, turn); return; } c = b[n] = this.n++; this.make(c, kind, color, n); }
    const S = 24 * this.u, q = this.s.k, sx = (c % COLS) * S * q, sy = Math.floor(c / COLS) * S * q; if (turn) { const cs = Math.cos(turn) * k, sn = Math.sin(turn) * k; x.setTransform(cs, sn, -sn, cs, px * k, py * k); x.drawImage(this.s.c, sx, sy, S * q, S * q, -S / 2, -S / 2, S, S); x.setTransform(k, 0, 0, k, 0, 0); } else x.drawImage(this.s.c, sx, sy, S * q, S * q, px - S / 2, py - S / 2, S, S);
  }
  private make(c: number, kind: string, color: string, n: number): void {
    const x = this.x!, u = this.u; x.save(); x.translate((c % COLS + 0.5) * 24 * u, (Math.floor(c / COLS) + 0.5) * 24 * u); x.beginPath(); x.rect(-12 * u, -12 * u, 24 * u, 24 * u); x.clip(); x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle'; const disc = (r: number): void => { x.beginPath(); x.arc(0, 0, r * u, 0, TAU); };
    if (kind === 'racer' || kind === 'small') { const r = kind === 'racer' ? 5.8 : 5; x.beginPath(); x.arc(0, 0, r * u, -0.49, 3.63); x.lineTo(0, -r * 1.85 * u); x.closePath(); x.strokeStyle = NIGHT; x.lineWidth = 2.4 * u; x.stroke(); x.fillStyle = color; x.fill(); }
    else if (kind === 'num') { x.fillStyle = color; x.font = font('n', 750, 8.4 * u); x.fillText(String(n), 0, 0.5 * u); }
    else if (kind === 'you') { x.scale(1, 0.94); you(x, 8.2 * u); }
    else if (kind === 'next') { disc(7); x.fillStyle = color; x.fill(); x.strokeStyle = NIGHT; x.lineWidth = 1.6 * u; x.stroke(); if (n) { x.fillStyle = NIGHT; x.font = font('n', 750, 9 * u); x.fillText(String(n), 0, 0.5 * u); } else { disc(2.4); x.fillStyle = NIGHT; x.fill(); } }
    else if (kind === 'check') { disc(5.6); x.fillStyle = '#1c2027'; x.fill(); x.strokeStyle = color; x.lineWidth = 1.2 * u; x.stroke(); x.fillStyle = '#fff'; x.font = font('n', 700, 7.6 * u); x.fillText(String(n), 0, 0.4 * u); }
    else if (kind === 'flag') { const r = 5.6 * u, q = r / 1.5; x.fillStyle = color; x.fillRect(-r - 1.4 * u, -r - 1.4 * u, r * 2 + 2.8 * u, r * 2 + 2.8 * u); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) & 1 ? '#2c323c' : '#fff'; x.fillRect(i * q - r, j * q - r, q, q); } }
    else if (kind === 'place') { const r = (n ? 6 : 4) * 1.25 * u; x.beginPath(); x.moveTo(0, -r); x.lineTo(r, 0); x.lineTo(0, r); x.lineTo(-r, 0); x.closePath(); x.lineWidth = 2.6 * u; x.strokeStyle = NIGHT; x.stroke(); x.fillStyle = color; x.fill(); }
    else if (kind === 'house') { const r = 2.1 * u; x.fillStyle = NIGHT; x.fillRect(-r * 1.55, -r * 1.55, r * 3.1, r * 3.1); x.fillStyle = color; x.fillRect(-r, -r, r * 2, r * 2); }
    else if (kind === 'north') { disc(5); x.fillStyle = NIGHT; x.fill(); x.fillStyle = color; x.font = font('n', 750, 7.4 * u); x.fillText('N', 0, 0.4 * u); }
    else mark(x, kind as MarkKind, 0, 0, (n / 10) * u, color, 0, 0.35); x.restore();
  }
}
const COLS = 8, ROWS = 5;

export class GpsMap {
  readonly s = new Surface('map-c'); /** Milliseconds of script for one picture, smoothed, without the painting. For the panel for testers. */ ms = 0; /** What the banner says (hud.ts). */ tone: Tone = 'news';
  readonly cam = new Cam(); readonly head = new Heading(); readonly along = new Along(); readonly pins = new Pins(); private sheet = new Sheet(); private data: GpsData | null = null; private lanes: unknown = null;
  private w = 0; private h = 0; private u = 1; private t = 0; private skip = 0; private rest = 0; private ahead = 0; private flat = false; private seg = new Float32Array(4 * 700); private how = new Uint8Array(700); private colors = new Map<number, string>();
  /** Where the way leaves the plate, or where the goal lies on it. */ private exit = { x: 0, y: 0, on: false }; /** The middle of the turn arrow, and which way is outside of the corner: a checkpoint right there steps aside, so that both can be read. */ private bend = { x: 0, y: 0, ox: 0, oy: 0, on: false }; private key = -1; private laid = 1; private ax = 0; private az = 0; private pt = { x: 0, z: 0 };
  constructor(private seen: Seen) {}
  resize(w: number, h: number, u: number): void { this.w = w; this.h = h; this.u = u; this.ahead = 0; }
  /** Behind the loading bar: the lines are ready before the first drive. */
  prime(w: IWorld): void { if (this.lanes !== w.lanes && w.lanes.length) { this.data = gpsOf(w); this.lanes = w.lanes; } }

  update(g: Game, dt: number): void {
    if (!this.w || !g.world.lanes.length) return; const slow = budget.light > 0 || ((g.gfx as { detail?: number }).detail ?? 1) > 1; this.rest += dt; if (slow && (this.skip ^= 1) && dt < 0.03) return; const gone = this.rest; this.rest = 0; const t0 = performance.now(); this.prime(g.world); this.draw(g, gone); this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }

  private draw(g: Game, dt: number): void {
    const { cam, w, h, u } = this, V = g.modes.view, P = g.vehicles.player, race = V.race ?? null, arena = V.mode === 'arena', D = this.data!, north = g.settings.v.cornerMap === 'north'; this.t += dt; this.s.fit(w, h); this.sheet.begin(u);
    // --- where the map looks
    const nose = headingOf(P.fwd), going = Math.abs(P.vel.x) + Math.abs(P.vel.z) > 1 ? headingOf(P.vel) : nose; this.head.step(dt, P.pos.x, P.pos.z, nose, going, P.fwdSpeed, P.wrecked, P.grounded ? 0 : P.airTime); const turn = north ? 0 : this.head.turn;
    if (cam.w !== w || cam.h !== h || this.flat !== north) { this.flat = north; cam.size(w, h, north ? 0 : TILT, north ? 0.52 : 0.7); this.ahead = 0; }
    const T = V.turn && V.turn.x !== undefined && !P.wrecked ? V.turn : null, want = arena ? ARENA : reach(P.speed, T ? T.dist : null); this.ahead = !this.ahead || this.head.fade < 0.01 ? want : this.ahead + (want - this.ahead) * (1 - Math.exp(-dt / 0.9)); cam.zoom(this.ahead * (north ? 0.62 : 1), 6 * u); cam.at(P.pos.x, P.pos.z, turn);
    const x = this.s.begin(), k = this.s.k, night = (g.sky?.night ?? 1) > 0.5; x.fillStyle = night ? 'rgba(12,14,18,.8)' : 'rgba(12,14,18,.86)'; x.fillRect(0, 0, w, h); x.globalAlpha = this.head.fade; x.lineJoin = 'round'; x.lineCap = 'round';
    // --- the ground
    const far = this.ahead * 1.9; this.water(x, D.water, P.pos, far); if (D.bowl && dist(D.bowl.x - P.pos.x, D.bowl.z - P.pos.z) < far + 60) this.bowl(x, D.bowl); this.streets(x, D.roads, P.pos, far);
    // --- the way
    this.exit.on = this.bend.on = false; const way = V.path; if (way && way.line.length > 3 && !arena) this.way(x, way, P, T, dt); else { this.key = -1; }
    // --- marks. First what may be covered
    const m = 8 * u, cx = cam.cx, cy = cam.cy; { const a = -turn - Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a) * (north ? 1 : 0.79), t = Math.min(dx ? ((dx > 0 ? w - m : m) - cx) / dx : 1e9, dy ? ((dy > 0 ? h - m : m) - cy) / dy : 1e9); this.sheet.put(x, k, cx + dx * t, cy + dy * t, 'north', '#fff'); }
    if (!arena) this.places(x, k, g, V, race, P.pos, m);
    // --- checkpoints and racers keep out of each other's way
    const N = this.pins; N.begin(w, h, 9 * u); const me = N.add(-1, cx, cy, 7.4 * u, 7.4 * u, 0, cx, cy, 0, -1), pulse = (this.t * 1.1) % 1; let goal: Pin | null = null, kind = 'next', num = 0;
    if (race && V.phase !== 'outro') { const C = race.checkpoints, any = race.type === 'scramble'; for (let i = 0, on = 0; i < C.length; i++) { const c = C[i], fin = i === C.length - 1; if (c.state === 'done') continue; if (c.state === 'next') { goal = this.gate(c.pos, -2, true); kind = race.left <= 1 ? 'flag' : any ? 'place' : 'next'; num = any ? 1 : c.n; on = 1; continue; } if (any && !fin) this.dot(x, k, c.pos, 'place', '#aab1bd', m); else if (on && !any && i <= this.first(C) + 2 && c.state !== 'finish') this.gate(c.pos, -10 - i, false); else if (fin) this.gate(c.pos, -3, false); } }
    else if (V.next && !arena) goal = this.gate(V.next, -2, true); // in the arena the next one is a car: it has its own mark
    const L = g.rivals.list, S = V.standings; for (let i = 0; i < L.length; i++) this.racer(L[i], race || arena ? this.placeOf(L[i], S) : 0, V.place); N.spread(dt);
    if (goal) { x.beginPath(); x.arc(goal.x, goal.y, (7.5 + pulse * 7) * u, 0, TAU); x.strokeStyle = rgba(pal.boost, 0.9 * (1 - pulse)); x.lineWidth = 1.8 * u; x.stroke(); }
    for (let i = 0; i < N.n; i++) { const p = N.list[i]; if (p.id > -1 || p === goal || p === me) continue; if (p.id === -3) { if (!p.edge) this.sheet.put(x, k, p.x, p.y, 'flag', NIGHT); } else if (!p.edge) this.sheet.put(x, k, p.x, p.y, 'check', 'rgba(255,255,255,.75)', race!.checkpoints[-10 - p.id].n); }
    if (goal) this.sheet.put(x, k, goal.x, goal.y, kind, kind === 'flag' ? NIGHT : pal.boost, num);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < L.length; i++) { const r = L[i], n = race || arena ? this.placeOf(r, S) : 0, close = Math.abs(n - V.place) === 1; if (close !== (pass > 0) || (r.vehicle.wrecked && !blink(this.t))) continue; const p = this.pinOf(r.id); if (!p) continue; this.sheet.put(x, k, p.x, p.y, p.edge ? 'small' : 'racer', this.color(r.color), 0, p.edge ? p.dir : headingOf(r.vehicle.fwd) - turn); if (n > 0) this.sheet.put(x, k, p.x, p.y, 'num', NIGHT, n); }
    if (!P.wrecked || blink(this.t)) this.sheet.put(x, k, cx, cy, 'you', '#fff', 0, nose - turn || 1e-6); x.globalAlpha = 1;
  }
  private color(c: number): string { let s = this.colors.get(c); if (!s) this.colors.set(c, (s = hex(c))); return s; }
  private pinOf(id: number): Pin | null { const N = this.pins; for (let i = 0; i < N.n; i++) if (N.list[i].id === id) return N.list[i]; return null; }
  private placeOf(r: RivalInfo, S: Game['modes']['view']['standings']): number { for (let i = 0; i < S.length; i++) if (S[i].id === r.id) return S[i].place; return r.place; }
  private first(C: readonly CheckpointView[]): number { for (let i = 0; i < C.length; i++) if (C[i].state === 'next') return i; return C.length; }
  private racer(r: RivalInfo, place: number, mine: number): void { const c = this.cam, p = r.vehicle.pos; c.to(p.x, p.z); this.pins.add(r.id, c.px, c.py, 6.2 * this.u, 5.3 * this.u, Math.abs(place - mine) === 1 ? 3 : 4, c.cx, c.cy, c.dirX(), c.dirY(), c.Y > c.cut); }
  /** A checkpoint or a goal. The next one never leaves the plate: it waits where the way leaves it, or in its direction when there is no way. */
  private gate(p: V3, id: number, next: boolean): Pin {
    const c = this.cam, u = this.u, B = this.bend; if (next && this.exit.on) { let a = this.exit.x, b = this.exit.y; if (B.on && dist(a - B.x, b - B.y) < 9 * u) { const m = 9 * u; a = Math.min(this.w - m, Math.max(m, B.x + B.ox * 12 * u)); b = Math.min(this.h - m, Math.max(m, B.y + B.oy * 12 * u)); } return this.pins.add(id, a, b, 7 * u, 7 * u, 1, c.cx, c.cy, a - c.cx, b - c.cy); } c.to(p.x, p.z); return this.pins.add(id, c.px, c.py, (next ? 7 : 5.8) * u, (next ? 7 : 0.01) * u, next ? 1 : 2, c.cx, c.cy, c.dirX(), c.dirY(), c.Y > c.cut);
  }
  /** A mark that only shows where it is on the plate. */
  private dot(x: CanvasRenderingContext2D, k: number, p: V3, kind: string, color: string, m: number, n = 0, stick = false): void {
    const c = this.cam; c.to(p.x, p.z); let a = c.px, b = c.py; if (c.Y > c.cut || a < m || b < m || a > this.w - m || b > this.h - m) { if (!stick) return; const dx = c.dirX(), dy = c.dirY(), t = Math.min(dx ? ((dx > 0 ? this.w - m : m) - c.cx) / dx : 1e9, dy ? ((dy > 0 ? this.h - m : m) - c.cy) / dy : 1e9); a = c.cx + dx * t; b = c.cy + dy * t; } this.sheet.put(x, k, a, b, kind, color, n);
  }
  /** Everything one can drive to, crash into or drop. Rare things and houses only near by, or the plate is a heap. */
  private places(x: CanvasRenderingContext2D, k: number, g: Game, V: ModeOf, race: ModeOf['race'], me: V3, m: number): void {
    const F = filters, cr = V.crash, roam = V.mode === 'roam' || !!cr, H = g.houses?.list; if (H) for (let i = 0; i < H.length; i++) { const q = H[i]; if (q.stage < 2 && Math.abs(q.pos.x - me.x) < NEAR && Math.abs(q.pos.z - me.z) < NEAR && dist(q.pos.x - me.x, q.pos.z - me.z) < NEAR) this.dot(x, k, q.pos, 'house', SIGN, 3 * this.u); }
    if (!race) {
      if (F.hidden) { const L = hidden(g); for (let i = 0; i < L.length; i++) { const q = L[i], ax = Math.abs(q.pos.x - me.x), az = Math.abs(q.pos.z - me.z); if (ax + az > this.ahead * 1.9) continue; if (this.seen.got(q.id)) this.dot(x, k, q.pos, emblem(q), '#aab2be', m, 23); else if ((roam && ax * ax + az * az < 14400) || shown(g, this.seen, q)) this.dot(x, k, q.pos, 'ask', '#ffffff', m, 34); } }
      if (roam && F.start) { const L = starts(g); for (let i = 0; i < L.length; i++) if (L[i].open) this.dot(x, k, L[i].pos, 'start', pal.boost, m, 32); }
      if (F.site && cr) for (let i = 0; i < cr.sites.length; i++) { const s = cr.sites[i]; if (s.id !== cr.suggest) this.dot(x, k, s.pos, 'site', medalColor(s.medal), m, 32); } else if (F.site && roam) { const L = g.world.data?.sites; if (L) for (let i = 0; i < L.length; i++) this.dot(x, k, L[i].ring as V3, 'site', pal.heat, m, 32); }
    }
    if (F.piece || race) { const L = g.setpieces.list; for (let i = 0; i < L.length; i++) if (!L[i].fired) this.dot(x, k, L[i].pos, L[i].routeBreaker ? 'breaker' : 'piece', pal.mayhem, m, 32); }
    const L = trucks(g); for (let i = 0; i < L.length; i++) this.dot(x, k, L[i].pos, 'mark', (this.t * 2.2) % 1 < 0.6 ? GILT : '#ffffff', m, 32, true);
    const t = g.tasks.current?.target; if (t && (!V.next || dist(V.next.x - t.x, V.next.z - t.z) > 8)) this.dot(x, k, t, 'target', pal.heat, m, 44, true);
  }

  // ------------------------------------------------------------------ lines
  private streets(x: CanvasRenderingContext2D, R: Lines, p: V3, far: number): void {
    const c = this.cam, { at, pts, box, kind } = R, G = this.seg, W = this.w + 12, H = this.h + 12, U = G.length / 4 - 1; let n = 0, dirt = false;
    for (let i = 0; i < R.n; i++) {
      const b = i * 4; if (box[b] > p.x + far || box[b + 1] < p.x - far || box[b + 2] > p.z + far || box[b + 3] < p.z - far) continue; if (kind[i] === Way.dirt) dirt = true; let on = false;
      c.flat(pts[at[i] * 2], pts[at[i] * 2 + 1]); let X0 = c.X, Y0 = c.Y; for (let j = at[i] + 1; j < at[i + 1]; j++) {
        c.flat(pts[j * 2], pts[j * 2 + 1]); const X1 = c.X, Y1 = c.Y, q = c.cut; if (Y0 > q && Y1 > q) { X0 = X1; Y0 = Y1; on = false; continue; } let a = X0, d = Y0, e = X1, f = Y1; if (d > q) { a += ((e - a) * (q - d)) / (f - d); d = q; on = false; } else if (f > q) { e = a + ((e - a) * (q - d)) / (f - d); f = q; }
        c.tilt(a, d); const x0 = c.px, y0 = c.py, f0 = c.f; c.tilt(e, f); X0 = X1; Y0 = Y1; if (Math.max(x0, c.px) < -12 || Math.min(x0, c.px) > W || Math.max(y0, c.py) < -12 || Math.min(y0, c.py) > H || n >= U) { on = false; continue; }
        const o = n * 4; G[o] = x0; G[o + 1] = y0; G[o + 2] = c.px; G[o + 3] = c.py; this.how[n++] = kind[i] | ((f0 + c.f) / 2 > 0.84 ? 4 : 0) | (on ? 8 : 0); on = true;
      }
    }
    if (dirt) { x.setLineDash(DASH); this.trace(x, n, Way.dirt, 3); x.strokeStyle = TRACK; x.lineWidth = Math.max(1.6 * this.u, 4 * c.k); x.stroke(); x.setLineDash(NONE); }
    const k = c.k, far_ = this.flat ? 0.95 : 0.74, e = 2.4 * this.u; x.strokeStyle = EDGE; for (const o of BANDS) { this.trace(x, n, o, 7); x.lineWidth = (o & 1 ? 14 : 11) * k * (o & 4 ? 0.95 : far_) + e; x.stroke(); } const pair = PAIRS[rgb(pal.boost)[1] < 170 ? 1 : 0]; for (const o of BANDS) { this.trace(x, n, o, 7); x.strokeStyle = pair[o & 1]; x.lineWidth = (o & 1 ? 14 : 11) * k * (o & 4 ? 0.95 : far_); x.stroke(); }
  }
  private trace(x: CanvasRenderingContext2D, n: number, want: number, bits: number): void { const G = this.seg, H = this.how; let was = false; x.beginPath(); for (let i = 0; i < n; i++) { if ((H[i] & bits) !== want) { was = false; continue; } const o = i * 4; if (!was || !(H[i] & 8)) x.moveTo(G[o], G[o + 1]); x.lineTo(G[o + 2], G[o + 3]); was = true; } }
  /** All outlines as one shape: what lies inside another is an island. Cut along the line behind the lens. */
  private water(x: CanvasRenderingContext2D, R: Lines, p: V3, far: number): void {
    const c = this.cam, q = c.cut; let any = false; x.beginPath(); for (let i = 0; i < R.n; i++) {
      const b = i * 4; if (R.box[b] > p.x + far || R.box[b + 1] < p.x - far || R.box[b + 2] > p.z + far || R.box[b + 3] < p.z - far) continue; const a = R.at[i], e = R.at[i + 1]; let first = true; c.flat(R.pts[(e - 1) * 2], R.pts[(e - 1) * 2 + 1]); let X0 = c.X, Y0 = c.Y;
      for (let j = a; j < e; j++) { c.flat(R.pts[j * 2], R.pts[j * 2 + 1]); const X1 = c.X, Y1 = c.Y; if (Y0 > q !== Y1 > q) { c.tilt(X0 + ((X1 - X0) * (q - Y0)) / (Y1 - Y0), q); if (first) x.moveTo(c.px, c.py); else x.lineTo(c.px, c.py); first = false; } if (Y1 <= q) { c.tilt(X1, Y1); if (first) x.moveTo(c.px, c.py); else x.lineTo(c.px, c.py); first = false; } X0 = X1; Y0 = Y1; }
      if (!first) { x.closePath(); any = true; }
    }
    if (any) { x.fillStyle = SEA; x.fill('evenodd'); x.strokeStyle = SHORE; x.lineWidth = 1.3 * this.u; x.stroke(); }
  }
  /** The bank up to the rim, and the floor in it. */ private bowl(x: CanvasRenderingContext2D, B: NonNullable<GpsData['bowl']>): void { const c = this.cam; for (const add of RIMS) { x.beginPath(); for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; c.to(B.x + Math.cos(a) * (B.rx + add), B.z + Math.sin(a) * (B.rz + add)); if (i) x.lineTo(c.px, c.py); else x.moveTo(c.px, c.py); } x.closePath(); x.fillStyle = add ? '#4a403a' : '#332d2a'; x.fill(); if (add) { x.strokeStyle = '#b6a48c'; x.lineWidth = 2.4 * this.u; x.stroke(); } } }
  /** One piece of the way, a and b in points of the line with fractions. Also finds where it leaves the plate. */
  private piece(x: CanvasRenderingContext2D, L: Float32Array, a: number, b: number, exit = false): void {
    const c = this.cam, q = c.cut, m = 9 * this.u, X = this.w - m, Y = this.h - m; let i = Math.floor(a), on = false; const get = (s: number): void => { const j = Math.min((L.length >> 1) - 1, Math.floor(s)), n = Math.min((L.length >> 1) - 1, j + 1), t = s - j; c.flat(L[j * 2] + (L[n * 2] - L[j * 2]) * t, L[j * 2 + 1] + (L[n * 2 + 1] - L[j * 2 + 1]) * t); };
    get(a); let X0 = c.X, Y0 = c.Y; for (i++; ; i++) {
      const s = Math.min(b, i); get(s); let X1 = c.X, Y1 = c.Y; const X2 = X1, Y2 = Y1; if (Y0 <= q || Y1 <= q) {
        if (Y0 > q) { X0 += ((X1 - X0) * (q - Y0)) / (Y1 - Y0); Y0 = q; on = false; } else if (Y1 > q) { X1 = X0 + ((X1 - X0) * (q - Y0)) / (Y1 - Y0); Y1 = q; }
        c.tilt(X0, Y0); const x0 = c.px, y0 = c.py; if (!on) x.moveTo(x0, y0); c.tilt(X1, Y1); x.lineTo(c.px, c.py); on = Y2 <= q;
        if (exit && !this.exit.on) { const dx = c.px - x0, dy = c.py - y0, out = c.px < m || c.px > X || c.py < m || c.py > Y; if (out) { const t = Math.max(0, Math.min(dx > 0 ? (X - x0) / dx : dx < 0 ? (m - x0) / dx : 1, dy > 0 ? (Y - y0) / dy : dy < 0 ? (m - y0) / dy : 1)); this.exit.x = x0 + dx * t; this.exit.y = y0 + dy * t; this.exit.on = true; } else if (s >= b) { this.exit.x = c.px; this.exit.y = c.py; this.exit.on = true; } }
      } else on = false;
      X0 = X2; Y0 = Y2; if (s >= b) break;
    }
  }
  private way(x: CanvasRenderingContext2D, W: NonNullable<ModeOf['path']>, P: Vehicle, T: ModeOf['turn'] | null, dt: number): void {
    const A = this.along, L = W.line, u = this.u, n = (L.length >> 1) - 1, fresh = W.key !== this.key; A.find(W.key, L, W.next, P.pos.x, P.pos.z); const at = A.i + A.t;
    // another way than the one that was there a moment ago comes in softly; the same one laid again is not seen at all
    if (fresh) { ahead(L, at, 60, this.pt); if (this.key >= 0 && dist(this.pt.x - this.ax, this.pt.z - this.az) > 15) this.laid = 0; this.key = W.key; } this.laid = Math.min(1, this.laid + dt / 0.2); ahead(L, at, 60, this.pt); this.ax = this.pt.x; this.az = this.pt.z; const whole = x.globalAlpha; x.globalAlpha = whole * this.laid;
    if (at > 0.01) { x.beginPath(); this.piece(x, L, 0, at); x.strokeStyle = DRIVEN; x.lineWidth = 3.6 * u; x.stroke(); }
    if (n > W.next) { x.beginPath(); this.piece(x, L, W.next, n); x.strokeStyle = 'rgba(12,14,18,.6)'; x.lineWidth = 7 * u; x.stroke(); x.globalAlpha = whole * this.laid * 0.45; x.strokeStyle = pal.boost; x.lineWidth = 4.6 * u; x.stroke(); x.globalAlpha = whole * this.laid; }
    x.beginPath(); if (A.off > 12) { this.cam.to(P.pos.x, P.pos.z); x.moveTo(this.cam.px, this.cam.py); this.cam.to(A.x, A.z); x.lineTo(this.cam.px, this.cam.py); } this.piece(x, L, Math.min(at, W.next - 0.001), W.next, true); x.strokeStyle = '#0b2430'; x.lineWidth = 8 * u; x.stroke(); x.strokeStyle = pal.boost; x.lineWidth = 5.4 * u; x.stroke(); if (T && T.dist < 300) this.arrow(x, L, at, T.x!, T.z!); x.globalAlpha = whole;
  }
  /** Looks up the place d metres from s along the line. */ private spot(L: Float32Array, s: number, d: number): void { if (d < 0) back(L, s, -d, this.pt); else ahead(L, s, d, this.pt); this.cam.to(this.pt.x, this.pt.z); }
  /** The next turn, lying on the way: from 14 m before the crossing to 16 m behind it, longer when the map looks far, or nobody sees it. */
  private arrow(x: CanvasRenderingContext2D, L: Float32Array, at: number, tx: number, tz: number): void {
    const c = this.cam, u = this.u, n = (L.length >> 1) - 1; let bi = -1, bd = 30, run = 0; for (let i = Math.floor(at); i < n && run < 420; i++) { const ax = L[i * 2], az = L[i * 2 + 1], dx = L[i * 2 + 2] - ax, dz = L[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1e-6, t = Math.min(1, Math.max(0, ((tx - ax) * dx + (tz - az) * dz) / l2)), d = dist(ax + dx * t - tx, az + dz * t - tz); run += Math.sqrt(l2); if (d < bd - 0.5) { bd = d; bi = i + t; } else if (bi >= 0 && d > 60) break; } if (bi < 0) return;
    const m = Math.max(1, (15 * u) / (15 * c.k)), a = Math.max(at, back(L, bi, 14 * m, this.pt)), b = ahead(L, bi, 16 * m, this.pt), col = this.tone === 'brake' ? pal.bad : this.tone === 'ease' ? SIGN : this.tone === 'good' ? pal.bank : '#ffffff'; if (b <= a) return;
    const B = this.bend; this.spot(L, bi, 0); B.x = c.px; B.y = c.py; B.on = true; this.spot(L, bi, -10 * m); let ix = B.x - c.px, iy = B.y - c.py; this.spot(L, bi, 10 * m); const qx = c.px - B.x, qy = c.py - B.y; const i1 = dist(ix, iy) || 1, i2 = dist(qx, qy) || 1; ix = ix / i1 - qx / i2; iy = iy / i1 - qy / i2; const i3 = dist(ix, iy) || 1; B.ox = ix / i3; B.oy = iy / i3;
    x.beginPath(); this.piece(x, L, a, b); this.spot(L, bi, 16 * m); const ex = c.px, ey = c.py; this.spot(L, bi, 10 * m); let dx = ex - c.px, dy = ey - c.py; const l = dist(dx, dy) || 1; dx /= l; dy /= l; const r = 6 * u, hx = ex + dx * r, hy = ey + dy * r;
    const head = (): void => { x.beginPath(); x.moveTo(hx, hy); x.lineTo(ex - dx * r * 0.35 - dy * r, ey - dy * r * 0.35 + dx * r); x.lineTo(ex - dx * r * 0.35 + dy * r, ey - dy * r * 0.35 - dx * r); x.closePath(); };
    x.strokeStyle = NIGHT; x.lineWidth = 6.6 * u; x.stroke(); x.lineCap = 'butt'; head(); x.lineWidth = 3.4 * u; x.stroke(); x.beginPath(); this.piece(x, L, a, b); x.lineCap = 'round'; x.strokeStyle = col; x.lineWidth = 4 * u; x.stroke(); head(); x.fillStyle = col; x.fill();
  }
}
type ModeOf = Game['modes']['view'];
const BANDS = [0, 1, 4, 5] as const, RIMS = [BOWL.bank, 0] as const;
const blink = (t: number): boolean => (t * 4.6) % 2 < 1.2; // under three flashes a second
/** The place `m` metres further along the line from s (in points, with fractions). Returns the new s. */
function ahead(L: Float32Array, s: number, m: number, o: { x: number; z: number }): number {
  const n = (L.length >> 1) - 1; let i = Math.min(n - 1, Math.floor(s)), t = s - i; for (; i < n; i++, t = 0) { const dx = L[i * 2 + 2] - L[i * 2], dz = L[i * 2 + 3] - L[i * 2 + 1], l = dist(dx, dz), rest = l * (1 - t); if (rest >= m || i === n - 1) { const q = Math.min(1, t + m / (l || 1)); o.x = L[i * 2] + dx * q; o.z = L[i * 2 + 1] + dz * q; return i + q; } m -= rest; } return n;
}
function back(L: Float32Array, s: number, m: number, o: { x: number; z: number }): number {
  let i = Math.min((L.length >> 1) - 2, Math.floor(s)), t = s - i; for (; i >= 0; i--, t = 1) { const dx = L[i * 2 + 2] - L[i * 2], dz = L[i * 2 + 3] - L[i * 2 + 1], l = dist(dx, dz), have = l * t; if (have >= m || i === 0) { const q = Math.max(0, t - m / (l || 1)); o.x = L[i * 2] + dx * q; o.z = L[i * 2 + 1] + dz * q; return i + q; } m -= have; } return 0;
}
