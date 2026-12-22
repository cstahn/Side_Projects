/**
 * All the sound of the game. createAudio(g) is safe anywhere: without audio hardware, before the first tap, in tests and
 * with half a Game it just stays quiet.
 *
 *   bank.ts     downloads and decodes the files            engine.ts   car engines, tyres, wind, weather beds
 *   sounds.ts   the table of effects                       music.ts    four-stem soundtrack
 *   voices.ts   24 voices with distance and priorities     wiring.ts   game events and state -> sounds
 *
 * Nobody has to call anything: wiring.ts listens to g.events and reads g each frame. Calling setEngine, setOthers,
 * setListener, setTimeScale, setMusic or setMusicEnergy by hand takes that part over.
 *
 *   effects -> [world] -\                     /-> echo ->\
 *   engines -> [own]  ---> slow-motion filter -------------> glue -> limiter -> soft clip -> speaker
 *   weather -> [air]  -/        interface, score --------/
 *                               music (filter, duck) ---/
 */
import type { EngineState, Game, IAudio } from '../core/contracts';
import type { ActorId, V3 } from '../core/types';
import { clamp, clamp01, lerp } from '../core/math';
import { Bank } from './bank';
import { Engines, type OtherCar } from './engine';
import type { FileId } from './files';
import { Music, type Track } from './music';
import { Dial } from './param';
import { Voices, type Ear } from './voices';
import { Wiring, type Desk } from './wiring';

const EFFECTS: FileId[] = ['sfx', 'booms', 'loops', 'engines'];
/**
 * Mixing desk, set by measuring scenes from tools/audio/render.mjs. Race with engine and music sits near -17 dB, a big
 * crash jumps about 6 dB above that, and the limiter only works during pile-ups.
 */
export const LEVEL = { world: 1.4, own: 0.5, traffic: 0.75, air: 0.4, ui: 0.7, music: 0.42, echo: 0.42 };

export interface AudioOptions { /** false = do not listen to the game, only do as told (the sound page). */ auto?: boolean; /** Draw the sound into this instead of the speaker (tools/audio/render.mjs). */ offline?: OfflineAudioContext }
/** The extra handles the sound page and tests use. */
export interface AudioDebug extends IAudio {
  readonly parts: { ctx: AudioContext | null; voices: Voices | null; engines: Engines | null; music: Music | null; bank: Bank; meter: AnalyserNode | null; squash: () => number };
  readonly state: string;
}

class Audio implements AudioDebug, Desk {
  readonly id = 'audio';
  private ctx: AudioContext | null = null; private bank = new Bank(() => this.ctx); private voices: Voices | null = null; private eng: Engines | null = null; private tune: Music | null = null; private wire: Wiring | null = null;
  private master!: GainNode; private sfx!: Dial; private bus: Record<string, GainNode> = {}; private bed!: GainNode; private slow!: Dial; private meter: AnalyserNode | null = null; private limiter: DynamicsCompressorNode | null = null;
  private ear: Ear = { pos: { x: 0, y: 2, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, vel: { x: 0, y: 0, z: 0 } };
  private track: Track = 'none'; private level = 0.3; private warp = 1; private car: EngineState | null = null; private carVoice = 'muscle'; private near: OtherCar[] = []; private lastT = 0; private broken = false; private loaded = false; private hush = 0; private missing = new Set<string>(); private lastKick = -9; private stall = 0;

  constructor(private g: Game, private opt: AudioOptions) {
    try { this.open(); } catch (e) { this.fail(e); }
    if (opt.auto !== false) this.wire = new Wiring(g, this, () => this.eng);
    if (typeof window !== 'undefined' && this.ctx && !opt.offline) {
      // iOS only starts sound from a real tap, and takes it away after a phone call or Siri. Any touch brings it back.
      const wake = () => this.unlock(); for (const k of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(k, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.sleep(); else this.unlock(); }); window.addEventListener('pagehide', () => this.sleep()); window.addEventListener('pageshow', () => { if (!document.hidden) this.unlock(); });
    }
  }
  private fail(e: unknown): void { if (!this.broken) console.warn('Sound is off:', e); this.broken = true; }

  // ---------------------------------------------------------------- graph
  private open(): void {
    const C = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext; if (!C && !this.opt.offline) return;
    const ctx = (this.ctx = (this.opt.offline as unknown as AudioContext) ?? (new C({ latencyHint: 'interactive' }) as AudioContext)), G = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 14; glue.ratio.value = 2.4; glue.attack.value = 0.008; glue.release.value = 0.2;
    const lim = (this.limiter = ctx.createDynamicsCompressor()); lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
    // browsers add make-up gain to compressors; take it back out so levels mean what they say
    const trim = G(0.70), post = G(0.86), clip = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n), k = 0.72; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < k ? a : k + (0.97 - k) * Math.tanh((a - k) / (0.97 - k))); } clip.curve = c;
    this.master = G(1); const rum = ctx.createBiquadFilter(); rum.type = 'highpass'; rum.frequency.value = 34; rum.Q.value = 0.6; this.master.connect(rum); rum.connect(glue); /* nobody hears below that, but the limiter does */ glue.connect(trim); trim.connect(lim); lim.connect(post); post.connect(clip); clip.connect(ctx.destination); this.meter = ctx.createAnalyser(); this.meter.fftSize = 2048; clip.connect(this.meter);
    const all = G(1), fil = ctx.createBiquadFilter(); fil.type = 'lowpass'; fil.frequency.value = 20000; fil.Q.value = 0.6; fil.connect(all); all.connect(this.master); this.sfx = new Dial(all.gain, 0.9); this.slow = new Dial(fil.frequency, undefined, 0.02);
    this.bed = G(1); this.bed.connect(fil); for (const b of ['world', 'own', 'traffic', 'air'] as const) { this.bus[b] = G(LEVEL[b]); this.bus[b].connect(b === 'world' ? fil : this.bed); } this.bus.ui = G(LEVEL.ui); this.bus.ui.connect(all);
    let echo: AudioNode | null = null;
    if (this.g?.settings?.v?.quality !== 'low') { const v = ctx.createConvolver(); v.normalize = false; v.buffer = street(ctx); const e = G(1), o = G(LEVEL.echo); e.connect(v); v.connect(o); o.connect(fil); echo = e; }
    this.voices = new Voices(ctx, this.bank, this.ear, this.bus.world, this.bus.ui, echo); this.eng = new Engines(ctx, this.bank, this.ear, this.bus.own, this.bus.traffic, this.bus.air); this.tune = new Music(ctx, this.bank, this.master);
    this.voices.onDuck = (a, s) => { this.tune!.duck(a, s); this.dip(a * 0.7, Math.min(s, 0.45)); }; this.eng.onShot = (name, vol, rate) => { this.shot(name, null, vol, rate); };
    for (const f of EFFECTS) this.bank.prefetch(f).catch(() => {}); void Promise.all(EFFECTS.map((f) => this.bank.load(f))).then(() => { this.loaded = true; }); for (const t of ['menu', 'roam', 'race', 'arena'] as Track[]) this.tune.prime(t);
  }
  unlock(): void {
    const c = this.ctx; if (!c || this.broken || c.state === 'running' || c.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try { const r = c.resume(); r?.catch?.(() => { /* not a real tap yet */ }); const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch { /* try again on the next tap */ }
  }
  private sleep(): void { const c = this.ctx; if (c && c.state === 'running') try { c.suspend()?.catch?.(() => {}); } catch { /* already gone */ } }
  private get live(): boolean { return !!this.ctx && (!!this.opt.offline || this.ctx.state === 'running'); }
  /** After a phone call iOS sometimes says "running" while its clock stands still. Switching off and on again helps there too. */
  private stuck(dt: number): void { this.stall += dt; if (this.stall < 0.8) return; this.stall = -2; const c = this.ctx!; try { c.suspend()?.then(() => c.resume())?.catch?.(() => {}); } catch { /* wait for a tap */ } }
  get ready(): boolean { return this.loaded && this.live; }
  get state(): string { return this.broken ? 'off' : this.ctx ? this.ctx.state : 'none'; }
  get parts() { return { ctx: this.ctx, voices: this.voices, engines: this.eng, music: this.tune, bank: this.bank, meter: this.meter, squash: () => this.limiter?.reduction ?? 0 }; }

  // ---------------------------------------------------------------- the public interface (IAudio)
  play(name: string, o?: { pos?: V3; vol?: number; rate?: number }): void { this.shot(name, o?.pos ?? null, o?.vol ?? 1, o?.rate ?? 1); }
  setMusic(t: Track): void { if (this.wire) this.wire.manual.music = true; this.music(t); }
  setMusicEnergy(e: number): void { this.mark('energy'); this.energy(e); }
  setEngine(s: EngineState | null, voice = this.carVoice): void { this.mark('engine'); this.engine(s, voice); }
  setOthers(l: { id: ActorId; pos: V3; vel: V3; rpm: number; load: number; big: boolean }[]): void { this.mark('others'); this.others(l); }
  setListener(p: V3, f: V3, v: V3): void { this.mark('listener'); this.listener(p, f, v); }
  setTimeScale(s: number): void { this.mark('scale'); this.scale(s); }
  duck(amount: number, seconds: number): void { this.tune?.duck(amount, seconds); }
  /** Engines and wind make room for a big hit. */
  private dip(amount: number, seconds: number): void { const now = this.ctx!.currentTime, p = this.bed.gain; if (now < this.lastKick) return; this.lastKick = now + 0.12; p.cancelScheduledValues(now); p.setTargetAtTime(1 - amount, now, 0.012); p.setTargetAtTime(1, now + seconds, 0.16); }
  private mark(k: 'engine' | 'others' | 'listener' | 'scale' | 'energy'): void { if (this.wire) this.wire.manual[k] = this.g.time?.real ?? 0; }

  // ---------------------------------------------------------------- what the wiring uses
  shot(name: string, pos: V3 | null, vol: number, rate: number, delay = 0): void {
    if (!this.voices || this.broken || !this.live) { if (!Voices.resolve(name)) this.unknown(name); return; }
    try { if (!this.voices.play(name, pos, vol, rate, delay)) this.unknown(name); } catch (e) { this.fail(e); }
  }
  private unknown(n: string): void { if (!this.missing.has(n)) { this.missing.add(n); console.warn(`No sound called "${n}"`); } }
  beat(div = 1): number { return this.tune?.untilBeat(div) ?? 0; }
  listener(p: V3, f: V3, v: V3): void { const e = this.ear; e.pos.x = p.x; e.pos.y = p.y; e.pos.z = p.z; e.fwd.x = f.x; e.fwd.y = f.y; e.fwd.z = f.z; e.vel.x = v.x; e.vel.y = v.y; e.vel.z = v.z; }
  scale(s: number): void { this.warp = clamp(Number.isFinite(s) ? s : 1, 0.05, 1); }
  engine(s: EngineState | null, voice: string): void { this.car = s; this.carVoice = voice; }
  others(l: OtherCar[]): void { this.near = l; }
  music(t: Track): void { if (t === this.track) return; this.track = t; this.tune?.set(t); }
  energy(e: number): void { this.level = e; }

  // ---------------------------------------------------------------- every frame
  update(dt: number, realDt: number): void {
    if (this.broken) return;
    try {
      this.wire?.update(dt, realDt); const c = this.ctx; if (!c || !this.live) return;
      const now = c.currentTime, real = clamp(now - this.lastT, 0, 0.1); if (now === this.lastT && !this.opt.offline) this.stuck(realDt); else this.stall = 0; this.lastT = now; const S = this.g?.settings?.v, slow = Math.pow(this.warp, 0.55), pitch = lerp(0.5, 1, slow), paused = !!this.g?.paused;
      this.hush = paused ? 1 : 0; this.sfx.to((S?.sfx ?? 0.9) ** 1.5, now, 0.05); this.slow.to(paused ? 350 : lerp(900, 20000, slow * slow), now, 0.05);
      if (this.track !== 'none' && this.tune!.want === 'none') this.tune!.set(this.track);
      const v = this.voices!, e = this.eng!; v.setWarp(pitch); e.warp = slow; e.own_(paused ? null : this.car, this.carVoice, real); e.crowd(paused ? NONE : this.near, real); v.update(); this.tune!.setEnergy(this.level); this.tune!.update(real, LEVEL.music * (S?.music ?? 0.7) ** 1.5 * 1.6, lerp(0.58, 1, slow), this.hush);
    } catch (e) { this.fail(e); }
  }
  /** A new run: nothing from the last one keeps ringing. */
  reset(): void { this.wire?.reset(); this.voices?.quiet(); this.car = null; }
}
const NONE: OtherCar[] = [];

/** The echo of a wet street between tall buildings: a few hard slaps, then a short dark tail. */
function street(ctx: BaseAudioContext): AudioBuffer {
  const r = ctx.sampleRate, n = Math.floor(r * 1.25), b = ctx.createBuffer(2, n, r); let s = 7; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0, sum = 0;
    for (let i = 0; i < n; i++) { const t = i / r, open = 0.42 * Math.exp(-t * 3.2) + 0.05; y += (rnd() - y) * open; d[i] = t < 0.018 ? 0 : y * Math.exp(-t * 5.4) * Math.min(1, (t - 0.018) * 40); }
    for (const [t, a] of ch ? [[0.047, 5], [0.103, 3.6], [0.188, 2.4], [0.31, 1.3]] : [[0.038, 5], [0.121, 3.4], [0.169, 2.6], [0.342, 1.2]]) { const i = Math.floor(t * r); for (let k = 0; k < 60; k++) d[i + k] += rnd() * a * Math.exp(-k / 18) * 0.25; }
    for (let i = 0; i < n; i++) sum += d[i] * d[i]; const g = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= g;
  }
  return b;
}

export function createAudio(g: Game, opt: AudioOptions = {}): AudioDebug { return new Audio(g, opt); }
