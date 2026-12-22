import { expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { initRapier, Physics } from '../src/physics/physics';
import { Layer } from '../src/core/contracts';

test('contacts report the closing speed from before the step, normal from b into a', async () => {
  await initRapier();
  const p = new Physics(new Events()), R = p.R;
  const g = p.world.createCollider(R.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0)); p.tag(g, { kind: 'world', surface: 'asphalt' });
  const b = p.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 5, 0));
  const c = p.world.createCollider(R.ColliderDesc.cuboid(0.5, 0.5, 0.5).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), b); p.tag(c, { kind: 'debris', index: 0, instigator: 1, until: 9 });
  const hits: { speed: number; ny: number; aKind: string }[] = [];
  p.onContact((k) => hits.push({ speed: k.speed, ny: k.normal.y, aKind: k.a.kind }));
  for (let i = 0; i < 120; i++) p.step(1 / 60);
  expect(hits.length).toBeGreaterThan(0);
  const expected = Math.sqrt(2 * p.gravity * 4.5);
  expect(Math.abs(hits[0].speed - expected)).toBeLessThan(1.2);
  expect(hits[0].aKind === 'debris' ? hits[0].ny : -hits[0].ny).toBeGreaterThan(0.9);
  const r = p.ray({ x: 10, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 20, Layer.ALL)!;
  expect(r.dist).toBeCloseTo(5, 2); expect(r.normal.y).toBeCloseTo(1, 3); expect(r.ref?.kind).toBe('world');
});

test('contacts against triangle meshes are reported too, whichever side was made first', async () => {
  await initRapier();
  for (const meshFirst of [true, false]) {
    const p = new Physics(new Events()), R = p.R; const floor = () => { const c = p.world.createCollider(R.ColliderDesc.trimesh(new Float32Array([-20, 0, -20, 20, 0, -20, 20, 0, 20, -20, 0, 20]), new Uint32Array([0, 2, 1, 0, 3, 2]))); p.tag(c, { kind: 'world', surface: 'asphalt' }); };
    if (meshFirst) floor();
    const b = p.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(3, 4, 2)), c = p.world.createCollider(R.ColliderDesc.cuboid(0.5, 0.5, 0.5).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), b); p.tag(c, { kind: 'debris', index: 0, instigator: 1, until: 9 });
    if (!meshFirst) floor();
    const hits: { speed: number; ny: number; x: number; y: number; z: number }[] = []; p.onContact((k) => hits.push({ speed: k.speed, ny: k.a.kind === 'debris' ? k.normal.y : -k.normal.y, ...k.point }));
    for (let i = 0; i < 90; i++) p.step(1 / 60);
    expect(hits.length).toBeGreaterThan(0); expect(hits[0].speed).toBeGreaterThan(9); expect(hits[0].ny).toBeGreaterThan(0.9); expect(Math.abs(hits[0].x - 3)).toBeLessThan(0.6); expect(Math.abs(hits[0].y)).toBeLessThan(0.3); expect(Math.abs(hits[0].z - 2)).toBeLessThan(0.6);
  }
});
