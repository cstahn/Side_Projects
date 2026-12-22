import { clamp, clamp01, lerp } from '../core/math';
import type { V3 } from '../core/types';
import type { Bank, Cut } from './bank';
import { CLIPS, LOOPS, type Slice } from './manifest';
import { ALIAS, SOUNDS, type SoundDef } from './sounds';

export const MAX_VOICES = 24, UI_VOICES = 6;
/** Where the ears are. */
export interface Ear { pos: V3; fwd: V3; vel: V3 }
export interface Placed { gain: number; pan: number; cut: number; dist: number }

/** Loudness, left-right and dullness of a sound at p, heard from ear. */
export function place(p: V3, ear: Ear, near: number, far: number, out: Placed): Placed {
  const dx = p.x - ear.pos.x, dy = p.y - ear.pos.y, dz = p.z - ear.pos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  // right of a listener looking along fwd, +Y up
  const fl = Math.hypot(ear.fwd.x, ear.fwd.z) || 1, rx = -ear.fwd.z / fl, rz = ear.fwd.x / fl, side = d > 0.01 ? (dx * rx + dz * rz) / d : 0, front = d > 0.01 ? (dx * ear.fwd.x + dz * ear.fwd.z) / d : 1;
  const a = near / (near + Math.max(0, d - near) * 1.15), edge = clamp01((far - d) / (far * 0.25));
  out.dist = d; out.gain = a * edge * (front < 0 ? lerp(1, 0.86, -front) : 1); out.pan = clamp(side * 0.85 * clamp01(d / 5), -0.85, 0.85); out.cut = clamp(20000 * Math.exp(-d / (near * 6)) * (front < 0 ? 0.8 : 1), 700, 20000);
  return out;
}

interface Strip {
  ui: boolean; gain: GainNode; filt: BiquadFilterNode | null; pan: StereoPannerNode | null; send: GainNode | null;
  src: AudioBufferSourceNode | null; def: SoundDef | null; name: string; born: number; ends: number; vol: number; rate: number;
  pos: V3 | null; keep: V3; hold: number; loud: number;
}

/** The effect mixer: 24 voices, 6 of them kept for menus and score so a pile-up can never swallow them. */
export class Voices {
  private strips: Strip[] = [];
  private lists = new Map<string, Slice[]>(); private prev = new Map<string, number>();
  private climbs = new Map<string, { n: number; t: number }>();
  private tmp: Placed = { gain: 1, pan: 0, cut: 20000, dist: 0 };
  /** Slow motion pitch, applied to world sounds only. */
  warp = 1;
  onDuck: (amount: number, seconds: number) => void = () => {};
  readonly stats = { played: 0, merged: 0, stolen: 0, refused: 0 };
  /** The last sounds started, newest last. For tests and the sound page. */
  readonly log: string[] = [];

  constructor(private ctx: BaseAudioContext, private bank: Bank, private ear: Ear, world: AudioNode, ui: AudioNode, echo: AudioNode | null) {
    for (let i = 0; i < MAX_VOICES; i++) {
      const flat = i < UI_VOICES, gain = ctx.createGain(); gain.gain.value = 0;
      let filt: BiquadFilterNode | null = null, pan: StereoPannerNode | null = null, send: GainNode | null = null;
      if (flat) gain.connect(ui);
      else {
        filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 20000; filt.Q.value = 0.4; gain.connect(filt); let last: AudioNode = filt;
        if (typeof ctx.createStereoPanner === 'function') { pan = ctx.createStereoPanner(); filt.connect(pan); last = pan; }
        last.connect(world);
        if (echo) { send = ctx.createGain(); send.gain.value = 0; last.connect(send); send.connect(echo); }
      }
      this.strips.push({ ui: flat, gain, filt, pan, send, src: null, def: null, name: '', born: 0, ends: 0, vol: 0, rate: 1, pos: null, keep: { x: 0, y: 0, z: 0 }, hold: 0, loud: 0 });
    }
  }

  static resolve(name: string): { key: string; vol: number; rate: number } | null {
    if (SOUNDS[name]) return { key: name, vol: 1, rate: 1 };
    const a = ALIAS[name]; return a ? { key: a[0], vol: a[1] ?? 1, rate: a[2] ?? 1 } : null;
  }
  private slices(def: SoundDef): Slice[] {
    let l = this.lists.get(def.clip);
    if (!l) {
      l = []; const T = def.loop ? LOOPS : CLIPS; if (T[def.clip]) l.push(T[def.clip]);
      for (let i = 1; T[`${def.clip}_${i}`]; i++) l.push(T[`${def.clip}_${i}`]);
      this.lists.set(def.clip, l);
    }
    return l;
  }
  /** Which variation next: random, but never the one just heard. */
  pick(clip: string, n: number): number {
    if (n < 2) return 0;
    const last = this.prev.get(clip) ?? -1; let i = Math.floor(Math.random() * (last < 0 ? n : n - 1)); if (last >= 0 && i >= last) i++;
    this.prev.set(clip, i); return i;
  }

  play(name: string, pos: V3 | null, vol: number, rate: number, delay = 0): boolean {
    const r = Voices.resolve(name); if (!r) return false;
    const def = SOUNDS[r.key], now = this.ctx.currentTime, P = this.tmp; vol *= r.vol; rate *= r.rate;
    P.gain = 1; P.pan = 0; P.cut = 20000; P.dist = 0;
    if (pos && !def.ui) { place(pos, this.ear, def.near ?? 10, def.far ?? 150, P); if (P.gain * vol * def.vol < 0.012) return true; }
    const loud = vol * def.vol * P.gain;
    // the same hit reported twice (two systems, two contacts) is one sound; the louder report wins
    let same = 0, oldest: Strip | null = null;
    for (const s of this.strips) {
      if (!s.src || s.name !== r.key) continue;
      if (def.loop) { s.hold = now + 0.9; if (pos) this.moveTo(s, pos); s.vol = vol; return true; }
      if (now + delay - s.born < (def.gap ?? 0.045) && (!pos || !s.pos || Math.abs(pos.x - s.keep.x) + Math.abs(pos.z - s.keep.z) < Math.max(7, def.near ?? 0))) {
        if (loud > s.loud * 1.1) { s.loud = loud; s.vol = vol; s.gain.gain.setTargetAtTime(loud, now, 0.006); }
        this.stats.merged++; return true;
      }
      same++; if (!oldest || s.born < oldest.born) oldest = s;
    }
    const strip = same >= (def.max ?? 3) ? oldest! : this.free(def, loud, now); if (!strip) { this.stats.refused++; return true; }
    const list = this.slices(def); if (!list.length) return false;
    const cut = this.bank.cut(list[this.pick(def.clip, list.length)]); if (!cut) return true; // not loaded yet: silence, not an error
    if (def.climb) { const c = this.climbs.get(r.key) ?? { n: 0, t: -9 }; c.n = now - c.t < 0.42 ? Math.min(def.climb, c.n + 1) : Math.max(0, c.n - Math.floor((now - c.t) * 5)); c.t = now; this.climbs.set(r.key, c); rate *= scale(c.n); }
    if (def.jit) rate *= 1 + (Math.random() * 2 - 1) * def.jit;
    this.start(strip, r.key, def, cut, pos, vol, rate * (def.rate ?? 1), loud, now + delay + (def.late && P.dist > 60 ? (P.dist - 60) / 620 : 0), P);
    if (def.duck) this.onDuck(def.duck[0] * clamp01(loud * 1.3), def.duck[1]);
    return true;
  }

  private free(def: SoundDef, loud: number, now: number): Strip | null {
    let best: Strip | null = null, worst = Infinity;
    for (const s of this.strips) {
      if (s.ui !== !!def.ui) continue;
      if (!s.src) return s;
      const left = clamp01((s.ends - now) / Math.max(0.05, s.ends - s.born)), score = s.def!.prio * 2 + s.loud * 3 * (0.3 + 0.7 * left); if (score < worst) { worst = score; best = s; }
    }
    if (best && worst > def.prio * 2 + loud * 3) return null;
    if (best) this.stats.stolen++;
    return best;
  }
  private start(s: Strip, name: string, def: SoundDef, cut: Cut, pos: V3 | null, vol: number, rate: number, loud: number, when: number, P: Placed): void {
    const ctx = this.ctx, now = ctx.currentTime; this.stop(s, 0.006);
    const src = ctx.createBufferSource(); src.buffer = cut.buf; rate = clamp(rate, 0.2, 4); src.playbackRate.value = rate * (def.ui ? 1 : this.warp);
    s.src = src; s.def = def; s.name = name; s.born = when; s.vol = vol; s.rate = rate; s.loud = loud; s.hold = now + 5; s.pos = null; if (pos && !def.ui) { s.pos = s.keep; this.moveTo(s, pos); }
    const g = s.gain.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.0015); g.setValueAtTime(def.loop ? 0 : loud, Math.max(when, now + 0.0065)); // a stolen voice fades out in 6 ms first
    if (s.pan) { s.pan.pan.cancelScheduledValues(now); s.pan.pan.setValueAtTime(P.pan, now + 0.006); }
    if (s.filt) { s.filt.frequency.cancelScheduledValues(now); s.filt.frequency.setValueAtTime(P.cut, now + 0.006); }
    if (s.send) s.send.gain.setValueAtTime((def.echo ?? 0) * (1 + clamp01(P.dist / 120)), now);
    src.connect(s.gain); const t = Math.max(when, now + 0.0065);
    if (def.loop) { src.loop = true; src.loopStart = cut.at; src.loopEnd = cut.at + cut.len; src.start(t, cut.at); s.ends = Infinity; g.setTargetAtTime(loud, now + 0.007, 0.08); }
    else { src.start(t, cut.at, cut.len); s.ends = t + cut.len / src.playbackRate.value + 0.01; }
    src.onended = () => { src.disconnect(); if (s.src === src) { s.src = null; s.loud = 0; } };
    this.stats.played++; this.log.push(name); if (this.log.length > 60) this.log.shift();
  }
  private moveTo(s: Strip, p: V3): void { s.keep.x = p.x; s.keep.y = p.y; s.keep.z = p.z; s.pos = s.keep; }
  private stop(s: Strip, fade: number): void {
    if (!s.src) return;
    const now = this.ctx.currentTime; s.gain.gain.cancelScheduledValues(now); s.gain.gain.setTargetAtTime(0, now, fade / 3); try { s.src.stop(now + fade); } catch { /* never started */ } s.src = null; s.loud = 0;
  }
  /** The car moves at 60 m/s, so a crash that began in front is soon behind. */
  update(): void {
    const now = this.ctx.currentTime, P = this.tmp;
    for (const s of this.strips) {
      if (!s.src || !s.def) continue;
      if (s.def.loop && now > s.hold) { const src = s.src; s.src = null; s.loud = 0; s.gain.gain.setTargetAtTime(0, now, 0.15); src.stop(now + 0.8); continue; }
      if (!s.pos || now < s.born + 0.02) continue;
      place(s.pos, this.ear, s.def.near ?? 10, s.def.far ?? 150, P); s.loud = s.vol * s.def.vol * P.gain;
      s.gain.gain.setTargetAtTime(s.loud, now, 0.05); s.pan?.pan.setTargetAtTime(P.pan, now, 0.05); s.filt?.frequency.setTargetAtTime(P.cut, now, 0.06);
    }
  }
  setWarp(w: number): void {
    if (Math.abs(w - this.warp) < 0.01) return; this.warp = w; const now = this.ctx.currentTime;
    for (const s of this.strips) if (s.src && !s.ui) s.src.playbackRate.setTargetAtTime(s.rate * w, now, 0.04);
  }
  quiet(): void { for (const s of this.strips) if (!s.ui) this.stop(s, 0.05); }
  get active(): number { let n = 0; for (const s of this.strips) if (s.src) n++; return n; }
}

/** D, E, G, A: the four notes that belong to the key of every track. */
const STEPS = [0, 2, 5, 7];
export const scale = (n: number) => 2 ** ((STEPS[n % 4] + 12 * Math.floor(n / 4)) / 12);
