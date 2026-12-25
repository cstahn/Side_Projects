import { describe, expect, test, vi } from 'vitest';
import { DT, fakeGame } from './tasks-fake';
import { Collect, SET_EVERY, type Collectible, type CollectKind } from '../src/tasks/collect';
import { createTasks } from '../src/tasks/tasks';
vi.setConfig({ testTimeout: 60000 }); // the build machine is often busy

const at = (x: number, z: number) => ({ x, y: 0, z });
function setup(items: Collectible[]) {
  const f = fakeGame(), c = new Collect(f.g); c.register(items); const v = f.me; Object.assign(v.pos, at(0, 100)); Object.assign(v.vel, at(0, -30));
  /** Drive in a straight line from a to b. */
  const go = (ax: number, az: number, bx: number, bz: number, n = 40) => { f.g.events.emit('playerReset', { instant: true }); for (let i = 0; i <= n; i++) { v.pos.x = ax + ((bx - ax) * i) / n; v.pos.z = az + ((bz - az) * i) / n; c.step(); (f.g.time as any).now += DT; } (f.g.time as any).now += 5; };
  const smash = (type: string, x: number, z: number, by = 1) => { f.g.events.emit('smash', { type, value: 200, force: 1, pos: at(x, z), vel: at(0, 0), material: 'metal', big: false, instigator: by }); (f.g.time as any).now += 5; };
  const jump = (x: number, z: number, air: number, vx = 0, vz = -30) => { v.vel.x = vx; v.vel.z = vz; v.airTime = 0.22; v.pos.x = x + vx * 0.27; v.pos.z = z + vz * 0.27; f.g.events.emit('jumpStart', { v }); f.g.events.emit('land', { v, airTime: air, height: 3, impact: 5, spin: 0, clean: true }); (f.g.time as any).now += 5; };
  return { ...f, c, go, smash, jump };
}
const many = (kind: CollectKind, n: number, x0 = 0): Collectible[] => Array.from({ length: n }, (_, i) => ({ id: `${kind}-${i}`, kind, pos: at(x0 + i * 38, 0) }));

describe('collectibles', () => {
  test('a billboard counts when the player smashes it, once', () => {
    const s = setup(many('billboard', 3)); s.smash('billboard_small', 41, 2); expect(s.c.found('billboard-1')).toBe(true); expect(s.c.counts.billboard).toEqual({ found: 1, total: 3 }); expect(s.g.save.d.found).toEqual(['billboard-1']); expect(s.toasts[0].text).toBe('GLASSHOUSE 1 OF 3');
    s.smash('billboard_small', 41, 2); expect(s.g.save.d.found.length).toBe(1); expect(s.toasts.length).toBe(1); s.smash('billboard_small', 0, 0, 104); s.smash('lamp', 0, 0); s.smash('billboard_small', 20, 20); expect(s.c.counts.billboard.found).toBe(1);
  });
  test('a gate counts when driven through, either way, not past it', () => {
    const g: Collectible = { id: 'g1', kind: 'gate', pos: at(0, 0), heading: Math.PI / 2, width: 6 }, s = setup([g]); // faces -X, so the opening runs along Z
    s.go(20, 9, -20, 9); expect(s.c.found('g1')).toBe(false); s.go(0, -20, 0, 20); expect(s.c.found('g1')).toBe(false); s.go(-20, 2, 20, 1); expect(s.c.found('g1')).toBe(true); expect(s.actions[0]).toMatchObject({ kind: 'gate' }); expect(s.actions[0].points).toBe(400);
    s.go(20, 2, -20, 1); expect(s.actions[1].points).toBe(160); // again: a little
  });
  test('a teleport through a gate is not driving through it', () => { const s = setup([{ id: 'g', kind: 'gate', pos: at(0, 0), heading: 0, width: 8 }]); s.go(0, 30, 0, -30, 1); expect(s.c.found('g')).toBe(false); });
  test('smashing the fence of a gate counts too', () => { const s = setup([{ id: 'g', kind: 'gate', pos: at(0, 0) }]); s.smash('fence_chain', 1, 1); expect(s.c.found('g')).toBe(true); });
  test('a big jump needs the right ramp, the right way and enough air', () => {
    const s = setup([{ id: 'j', kind: 'jump', pos: at(0, 0), heading: 0, name: 'Quarry Leap' }]);
    s.jump(0, 0, 0.5); expect(s.c.found('j')).toBe(false); s.jump(60, 0, 2); expect(s.c.found('j')).toBe(false); s.jump(0, 0, 2, 0, 30); expect(s.c.found('j')).toBe(false); s.jump(2, 1, 1.4); expect(s.c.found('j')).toBe(true); expect(s.actions[0].label).toBe('QUARRY LEAP');
  });
  test('set bonuses: every ten, all of a kind, a whole district', () => {
    const s = setup([...many('billboard', 12), { id: 'far', kind: 'gate', pos: at(700, 0) }, { id: 'far2', kind: 'gate', pos: at(760, 0) }]); let last = s.g.save.d.scrap; const pay: number[] = [];
    for (let i = 0; i < 12; i++) { const l = s.g.save.d.level; s.smash('billboard_small', i * 38, 0); const gift = s.g.save.d.level > l ? 1e6 : 0; pay.push(s.g.save.d.scrap - last + gift); last = s.g.save.d.scrap; }
    expect(pay[1] % 1e6 < pay[SET_EVERY.billboard - 1]).toBe(true); expect(s.toasts.some((x) => /^10 billboards: \+\d+ scrap$/.test(x.sub ?? ''))).toBe(true); /* the tenth find also wins a paint, and the call-out belongs to that */ expect(s.said.some((x) => /EVERY BILLBOARD|DISTRICT/.test(x.text))).toBe(true); expect(s.c.byDistrict('glasshouse')).toEqual({ found: 11, total: 11 }); expect(s.c.byDistrict('candy')).toEqual({ found: 1, total: 3 });
    s.smash('gate', 700, 0); s.smash('gate', 760, 0); expect(s.c.counts.all).toEqual({ found: 14, total: 14 });
  });
  test('a wiped save is noticed, unknown ids in it do no harm', () => { const s = setup(many('gate', 2)); s.smash('gate', 0, 0); s.g.save.d.found.length = 0; expect(s.c.found('gate-0')).toBe(false); s.g.save.d.found.push('from-an-old-version'); expect(s.c.found('gate-1')).toBe(false); expect(s.c.counts.gate).toEqual({ found: 0, total: 2 }); });
  test('nearest: ahead only, not found yet, right kind', () => { const s = setup([...many('jump', 2, 100), { id: 'b', kind: 'billboard', pos: at(-50, 0) }]); expect(s.c.nearest(at(0, 0), { dir: at(1, 0) })?.id).toBe('jump-0'); expect(s.c.nearest(at(0, 0), { kind: 'billboard', dir: at(1, 0) })).toBeNull(); expect(s.c.nearest(at(0, 0))?.id).toBe('b'); });
  test('the world hands its list over by itself, and Showtime uses it', () => {
    const f = fakeGame(), t = createTasks(f.g); (f.g.world as any).data = { collectibles: [{ id: 'j', kind: 'jump', pos: { x: f.me.pos.x, y: 0, z: f.me.pos.z - 150 }, heading: 0, name: 'Rooftop Exit' }] }; t.enabled = false; (f.g.traffic as any).count = 0; t.fixedUpdate!(DT); expect(t.collect.counts.jump.total).toBe(1);
    let n = 0; for (let i = 0; i < 12 && !n; i++) { t.offer('showtime'); if (t.current?.hint.includes('Rooftop Exit')) n++; else t.cancel(); } expect(n).toBe(1);
    const v = f.me, x = v.pos.x; v.pos.z -= 157; v.airTime = 0.22; f.g.events.emit('jumpStart', { v }); f.g.events.emit('land', { v, airTime: 1.8, height: 4, impact: 4, spin: 0, clean: true }); let won: boolean | null = null; f.g.events.on('taskEnd', (e) => { won = e.won; }); t.fixedUpdate!(DT); expect(won).toBe(true); expect(v.pos.x).toBe(x);
  });
});
