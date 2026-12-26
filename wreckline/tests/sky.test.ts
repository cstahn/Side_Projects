import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { DistrictId } from '../src/core/types';
import { createSky, Sky, SUNRISE, SUNSET, WEATHER, type Preset } from '../src/render/sky';
import { SKY } from '../src/render/skydome';
import { U } from '../src/render/midnight';

const deg = (y: number) => (Math.asin(y) * 180) / Math.PI;
function make(seed = 1) {
  const S = { flashes: true, slowmo: true, shake: 1, motionBlur: true }, st = { district: 'glasshouse' as DistrictId };
  const g = { events: new Events(), rng: new Rng(seed), time: { now: 0, real: 100, scale: 1, frame: 0 }, settings: { v: S }, gfx: { camera: new THREE.PerspectiveCamera() }, world: { districtAt: () => st.district } } as unknown as Game;
  const sky = createSky(g); const run = (sec: number, dt = 1 / 60, each?: () => void) => { for (let i = 0, n = Math.round(sec / dt); i < n; i++) { (g.time as any).real += dt; sky.fixedUpdate(dt); sky.update(dt, dt); each?.(); } };
  return { g, sky, run, S, st };
}

describe('time of day', () => {
  test('starts at midnight, dark, with stars and a moon', () => { const { sky } = make(); expect(sky.w.hour).toBe(0); expect(sky.night).toBe(1); expect(SKY.uStars.value).toBeGreaterThan(.05); expect(SKY.uStars.value).toBeLessThan(.25); /* over a lit city there are hardly any (v0.3) */ expect(SKY.uMoonK.value).toBeGreaterThan(.5); expect(SKY.uSunK.value).toBe(0); });
  test('the shadow light never goes below 25 degrees at night or 17 by day', () => { const { sky } = make(); for (let h = 0; h < 24; h += .05) { sky.setHour(h); const e = deg(sky.sunDir.y); expect(e, `hour ${h}`).toBeGreaterThan(h >= SUNSET || h < SUNRISE ? 25 : 17); expect(Math.hypot(sky.sunDir.x, sky.sunDir.y, sky.sunDir.z)).toBeCloseTo(1, 4); } });
  test('the light only changes sides while it is off, and otherwise moves slowly', () => {
    const { sky } = make(), p = new THREE.Vector3(), step = .01; sky.setHour(0); p.copy(sky.sunDir as THREE.Vector3);
    for (let h = step; h < 24; h += step) { sky.setHour(h); const a = (p.angleTo(sky.sunDir as THREE.Vector3) * 180) / Math.PI, c = U.uSunCol.value; if (a > .5) expect(Math.max(c.r, c.g, c.b), `jump at ${h}`).toBeLessThan(.03); p.copy(sky.sunDir as THREE.Vector3); }
  });
  test('colours have no jumps over the whole day', () => { const { sky } = make(); let last: number[] | null = null; for (let h = 0; h <= 24.001; h += .02) { sky.setHour(h % 24); const v = [U.uSkyTop.value, U.uSkyHor.value, U.uAmbUp.value, U.uSunCol.value].flatMap((c) => [c.r, c.g, c.b]).concat(U.uNight.value, U.uFogDen.value); expect(v.every((x) => Number.isFinite(x) && x >= 0)).toBe(true); if (last) v.forEach((x, i) => expect(Math.abs(x - last![i])).toBeLessThan(.09)); last = v; } });
  test('nights are the longest part of a cycle', () => { const { sky, run } = make(); sky.autoWeather = false; sky.clockSpeed = 60; sky.setHour(12); let dark = 0, all = 0, prev = sky.w.hour, wraps = 0; run(60, 1 / 60, () => { if (wraps > 1) return; all++; if (sky.night > .9) dark++; if (sky.w.hour < prev) wraps++; prev = sky.w.hour; }); expect(dark / all).toBeGreaterThan(.5); });
  test('clockSpeed 0 freezes the clock', () => { const { sky, run } = make(); sky.clockSpeed = 0; sky.setHour(3); run(5); expect(sky.w.hour).toBe(3); });
});

describe('weather', () => {
  test('changes smoothly and arrives', () => { const { sky, run } = make(); sky.autoWeather = false; sky.setWeather('storm', 10); expect(sky.preset).toBe('storm'); let r = sky.w.rain, c = sky.w.cloud; run(11, 1 / 60, () => { expect(Math.abs(sky.w.rain - r)).toBeLessThan(.01); expect(Math.abs(sky.w.cloud - c)).toBeLessThan(.01); r = sky.w.rain; c = sky.w.cloud; }); expect(sky.w.rain).toBeCloseTo(1, 3); expect(sky.w.storm).toBeCloseTo(1, 3); });
  test('roads soak in under half a minute and dry slowly', () => { const { sky, run } = make(); sky.autoWeather = false; sky.setWeather('clear', 0); sky.w.wet = 0; sky.setWeather('rain', 2); run(26); expect(sky.w.wet).toBeGreaterThan(.9); sky.setWeather('clear', 2); run(20); expect(sky.w.wet).toBeGreaterThan(.75); run(300, 1 / 20); expect(sky.w.wet).toBeLessThan(.1); });
  test('every preset stays inside 0..1 and fog thickens the haze', () => { const { sky } = make(); const den: Record<string, number> = {}; for (const p of Object.keys(WEATHER) as Preset[]) for (const h of [0, 6.5, 13, 18.8]) { sky.setWeather(p, 0); sky.setHour(h); for (const k of ['cloud', 'rain', 'fog', 'storm', 'wet', 'wind'] as const) { expect(sky.w[k]).toBeGreaterThanOrEqual(0); expect(sky.w[k]).toBeLessThanOrEqual(1); } if (h === 0) den[p] = U.uFogDen.value; } expect(den.fog).toBeGreaterThan(den.clear * 5); });
  test('autoWeather is the same for the same seed at any frame rate', () => {
    const story = (dt: number) => { const { sky, g } = make(42), out: string[] = []; let last = sky.preset; const F = 1 / 60; let acc = 0; for (let t = 0; t < 900; t += dt) { acc += dt; while (acc >= F) { acc -= F; sky.fixedUpdate(F); if (sky.preset !== last) out.push((last = sky.preset)); } (g.time as any).real += dt; sky.update(dt, dt); } return out; };
    const a = story(1 / 60), b = story(1 / 24); expect(a.length).toBeGreaterThan(3); expect(b.slice(0, 4)).toEqual(a.slice(0, 4));
  });
  test('keeps moving when nobody runs the fixed steps (menu), and stands still when paused', () => { const { sky, g } = make(); sky.autoWeather = false; sky.setWeather('rain', 4); for (let i = 0; i < 400; i++) { (g.time as any).real += 1 / 60; sky.update(1 / 60, 1 / 60); } expect(sky.w.rain).toBeGreaterThan(.7); const r = sky.w.wet, h = sky.w.hour; for (let i = 0; i < 100; i++) sky.update(0, 1 / 60); expect(sky.w.wet).toBe(r); expect(sky.w.hour).toBe(h); });
  test('districts tint the haze and blend over time', () => { const { sky, run, st } = make(); sky.autoWeather = false; sky.clockSpeed = 0; run(1); const a = U.uSkyHor.value.clone(); st.district = 'rustwater'; run(.1); const near = U.uSkyHor.value.clone(); run(12); const b = U.uSkyHor.value.clone(); expect(near.r - a.r).toBeCloseTo(0, 2); expect(b.g).toBeGreaterThan(b.r * 1.5); expect(a.b).toBeGreaterThan(a.g); });
});

describe('lightning', () => {
  test('thunder arrives later the further away it struck', () => { const { sky, run, g } = make(); const at: number[] = []; let t = 0; g.events.on('thunder', (e) => { at.push(t); expect(e.dist).toBe(686); }); sky.autoWeather = false; sky.strike(686); run(3, 1 / 60, () => { t += 1 / 60; }); expect(at.length).toBe(1); expect(at[0]).toBeGreaterThan(1.9); expect(at[0]).toBeLessThan(2.15); });
  test('a long storm never flashes more than three times in a second', () => {
    const { sky, run } = make(9); sky.autoWeather = false; sky.setWeather('storm', 0); const ups: number[] = []; let prev = 0, low = 0, t = 0, rising = false, max = 0;
    run(400, 1 / 60, () => { t += 1 / 60; const f = U.uFlash.value; max = Math.max(max, f); if (f > prev + 1e-6) { if (!rising) low = prev; rising = true; } else { if (rising && prev - low > .1) ups.push(t); rising = false; } prev = f; });
    expect(ups.length).toBeGreaterThan(20); for (let i = 3; i < ups.length; i++) expect(ups[i] - ups[i - 3]).toBeGreaterThan(1); expect(max).toBeLessThan(.9);
  });
  test('with flashes off lightning is a soft glow', () => { const { sky, run, S } = make(); S.flashes = false; sky.autoWeather = false; let max = 0, rise = 0, prev = 0; sky.strike(300); run(1.5, 1 / 60, () => { const f = U.uFlash.value; max = Math.max(max, f); rise = Math.max(rise, f - prev); prev = f; }); expect(max).toBeGreaterThan(0); expect(max).toBeLessThan(.2); expect(rise).toBeLessThan(.03); });
  test('reset clears a strike in progress', () => { const { sky, run } = make(); sky.strike(300); run(.05); sky.reset(); expect(U.uFlash.value).toBe(0); expect(SKY.uBoltK.value).toBe(0); let n = 0; run(2, 1 / 60, () => { if (U.uFlash.value > 0) n++; }); expect(n).toBe(0); });
  test('Sky is the exported class', () => expect(make().sky).toBeInstanceOf(Sky));
});
