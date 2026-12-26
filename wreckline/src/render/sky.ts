/**
 * SKY: time of day, weather and lightning. Home is midnight; by day the sky has the colours physics gives it, in the air of each district.
 *
 *  - `w` is the weather everybody reads (grip uses w.wet, props use w.wind and w.storm, audio uses w.rain).
 *  - The clock and the weather move in fixed steps, so a seeded run is the same on every phone. Colours are set once per frame.
 *  - Night hours pass at `clockSpeed`, daylight passes `dayRate` times faster. Modes sets both: events hold their light, free roam follows the player's choice.
 *  - The light that casts shadows is never lower than 25 degrees at night (moon) and 17 degrees by day (sun). It changes
 *    from sun to moon at two moments when its brightness is zero, so shadows never jump.
 *  - Units: a white card in the sun has the brightness uSunCol, the haze uSkyHor, the picture of the sky (skydome.ts) carries the same numbers. Sun about 2 by day, sky .1 to .8, moonlight .3, city haze .05.
 */
import * as THREE from 'three';
import type { Game, ISky } from '../core/contracts';
import type { DistrictId, V3, WeatherState } from '../core/types';
import { clamp01, damp, lerp, smooth } from '../core/math';
import { Rng } from '../core/rng';
import { flashBudget } from '../fx/shared';
import { U } from './midnight';
import { AIR, BOLT_POINTS, GLARE, SKY, SKY_H, SKY_W } from './skydome';
import { HEIGHTS, SKY_M, SKY_R, SKY_S, SUNS, TURNS } from './skytable';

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

// ------------------------------------------------------------------ light through the day
/**
 * Colours are not painted, they are worked out: skytable.ts holds the light of a cloudless sky for every height of the sun (tools/sky/atmosphere.py: air, haze, ozone). Here it is mixed for the hour and
 * the air of the district, exposed as a camera would (the lower the sun, the longer), and shared out: to the picture of the sky (skydome.ts), to the haze you look through, to sun, shade and bounced light.
 * One number is one number everywhere: a white card in the sun is as bright as uSunCol, the sky above it as bright as in tSky.
 */
interface Air { /** 0 = clear mountain air .. 1 = haze over a harbour */ haze: number; /** Filter on sky and sun: dust, sea air. */ sky: V; sun: V; /** What the ground throws back. */ ground: V; /** Thickness of the haze: night, dawn, day, evening. */ fog: [number, number, number, number];
  /** At night: cool part of the haze, light of the city in it (warm grey), stars, clear air, moon, milky way. */ dark: V; city: V; stars: number; clear: number; moon: number; milky: number }
type V = [number, number, number];
export const AIRS: Record<DistrictId, Air> = {
  glasshouse: { haze: .38, sky: [1, 1, 1], sun: [1, 1, 1], ground: [.21, .205, .20], fog: [.5, .50, .27, .40], dark: [.0100, .0128, .0205], city: [.104, .095, .084], stars: .10, clear: 1, moon: 1, milky: 0 },
  rustwater: { haze: .75, sky: [.97, 1.01, .98], sun: [1, .985, .95], ground: [.23, .22, .20], fog: [.5, .62, .37, .48], dark: [.0066, .0110, .0168], city: [.098, .081, .070], stars: .13, clear: .85, moon: .36, milky: .03 },
  redrock: { haze: .06, sky: [1.03, 1, .97], sun: [1.01, 1, .97], ground: [.34, .215, .14], fog: [.5, .34, .20, .30], dark: [.0064, .0086, .0150], city: [.040, .035, .031], stars: 1.4, clear: 1.25, moon: 1.25, milky: .055 },
  candy: { haze: .20, sky: [.95, 1.02, 1.03], sun: [1, 1, .99], ground: [.31, .285, .24], fog: [.5, .45, .23, .38], dark: [.0088, .0120, .0190], city: [.092, .081, .070], stars: .22, clear: 1, moon: 1.05, milky: .015 },
};
const IDS: DistrictId[] = ['glasshouse', 'rustwater', 'redrock', 'candy'];
/** From half past eight in the evening to five in the morning: the blue hour is over and the camera is set for lamps. Haze and glow are then blue, as in a photograph of a city at midnight, so warm windows and signs stand out against them.
 *  dark, city: as in Air, in its place. high: straight up. fill: what the open sky adds to moonlight in the shade; port: the same in Rustwater, where orange lamps have the word. moon: colour of moonlight, as bright as MOON. */
const LATE: { at: Record<DistrictId, { dark: V; city: V }>; high: V; fill: V; port: V; moon: V } = {
  at: { glasshouse: { dark: [.0068, .0140, .0330], city: [.0560, .0800, .1500] }, rustwater: { dark: [.0056, .0125, .0270], city: [.0720, .0720, .0980] }, redrock: { dark: [.0050, .0092, .0210], city: [.0270, .0330, .0560] }, candy: { dark: [.0064, .0140, .0320], city: [.0600, .0720, .1320] } },
  high: [.0032, .0088, .0310], fill: [-.018, -.002, .032], port: [-.004, -.012, -.018], moon: [.158, .266, .455] };
/** 0 by day and at dusk, 1 at night. */ const late = (h: number): number => (h > 12 ? smooth(19.7, 20.6, h) : 1 - smooth(4.2, 5.1, h));
export const SUNSET = 19.4, SUNRISE = 5.35;          // light brightness is zero here, so its direction may change
/** hour: how much night it is (lamps, headlights), stars, moon, moonlight on the ground, and which of the four fogs. */
const CLOCK: [h: number, night: number, stars: number, moon: number, ground: number, fog: number][] = [
  [0, 1, 1, 1, 1, 0], [3.6, 1, 1, 1, .96, 0], [4.7, .96, .5, .85, .5, .5], [SUNRISE, .82, .03, .5, 0, 1], [6.2, .30, 0, 0, 0, 1], [7.6, 0, 0, 0, 0, 1.4], [10, 0, 0, 0, 0, 2], [14.5, 0, 0, 0, 0, 2], [17, 0, 0, 0, 0, 2.5], [18.5, .42, 0, 0, 0, 3], [SUNSET, .9, .06, .35, 0, 3], [20.6, 1, .8, .9, .84, 3.5], [24, 1, 1, 1, 1, 4]];
/** Longer exposure for a lower sun: height in degrees, factor. */
const EXPOSE: [number, number][] = [[-14, 700], [-11, 1500], [-9, 1700], [-7.5, 980], [-6, 520], [-4.5, 235], [-3, 98], [-1.5, 44], [0, 24], [1.5, 15.5], [3, 11.4], [5, 9.0], [8, 7.6], [12, 6.7], [18, 5.8], [26, 5.1], [38, 4.45], [54, 4.2]];
/** Moonlight on a white card: neutral, a little cool. */ const MOON = [.235, .270, .335], MOON_UP = [.050, .057, .072], MOON_DN = [.044, .041, .038], /** Straight up while the evening ends: blue-black. */ NIGHT0: V = [.0050, .0090, .0215];
const at = (T: readonly (readonly number[])[], x: number, k: number, log = false): number => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < x) i++; const a = T[i], b = T[i + 1], u = clamp01((x - a[0]) / (b[0] - a[0])); return log ? a[k] * (b[k] / a[k]) ** u : a[k] + (b[k] - a[k]) * u; };
const NS = SUNS.length, NE = HEIGHTS.length, NA = TURNS.length, CELL = NE * NA;
/** Smooth curve through the rows of the table: four of them and their shares, for each row (or column) of tSky. */
function spread(n: number, xs: readonly number[], to: (t: number) => number): { i: Uint8Array; w: Float32Array } {
  const o = { i: new Uint8Array(n * 4), w: new Float32Array(n * 4) }, N = xs.length;
  for (let r = 0; r < n; r++) { const x = to(r / (n - 1)); let k = 0; while (k < N - 2 && xs[k + 1] < x) k++; const u = clamp01((x - xs[k]) / (xs[k + 1] - xs[k])), h = xs[k + 1] - xs[k], a = Math.max(0, k - 1), b = Math.min(N - 1, k + 2), h00 = (1 + 2 * u) * (1 - u) * (1 - u), h10 = u * (1 - u) * (1 - u), h01 = u * u * (3 - 2 * u), h11 = u * u * (u - 1), ma = h / Math.max(1e-6, xs[k + 1] - xs[a]), mb = h / Math.max(1e-6, xs[b] - xs[k]);
    const flatA = k === 0 && xs === TURNS ? 0 : 1, flatB = k + 1 === N - 1 && xs === TURNS ? 0 : 1; o.i.set([a, k, k + 1, b], r * 4); o.w.set([-h10 * ma * flatA, h00 - h11 * mb * flatB, h01 + h10 * ma * flatA, h11 * mb * flatB], r * 4); }
  return o;
}
const UPW = spread(SKY_H, HEIGHTS.map((h) => Math.sqrt(h / 90)), (t) => t), ROUND = spread(SKY_W, TURNS, (t) => t * 180);
/** How much each row of the table counts for a level white card: the slices between them, times the sine of their height. */
const SHARE = HEIGHTS.map((h, i) => { const r = Math.PI / 180, f = (a: number) => Math.sin(a * r) ** 2; return f(i < NE - 1 ? (h + HEIGHTS[i + 1]) / 2 : 90) - f(i ? (h + HEIGHTS[i - 1]) / 2 : 0); });
/** Works out one sky: light from each direction, for a height of the sun in degrees. */
class Heaven {
  /** r g b and haze, [height][turn]. */ readonly cell = new Float32Array(CELL * 4); readonly sun = new Float32Array(3); /** Colour of the haze that glares. */ readonly glare = new Float32Array(3); private rows = new Float32Array(SKY_H * NA * 4);
  /** pale: how much of the colour is lost, as on film when it gets extreme. */ mix(el: number, haze: number, sky: readonly number[], sunK: readonly number[], expo: number, pale: number): void {
    let i = 0; while (i < NS - 2 && SUNS[i + 1] < el) i++; const u = clamp01((el - SUNS[i]) / (SUNS[i + 1] - SUNS[i])), C = this.cell; let gr = 0, gg = 0, gb = 0, ga = 0;
    for (let c = 0; c < CELL; c++) { let m0 = 0, m1 = 0, m2 = 0; for (let k = 0; k < 3; k++) { let r = 0, m = 0; for (let q = 0; q < 4; q++) { const w = (q & 1 ? u : 1 - u) * (q & 2 ? haze : 1 - haze); if (w < 1e-4) continue; const o = (((q >> 1) * NS + i + (q & 1)) * CELL + c) * 3 + k; r += SKY_R[o] * w; m += SKY_M[o] * w; } C[c * 4 + k] = r * expo * sky[k]; if (k === 0) m0 = m; else if (k === 1) m1 = m; else m2 = m; }
      if (pale > 0) { const o = c * 4, q = (.30 * C[o] + .52 * C[o + 1] + .18 * C[o + 2]) * pale, p = 1 - pale; C[o] = C[o] * p + q; C[o + 1] = C[o + 1] * p + q; C[o + 2] = C[o + 2] * p + q; } const l = .2126 * m0 + .7152 * m1 + .0722 * m2; C[c * 4 + 3] = l * expo; if (c >= NA && c < NA * 5) { gr += m0; gg += m1; gb += m2; ga += l; } }
    this.glare[0] = (gr / ga) * sky[0]; this.glare[1] = (gg / ga) * sky[1]; this.glare[2] = (gb / ga) * sky[2];
    for (let k = 0; k < 3; k++) { let s = 0; for (let q = 0; q < 4; q++) s += SKY_S[((q >> 1) * NS + i + (q & 1)) * 3 + k] * (q & 1 ? u : 1 - u) * (q & 2 ? haze : 1 - haze); this.sun[k] = s * expo * sunK[k]; }
  }
  /** The hour of a low sun as film shows it: gold along the horizon, most of all towards the sun, rose above it, and a deep blue overhead. k = how much of it. Haze, shade and reflections take their colours from the same table, so everything agrees. */
  grade(k: number): void {
    const C = this.cell; for (let r = 0; r < NE; r++) for (let a = 0; a < NA; a++) { const h = HEIGHTS[r], to = .5 + .5 * Math.cos(TURNS[a] * Math.PI / 180), gold = Math.exp(-h / 10) * (.36 + .64 * to), rose = Math.exp(-(((h - 15) / 9) ** 2)) * (.45 + .55 * to), deep = smooth(9, 38, h), o = (r * NA + a) * 4;
      C[o] *= 1 + k * (1.1 * gold + .42 * rose - .52 * deep); C[o + 1] *= 1 + k * (.04 * gold - .14 * rose - .34 * deep); C[o + 2] *= 1 + k * (-.78 * gold + .05 * rose + .08 * deep); }
  }
  /** The sun alone, at another height (clouds see it longer than the street does). */ at(el: number, haze: number, out: Float32Array, expo: number): void { let i = 0; while (i < NS - 2 && SUNS[i + 1] < el) i++; const u = clamp01((el - SUNS[i]) / (SUNS[i + 1] - SUNS[i])); for (let k = 0; k < 3; k++) { let s = 0; for (let q = 0; q < 4; q++) s += SKY_S[((q >> 1) * NS + i + (q & 1)) * 3 + k] * (q & 1 ? u : 1 - u) * (q & 2 ? haze : 1 - haze); out[k] = s * expo; } }
  /** Mean over the directions at one row of the table; from = the first of TURNS that counts (5: only the side away from the sun). */ ring(row: number, out: Float32Array, from = 0): void { out.fill(0); let sum = 0; for (let a = from; a < NA; a++) { const w = (a ? TURNS[a] - TURNS[a - 1] : 0) + (a < NA - 1 ? TURNS[a + 1] - TURNS[a] : 0), o = (row * NA + a) * 4, th = this.wide(HEIGHTS[row], TURNS[a]); sum += w; for (let k = 0; k < 3; k++) out[k] += (this.cell[o + k] + this.cell[o + 3] * this.glare[k] * th) * w; } for (let k = 0; k < 3; k++) out[k] /= sum; }
  el = 0; /** The wide lobe of the glare only: the narrow one is for the eye. */ private wide(h: number, a: number): number { const r = Math.PI / 180, c = Math.sin(h * r) * Math.sin(this.el * r) + Math.cos(h * r) * Math.cos(this.el * r) * Math.cos(a * r), g = GLARE[1], k = 1 + g * g - 2 * g * c; return ((1 - g * g) / (4 * Math.PI * k * Math.sqrt(k))) * GLARE[2] + (1 - GLARE[2]) * .05; }
  /** Into the half floats of tSky, with something of ours on top: add(row) gives what every dot of that row gets, and by how much the day is dimmed. */
  paint(to: Uint16Array, add: Float32Array): void {
    const R = this.rows, C = this.cell; for (let y = 0; y < SKY_H; y++) for (let a = 0; a < NA; a++) for (let k = 0; k < 4; k++) { let v = 0; for (let q = 0; q < 4; q++) v += C[(UPW.i[y * 4 + q] * NA + a) * 4 + k] * UPW.w[y * 4 + q]; R[(y * NA + a) * 4 + k] = v; }
    for (let y = 0; y < SKY_H; y++) { const dim = add[y * 5 + 3], less = add[y * 5 + 4]; for (let x = 0; x < SKY_W; x++) for (let k = 0; k < 4; k++) { let v = 0; for (let q = 0; q < 4; q++) v += R[(y * NA + ROUND.i[x * 4 + q]) * 4 + k] * ROUND.w[x * 4 + q]; to[(y * SKY_W + x) * 4 + k] = THREE.DataUtils.toHalfFloat(Math.max(0, k < 3 ? v * dim + add[y * 5 + k] : v * less)); } }
  }
}

/** Fog by daylight. Bright fog is a white wall at 290 km/h: road, sky and oncoming cars became one beige after 100 m. So it is cool and stays in the middle of the scale, where
 *  white lamps, white lines and dark cars all stand out against it; it is lighter above than at road height, lies low, and everybody has switched the lights on. */
const MIST = { colour: [.168, .184, .200], /** luminance under a low and a high sun */ low: .165, high: .25, /** haze lost per metre of height: roofs stand out of it */ thin: .02, lamps: .9, sun: .10 };

export interface SkyExtra { /** A strike now, for tests, set pieces and the debug API. dist in metres. */ strike(dist?: number, azimuth?: number): void }

export class Sky implements ISky, SkyExtra {
  readonly id = 'sky';
  readonly w: WeatherState = { hour: 0, cloud: .22, rain: 0, fog: 0, storm: 0, wet: .25, wind: .16 };
  clockSpeed = .5; /** How much faster daylight passes than night. */ dayRate = 3; autoWeather = true;
  /** Points toward the light that casts shadows. The same object as U.uSunDir. */
  readonly sunDir: V3 = U.uSunDir.value;
  private to: Preset = 'clear'; private from: Want = { ...WEATHER.clear }; private tt = 1; private tl = 1; private nextIn = 95; private auto = 0; private simT = 0; private frameT = 0;
  private heaven = new Heaven(); private air: Air = { haze: 0, sky: [1, 1, 1], sun: [1, 1, 1], ground: [0, 0, 0], fog: [0, 0, 0, 0], dark: [0, 0, 0], city: [0, 0, 0], stars: 0, clear: 1, moon: 1, milky: 0 }; private amb = new Float32Array(3); private one = new Float32Array(3); private ring = new Float32Array(NE * 3); private add = new Float32Array(SKY_H * 5); private airAt = 1e9; private airAge = 0; private drift = 0; private grey = new THREE.Color(); private tone = [1, 1, 1]; private sunNow = new Float32Array(3); private mixW = [1, 0, 0, 0]; private at: DistrictId = 'glasshouse'; private atAge = 9; private rng = new Rng(4711); private jump = false; private gust = 0;
  private strikeIn = 3; private lastStrike = -9; private env = { t: 9, k: 0, soft: false, near: false, two: false }; private far = { t: 9, k: 0, d: .6 }; private claps: { t: number; dist: number; pos: V3; on: boolean }[] = Array.from({ length: 6 }, () => ({ t: 0, dist: 0, pos: { x: 0, y: 0, z: 0 }, on: false }));
  private tmp = new THREE.Color();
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
  /** The stroke, in view units: broken again and again at smaller and smaller scale, as real ones are, with three thin side arms that die out. */
  private fork(dist: number): void {
    const B = SKY.uBolt.value, R = this.rng, MAIN = 22, top = R.range(.36, .47), wide = lerp(1.7, .7, clamp01(dist / 1200)), X = new Float32Array(MAIN), lean = R.range(-.16, .16); let i = 0;
    X[0] = R.range(-.04, .04); X[MAIN - 1] = X[0] + lean; const split = (a: number, b: number, k: number): void => { if (b - a < 2) return; const m = (a + b) >> 1; X[m] = (X[a] + X[b]) / 2 + R.range(-k, k); split(a, m, k * .62); split(m, b, k * .62); }; split(0, MAIN - 1, .055);
    for (; i < MAIN; i++) { const t = i / (MAIN - 1); B[i].set(X[i], top * (1 - t) - .012 + (i && i < MAIN - 1 ? R.range(-.006, .006) : 0), 0, wide * (1 - t * .3)); }
    const n = (BOLT_POINTS - MAIN) / 3; for (let f = 0; f < 3; f++) { const from = B[R.int(3 + f * 5, 6 + f * 5)], s = R.chance(.5) ? 1 : -1; let bx = from.x, by = from.y; for (let k = 0; k < n; k++, i++) { B[i].set(bx, by, 0, k === 0 ? 0 : wide * .5 * (1 - k / n)); bx += s * R.range(.004, .026); by -= R.range(.008, .030); } }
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
  /** What this place looks like: the airs of the districts we are between, mixed. */
  private blend(sum: number): void {
    const o = this.air; for (const k of ['sky', 'sun', 'ground', 'dark', 'city'] as const) o[k].fill(0); o.fog.fill(0); o.haze = o.stars = o.clear = o.moon = o.milky = 0;
    for (let i = 0; i < 4; i++) { const w = this.mixW[i] / sum; if (w < 1e-4) continue; const A = AIRS[IDS[i]]; for (const k of ['sky', 'sun', 'ground', 'dark', 'city'] as const) for (let c = 0; c < 3; c++) o[k][c] += A[k][c] * w; for (let c = 0; c < 4; c++) o.fog[c] += A.fog[c] * w; o.haze += A.haze * w; o.stars += A.stars * w; o.clear += A.clear * w; o.moon += A.moon * w; o.milky += A.milky * w; }
  }
  /** Colour of the sky straight up at this hour. */ private high: V = [...NIGHT0];
  /** Late at night the haze and the glow of the city are blue. */
  private dusk(k: number, sum: number): void {
    const o = this.air; for (let c = 0; c < 3; c++) { this.high[c] = lerp(NIGHT0[c], LATE.high[c], k); if (k <= 0) continue; let d = 0, g = 0; for (let i = 0; i < 4; i++) { const A = LATE.at[IDS[i]], w = this.mixW[i] / sum; d += A.dark[c] * w; g += A.city[c] * w; } o.dark[c] = lerp(o.dark[c], d, k); o.city[c] = lerp(o.city[c], g, k); }
  }
  /** Every frame: where we are, wind, drifting clouds. The light itself changes so slowly that every fourth picture is enough. */
  private paint(dt: number, snap = false): void {
    const g = this.g, w = this.w, cam = g.gfx.camera.position;
    // which district we are in, blended over a few seconds
    this.atAge += dt; if (this.atAge > .25 || snap) { this.atAge = 0; this.at = g.world?.districtAt?.(cam.x, cam.z) ?? this.at; }
    let sum = 0; for (let i = 0; i < 4; i++) { const t = IDS[i] === this.at ? 1 : 0; this.mixW[i] = snap ? t : damp(this.mixW[i], t, .7, dt); sum += this.mixW[i]; }
    U.uWind.value = this.gusts(dt); U.uRain.value = w.rain; if (snap || ++this.lightAge > 3) { this.lightAge = 0; this.light(sum, snap); }
    const T = SKY.uTurn.value; this.drift += dt * (.35 + 1.4 * w.wind); T.x = this.cloudTurn + .055 * Math.sin(this.drift * .0021 + 1); T.y = (this.drift * .012) % 20;
  }
  private lightAge = 0; /** The clouds follow the sun by day (their bright sides belong to it) and turn back during the night; this is how far they are away from it. */ private cloudTurn = 0;
  private light(sum: number, snap: boolean): void {
    const w = this.w, D = this.air, H = this.heaven, lt = late(w.hour), NIGHT = this.high; this.blend(sum); this.dusk(lt, sum); const h = w.hour, el = this.aim(h), night = at(CLOCK, h, 1), day = 1 - night, cl = w.cloud, closed = smooth(.55, .95, cl), storm = w.storm, fi = at(CLOCK, h, 5), fog0 = D.fog[Math.floor(fi) % 4], fogK = fog0 + (D.fog[(Math.floor(fi) + 1) % 4] - fog0) * (fi % 1);
    const expo = at(EXPOSE, el, 1, true), dark = smooth(.35, 1, night), up1 = smooth(-3, 3, el); const rose = smooth(-5, 1, el) * (1 - smooth(4, 14, el)), tone = this.tone; tone[0] = D.sky[0] * (1 + .02 * rose); tone[1] = D.sky[1] * (1 - .07 * rose); tone[2] = D.sky[2] * (1 + .16 * rose); /* film sees a low sun rosier than the sum of its wavelengths */ H.el = el; H.mix(el, clamp01(D.haze + .35 * w.rain + .25 * closed), tone, D.sun, expo, .30 * rose + .12 * (1 - up1)); const gold = smooth(-6, -1, el) * (1 - smooth(5.5, 13, el)) * (1 - closed) * (1 - .8 * w.fog); /* the hour of the low sun */ if (gold > 0) H.grade(gold);
    // ------ mean light of the open sky at each height, and what a level white card gets from all of it
    const amb = this.amb.fill(0), R = this.ring; for (let r = 0; r < NE; r++) { H.ring(r, this.one); R.set(this.one, r * 3); for (let k = 0; k < 3; k++) amb[k] += this.one[k] * SHARE[r]; }
    const D2 = D.dark, C2 = D.city, hor = U.uSkyHor.value, top = U.uSkyTop.value, glow = U.uGlowCol.value, sun = U.uSunCol.value, up = U.uAmbUp.value, dn = U.uAmbDn.value;
    // the closed ceiling: grey, a little cool, by day as bright as the light that comes through it, by night lit by the city
    const lid = lerp(.25, .52, smooth(0, 26, el)) * smooth(-9, 3, el) * (1 - .52 * storm), grey = this.grey.setRGB(lid * .955, lid * .992, lid * 1.045);
    H.ring(1, this.one, 5); hor.setRGB(this.one[0], this.one[1], this.one[2]); H.ring(2, this.one, 5); hor.lerp(this.tmp.setRGB(this.one[0], this.one[1], this.one[2]), .5).lerp(this.tmp.copy(grey).multiplyScalar(.92), closed); top.setRGB(R[27], R[28], R[29]).lerp(this.tmp.copy(grey).multiplyScalar(.96), closed);
    hor.r += D2[0] * dark; hor.g += D2[1] * dark; hor.b += D2[2] * dark; const deep = dark * (1 + .9 * closed); top.r += NIGHT[0] * deep; top.g += NIGHT[1] * deep; top.b += NIGHT[2] * deep; glow.setRGB(C2[0], C2[1], C2[2]).multiplyScalar(dark * (1 + .22 * closed + .7 * w.fog));
    const mist = w.fog * smooth(0, .35, day); if (mist > 0) this.mist(hor, top, mist); hor.multiplyScalar(1 + .55 * (w.fog - mist) * smooth(.8, .97, night)); top.lerp(this.tmp.copy(hor).multiplyScalar(lerp(1.8, 1, night)), lerp(.5, .72, night) * w.fog); // fog glows with the city
    // ------ sun, shade, bounced light
    H.at(el, D.haze, this.sunNow, expo); const S = this.sunNow, after = smooth(-5.4, 1, el) * (1 - smooth(1, 9, el)), clear = lerp(1, .07, closed) * lerp(1, .5, w.fog * .9), mk = at(CLOCK, h, 4) * (1 - .22 * lt) * D.moon * lerp(1, .45, closed) * lerp(1, .55, w.fog * .9);
    const sm = Math.max(S[0], S[1], S[2], 1e-5), power = lerp(2.5, 2.05, smooth(18, 45, el)) * smooth(-1.6, 9.6, el) / sm, sR = S[0] * D.sun[0] * power, sr = (sR + .22 * after) * clear, sg = (Math.max(S[1] * D.sun[1] * power, sR * .42) + .13 * after) * clear, sb = (Math.max(S[2] * D.sun[2] * power, sR * .13) + .09 * after) * clear; /* it comes up slowly: no jump in the shadows */ sun.setRGB(sr + lerp(MOON[0], LATE.moon[0], lt) * mk, sg + lerp(MOON[1], LATE.moon[1], lt) * mk, sb + lerp(MOON[2], LATE.moon[2], lt) * mk);
    const lit = .62 * (1 - .99 * closed) * (1 - .4 * w.fog), CS = SKY.uCloudSun.value, share = (.19 * clamp01(cl / .25) + .16 * smooth(.30, .62, cl)) * (1 - closed) * up1; H.at(el + 2.2, D.haze, this.one, expo); CS.setRGB(this.one[0] * lit, Math.max(this.one[1], this.one[0] * .36) * lit * (1 - .09 * rose), Math.max(this.one[2], this.one[0] * .16) * lit * (1 + .18 * rose)); if (gold > 0) { CS.r *= 1 + .16 * gold; CS.g *= 1 - .15 * gold; CS.b *= 1 - .08 * gold; } /* clouds burn */
    up.setRGB(amb[0] + (CS.r * .85 + amb[0] * .6) * share, amb[1] + (CS.g * .85 + amb[1] * .6) * share, amb[2] + (CS.b * .85 + amb[2] * .6) * share); /* white clouds light the shade too */ up.lerp(this.tmp.copy(grey).multiplyScalar(1.45 + .65 * storm), closed * .95); const low = Math.max(.10, Math.sin(el * Math.PI / 180)) * clear, dr = up.r, dg = up.g, db = up.b, G = D.ground;
    dn.setRGB(G[0] * (sr * low + dr) + dr * .10, G[1] * (sg * low + dg) + dg * .10, G[2] * (sb * low + db) + db * .10); const mu = smooth(0, .6, night) * (1 - .15 * storm); /* lamps and moon fill the shade already while the day goes */
    up.r += (MOON_UP[0] + C2[0] * .16) * mu; up.g += (MOON_UP[1] + C2[1] * .16) * mu; up.b += (MOON_UP[2] + C2[2] * .16) * mu; { const k = mu * lt, q = this.mixW[1] / sum, F = LATE.fill, P = LATE.port; up.r += lerp(F[0], P[0], q) * k; up.g += lerp(F[1], P[1], q) * k; up.b += lerp(F[2], P[2], q) * k; } dn.r += (MOON_DN[0] + C2[0] * .1) * mu; dn.g += (MOON_DN[1] + C2[1] * .1) * mu; dn.b += (MOON_DN[2] + C2[2] * .1) * mu;
    const F0 = .0021; U.uFogDen.value = F0 * fogK * (1 + .3 * lt) / D.clear * (1 + .45 * w.rain + .5 * closed * day) + .00975 * Math.pow(w.fog, 1.5); /* thin enough that at speed the road stays */ U.uFogH.value = lerp(.006, MIST.thin, mist); U.uNight.value = Math.max(night, .55 * storm * day, .35 * closed * w.rain * day);
    // the road always has a sheen at night and is plain dry tarmac by day; rain fills both up to a mirror
    U.uWet.value = lerp(lerp(.03, .50, night) + .09 * lt, 1, smooth(0, 1, w.wet)); // late at night the streets are damp: signs lie on them as coloured streaks
    U.uLit.value = Math.max(U.uNight.value, MIST.lamps * mist, .8 * gold /* street lamps and headlights come on with the sunset */); const M = U.uMist.value.setRGB(sr, sg, sb).multiplyScalar(MIST.sun / .14 * mist * lerp(.13, .10, closed));
    { const k = .55 * smooth(-5.6, -2.5, el) * (1 - smooth(9, 18, el)) * (1 - closed) * (1 - w.fog); if (k > 0) { const o = NA * 2 * 4, C = H.cell; /* a low sun shines through the haze along the ground; gone before the shadow light changes over to the moon */ M.r += Math.max(0, C[o] + C[o + 3] * H.glare[0] * .5 - hor.r) * k; M.g += Math.max(0, C[o + 1] + C[o + 3] * H.glare[1] * .5 - hor.g) * k; M.b += Math.max(0, C[o + 2] + C[o + 3] * H.glare[2] * .5 - hor.b) * k; } }
    // ------ what only the picture of the sky needs
    const m1 = Math.max(S[0], S[1], S[2], .02), y01 = smooth(-1.6, .4, el); SKY.uSunDisc.value.setRGB(Math.max(.25, S[0] / m1), Math.max(.12, S[1] / m1, S[0] / m1 * .40), Math.max(.03, S[2] / m1)); SKY.uSunK.value = y01 * (1 - .985 * closed) * (1 - .7 * w.fog); SKY.uGlare.value.setRGB(H.glare[0], H.glare[1], H.glare[2]).multiplyScalar((1 - .93 * closed) * (1 - .5 * w.fog));
    SKY.uStorm.value = storm; SKY.uStars.value = at(CLOCK, h, 2) * D.stars * (1 - .5 * closed) * (1 - w.fog); SKY.uMilky.value = at(CLOCK, h, 2) * D.milky * (1 - closed) * (1 - w.fog); SKY.uMoonK.value = at(CLOCK, h, 3) * D.moon * (1 - .65 * closed) * (1 - .55 * w.fog); SKY.uHaze.value = clamp01(w.fog * lerp(.6, .92, night) + w.rain * .18 + .10 * (fogK - 1));
    { const lowSun = 1 - smooth(7, 17, el), some = clamp01(cl / .30) * (1 - smooth(.50, .80, cl)); SKY.uCov.value.set(some * (1 - lowSun), some * lowSun, smooth(.30, .62, cl) * (1 - .4 * closed), smooth(.62, .92, cl)); SKY.uCirrus.value = (.35 + .25 * Math.sin(h * Math.PI * 5 / 12)) * (1 - closed) * smooth(0, .15, cl); }
    SKY.uCloudAmb.value.setRGB(amb[0] * .72 + dn.r * .30 * day, amb[1] * .72 + dn.g * .30 * day, amb[2] * .72 + dn.b * .30 * day); { const c = SKY.uCloudAmb.value, l = .3 * c.r + .5 * c.g + .2 * c.b; c.lerp(this.tmp.setRGB(l * .97, l, l * 1.05), .5); if (gold > 0) { c.r *= 1 + .05 * gold; c.g *= 1 - .14 * gold; c.b *= 1 + .16 * gold; } /* and are violet on the side away from the sun */ c.lerp(grey, closed); } { const c = SKY.uCloudAmb.value, k = dark * .0045; c.r += k * .8; c.g += k; c.b += k * 1.5; }
    SKY.uCloudLow.value.copy(glow).multiplyScalar(lerp(.72, .56, closed) * (1 - .2 * storm));
    this.airAge++; const now = el * 7 + w.cloud * 97 + w.fog * 61 + w.rain * 31 + storm * 13 + D.haze * 41 + D.city[0] * 900 + night * 23; if (snap || Math.abs(now - this.airAt) > (this.airAge > 2 ? 2e-3 : .5)) { this.airAt = now; this.airAge = 0; this.lay(closed, dark, night, grey, hor, w.fog - mist, mist); }
  }
  /** The picture of the cloudless sky: our own night, city glow and haze on top of the day. At the horizon it meets the haze of the world shader. */
  private lay(closed: number, dark: number, night: number, grey: THREE.Color, hor: THREE.Color, thick: number, mist: number): void {
    const A = this.add, D = this.air, NIGHT = this.high, day = (1 - .93 * closed); for (let y = 0; y < SKY_H; y++) { const v = y / (SKY_H - 1), s = Math.sin(v * v * Math.PI / 2), t = smooth(0, .6, s), gl = Math.exp(-7 * s) * .42 * night, o = y * 5, G = U.uGlowCol.value; const m = mist * Math.exp(-s * 6);
      A[o] = ((D.dark[0] * (1 - t) + NIGHT[0] * t) * dark * (1 + .55 * thick) + G.r * gl + grey.r * closed) * (1 - m) + hor.r * m; A[o + 1] = ((D.dark[1] * (1 - t) + NIGHT[1] * t) * dark * (1 + .55 * thick) + G.g * gl + grey.g * closed) * (1 - m) + hor.g * m; A[o + 2] = ((D.dark[2] * (1 - t) + NIGHT[2] * t) * dark * (1 + .55 * thick) + G.b * gl + grey.b * closed) * (1 - m) + hor.b * m; A[o + 3] = day * (1 - m); A[o + 4] = 1 - m; }
    this.heaven.paint(AIR, A); SKY.tSky.value.needsUpdate = true;
  }
  /** The colour of daytime fog; district and hour only tint it. */
  private mist(hor: THREE.Color, top: THREE.Color, k: number): void {
    const t = this.tmp.setRGB(MIST.colour[0], MIST.colour[1], MIST.colour[2]).lerp(hor, .08).lerp(top, .12), high = clamp01(U.uSunDir.value.y); t.multiplyScalar(lerp(MIST.low, MIST.high, high) / (.3 * t.r + .55 * t.g + .15 * t.b)); hor.lerp(t, k);
  }
  private gusts(dt: number): number { const w = this.w; this.gust += dt; const t = this.gust, q = .5 + .5 * Math.sin(t * .61 + Math.sin(t * .23) * 2), k = w.wind * (.75 + .5 * q * q), a = .38 + .25 * Math.sin(t * .031); WIND.x = Math.cos(a) * k * 13; WIND.z = Math.sin(a) * k * 13; return clamp01(k); }
  /** Where the sun and moon are, and which of them is the shadow light. Returns the height of the sun in degrees; it goes on sinking below the horizon. */
  private aim(h: number): number {
    const L = U.uSunDir.value, S = SKY.uSunPos.value, M = SKY.uMoonDir.value, LONG = SUNSET - SUNRISE, SINK = 1.02 * Math.PI / LONG;
    const sun = (h - SUNRISE) / LONG, saz = lerp(1.95, 4.45, clamp01(sun)), past = h > SUNSET ? h - SUNSET : h < SUNRISE ? Math.min(SUNRISE - h, h + 24 - SUNSET) : 0, sel = past > 0 ? Math.max(-.45, -.10 - past * SINK) : -.10 + Math.sin(Math.PI * clamp01(sun)) * 1.02; polar(S, saz, sel);
    const nh = h >= SUNSET ? h - SUNSET : h < SUNRISE ? h + 24 - SUNSET : -1, len = 24 - SUNSET + SUNRISE, mt = clamp01(nh < 0 ? (h < 12 ? 1 : 0) : nh / len), maz = lerp(-.95, .75, mt), mel = .20 + .25 * Math.sin(Math.PI * mt); polar(M, maz, mel); this.cloudTurn = nh < 0 ? 0 : (saz - lerp(4.45, 1.95, mt)) / (2 * Math.PI);
    if (nh >= 0) polar(L, maz + .3, Math.max(mel + .32, .52)); else polar(L, saz, Math.max(sel, .30)); // moonlight comes in a little higher and from the side, so cars get a rim and short shadows
    return sel * 180 / Math.PI;
  }
}
/** Azimuth from north (-Z) clockwise, and height above the horizon, in radians. */
const polar = (v: THREE.Vector3, az: number, el: number): void => { v.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); };
export const createSky = (g: Game): Sky => new Sky(g);
