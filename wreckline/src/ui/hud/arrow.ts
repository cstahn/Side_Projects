/**
 * The way to go: a solid arrow that turns in space like a compass needle, seen a little from above, with the distance under it.
 * Shapes, not only colours: cyan = next checkpoint, chequered white and magenta = finish, orange with hazard bars = crash site.
 */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { Flag, Txt, anim, el } from '../dom';
import { pal, palVersion } from '../palette';
import { Surface } from './canvas';

export type ArrowLook = 'next' | 'finish' | 'site';
/** Used only where the rules do not say it themselves: more than 100 degrees off, moving, and getting further away. */ const BACK = { angle: 1.75, off: 1.35, after: 1.2, speed: 6 } as const;
const TILT = 0.78, SE = Math.sin(TILT), CE = Math.cos(TILT), DEEP = 3.4, THICK = 0.3;
/** Outline (x right, y ahead, z up): tip, right wing, notch, left wing. The spine from tip to notch is raised. */
const P: readonly (readonly [number, number, number])[] = [[0, 1.12, 0], [0.86, -0.72, -0.06], [0, -0.34, 0.34], [-0.86, -0.72, -0.06]];

/** Angle of a target seen from the camera: 0 = straight ahead, + = to the right. */
export function bearing(g: Game, p: V3): number {
  const m = g.gfx.camera.matrixWorld.elements, me = g.vehicles.player.pos, fx = -m[8], fz = -m[10], dx = p.x - me.x, dz = p.z - me.z;
  return Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
}
export function distanceText(m: number, mph: boolean): string {
  if (mph) { const y = m * 1.09361; return y < 900 ? Math.round(y / 10) * 10 + ' YD' : (m / 1609.34).toFixed(1) + ' MI'; }
  return m < 995 ? Math.round(m / 10) * 10 + ' M' : (m / 1000).toFixed(1) + ' KM';
}

export class Arrow {
  readonly root = el('div', 'way'); private s = new Surface('way-c'); private dist: Txt; private name: Txt; private on: Flag; private nameOn: Flag;
  private w = 0; private h = 0; private a = 0; private sx = new Float32Array(8); private sy = new Float32Array(8); private drawn = ''; private look: ArrowLook = 'next'; private best = 1e9; private worse = 0; private t = 0; private key = 0; private back = 0; private turn: Flag; private red = false; /** The way is behind you. */ get turned(): boolean { return this.red; }
  constructor() {
    const d = el('b', 'way-d'), n = el('span', 'way-n'); this.root.append(this.s.c, el('b', 'way-u', 'TURN AROUND'), el('div', 'way-t', d, n)); this.turn = new Flag(this.root, 'back'); this.dist = new Txt(d); this.name = new Txt(n); this.on = new Flag(this.root, 'on'); this.nameOn = new Flag(n, 'show');
  }
  resize(w: number, h: number): void { this.w = w; this.h = h; this.drawn = ''; }
  get visible(): boolean { return this.on.on; }
  hide(): void { this.on.set(false); this.best = 1e9; this.worse = 0; this.back = 0; if (this.red) { this.red = false; this.turn.set(false); this.drawn = ''; } }

  /** `aim` is the street to take, `to` is the place itself (its distance is what is written). */
  update(g: Game, dt: number, to: V3, look: ArrowLook, name = '', id = 0, wrong?: boolean, aim: V3 = to): void {
    if (this.on.set(true)) { this.a = bearing(g, aim); this.drawn = ''; }
    const me = g.vehicles.player.pos, d = Math.hypot(to.x - me.x, to.z - me.z); this.t += dt;
    if (id !== this.key || look !== this.look) { this.key = id; this.look = look; this.best = d; this.worse = 0; this.drawn = ''; anim(this.root, [{ transform: 'translateX(-50%) scale(1.3)' }, { transform: 'translateX(-50%) scale(1)' }], 300); }
    // further away for six seconds: it pulses, and that is all the nagging there is
    if (d < this.best + 4) { this.best = Math.min(this.best, d); this.worse = 0; } else if ((this.worse += dt) > 14) { this.best = d; this.worse = 0; }
    this.dist.set(distanceText(d, g.settings.v.units === 'mph')); this.name.set(name); this.nameOn.set(!!name);
    // behind you: red, bigger, words. It stays until the target is clearly in front again, so it never flickers
    const off = Math.abs(bearing(g, aim)); if (off > BACK.angle && g.vehicles.player.speed > BACK.speed && (aim !== to || this.worse > 0)) this.back += dt; else if (off < BACK.off) this.back = 0; const red = wrong ?? this.back > BACK.after;
    if (red !== this.red) { this.red = red; this.turn.set(red); this.drawn = ''; if (red) anim(this.root, [{ transform: 'translateX(-50%) scale(1.5)' }, { transform: 'translateX(-50%) scale(1)' }], 360); }
    let e = bearing(g, aim) - this.a; e = Math.atan2(Math.sin(e), Math.cos(e)); this.a += e * Math.min(1, dt * 11);
    const pulse = red || this.worse > 6 ? Math.round((0.5 + 0.5 * Math.sin(this.t * 9)) * 12) : 0, sig = `${Math.round(this.a * 60)} ${pulse} ${palVersion} ${red ? 1 : 0}`;
    if (sig !== this.drawn && this.w) { this.drawn = sig; this.s.fit(this.w, this.h); this.draw(this.a, 1 + pulse * 0.014); }
  }
  private poly(x: CanvasRenderingContext2D, a: number, b: number, c: number, d = -1): void { const X = this.sx, Y = this.sy; x.beginPath(); x.moveTo(X[a], Y[a]); x.lineTo(X[b], Y[b]); x.lineTo(X[c], Y[c]); if (d >= 0) x.lineTo(X[d], Y[d]); x.closePath(); }
  private draw(a: number, k: number): void {
    const x = this.s.begin(), W = this.w, H = this.h, S = H * 0.5 * k, cs = Math.cos(a), sn = Math.sin(a), X = this.sx, Y = this.sy;
    const put = (i: number, px: number, py: number, pz: number) => { const u = px * cs + py * sn, v = -px * sn + py * cs, f = DEEP / (DEEP + v * CE - pz * SE); X[i] = W / 2 + u * S * f; Y[i] = H * 0.55 - (v * SE + pz * CE) * S * f; };
    for (let i = 0; i < 4; i++) { put(i, P[i][0], P[i][1], P[i][2]); put(i + 4, P[i][0], P[i][1], (i === 2 ? 0.02 : P[i][2]) - THICK); }
    const main = this.red ? pal.bad : this.look === 'site' ? pal.heat : this.look === 'finish' ? '#ffffff' : pal.boost, wall = (i: number) => this.poly(x, i, (i + 1) & 3, ((i + 1) & 3) + 4, i + 4); x.lineJoin = 'round';
    // dark outline and body: reads on neon as well as on black sky
    x.strokeStyle = 'rgba(5,5,18,.9)'; x.lineWidth = H * 0.12; for (let i = 0; i < 4; i++) { wall(i); x.stroke(); }
    for (let i = 0; i < 4; i++) { wall(i); x.fillStyle = '#10122e'; x.fill(); x.fillStyle = main; x.globalAlpha = 0.42; x.fill(); x.globalAlpha = 1; }
    // two top faces; the one turned to the lamp is brighter
    for (let f = 0; f < 2; f++) {
      const p = f ? 2 : 1, q = f ? 3 : 2, side = f ? -1 : 1, b = 0.5 + 0.5 * side * (-cs * 0.75 - sn * 0.35);
      this.poly(x, 0, p, q); x.fillStyle = main; x.fill(); if (this.look !== 'next' && !this.red) { x.save(); x.clip(); this.pattern(x, p, q, f); x.restore(); this.poly(x, 0, p, q); }
      x.fillStyle = b > 0.5 ? `rgba(255,255,255,${((b - 0.5) * (this.look === 'site' || this.red ? 0.45 : 1.1)).toFixed(2)})` : `rgba(6,8,40,${((0.5 - b) * 1.15).toFixed(2)})`; x.fill();
    }
    x.strokeStyle = '#fff'; x.lineWidth = Math.max(1, H * 0.028); this.poly(x, 0, 1, 2, 3); x.stroke(); x.globalAlpha = 0.55; x.beginPath(); x.moveTo(X[0], Y[0]); x.lineTo(X[2], Y[2]); x.stroke(); x.globalAlpha = 1;
  }
  /** Checks or hazard bars laid out from tip to tail, so they turn with the arrow. */
  private pattern(x: CanvasRenderingContext2D, a: number, b: number, odd: number): void {
    const X = this.sx, Y = this.sy, px = (s: number, t: number) => X[0] + ((X[a] - X[0]) * (1 - t) + (X[b] - X[0]) * t) * s, py = (s: number, t: number) => Y[0] + ((Y[a] - Y[0]) * (1 - t) + (Y[b] - Y[0]) * t) * s, fin = this.look === 'finish', n = fin ? 5 : 8, m = fin ? 2 : 1;
    x.fillStyle = fin ? pal.mayhem : '#1b0f12';
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (fin ? (i + j + odd) & 1 : i === 4 || i === 6) { const s0 = i / n, s1 = (i + 1) / n, t0 = j / m, t1 = (j + 1) / m; x.beginPath(); x.moveTo(px(s0, t0), py(s0, t0)); x.lineTo(px(s1, t0), py(s1, t0)); x.lineTo(px(s1, t1), py(s1, t1)); x.lineTo(px(s0, t1), py(s0, t1)); x.fill(); }
  }
}
