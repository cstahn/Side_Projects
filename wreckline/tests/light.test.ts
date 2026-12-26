import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { DistrictId, Settings } from '../src/core/types';
import { createSky } from '../src/render/sky';
import { U } from '../src/render/midnight';
import { EVENTS, eventById, lightAt, rushFor } from '../src/modes/events';
import { CITY, DOWNTOWN } from '../src/modes/races';
import { allSites } from '../src/modes/crash/list';
import { Light, ROAM_LIGHT } from '../src/modes/light';
import { createSettings, SETTINGS_KEY } from '../src/core/settings';
import { createSave, SAVE_KEY } from '../src/core/save';
import { DISTRICTS } from '../src/world/districts/index';

function make(roamLight: Settings['roamLight'] = 'cycle') {
  const subs: ((s: unknown) => void)[] = [], v = { flashes: true, roamLight }, st = { district: 'glasshouse' as DistrictId, roaming: true };
  const g = { events: new Events(), rng: new Rng(1), time: { now: 0, real: 100, scale: 1, frame: 0 }, settings: { v, set(p: object) { Object.assign(v, p); for (const f of subs) f(v); }, onChange(f: (s: unknown) => void) { subs.push(f); return () => {}; } }, gfx: { camera: new THREE.PerspectiveCamera(), post: { fade: 0 } }, world: { districtAt: () => st.district } } as unknown as Game;
  const sky = createSky(g); (g as { sky: unknown }).sky = sky; const light = new Light(g, () => st.roaming), run = (sec: number, each?: () => void) => { for (let i = 0; i < sec * 10; i++) { (g.time as { real: number }).real += 0.1; sky.fixedUpdate(0.1); sky.update(0.1, 0.1); each?.(); } }; sky.autoWeather = false;
  return { g, sky, light, run, st };
}

describe('daylight', () => {
  test('midday is blue, bright and dry in every district, and every district has its own', () => {
    const { sky, st } = make(), seen: string[] = [];
    for (const d of ['glasshouse', 'rustwater', 'redrock', 'candy'] as const) {
      st.district = d; sky.setHour(13); sky.setWeather('clear', 0); const t = U.uSkyTop.value, h = U.uSkyHor.value, up = U.uAmbUp.value; expect(t.b, d).toBeGreaterThan(t.r * 3); expect(h.r + h.g + h.b, d).toBeGreaterThan(1.2); expect(h.b, `${d}: no brown smog`).toBeGreaterThan(h.r * 0.5);
      expect(up.r + up.g + up.b, `${d}: shade can be read`).toBeGreaterThan(1); expect(U.uWet.value, `${d}: dry road`).toBeLessThan(0.1); expect(sky.night, d).toBe(0); expect(U.uFogDen.value, d).toBeLessThan(0.0016); seen.push(t.getHexString());
    }
    expect(new Set(seen).size).toBe(4);
  });
  test('rain by day still makes a mirror, a storm turns the lamps on', () => { const { sky } = make(); sky.setHour(13); sky.setWeather('rain', 0); expect(U.uWet.value).toBeGreaterThan(0.9); sky.setWeather('storm', 0); expect(sky.night).toBeGreaterThan(0.4); });
});

test('the first two rushes of a new player: a low golden sun, bright enough to see the street, and it does not change while one drives', () => {
  const rush = eventById('rush')!, e = rushFor(rush, 0), { sky, light, run } = make(); light.home(); const title = { h: sky.w.hour, sun: U.uSunCol.value.clone(), dir: { ...sky.sunDir } }; light.event(e); expect(lightAt(e.hour)).toBe('sunset'); expect(Math.abs(sky.w.hour - title.h)).toBeLessThan(0.15); // the light of the title picture: nothing jumps at the start
  const s = U.uSunDir.value, c = U.uSunCol.value, lum = (q: { r: number; g: number; b: number }) => 0.3 * q.r + 0.55 * q.g + 0.15 * q.b; expect(sky.night).toBeLessThan(0.45); expect(U.uWet.value).toBeLessThan(0.4); /* no rain, only the sheen of the evening */ expect(U.uFogDen.value).toBeLessThan(0.0025); expect(s.y).toBeGreaterThan(0.2); expect(s.y).toBeLessThan(0.4); expect(c.r).toBeGreaterThan(c.b * 2); expect(c.r).toBeGreaterThan(1); expect(lum(c) + lum(U.uAmbUp.value)).toBeGreaterThan(0.8);
  const was = c.clone(); run(130); expect(Math.abs(c.r - was.r) / was.r).toBeLessThan(0.1); expect(sky.w.hour).toBeLessThan(18.55);
  for (const k of ['id', 'mode', 'time', 'goals', 'traffic', 'district', 'jobs'] as const) expect(e[k], k).toBe(rush[k]); expect(rushFor(rush, 1)).toBe(e); expect(rushFor(rush, 2)).toBe(rush); expect(rushFor(eventById('race-glass')!, 0)).toBe(eventById('race-glass'));
});

describe('fog by day', () => {
  const lum = (c: THREE.Color) => 0.3 * c.r + 0.55 * c.g + 0.15 * c.b, D = ['glasshouse', 'rustwater', 'redrock', 'candy'] as const;
  /** Share of the picture that is haze at this distance, as in the world shader. */
  const haze = (m: number) => 1 - Math.exp(-Math.pow(m * U.uFogDen.value, 1.25));
  test('is no white wall: cool, in the middle of the scale, and thin enough to see 160 m ahead in every district from morning to evening', () => {
    for (const d of D) for (const h of [5.8, 6.5, 7.4, 10, 13, 16, 18, 19]) {
      const { sky, st } = make(); st.district = d; sky.setHour(h); sky.setWeather('fog', 0); const c = U.uSkyHor.value, at = `${d} ${h}`;
      expect(lum(c), at).toBeGreaterThan(0.12); expect(lum(c), at).toBeLessThan(0.27); expect(c.b, at).toBeGreaterThan(c.g * 0.95); /* a lamp or a white line is 1 */ expect(haze(80), at).toBeLessThan(0.62); expect(haze(160), at).toBeLessThan(0.9); expect(haze(160), `${at}: still fog`).toBeGreaterThan(0.7);
    }
  });
  test('everybody has the lights on, on a clear day nobody does, and at night nothing changes', () => {
    const { sky } = make(); sky.setHour(13); sky.setWeather('fog', 0); expect(sky.night).toBe(0); expect(sky.lamps).toBeGreaterThan(0.8); expect(U.uMist.value.r).toBeGreaterThan(0.05);
    sky.setWeather('clear', 0); expect(sky.lamps).toBe(0); expect(U.uMist.value.r).toBe(0); expect(U.uFogH.value).toBeCloseTo(0.006, 6); sky.setHour(0); sky.setWeather('fog', 0); expect(sky.lamps).toBe(1); expect(U.uMist.value.r).toBe(0); expect(U.uFogH.value).toBeCloseTo(0.006, 6);
  });
});

describe('what time it is', () => {
  const races = [...DOWNTOWN, ...DISTRICTS.flatMap((d) => d.data?.races ?? []), ...CITY.map((c) => ({ ...c, district: 'city', hour: c.hour ?? 0 }))], sites = allSites(), arenas = EVENTS.filter((e) => e.mode === 'arena'), sunny = (e: { hour?: number }) => lightAt(e.hour ?? 0) !== 'night';
  test('about a third of all events have daylight, in every district', () => {
    expect(races.length).toBeGreaterThan(25); const all = [...races, ...sites, ...arenas], n = all.filter(sunny).length / all.length; expect(n).toBeGreaterThan(0.28); expect(n).toBeLessThan(0.42);
    for (const d of ['glasshouse', 'rustwater', 'redrock', 'candy']) { expect(races.some((r) => r.district === d && sunny(r)), d + ' race').toBe(true); expect(sites.some((s) => s.district === d && sunny(s)), d + ' site').toBe(true); expect(races.some((r) => r.district === d && !sunny(r)), d + ' night race').toBe(true); }
  });
  test('a new player soon meets the sun', () => { expect(races.some((r) => r.level === 1 && sunny(r))).toBe(true); expect(sites.some((s) => s.level === 1 && sunny(s))).toBe(true); });
  test('names keep their promise', () => { for (const e of [...races, ...sites, ...EVENTS]) if (/night|late late|last train|curtain/i.test(e.name)) expect(sunny(e), e.name).toBe(false); expect(sunny(races.find((r) => r.name === 'Lunch Break')!)).toBe(true); });
  test('an event holds its light to the finish', () => { const { sky, light, run } = make(); light.event({ ...eventById('race-red')!, hour: 17.4, weather: 'clear' }); run(360); expect(sky.w.hour).toBeGreaterThan(17.4); expect(sky.w.hour).toBeLessThan(18.85); light.event({ ...eventById('race-red')!, hour: 13, weather: 'clear' }); run(360); expect(sky.w.hour).toBeGreaterThan(13); expect(sky.w.hour).toBeLessThan(13.7); });
  test('sunset is a sunset: the sun low and orange, the horizon gold, the sky above deep blue, lamps on, in free roam and in every event of that hour', () => {
    for (const h of [0, 16.5, 16.6, 16.9, 17.1, 18.9]) { const { sky, light, run } = make('sunset'); if (h) light.event({ ...eventById('race-red')!, hour: h, weather: 'clear' }); else light.roam(); for (let i = 0; i < 3; i++) { const s = U.uSunCol.value, o = U.uSkyHor.value, t = U.uSkyTop.value; expect(s.r, `sun at ${h}`).toBeGreaterThan(s.b * 2.5); expect(s.r).toBeGreaterThan(0.9); expect(o.r, `horizon at ${h}`).toBeGreaterThan(o.b * 1.6); expect(t.b, `overhead at ${h}`).toBeGreaterThan(t.r * 2); expect(sky.lamps).toBeGreaterThan(0.35); expect(U.uSunDir.value.y).toBeLessThan(0.31); run(80); } }
  });
  test('a duel on the spot keeps the light it starts in', () => { const { sky, light } = make('day'); light.roam(); const h = sky.w.hour; light.leave(); light.event({ ...eventById('race-red')!, hour: 0, here: true }); expect(sky.w.hour).toBe(h); });
});

describe('free roam', () => {
  test('goes on at the hour and in the weather it was left', () => { const { sky, light, run } = make(); light.roam(); run(120); sky.setWeather('drizzle', 0); const h = sky.w.hour; light.leave(); light.event({ ...eventById('race-glass')!, hour: 12 }); run(60); light.roam(); expect(sky.w.hour).toBeCloseTo(h, 5); expect(sky.preset).toBe('drizzle'); });
  test('day, sunset and night stay what they are for an hour', () => { for (const [c, want] of [['day', 'day'], ['sunset', 'sunset'], ['night', 'night']] as const) { const { sky, light, run } = make(c); light.roam(); for (let i = 0; i < 6; i++) { expect(lightAt(sky.w.hour)).toBe(want); run(600); } } });
  test('a cycle gives day and night a fair share', () => { const { sky, light, run } = make(); light.roam(); let day = 0, dark = 0, n = 0; run(960, () => { n++; if (sky.night < 0.35) day++; else if (sky.night > 0.65) dark++; }); expect(day / n).toBeGreaterThan(0.38); expect(dark / n).toBeGreaterThan(0.33); expect(Math.abs(sky.w.hour - ROAM_LIGHT.cycle.hour)).toBeLessThan(0.5); });
  test('somebody new starts in the late afternoon, sees the sun go down within three minutes and is told once where the switch is', () => {
    const { g, sky, light, run } = make(), toasts: string[] = [], bank = () => g.events.emit('chainBank', { pot: 1, mult: 1, total: 1 } as never); (g as { save: unknown }).save = createSave(null); g.events.on('toast', (e) => toasts.push(`${e.text} ${e.sub}`)); expect(createSettings(null).v.roamLight).toBe('cycle');
    light.roam(); expect(lightAt(sky.w.hour)).toBe('day'); expect(sky.w.hour).toBeGreaterThan(15); bank(); expect(toasts).toEqual([]); run(110); expect(lightAt(sky.w.hour)).toBe('sunset'); run(80); expect(sky.night).toBeGreaterThan(0.85); // the sun is down
    light.leave(); bank(); expect(toasts).toEqual([]); light.roam(); bank(); expect(toasts).toEqual(['LIKE IT BRIGHTER? PAUSE, THEN TIME OF DAY']); bank(); light.leave(); light.roam(); bank(); expect(toasts.length).toBe(1);
  });
  test('what a player has chosen before stays, after an update too, and nobody who chose is told about it', () => {
    for (const [c, want] of [['day', 'day'], ['sunset', 'sunset'], ['night', 'night'], ['cycle', 'day']] as const) {
      const disk = new Map([[SETTINGS_KEY, JSON.stringify({ roamLight: c, night: 0.8, units: 'mph' })], [SAVE_KEY, JSON.stringify({ version: 2, notoriety: 900, level: 4, scrap: 10, owned: ['rivet'], stats: { runs: 12 } })]]), store = { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) };
      const S = createSettings(store), { g, sky, light, run } = make(S.v.roamLight), toasts: string[] = []; expect(S.v.roamLight, c).toBe(c); expect(S.v.night).toBe(0.8); (g as { save: unknown }).save = createSave(store); g.events.on('toast', (e) => toasts.push(e.text)); light.roam(); expect(lightAt(sky.w.hour), c).toBe(want);
      if (c !== 'cycle') { run(600); expect(lightAt(sky.w.hour), c).toBe(want); g.events.emit('chainBank', { pot: 1, mult: 1, total: 1 } as never); expect(toasts, c).toEqual([]); } S.flush(); expect(JSON.parse(disk.get(SETTINGS_KEY)!).roamLight, c).toBe(c);
    }
  });
  test('a choice made while driving is seen at once, one made during a race waits', () => {
    const { g, sky, light, st } = make('night'); light.roam(); g.settings.set({ roamLight: 'day' } as Partial<Settings>); expect(lightAt(sky.w.hour)).toBe('day'); const h = sky.w.hour; g.settings.set({ roamLight: 'cycle' } as Partial<Settings>); expect(sky.w.hour).toBeCloseTo(h, 5); // a cycle goes on from here
    light.leave(); st.roaming = false; light.event(eventById('rush')!); const m = sky.w.hour; g.settings.set({ roamLight: 'sunset' } as Partial<Settings>); expect(sky.w.hour).toBe(m); light.roam(); expect(lightAt(sky.w.hour)).toBe('sunset');
  });
});
