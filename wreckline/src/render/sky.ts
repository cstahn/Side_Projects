/**
 * SKY: time of day, weather and lightning. Home is midnight; daylight is bright, clear and has its own colours in every district.
 *
 *  - `w` is the weather everybody reads (grip uses w.wet, props use w.wind and w.storm, audio uses w.rain).
 *  - The clock and the weather move in fixed steps, so a seeded run is the same on every phone. Colours are set once per frame.
 *  - Night hours pass at `clockSpeed`, daylight passes `dayRate` times faster. Modes sets both: events hold their light, free roam follows the player's choice.
 *  - The light that casts shadows is never lower than 25 degrees at night (moon) and 17 degrees by day (sun). It changes
 *    from sun to moon at two moments when its brightness is zero, so shadows never jump.
 */
import * as THREE from 'three';
import type { Game, ISky } from '../core/contracts';
import type { DistrictId, V3, WeatherState } from '../core/types';
import { clamp01, damp, lerp, smooth } from '../core/math';
import { Rng } from '../core/rng';
import { flashBudget } from '../fx/shared';
import { U } from './midnight';
import { BOLT_POINTS, SKY } from './skydome';

export type Preset = 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'fog' | 'storm';
/** Wind in m/s over the map, for smoke, rain, papers. Shared object, read only. */
export const WIND = { x: 1, z: .4 };

type Want = Omit<WeatherState, 'hour' | 'wet'>;
export const WEATHER: Record<Preset, Want> = {
  clear: { cloud: .22, rain: 0, fog: 0, storm: 0, wind: .16 },
  cloudy: { cloud: .66, rain: 0, fog: .05, storm: 0, wind: .34 },
  drizzle: { cloud: .74, rain: .32, fog: .12, storm: 0, wind: .28 },
  rain: { cloud: .90, rain: .78, fog: .19, storm: .12, wind: .52 },
  fog: { cloud: .55, rain: 0, fog: 1, storm: 0, wind: .06 },
  storm: { cloud: 1, rain: 1, fog: .22, storm: 1, wind: 1 },
};
/** What the weather may turn into, with weights. Wet neon nights are the favourite. */
const NEXT: Record<Preset, [Preset, number][]> = {
  clear: [['cloudy', 4], ['drizzle', 3], ['fog', 1.5], ['rain', 1]], cloudy: [['drizzle', 4], ['rain', 3], ['clear', 3], ['storm', 1], ['fog', 1]], drizzle: [['rain', 4], ['clear', 3], ['cloudy', 2], ['fog', 1]],
  rain: [['storm', 3], ['drizzle', 3], ['cloudy', 3], ['clear', 2]], fog: [['clear', 4], ['drizzle', 2], ['cloudy', 2]], storm: [['rain', 4], ['drizzle', 3], ['clear', 3]],
};

// ------------------------------------------------------------------ colours through the day
interface Key { h: number; top: number; hor: number; glow: [number, number]; sun: [number, number]; up: [number, number]; dn: [number, number]; night: number; stars: number; moon: number; disc: number; cloud: number; dusk: [number, number]; fog: number }
/** [colour, strength]. Horizon colours are the haze you look through, so they set the mood of the whole street. */
const NIGHT: Key[] = [
  { h: 0, top: 0x050820, hor: 0x141232, glow: [0x9a5230, .42], sun: [0x8098e0, .56], up: [0x3a3f86, .56], dn: [0x4a2f4a, .36], night: 1, stars: 1, moon: 1, disc: 0, cloud: 0x3c2c50, dusk: [0, 0], fog: .5 },
  { h: 3.6, top: 0x050d2a, hor: 0x121838, glow: [0x8a5038, .38], sun: [0x86a0e8, .54], up: [0x384690, .58], dn: [0x40304e, .36], night: 1, stars: 1, moon: 1, disc: 0, cloud: 0x34304f, dusk: [0, 0], fog: .52 },
  { h: 4.7, top: 0x0d2154, hor: 0x33509a, glow: [0xa06048, .5], sun: [0x8aa8f0, .30], up: [0x4a68c0, .72], dn: [0x33386c, .5], night: .96, stars: .5, moon: .85, disc: 0, cloud: 0x3d4f88, dusk: [0xc06a72, .35], fog: .8 },
  { h: 5.35, top: 0x1b3a78, hor: 0x7a86b8, glow: [0xc07a50, .4], sun: [0xffa878, 0], up: [0x5a78c4, .8], dn: [0x46426e, .55], night: .82, stars: .12, moon: .5, disc: 0, cloud: 0x7a78a8, dusk: [0xf08a62, .85], fog: .9 },
  { h: 19.4, top: 0x171a50, hor: 0x6a3468, glow: [0xd86a3c, .7], sun: [0x9080d8, 0], up: [0x4a4596, .68], dn: [0x5e3658, .46], night: .9, stars: .3, moon: .35, disc: .3, cloud: 0x5e3560, dusk: [0xf0483c, 1.1], fog: .85 },
  { h: 20.6, top: 0x0a0e34, hor: 0x30204f, glow: [0xb25c34, .7], sun: [0x8494dc, .46], up: [0x3e3f8a, .6], dn: [0x4e3050, .4], night: 1, stars: .8, moon: .9, disc: 0, cloud: 0x432c54, dusk: [0xa02c48, .35], fog: .62 },
];
/** Daylight belongs to the place: every district has its own six skies. Bright and saturated, coloured shade, hard sun, long view. */
const day = (h: number, top: number, hor: number, sun: [number, number], up: [number, number], dn: [number, number], cloud: number, dusk: [number, number], fog: number): Key => { const late = h > 16; return { h, top, hor, glow: [late ? 0xe07040 : 0xd08a50, late ? .4 : .15], sun, up, dn, night: h < 7 ? .30 : h < 17.2 ? 0 : .42, stars: 0, moon: 0, disc: 1, cloud, dusk, fog }; };
const DAYS: Record<DistrictId, Key[]> = {
  glasshouse: [ // clean city blue, white-gold sun, violet shade between the towers
    day(6.2, 0x2f66b0, 0xf0a47c, [0xffa058, 1.5], [0x8094cc, .80], [0x94707c, .58], 0xffc8b0, [0xff9a50, .8], .62),
    day(7.6, 0x3c88dc, 0xf0c494, [0xffcf90, 2.0], [0x9cb0dc, 1.0], [0xb8948a, .74], 0xfff0dc, [0xffb468, .45], .55),
    day(10, 0x2c80e2, 0x8cc6ee, [0xfff0d4, 1.95], [0x9cb6e4, .98], [0xb89c92, .72], 0xffffff, [0xfff0d0, .10], .42),
    day(14.5, 0x2c7adc, 0x98c4e8, [0xffecca, 1.95], [0x9cb2e0, .98], [0xbc9a8e, .72], 0xffffff, [0xffe8c0, .14], .42),
    day(17, 0x3868cc, 0xeeb08c, [0xffba6c, 2.1], [0x9298d8, .86], [0xb0786c, .62], 0xffe0c0, [0xff9c60, .4], .36),
    day(18.5, 0x34349a, 0xe67a70, [0xff945c, 1.75], [0x7a72c8, .84], [0x90506c, .60], 0xf48c88, [0xff7a38, 1.2], .5) ],
  rustwater: [ // sea air: teal sky, cream haze, copper sun
    day(6.2, 0x28788e, 0xf0ac68, [0xff9c50, 1.5], [0x74a4b0, .78], [0x90705c, .58], 0xffc8a0, [0xffa050, .8], .8),
    day(7.6, 0x2288a4, 0xeccc90, [0xffc884, 1.9], [0x8cbcc6, .80], [0xac8a68, .62], 0xffeed0, [0xffb85c, .5], .75),
    day(10, 0x1c86b8, 0xa4d4c4, [0xffecc4, 1.9], [0x90c0cc, .84], [0xac9474, .60], 0xfafff4, [0xfff0c0, .12], .56),
    day(14.5, 0x1c80ac, 0xb8d4b8, [0xffe6b4, 1.9], [0x90bcc6, .84], [0xb0906c, .60], 0xfafcec, [0xffe4a8, .18], .58),
    day(17, 0x1c6c90, 0xeab070, [0xffb45c, 2.1], [0x82acbc, .84], [0xb07850, .62], 0xffdcac, [0xffa040, .55], .5),
    day(18.5, 0x1c507c, 0xe4804c, [0xff8c4c, 1.75], [0x648cac, .80], [0x90543c, .60], 0xf09470, [0xff8438, 1.2], .6) ],
  redrock: [ // desert: cobalt over apricot dust, the hardest sun, rock glowing into the shade
    day(6.2, 0x2c50b0, 0xf09478, [0xff9450, 1.6], [0x7c88cc, .74], [0xb0605c, .62], 0xffb8a4, [0xff8c58, .9], .42),
    day(7.6, 0x2f72d8, 0xf0b888, [0xffc480, 2.0], [0x8ca0dc, .74], [0xc87c5c, .66], 0xffe8d0, [0xffa85c, .5], .36),
    day(10, 0x1c62d4, 0xe2dcc8, [0xffeccc, 1.9], [0x8ca8e4, .80], [0xcc8460, .68], 0xffffff, [0xffe0b0, .14], .28),
    day(14.5, 0x1e5ecc, 0xe8d8bc, [0xffe8c8, 1.9], [0x8ca4e0, .80], [0xd0805c, .68], 0xfffaf0, [0xffd8a0, .2], .28),
    day(17, 0x345cc4, 0xe8ae88, [0xffbc80, 2.0], [0x908cd8, .80], [0xc06450, .64], 0xffd4b4, [0xff9450, .6], .3),
    day(18.5, 0x3a34a4, 0xe08074, [0xffae88, 1.55], [0x8478d8, .92], [0x984868, .62], 0xf47c80, [0xff6c40, 1.1], .38) ],
  candy: [ // seaside postcard: turquoise into strawberry, whipped clouds
    day(6.2, 0x4684d0, 0xf29c9c, [0xffa468, 1.5], [0x8ca4d8, .82], [0xb8848c, .62], 0xffc8c8, [0xffa078, .8], .55),
    day(7.6, 0x2c9adc, 0xf4c0ac, [0xffd098, 1.9], [0x98c0e4, .84], [0xd09c90, .66], 0xfff0ea, [0xffb890, .4], .48),
    day(10, 0x0a8ede, 0x9cdaec, [0xfff0d8, 1.95], [0x98c8ea, .86], [0xe0b0a0, .64], 0xfff6f8, [0xffd0d0, .10], .34),
    day(14.5, 0x0a88da, 0xb6dee4, [0xffeed0, 1.95], [0x98c4e8, .86], [0xe0aca0, .64], 0xfff0f2, [0xffc8c0, .16], .34),
    day(17, 0x3480d8, 0xf0aca4, [0xffbe78, 2.1], [0x9ca8e2, .86], [0xd88c8c, .66], 0xffd8d0, [0xff9c78, .5], .38),
    day(18.5, 0x5050b8, 0xee7c90, [0xff9870, 1.75], [0x8a7cd4, .86], [0xb8608c, .64], 0xff94ac, [0xff7068, 1.1], .48) ],
};
const IDS: DistrictId[] = ['glasshouse', 'rustwater', 'redrock', 'candy'];
const KEYS = IDS.map((d) => [...NIGHT, ...DAYS[d]].sort((a, b) => a.h - b.h));
export const SUNSET = 19.4, SUNRISE = 5.35;          // light brightness is zero here, so its direction may change
const F = 29, HRS = KEYS[0].map((k) => k.h), ROWS = HRS.length, TAB = new Float32Array(KEYS.length * ROWS * F);
{ const c = new THREE.Color(); KEYS.flat().forEach((k, i) => { let o = i * F; const put = (h: number, m = 1): void => { c.set(h); TAB[o++] = c.r * m; TAB[o++] = c.g * m; TAB[o++] = c.b * m; }; put(k.top); put(k.hor); put(...k.glow); put(...k.sun); put(...k.up); put(...k.dn); put(k.cloud); put(...k.dusk); TAB[o++] = k.night; TAB[o++] = k.stars; TAB[o++] = k.moon; TAB[o++] = k.disc; TAB[o++] = k.fog; }); }

/** Haze and city glow per district. mix = how strongly it pulls the shared colours at night. */
interface Tint { haze: THREE.Color; glow: THREE.Color; mix: number; stars: number; clear: number; moon: number }
const tint = (haze: number, glow: number, gk: number, mix: number, stars: number, clear: number, moon: number): Tint => ({ haze: new THREE.Color(haze), glow: new THREE.Color(glow).multiplyScalar(gk), mix, stars, clear, moon });
export const DISTRICT_TINT: Record<DistrictId, Tint> = {
  glasshouse: tint(0x16143c, 0x9c5236, .38, .55, .55, 1.0, 1.0),     // indigo haze, sodium and a breath of magenta
  rustwater: tint(0x082a34, 0xa06a2a, .30, .80, .6, .85, .9),        // teal haze, dirty orange
  redrock: tint(0x260e2a, 0x7a2430, .32, .78, 1.7, 1.25, 1.25),      // maroon-violet, little city light, huge stars
  candy: tint(0x171442, 0xb03c6c, .42, .62, .95, 1.0, 1.05),         // purple-blue, pink glow
};

/** Fog by daylight. Bright fog is a white wall at 290 km/h: road, sky and oncoming cars became one beige after 100 m. So it is cool and stays in the middle of the scale, where
 *  white lamps, white lines and dark cars all stand out against it; it is lighter above than at road height, lies low, and everybody has switched the lights on. */
const MIST = { colour: [.12, .18, .28], /** luminance under a low and a high sun */ low: .165, high: .25, /** haze lost per metre of height: roofs stand out of it */ thin: .02, lamps: .9, sun: .10 };

export interface SkyExtra { /** A strike now, for tests, set pieces and the debug API. dist in metres. */ strike(dist?: number, azimuth?: number): void }

export class Sky implements ISky, SkyExtra {
  readonly id = 'sky';
  readonly w: WeatherState = { hour: 0, cloud: .22, rain: 0, fog: 0, storm: 0, wet: .25, wind: .16 };
  clockSpeed = .5; /** How much faster daylight passes than night. */ dayRate = 3; autoWeather = true;
  /** Points toward the light that casts shadows. The same object as U.uSunDir. */
  readonly sunDir: V3 = U.uSunDir.value;
  private to: Preset = 'clear'; private from: Want = { ...WEATHER.clear }; private tt = 1; private tl = 1; private nextIn = 95; private auto = 0; private simT = 0; private frameT = 0;
  private row = new Float32Array(F); private mixW = [1, 0, 0, 0]; private at: DistrictId = 'glasshouse'; private atAge = 9; private rng = new Rng(4711); private jump = false; private gust = 0;
  private strikeIn = 3; private lastStrike = -9; private env = { t: 9, k: 0, soft: false, near: false, two: false }; private far = { t: 9, k: 0, d: .6 }; private claps: { t: number; dist: number; pos: V3; on: boolean }[] = Array.from({ length: 6 }, () => ({ t: 0, dist: 0, pos: { x: 0, y: 0, z: 0 }, on: false }));
  private hz = new THREE.Color(); private gl = new THREE.Color(); private tmp = new THREE.Color();
  constructor(private g: Game) { this.paint(0, true); }

  get preset(): string { return this.to; }
  get night(): number { return U.uNight.value; }
  /** How much the street lamps are lit, 0..1: at night, in a storm and in fog. */ get lamps(): number { return U.uLit.value; }
  setHour(h: number): void { this.w.hour = ((h % 24) + 24) % 24; this.paint(0, true); }
  setWeather(p: Preset, seconds = 14): void {
    const w = this.w, f = this.from; f.cloud = w.cloud; f.rain = w.rain; f.fog = w.fog; f.storm = w.storm; f.wind = w.wind; this.to = p; this.tl = Math.max(0, seconds); this.tt = 0; if (p === 'storm') this.strikeIn = Math.min(this.strikeIn, 2.5 + seconds * .5);
    if (seconds <= 0) { this.tt = 1; Object.assign(w, WEATHER[p]); w.wet = Sky.soak(w.rain) || Math.min(w.wet, this.w.hour > SUNRISE + .6 && this.w.hour < 18 ? 0 : .3); this.paint(0, true); }
  }
  /** How wet the road ends up under this much rain. */
  static soak(rain: number): number { return rain < .02 ? 0 : clamp01(.38 + rain * .85); }

  fixedUpdate(dt: number): void { this.simT += dt; this.step(dt); }
  private step(dt: number): void {
    const w = this.w; let r = this.clockSpeed / 60; if (w.hour > SUNRISE + .6 && w.hour < 18) r *= this.dayRate; w.hour = (w.hour + r * dt) % 24;
    if (this.tt < 1) { this.tt = this.tl > 0 ? Math.min(1, this.tt + dt / this.tl) : 1; const k = this.tt * this.tt * (3 - 2 * this.tt), a = this.from, b = WEATHER[this.to]; w.cloud = lerp(a.cloud, b.cloud, Math.min(1, k * 1.35)); w.rain = lerp(a.rain, b.rain, b.rain > a.rain ? smooth(.35, 1, k) : Math.min(1, k * 1.6)); w.fog = lerp(a.fog, b.fog, k); w.storm = lerp(a.storm, b.storm, k); w.wind = lerp(a.wind, b.wind, k); }
    const s = Sky.soak(w.rain); if (s > w.wet) w.wet = Math.min(s, w.wet + dt * (.02 + w.rain * .05)); else w.wet = Math.max(s, w.wet - dt * (.0035 + .003 * (1 - U.uNight.value) + .002 * w.wind)); // about 20 s to soak, 3 to 5 minutes to dry
    if (this.autoWeather) { this.auto += dt; if (this.auto > this.nextIn) { this.auto = 0; this.nextIn = this.g.rng.range(80, 170); const L = NEXT[this.to]; let sum = 0; for (const e of L) sum += e[1]; let x = this.g.rng.next() * sum, p = L[0][0]; for (const e of L) { x -= e[1]; if (x <= 0) { p = e[0]; break; } } this.setWeather(p, this.g.rng.range(14, 26)); } }
  }
  reset(): void { this.env.t = this.far.t = 9; this.auto = 0; this.nextIn = 95; for (const c of this.claps) c.on = false; U.uFlash.value = 0; U.uLampK.value = 1; SKY.uBoltK.value = 0; SKY.uFar.value.w = 0; this.jump = true; }

  update(dt: number, realDt: number): void {
    this.frameT += dt; if (this.frameT - this.simT > .25) { this.step(this.frameT - this.simT); this.simT = this.frameT; } else if (this.simT > this.frameT) this.frameT = this.simT; // nobody runs our fixed steps (menu): keep moving anyway
    this.lightning(dt, realDt); this.paint(dt, this.jump); this.jump = false;
  }

  // ---------------------------------------------------------------- lightning
  strike(dist = this.rng.range(260, 1100), azimuth?: number): void {
    const cam = this.g.gfx.camera, e = cam.matrixWorld.elements, face = Math.atan2(-e[8], -e[10]), az = azimuth ?? face + (this.rng.chance(.75) ? this.rng.range(-.75, .75) : this.rng.range(-3.1, 3.1)), sx = Math.sin(az), sz = Math.cos(az);
    const x = cam.position.x + sx * dist, z = cam.position.z + sz * dist, soft = !this.g.settings.v.flashes || !flashBudget.ask(this.g.time.real);
    this.env.t = 0; this.env.k = lerp(.62, .26, clamp01((dist - 250) / 1200)); this.env.soft = soft; this.env.two = !soft && flashBudget.ask(this.g.time.real + 1e-4); this.env.near = dist < 600; this.lastStrike = this.g.time.real; SKY.uBoltDir.value.set(sx, 0, sz); this.fork(dist);
    const c = this.claps.find((q) => !q.on) ?? this.claps[0]; c.on = true; c.dist = dist; c.t = dist / 343; c.pos.x = x; c.pos.y = 90; c.pos.z = z;
  }
  /** A jagged main stroke with two forks, in view units. */
  private fork(dist: number): void {
    const B = SKY.uBolt.value, R = this.rng, MAIN = 14, top = R.range(.34, .44), wide = lerp(1.5, .7, clamp01(dist / 1200)); let x = R.range(-.05, .05), i = 0; const lean = R.range(-.12, .12);
    for (; i < MAIN; i++) { const t = i / (MAIN - 1); B[i].set(x, top * (1 - t) - .012, 0, wide * (1 - t * .35)); x += lean / MAIN + R.range(-.026, .026) * (1.3 - t); }
    for (let f = 0; f < 2; f++) { const from = B[f ? R.int(6, 8) : R.int(2, 4)], n = (BOLT_POINTS - MAIN) / 2, s = R.chance(.5) ? 1 : -1; let bx = from.x, by = from.y; for (let k = 0; k < n; k++, i++) { B[i].set(bx, by, 0, k === 0 ? 0 : wide * .55 * (1 - k / n)); bx += s * R.range(.010, .036); by -= R.range(.012, .034); } }
  }
  private lightning(dt: number, realDt: number): void {
    const w = this.w, e = this.env, now = this.g.time.real;
    if (w.storm > .3 && dt > 0) {
      this.strikeIn -= dt; if (this.strikeIn <= 0) {
        this.strikeIn = this.rng.range(3.2, 9) / (.4 + w.storm * .8);
        if (this.rng.chance(.55) && now - this.lastStrike > 1.6) this.strike(); else { const a = this.rng.range(0, 6.28); this.far.t = 0; this.far.k = this.rng.range(.6, 1.3) * w.storm; this.far.d = this.rng.range(.5, 1.1); SKY.uFar.value.set(Math.sin(a), this.rng.range(.10, .30), Math.cos(a), 0); if (this.rng.chance(.5)) { const c = this.claps.find((q) => !q.on); if (c) { c.on = true; c.dist = this.rng.range(2200, 3800); c.t = c.dist / 343; c.pos.x = this.g.gfx.camera.position.x + Math.sin(a) * c.dist; c.pos.y = 200; c.pos.z = this.g.gfx.camera.position.z + Math.cos(a) * c.dist; } } }
      }
    }
    const sdt = Math.min(realDt, .1) * (dt > 0 ? 1 : 0); e.t += sdt; const t = e.t; let f = 0, b = 0; // two strokes at most: a hard one and a softer one, then an afterglow
    if (t < 1.1) { if (e.soft) f = e.k * .22 * smooth(0, .18, t) * (1 - smooth(.25, 1.1, t)); else f = e.k * Math.max(Math.exp(-t * 15), t > .17 && e.two ? .62 * Math.exp(-(t - .17) * 6.5) : 0, .16 * (1 - t / 1.1)); b = t < .55 ? (t < .1 || t > .17 ? 1 : .35) * (1 - smooth(.2, .55, t)) * (e.soft ? .5 : 1) : 0; }
    U.uFlash.value = f; SKY.uBoltK.value = b; U.uLampK.value = e.near && !e.soft && t < .5 ? 1 - .35 * smooth(.02, .1, t) * (1 - smooth(.2, .5, t)) : 1; // street lamps dip when it lands close
    const q = this.far; q.t += sdt; SKY.uFar.value.w = q.t < q.d ? q.k * Math.sin(Math.PI * q.t / q.d) * (.8 + .2 * Math.sin(q.t * 11)) : 0;
    for (const c of this.claps) if (c.on && (c.t -= sdt) <= 0) { c.on = false; this.g.events.emit('thunder', { pos: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, dist: c.dist }); }
  }

  // ---------------------------------------------------------------- colours
  /** Colours of this hour, mixed over the districts we are between. */
  private sample(h: number, sum: number): void { let i = ROWS - 1; while (i > 0 && HRS[i] > h) i--; const j = (i + 1) % ROWS, h0 = HRS[i], h1 = j ? HRS[j] : 24, k = (h - h0) / (h1 - h0), r = this.row; r.fill(0); for (let d = 0; d < 4; d++) { const w = this.mixW[d] / sum; if (w < 1e-4) continue; const a = (d * ROWS + i) * F, b = (d * ROWS + j) * F; for (let n = 0; n < F; n++) r[n] += (TAB[a + n] + (TAB[b + n] - TAB[a + n]) * k) * w; } }
  private paint(dt: number, snap = false): void {
    const g = this.g, w = this.w, r = this.row, cam = g.gfx.camera.position;
    // which district we are in, blended over a few seconds
    this.atAge += dt; if (this.atAge > .25 || snap) { this.atAge = 0; this.at = g.world?.districtAt?.(cam.x, cam.z) ?? this.at; }
    let sum = 0; for (let i = 0; i < 4; i++) { const t = IDS[i] === this.at ? 1 : 0; this.mixW[i] = snap ? t : damp(this.mixW[i], t, .7, dt); sum += this.mixW[i]; }
    this.sample(w.hour, sum); const night = r[24], day = 1 - night, cl = w.cloud, closed = smooth(.45, 1, cl), storm = w.storm;
    const hz = this.hz.setRGB(0, 0, 0), gl = this.gl.setRGB(0, 0, 0); let mx = 0, st = 0, clr = 0, mo = 0; for (let i = 0; i < 4; i++) { const k = this.mixW[i] / sum, D = DISTRICT_TINT[IDS[i]]; hz.r += D.haze.r * k; hz.g += D.haze.g * k; hz.b += D.haze.b * k; gl.r += D.glow.r * k; gl.g += D.glow.g * k; gl.b += D.glow.b * k; mx += D.mix * k; st += D.stars * k; clr += D.clear * k; mo += D.moon * k; }
    const m = mx * smooth(.8, 1, night);
    const top = rgb(U.uSkyTop.value, r, 0), hor = rgb(U.uSkyHor.value, r, 3).lerp(hz, m), glow = rgb(U.uGlowCol.value, r, 6).lerp(gl, m), sun = rgb(U.uSunCol.value, r, 9), up = rgb(U.uAmbUp.value, r, 12), dn = rgb(U.uAmbDn.value, r, 15), cc = rgb(SKY.uCloudCol.value, r, 18); rgb(SKY.uDusk.value, r, 21);
    const mist = w.fog * smooth(0, .35, day); if (mist > 0) this.mist(hor, top, mist);
    // clouds close the sky: colours meet in the middle, the sun and moon fade, the city lights the ceiling instead
    const grey = this.tmp; const gl2 = (hor.r + hor.g + hor.b) / 3; grey.setRGB(gl2 * lerp(.80, .72, storm), gl2 * lerp(.94, 1.0, storm), gl2 * lerp(1.12, 1.12, storm)); hor.lerp(grey, closed * (.74 * day + .16)); const tl = (hor.r + hor.g + hor.b) / 3; grey.setRGB(lerp(top.r, tl * .72, .8), lerp(top.g, tl * .84, .8), lerp(top.b, tl, .8)); top.lerp(grey, closed * (.75 * day + .30 * night)); if (storm > 0) { hor.multiplyScalar(1 - .22 * storm - .24 * storm * day); top.multiplyScalar(1 - .3 * storm - .25 * storm * day); }
    cc.lerp(grey, closed * .7 * day).multiplyScalar(1 - .30 * storm * day - .28 * storm * night + .18 * closed * night); glow.multiplyScalar(1 + .22 * closed * night + .7 * w.fog * night); hor.multiplyScalar(1 + .95 * (w.fog - mist) * smooth(.8, .97, night)); top.lerp(this.tmp.copy(hor).multiplyScalar(lerp(1.8, 1, night)), lerp(.5, .72, night) * w.fog); // fog glows with the city SKY.uDusk.value.multiplyScalar(1 - .78 * closed);
    sun.multiplyScalar(lerp(1, day > .5 ? .22 : .42, closed) * lerp(1, .55, w.fog * .9)); up.multiplyScalar(1 + .12 * closed * day - .18 * storm); if (night > .8) up.lerp(this.tmp.copy(hor).multiplyScalar(1.5), .22 * m);
    const F0 = .0021; U.uFogDen.value = F0 * r[28] / clr * (1 + .45 * w.rain + .5 * closed * day) + .00975 * Math.pow(w.fog, 1.5); /* thin enough that at speed the road stays */ U.uFogH.value = lerp(.006, MIST.thin, mist); U.uNight.value = Math.max(night, .55 * storm * day, .35 * closed * w.rain * day); U.uWind.value = this.gusts(dt);
    // the road always has a sheen at night and is plain dry tarmac by day; rain fills both up to a mirror
    U.uWet.value = lerp(lerp(.03, .50, night), 1, smooth(0, 1, w.wet)); U.uRain.value = w.rain;
    rgb(SKY.uSunDisc.value, r, 9).multiplyScalar(1 / Math.max(.2, r[9], r[10], r[11])); SKY.uDusk.value.multiplyScalar(1 - .8 * closed * day); SKY.uCloud.value = cl; SKY.uStorm.value = storm; SKY.uStars.value = r[25] * st * (1 - .5 * closed) * (1 - w.fog); SKY.uMoonK.value = r[26] * mo * (1 - .65 * closed) * (1 - .55 * w.fog); SKY.uSunK.value = r[27] * (1 - .92 * closed) * (1 - .6 * w.fog); SKY.uHaze.value = clamp01(w.fog * lerp(.6, .92, night) + w.rain * .18 + .10 * (r[28] - 1)); const o = SKY.uCloudOff.value; o.x = (o.x + dt * (.0011 + .006 * w.wind)) % 1; o.y = (o.y + dt * (.0005 + .0021 * w.wind)) % 1;
    U.uLit.value = Math.max(U.uNight.value, MIST.lamps * mist); U.uMist.value.setRGB(r[9], r[10], r[11]).multiplyScalar(MIST.sun * mist * (1 - .7 * closed)); this.aim(w.hour);
  }
  /** The colour of daytime fog; district and hour only tint it. */
  private mist(hor: THREE.Color, top: THREE.Color, k: number): void {
    const t = this.tmp.setRGB(MIST.colour[0], MIST.colour[1], MIST.colour[2]).lerp(hor, .08).lerp(top, .12), high = clamp01(U.uSunDir.value.y); t.multiplyScalar(lerp(MIST.low, MIST.high, high) / (.3 * t.r + .55 * t.g + .15 * t.b)); hor.lerp(t, k);
  }
  private gusts(dt: number): number { const w = this.w; this.gust += dt; const t = this.gust, q = .5 + .5 * Math.sin(t * .61 + Math.sin(t * .23) * 2), k = w.wind * (.75 + .5 * q * q), a = .38 + .25 * Math.sin(t * .031); WIND.x = Math.cos(a) * k * 13; WIND.z = Math.sin(a) * k * 13; return clamp01(k); }
  /** Where the sun and moon are, and which of them is the shadow light. */
  private aim(h: number): void {
    const L = U.uSunDir.value, S = SKY.uSunPos.value, M = SKY.uMoonDir.value; 
    const sun = (h - SUNRISE) / (SUNSET - SUNRISE), saz = lerp(1.95, 4.45, clamp01(sun)), sel = -.10 + Math.sin(Math.PI * clamp01(sun)) * 1.02 + (sun < 0 || sun > 1 ? -.35 : 0); polar(S, saz, sel);
    const nh = h >= SUNSET ? h - SUNSET : h < SUNRISE ? h + 24 - SUNSET : -1, len = 24 - SUNSET + SUNRISE, mt = clamp01(nh < 0 ? (h < 12 ? 1 : 0) : nh / len), maz = lerp(-.95, .75, mt), mel = .20 + .25 * Math.sin(Math.PI * mt); polar(M, maz, mel);
    if (nh >= 0) polar(L, maz + .3, Math.max(mel + .32, .52)); else polar(L, saz, Math.max(sel, .30)); // moonlight comes in a little higher and from the side, so cars get a rim and short shadows
  }
}
const rgb = (c: THREE.Color, r: Float32Array, o: number): THREE.Color => c.setRGB(r[o], r[o + 1], r[o + 2]);
/** Azimuth from north (-Z) clockwise, and height above the horizon, in radians. */
const polar = (v: THREE.Vector3, az: number, el: number): void => { v.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); };
export const createSky = (g: Game): Sky => new Sky(g);
