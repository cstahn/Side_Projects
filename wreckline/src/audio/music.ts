import { clamp01, damp, lerp, smooth } from '../core/math';
import type { Bank } from './bank';
import type { FileId } from './files';
import { MUSIC, type StemId } from './manifest';
import { Dial } from './param';

/** roam_day shares the drums and the bass of roam: at sunrise only the instruments on top change, in the middle of the bar if need be. */
export type Track = 'menu' | 'race' | 'roam' | 'roam_day' | 'arena' | 'none';
const STEMS: StemId[] = ['drums', 'bass', 'chords', 'lead'];

/** How loud each stem is at a given energy. Calm = groove and chords behind a filter; mayhem = everything, wide open. */
export function stemMix(e: number, out: Record<StemId, number>): Record<StemId, number> {
  out.drums = lerp(0.5, 1, smooth(0, 0.45, e)); out.bass = lerp(0.55, 1, smooth(0.05, 0.4, e)); out.chords = lerp(0.92, 0.8, smooth(0.5, 1, e)); out.lead = smooth(0.36, 0.72, e);
  return out;
}
export const openness = (e: number) => 900 * Math.pow(20, smooth(-0.1, 0.62, e));

/**
 * The recordings are 16 bars long, about half a minute. So that nobody hears a loop, the band takes turns: eight phrases of eight bars, two minutes,
 * in which somebody always sits out. How much depends on the energy: on a calm drive the drums may leave for four bars, in a race or a pile-up they never do.
 */
const TURNS: readonly (readonly [drums: number, bass: number, chords: number, lead: number])[] = [[1, 1, 1, 1], [1, 1, 1, 0.1], [1, 1, 0.25, 1], [1, 1, 1, 1], [0.3, 0.12, 1.1, 0.7], [1, 1, 1, 1], [1, 0.9, 1, 0.1], [1, 1, 0.45, 1]];
export function arrange(bar: number, e: number, out: Record<StemId, number>): Record<StemId, number> {
  const phrase = Math.floor(bar / 8) % TURNS.length, at = bar % 8, T = TURNS[phrase], calm = 1 - smooth(0.45, 0.8, e), k = lerp(0.3, 1, calm), rest = phrase === 4 && at >= 4; // the second half of the quiet phrase builds back up
  out.drums *= lerp(1, rest ? 0.75 : T[0], calm); out.bass *= lerp(1, rest ? 1 : T[1], calm); out.chords *= lerp(1, T[2], k); out.lead *= lerp(1, T[3], Math.max(k, 0.6)); if (at >= 7.5 && phrase % 2) out.bass *= 0.15; // half a bar of air before the next round
  return out;
}

/** How a place colours the music: weight of each stem and how open it sounds. */
export type Tint = readonly [drums: number, bass: number, chords: number, lead: number, open: number];
export const PLAIN: Tint = [1, 1, 1, 1, 1];

/** pos = seconds of music played since the start of the loop; rate = the speed it really runs at right now. */
interface Deck { track: Track; bus: GainNode; /** The bass alone, on its way to growl(). */ low: GainNode; stems: { src: AudioBufferSourceNode; g: Dial; r: Dial; id: StemId }[]; t0: number; pos: number; rate: number; len: number }
const GLIDE = 0.045;
/** Music that passes in dt seconds while the speed glides from `rate` to `to`, and the speed at the end. Exact, so the beat is still known after a hundred slow-motions. */
export function glide(rate: number, to: number, dt: number, tc = GLIDE): { played: number; rate: number } { const k = Math.exp(-dt / tc); return { played: to * dt + (rate - to) * tc * (1 - k), rate: to + (rate - to) * k }; }

/**
 * Slow motion pulls the music down like a hand on a record, but only at its beginning: after a second and a half it climbs back to its own speed and stays
 * there until the slow motion is over. A crash show drifts between a third and two thirds of full speed for ten seconds and more, and a tune that sags with it seven times is a broken tape.
 */
export class Sag {
  private t = 0;
  /** scale = the game's time scale, slow = 0 nearly standing still .. 1 full speed, dt in real seconds. */
  speed(scale: number, slow: number, dt: number): number {
    const want = lerp(0.5, 1, clamp01((slow - 0.08) / 0.4)); if (scale > 0.8) this.t = 0; else if (this.t > 0 || want < 0.98) this.t += dt;
    return lerp(want, 1, smooth(1.5, 2.8, this.t));
  }
}

/** Four stems per track, started on the same sample and looped at the same points, so they stay locked for hours. */
export class Music {
  readonly out: GainNode; private filt: BiquadFilterNode; private low: BiquadFilterNode; private duckG: GainNode;
  private cut: Dial; private deck: Deck | null = null; want: Track = 'none'; private token = 0;
  private energy = 0.3; private goal = 0.3; private warp = 1; private mix = { drums: 0, bass: 0, chords: 0, lead: 0 } as Record<StemId, number>; private quietTo = 1; private hush = 0; private vol: Dial; private back = 0;
  /** Beats per minute of what is playing, 0 = nothing. */ bpm = 0;
  constructor(private ctx: BaseAudioContext, private bank: Bank, to: AudioNode) {
    this.out = ctx.createGain(); this.filt = ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.Q.value = 0.8; this.filt.frequency.value = 18000; this.low = ctx.createBiquadFilter(); this.low.type = 'highpass'; this.low.frequency.value = 36; this.duckG = ctx.createGain();
    this.filt.connect(this.low); this.low.connect(this.duckG); this.duckG.connect(this.out); this.out.connect(to); this.cut = new Dial(this.filt.frequency, undefined, 0.02); this.vol = new Dial(this.out.gain, 0); this.grit = this.growl();
  }
  /** The bass line lies below what a phone can play. This adds its harmonics, so that the tune still has a floor: two decibels more bass there, half of one on headphones. */
  private grit: AudioNode | null = null;
  private growl(): AudioNode | null {
    const c = this.ctx; if (typeof c.createWaveShaper !== 'function') return null; const F = (type: BiquadFilterType, hz: number, q: number) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
    const into = F('lowpass', 190, 0.6), bend = c.createWaveShaper(), w = new Float32Array(1025), up = F('highpass', 230, 0.8), top = F('lowpass', 1100, 0.5), g = c.createGain(); for (let i = 0; i < 1025; i++) w[i] = Math.tanh((i / 512 - 1) * 7 + 0.4) - Math.tanh(0.4); bend.curve = w; g.gain.value = 0.38;
    into.connect(bend); bend.connect(up); up.connect(top); top.connect(g); g.connect(this.filt); return into;
  }
  set(track: Track): void {
    if (track === this.want) return; this.want = track; const my = ++this.token;
    if (track === 'none' || !MUSIC[track]) { this.end(0.6); return; }
    const info = MUSIC[track], files = STEMS.map((s) => info.stems[s][0]);
    Promise.all(files.map((f) => this.bank.load(f))).then((l) => {
      if (my !== this.token || l.some((x) => !x)) return;
      const old = this.deck, same = old && MUSIC[old.track].bpm === info.bpm ? old : null; this.end(same ? 2.4 : 0.9); this.begin(track, same);
      if (old && old.track !== track) for (const s of STEMS) { const f = MUSIC[old.track].stems[s][0]; if (!files.includes(f)) this.bank.drop(f); }    // a decoded track is about 30 MB
    });
  }
  /** Decode ahead of time so the switch is instant. */
  prime(track: Track): void { if (MUSIC[track]) for (const s of STEMS) void this.bank.prefetch(MUSIC[track].stems[s][0] as FileId); }
  private begin(track: Track, from: Deck | null = null, hit = false): void {
    const ctx = this.ctx, t = ctx.currentTime + (hit ? 0.03 : 0.12), bus = ctx.createGain(), low = ctx.createGain(), info = MUSIC[track]; for (const b of [bus, low]) { b.gain.value = 0; b.gain.setTargetAtTime(1, t, from ? 0.6 : hit ? 0.004 : 0.25); } bus.connect(this.filt); if (this.grit) low.connect(this.grit); stemMix(this.energy, this.mix); const len = info.stems.drums[2], pos = from ? from.pos + (t - this.at) * from.rate : 0;
    const stems = STEMS.map((id) => {
      const c = this.bank.cut(info.stems[id])!, src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = c.buf; src.loop = true; src.loopStart = c.at; src.loopEnd = c.at + c.len; src.playbackRate.value = this.warp; g.gain.value = this.mix[id]; src.connect(g); g.connect(bus); if (id === 'bass') g.connect(low); src.start(t, c.at + (pos % c.len));
      return { src, id, g: new Dial(g.gain), r: new Dial(src.playbackRate, undefined, 0.0005) };
    });
    this.deck = { track, bus, low, stems, t0: t, pos, rate: this.warp, len }; this.bpm = info.bpm;
  }
  private end(fade: number): void {
    const d = this.deck; if (!d) return; this.deck = null; this.bpm = 0; const t = this.ctx.currentTime;
    for (const b of [d.bus, d.low]) { b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(0, t, fade / 4); } for (const s of d.stems) s.src.stop(t + fade); d.stems[0].src.onended = () => { d.bus.disconnect(); d.low.disconnect(); };
  }
  /** Where the music plays: a different balance in each part of town. */
  tint: Tint = PLAIN;
  /** Go to this energy at once, from the first beat of bar one: the drop when the lights turn green. */
  snap(e: number): void { this.energy = this.goal = clamp01(e); const t = this.deck?.track; if (t && t === this.want) { this.end(0.1); this.begin(t, null, true); } }
  setEnergy(e: number): void { this.goal = clamp01(Number.isFinite(e) ? e : 0.3); }
  get level(): number { return this.energy; }
  /** Step back for something important. */
  duck(amount: number, seconds: number): void { const now = this.ctx.currentTime, g = 1 - clamp01(amount); if (now < this.back && g > this.quietTo) return; this.quietTo = g; this.back = now + seconds; const p = this.duckG.gain; p.cancelScheduledValues(now); p.setTargetAtTime(g, now, 0.025); p.setTargetAtTime(1, now + Math.max(0.05, seconds), 0.28); }
  /** speed 1 = normal, lower when slow motion begins; dull = how far slow motion closes the lid, by default the same. hush 0..1 = heard through a wall (pause menu). */
  update(dt: number, volume: number, speed: number, hush: number, dull = speed): void {
    const now = this.ctx.currentTime; this.energy = damp(this.energy, this.goal, this.goal > this.energy ? 1.6 : 0.55, dt); this.hush = damp(this.hush, hush, 7, dt); this.warp = speed;
    this.vol.to(volume * lerp(1, 0.55, this.hush), now, 0.05); const slow = clamp01((1 - dull) / 0.42); this.cut.to(Math.min(20000, openness(this.energy) * this.tint[4] * lerp(1, 0.16, slow) * lerp(1, 0.07, this.hush) + 60), now, 0.05);
    const d = this.deck, past = this.at; this.at = now; if (!d) return; stemMix(this.energy, this.mix);
    if (now > d.t0) { const q = glide(d.rate, speed, now - Math.max(past, d.t0)); d.pos += q.played; d.rate = q.rate; } else d.rate = speed;
    arrange((d.pos * this.bpm) / 240, this.energy, this.mix);
    for (let i = 0; i < d.stems.length; i++) { const s = d.stems[i]; s.g.to(this.mix[s.id] * this.tint[i], now, 0.12); s.r.to(speed, now, GLIDE); }
  }
  /** The audio clock at the last update. */ private at = 0;
  /** Seconds until the next beat (or a fraction of one), for sounds that should land in time. Also right during and after slow motion. */
  untilBeat(div = 1): number { const d = this.deck; if (!d || !this.bpm || this.ctx.currentTime < d.t0) return 0; const b = (60 / this.bpm) * div, p = d.pos + (this.ctx.currentTime - Math.max(this.at, d.t0)) * d.rate; return (b - (p % b)) / Math.max(0.2, d.rate); }
  get playing(): Track { return this.deck?.track ?? 'none'; }
}
