/** The stage (src/ui/stage.ts): how the game lies on a page, the sums between page and stage, and that nobody asks the page itself any more. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inside, outside, plan } from '../src/ui/stage';
import { createSettings, defaultSettings } from '../src/core/settings';
import { screenRoll } from '../src/ui/hud/tilt';

describe('how the game lies on the page', () => {
  it('an upright phone gets a stage as wide as the page is high', () => {
    for (const [W, H] of [[390, 844], [390, 700], [393, 659], [375, 640], [320, 568]]) { const P = plan(W, H, true); expect([P.turn, P.w, P.h, P.k]).toEqual([1, H, W, 1]); expect(plan(W, H, true, 'right').turn).toBe(-1); expect(plan(H, W, true)).toMatchObject({ turn: 0, strip: false, w: H, h: W, k: 1 }); }
  });
  it('a stage that is too narrow for the interface is shown smaller, never cut off', () => { const P = plan(390, 500, true); expect(P.w).toBe(568); expect(P.w * P.k).toBeCloseTo(500); expect(P.h * P.k).toBeCloseTo(390); });
  it('a tablet stays as it is, both ways round', () => { for (const [W, H] of [[768, 1024], [1024, 768], [820, 1180], [744, 1133]]) expect(plan(W, H, true)).toMatchObject({ turn: 0, strip: false, w: W, h: H, k: 1 }); });
  it('a narrow window with a mouse gets a strip in the middle, a wide one all of it', () => {
    for (const W of [400, 560, 720]) { const P = plan(W, 900, false); expect(P.strip).toBe(true); expect(P.turn).toBe(0); expect(P.w * P.k).toBeCloseTo(W); expect((P.w / P.h)).toBeCloseTo(1.6); expect(P.y).toBe(Math.round((900 - W / 1.6) / 2)); }
    for (const [W, H] of [[844, 390], [1280, 800], [667, 375], [900, 1200]]) expect(plan(W, H, false)).toMatchObject({ turn: 0, strip: false, w: W, h: H });
  });
  it('page to stage and back, in every way of lying; the corners stay on the page', () => {
    for (const P of [plan(390, 844, true), plan(390, 844, true, 'right'), plan(390, 500, true), plan(390, 500, true, 'right'), plan(560, 900, false), plan(844, 390, true)]) {
      for (const [x, y] of [[0, 0], [P.w, 0], [0, P.h], [P.w, P.h], [P.w * 0.3, P.h * 0.7]]) { const p = outside(P, x, y), q = inside(P, p.x, p.y); expect(q.x).toBeCloseTo(x); expect(q.y).toBeCloseTo(y); expect(p.x).toBeGreaterThan(-0.01); expect(p.y).toBeGreaterThan(-0.01); }
    }
    const L = plan(390, 844, true), R = plan(390, 844, true, 'right'); expect(inside(L, 390, 0)).toMatchObject({ x: 0 }); expect(inside(L, 390, 0).y).toBeCloseTo(0); /* top of the phone to the left: the top right corner of the page is the top left one of the game */ expect(inside(R, 0, 844).x).toBeCloseTo(0); expect(inside(R, 0, 844).y).toBeCloseTo(0);
    expect(inside(L, 200, 300).x).toBeLessThan(inside(L, 200, 400).x); // a finger that goes down an upright page goes right in the game
  });
});
it('nobody asks the page where something is, except the stage', () => {
  const bad: string[] = [], look = (dir: string): void => { for (const f of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, f.name); if (f.isDirectory()) { look(p); continue; } if (!/\.(ts|css)$/.test(f.name) || /ui\/(stage|swipe)\.ts$|core\/guard-view\.ts$/.test(p) /* the last one writes a report about the page */) continue; readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
    const t = l.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/.*$/, ''), m = f.name.endsWith('.css') ? /@media[^{]*(width|height|orientation|aspect-ratio)/.exec(t) ?? /\d(dv|sv|lv|v)(w|h|min|max)\b(?!.*cq[wh])/.exec(t) : /\b(clientX|clientY|pageX|pageY|offsetX|offsetY|screenX|screenY|getBoundingClientRect|innerWidth|innerHeight|visualViewport|elementFromPoint)\b/.exec(t); if (m) bad.push(`${p}:${i + 1} ${m[0]}`); }); } };
  for (const d of ['src/ui', 'src/core', 'src/render', 'src/replay', 'src/modes']) look(d); expect(bad).toEqual([]);
});
it('which way the phone is held is a setting; an old save gets the usual one', () => {
  expect(defaultSettings({}).hold).toBe('left'); const old = new Map([['wreckline.settings', JSON.stringify({ music: 0.2 })]]), s = createSettings({ getItem: (k: string) => old.get(k) ?? null, setItem: (k: string, v: string) => { old.set(k, v); }, removeItem: (k: string) => { old.delete(k); } } as never, {}); expect([s.v.hold, s.v.music]).toEqual(['left', 0.2]);
  s.set({ hold: 'up' } as never); expect(s.v.hold).toBe('left'); s.set({ hold: 'right' }); s.flush(); expect(JSON.parse(old.get('wreckline.settings')!).hold).toBe('right');
});
it('tilt: a phone on its side steers the same way whether the page has turned or the stage', () => {
  // top of the phone to the left, right end of the game lower than the left one: the phone's top is lifted (beta > 0). A page that turned says 90 degrees; an upright page says 0 and the stage adds its quarter
  expect(screenRoll(20, 0, 90)).toBeGreaterThan(0.3); expect(screenRoll(20, 0, 0 + 90 * plan(390, 844, true, 'left').turn)).toBeCloseTo(screenRoll(20, 0, 90)); expect(screenRoll(-20, 0, 0 + 90 * plan(390, 844, true, 'right').turn)).toBeCloseTo(screenRoll(-20, 0, 270));
});
