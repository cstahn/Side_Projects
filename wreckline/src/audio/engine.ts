import { clamp, clamp01, damp, lerp, smooth } from '../core/math';
import type { Drive } from './gearbox';
import type { ActorId, V3 } from '../core/types';
import type { Bank } from './bank';
import type { FileId } from './files';
import { LOOPS } from './manifest';
import { free } from './music';
import { Dial } from './param';
import { engineFiles, engineLoops } from './plan';
import { place, type Ear, type Placed } from './voices';

/** idle and red line in the rpm the loops were rendered at, plus the car's habits. */
const V: Record<string, { idle: number; red: number; vol: number; pops: number; turbo: number; blow: number }> = {
  muscle: { idle: 800, red: 6500, vol: 1.0, pops: 0.75, turbo: 0, blow: 0 },
  tuner: { idle: 950, red: 8400, vol: 0.9, pops: 0.9, turbo: 1, blow: 1 },
  diesel: { idle: 580, red: 3000, vol: 1.05, pops: 0.05, turbo: 0.65, blow: 0.6 },
  buggy: { idle: 950, red: 6800, vol: 0.92, pops: 0.6, turbo: 0, blow: 0 },
  gt: { idle: 1000, red: 9200, vol: 0.95, pops: 0.5, turbo: 0, blow: 0 },
  wedge: { idle: 1250, red: 10400, vol: 0.92, pops: 0.95, turbo: 0.7, blow: 0.8 },
  hauler: { idle: 490, red: 2400, vol: 1.1, pops: 0, turbo: 0.9, blow: 0.8 },
  van: { idle: 760, red: 5200, vol: 0.95, pops: 0.35, turbo: 0, blow: 0 },
  rod: { idle: 620, red: 5200, vol: 1.05, pops: 1, turbo: 0, blow: 0 },
  cab: { idle: 780, red: 5600, vol: 0.92, pops: 0.25, turbo: 0, blow: 0 },
  wrecker: { idle: 520, red: 2300, vol: 1.05, pops: 0, turbo: 0.35, blow: 0 },
  monster: { idle: 780, red: 7000, vol: 1.12, pops: 0.7, turbo: 0, blow: 0 },
  coach: { idle: 540, red: 2300, vol: 1.0, pops: 0, turbo: 1, blow: 1 },
  rig: { idle: 480, red: 2000, vol: 1.12, pops: 0, turbo: 0.6, blow: 0.9 },
  electric: { idle: 1500, red: 9000, vol: 0.8, pops: 0, turbo: 0, blow: 0 },
};
export const voiceBase = (v: string) => { const b = v.split('@')[0]; return V[b] ? b : 'muscle'; };
export const voicePitch = (v: string) => +(v.split('@')[1] ?? 1) || 1;

interface Layer { rpm: number; on: boolean; src: AudioBufferSourceNode; rate: Dial; gain: Dial; g: GainNode }

/** How much of loop i to use at rpm r. Neighbours swap over in a narrow band half way (in pitch) between them. */
export function blend(rpms: readonly number[], r: number, i: number): number {
  const lo = i > 0 ? Math.log(r / rpms[i - 1]) / Math.log(rpms[i] / rpms[i - 1]) : 1, hi = i < rpms.length - 1 ? Math.log(r / rpms[i]) / Math.log(rpms[i + 1] / rpms[i]) : 0;
  return Math.sin(smooth(0.28, 0.72, lo) * Math.PI / 2) * Math.cos(smooth(0.28, 0.72, hi) * Math.PI / 2);
}

/** One running engine: loops recorded at several speeds, on and off the throttle, faded into each other. */
class Motor {
  private layers: Layer[] = []; readonly out: GainNode; private filt: BiquadFilterNode; private lvl: Dial; private cut: Dial;
  private onR: number[] = []; private offR: number[] = []; readonly base: string; readonly pitch: number; ok = false; /** What it plays from: this sound has to stay. */ readonly files: FileId[];
  constructor(private ctx: BaseAudioContext, bank: Bank, readonly voice: string, to: AudioNode, lite: boolean) {
    this.base = voiceBase(voice); this.pitch = voicePitch(voice); this.files = engineFiles(this.base, lite);
    this.out = ctx.createGain(); this.out.gain.value = 0; this.filt = ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 3000; this.filt.Q.value = 0.5; this.filt.connect(this.out); this.out.connect(to); this.lvl = new Dial(this.out.gain); this.cut = new Dial(this.filt.frequency, undefined, 0.03);
    for (const on of [true, false]) {
      for (const s of engineLoops(this.base, on, lite)) { // distant cars make do with fewer
        const c = bank.cut(s); if (!c) continue;
        const src = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 0; src.buffer = c.buf; src.loop = true; src.loopStart = c.at; src.loopEnd = c.at + c.len; src.connect(g); g.connect(this.filt); src.start(ctx.currentTime + 0.01, c.at + Math.random() * c.len * 0.9);
        (on ? this.onR : this.offR).push(c.rpm); this.layers.push({ rpm: c.rpm, on, src, g, rate: new Dial(src.playbackRate, undefined, 0.001), gain: new Dial(g.gain, 0) });
      }
    }
    this.ok = this.layers.length > 0;
  }
  /** rpm, load 0..1 */
  set(rpm: number, load: number, vol: number, bend: number, bright: number, tc = 0.03): void {
    const v = V[this.base], r = Math.max(v.idle * 0.6, v.idle + (v.red - v.idle) * rpm), now = this.ctx.currentTime, l = this.offR.length ? smooth(0.05, 0.55, load) : 1; let a = 0, b = 0;
    for (const k of this.layers) {
      const R = k.on ? this.onR : this.offR, w = blend(R, r, k.on ? a++ : b++) * (k.on ? Math.sin(l * Math.PI / 2) : Math.cos(l * Math.PI / 2) * 0.8);
      k.gain.to(w < 0.002 ? 0 : w, now, tc); k.rate.to(clamp((r / k.rpm) * this.pitch * bend, 0.06, 6), now, Math.min(tc, 0.025));
    }
    this.cut.to(clamp(bright, 200, 20000), now, 0.05); this.lvl.to(vol * v.vol, now, tc);
  }
  kill(fade = 0.1): void { const now = this.ctx.currentTime; this.lvl.to(0, now, fade / 3); for (const k of this.layers) try { k.src.stop(now + fade + 0.05); k.src.onended = () => { k.src.disconnect(); free(k.src); }; } catch { /* gone */ } setTimeout(() => this.out.disconnect(), (fade + 0.2) * 1000); }
}

/** A noise loop with its own volume, pitch and tone. */
class Bed {
  private src: AudioBufferSourceNode | null = null; private g: GainNode; private f: BiquadFilterNode; private vol: Dial; private rate: Dial | null = null; private cut: Dial;
  constructor(private ctx: BaseAudioContext, private bank: Bank, private name: string, to: AudioNode) { this.g = ctx.createGain(); this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 18000; this.f.Q.value = 0.5; this.f.connect(this.g); this.g.connect(to); this.vol = new Dial(this.g.gain, 0); this.cut = new Dial(this.f.frequency, undefined, 0.03); }
  private silent = 0; /** The file it plays from right now. */ get file(): FileId | null { return this.src ? LOOPS[this.name][0] : null; }
  set(vol: number, rate = 1, cut = 18000, tc = 0.05): void {
    const now = this.ctx.currentTime;
    if (vol < 0.002) { this.vol.to(0, now, tc); if (this.src && ++this.silent > 240) { this.src.stop(); this.src.disconnect(); free(this.src); this.src = null; } return; }
    this.silent = 0;
    if (!this.src) { const c = this.bank.cut(LOOPS[this.name]); if (!c) return; const s = this.ctx.createBufferSource(); s.buffer = c.buf; s.loop = true; s.loopStart = c.at; s.loopEnd = c.at + c.len; s.playbackRate.value = rate; s.connect(this.f); s.start(now, c.at + Math.random() * c.len * 0.9); this.src = s; this.rate = new Dial(s.playbackRate, undefined, 0.003); }
    this.vol.to(vol, now, tc); this.rate!.to(rate, now, tc); this.cut.to(cut, now, tc);
  }
}

interface Other { id: ActorId; m: Motor | null; voice: string; g: GainNode; pan: StereoPannerNode | null; vol: Dial; pd: Dial | null; seen: number; idle: number }
export interface OtherCar { id: ActorId; pos: V3; vel: V3; rpm: number; load: number; big: boolean; /** optional: engine voice, default by size */ voice?: string }

/** Everything that hums: the player's car and what it does to the road and air, up to four other cars, and the weather. */
export class Engines {
  private motor: Motor | null = null; private beds: Record<string, Bed>; private others: Other[] = [];
  private gear = 1; private dip = 0; private spool = 0; private wasLoad = 0; private wasBoost = 0; private popAt = 0; private popRest = 0; private pops = 0; private wob = 0; private speedUp = 0; private skid = 0; private stale = 0; /** 0..1: gas away and the engine holds the car back. */ private drag = 0; private spit = 0; /** 1 after work, runs out in four seconds of rolling: then there is no petrol left in the pipe. */ private hot = 0;
  /** Slow motion pitch. */ warp = 1; /** 0 open sky .. 1 inside a tunnel: tyres and engine come back off the walls, the weather stays outside. */ roofed = 0;
  /** Extra one-shots (gear clunk, backfire, blow-off) go through the effect mixer. */
  onShot: (name: string, vol: number, rate: number) => void = () => {};
  /** Live numbers for the sound page. */
  readonly info = { spool: 0, rpm: 0, load: 0, voice: '' };
  private P: Placed = { gain: 1, pan: 0, cut: 20000, dist: 0 };

  constructor(private ctx: BaseAudioContext, private bank: Bank, private ear: Ear, private own: AudioNode, traffic: AudioNode, air: AudioNode) {
    const bed = (n: string, to: AudioNode) => new Bed(ctx, bank, n, to);
    this.beds = { skid: bed('skid', own), skid_low: bed('skid_low', own), skid_wet: bed('skid_wet', own), scrape: bed('scrape', own), brake: bed('brake', own), boost: bed('boost', own), turbo: bed('turbo', own), wind: bed('wind', air), road: bed('road', air), rain: bed('rain', air), gale: bed('gale', air), city: bed('city', air) };
    for (let i = 0; i < 4; i++) { const g = ctx.createGain(); g.gain.value = 0; let pan: StereoPannerNode | null = null; if (typeof ctx.createStereoPanner === 'function') { pan = ctx.createStereoPanner(); g.connect(pan); pan.connect(traffic); } else g.connect(traffic); this.others.push({ id: -1, m: null, voice: '', g, pan, vol: new Dial(g.gain, 0), pd: pan ? new Dial(pan.pan, 0) : null, seen: 0, idle: 0 }); }
  }

  /** Seconds without a car. */ private off = 0;
  /** Every frame. null = no car. dt in real seconds. */
  own_(s: Drive | null, voice: string, dt: number): void {
    if (s && (!this.motor || this.motor.voice !== voice)) { this.motor?.kill(0.15); this.motor = null; if (this.bank.has(engineFiles(voiceBase(voice), false))) { this.motor = new Motor(this.ctx, this.bank, voice, this.own, false); if (!this.motor.ok) { this.motor.kill(0); this.motor = null; } this.info.voice = voice; } } // not there yet: silent for a moment
    const B = this.beds, m = this.motor;
    this.off = s ? 0 : this.off + dt; if (m && this.off > 4) { m.kill(0.05); this.motor = null; return; } // nobody has driven for a while
    if (!s || !m) { m?.set(0.05, 0, 0, 1, 800, 0.12); for (const k of ['skid', 'skid_low', 'skid_wet', 'scrape', 'brake', 'boost', 'turbo', 'wind', 'road']) B[k].set(0, 1, 18000, 0.12); this.spool = 0; this.wasLoad = 0; this.wasBoost = 0; return; }
    const v = V[m.base], w = this.warp, rpm = clamp(s.rpm, 0, 1.08), load = clamp01(s.load), boost = clamp01(s.boost), now = this.ctx.currentTime;
    // gear change: a short hole in the sound, a clunk, and unburnt fuel when it was working hard
    if (s.gear !== this.gear) { const up = s.gear > this.gear; this.gear = s.gear; this.dip = up ? 1 : 0.5; if (s.gear > 0 && (up || this.dip === 0.5 && load > 0.3)) this.onShot('gear', up ? 1 : 0.7, 1); if (up && this.wasLoad > 0.6 && now > this.popRest && Math.random() < v.pops * 0.35) { this.pops = 1; this.popAt = now + 0.05; this.popRest = now + 2.5; } if (up && this.spool > 0.6 && v.blow) this.onShot('blowoff', 0.55 * v.blow, 1.1); }
    this.dip = damp(this.dip, 0, 13, dt);
    const lift = this.wasLoad > 0.55 && load < 0.25; if (lift) { this.wasLoad = load; if (rpm > 0.55 && now > this.popRest && Math.random() < v.pops) { this.popRest = now + 2.5; this.pops = 1 + Math.floor(Math.random() * 3 * v.pops + rpm); this.popAt = now + 0.09; } if (this.spool > 0.5 && v.blow) this.onShot('blowoff', v.blow * (0.5 + this.spool * 0.6), m.base === 'diesel' ? 0.75 : 1); }
    else this.wasLoad = damp(this.wasLoad, load, load > this.wasLoad ? 20 : 4, dt);
    // The gas is a button now, and letting go of it is how one slows down: the engine has to say so. It drops back, hums deep under its own drag and spits a little; a diesel flutters instead.
    const hold = s.coast && load < 0.3 && boost < 0.3 && !s.air ? smooth(0.22, 0.6, rpm) * smooth(6, 16, s.speed) : 0; this.drag = damp(this.drag, hold, hold > this.drag ? 5 : 12, dt);
    this.hot = load > 0.5 ? 1 : Math.max(0, this.hot - dt / 4); if (hold > 0.35 && this.drag > 0.3 && this.hot > 0) { if ((this.spit -= dt) <= 0) { this.spit = 0.75 + Math.random() * 0.9; const k = v.pops > 0.2 ? 0.45 + 0.55 * v.pops : 0.6; this.onShot('crackle', k * hold * (0.75 + Math.random() * 0.4), (v.pops > 0.2 ? 0.92 : 0.6) + 0.2 * rpm); } } else this.spit = Math.min(this.spit, 0.12);
    if (this.wasBoost > 0.6 && boost < 0.3 && v.pops > 0.2 && now > this.popRest) { this.popRest = now + 2.5; this.pops = 2; this.popAt = now + 0.06; } this.wasBoost = boost;
    if (this.pops > 0 && now >= this.popAt) { this.pops--; this.popAt = now + 0.05 + Math.random() * 0.13; this.onShot('backfire', 0.5 + Math.random() * 0.6, 0.9 + Math.random() * 0.25); }
    this.spool = damp(this.spool, clamp01(load * smooth(0.18, 0.75, rpm) + boost * 0.3), load > 0.4 ? 1.9 : 4.5, dt);
    this.wob += dt * (5 + rpm * 9); const shake = 1 + (Math.sin(this.wob * 6.1) + Math.sin(this.wob * 9.7 + 1)) * (0.004 + 0.006 * (1 - rpm)) + boost * 0.012 * Math.sin(this.wob * 23); // no engine turns perfectly evenly
    const loud = (0.34 + 0.34 * rpm + 0.32 * load + 0.1 * this.drag * (1 + 0.35 * Math.sin(this.wob * 9))) * (1 - this.dip * 0.62) * (1 + boost * 0.3) * (s.air ? 0.92 : 1), bright = (900 + 4200 * rpm + 9500 * load * (0.35 + rpm)) * (0.35 + 0.65 * w);
    m.set(rpm, load * (1 - this.dip), loud * 0.62, shake * lerp(0.6, 1, w), bright);
    B.turbo.set(v.turbo * this.spool * this.spool * 0.10 * (1 - this.dip * 0.7), (0.42 + 0.72 * this.spool) * (m.base === 'diesel' ? 0.7 : 1) * lerp(0.6, 1, w), 16000, 0.05);
    B.boost.set(boost * 0.55, (0.86 + 0.24 * clamp01(s.speed / 80)) * lerp(0.55, 1, w), lerp(1400, 14000, boost) * w, 0.05);
    const sp = clamp01(s.speed / 82); B.wind.set(sp * sp * (s.air ? 1.5 : 1) * 1.05, (0.62 + 0.75 * sp) * lerp(0.6, 1, w), 500 + 7500 * sp * w, 0.12); B.road.set((s.air ? 0 : 1) * Math.pow(sp, 1.4) * (1 - 0.4 * clamp01(s.wet)) * (0.75 + 0.55 * this.roofed), (0.55 + 0.7 * sp) * lerp(0.6, 1, w), 700 + 5200 * sp * w, s.air ? 0.04 : 0.08);
    this.skid = damp(this.skid, s.air ? 0 : clamp01(s.skid), s.skid > this.skid ? 18 : 10, dt); const k = this.skid, wet = clamp01(s.wet), fast = smooth(3, 16, s.speed);
    B.skid.set(smooth(0.28, 0.8, k) * fast * (1 - 0.72 * wet) * 0.5, (0.80 + 0.26 * k + 0.05 * Math.sin(this.wob * 1.3)) * lerp(0.6, 1, w), 9000 * (0.3 + 0.7 * w), 0.04); B.skid_low.set(smooth(0.03, 0.35, k) * fast * (1 - 0.5 * wet) * 0.42, (0.8 + 0.4 * clamp01(s.speed / 60)) * lerp(0.6, 1, w), 7000, 0.05);
    B.skid_wet.set((smooth(0.05, 0.6, k) * 0.5 + 0.2 * sp) * wet * (s.air ? 0 : 1), (0.75 + 0.45 * sp) * lerp(0.6, 1, w), 11000, 0.07); B.brake.set(Math.pow(clamp01(s.brake ?? 0), 1.3) * (0.35 + 0.65 * sp) * (1 - 0.45 * wet) * 0.85, (0.72 + 0.5 * sp) * lerp(0.6, 1, w), 900 + 5200 * clamp01(s.brake ?? 0) * w, 0.07); B.scrape.set(clamp01(s.scrape) * 0.85, (0.72 + 0.5 * clamp01(s.speed / 60)) * lerp(0.6, 1, w), 12000 * (0.3 + 0.7 * w), 0.035);
    this.info.spool = this.spool; this.info.rpm = rpm; this.info.load = load;
  }

  /** Four rivals beside the car are together as loud as one, or the player cannot hear his own gears in a race. */
  private pack = 1; private packed = 0;
  /** Every frame. Keeps the four that matter most, preferring the ones already playing. */
  crowd(list: readonly OtherCar[], dt: number): void {
    for (const o of this.others) o.seen = 0; this.pack = 1 / Math.sqrt(Math.max(1, this.packed)); this.packed = 0;
    for (let pass = 0; pass < 4; pass++) {
      let best = -1, score = 0.03;
      for (let i = 0; i < list.length; i++) { const c = list[i]; let taken = false; for (const o of this.others) if (o.seen === 1 && o.id === c.id) taken = true; if (taken) continue; const near = c.big ? 15 : 10; place(c.pos, this.ear, near, c.big ? 130 : 85, this.P); let g = this.P.gain * (c.big ? 1.3 : 1) * (0.5 + 0.5 * c.load); for (const o of this.others) if (o.id === c.id) g *= 1.35; if (g > score) { score = g; best = i; } }
      if (best < 0) break;
      const c = list[best]; let o = this.others.find((x) => x.id === c.id) ?? null;
      if (!o) { for (const x of this.others) if (!x.seen && (!o || x.vol.target < o.vol.target)) o = x; if (!o) break; o.id = c.id; }
      o.seen = 1; this.drive(o, c);
    }
    for (const o of this.others) if (!o.seen) { o.vol.to(0, this.ctx.currentTime, 0.08); o.idle += dt; if (o.idle > 1.2 && o.m) { o.m.kill(0.05); o.m = null; o.id = -1; } } else o.idle = 0;
  }
  private drive(o: Other, c: OtherCar): void {
    const now = this.ctx.currentTime, voice = c.voice ?? (c.big ? 'diesel@0.92' : 'electric'), P = place(c.pos, this.ear, c.big ? 15 : 10, c.big ? 130 : 85, this.P);
    if (!o.m || o.voice !== voice) { o.m?.kill(0.06); o.m = null; if (!this.bank.has(engineFiles(voiceBase(voice), true))) return; o.m = new Motor(this.ctx, this.bank, voice, o.g, true); o.voice = voice; if (!o.m.ok) { o.m = null; return; } }
    // doppler: closing speed along the line between us, with a little showmanship
    const dx = c.pos.x - this.ear.pos.x, dy = c.pos.y - this.ear.pos.y, dz = c.pos.z - this.ear.pos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, close = -((c.vel.x - this.ear.vel.x) * dx + (c.vel.y - this.ear.vel.y) * dy + (c.vel.z - this.ear.vel.z) * dz) / d, dop = clamp(343 / (343 - clamp(close * 1.25, -140, 140)), 0.7, 1.7);
    o.m.set(clamp01(c.rpm), 0.35 + 0.65 * clamp01(c.load), 0.62 * (0.45 + 0.55 * c.rpm), dop * lerp(0.6, 1, this.warp), Math.min(P.cut, 1500 + 9000 * c.rpm) * (0.4 + 0.6 * this.warp), 0.05); this.packed += P.gain * P.gain; o.vol.to(P.gain * this.pack, now, 0.06); o.pd?.to(P.pan, now, 0.06);
  }

  /** Rain, gale and city hum, 0..1 each. */
  weather(rain: number, gale: number, city: number): void { const w = lerp(0.65, 1, this.warp), out = 1 - this.roofed; this.beds.rain.set(rain * (0.12 + 0.88 * out) * 0.95, w, 600 + (2400 + 13000 * rain) * out, 0.14); this.beds.gale.set(gale * (0.25 + 0.75 * out) * 0.6, (0.8 + 0.35 * gale) * w, 700 + 8300 * out, 0.25); this.beds.city.set(city * (0.3 + 0.7 * out) * 0.16, w, 2600, 0.6); }
  get running(): number { return this.others.filter((o) => o.seen).length; }
  /** Every file that sounds right now. */
  files(out: Set<FileId>): void { for (const f of this.motor?.files ?? []) out.add(f); for (const o of this.others) for (const f of o.m?.files ?? []) out.add(f); for (const k in this.beds) { const f = this.beds[k].file; if (f) out.add(f); } }
}
