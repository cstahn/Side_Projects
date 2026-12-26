import { clamp, clamp01, lerp } from '../core/math';
import type { V3 } from '../core/types';
import type { Bank, Cut } from './bank';
import type { FileId } from './files';
import { CLIPS, LOOPS, type Slice } from './manifest';
import { free } from './music';
import { ALIAS, SOUNDS, type SoundDef } from './sounds';

export const MAX_VOICES = 24, UI_VOICES = 6, /** Kept for the few sounds that must beat everything else. */ FRONT_VOICES = 2;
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

/**
 * A window for loudness, as in the big crash games: the loudest thing going on sets the roof, and whatever lies far under it steps aside until the roof
 * comes down again. That is how a wreck can be huge on a phone that is playing music and an engine at the same time, without turning anything up.
 */
export class Roof {
  /** Loudness of the loudest recent sound, 1 = a full crash beside the car. */ level = 0;
  private hold = 0; private worn = 0; /** 0..1: a chain of bangs is under way and the street holds its breath (wiring.ts). It fades within two seconds. */ hush = 0; /** dB taken off the engine, wind and traffic. */ bed = 0; /** dB taken off the music. */ music = 0;
  push(loud: number, hold: number): void { if (loud >= this.level * 0.9) { this.level = Math.max(this.level, loud); this.hold = Math.max(this.hold, hold); } }
  update(dt: number): void {
    if (this.hold > 0) this.hold -= dt; else this.level *= Math.pow(10, (-24 * dt) / 20);
    const over = this.level > 0.2 ? 20 * Math.log10(this.level / 0.3) : 0, k = 1 - 0.5 * this.worn; // a long pile-up may not switch the car and the music off for good
    this.bed = Math.min(14, clamp(over * 1.15, 0, 14) * k + 5 * this.hush); this.music = Math.min(10, clamp(over * 0.8, 0, 10) * k + 4 * this.hush); this.hush = Math.max(0, this.hush - dt * 0.55); this.worn = clamp01(this.worn + (over * 1.15 * k > 3 ? dt / 2.5 : -dt / 1.2));
  }
  /** Factor for another sound of this loudness: 1 when it is near the roof, less the further it lies below. */
  under(loud: number): number { if (this.level < 0.25 || loud <= 0) return 1; const gap = 20 * Math.log10(this.level / loud) - 9; return gap <= 0 ? 1 : Math.pow(10, -Math.min(14, gap * 0.7) / 20); }
  reset(): void { this.level = this.hold = this.hush = this.worn = this.bed = this.music = 0; }
}

interface Strip {
  /** 0..1: how open the sound is. A gentle knock is duller than a hard one. */ tone: number;
  ui: boolean; front: boolean; gain: GainNode; filt: BiquadFilterNode | null; pan: StereoPannerNode | null; send: GainNode | null;
  src: AudioBufferSourceNode | null; def: SoundDef | null; name: string; born: number; ends: number; vol: number; rate: number; /** 1, and less after something louder began: tails make room. */ fade: number;
  pos: V3 | null; keep: V3; hold: number; loud: number; /** What the audio thread was told last: it only hears about real changes. */ g: number; p: number; c: number;
}

/** The effect mixer: 24 voices, 6 of them kept for menus and score so a pile-up can never swallow them, 2 for the biggest bangs. */
export class Voices {
  private strips: Strip[] = [];
  private lists = new Map<string, Slice[]>(); private prev = new Map<string, number>();
  private climbs = new Map<string, { n: number; t: number }>();
  private last = 0; private tmp: Placed = { gain: 1, pan: 0, cut: 20000, dist: 0 };
  /** Slow motion pitch, applied to world sounds only. */
  warp = 1;
  onDuck: (amount: number, seconds: number) => void = () => {};
  /** A sound that is not unpacked yet: `again` plays it after all, if it comes within `late` seconds. */
  onMiss: (file: FileId, late: number, again: () => void) => void = () => {};
  readonly roof = new Roof();
  readonly stats = { played: 0, merged: 0, stolen: 0, refused: 0 };
  /** The last sounds started, newest last. For tests and the sound page. */
  readonly log: string[] = [];

  constructor(private ctx: BaseAudioContext, private bank: Bank, private ear: Ear, world: AudioNode, ui: AudioNode, echo: AudioNode | null, front: AudioNode = world) {
    for (let i = 0; i < MAX_VOICES; i++) {
      const flat = i < UI_VOICES, first = !flat && i < UI_VOICES + FRONT_VOICES, gain = ctx.createGain(); gain.gain.value = 0;
      let filt: BiquadFilterNode | null = null, pan: StereoPannerNode | null = null, send: GainNode | null = null;
      if (flat) gain.connect(ui);
      else {
        filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 20000; filt.Q.value = 0.4; gain.connect(filt); let last: AudioNode = filt;
        if (typeof ctx.createStereoPanner === 'function') { pan = ctx.createStereoPanner(); filt.connect(pan); last = pan; }
        last.connect(first ? front : world);
        if (echo) { send = ctx.createGain(); send.gain.value = 0; last.connect(send); send.connect(echo); }
      }
      this.strips.push({ tone: 1, ui: flat, front: first, gain, filt, pan, send, src: null, def: null, name: '', born: 0, ends: 0, vol: 0, rate: 1, fade: 1, pos: null, keep: { x: 0, y: 0, z: 0 }, hold: 0, loud: 0, g: 0, p: 0, c: 0 });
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

  /** One of the variations that are in memory. A phone holds fewer of them. Without any: the first one, so that its file is asked for. */
  private choose(clip: string, list: Slice[]): Slice {
    let n = 0; for (const s of list) if (this.bank.get(s[0])) n++; if (n === 0) return list[0]; let k = this.pick(clip, n); for (const s of list) if (this.bank.get(s[0]) && k-- === 0) return s; return list[0];
  }
  play(name: string, pos: V3 | null, vol: number, rate: number, delay = 0, tone = 1, again = false): boolean {
    const r = Voices.resolve(name); if (!r) return false;
    const def = SOUNDS[r.key], now = this.ctx.currentTime, P = this.tmp; vol *= r.vol; rate *= r.rate;
    P.gain = 1; P.pan = 0; P.cut = 20000; P.dist = 0;
    if (pos && !def.ui) { place(pos, this.ear, def.near ?? 10, def.far ?? 150, P); if (P.gain * vol * def.vol < 0.012) return true; }
    const loud = vol * def.vol * P.gain;
    // the same hit reported twice (two systems, two contacts) is one sound; the louder report wins
    let same = 0, oldest: Strip | null = null;
    for (const s of this.strips) {
      if (!s.src || s.name !== r.key) continue;
      if (def.loop) { if (pos && s.pos && now < s.hold - 0.55 && loud < s.loud && Math.hypot(pos.x - s.keep.x, pos.z - s.keep.z) > 12) return true; /* two of them at once (a gas main, a burning tanker): the louder one is heard, and it stays where it is */ s.hold = now + 0.9; if (pos) this.moveTo(s, pos); s.vol = vol; s.loud = loud; return true; }
      if (now + delay - s.born < (def.gap ?? 0.045) && (!pos || !s.pos || Math.abs(pos.x - s.keep.x) + Math.abs(pos.z - s.keep.z) < Math.max(7, def.near ?? 0))) {
        if (loud > s.loud * 1.1) { s.loud = loud; s.vol = vol; s.g = loud; s.gain.gain.setTargetAtTime(loud, now, 0.006); }
        this.stats.merged++; return true;
      }
      same++; if (!oldest || s.born < oldest.born) oldest = s;
    }
    const strip = same >= (def.max ?? 3) ? oldest! : this.free(def, loud, now); if (!strip) { this.stats.refused++; return true; }
    const list = this.slices(def); if (!list.length) return false;
    const slice = this.choose(def.clip, list), cut = this.bank.cut(slice);
    if (!cut) { if (!again && !def.loop) { const at = pos && { x: pos.x, y: pos.y, z: pos.z }; this.onMiss(slice[0], def.ui || def.late ? 0.6 : 0.15, () => { this.play(name, at, vol / r.vol, rate / r.rate, delay, tone, true); }); } return true; } // not there yet: silence, not an error. A crash that comes late is worse than none, a fanfare is not
    if (def.climb) { const c = this.climbs.get(r.key) ?? { n: 0, t: -9 }; c.n = now - c.t < 0.42 ? Math.min(def.climb, c.n + 1) : Math.max(0, c.n - Math.floor((now - c.t) * 5)); c.t = now; this.climbs.set(r.key, c); rate *= scale(c.n); }
    if (def.jit) rate *= 1 + (Math.random() * 2 - 1) * def.jit;
    this.start(strip, r.key, def, cut, pos, vol, rate * (def.rate ?? 1), loud, now + delay + (def.late && P.dist > 60 ? (P.dist - 60) / 620 : 0), P, clamp(tone, 0.05, 1));
    if (!def.ui && loud > 0.7) for (const s of this.strips) if (s !== strip && s.src && !s.ui && !s.def!.loop && now - s.born > 0.3) s.fade = Math.max(0.12, s.fade * (loud > 1.1 ? 0.45 : 0.7)); // a new bang stands on the ashes of the last one, not on top of its tail
    if (!def.ui && delay < 0.1) this.roof.push(loud, (def.hold ?? 0.06) / Math.max(0.4, this.warp));
    if (def.duck) this.onDuck(def.duck[0] * clamp01(loud * 1.3), def.duck[1]);
    return true;
  }

  private free(def: SoundDef, loud: number, now: number): Strip | null {
    let best: Strip | null = null, worst = Infinity;
    for (const s of this.strips) {
      if (s.ui !== !!def.ui || s.front !== !!def.front) continue;
      if (!s.src) return s;
      const left = clamp01((s.ends - now) / Math.max(0.05, s.ends - s.born)), score = s.def!.prio * 2 + s.loud * 3 * (0.3 + 0.7 * left); if (score < worst) { worst = score; best = s; }
    }
    if (best && worst > def.prio * 2 + loud * 3) return null;
    if (best) this.stats.stolen++;
    return best;
  }
  private start(s: Strip, name: string, def: SoundDef, cut: Cut, pos: V3 | null, vol: number, rate: number, loud: number, when: number, P: Placed, tone: number): void {
    const ctx = this.ctx, now = ctx.currentTime; this.stop(s, 0.006);
    const src = ctx.createBufferSource(); src.buffer = cut.buf; rate = clamp(rate, 0.2, 4); src.playbackRate.value = rate * (def.ui ? 1 : this.warp);
    s.src = src; s.def = def; s.name = name; s.tone = tone; s.born = when; s.vol = vol; s.rate = rate; s.fade = 1; s.loud = loud; s.hold = now + 5; s.pos = null; if (pos && !def.ui) { s.pos = s.keep; this.moveTo(s, pos); }
    const g = s.gain.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.0015); g.setValueAtTime(def.loop ? 0 : loud * (def.ui ? 1 : this.roof.under(loud)), Math.max(when, now + 0.0065)); // a stolen voice fades out in 6 ms first
    s.g = def.loop ? 0 : loud * (def.ui ? 1 : this.roof.under(loud)); s.p = P.pan; s.c = muffle(P.cut, tone);
    if (s.pan) { s.pan.pan.cancelScheduledValues(now); s.pan.pan.setValueAtTime(P.pan, now + 0.006); }
    if (s.filt) { s.filt.frequency.cancelScheduledValues(now); s.filt.frequency.setValueAtTime(muffle(P.cut, tone), now + 0.006); }
    if (s.send) s.send.gain.setValueAtTime((def.echo ?? 0) * (1 + clamp01(P.dist / 120)), now);
    src.connect(s.gain); const t = Math.max(when, now + 0.0065);
    if (def.loop) { src.loop = true; src.loopStart = cut.at; src.loopEnd = cut.at + cut.len; src.start(t, cut.at); s.ends = Infinity; g.setTargetAtTime(loud, now + 0.007, 0.08); }
    else { src.start(t, cut.at, cut.len); s.ends = t + cut.len / src.playbackRate.value + 0.01; }
    src.onended = () => { src.disconnect(); free(src); if (s.src === src) { s.src = null; s.loud = 0; } };
    this.stats.played++; this.log.push(name); if (this.log.length > 60) this.log.shift();
  }
  private moveTo(s: Strip, p: V3): void { s.keep.x = p.x; s.keep.y = p.y; s.keep.z = p.z; s.pos = s.keep; }
  private stop(s: Strip, fade: number): void {
    if (!s.src) return;
    const now = this.ctx.currentTime; s.gain.gain.cancelScheduledValues(now); s.gain.gain.setTargetAtTime(0, now, fade / 3); try { s.src.stop(now + fade); } catch { /* never started */ } s.src = null; s.loud = 0;
  }
  /** The car moves at 60 m/s, so a crash that began in front is soon behind. */
  update(): void {
    const now = this.ctx.currentTime, P = this.tmp, worn = Math.exp(-clamp(now - this.last, 0, 0.1) / 1.5); this.last = now;
    for (const s of this.strips) {
      if (!s.src || !s.def) continue;
      if (s.def.loop && now > s.hold) { const src = s.src; s.src = null; s.loud = 0; s.gain.gain.setTargetAtTime(0, now, 0.15); src.stop(now + 0.8); continue; }
      if (s.ui || now < s.born + 0.02) continue; if (s.front && now > s.born + 0.8) s.fade *= worn; // slow motion stretches a three second rumble to six, and then there is no quiet left for the next bang
      if (!s.pos) { this.level(s, now); continue; }
      place(s.pos, this.ear, s.def.near ?? 10, s.def.far ?? 150, P); s.loud = s.vol * s.def.vol * P.gain;
      this.level(s, now); if (s.pan && Math.abs(P.pan - s.p) > 0.015) { s.p = P.pan; s.pan.pan.setTargetAtTime(P.pan, now, 0.05); } const c = muffle(P.cut, s.tone); if (s.filt && Math.abs(c - s.c) > s.c * 0.03) { s.c = c; s.filt.frequency.setTargetAtTime(c, now, 0.06); }
    }
  }
  private level(s: Strip, now: number): void { const g = s.loud * s.fade * (s.def!.tight && now > s.born + s.def!.tight ? 0.36 : 1) * this.roof.under(s.loud); if (Math.abs(g - s.g) > 0.004 + s.g * 0.02) { s.g = g; s.gain.gain.setTargetAtTime(g, now, 0.05); } }
  setWarp(w: number): void {
    if (Math.abs(w - this.warp) < 0.01) return; this.warp = w; const now = this.ctx.currentTime;
    for (const s of this.strips) if (s.src && !s.ui) s.src.playbackRate.setTargetAtTime(s.rate * w, now, 0.04);
  }
  quiet(): void { this.roof.reset(); for (const s of this.strips) if (!s.ui) this.stop(s, 0.05); }
  get active(): number { let n = 0; for (const s of this.strips) if (s.src) n++; return n; }
}

const muffle = (cut: number, tone: number): number => (tone >= 1 ? cut : Math.max(500, cut * Math.pow(0.06, 1 - tone)));

/** D, E, G, A: the four notes that belong to the key of every track. */
const STEPS = [0, 2, 5, 7];
export const scale = (n: number) => 2 ** ((STEPS[n % 4] + 12 * Math.floor(n / 4)) / 12);
