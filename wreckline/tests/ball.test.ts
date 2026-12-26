/** GUTTER BALL (src/weapons/ball.ts): real physics, real cars on a flat road; houses in the yard of the houses tests. */
import { describe, expect, test } from 'vitest';
import { PLAYER, type Vehicle } from '../src/core/types';
import { BALL, BALL_TAPE, GutterBall, shape } from '../src/weapons/ball';
import { census, DT, flat, rig, type Rig } from './powerups-rig';
import { build, yard } from './houses-kit';

interface Lane extends Rig { ball: GutterBall; run(s: number, each?: () => boolean | void): void }
async function lane(speed = 40): Promise<Lane> {
  const r = (await rig()) as Lane; r.ball = new GutterBall(r.g); r.run = (s, each) => { for (let i = 0; i < Math.round(s / DT); i++) { r.step(); r.ball.step(DT); r.ball.draw(DT, 1); if (each?.() === true) return; } };
  r.v.place(r.me, { x: 0, y: 0, z: 300 }, 0, speed, true); r.cruise(r.me, speed); r.run(0.1); return r;
}
const at = (r: Lane) => r.ball.balls[0]?.body.translation();

describe('the ball', () => {
  test('drops five metres ahead and rolls 22 m/s faster than the car, never more than 95', async () => {
    const r = await lane(40), z = r.me.pos.z; expect(r.ball.fire(r.me, null)).toBe(true); expect(z - at(r).z).toBeGreaterThan(4.5); expect(z - at(r).z).toBeLessThan(6); r.run(0.6); const b = r.ball.balls[0]; expect(Math.hypot(b.v.x, b.v.z)).toBeGreaterThan(r.me.speed + 18); expect(Math.hypot(b.v.x, b.v.z)).toBeLessThan(r.me.speed + 24); expect(at(r).y).toBeLessThan(1.6);
    r.run(1); expect(at(r).y).toBeCloseTo(BALL.r, 1); expect(r.me.pos.z - at(r).z).toBeGreaterThan(28); r.ball.reset(); r.me.body.setLinvel({ x: 0, y: 0, z: -88 }, true); r.run(DT); r.ball.fire(r.me, null); expect(Math.hypot(r.ball.balls[0].v.x, r.ball.balls[0].v.z)).toBeLessThanOrEqual(BALL.max);
  });
  test('knocks down five of six cars that stand in a lane, throws them out of it, says SPARE and STRIKE', async () => {
    let six = 0; for (const [off, gap] of [[0.2, 9], [-0.5, 12], [0.9, 16], [-1.1, 8]]) {
      const r = await lane(35), pins = [0, 1, 2, 3, 4, 5].map((i) => r.car(['sedan', 'hatch', 'van'][i % 3], 'traffic', off + (i % 2 ? 0.25 : -0.25), 250 - i * gap)); r.ball.fire(r.me, { pos: pins[0].pos, v: pins[0] }); r.g.events.emit('shot', { v: r.me, id: 'ball', pos: r.me.pos, dir: r.me.fwd }); r.run(2.6); const down = pins.filter((p) => p.wrecked); expect(down.length).toBeGreaterThanOrEqual(5); if (down.length === 6) six++;
      for (const p of down) { expect(p.instigator).toBe(PLAYER); expect(Math.abs(p.pos.x)).toBeGreaterThan(1.9); } expect(down.filter((p) => Math.abs(p.pos.x) > 3).length).toBeGreaterThanOrEqual(down.length - 1); expect(r.of('wreck').some((w) => w.cause === 'weapon')).toBe(true); expect(r.calls).toContain('say SPARE'); if (r.ball.balls[0]?.pins === 6 || down.length === 6) expect(r.calls.filter((c) => c === 'say SPARE').length).toBe(1);
    } expect(six).toBeGreaterThan(0);
  });
  test('never touches its owner: speed, health and heading are the same with a ball rolling right through the car', async () => {
    const r = await lane(40); r.ball.fire(r.me, null); const b = r.ball.balls[0]; b.body.setTranslation({ x: r.me.pos.x, y: 1, z: r.me.pos.z + 6 }, true); b.body.setLinvel({ x: 0, y: 0, z: -80 }, true); b.t = 0.4; let near = 99; r.run(0.4, () => { near = Math.min(near, Math.hypot(b.now.x - r.me.pos.x, b.now.z - r.me.pos.z)); });
    expect(near).toBeLessThan(1); expect(r.me.health).toBe(1); expect(r.me.speed).toBeGreaterThan(39); expect(Math.abs(r.me.fwd.x)).toBeLessThan(0.01); expect(r.of('impact').length).toBe(0); expect(r.me.wrecked).toBe(false);
  });
  test('follows a mark that stands a lane further over, but it is no missile', async () => {
    const r = await lane(30), a = r.car('sedan', 'traffic', 3.4, 215); r.ball.fire(r.me, { pos: a.pos, v: a }); r.run(2); expect(a.wrecked).toBe(true);
    const q = await lane(30), b = q.car('sedan', 'traffic', 16, 255); q.ball.fire(q.me, { pos: b.pos, v: b }); let most = 0; q.run(1.5, () => { const w = q.ball.balls[0]; if (w) most = Math.max(most, Math.abs(w.v.x)); }); expect(b.wrecked).toBe(false); expect(most).toBeLessThan((BALL.lean + 0.5) * 1.5);
  });
  test('thrown a little to the side it still finds the racer far ahead who drives on', async () => {
    for (const [side, far, fast] of [[-0.07, 80, 40], [0.09, 60, 30], [0.05, 95, 50]]) { const r = await lane(50); r.v.place(r.me, { x: 0, y: 0, z: 380 }, side, 50, true); const o = r.car('rivet', 'rival', -1, 380 - far, 0, fast); r.cruise(o, fast); r.run(DT); r.ball.fire(r.me, { pos: o.pos, v: o }); let near = 99; r.run(4.6, () => { const b = r.ball.balls[0]; if (b) near = Math.min(near, Math.hypot(b.now.x - o.pos.x, b.now.z - o.pos.z)); }); expect(near, `${side} ${far} ${fast}`).toBeLessThan(3.4); expect(o.health).toBeLessThan(0.9); }
  });
  test('a rival is thrown and loses a quarter, four balls are the end', async () => {
    const r = await lane(30), v = r.car('rivet', 'rival', 0.4, 240); r.ball.fire(r.me, { pos: v.pos, v }); r.run(1.6); expect(v.wrecked).toBe(false); expect(v.health).toBeCloseTo(0.75, 1); expect(Math.abs(v.pos.x)).toBeGreaterThan(2);
    for (let i = 0; i < 3; i++) { const b = (r.ball as any); r.ball.reset(); r.v.place(r.me, { x: 0, y: 0, z: 300 }, 0, 30, true); v.body.setTranslation({ x: 0.4, y: 0.4, z: 240 }, true); v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); r.run(DT * 2); b.fire(r.me, { pos: v.pos, v }); r.run(1.6); } expect(v.wrecked).toBe(true); expect(r.of('wreck').at(-1)!.cause).toBe('weapon');
  });
  test('cracks at a wall and is gone four seconds later, glides along one it only grazes', async () => {
    const r = await lane(30); r.wall(0, 200, 20, 1); r.ball.fire(r.me, null); let far = 999, cracked = 0; r.run(6, () => { const p = at(r), b = r.ball.balls[0]; if (p) far = Math.min(far, p.z); if (b?.done >= 0) { cracked++; r.ball.draw(DT, 1); const H = (r.ball as any).halves.filter((m: any) => m.visible); if (H.length) { expect(b.mesh.visible).toBe(false); expect(H.length).toBe(2); for (const m of H) if (b.t - b.done < BALL.sink) expect(m.position.y).toBeGreaterThan(BALL.r * 0.9); } } r.me.body.setTranslation({ x: 0, y: 0.3, z: 290 }, true); }); expect(cracked / 60).toBeGreaterThan(3); expect(far).toBeGreaterThan(201); expect(r.ball.balls.length).toBe(0); expect(r.sounds.filter((s) => s === 'ball_hit').length).toBeGreaterThan(1);
    const q = await lane(30); q.wall(3.6, 180, 1, 90); q.ball.fire(q.me, null); q.ball.balls[0].body.setLinvel({ x: 5, y: -1, z: -60 }, true); q.run(1.6); expect(q.ball.balls[0].done).toBe(-1); expect(at(q).x).toBeLessThan(2.6); expect(at(q).z).toBeLessThan(210);
  });
  test('thrown with the nose at the wall it does not appear behind it', async () => { const r = await lane(0); r.v.place(r.me, { x: 0, y: 0, z: 100 }, 0, 0, true); r.auto.clear(); r.wall(0, 96.4, 20, 1); r.run(0.1); r.ball.fire(r.me, null); let far = 999; r.run(1.5, () => { const p = at(r); if (p) far = Math.min(far, p.z); }); expect(far).toBeGreaterThan(97.4); });
  test('mows down what stands in the street', async () => { const r = await lane(30); r.ball.fire(r.me, null); r.run(1); expect(r.smashed.length).toBeGreaterThan(20); expect(r.smashed.every((s) => s.by === PLAYER)).toBe(true); });
});

describe('its end', () => {
  test('gone after five seconds, and nothing is left behind', async () => { const r = await lane(25); const was = census(r); r.ball.fire(r.me, null); r.run(4.9); expect(r.ball.balls.length).toBe(1); r.run(0.15); expect(r.ball.balls.length).toBe(0); expect(census(r)).toEqual(was); expect((r.ball as any).root.children.filter((m: any) => m.visible).length).toBe(0); });
  test('gone after every end of a run, also one that comes from inside the physics, and after a restart', async () => {
    const r = await lane(25), was = census(r); r.ball.fire(r.me, null); r.run(0.3); r.g.events.emit('runEnd', { mode: 'race' }); r.ball.draw(DT, 1); expect(r.ball.balls.length).toBe(0); expect(census(r)).toEqual(was);
    r.ball.fire(r.me, null); let once = false; r.g.physics.onContact(() => { if (!once) { once = true; r.g.events.emit('runEnd', { mode: 'race' }); } }); r.run(1); expect(once).toBe(true); expect(r.ball.balls.length).toBe(0); r.ball.fire(r.me, null); r.ball.reset(); expect(census(r)).toEqual(was);
  });
  test('two at a time at most', async () => { const r = await lane(25); for (let i = 0; i < 5; i++) { r.ball.fire(r.me, null); r.run(0.2); } expect(r.ball.balls.length).toBe(BALL.most); expect((r.ball as any).root.children.length, 'each of them with its two halves, made at the start').toBe(BALL.most * 3); });
  test('a wreck throws nothing', async () => { const r = await lane(25); r.v.wreck(r.me, 0, 'wall', 1); expect(r.ball.fire(r.me, null)).toBe(false); });
});

describe('houses', () => {
  const at60 = async (kind: 'cabin' | 'diner') => { const L = await yard(), g = L.g as any; g.world.nearestLane = () => null; g.score = { action() {} }; g.ui = { callout() {} }; const H = build(L, kind), ball = new GutterBall(g), v: Vehicle = L.car; const run = (s: number) => L.run(s, () => { ball.step(DT); }); L.vs.place(v, { x: 1.2, y: 0, z: -34 }, Math.PI, 38, true); L.run(0.05); ball.fire(v, null); const b = ball.balls[0]; let far = -99; L.run(1.6, () => { ball.step(DT); far = Math.max(far, b.now.z); }); return { L, H, ball, b, v, run, far }; };
  test('one blow with all its speed, then it stops', async () => { const { L, H, b, ball, far } = await at60('diner'); expect(H.info.stage).toBeGreaterThan(0); expect(L.said.filter((s) => s.k === 'houseHit').length).toBeGreaterThan(0); expect(L.said.filter((s) => s.k === 'houseHit').every((s) => s.e.by === PLAYER)).toBe(true); expect(b.done).toBeGreaterThan(0); expect(far).toBeLessThan(H.info.hz + 1); L.run(3, () => { ball.step(DT); }); expect(ball.balls.length).toBe(0); });
  test('a small one comes down at the second ball at the latest', async () => { const { L, H, ball, v } = await at60('diner'); if (H.info.stage < 2) { L.vs.place(v, { x: 1.2, y: 0, z: -34 }, Math.PI, 38, true); L.run(0.05); ball.fire(v, null); L.run(2, () => { ball.step(DT); }); } expect(H.info.stage).toBeGreaterThan(1); });
});

describe('shape and tape', () => {
  test('about a thousand triangles, a radius of one, in the format of the game', () => { const g = shape(), p = g.attributes.position; expect(g.index!.count / 3).toBeLessThan(1250); let bytes = g.index!.count * 2; for (const k in g.attributes) bytes += g.attributes[k].array.byteLength; expect(bytes / 1024).toBeLessThan(48); for (const k of ['normal', 'aCol', 'aMat', 'uv', 'aCol2']) expect(g.attributes[k].count).toBe(p.count); let far = 0; for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); expect(far).toBeCloseTo(1.006, 2); });
  test('what was noted is shown again, and afterwards the real one is back', async () => {
    const r = await lane(30), F = new Float32Array(BALL_TAPE * BALL.most * 2); r.ball.fire(r.me, null); r.run(0.5); r.ball.note(F, 0); r.run(DT * 2); r.ball.note(F, BALL_TAPE * BALL.most); const z = r.ball.balls[0].now.z, seen = () => (r.ball as any).root.children.filter((m: any) => m.visible); r.ball.show(F, 0, BALL_TAPE * BALL.most, 1); const g = seen(); expect(g.length).toBe(1); expect(g[0].position.z).toBeCloseTo(z, 3); expect(g[0].scale.x).toBeCloseTo(BALL.r, 3);
    r.ball.show(null); r.ball.draw(DT, 1); expect(seen().length).toBe(1); expect(seen()[0]).toBe(r.ball.balls[0].mesh); r.ball.reset(); r.ball.note(F, 0); r.ball.show(F, 0, 0, 0); expect(seen().length).toBe(0); r.ball.show(null);
  });
});
void flat;
