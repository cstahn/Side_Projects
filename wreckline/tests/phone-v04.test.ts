/** The phone round of v0.4 (docs/ARCHITECTURE-v0.4.md, Phone): what was made cheaper must still give the same answers, and a rocket finds a house one can look through. */
import { beforeAll, describe, expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { initRapier, Physics } from '../src/physics/physics';
import { full, type Full } from './full-kit';

describe('one ray, asked without ten objects', () => {
  test('gives what Rapier itself says, and looks through what has just been switched off', async () => {
    await initRapier(); const ph = new Physics(new Events()), R = ph.R, w = ph.world, rng = new Rng(4), cols = Array.from({ length: 500 }, (_, i) => { const c = w.createCollider(R.ColliderDesc.cuboid(0.5 + rng.next(), 1 + rng.next() * 3, 0.5 + rng.next()).setTranslation(rng.range(-60, 60), 1, rng.range(-60, 60)).setCollisionGroups(ph.groups(1 << (i % 4), 0xffff))); ph.tag(c, { kind: 'world', surface: 'wall' }); return c; }), car = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 1, 0)); w.createCollider(R.ColliderDesc.cuboid(1, 1, 2), car); w.step(); let hits = 0;
    const same = (o: { x: number; y: number; z: number }, d: typeof o, len: number, f: number, off?: (c: (typeof cols)[0]) => boolean): void => { const a = ph.ray(o, d, len, f, car), b = w.castRayAndGetNormal(new R.Ray(o, d), len, true, undefined, ph.groups(0xffff, f), undefined, car, off); if (b) hits++; expect(!!a).toBe(!!b); if (a && b) { expect(a.dist).toBe(b.timeOfImpact); expect([a.normal.x, a.normal.y, a.normal.z]).toEqual([b.normal.x, b.normal.y, b.normal.z]); expect(a.ref).toBe(ph.ref(b.collider.handle)); expect(a.point.x).toBeCloseTo(o.x + d.x * b.timeOfImpact, 6); } };
    const some = (off?: (c: (typeof cols)[0]) => boolean): void => { for (let i = 0; i < 400; i++) { const a = rng.range(0, 6.28), down = i % 3 === 0; same({ x: rng.range(-60, 60), y: rng.range(0.5, 6), z: rng.range(-60, 60) }, down ? { x: 0, y: -1, z: 0 } : { x: Math.sin(a), y: 0, z: Math.cos(a) }, down ? 5 : 70, i % 2 ? 0xffff : 3, off); } };
    some(); expect(hits).toBeGreaterThan(150); for (let i = 0; i < cols.length; i += 2) cols[i].setEnabled(false); some((c) => c.isEnabled()); // no step in between: they are still in the search tree
  });
});

describe('rockets and houses one can look through', () => {
  let r: Full; beforeAll(async () => { r = await full(5); r.g.save.d.level = 25; }, 300_000);
  test('a petrol station or a car wash that is the mark comes down, from both sides, although there is nothing but air in the middle', () => {
    const g = r.g as any, me = g.vehicles.player, W = r.w as any, bad: string[] = []; let n = 0; const L = g.houses.all.filter((h: any) => h.info.kind === 'petrol'), wash = g.houses.all.filter((h: any) => h.info.kind === 'carwash').slice(0, 3); expect(L.length).toBeGreaterThan(1);
    for (const h of [...L, ...wash]) for (const side of [0, 1]) {
      r.start('roam', 'free'); g.traffic.setEnabled?.(false); r.secs(0.1); const c = h.info.pos, d = 38; let at: number[] | null = null;
      for (let k = 0; k < 24 && !at; k++) { const a = h.info.heading + Math.PI * (1 - side) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, y = g.world.groundY(x, z); if (Math.abs(y - c.y) > 2.5) continue; const l = Math.hypot(x - c.x, z - c.z), q = g.physics.ray({ x, y: y + 2, z }, { x: (c.x - x) / l, y: 0, z: (c.z - z) / l }, l, 0xffff, me.body); if (!q || q.dist > l - Math.hypot(h.info.hx, h.info.hz) - 1.5) at = [x, y, z]; }
      if (!at) continue; n++; g.vehicles.place(me, { x: at[0], y: at[1] + 0.1, z: at[2] }, Math.atan2(at[0] - c.x, at[2] - c.z), 0, true); r.drive(() => Object.assign(r.input.drive, { steer: 0, throttle: 0, brake: 1 })); r.secs(0.3);
      let shots = 0; for (; shots < 3 && h.info.stage < 2; shots++) { W.reload(me); W.rockets.fire(me, { pos: { x: c.x, y: c.y + 1.8, z: c.z }, house: h.info.id }); r.secs(1.5); } if (h.info.stage < 2) bad.push(`${h.info.name} from side ${side}`);
    }
    r.drive(null); expect(n).toBeGreaterThan(6); expect(bad).toEqual([]);
  }, 300_000);
});
