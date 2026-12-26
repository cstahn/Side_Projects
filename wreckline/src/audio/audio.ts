/**
 * All the sound of the game. createAudio(g) is safe anywhere: without audio hardware, before the first tap, in tests and
 * with half a Game it just stays quiet.
 *
 *   bank.ts     downloads and decodes the files            engine.ts   car engines, tyres, wind, weather beds
 *   plan.ts     which files are in memory when             param.ts    a dial that is only touched when it moves
 *   sounds.ts   the table of effects                       music.ts    four-stem soundtrack
 *   voices.ts   24 voices with distance and priorities     wiring.ts   game events and state -> sounds
 *   hits.ts     builds each crash out of layers
 *
 * Nobody has to call anything: wiring.ts listens to g.events and reads g each frame. Calling setEngine, setOthers,
 * setListener, setTimeScale, setMusic or setMusicEnergy by hand takes that part over.
 *
 *   effects -> [world] -> compressor -> gentle slow-motion filter -\-> echo -\
 *   engines -> [own] -\-> bed (steps aside for hits) -> deep slow-motion filter -> glue -> limiter -> soft clip -> speaker
 *   weather -> [air] -/                interface, score ------------------------/
 *                                      music (filter, duck) -------------------/
 *   Under a roof (tunnel, bridge) engines and effects also ring in a pipe. Low sounds get overtones for small speakers.
 */
import type { EngineState, Game, IAudio } from '../core/contracts';
import type { ActorId, V3 } from '../core/types';
import { clamp, clamp01, lerp } from '../core/math';
import { budget } from '../core/tier';
import { Bank } from './bank';
import { Engines, voiceBase, type OtherCar } from './engine';
import { FILES, type FileId } from './files';
import { LOOPS } from './manifest';
import { free, Music, Sag, type Tint, type Track } from './music';
import { Dial } from './param';
import { DRIVE, engineFiles, MENU, MORE, tuneFiles } from './plan';
import { Voices, type Ear } from './voices';
import { Wiring, type Desk } from './wiring';

/**
 * Mixing desk, set by measuring scenes with tools/audio/record.mjs and listen.py. Driving sits near -16 LUFS, a pile-up near -14, and the first hit of a crash
 * run stands 7 dB above the run-up. Peaks stay under 0.9, and the limiter only works in pile-ups (5 dB at most).
 */
export const LEVEL = { world: 1.9, own: 0.74 /* v0.4: the driver governs the speed by ear, so his engine stands 1.5 dB nearer */, traffic: 0.75, air: 0.42, ui: 0.6, music: 0.48, echo: 0.42, pipe: 0.5, fat: 0.5 };

/** What comes out of the compressor all crashes share. */ const CRASH = 0.88;

export interface AudioOptions { /** false = do not listen to the game, only do as told (the sound page). */ auto?: boolean; /** Draw the sound into this instead of the speaker (tools/audio/render.mjs). */ offline?: OfflineAudioContext }
/** The extra handles the sound page and tests use. */
export interface AudioDebug extends IAudio {
  readonly parts: { ctx: AudioContext | null; voices: Voices | null; engines: Engines | null; music: Music | null; bank: Bank; meter: AnalyserNode | null; squash: () => number };
  readonly state: string;
}

class Audio implements AudioDebug, Desk {
  readonly id = 'audio';
  private ctx: AudioContext | null = null; private bank = new Bank(() => (this.live ? this.ctx : null)); private voices: Voices | null = null; private eng: Engines | null = null; private tune: Music | null = null; private wire: Wiring | null = null;
  private master!: GainNode; private sfx!: Dial; private bus: Record<string, GainNode> = {}; private bed!: GainNode; private slow!: Dial; private deep!: Dial; private pipe!: Dial; private roofed = 0; private sink!: Dial; private still: { vol: Dial; src: AudioBufferSourceNode | null; g: GainNode } | null = null; private meter: AnalyserNode | null = null; private limiter: DynamicsCompressorNode | null = null;
  private ear: Ear = { pos: { x: 0, y: 2, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, vel: { x: 0, y: 0, z: 0 } };
  private track: Track = 'none'; private level = 0.3; private warp = 1; private car: EngineState | null = null; private carVoice = 'muscle'; private near: OtherCar[] = []; private lastT = 0; private broken = false; private planAt = 0; private planned = false; private road = -99; private hush = 0; private missing = new Set<string>(); private stall = 0; private bedAt = 1; private wasSlow = 1; private sag = new Sag(); /** Has run at least once, so it may start again without a tap. */ private woken = false; private muted = false;

  constructor(private g: Game, private opt: AudioOptions) {
    if (budget.plain) this.broken = true; /* no sound at all: this phone has closed the page again and again */ else try { this.open(); } catch (e) { this.fail(e); }
    if (opt.auto !== false) this.wire = new Wiring(g, this, () => this.eng);
    if (typeof window !== 'undefined' && this.ctx && !opt.offline) {
      // iOS only starts sound from a real tap, and takes it away after a phone call or Siri. Any touch brings it back.
      const wake = () => { if (this.refused) this.renew(); this.unlock(); if (this.ctx?.state !== 'running') this.askedAt ||= performance.now(); }; for (const k of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(k, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.sleep(); else this.unlock(); }); window.addEventListener('pagehide', () => this.sleep()); window.addEventListener('pageshow', () => { if (!document.hidden) this.unlock(); });
    }
  }
  private fail(e: unknown): void { if (!this.broken) console.warn('Sound is off:', e); this.broken = true; }

  // ---------------------------------------------------------------- graph
  private open(): void {
    const C = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext; if (!C && !this.opt.offline) return;
    const ctx = (this.ctx = (this.opt.offline as unknown as AudioContext) ?? (new C({ latencyHint: 'interactive' }) as AudioContext)), G = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    // a call, Siri or an alarm makes the state "interrupted"; when it is over the state changes again, and nobody should have to tap for the sound to come back
    if (!this.opt.offline) ctx.addEventListener?.('statechange', () => { if (ctx !== this.ctx) return; const s = ctx.state; if (s === 'running') { this.woken = true; this.askedAt = 0; this.renewed = 0; } else if (this.woken && s !== 'closed') this.unlock(); });
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -12; glue.knee.value = 8; glue.ratio.value = 1.8; glue.attack.value = 0.012; glue.release.value = 0.16;
    const lim = (this.limiter = ctx.createDynamicsCompressor()); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
    // browsers add make-up gain to compressors; take it back out so levels mean what they say: the scene "desk" of tools/audio/record.mjs draws the curve
    const trim = G(0.64), post = G(1), clip = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n), k = 0.72; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < k ? a : k + (0.97 - k) * Math.tanh((a - k) / (0.97 - k))); } clip.curve = c;
    this.master = G(1); const rum = ctx.createBiquadFilter(); rum.type = 'highpass'; rum.frequency.value = 42; rum.Q.value = 0.7; this.master.connect(rum); /* nobody hears below that, but the limiter does */ let last = rum; if (budget.phone) { last = ctx.createBiquadFilter(); last.type = 'highshelf'; last.frequency.value = 6500; last.gain.value = 3; rum.connect(last); } last.connect(glue); /* sound unpacked at a lower rate loses 1 to 2 dB above 4 kHz and 5 above 8 (tools/audio/render.mjs, WL_QUERY): this gives most of it back */ glue.connect(trim); trim.connect(lim); lim.connect(post); post.connect(clip); clip.connect(ctx.destination); this.meter = ctx.createAnalyser(); this.meter.fftSize = 2048; clip.connect(this.meter);
    const F = (type: BiquadFilterType, hz: number, q: number) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
    // In slow motion the crash stays readable while everything that only accompanies it sinks deep down.
    const all = G(1), fil = F('lowpass', 20000, 0.6), deep = F('lowpass', 20000, 0.7); fil.connect(all); deep.connect(all); all.connect(this.master); this.sfx = new Dial(all.gain, 0.9); this.slow = new Dial(fil.frequency, undefined, 0.02); this.deep = new Dial(deep.frequency, undefined, 0.02);
    this.bed = G(1); this.bed.connect(deep); for (const b of ['world', 'own', 'traffic', 'air'] as const) { this.bus[b] = G(LEVEL[b]); if (b !== 'world') this.bus[b].connect(this.bed); } this.bus.ui = G(LEVEL.ui); this.bus.ui.connect(all);
    // Twenty crashes at once are not twenty times as loud: they share a compressor of their own, so that a pile-up does not push the car and the music through the limiter. The first blow passes before it closes.
    const shelf = F('lowshelf', 90, 0.7); shelf.gain.value = -4; shelf.connect(fil); // slow motion pushes crashes down to where only the limiter hears them
    const press = ctx.createDynamicsCompressor(), hits = (this.bus.crash = G(CRASH)); press.threshold.value = -11; press.knee.value = 8; press.ratio.value = 2.2; press.attack.value = 0.022; press.release.value = 0.25; this.bus.world.connect(press); press.connect(hits); hits.connect(shelf); this.sink = new Dial(hits.gain, CRASH); this.bus.front = G(LEVEL.world); this.bus.front.connect(shelf);
    // A phone plays nothing under 200 Hz. The ear fills in a low note when it hears the harmonics, so make them from the lows of engines and crashes.
    const lows = F('lowpass', 150, 0.6), bend = ctx.createWaveShaper(), mids = F('bandpass', 470, 0.6), cutLow = F('highpass', 250, 0.8), fat = G(LEVEL.fat), w = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 3 + 0.35; w[i] = Math.tanh(x) - Math.tanh(0.35); } bend.curve = w; hits.connect(lows); this.bus.front.connect(lows); this.bus.own.connect(lows); lows.connect(bend); bend.connect(cutLow); cutLow.connect(mids); mids.connect(fat); fat.connect(all);
    let echo: AudioNode | null = null;
    if (this.g?.settings?.v?.quality !== 'low' && !budget.light) { const v = ctx.createConvolver(); v.normalize = false; v.buffer = street(ctx, budget.phone ? 0.6 : 1.25); const e = G(1), o = G(LEVEL.echo); e.connect(v); v.connect(o); o.connect(fil); echo = e; }
    // the pipe: two short echoes that feed each other, one per ear. Open only under a roof
    const into = G(0), L = ctx.createDelay(0.2), R = ctx.createDelay(0.2), fl = F('lowpass', 2900, 0.5), fr = F('lowpass', 2500, 0.5), gl = G(0.6), gr = G(0.6), pl = panner(ctx, -0.8), pr = panner(ctx, 0.8), po = G(LEVEL.pipe); this.pipe = new Dial(into.gain, 0); L.delayTime.value = 0.037; R.delayTime.value = 0.053; for (const b of ['own', 'traffic', 'crash'] as const) this.bus[b].connect(into);
    into.connect(L); L.connect(fl); fl.connect(gl); gl.connect(R); R.connect(fr); fr.connect(gr); gr.connect(L); fl.connect(pl); fr.connect(pr); pl.connect(po); pr.connect(po); po.connect(deep); if (echo) { const x = G(0.35); po.connect(x); x.connect(echo); }
    const sg = G(0); sg.connect(all); this.still = { vol: new Dial(sg.gain, 0), src: null, g: sg };
    this.voices = new Voices(ctx, this.bank, this.ear, this.bus.world, this.bus.ui, echo, this.bus.front); this.eng = new Engines(ctx, this.bank, this.ear, this.bus.own, this.bus.traffic, this.bus.air); this.tune = new Music(ctx, this.bank, this.master);
    this.voices.onDuck = (a, s) => { if (this.loud) this.tune!.duck(a, s); }; this.eng.onShot = (name, vol, rate) => { this.shot(name, null, vol, rate); };
    this.tune.lean = budget.phone; this.tune.onFiles = () => this.plan(); this.voices.onMiss = (f, late, again) => { const t = ctx.currentTime; void this.bank.load(f).then((l) => { if (l && ctx.currentTime - t < late) try { again(); } catch (e) { this.fail(e); } }); };
    if (this.opt.offline) this.bank.plan(Object.keys(FILES) as FileId[]); // a recording wants everything there before it begins. The game unpacks nothing before the first tap, see update()
  }
  /** When a tap first asked the context to run, 0 = it runs or nobody has asked. */ private askedAt = 0; private renewed = 0;
  /** Asked a while ago and still silent: some phones never give a context back after a call or a long time in the background. */
  private get refused(): boolean { return !!this.ctx && !this.broken && !this.mute && this.ctx.state !== 'running' && this.askedAt > 0 && performance.now() - this.askedAt > 1500 && this.renewed < 2 && !document.hidden; }
  /** Then a new one is made, in the tap, where it is allowed to start. What is unpacked is kept. */
  private renew(): void { const old = this.ctx!, n = this.renewed + 1; try { this.open(); } catch { this.ctx = old; } this.renewed = n; if (this.ctx === old) return; this.askedAt = 0; this.lastT = 0; this.bedAt = 1; this.planAt = 0; try { old.close()?.catch?.(() => {}); } catch { /* gone already */ } }
  unlock(): void {
    const c = this.ctx; if (!c || this.broken || this.mute || c.state === 'running' || c.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try { const m = this.master.gain; m.cancelScheduledValues(c.currentTime); m.setValueAtTime(0, c.currentTime); m.setTargetAtTime(1, c.currentTime + 0.01, 0.06); /* never with a bang */ const r = c.resume(); r?.catch?.(() => { /* not a real tap yet */ }); const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch { /* try again on the next tap */ }
  }
  private sleep(): void { const c = this.ctx; if (c && c.state === 'running') try { c.suspend()?.catch?.(() => {}); } catch { /* already gone */ } }
  /** Somebody who listens to the music alone does not want it to dive for crashes he cannot hear. */
  private get loud(): boolean { return (this.g?.settings?.v?.sfx ?? 0.9) > 0.05; }
  /** Both sliders at zero: the whole machine stands still and costs no battery. */
  private get mute(): boolean { const S = this.g?.settings?.v; return !this.opt.offline && !!S && S.sfx < 0.01 && S.music < 0.01; }
  private get live(): boolean { return !!this.ctx && (!!this.opt.offline || this.ctx.state === 'running'); }
  /** After a phone call iOS sometimes says "running" while its clock stands still. Switching off and on again helps there too. */
  private stuck(dt: number): void { this.stall += dt; if (this.stall < 0.8) return; this.stall = -2; const c = this.ctx!; try { c.suspend()?.then(() => c.resume())?.catch?.(() => {}); } catch { /* wait for a tap */ } }
  get ready(): boolean { return this.live && this.bank.settled; }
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
  private mark(k: 'engine' | 'others' | 'listener' | 'scale' | 'energy'): void { if (this.wire) this.wire.manual[k] = this.g.time?.real ?? 0; }

  // ---------------------------------------------------------------- what the wiring uses
  shot(name: string, pos: V3 | null, vol: number, rate: number, delay = 0, tone = 1): void {
    if (!this.voices || this.broken || !this.live) { if (!Voices.resolve(name)) this.unknown(name); return; }
    try { if (!this.voices.play(name, pos, vol, rate, delay, tone)) this.unknown(name); } catch (e) { this.fail(e); }
  }
  private unknown(n: string): void { if (!this.missing.has(n)) { this.missing.add(n); console.warn(`No sound called "${n}"`); } }
  beat(div = 1): number { return this.tune?.untilBeat(div) ?? 0; }
  /** Length of half a beat in seconds. */ get half(): number { return this.tune?.half ?? 0.23; }
  listener(p: V3, f: V3, v: V3): void { const e = this.ear; e.pos.x = p.x; e.pos.y = p.y; e.pos.z = p.z; e.fwd.x = f.x; e.fwd.y = f.y; e.fwd.z = f.z; e.vel.x = v.x; e.vel.y = v.y; e.vel.z = v.z; }
  scale(s: number): void { this.warp = clamp(Number.isFinite(s) ? s : 1, 0.05, 1); }
  engine(s: EngineState | null, voice: string): void { this.car = s; this.carVoice = voice; }
  others(l: OtherCar[]): void { this.near = l; }
  music(t: Track): void { this.track = t; if (this.live) this.play_(); }
  /** Hands the tune to the music, or takes it away when nobody wants to hear it. Nothing is unpacked before there is sound. */
  private play_(): void { const m = this.tune!, t = (this.g?.settings?.v?.music ?? 1) < 0.01 ? 'none' : this.track; if (m.want !== t && (t === 'none' || !tuneFiles(t).length || this.ctx!.currentTime >= m.rest)) m.set(t); }
  /** Which sounds should be in memory now: on the title only the menu and its tune, at the wheel everything that is heard there. A results screen or a quick look at the menu throws nothing away. */
  private plan(): void {
    if (this.opt.offline || !this.live) return; const g = this.g, t = g?.time?.real ?? 0, drive = !!g?.playing || g?.ui?.screen === 'results'; this.planAt = t + 0.5; if (drive) this.road = t; const wheel = drive || t - this.road < 2; if (!wheel && this.road > 0) { this.road = -99; this.bank.calm(); } const must = new Set<FileId>(this.loud ? MENU : NOTHING), tune = this.tune!.files;
    if (this.loud && wheel) { for (const f of engineFiles(voiceBase(this.carVoice), false)) must.add(f); for (const f of DRIVE) must.add(f); } if (this.loud) this.eng!.files(must); for (const f of tune) must.add(f);
    this.bank.plan([...must], this.loud && wheel ? MORE : NOTHING); if (this.bank.settled) void this.bank.fetchAhead(AHEAD);
  }
  /** Something is about to be heard: have it ready. */
  soon(f: FileId): void { if (this.live && this.loud) this.bank.ask(f); }
  /** How far a chain of bangs has come, 0..1: engine, street and music make room for it, a little more with every bang. */
  aside(k: number): void { const r = this.voices?.roof; if (r) r.hush = Math.max(r.hush, clamp01(k)); }
  energy(e: number): void { this.level = e; }
  snap(e: number): void { this.level = e; this.tune?.snap(e); }
  tint(t: Tint): void { if (this.tune) this.tune.tint = t; }
  /** 0 open sky .. 1 inside a tunnel. */
  roof(k: number): void { this.roofed = clamp01(k); }
  /** The heartbeat and the air that are left when time nearly stops. */
  private stillness(k: number, now: number): void {
    const s = this.still; if (!s) return; if (k > 0.02 && !s.src) { const c = this.bank.cut(LOOPS.stillness); if (!c) return; const n = this.ctx!.createBufferSource(); n.buffer = c.buf; n.loop = true; n.loopStart = c.at; n.loopEnd = c.at + c.len; n.connect(s.g); n.start(now, c.at); s.src = n; }
    s.vol.to(k, now, k > s.vol.target ? 0.12 : 0.05); if (k === 0 && s.src) { const n = s.src; n.stop(now + 0.5); n.onended = () => { n.disconnect(); free(n); }; s.src = null; }
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, realDt: number): void {
    if (this.broken) { try { this.wire?.update(dt, realDt); } catch { /* no sound: only the hand that shakes is left */ } return; }
    try {
      if (!this.planned && this.live) { this.planned = true; this.plan(); } this.wire?.update(dt, realDt); const c = this.ctx; if (!c) return; if (this.mute !== this.muted) { this.muted = this.mute; if (this.muted) this.sleep(); else if (this.woken) this.unlock(); } if (!this.live) return;
      const now = c.currentTime, real = clamp(now - this.lastT, 0, 0.1); if (now === this.lastT && !this.opt.offline) this.stuck(realDt); else this.stall = 0; this.lastT = now; const S = this.g?.settings?.v, slow = clamp01((Math.pow(this.warp, 0.5) - 0.42) / 0.58), paused = !!this.g?.paused; // 0 at a sixth of normal speed .. 1
      this.hush = paused ? 1 : 0; this.sfx.to((S?.sfx ?? 0.9) ** 1.5, now, 0.05); const v = this.voices!, e = this.eng!, roof = v.roof; roof.update(real);
      this.slow.to(paused ? 350 : lerp(4200, 20000, slow * slow), now, 0.04); this.deep.to(paused ? 350 : 260 + 19740 * slow ** 3, now, slow < this.wasSlow ? 0.03 : 0.07); this.sink.to(CRASH * lerp(0.45, 1, slow), now, slow < this.wasSlow ? 0.16 : 0.06); this.stillness(paused ? 0 : (1 - slow) ** 0.8 * 0.62, now);
      const bed = Math.pow(10, -roof.bed / 20) * lerp(0.4, 1, slow); if (Math.abs(bed - this.bedAt) > 0.01) { this.bed.gain.setTargetAtTime(bed, now, bed < this.bedAt ? 0.01 : 0.14); this.bedAt = bed; } this.wasSlow = slow; this.pipe.to(paused ? 0 : this.roofed, now, 0.09);
      this.play_(); const real_ = this.g?.time?.real ?? 0; if (real_ >= this.planAt || real_ < this.planAt - 1) this.plan();
      v.setWarp(lerp(0.5, 1, slow)); e.warp = slow; e.roofed = this.roofed; e.own_(paused ? null : this.car, this.carVoice, real); e.crowd(paused ? NONE : this.near, real); v.update(); this.tune!.setEnergy(this.level); this.tune!.update(real, LEVEL.music * (S?.music ?? 0.7) ** 1.5 * 1.6 * (this.loud ? Math.pow(10, -roof.music / 20) : 1), this.sag.speed(this.warp, slow, real), this.hush, lerp(0.5, 1, clamp01((slow - 0.08) / 0.4)));
    } catch (e) { this.fail(e); }
  }
  /** A new run: nothing from the last one keeps ringing. */
  reset(): void { this.wire?.reset(); this.voices?.quiet(); this.car = null; }
}
const NONE: OtherCar[] = [], NOTHING: FileId[] = [];
/** Fetched quietly once the first sounds play, in the order they are likely to be wanted. */
const AHEAD: FileId[] = [...new Set<FileId>([...MENU, ...DRIVE, ...tuneFiles('race'), ...tuneFiles('roam'), ...tuneFiles('arena'), ...MORE, ...(Object.keys(FILES) as FileId[]).filter((f) => !f.endsWith('lead_side') || !budget.phone)])];
/** A fixed place left or right. Old web views without a panner get the middle. */
function panner(ctx: BaseAudioContext, x: number): AudioNode { if (typeof ctx.createStereoPanner !== 'function') return ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = x; return p; }

/** The echo of a wet street between tall buildings: a few hard slaps, then a short dark tail. A phone gets the slaps and half of the tail: every tenth of a second costs work in each block of sound. */
function street(ctx: BaseAudioContext, secs: number): AudioBuffer {
  const r = ctx.sampleRate, n = Math.floor(r * secs), b = ctx.createBuffer(2, n, r); let s = 7; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0, sum = 0;
    for (let i = 0; i < n; i++) { const t = i / r, open = 0.42 * Math.exp(-t * 3.2) + 0.05; y += (rnd() - y) * open; d[i] = t < 0.018 ? 0 : y * Math.exp(-t * 5.4) * Math.min(1, (t - 0.018) * 40); }
    for (const [t, a] of ch ? [[0.047, 5], [0.103, 3.6], [0.188, 2.4], [0.31, 1.3]] : [[0.038, 5], [0.121, 3.4], [0.169, 2.6], [0.342, 1.2]]) { const i = Math.floor(t * r); for (let k = 0; k < 60; k++) d[i + k] += rnd() * a * Math.exp(-k / 18) * 0.25; }
    for (let i = 0; i < n; i++) sum += d[i] * d[i]; const g = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= g;
  }
  return b;
}

export function createAudio(g: Game, opt: AudioOptions = {}): AudioDebug { return new Audio(g, opt); }
