/**
 * The instrument for thumbs: a low strip under the car instead of a round clock, so nothing stands on the road.
 * Top edge: a hair-thin line for the revs. Middle: the speed, large, and beside it three diamonds (mayhem), the unit and the gear. Bottom edge: the boost, cut into shots in a race.
 */
import type { Game } from '../../core/contracts';
import { clamp01 } from '../../core/math';
import { font } from '../fonts';
import { pal, palVersion, rgba } from '../palette';
import { Surface, pill } from './canvas';
import type { Gauge } from './gauge';

const RED = 0.86, X0 = 11, XW = 130, STEPS = 65, /** Baseline and size of the speed. */ BASE = 40, SIZE = 29, CELL = 18.6, TRACK = 'rgba(12,14,18,.44)';
export class Dash {
  readonly s = new Surface('dash-c'); private face = new Surface(''); private glyph = new Surface(''); private gw = 0; private gh = 0; private u = 1; private sig = ''; private pv = -1; private fonts = false; private t = 0; private mph = false; /** No diamonds: nothing to spend them on. */ bare = false;
  static readonly W = 152; static readonly H = 54;
  resize(u: number): void { this.u = u; this.pv = -1; }
  fontsReady(): void { this.fonts = true; this.pv = -1; }

  /** Works from the numbers the round clock has already smoothed. */
  update(g: Game, dt: number, G: Gauge): void {
    const W = Dash.W * this.u, H = Dash.H * this.u, mph = g.settings.v.units === 'mph'; this.t += dt; if (this.s.fit(W, H) || this.pv !== palVersion || mph !== this.mph) { this.pv = palVersion; this.mph = mph; this.bake(W, H); this.sig = ''; }
    const v = g.vehicles.player, R = g.modes.view.race, revs = Math.round(clamp01(G.revs) * STEPS), burn = v.boosting || (R?.burning ?? 0) > 0;
    const sig = `${this.bare ? 1 : 0} ${revs} ${G.kmh} ${G.gear} ${v.wrecked ? 1 : 0} ${Math.round(G.cells * 24)} ${R ? `${R.shots} ${Math.round(R.shotFill * 24)} ${Math.round(R.burning * 40)}` : Math.round(G.boost * 120)} ${burn ? 1 : 0}`;
    if (sig === this.sig) return; this.sig = sig; this.draw(g, G, revs / STEPS, burn, v.wrecked);
  }
  private bake(W: number, H: number): void {
    const u = this.u; this.face.fit(W, H); const x = this.face.begin(); x.scale(u, u);
    // no plate: thin dark tracks for the two lines, and a soft shadow behind every sign, so that it reads on sand and on a white wall
    pill(x, X0, 8, XW * RED - 1.5, 2.6, TRACK); pill(x, X0 + XW * RED + 1.5, 8, XW * (1 - RED) - 1.5, 2.6, rgba(pal.bad, 0.6)); this.shade(x, this.face.k);
    if (this.fonts) { x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.font = font('n', 550, 11); x.fillStyle = '#f5f6f8'; x.fillText(this.mph ? 'mph' : 'km/h', X0 + CELL * 3 + 6, BASE); }
    // digits, once, with their shadow
    const w = (this.gw = Math.ceil(CELL * u * 1.1)), h = (this.gh = Math.ceil(SIZE * u * 1.1)), q = (this.glyph.fit(w * 10, h), this.glyph.begin()); q.textAlign = 'center'; q.textBaseline = 'alphabetic'; if (!this.fonts) return;
    q.font = font('w', 750, SIZE * u); this.shade(q, this.glyph.k); q.fillStyle = '#f5f6f8'; for (let i = 0; i < 10; i++) { q.save(); q.beginPath(); q.rect(w * i, 0, w, h); q.clip(); q.fillText(String(i), w * (i + 0.5), h * 0.82); q.fillText(String(i), w * (i + 0.5), h * 0.82); q.restore(); }
  }
  private shade(x: CanvasRenderingContext2D, k: number): void { x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 3.4 * this.u * k; x.shadowOffsetY = 0.6 * this.u * k; }
  private stamp(x: CanvasRenderingContext2D, d: number, cx: number): void { const k = this.glyph.k, w = this.gw, h = this.gh, u = this.u; x.drawImage(this.glyph.c, d * w * k, 0, w * k, h * k, cx - w / u / 2, BASE - (h / u) * 0.82, w / u, h / u); }
  private draw(g: Game, G: Gauge, revs: number, burn: boolean, dead: boolean): void {
    const u = this.u, x = this.s.begin(), R = g.modes.view.race; x.drawImage(this.face.c, 0, 0, this.s.w, this.s.h); x.scale(u, u); if (dead) x.globalAlpha = 0.45;
    pill(x, X0, 8, XW * Math.min(RED, revs) - 1.5, 2.6, '#f5f6f8'); if (revs > RED) pill(x, X0 + XW * RED + 1.5, 8, XW * (revs - RED) - 1.5, 2.6, pal.bad);
    // boost: one line, or shots
    const y = 45.4, h = 3, bar = (a: number, b: number, c: string) => pill(x, X0 + XW * a, y, XW * (b - a), h, c), col = burn ? '#ffffff' : pal.boost;
    if (R) {
      const m = Math.max(1, R.shotsMax), gap = 0.014; for (let i = 0; i < m; i++) { const a = i / m + (i ? gap : 0), b = (i + 1) / m - (i < m - 1 ? gap : 0), L = b - a; bar(a, b, TRACK); if (i < R.shots) bar(a, b, pal.boost); else if (i === R.shots) { if (R.burning > 0) bar(a, a + L * R.burning, col); else bar(a, a + L * clamp01(R.shotFill), rgba(pal.boost, 0.5)); } }
    } else { bar(0, 1, TRACK); bar(0, G.boost, col); }
    if (this.fonts) {
      let q = G.kmh; for (let i = 0; i < 3; i++, q = Math.floor(q / 10)) if (q > 0 || i === 0) this.stamp(x, q % 10, X0 + CELL * (2.5 - i));
      const hot = revs > RED; if (hot) { x.beginPath(); x.roundRect(120, 19, 21, 21, 6); x.fillStyle = pal.bad; x.fill(); } x.save(); this.shade(x, this.s.k); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = font('w', 700, 14); x.fillStyle = '#f5f6f8'; x.fillText(dead ? '-' : G.gear < 0 ? 'R' : String(Math.min(9, G.gear)), 130.5, 34.6); x.restore();
    }
    if (!this.bare) diamonds(x, X0 + CELL * 3 + 11, 23.4, 13, 4.4, G.cells);
    x.globalAlpha = 1;
  }
}
/** Three mayhem cells. A full one is solid, one that is filling rises inside its outline. */
export function diamonds(x: CanvasRenderingContext2D, x0: number, y: number, step: number, r: number, cells: number): void {
  for (let i = 0; i < 3; i++) {
    const cx = x0 + i * step, f = clamp01(cells - i), path = () => { x.beginPath(); x.moveTo(cx, y - r); x.lineTo(cx + r, y); x.lineTo(cx, y + r); x.lineTo(cx - r, y); x.closePath(); };
    x.lineJoin = 'round'; x.lineWidth = r * 0.3; path(); x.fillStyle = 'rgba(12,14,18,.40)'; x.fill();
    if (f > 0) { x.save(); path(); x.clip(); x.fillStyle = f >= 0.999 ? pal.mayhem : rgba(pal.mayhem, 0.6); x.fillRect(cx - r, y + r - 2 * r * f, r * 2, r * 2 * f); x.restore(); }
    path(); x.strokeStyle = f >= 0.999 ? pal.mayhem : 'rgba(255,255,255,.72)'; x.stroke();
  }
}
