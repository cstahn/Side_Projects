/**
 * The driver's instrument: rev counter, digital speed, boost arc (outside the dial) and three mayhem cells (in the gap at the bottom).
 * One canvas. The face is baked once; per frame only the needle, two arcs and the digits are drawn.
 */
import type { Game } from '../../core/contracts';
import { clamp01, damp, lerp } from '../../core/math';
import { pal, palVersion, rgba } from '../palette';
import { Surface, TAU, deg } from './canvas';

const A0 = deg(135), SWEEP = deg(270), RED = 0.82;         // dial: 7 o'clock round to 5 o'clock
const B0 = deg(128), BSWEEP = deg(212);                    // boost arc: starts low on the left, goes over the top
const GEARS = [0, 0.17, 0.33, 0.5, 0.68, 0.86, 1.12];

const SEG = 36, SEGW = (SWEEP / SEG) * 0.62, segA = (i: number) => A0 + (SWEEP * (i + 0.19)) / SEG;  // lamps in the dial

export class Gauge {
  readonly s = new Surface('gauge-c');
  private face = new Surface('');
  private size = 0; private pv = -1;
  private rpm = 0.12; private gear = 1; private shift = 0; private boost = 0; private boostMax = 1; private cells = 0; private flash = [0, 0, 0];
  private spent = 0; private t = 0; private speed = 0; private fonts = false; private jit = 0;
  /** Rev reading 0..1, for anything that wants to match the needle. */
  get revs(): number { return this.rpm; }

  resize(px: number): void { this.size = px; this.pv = -1; }
  fontsReady(): void { this.fonts = true; this.pv = -1; }

  update(g: Game, dt: number): void {
    if (!this.size) return;
    if (this.s.fit(this.size, this.size) || this.pv !== palVersion) { this.pv = palVersion; this.bake(); }
    this.t += dt;
    const v = g.vehicles.player, h = v.def.handling, sp = Math.abs(v.fwdSpeed);
    this.speed = v.airTime > 0.2 ? Math.max(sp, v.speed) : sp;
    // --- a believable gearbox: nothing in the sim exposes revs, so they come from speed, throttle and wheelspin
    const f = sp / Math.max(1, h.topSpeed);
    let gr = this.gear;
    if (f > GEARS[gr] * 0.985 && gr < 6) { gr++; this.shift = 0.16; }
    else if (gr > 1 && f < GEARS[gr - 1] * 0.86) { gr--; this.shift = -0.1; }
    this.gear = gr;
    let want = lerp(gr === 1 ? 0.12 : 0.42, 0.93, clamp01((f - GEARS[gr - 1]) / (GEARS[gr] - GEARS[gr - 1])));
    if (this.shift > 0) { this.shift -= dt; want *= 0.72; } else if (this.shift < 0) this.shift = Math.min(0, this.shift + dt);
    if (v.grounded === 0 || v.drifting) want = Math.max(want, 0.72 + 0.2 * v.input.throttle);
    if (v.boosting) want = Math.min(1, want + 0.07);
    if (v.input.throttle < 0.1 && !v.boosting) want *= 0.86;
    if (v.wrecked) want = 0;
    this.jit = want > 0.88 ? Math.sin(this.t * 71) * 0.008 : 0;
    this.rpm = damp(this.rpm, want, this.shift > 0 ? 26 : 11, dt);

    this.boostMax = damp(this.boostMax, Math.max(1, v.boostMax), 5, dt);
    this.boost = damp(this.boost, clamp01(v.boost / Math.max(1, v.boostMax)), 14, dt);
    const m = g.score.mayhem;
    if (m < this.cells - 0.6) this.spent = 0.5;
    for (let i = 0; i < 3; i++) { if (m >= i + 1 && this.cells < i + 1) this.flash[i] = 1; this.flash[i] = Math.max(0, this.flash[i] - dt * 1.6); }
    this.cells = m; this.spent = Math.max(0, this.spent - dt);
    this.draw(v.boosting, g.settings.v.units === 'mph', v.wrecked);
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
        x.fillStyle = i >= 8 ? pal.bad : 'rgba(190,206,255,.9)';
        x.fillText(String(i), c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
    }
    // boost track with chevron notches: the shape says boost even without the colour
    x.lineCap = 'butt'; x.strokeStyle = 'rgba(16,20,58,.88)'; x.lineWidth = R * 0.17; x.beginPath(); x.arc(c, c, R * 1.135, B0, B0 + BSWEEP); x.stroke();
    x.strokeStyle = rgba(pal.boost, 0.3); x.lineWidth = Math.max(0.8, R * 0.012); x.beginPath(); x.arc(c, c, R * 1.215, B0, B0 + BSWEEP); x.stroke();
  }

  private draw(boosting: boolean, mph: boolean, dead: boolean): void {
    const S = this.size, x = this.s.begin(), c = S / 2, R = S * 0.395;
    x.drawImage(this.face.c, 0, 0, S, S);
    // --- rev fill
    const r = clamp01(this.rpm + this.jit), a = A0 + SWEEP * r, hot = r > RED;
    const col = dead ? '#7780a8' : hot ? pal.bad : pal.heat;
    const lit = Math.min(SEG, Math.round(r * SEG)), redFrom = Math.ceil(SEG * RED), sweep = (from: number, to: number, k: number, w: number, st: string) => { if (to <= from) return; x.strokeStyle = st; x.lineWidth = w; x.beginPath(); for (let i = from; i < to; i++) { const q = segA(i); x.moveTo(c + Math.cos(q) * k, c + Math.sin(q) * k); x.arc(c, c, k, q, q + SEGW); } x.stroke(); };
    x.lineCap = 'butt';
    if (lit > 0) {
      const base = dead ? '#7780a8' : pal.heat, cut = Math.min(lit, redFrom), cool = Math.min(cut, Math.round(SEG * 0.42));
      x.strokeStyle = rgba(col, 0.13); x.lineWidth = R * 0.34; x.beginPath(); x.arc(c, c, R * 0.83, A0, a); x.stroke();      // bloom
      sweep(0, cool, R * 0.83, R * 0.125, dead ? base : '#dfe6ff'); sweep(cool, cut, R * 0.83, R * 0.125, base); sweep(redFrom, lit, R * 0.83, R * 0.125, pal.bad);
    }
    // --- boost arc
    const full = B0 + BSWEEP * this.boost, rb = R * 1.135;
    if (this.boost > 0.004) {
      const glow = boosting ? 0.42 : 0.2;
      x.strokeStyle = rgba(pal.boost, glow); x.lineWidth = R * 0.3; x.beginPath(); x.arc(c, c, rb, B0, full); x.stroke();
      x.strokeStyle = pal.boost; x.lineWidth = R * 0.105; x.beginPath(); x.arc(c, c, rb, B0, full); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = Math.max(1, R * 0.026); x.beginPath(); x.arc(c, c, rb + R * 0.02, B0, full); x.stroke();
      // tip
      x.fillStyle = '#fff'; x.beginPath(); x.arc(c + Math.cos(full) * rb, c + Math.sin(full) * rb, R * 0.062, 0, TAU); x.fill();
    }
    // chevrons on top; they run forward while boosting
    x.strokeStyle = 'rgba(8,9,30,.85)'; x.lineWidth = Math.max(1.2, R * 0.032); x.lineJoin = 'miter';
    const n = Math.round(9 * this.boostMax), run = boosting ? (this.t * 2.2) % 1 : 0;
    x.beginPath();
    for (let i = 0; i < n; i++) {
      const b = B0 + (BSWEEP * (i + run)) / n, d = deg(3.6);
      if (b < B0 + d || b > B0 + BSWEEP - d) continue;
      x.moveTo(c + Math.cos(b - d) * (rb - R * 0.055), c + Math.sin(b - d) * (rb - R * 0.055));
      x.lineTo(c + Math.cos(b) * rb, c + Math.sin(b) * rb);
      x.lineTo(c + Math.cos(b - d) * (rb + R * 0.055), c + Math.sin(b - d) * (rb + R * 0.055));
    }
    x.stroke();
    // --- needle
    const nx = Math.cos(a), ny = Math.sin(a), r0 = R * 0.6, r1 = R * 1.0;
    x.lineCap = 'round';
    x.strokeStyle = rgba(col, 0.35); x.lineWidth = R * 0.12; x.beginPath(); x.moveTo(c + nx * r0, c + ny * r0); x.lineTo(c + nx * r1, c + ny * r1); x.stroke();
    x.fillStyle = '#fff'; x.beginPath();
    x.moveTo(c + nx * r1, c + ny * r1); x.lineTo(c + nx * r0 - ny * R * 0.032, c + ny * r0 + nx * R * 0.032); x.lineTo(c + nx * r0 + ny * R * 0.032, c + ny * r0 - nx * R * 0.032); x.fill();
    // --- digits
    if (this.fonts) {
      const kmh = Math.round(this.speed * (mph ? 2.23694 : 3.6)), str = kmh > 999 ? '999' : String(kmh);
      const fs = R * 0.64, cw = fs * 0.49;
      x.save(); x.translate(c - R * 0.02, c + R * 0.1); x.transform(1, 0, -0.18, 1, 0, 0);
      x.font = `400 ${fs}px Anton`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const x0 = -((str.length - 1) * cw) / 2;
      if (boosting) { x.fillStyle = rgba(pal.boost, 0.35); for (let i = 0; i < str.length; i++) x.fillText(str[i], x0 + i * cw - R * 0.035, R * 0.02); }
      x.fillStyle = dead ? '#8a93bd' : '#f4f7ff';
      for (let i = 0; i < str.length; i++) x.fillText(str[i], x0 + i * cw, 0);
      const us = Math.max(10, R * 0.175);
      x.font = `700 ${us}px "Barlow Condensed"`; x.fillStyle = 'rgba(190,206,255,.85)';
      x.fillText(mph ? 'MPH' : 'KM/H', R * 0.02, R * 0.45);
      // gear, in a small lit box above the speed
      x.font = `400 ${Math.max(10, R * 0.2)}px Anton`; x.fillStyle = hot ? pal.bad : pal.heat; x.fillText(dead ? '-' : String(this.gear), 0, -R * 0.5);
      x.restore();
    }
    // --- mayhem: three diamond-ended cells in the gap
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6), whole = Math.floor(this.cells + 0.001);
    const w = R * 0.4, h = R * 0.2, gap = R * 0.06, y = c + R * 0.93, sk = R * 0.09;
    for (let i = 0; i < 3; i++) {
      const cx = c + (i - 1) * (w + gap), fill = clamp01(this.cells - i), on = i < whole;
      const path = (k: number) => { const hw = (w / 2) * k, hh = (h / 2) * k; x.beginPath(); x.moveTo(cx - hw + sk, y - hh); x.lineTo(cx + hw, y - hh); x.lineTo(cx + hw - sk + sk * 0.6, y); x.lineTo(cx + hw - sk, y + hh); x.lineTo(cx - hw, y + hh); x.lineTo(cx - hw + sk * 0.4, y); x.closePath(); };
      if (on) { path(1.35 + 0.12 * pulse); x.fillStyle = rgba(pal.mayhem, 0.22 + 0.12 * pulse); x.fill(); }
      path(1); x.fillStyle = 'rgba(8,9,30,.8)'; x.fill();
      if (fill > 0) {
        x.save(); path(1); x.clip(); x.fillStyle = on ? pal.mayhem : rgba(pal.mayhem, 0.5); x.fillRect(cx - w / 2, y - h / 2, w * fill, h);
        if (on) { x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(cx - w / 2, y - h / 2, w, h * 0.3); }
        x.restore();
      }
      if (this.flash[i] > 0) { path(1 + this.flash[i] * 0.9); x.strokeStyle = `rgba(255,255,255,${this.flash[i]})`; x.lineWidth = R * 0.03; x.stroke(); }
      path(1); x.strokeStyle = on ? '#fff' : rgba(pal.mayhem, 0.75); x.lineWidth = Math.max(1, R * 0.02); x.stroke();
    }
  }
}
