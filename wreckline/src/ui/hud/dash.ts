/**
 * The instrument for thumbs: a low strip under the car instead of a round clock, so nothing stands on the road.
 * Rising lamps = revs, thin bar = boost (cut into shots in a race), big number = speed, three diamonds = mayhem.
 */
import type { Game } from '../../core/contracts';
import { clamp01 } from '../../core/math';
import { pal, palVersion, rgba } from '../palette';
import { Surface } from './canvas';
import type { Gauge } from './gauge';

const N = 26, RED = 0.86;
export class Dash {
  readonly s = new Surface('dash-c'); private lit = new Surface(''); private face = new Surface(''); private glyph = new Surface(''); private gw = 0; private gh = 0; private u = 1; private sig = ''; private pv = -1; private fonts = false; private t = 0; private mph = false; /** No diamonds: nothing to spend them on. */ bare = false;
  static readonly W = 152; static readonly H = 54;
  resize(u: number): void { this.u = u; this.pv = -1; }
  fontsReady(): void { this.fonts = true; this.pv = -1; }

  /** Works from the numbers the round clock has already smoothed. */
  update(g: Game, dt: number, G: Gauge): void {
    const W = Dash.W * this.u, H = Dash.H * this.u, mph = g.settings.v.units === 'mph'; this.t += dt; if (this.s.fit(W, H) || this.pv !== palVersion || mph !== this.mph) { this.pv = palVersion; this.mph = mph; this.bake(W, H); this.sig = ''; }
    const v = g.vehicles.player, R = g.modes.view.race, lamps = Math.round(clamp01(G.revs) * N), whole = Math.floor(G.cells + 0.001), burn = v.boosting || (R?.burning ?? 0) > 0;
    const sig = `${this.bare ? 1 : 0} ${lamps} ${G.kmh} ${G.gear} ${v.wrecked ? 1 : 0} ${Math.round(G.cells * 24)} ${R ? `${R.shots} ${Math.round(R.shotFill * 24)} ${Math.round(R.burning * 40)}` : Math.round(G.boost * 90)} ${burn ? Math.floor(this.t * 30) : whole ? Math.floor(this.t * 12) : 0}`;
    if (sig === this.sig) return; this.sig = sig; this.draw(g, G, lamps, whole, burn, v.wrecked);
  }
  private lamp(x: CanvasRenderingContext2D, i: number): void { const k = i / (N - 1), h = 4 + 10 * k * k, px = 5 + i * 5.55, y = 16.5; x.beginPath(); x.moveTo(px + h * 0.22, y - h); x.lineTo(px + h * 0.22 + 3.9, y - h); x.lineTo(px + 3.9, y); x.lineTo(px, y); x.closePath(); x.fill(); }
  private bake(W: number, H: number): void {
    const u = this.u; for (const f of [this.face, this.lit]) f.fit(W, H); let x = this.face.begin(); x.scale(u, u);
    x.fillStyle = 'rgba(8,9,28,.58)'; x.beginPath(); x.moveTo(8, 1); x.lineTo(152, 1); x.lineTo(144, 53.5); x.lineTo(0, 53.5); x.closePath(); x.fill(); x.strokeStyle = 'rgba(160,182,255,.22)'; x.lineWidth = 1; x.stroke();
    for (let i = 0; i < N; i++) { x.fillStyle = i / N >= RED ? rgba(pal.bad, 0.3) : 'rgba(160,182,255,.17)'; this.lamp(x, i); }
    if (this.fonts) { x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.font = 'italic 700 11px "Barlow Condensed"'; x.fillStyle = 'rgba(200,212,255,.9)'; x.fillText(this.mph ? 'MPH' : 'KM/H', 119, 49); }
    x = this.lit.begin(); x.scale(u, u); for (let i = 0; i < N; i++) { x.fillStyle = i / N >= RED ? pal.bad : i < N * 0.42 ? '#dfe6ff' : pal.heat; this.lamp(x, i); }
    const fs = 24 * u, w = (this.gw = Math.ceil(fs * 0.86)), h = (this.gh = Math.ceil(fs * 1.35)), q = (this.glyph.fit(w * 12, h * 2), this.glyph.begin()); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#f4f7ff'; if (!this.fonts) return;
    const put = (t: string, i: number, row: number) => { q.save(); q.translate(w * (i + 0.5), h * (row + 0.5)); q.transform(1, 0, -0.18, 1, 0, 0); q.fillText(t, 0, 0); q.restore(); };
    q.font = `400 ${fs}px Anton`; for (let i = 0; i < 10; i++) put(String(i), i, 0); q.font = `400 ${13 * u}px Anton`; q.fillStyle = pal.heat; for (let i = 1; i < 10; i++) put(String(i), i, 1); put('R', 10, 1); put('-', 11, 1);
  }
  private stamp(x: CanvasRenderingContext2D, i: number, row: number, px: number, py: number): void { const k = this.glyph.k, w = this.gw, h = this.gh, u = this.u; x.drawImage(this.glyph.c, i * w * k, row * h * k, w * k, h * k, px - w / u / 2, py - h / u / 2, w / u, h / u); }
  private draw(g: Game, G: Gauge, lamps: number, whole: number, burn: boolean, dead: boolean): void {
    const u = this.u, x = this.s.begin(), R = g.modes.view.race; x.drawImage(this.face.c, 0, 0, this.s.w, this.s.h); x.scale(u, u); if (dead) x.globalAlpha = 0.45;
    if (lamps > 0) { x.save(); x.beginPath(); x.rect(0, 0, 5 + lamps * 5.55 + 1.5, 18); x.clip(); x.drawImage(this.lit.c, 0, 0, Dash.W, Dash.H); x.restore(); }
    // boost: one bar, or shots
    const bx = 7, bw = 138, y = 20.5, h = 4.6, bar = (a: number, b: number, col: string) => { if (b <= a) return; x.fillStyle = col; x.beginPath(); x.moveTo(bx + bw * a, y); x.lineTo(bx + bw * b, y); x.lineTo(bx + bw * b - 1.2, y + h); x.lineTo(bx + bw * a - 1.2, y + h); x.fill(); };
    if (R) {
      const m = Math.max(1, R.shotsMax), gap = 0.012; for (let i = 0; i < m; i++) { const a = i / m + gap, b = (i + 1) / m - gap, L = b - a; bar(a, b, 'rgba(3,4,16,.8)'); if (i < R.shots) bar(a, b, pal.boost); else if (i === R.shots) { if (R.burning > 0) bar(a, a + L * R.burning, Math.floor(this.t * 30) & 1 ? '#fff' : pal.boost); else bar(a, a + L * clamp01(R.shotFill), rgba(pal.boost, 0.45)); } }
    } else { bar(0, 1, 'rgba(3,4,16,.8)'); bar(0, G.boost, burn && Math.floor(this.t * 30) & 1 ? '#fff' : pal.boost); }
    // speed and gear
    let q = G.kmh; const n = q > 99 ? 3 : q > 9 ? 2 : 1; if (this.fonts) { for (let i = 0; i < n; i++, q = Math.floor(q / 10)) this.stamp(x, q % 10, 0, 108 - i * 12.2, 41.2); this.stamp(x, dead ? 11 : G.gear < 0 ? 10 : Math.min(9, G.gear), 1, 126, 34.5); }
    // mayhem
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
    for (let i = 0; i < 3 && !this.bare; i++) {
      const cx = 14 + i * 16, cy = 40, on = i < whole, r = 6.6, f = clamp01(G.cells - i), path = (k: number) => { x.beginPath(); x.moveTo(cx, cy - r * k); x.lineTo(cx + r * k, cy); x.lineTo(cx, cy + r * k); x.lineTo(cx - r * k, cy); x.closePath(); };
      if (on) { path(1.35 + 0.15 * pulse); x.fillStyle = rgba(pal.mayhem, 0.35); x.fill(); } path(1); x.fillStyle = 'rgba(3,4,16,.8)'; x.fill();
      if (f > 0) { x.save(); path(1); x.clip(); x.fillStyle = on ? pal.mayhem : rgba(pal.mayhem, 0.5); x.fillRect(cx - r, cy + r - 2 * r * f, r * 2, r * 2 * f); x.restore(); } path(1); x.strokeStyle = on ? '#fff' : rgba(pal.mayhem, 0.75); x.lineWidth = 1.1; x.stroke();
    }
    x.globalAlpha = 1;
  }
}
