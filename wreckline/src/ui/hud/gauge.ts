/**
 * The driver's instrument: rev counter, digital speed, boost arc (outside the dial) and three mayhem cells (in the gap at the bottom).
 * One canvas. The face is baked once; per frame only the needle, two arcs and the digits are drawn.
 */
import type { Game, RaceView } from '../../core/contracts';
import { clamp01, damp } from '../../core/math';
import { CAR_VOICE, Gearbox } from '../../audio/gearbox';
import { pal, palVersion, rgba } from '../palette';
import { Surface, TAU, deg } from './canvas';

const A0 = deg(135), SWEEP = deg(270), RED = 0.86;         // dial: 7 o'clock round to 5 o'clock
const B0 = deg(128), BSWEEP = deg(212);                    // boost arc: starts low on the left, goes over the top

const SEG = 36, SEGW = (SWEEP / SEG) * 0.62, segA = (i: number) => A0 + (SWEEP * (i + 0.19)) / SEG;  // lamps in the dial

export class Gauge {
  readonly s = new Surface('gauge-c'); private lit = new Surface(''); private glyph = new Surface(''); private gw = 0; private gh = 0; private sig = ''; private mph = false; private col = { heat: '', bad: '', boost2: '', boost4: '', dead: '', may5: '', may75: '', mayOn: '' };
  private face = new Surface('');
  private size = 0; private pv = -1;
  private rpm = 0.12; gear = 1; private box = new Gearbox(); /** 0..1 of the bar */ boost = 0; private boostMax = 1; /** mayhem 0..3 */ cells = 0; /** speed on the clock, in the chosen unit */ kmh = 0; /** No mayhem cells. */ bare = false; /** false = somebody else draws, only the readings are kept fresh */ shown = true; private flash = [0, 0, 0];
  private spent = 0; private t = 0; private speed = 0; private fonts = false; private jit = 0;
  /** Rev reading 0..1, for anything that wants to match the needle. */
  get revs(): number { return this.rpm; }

  resize(px: number): void { this.size = px; this.pv = -1; }
  fontsReady(): void { this.fonts = true; this.pv = -1; }

  update(g: Game, dt: number): void {
    if (!this.size) return;
    if (this.shown && (this.s.fit(this.size, this.size) || this.pv !== palVersion)) { this.pv = palVersion; this.bake(); this.prepare(); this.sig = ''; }
    this.t += dt;
    const v = g.vehicles.player, sp = v.drifting ? v.speed : Math.abs(v.fwdSpeed); // sideways the car is as fast as it travels, not as it points
    this.speed = v.airTime > 0.2 ? Math.max(sp, v.speed) : sp;
    // the same pretend gearbox that drives the engine sound, so needle and noise agree
    const e = this.box.update(v, CAR_VOICE[v.def.id] ?? 'muscle', Math.min(dt, 0.05), 0, 0); this.gear = e.gear;
    this.rpm = dt > 0 ? damp(this.rpm, clamp01(e.rpm), 30, dt) : this.rpm; this.jit = this.rpm > 0.93 ? Math.sin(this.t * 71) * 0.008 : 0;

    this.boostMax = damp(this.boostMax, Math.max(1, v.boostMax), 5, dt);
    this.boost = damp(this.boost, clamp01(v.boost / Math.max(1, v.boostMax)), 14, dt);
    const m = g.score.mayhem;
    if (m < this.cells - 0.6) this.spent = 0.5;
    for (let i = 0; i < 3; i++) { if (m >= i + 1 && this.cells < i + 1) this.flash[i] = 1; this.flash[i] = Math.max(0, this.flash[i] - dt * 1.6); }
    this.cells = m; this.spent = Math.max(0, this.spent - dt);
    const mph = g.settings.v.units === 'mph'; if (mph !== this.mph) { this.mph = mph; this.pv = -1; return; }
    // redraw only when something you could see has changed
    this.kmh = Math.min(999, Math.round(this.speed * (mph ? 2.23694 : 3.6))); if (!this.shown) return;
    const kmh = this.kmh, R = g.modes.view.race ?? null, whole = Math.floor(m + 0.001), busy = v.boosting || (R !== null && (R.burning > 0 || R.slipReady > 0)) || this.flash[0] + this.flash[1] + this.flash[2] > 0;
    const sig = `${Math.round((this.rpm + this.jit) * 260)} ${Math.round(this.boost * 220)} ${kmh} ${Math.round(m * 40)} ${this.gear} ${v.wrecked ? 1 : 0} ${busy ? Math.floor(this.t * 60) : whole ? Math.floor(this.t * 15) : 0} ${R ? `${R.shots} ${Math.round(R.shotFill * 40)} ${Math.round(R.slip * 60)}` : ''}`;
    if (sig === this.sig) return; this.sig = sig; this.draw(v.boosting || (R?.burning ?? 0) > 0, kmh, v.wrecked, R);
  }

  private bake(): void {
    const S = this.size, x = (this.face.fit(S, S), this.face.begin()), c = S / 2, R = S * 0.395;
    // glass
    const bg = x.createRadialGradient(c, c, R * 0.1, c, c, R * 1.24);
    bg.addColorStop(0, 'rgba(8,9,30,.80)'); bg.addColorStop(0.72, 'rgba(8,9,30,.66)'); bg.addColorStop(0.93, 'rgba(10,10,34,.42)'); bg.addColorStop(1, 'rgba(10,10,34,0)');
    x.fillStyle = bg; x.beginPath(); x.arc(c, c, R * 1.24, 0, TAU); x.fill();
    // unlit segments: the dial is a row of lamps, like the tuner gauges of the time
    x.lineCap = 'butt'; x.lineWidth = R * 0.125;
    for (let i = 0; i < SEG; i++) { x.strokeStyle = i / SEG >= RED ? rgba(pal.bad, 0.26) : 'rgba(150,170,255,.13)'; x.beginPath(); x.arc(c, c, R * 0.83, segA(i), segA(i) + SEGW); x.stroke(); }
    // rim: one thin line with a bloom
    for (const [w, a] of [[R * 0.09, 0.09], [R * 0.045, 0.16], [Math.max(1, R * 0.016), 0.85]]) {
      x.strokeStyle = `rgba(190,206,255,${a})`; x.lineWidth = w; x.beginPath(); x.arc(c, c, R, A0, A0 + SWEEP); x.stroke();
    }
    // ticks 0..9, five per thousand
    for (let i = 0; i <= 45; i++) {
      const big = i % 5 === 0, a = A0 + (SWEEP * i) / 45, r0 = R * (big ? 0.9 : 0.94), hot = i / 45 >= RED - 0.001;
      x.strokeStyle = hot ? '#fff' : big ? 'rgba(244,247,255,.95)' : 'rgba(180,196,255,.45)';
      x.lineWidth = big ? Math.max(1.4, R * 0.036) : Math.max(0.7, R * 0.014);
      x.beginPath(); x.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); x.lineTo(c + Math.cos(a) * R * 0.975, c + Math.sin(a) * R * 0.975); x.stroke();
    }
    if (this.fonts) {
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const fs = Math.max(11, R * 0.17); x.font = `italic 700 ${fs}px "Barlow Condensed"`;
      for (let i = 0; i <= 9; i++) {
        const a = A0 + (SWEEP * i) / 9, r = R * 0.655;
        if (fs < 14 && (i % 3 || i === 0)) continue;         // small dials keep 3 6 9 so numerals stay readable
        x.fillStyle = i / 9 >= RED ? pal.bad : 'rgba(190,206,255,.9)';
        x.fillText(String(i), c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
    }
    if (this.fonts) {
      x.save(); x.translate(c - R * 0.02, c + R * 0.02); x.transform(1, 0, -0.18, 1, 0, 0); x.font = `700 ${Math.max(11, R * 0.175)}px "Barlow Condensed"`; x.fillStyle = 'rgba(190,206,255,.85)'; x.fillText(this.mph ? 'MPH' : 'KM/H', -R * 0.1, R * 0.45); x.restore();
    }
    // boost track with chevron notches: the shape says boost even without the colour
    x.lineCap = 'butt'; x.strokeStyle = 'rgba(16,20,58,.88)'; x.lineWidth = R * 0.17; x.beginPath(); x.arc(c, c, R * 1.135, B0, B0 + BSWEEP); x.stroke();
    x.strokeStyle = rgba(pal.boost, 0.3); x.lineWidth = Math.max(0.8, R * 0.012); x.beginPath(); x.arc(c, c, R * 1.215, B0, B0 + BSWEEP); x.stroke();
  }

  /** Things that are the same every frame: all lamps lit, and the digits. Per frame they are only copied. */
  private prepare(): void {
    const S = this.size, R = S * 0.395, c = S / 2, x = (this.lit.fit(S, S), this.lit.begin()), cool = Math.round(SEG * 0.42);
    this.col = { heat: rgba(pal.heat, 0.13), bad: rgba(pal.bad, 0.13), boost2: rgba(pal.boost, 0.2), boost4: rgba(pal.boost, 0.42), dead: 'rgba(119,128,168,.13)', may5: rgba(pal.mayhem, 0.5), may75: rgba(pal.mayhem, 0.75), mayOn: rgba(pal.mayhem, 0.3) };
    x.lineCap = 'butt'; x.lineWidth = R * 0.125;
    for (let i = 0; i < SEG; i++) { x.strokeStyle = i >= SEG * RED ? pal.bad : i < cool ? '#dfe6ff' : pal.heat; x.beginPath(); x.arc(c, c, R * 0.83, segA(i), segA(i) + SEGW); x.stroke(); }
    // glyph sheet, 13 cells wide: 0-9 big white, then a second row for the gear (1-9, R, -) in heat and a third in danger red
    const fs = R * 0.64, gs = Math.max(11, R * 0.2), w = (this.gw = Math.ceil(fs * 0.86)), h = (this.gh = Math.ceil(fs * 1.35)), q = (this.glyph.fit(w * 12, h * 3), this.glyph.begin());
    q.textAlign = 'center'; q.textBaseline = 'middle'; const put = (t: string, i: number, row: number) => { q.save(); q.translate(w * (i + 0.5), h * (row + 0.5)); q.transform(1, 0, -0.18, 1, 0, 0); q.fillText(t, 0, 0); q.restore(); };
    if (!this.fonts) return; q.font = `400 ${fs}px Anton`; q.fillStyle = '#f4f7ff'; for (let i = 0; i < 10; i++) put(String(i), i, 0);
    q.font = `400 ${gs}px Anton`; for (const [row, col] of [[1, pal.heat], [2, pal.bad]] as const) { q.fillStyle = col; for (let i = 1; i < 10; i++) put(String(i), i, row); put('R', 10, row); put('-', 11, row); }
  }
  private stamp(x: CanvasRenderingContext2D, i: number, row: number, px: number, py: number): void { const k = this.glyph.k, w = this.gw, h = this.gh; x.drawImage(this.glyph.c, i * w * k, row * h * k, w * k, h * k, px - w / 2, py - h / 2, w, h); }

  private draw(boosting: boolean, kmh: number, dead: boolean, race: RaceView | null): void {
    const S = this.size, x = this.s.begin(), c = S / 2, R = S * 0.395;
    x.drawImage(this.face.c, 0, 0, S, S);
    // --- rev fill
    const r = clamp01(this.rpm + this.jit), a = A0 + SWEEP * r, hot = r > RED;
    const col = dead ? '#7780a8' : hot ? pal.bad : pal.heat;
    const lit = Math.min(SEG, Math.round(r * SEG)), C = this.col;
    x.lineCap = 'butt';
    if (lit > 0) {
      x.strokeStyle = dead ? C.dead : hot ? C.bad : C.heat; x.lineWidth = R * 0.34; x.beginPath(); x.arc(c, c, R * 0.83, A0, a); x.stroke();      // bloom
      x.save(); x.beginPath(); x.moveTo(c, c); x.arc(c, c, R, A0, segA(lit) - SEGW * 0.2); x.closePath(); x.clip(); if (dead) x.globalAlpha = 0.4; x.drawImage(this.lit.c, 0, 0, S, S); x.restore();
    }
    // --- boost arc
    const full = B0 + BSWEEP * this.boost, rb = R * 1.135;
    if (race) this.shots(x, c, R, race);
    else if (this.boost > 0.004) {
      x.strokeStyle = boosting ? C.boost4 : C.boost2; x.lineWidth = R * 0.3; x.beginPath(); x.arc(c, c, rb, B0, full); x.stroke();
      x.strokeStyle = pal.boost; x.lineWidth = R * 0.105; x.beginPath(); x.arc(c, c, rb, B0, full); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = Math.max(1, R * 0.026); x.beginPath(); x.arc(c, c, rb + R * 0.02, B0, full); x.stroke();
      // tip
      x.fillStyle = '#fff'; x.beginPath(); x.arc(c + Math.cos(full) * rb, c + Math.sin(full) * rb, R * 0.062, 0, TAU); x.fill();
    }
    // chevrons on top; they run forward while boosting
    x.strokeStyle = 'rgba(8,9,30,.85)'; x.lineWidth = Math.max(1.2, R * 0.032); x.lineJoin = 'miter';
    if (!race) { const n = Math.round(9 * this.boostMax), run = boosting ? (this.t * 2.2) % 1 : 0;
    x.beginPath();
    for (let i = 0; i < n; i++) {
      const b = B0 + (BSWEEP * (i + run)) / n, d = deg(3.6);
      if (b < B0 + d || b > B0 + BSWEEP - d) continue;
      x.moveTo(c + Math.cos(b - d) * (rb - R * 0.055), c + Math.sin(b - d) * (rb - R * 0.055));
      x.lineTo(c + Math.cos(b) * rb, c + Math.sin(b) * rb);
      x.lineTo(c + Math.cos(b - d) * (rb + R * 0.055), c + Math.sin(b - d) * (rb + R * 0.055));
    }
    x.stroke(); }
    // --- needle
    const nx = Math.cos(a), ny = Math.sin(a), r0 = R * 0.6, r1 = R * 1.0;
    x.lineCap = 'round';
    x.globalAlpha = 0.35; x.strokeStyle = col; x.lineWidth = R * 0.12; x.beginPath(); x.moveTo(c + nx * r0, c + ny * r0); x.lineTo(c + nx * r1, c + ny * r1); x.stroke(); x.globalAlpha = 1;
    x.fillStyle = '#fff'; x.beginPath();
    x.moveTo(c + nx * r1, c + ny * r1); x.lineTo(c + nx * r0 - ny * R * 0.032, c + ny * r0 + nx * R * 0.032); x.lineTo(c + nx * r0 + ny * R * 0.032, c + ny * r0 - nx * R * 0.032); x.fill();
    // --- digits
    if (this.fonts) {
      const cw = R * 0.64 * 0.49, n = kmh > 99 ? 3 : kmh > 9 ? 2 : 1, gx = c - R * 0.02, gy = c + R * 0.02; if (dead) x.globalAlpha = 0.5;
      for (let i = 0, q = kmh; i < n; i++, q = Math.floor(q / 10)) this.stamp(x, q % 10, 0, gx + ((n - 1) / 2 - i) * cw, gy);
      this.stamp(x, dead ? 11 : this.gear < 0 ? 10 : Math.min(9, this.gear), hot ? 2 : 1, gx + R * 0.3 - R * 0.08, gy + R * 0.45); x.globalAlpha = 1;
    }
    // --- mayhem: three diamond-ended cells in the gap
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6), whole = Math.floor(this.cells + 0.001);
    const w = R * 0.4, h = R * 0.2, gap = R * 0.06, y = c + R * 0.93, sk = R * 0.09;
    for (let i = 0; i < 3 && !this.bare; i++) {
      const cx = c + (i - 1) * (w + gap), fill = clamp01(this.cells - i), on = i < whole;
      const path = (k: number) => { const hw = (w / 2) * k, hh = (h / 2) * k; x.beginPath(); x.moveTo(cx - hw + sk, y - hh); x.lineTo(cx + hw, y - hh); x.lineTo(cx + hw - sk + sk * 0.6, y); x.lineTo(cx + hw - sk, y + hh); x.lineTo(cx - hw, y + hh); x.lineTo(cx - hw + sk * 0.4, y); x.closePath(); };
      if (on) { path(1.35 + 0.12 * pulse); x.globalAlpha = 0.7 + 0.3 * pulse; x.fillStyle = C.mayOn; x.fill(); x.globalAlpha = 1; }
      path(1); x.fillStyle = 'rgba(8,9,30,.8)'; x.fill();
      if (fill > 0) {
        x.save(); path(1); x.clip(); x.fillStyle = on ? pal.mayhem : C.may5; x.fillRect(cx - w / 2, y - h / 2, w * fill, h);
        if (on) { x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(cx - w / 2, y - h / 2, w, h * 0.3); }
        x.restore();
      }
      if (this.flash[i] > 0) { path(1 + this.flash[i] * 0.9); x.strokeStyle = `rgba(255,255,255,${this.flash[i]})`; x.lineWidth = R * 0.03; x.stroke(); }
      path(1); x.strokeStyle = on ? '#fff' : C.may75; x.lineWidth = Math.max(1, R * 0.02); x.stroke();
    }
  }
  /** In a race the arc is cut into nitro shots, with the slipstream filling a thin ring outside. */
  private shots(x: CanvasRenderingContext2D, c: number, R: number, q: RaceView): void {
    const m = Math.max(1, q.shotsMax), gap = deg(3.4), rb = R * 1.135, run = Math.floor(this.t * 30) & 1; x.lineCap = 'butt';
    for (let i = 0; i < m; i++) {
      const a = B0 + (BSWEEP * i) / m + gap, b = B0 + (BSWEEP * (i + 1)) / m - gap, full = i < q.shots, burn = i === q.shots && q.burning > 0, f = full ? 1 : burn ? q.burning : i === q.shots ? clamp01(q.shotFill) : 0; if (f <= 0.01) continue; const e = a + (b - a) * f;
      if (full || burn) { x.strokeStyle = burn ? this.col.boost4 : this.col.boost2; x.lineWidth = R * 0.3; x.beginPath(); x.arc(c, c, rb, a, e); x.stroke(); }
      x.strokeStyle = burn && run ? '#fff' : pal.boost; x.globalAlpha = full || burn ? 1 : 0.45; x.lineWidth = R * 0.115; x.beginPath(); x.arc(c, c, rb, a, e); x.stroke(); x.globalAlpha = 1;
      if (full) { x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = Math.max(1, R * 0.026); x.beginPath(); x.arc(c, c, rb + R * 0.02, a, e); x.stroke(); }
    }
    x.fillStyle = 'rgba(8,9,30,1)'; for (let i = 1; i < m; i++) { const a = B0 + (BSWEEP * i) / m; x.save(); x.translate(c + Math.cos(a) * rb, c + Math.sin(a) * rb); x.rotate(a); x.fillRect(-R * 0.1, -R * 0.045, R * 0.2, R * 0.09); x.restore(); }
    const s = q.slipReady > 0 ? clamp01(q.slipReady / 4) : clamp01(q.slip); if (s > 0.01) { x.strokeStyle = q.slipReady > 0 ? (run ? '#fff' : pal.bank) : pal.bank; x.lineWidth = R * (q.slipReady > 0 ? 0.075 : 0.05); x.beginPath(); x.arc(c, c, R * 1.225, B0, B0 + BSWEEP * s); x.stroke(); }
  }
}
