/** The hunt (src/tasks/hunt.ts): what the display points at, the count and the prizes of a district, the marks on the map. */
import { describe, expect, test, vi } from 'vitest';
import { DT, fakeGame } from './tasks-fake';
import { Collect, type Collectible } from '../src/tasks/collect';
import { DISTRICTS, LOOT, LOSE, SENSE, STEPS } from '../src/tasks/hunt';
import { PAINTS } from '../src/tasks/economy';
vi.setConfig({ testTimeout: 60000 });

const at = (x: number, z: number, y = 0) => ({ x, y, z });
const gates = (n: number, district: Collectible['district'], x0 = 0): Collectible[] => Array.from({ length: n }, (_, i) => ({ id: `${district}-${i}`, kind: 'gate', pos: at(x0 + i * 40, 0), district }));
function setup(items: Collectible[]) {
  const f = fakeGame(), c = new Collect(f.g); c.register(items); const v = f.me, sounds: string[] = []; (f.g.audio as any).play = (n: string) => sounds.push(n); f.g.modes.view.phase = 'play';
  const stand = (x: number, z: number, y = 0) => { v.pos.x = x; v.pos.y = y; v.pos.z = z; for (let i = 0; i < 20; i++) { c.step(); (f.g.time as any).now += DT; } return c.hunt.near; };
  const find = (id: string) => { const q = c.list.find((e) => e.id === id)!; f.g.events.emit('smash', { type: 'gate', value: 1, force: 1, pos: q.pos, vel: at(0, 0), material: 'wood', big: false, instigator: 1 } as never); (f.g.time as any).now += 5; };
  return { ...f, c, stand, find, sounds };
}

describe('the hunt', () => {
  test('points at the nearest open find, says how far and how high, and calls once', () => {
    const s = setup([{ id: 'a', kind: 'gate', pos: at(0, 0, 9), name: "Captain's Garage" }, { id: 'b', kind: 'billboard', pos: at(400, 0) }]);
    expect(s.stand(0, SENSE + 30)).toBeNull(); expect(s.sounds.length).toBe(0); const n = s.stand(0, 80)!; expect(n.name).toBe("Captain's Garage"); expect(Math.round(n.dist)).toBe(80); expect(n.up).toBe(9); const calls = s.sounds.length; expect(calls).toBeGreaterThan(0); expect(calls).toBeLessThan(4);
    s.stand(0, 85); s.stand(0, 75); expect(s.sounds.length).toBe(calls); s.find('a'); expect(s.stand(0, 70)).toBeNull(); expect(s.stand(400, 90)!.name).toBe('Billboard');
    expect(s.stand(400, LOSE + 5)).toBeNull();
  });
  test('says nothing during a job, a race, a timed run or a wreck', () => {
    const s = setup(gates(1, 'candy')); expect(s.stand(0, 50)).not.toBeNull(); const v = s.g.modes.view as any;
    v.timeLeft = 60; expect(s.stand(0, 50)).toBeNull(); v.timeLeft = null; v.mode = 'race'; expect(s.stand(0, 50)).toBeNull(); v.mode = 'roam'; (s.g as any).tasks = { current: { id: 'x' } }; expect(s.stand(0, 50)).toBeNull(); (s.g as any).tasks = { current: null }; s.me.wrecked = true; expect(s.stand(0, 50)).toBeNull(); s.me.wrecked = false; expect(s.stand(0, 50)).not.toBeNull();
  });
  test('every find says the count of its district; 10, 20 and all of it win something', () => {
    const s = setup([...gates(24, 'rustwater'), ...gates(3, 'candy', 2000)]), H = s.c.hunt, page = () => H.book().find((p) => p.id === 'rustwater')!; const L = LOOT.rustwater;
    expect(page().prizes.map((p) => p.need)).toEqual([...STEPS, 24]); expect(H.use('rustwater', 'paint')).toBe(false); s.find('rustwater-0'); expect(s.toasts.at(-1)!.text).toBe('RUSTWATER 1 OF 24');
    expect(H.shows(s.c.list[20])).toBe(false); for (let i = 1; i < 10; i++) s.find(`rustwater-${i}`); expect(s.said.some((q) => q.text === L.paint.name.toUpperCase())).toBe(true); expect(H.shows(s.c.list[20])).toBe(true); expect(H.shows(s.c.list[25])).toBe(false); expect(page().prizes.map((p) => p.won)).toEqual([true, false, false]);
    for (let i = 10; i < 20; i++) s.find(`rustwater-${i}`); expect(s.g.save.d.tally.horn).toBe(2); expect(s.said.some((q) => q.text === L.horn.name.toUpperCase())).toBe(true);
    for (let i = 20; i < 24; i++) s.find(`rustwater-${i}`); expect(s.g.save.d.tally.roof).toBe(2); expect(page()).toMatchObject({ found: 24, total: 24 }); expect(page().prizes.every((p) => p.won)).toBe(true); expect(s.said.some((q) => q.text === L.big.name.toUpperCase())).toBe(true);
    expect(H.use('rustwater', 'big')).toBe(true); expect(s.g.save.d.tally.roof).toBe(0); expect(H.use('rustwater', 'big')).toBe(true); expect(s.g.save.d.tally.roof).toBe(2); expect(H.use('rustwater', 'paint')).toBe(true); expect(s.g.save.d.paint[s.g.save.d.car].a).toBe(L.paint.a); expect(page().prizes[0].on).toBe(true);
  });
  test('an older save has its prizes at once, and the page counts what is missing by kind', () => {
    const s = setup([...gates(12, 'redrock'), { id: 'x', kind: 'gate', pos: at(0, 400), district: 'redrock', secret: true } as Collectible, { id: 'y', kind: 'jump', pos: at(0, 500), district: 'redrock' }]); s.g.save.d.found = Array.from({ length: 10 }, (_, i) => `redrock-${i}`);
    const p = s.c.hunt.book().find((q) => q.id === 'redrock')!; expect(p.prizes[0].won).toBe(true); expect(p.left).toEqual({ billboard: 0, gate: 2, jump: 1, secret: 1 }); expect(s.c.hunt.next('redrock', at(0, 480))!.id).toBe('y');
  });
  test('a won horn answers instead of the ordinary one', () => { const s = setup(gates(1, 'candy')); s.g.save.d.tally.horn = 4; s.g.events.emit('honk', { v: s.me }); for (let i = 0; i < 60; i++) s.c.step(); expect(s.sounds.filter((q) => q === 'musicbox').length).toBe(LOOT.candy.horn.tune.length); });
  test('no two prizes are the same, and none of the paints is on sale', () => {
    const P = DISTRICTS.map((d) => LOOT[d]); for (const k of ['paint', 'horn', 'big'] as const) expect(new Set(P.map((l) => l[k].name)).size).toBe(4); for (const l of P) { expect(PAINTS.some((q) => q.hex === l.paint.a)).toBe(false); expect(l.paint.a).toMatch(/^#[0-9a-f]{6}$/); }
  });
});
