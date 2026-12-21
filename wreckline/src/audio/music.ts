import { clamp01, damp, lerp, smooth } from '../core/math';
import type { Bank } from './bank';
import type { FileId } from './files';
import { MUSIC, type StemId } from './manifest';
import { Dial } from './param';

export type Track = 'menu' | 'race' | 'roam' | 'arena' | 'none';
const STEMS: StemId[] = ['drums', 'bass', 'chords', 'lead'];

/** How loud each stem is at a given energy. Calm = groove and chords behind a filter; mayhem = everything, wide open. */
export function stemMix(e: number, out: Record<StemId, number>): Record<StemId, number> {
  out.drums = lerp(0.5, 1, smooth(0, 0.45, e)); out.bass = lerp(0.55, 1, smooth(0.05, 0.4, e)); out.chords = lerp(0.92, 0.8, smooth(0.5, 1, e)); out.lead = smooth(0.36, 0.72, e);
  return out;
}
export const openness = (e: number) => 900 * Math.pow(20, smooth(-0.1, 0.62, e));

interface Deck { track: Track; bus: GainNode; stems: { src: AudioBufferSourceNode; g: Dial; r: Dial; id: StemId }[]; t0: number; pos: number; bar: number }

/** Four stems per track, started on the same sample and looped at the same points, so they stay locked for hours. */
export class Music {
  readonly out: GainNode; private filt: BiquadFilterNode; private low: BiquadFilterNode; private duckG: GainNode;
  private cut: Dial; private deck: Deck | null = null; want: Track = 'none'; private token = 0;
  private energy = 0.3; private goal = 0.3; private warp = 1; private mix = { drums: 0, bass: 0, chords: 0, lead: 0 } as Record<StemId, number>; private quietTo = 1; private hush = 0; private vol: Dial; private back = 0;
  /** Beats per minute of what is playing, 0 = nothing. */ bpm = 0;
  constructor(private ctx: BaseAudioContext, private bank: Bank, to: AudioNode) {
    this.out = ctx.createGain(); this.filt = ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.Q.value = 0.8; this.filt.frequency.value = 18000; this.low = ctx.createBiquadFilter(); this.low.type = 'highpass'; this.low.frequency.value = 20; this.duckG = ctx.createGain();
    this.filt.connect(this.low); this.low.connect(this.duckG); this.duckG.connect(this.out); this.out.connect(to); this.cut = new Dial(this.filt.frequency, undefined, 0.02); this.vol = new Dial(this.out.gain, 0);
  }
  set(track: Track): void {
    if (track === this.want) return; this.want = track; const my = ++this.token;
    if (track === 'none' || !MUSIC[track]) { this.end(0.6); return; }
    const info = MUSIC[track], files = STEMS.map((s) => info.stems[s][0]);
    Promise.all(files.map((f) => this.bank.load(f))).then((l) => {
      if (my !== this.token || l.some((x) => !x)) return;
      const old = this.deck?.track; this.end(0.9); this.begin(track);
      if (old && old !== track && MUSIC[old]) for (const s of STEMS) this.bank.drop(MUSIC[old].stems[s][0]);    // a decoded track is about 40 MB
    });
  }
  /** Decode ahead of time so the switch is instant. */
  prime(track: Track): void { if (MUSIC[track]) for (const s of STEMS) void this.bank.prefetch(MUSIC[track].stems[s][0] as FileId); }
  private begin(track: Track): void {
    const ctx = this.ctx, t = ctx.currentTime + 0.12, bus = ctx.createGain(), info = MUSIC[track]; bus.gain.value = 0; bus.gain.setTargetAtTime(1, t, 0.25); bus.connect(this.filt); stemMix(this.energy, this.mix);
    const stems = STEMS.map((id) => {
      const c = this.bank.cut(info.stems[id])!, src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = c.buf; src.loop = true; src.loopStart = c.at; src.loopEnd = c.at + c.len; src.playbackRate.value = this.warp; g.gain.value = this.mix[id]; src.connect(g); g.connect(bus); src.start(t, c.at);
      return { src, id, g: new Dial(g.gain), r: new Dial(src.playbackRate, undefined, 0.0005) };
    });
    this.deck = { track, bus, stems, t0: t, pos: 0, bar: 0 }; this.bpm = info.bpm;
  }
  private end(fade: number): void {
    const d = this.deck; if (!d) return; this.deck = null; this.bpm = 0; const t = this.ctx.currentTime;
    d.bus.gain.cancelScheduledValues(t); d.bus.gain.setTargetAtTime(0, t, fade / 4); for (const s of d.stems) s.src.stop(t + fade); d.stems[0].src.onended = () => d.bus.disconnect();
  }
  setEnergy(e: number): void { this.goal = clamp01(Number.isFinite(e) ? e : 0.3); }
  get level(): number { return this.energy; }
  /** Step back for something important. */
  duck(amount: number, seconds: number): void { const now = this.ctx.currentTime, g = 1 - clamp01(amount); if (now < this.back && g > this.quietTo) return; this.quietTo = g; this.back = now + seconds; const p = this.duckG.gain; p.cancelScheduledValues(now); p.setTargetAtTime(g, now, 0.025); p.setTargetAtTime(1, now + Math.max(0.05, seconds), 0.28); }
  /** speed 1 = normal, lower in slow motion. hush 0..1 = heard through a wall (pause menu). */
  update(dt: number, volume: number, speed: number, hush: number): void {
    const now = this.ctx.currentTime; this.energy = damp(this.energy, this.goal, this.goal > this.energy ? 1.6 : 0.55, dt); this.hush = damp(this.hush, hush, 7, dt); this.warp = speed;
    this.vol.to(volume * lerp(1, 0.55, this.hush), now, 0.05); const slow = clamp01((1 - speed) / 0.42); this.cut.to(openness(this.energy) * lerp(1, 0.16, slow) * lerp(1, 0.07, this.hush) + 60, now, 0.05);
    const d = this.deck; if (!d) return; stemMix(this.energy, this.mix);
    for (const s of d.stems) { s.g.to(this.mix[s.id], now, 0.12); s.r.to(speed, now, 0.045); }
    if (now > d.t0) { d.pos += (dt * speed * this.bpm) / 240; d.bar = Math.floor(d.pos); }
  }
  /** Seconds until the next beat (or a fraction of one), for sounds that should land in time. */
  untilBeat(div = 1): number { const d = this.deck; if (!d || !this.bpm) return 0; const b = (60 / this.bpm) * div, t = this.ctx.currentTime - d.t0; return t < 0 ? 0 : b - (t % b); }
  get playing(): Track { return this.deck?.track ?? 'none'; }
}
