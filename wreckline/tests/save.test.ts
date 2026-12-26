import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createSave, MIGRATIONS, migrate, newSave, parseSave, sanitize, SAVE_KEY, SAVE_VERSION, type Store } from '../src/core/save';
import { createSettings, defaultSettings, SETTINGS_KEY, unitsFor } from '../src/core/settings';

class Mem implements Store {
  m = new Map<string, string>(); writes = 0; fail = false;
  getItem(k: string) { if (this.fail) throw new Error('blocked'); return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { if (this.fail) throw new Error('QuotaExceeded'); this.writes++; this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('save', () => {
  test('round trip keeps everything', () => {
    const st = new Mem(), a = createSave(st); expect(a.origin).toBe('new');
    Object.assign(a.d, { notoriety: 12345, level: 6, scrap: 777, car: 'tusk', owned: ['rivet', 'tusk'], found: ['bb1', 'gate3'], tutorial: 5 }); a.d.paint.tusk = { a: '#ff0000', b: '#00ff00', glow: '#0000ff' }; a.d.upgrades.tusk = { engine: 2, armour: 0, nitro: 1 };
    a.d.roads.bay = { time: 31.25, damage: 4000 }; a.d.roads.pier = { time: 9 }; a.d.events['race-glass'] = { stars: 3, best: 99, place: 1 }; a.d.stats.distance = 1234.5; a.touch(); a.flush();
    const b = createSave(st); expect(b.origin).toBe('main'); expect(b.d).toEqual(a.d); expect(b.ok).toBe(true);
  });
  test('writes are bundled, but never postponed for ever', () => {
    const st = new Mem(), s = createSave(st); for (let i = 0; i < 20; i++) { s.touch(); vi.advanceTimersByTime(50); } expect(st.writes).toBe(0); vi.advanceTimersByTime(700); expect(st.writes).toBe(1); vi.advanceTimersByTime(9000); expect(st.writes).toBe(1);
    for (let i = 0; i < 100; i++) { s.touch(); vi.advanceTimersByTime(100); } expect(st.writes).toBeGreaterThanOrEqual(3); expect(st.writes).toBeLessThanOrEqual(4);
  });
  test('hiding or closing the page writes at once', () => {
    const on: Record<string, () => void> = {}, doc = { visibilityState: 'visible', addEventListener: (k: string, f: () => void) => { on[k] = f; } }; vi.stubGlobal('document', doc); vi.stubGlobal('window', { addEventListener: (k: string, f: () => void) => { on[k] = f; } });
    const st = new Mem(), s = createSave(st); on.visibilitychange(); expect(st.writes).toBe(0); s.d.scrap = 5; s.touch(); on.visibilitychange(); expect(st.writes).toBe(0); doc.visibilityState = 'hidden'; on.visibilitychange(); expect(JSON.parse(st.m.get(SAVE_KEY)!).scrap).toBe(5); s.touch(); on.pagehide(); expect(st.writes).toBe(2);
  });
  test('corrupt text falls back to the backup, then to a fresh game, and never throws', () => {
    const st = new Mem(), a = createSave(st); a.d.scrap = 4321; a.flush(); createSave(st); // the second launch makes the backup
    st.m.set(SAVE_KEY, st.m.get(SAVE_KEY)!.slice(0, 40)); const b = createSave(st); expect(b.origin).toBe('backup'); expect(b.d.scrap).toBe(4321); expect(st.m.get(SAVE_KEY + '.broken')).toHaveLength(40); b.flush(); expect(createSave(st).origin).toBe('main');
    for (const junk of ['', 'null', '[]', '42', '"x"', '{}', '{"version":', 'undefined']) { const m = new Mem(); m.m.set(SAVE_KEY, junk); const s = createSave(m); expect(s.origin).toBe('new'); expect(s.d).toEqual(newSave()); }
  });
  test('one bad field costs only itself', () => {
    const d = sanitize({ version: 1, notoriety: -5, scrap: 'lots', level: 3.7, car: 'spaceship', owned: ['pico', 7, 'pico', ''], paint: { pico: { a: 'red', b: '#112233' }, rivet: { a: '#AABBCC', b: '#112233' } }, upgrades: { pico: { engine: 99, armour: NaN }, bad: 3 }, roads: { a: { time: -1 }, b: { damage: 5, time: 'x' } }, events: { e: { stars: 7, best: 10, place: 2 } }, stats: { wrecks: 3, smashes: null }, found: 'no', tutorial: 3 });
    expect(d).toMatchObject({ notoriety: 0, scrap: 100, level: 3, car: 'rivet', owned: ['rivet', 'pico'], paint: { rivet: { a: '#aabbcc', b: '#112233', glow: '#000000' } }, upgrades: { pico: { engine: 9, armour: 0, nitro: 0 } }, roads: { b: { damage: 5 } }, events: { e: { stars: 3, best: 10, place: 2 } }, found: [], tutorial: 3 });
    expect(d.stats).toEqual({ ...newSave().stats, wrecks: 3 }); expect(d.paint.pico).toBeUndefined(); expect(d.roads.a).toBeUndefined();
  });
  test('names from the save cannot reach into objects', () => { const d = parseSave('{"version":1,"events":{"__proto__":{"stars":3,"best":1},"ok":{"stars":1,"best":1}}}')!; expect(Object.keys(d.events)).toEqual(['ok']); expect(({} as any).stars).toBeUndefined(); });
  test('old saves step through every migration, saves from the future are kept as far as understood', () => {
    expect(migrate({ n: 1 }, 3, { 0: (o) => ({ ...o, n: o.n + 1 }), 1: (o) => ({ ...o, n: o.n * 10 }), 2: (o) => ({ ...o, z: o.n }) })).toEqual({ n: 20, z: 20, version: 3 }); expect(migrate({ version: 2, n: 1 }, 3, { 0: () => ({ bad: 1 }), 2: (o) => ({ ...o, n: 5 }) })).toEqual({ n: 5, version: 3 });
    for (let v = 0; v < SAVE_VERSION; v++) expect(MIGRATIONS[v], `migration from ${v}`).toBeTypeOf('function');
    const old = parseSave('{"notoriety":50,"cars":["rivet","pico"],"car":"pico"}')!; expect(old).toMatchObject({ version: SAVE_VERSION, notoriety: 50, owned: ['rivet', 'pico'], car: 'pico' }); expect(parseSave('{"version":99,"scrap":8,"hologram":true}')).toMatchObject({ scrap: 8 });
  });
  test('v0.4: the others start again 0.15 easier in an old save, once, never below 0.05 and never harder', () => { const form = (f: unknown) => parseSave(JSON.stringify({ version: 3, scrap: 1, notoriety: 0, form: f }))!.form; expect(form(0.6)).toBeCloseTo(0.45); expect(form(0.12)).toBeCloseTo(0.05); expect(form(0.02)).toBeCloseTo(0.02); expect(form(undefined)).toBe(newSave().form); const st = new Mem(); st.m.set(SAVE_KEY, JSON.stringify({ version: 3, notoriety: 0, form: 0.6 })); createSave(st).flush(); expect(createSave(st).d.form, 'a second start of the game takes nothing more').toBeCloseTo(0.45); });
  test('no storage, or storage that throws: the game plays on in memory', () => {
    const a = createSave(null); a.d.scrap = 1; a.touch(); a.flush(); expect(a.ok).toBe(false); expect(createSave().d.scrap).toBe(100); // node has no localStorage worth using
    const st = new Mem(); st.fail = true; const b = createSave(st); b.d.scrap = 9; expect(() => b.flush()).not.toThrow(); expect(b.ok).toBe(false); st.fail = false; b.flush(); expect(b.ok).toBe(true); expect(createSave(st).d.scrap).toBe(9);
  });
  test('reset wipes progress but keeps the same object, and the backup cannot bring it back', () => { const st = new Mem(), s = createSave(st), d = s.d; d.scrap = 9999; d.owned.push('pico'); s.flush(); createSave(st); s.touch(); s.reset(); expect(s.d).toBe(d); expect(d).toEqual(newSave()); st.m.delete(SAVE_KEY); expect(createSave(st).d.scrap).toBe(100); vi.advanceTimersByTime(9000); expect(st.m.has(SAVE_KEY)).toBe(false); });
});

describe('settings', () => {
  const env = { language: 'de-AT', reducedMotion: false };
  test('defaults suit a phone and the country', () => {
    expect(defaultSettings(env)).toMatchObject({ steering: 'thumb', autoDrive: false, cornerMap: 'turns', leftHanded: false, slowmo: true, units: 'kmh', quality: 'auto', tiltSense: 1, steerSense: 1 });
    expect(['en-US', 'en-GB', 'es-US', 'de-DE', 'fr-CA', 'en-AU', 'en_GB', 'nonsense!!', undefined].map((l) => unitsFor(l))).toEqual(['mph', 'mph', 'mph', 'kmh', 'kmh', 'kmh', 'mph', 'kmh', 'kmh']);
    expect(defaultSettings({ language: 'en-US', reducedMotion: true })).toMatchObject({ motionBlur: false, flashes: false, shake: 0.3 });
  });
  test('an old save with automatic gas starts with the pedal under the thumb', () => { const st = new Mem(); st.m.set(SETTINGS_KEY, '{"autoGas":true,"music":0.2}'); expect(createSettings(st, env).v).toMatchObject({ autoDrive: false, music: 0.2 }); expect('autoGas' in createSettings(st, env).v).toBe(false); });
  test('changes are announced once, stored, and come back', () => {
    const st = new Mem(), s = createSettings(st, env), seen: number[] = [], off = s.onChange((v) => seen.push(v.music)); s.set({ music: 0.2, leftHanded: true }); s.set({ music: 0.2 }); expect(seen).toEqual([0.2]); off(); s.set({ music: 0.3 }); expect(seen.length).toBe(1);
    expect(st.writes).toBe(0); vi.advanceTimersByTime(500); expect(st.writes).toBe(1); expect(createSettings(st, env).v).toMatchObject({ music: 0.3, leftHanded: true, units: 'kmh' });
  });
  test('wrong values are ignored or kept in range, broken storage gives defaults', () => {
    const s = createSettings(null, env); s.set({ music: 7, shake: -1, steering: 'telepathy' as any, autoDrive: 'yes' as any, sfx: NaN, tiltSense: 0 } as any); expect(s.v).toMatchObject({ music: 1, shake: 0, steering: 'thumb', autoDrive: false, sfx: 0.9, tiltSense: 0.4 }); expect((s.v as any).zzz).toBeUndefined();
    const st = new Mem(); st.m.set(SETTINGS_KEY, '{oops'); expect(createSettings(st, env).v).toEqual(defaultSettings(env)); st.m.set(SETTINGS_KEY, '{"units":"mph","fps":true,"junk":1,"quality":"cinema"}'); expect(createSettings(st, env).v).toEqual({ ...defaultSettings(env), units: 'mph', fps: true }); s.reset(); expect(s.v).toEqual(defaultSettings(env));
  });
});
