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

test('skipping the soft-body search leaves nothing behind when bodies and colliders are removed', async () => {
  await initRapier(); const p = new Physics(new Events()), R = p.R, w = p.world, made = () => [w.bodies.len(), w.colliders.len(), w.bodies.getAll().length, w.colliders.getAll().length, w.impulseJoints.len()];
  w.createCollider(R.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0)); const start = made();
  for (let round = 0; round < 5; round++) {
    const list = Array.from({ length: 12 }, (_, i) => { const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(i * 2, 2, 0)); w.createCollider(R.ColliderDesc.ball(0.5), b); const extra = w.createCollider(R.ColliderDesc.ball(0.2), b); if (i % 2) w.removeCollider(extra, true); return b; });
    w.createImpulseJoint(R.JointData.rope(3, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), list[0], list[1], true);
    for (let i = 0; i < 20; i++) p.step(1 / 60); for (const b of list) w.removeRigidBody(b); p.step(1 / 60);
    expect(made()).toEqual(start);
  }
});
