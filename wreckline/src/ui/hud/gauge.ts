/**
 * The driver's instrument for keys and pad: a thin ring for the revs, the speed large in the middle, the boost as a second thin ring outside, three mayhem cells in the gap at the bottom.
 * One canvas. The face is baked once; per frame only the arcs and the digits are drawn.
 */
import type { Game, RaceView } from '../../core/contracts';
import { clamp01, damp } from '../../core/math';
import { CAR_VOICE, Gearbox } from '../../audio/gearbox';
import { font } from '../fonts';
import { pal, palVersion, rgba } from '../palette';
import { Surface, TAU, deg } from './canvas';
import { diamonds } from './dash';

const A0 = deg(135), SWEEP = deg(270), RED = 0.86;         // dial: 7 o'clock round to 5 o'clock

export class Gauge {
  readonly s = new Surface('gauge-c'); private glyph = new Surface(''); private gw = 0; private gh = 0; private sig = ''; private mph = false;
  private face = new Surface('');
  private size = 0; private pv = -1;
  private rpm = 0.12; gear = 1; private box = new Gearbox(); /** 0..1 of the bar */ boost = 0; private boostMax = 1; /** mayhem 0..3 */ cells = 0; /** speed on the clock, in the chosen unit */ kmh = 0; /** No mayhem cells. */ bare = false; /** false = somebody else draws, only the readings are kept fresh */ shown = true;
  private t = 0; private speed = 0; private fonts = false; private jit = 0;
  /** Rev reading 0..1, for anything that wants to match the needle. */
  get revs(): number { return this.rpm; }

  resize(px: number): void { this.size = px; this.pv = -1; }
  fontsReady(): void { this.fonts = true; this.pv = -1; }

  update(g: Game, dt: number): void {
    if (!this.size) return;
    if (this.shown && (this.s.fit(this.size, this.size) || this.pv !== palVersion)) { this.pv = palVersion; this.bake(); this.sig = ''; }
    this.t += dt;
    const v = g.vehicles.player, sp = v.drifting ? v.speed : Math.abs(v.fwdSpeed); // sideways the car is as fast as it travels, not as it points
    this.speed = v.airTime > 0.2 ? Math.max(sp, v.speed) : sp;
    // the same pretend gearbox that drives the engine sound, so needle and noise agree
    const e = this.box.update(v, CAR_VOICE[v.def.id] ?? 'muscle', Math.min(dt, 0.05), 0, 0); this.gear = e.gear;
    this.rpm = dt > 0 ? damp(this.rpm, clamp01(e.rpm), 30, dt) : this.rpm; this.jit = this.rpm > 0.93 ? Math.sin(this.t * 71) * 0.008 : 0;

    this.boostMax = damp(this.boostMax, Math.max(1, v.boostMax), 5, dt);
    this.boost = damp(this.boost, clamp01(v.boost / Math.max(1, v.boostMax)), 14, dt);
    this.cells = g.score.mayhem;
    const mph = g.settings.v.units === 'mph'; if (mph !== this.mph) { this.mph = mph; this.pv = -1; return; }
    // redraw only when something you could see has changed
    this.kmh = Math.min(999, Math.round(this.speed * (mph ? 2.23694 : 3.6))); if (!this.shown) return;
    const kmh = this.kmh, R = g.modes.view.race ?? null, burn = v.boosting || (R?.burning ?? 0) > 0;
    const sig = `${Math.round((this.rpm + this.jit) * 270)} ${Math.round(this.boost * 220)} ${kmh} ${Math.round(this.cells * 40)} ${this.gear} ${v.wrecked ? 1 : 0} ${burn ? 1 : 0} ${this.bare ? 1 : 0} ${R ? `${R.shots} ${Math.round(R.shotFill * 40)} ${Math.round(R.burning * 40)} ${Math.round(R.slip * 60)} ${R.slipReady > 0 ? Math.round(R.slipReady * 15) : 0}` : ''}`;
    if (sig === this.sig) return; this.sig = sig; this.draw(burn, kmh, v.wrecked, R);
  }

  private bake(): void {
    const S = this.size, x = (this.face.fit(S, S), this.face.begin()), c = S / 2, k = S / 160;
    x.fillStyle = 'rgba(12,14,18,.62)'; x.beginPath(); x.arc(c, c, 79 * k, 0, TAU); x.fill(); x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 1; x.stroke();
    x.lineCap = 'round'; const arc = (r: number, a: number, b: number, w: number, col: string) => { x.lineWidth = w * k; x.strokeStyle = col; x.beginPath(); x.arc(c, c, r * k, a, b); x.stroke(); };
    arc(60, A0, A0 + SWEEP * RED - deg(4), 3.4, 'rgba(255,255,255,.17)'); arc(60, A0 + SWEEP * RED + deg(2), A0 + SWEEP, 3.4, rgba(pal.bad, 0.5));
    x.lineCap = 'butt'; for (let i = 0; i <= 9; i++) { const a = A0 + (SWEEP * i) / 9, q = [Math.cos(a), Math.sin(a)]; x.strokeStyle = 'rgba(255,255,255,.38)'; x.lineWidth = Math.max(1, 1.1 * k); x.beginPath(); x.moveTo(c + q[0] * 51 * k, c + q[1] * 51 * k); x.lineTo(c + q[0] * 55 * k, c + q[1] * 55 * k); x.stroke(); }
    if (this.fonts) { x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = font('n', 550, Math.max(11, 12 * k)); x.fillStyle = 'rgba(245,246,248,.72)'; x.fillText(this.mph ? 'mph' : 'km/h', c, c + 33 * k); }
    // digits: one row bright, one row faint for the noughts in front
    const fs = 36 * k, w = (this.gw = Math.ceil(fs * 0.72)), h = (this.gh = Math.ceil(fs * 1.1)), q = (this.glyph.fit(w * 10, h * 2), this.glyph.begin()); if (!this.fonts) return; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.font = font('w', 750, fs);
    for (const [row, col] of [[0, '#f5f6f8'], [1, 'rgba(245,246,248,.18)']] as const) { q.fillStyle = col; for (let i = 0; i < 10; i++) q.fillText(String(i), w * (i + 0.5), h * (row + 0.82)); }
  }

  private draw(burn: boolean, kmh: number, dead: boolean, race: RaceView | null): void {
    const S = this.size, x = this.s.begin(), c = S / 2, k = S / 160; x.drawImage(this.face.c, 0, 0, S, S); if (dead) x.globalAlpha = 0.45;
    x.lineCap = 'round'; const arc = (r: number, a: number, b: number, w: number, col: string) => { if (b - a < 0.01) return; x.lineWidth = w * k; x.strokeStyle = col; x.beginPath(); x.arc(c, c, r * k, a, b); x.stroke(); };
    // revs
    const r = clamp01(this.rpm + this.jit), hot = r > RED; arc(60, A0, A0 + SWEEP * Math.min(r, RED) - (r >= RED ? deg(4) : 0), 3.4, '#f5f6f8'); if (hot) arc(60, A0 + SWEEP * RED + deg(2), Math.max(A0 + SWEEP * RED + deg(3), A0 + SWEEP * r), 3.4, pal.bad);
    // boost, or shots with the slipstream in the same ring
    const R = 70, dim = 'rgba(255,255,255,.15)', col = burn ? '#ffffff' : pal.boost;
    if (race) {
      const m = Math.max(1, race.shotsMax), gap = deg(3.6); for (let i = 0; i < m; i++) { const a = A0 + (SWEEP * i) / m + (i ? gap : 0), b = A0 + (SWEEP * (i + 1)) / m - (i < m - 1 ? gap : 0), L = b - a; arc(R, a, b, 3.4, dim); if (i < race.shots) arc(R, a, b, 3.4, pal.boost); else if (i === race.shots) { if (race.burning > 0) arc(R, a, a + L * race.burning, 3.4, col); else arc(R, a, a + L * clamp01(race.shotFill), 3.4, rgba(pal.boost, 0.5)); } }
      const s = race.slipReady > 0 ? clamp01(race.slipReady / 4) : clamp01(race.slip); arc(76, A0, A0 + SWEEP * s, race.slipReady > 0 ? 3 : 1.8, pal.bank);
    } else { arc(R, A0, A0 + SWEEP, 3.4, dim); arc(R, A0, A0 + SWEEP * this.boost, 3.4, col); }
    if (this.fonts) {
      const G = this.glyph, cw = 23.6 * k; for (let i = 0, q = kmh; i < 3; i++, q = Math.floor(q / 10)) x.drawImage(G.c, (q % 10) * this.gw * G.k, (q > 0 || i === 0 ? 0 : 1) * this.gh * G.k, this.gw * G.k, this.gh * G.k, c + (1 - i) * cw - this.gw / 2, c + 14 * k - this.gh * 0.82, this.gw, this.gh);
      x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = font('w', 700, Math.max(12, 15 * k)); x.fillStyle = hot ? pal.bad : '#f5f6f8'; x.fillText(dead ? '-' : this.gear < 0 ? 'R' : String(Math.min(9, this.gear)), c, c - 25 * k);
    }
    if (!this.bare) diamonds(x, c - 14 * k, c + 58 * k, 14 * k, 5 * k, this.cells);
    x.globalAlpha = 1;
  }
}
