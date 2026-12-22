/**
 * The neon street map. Streets come straight from g.world.lanes.
 * Trick for the outline look: stroke every lane wide in neon, then every lane a little thinner in dark. Lanes merge, only the outside edge glows.
 */
import type { Game, IWorld } from '../../core/contracts';
import type { Lane, V3 } from '../../core/types';
import { DISTRICT, pal, palVersion, rgba } from '../palette';
import { Surface, TAU } from './canvas';
import { hex } from '../dom';

export interface MapLook { wide: number; line: number; glow: boolean }

/** Draw all lanes with the context already in world space (1 unit = 1 m, z down). */
function streets(x: CanvasRenderingContext2D, w: IWorld, scale: number, look: MapLook): void {
  const lanes = w.lanes, road = new Map(w.roads.map((r) => [r.id, r]));
  x.lineCap = 'round'; x.lineJoin = 'round';
  const groups = new Map<string, Lane[]>();
  for (const l of lanes) {
    const d = road.get(l.road)?.district ?? w.districtAt(l.pts[0].x, l.pts[0].z);
    let a = groups.get(d); if (!a) groups.set(d, (a = [])); a.push(l);
  }
  const trace = (ls: Lane[]) => { x.beginPath(); for (const l of ls) { x.moveTo(l.pts[0].x, l.pts[0].z); for (let i = 1; i < l.pts.length; i++) x.lineTo(l.pts[i].x, l.pts[i].z); } };
  const px = 1 / scale;
  for (const [d, ls] of groups) {
    const c = DISTRICT[d]?.neon ?? '#8fa4ff';
    if (look.glow) { trace(ls); x.strokeStyle = rgba(c, 0.13); x.lineWidth = look.wide + px * 9; x.stroke(); x.strokeStyle = rgba(c, 0.2); x.lineWidth = look.wide + px * 4.5; x.stroke(); }
  }
  for (const [d, ls] of groups) { trace(ls); x.strokeStyle = DISTRICT[d]?.neon ?? '#8fa4ff'; x.globalAlpha = 0.92; x.lineWidth = look.wide + px * look.line * 2; x.stroke(); x.globalAlpha = 1; }
  for (const [, ls] of groups) { trace(ls); x.strokeStyle = '#12143a'; x.lineWidth = look.wide; x.stroke(); }
}

const enum Mark { Rival, Piece, Breaker, Target, Next }
/** Every kind of mark has its own shape: rival = arrow, set piece = diamond, target = star in a ring, checkpoint = ring. */
function mark(x: CanvasRenderingContext2D, k: Mark, px: number, py: number, r: number, color: string, turn = 0, pulse = 0): void {
  x.save(); x.translate(px, py);
  if (k === Mark.Rival) {
    x.rotate(turn); x.beginPath(); x.moveTo(0, -r * 1.25); x.lineTo(r, r); x.lineTo(0, r * 0.45); x.lineTo(-r, r); x.closePath();
    x.lineWidth = r * 0.7; x.strokeStyle = '#05050f'; x.stroke(); x.fillStyle = color; x.fill();
  } else if (k === Mark.Piece || k === Mark.Breaker) {
    const s = r * (k === Mark.Breaker ? 1.35 : 1);
    x.rotate(Math.PI / 4); x.lineWidth = r * 0.8; x.strokeStyle = '#05050f'; x.strokeRect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5);
    x.fillStyle = color; x.fillRect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5);
    if (k === Mark.Breaker) { x.fillStyle = '#fff'; x.fillRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6); }
  } else {
    x.beginPath(); x.arc(0, 0, r * (1.3 + pulse * 0.9), 0, TAU); x.strokeStyle = rgba(color, 0.75 - pulse * 0.6); x.lineWidth = r * 0.45; x.stroke();
    x.beginPath(); x.arc(0, 0, r * 0.75, 0, TAU); x.lineWidth = r * 0.6; x.strokeStyle = '#05050f'; x.stroke(); x.fillStyle = color; x.fill();
  }
  x.restore();
}
function you(x: CanvasRenderingContext2D, r: number): void {
  x.beginPath(); x.moveTo(0, -r * 1.35); x.lineTo(r, r); x.lineTo(0, r * 0.4); x.lineTo(-r, r); x.closePath();
  x.lineJoin = 'round'; x.lineWidth = r * 0.75; x.strokeStyle = '#05050f'; x.stroke();
  x.fillStyle = '#fff'; x.fill(); x.lineWidth = r * 0.2; x.strokeStyle = pal.boost; x.stroke();
}
const headingOf = (f: V3) => Math.atan2(f.x, -f.z); // 0 = up the map (-Z), clockwise

/** Round, heading-up map in the corner of the HUD. */
export class MiniMap {
  readonly s = new Surface('map-c');
  private bake: HTMLCanvasElement | null = null; private bakeK = 0; private ox = 0; private oz = 0;
  private size = 0; private lanes: unknown = null; private pv = -1; private rim = new Surface(''); private skip = 0; private t = 0; private turn = 0; private range = 170;

  resize(px: number): void { this.size = px; this.pv = -1; }

  private prepare(w: IWorld): void {
    const b = w.bounds, W = Math.max(1, b.maxX - b.minX), H = Math.max(1, b.maxZ - b.minZ), pad = 60;
    const k = Math.min(0.62, 1500 / Math.max(W + pad * 2, H + pad * 2));
    const c = (this.bake ??= document.createElement('canvas')); c.width = Math.ceil((W + pad * 2) * k); c.height = Math.ceil((H + pad * 2) * k);
    this.ox = b.minX - pad; this.oz = b.minZ - pad; this.bakeK = k;
    const x = c.getContext('2d')!; x.setTransform(k, 0, 0, k, -this.ox * k, -this.oz * k);
    streets(x, w, k, { wide: 11, line: 1.5, glow: true });
  }
  private drawRim(): void {
    const S = this.size; this.rim.fit(S, S); const x = this.rim.begin(), c = S / 2, R = S / 2 - 3;
    const v = x.createRadialGradient(c, c, R * 0.62, c, c, R); v.addColorStop(0, 'rgba(6,6,20,0)'); v.addColorStop(1, 'rgba(6,6,20,.82)');
    x.fillStyle = v; x.beginPath(); x.arc(c, c, R, 0, TAU); x.fill();
    for (const [w, a] of [[6, 0.12], [3.2, 0.2], [1.3, 0.9]]) { x.strokeStyle = `rgba(190,206,255,${a})`; x.lineWidth = w; x.beginPath(); x.arc(c, c, R, 0, TAU); x.stroke(); }
  }

  update(g: Game, dt: number): void {
    if (!this.size || !g.world.lanes.length) return;
    this.t += dt;
    if ((this.skip = (this.skip + 1) & 1) && dt < 0.03) return;   // 30 times a second is plenty for a map
    const fresh = this.s.fit(this.size, this.size);
    if (this.lanes !== g.world.lanes || this.pv !== palVersion || fresh) { if (this.lanes !== g.world.lanes) this.prepare(g.world); this.lanes = g.world.lanes; this.pv = palVersion; this.drawRim(); }
    const S = this.size, c = S / 2, cy = S * 0.62, x = this.s.begin(), p = g.vehicles.player, R = S / 2 - 3;
    let d = headingOf(p.fwd) - this.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); this.turn += d * Math.min(1, dt * 14);
    this.range += ((150 + Math.min(130, p.speed * 1.7)) - this.range) * Math.min(1, dt * 1.6);   // zoom out with speed
    const k = S / 2 / this.range, cs = Math.cos(-this.turn), sn = Math.sin(-this.turn);
    x.save(); x.beginPath(); x.arc(c, c, R, 0, TAU); x.clip();
    x.fillStyle = 'rgba(7,8,26,.80)'; x.fillRect(0, 0, S, S);
    x.translate(c, cy); x.rotate(-this.turn); x.scale(k, k); x.translate(-p.pos.x, -p.pos.z);
    if (this.bake) x.drawImage(this.bake, this.ox, this.oz, this.bake.width / this.bakeK, this.bake.height / this.bakeK);
    const route = g.modes.view.route;
    if (route && route.length > 1) this.route(x, route, k);
    x.restore();
    // marks stay upright and stick to the rim when far away
    const put = (o: V3, kind: Mark, r: number, col: string, h = 0, stick = true, pulse = 0) => {
      const dx = (o.x - p.pos.x) * k, dz = (o.z - p.pos.z) * k; let mx = c + dx * cs - dz * sn, my = cy + dx * sn + dz * cs;
      const ex = mx - c, ey = my - c, l = Math.hypot(ex, ey), lim = R - r * 1.3;
      if (l > lim) { if (!stick) return; mx = c + (ex / l) * lim; my = c + (ey / l) * lim; r *= 0.8; }
      mark(x, kind, mx, my, r, col, h - this.turn, pulse);
    };
    const u = S / 96, pulse = (this.t * 1.1) % 1;
    for (const s of g.setpieces.list) if (!s.fired) put(s.pos, s.routeBreaker ? Mark.Breaker : Mark.Piece, 3.1 * u, pal.mayhem, 0, false);
    const n = g.modes.view.next; if (n) put(n, Mark.Next, 4 * u, pal.boost, 0, true, pulse);
    for (const r of g.rivals.list) put(r.vehicle.pos, Mark.Rival, 3.4 * u, hex(r.color), headingOf(r.vehicle.fwd), true);
    const t = g.tasks.current?.target; if (t) put(t, Mark.Target, 4.4 * u, pal.heat, 0, true, pulse);
    x.save(); x.translate(c, cy); you(x, 4.6 * u); x.restore();
    x.drawImage(this.rim.c, 0, 0, S, S);
    // north tick
    const na = -this.turn - Math.PI / 2; x.fillStyle = '#fff'; x.beginPath(); x.arc(c + Math.cos(na) * R, c + Math.sin(na) * R, 2.2 * u, 0, TAU); x.fill();
  }
  private route(x: CanvasRenderingContext2D, r: V3[], k: number): void {
    x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(r[0].x, r[0].z); for (let i = 1; i < r.length; i++) x.lineTo(r[i].x, r[i].z);
    x.strokeStyle = rgba(pal.boost, 0.35); x.lineWidth = 7 / k; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 2.4 / k; x.stroke();
  }
}

/** The whole bay on one sheet, with pan and zoom. North up. */
export class BigMap {
  readonly s = new Surface('bigmap-c');
  cx = 0; cz = 0; zoom = 1; private fitK = 0.2; private dirty = true; private t = 0; private lastPaint = 0;
  touch(): void { this.dirty = true; }
  open(g: Game): void {
    const b = g.world.bounds; this.zoom = 1; this.cx = (b.minX + b.maxX) / 2; this.cz = (b.minZ + b.maxZ) / 2; this.dirty = true;
  }
  scaleNow(): number { return this.fitK * this.zoom; }
  move(dx: number, dz: number, g: Game): void {
    const k = this.scaleNow(), b = g.world.bounds;
    this.cx = Math.min(b.maxX, Math.max(b.minX, this.cx - dx / k)); this.cz = Math.min(b.maxZ, Math.max(b.minZ, this.cz - dz / k)); this.dirty = true;
  }
  zoomBy(f: number): void { this.zoom = Math.min(6, Math.max(1, this.zoom * f)); this.dirty = true; }
  private layer = new Surface(''); private mids: { lanes: unknown; list: { name: string; x: number; z: number; a: number; len: number }[] } = { lanes: null, list: [] };
  /** Street names lie along their street and appear once there is room for them. */
  private names(w: IWorld, k: number, tx: number, tz: number, W: number, H: number): void {
    if (this.mids.lanes !== w.lanes) {
      const best = new Map<string, Lane>(); for (const l of w.lanes) { const b = best.get(l.road); if (!b || l.len > b.len) best.set(l.road, l); }
      this.mids = { lanes: w.lanes, list: w.roads.flatMap((r) => { const l = best.get(r.id); if (!l || !r.name) return []; const i = Math.max(1, l.pts.length >> 1), p = l.pts[i - 1], q = l.pts[i]; let a = Math.atan2(q.z - p.z, q.x - p.x); if (a > Math.PI / 2) a -= Math.PI; else if (a <= -Math.PI / 2) a += Math.PI; return [{ name: r.name.toUpperCase(), x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, a, len: l.len }]; }) };
    }
    const x = this.layer.x, r = this.layer.k; x.setTransform(r, 0, 0, r, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = '700 12px "Barlow Condensed"';
    for (const n of this.mids.list) {
      const px = n.x * k + tx, py = n.z * k + tz; if (px < 0 || py < 0 || px > W || py > H || n.len * k < n.name.length * 6.4 + 16) continue;
      x.save(); x.translate(px, py); x.rotate(n.a); x.strokeStyle = 'rgba(7,8,26,.95)'; x.lineWidth = 4; x.strokeText(n.name, 0, 0); x.fillStyle = 'rgba(214,224,255,.95)'; x.fillText(n.name, 0, 0); x.restore();
    }
  }
  update(g: Game, w: number, h: number, dt: number): void {
    if (!w || !h) return;
    this.t += dt;
    if (this.s.fit(w, h)) this.dirty = true;
    const b = g.world.bounds; this.fitK = Math.min((w - 40) / (b.maxX - b.minX + 80), (h - 30) / (b.maxZ - b.minZ + 80));
    const k = this.scaleNow(), tx = w / 2 - this.cx * k, tz = h / 2 - this.cz * k;
    if (this.dirty) {
      this.dirty = false; this.layer.fit(w, h); const x = this.layer.begin();
      // printed grid
      x.strokeStyle = 'rgba(140,170,255,.09)'; x.lineWidth = 1; x.beginPath();
      for (let gx = Math.ceil(b.minX / 200) * 200; gx <= b.maxX; gx += 200) { x.moveTo(gx * k + tx, 0); x.lineTo(gx * k + tx, h); }
      for (let gz = Math.ceil(b.minZ / 200) * 200; gz <= b.maxZ; gz += 200) { x.moveTo(0, gz * k + tz); x.lineTo(w, gz * k + tz); }
      x.stroke();
      const r = this.layer.k; x.setTransform(k * r, 0, 0, k * r, tx * r, tz * r); streets(x, g.world, k * r, { wide: Math.max(13, 3 / k), line: 1.4 * Math.max(1, r * 0.8), glow: true });
      const route = g.modes.view.route;
      if (route && route.length > 1) { x.beginPath(); x.moveTo(route[0].x, route[0].z); for (const p of route) x.lineTo(p.x, p.z); x.strokeStyle = rgba(pal.boost, 0.4); x.lineWidth = 8 / k; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 2.6 / k; x.stroke(); }
      this.names(g.world, k, tx, tz, w, h);
    } else if (this.t - this.lastPaint < 0.05) return;
    this.lastPaint = this.t;
    const x = this.s.begin(); x.drawImage(this.layer.c, 0, 0, w, h);
    const u = Math.min(1.5, 0.9 + this.zoom * 0.12), at = (p: V3): [number, number] => [p.x * k + tx, p.z * k + tz], pulse = (this.t * 1.1) % 1;
    for (const s of g.setpieces.list) { const [a, c] = at(s.pos); x.globalAlpha = s.fired ? 0.3 : 1; mark(x, s.routeBreaker ? Mark.Breaker : Mark.Piece, a, c, 4.6 * u, pal.mayhem); x.globalAlpha = 1; }
    for (const r of g.rivals.list) { const [a, c] = at(r.vehicle.pos); mark(x, Mark.Rival, a, c, 5 * u, hex(r.color), headingOf(r.vehicle.fwd)); }
    const n = g.modes.view.next; if (n) { const [a, c] = at(n); mark(x, Mark.Next, a, c, 6 * u, pal.boost, 0, pulse); }
    const t = g.tasks.current?.target; if (t) { const [a, c] = at(t); mark(x, Mark.Target, a, c, 6 * u, pal.heat, 0, pulse); }
    const p = g.vehicles.player, [a, c] = at(p.pos);
    x.beginPath(); x.arc(a, c, (8 + pulse * 16) * u, 0, TAU); x.strokeStyle = `rgba(255,255,255,${0.7 * (1 - pulse)})`; x.lineWidth = 2; x.stroke();
    x.save(); x.translate(a, c); x.rotate(headingOf(p.fwd)); you(x, 7 * u); x.restore();
  }
}

/** A road or route outline for event cards. Returns an SVG path fitted into 100x60. */
export function routePath(pts: readonly V3[]): string {
  if (pts.length < 2) return '';
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  const k = Math.min(92 / Math.max(1, b - a), 52 / Math.max(1, d - c)), ox = 50 - ((a + b) / 2) * k, oz = 30 - ((c + d) / 2) * k;
  let s = ''; pts.forEach((p, i) => { s += (i ? 'L' : 'M') + (p.x * k + ox).toFixed(1) + ' ' + (p.z * k + oz).toFixed(1); });
  return s;
}
