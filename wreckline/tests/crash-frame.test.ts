/** The picture of a crash: everything that matters is on the screen, clear of the bill and the buttons, from as near as possible. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Dots, fit, place, SAFE, seat, type Rig } from '../src/modes/crash/frame';
import { Rng } from '../src/core/rng';

const FOV = 52, TAN = Math.tan((FOV * Math.PI) / 360), ASPECT = 844 / 390, rng = new Rng(3), cam = new THREE.PerspectiveCamera(FOV, ASPECT, 0.1, 2000), v = new THREE.Vector3();
/** What the real camera makes of it. */
function shoot(o: { x: number; y: number; z: number }, yaw: number, pitch: number, q: Rig): (x: number, y: number, z: number) => THREE.Vector3 {
  const p = place(o, yaw, pitch, q, { x: 0, y: 0, z: 0 }), c = Math.cos(pitch); cam.position.set(p.x, p.y, p.z); cam.lookAt(p.x - Math.sin(yaw) * c, p.y - Math.sin(pitch), p.z - Math.cos(yaw) * c); cam.updateMatrixWorld(true); return (x, y, z) => v.set(x, y, z).project(cam);
}
describe('fit', () => {
  test('every dot lies in the free part of the screen, and one of them touches its edge; none is in the lens', () => {
    for (let n = 0; n < 200; n++) {
      const o = { x: rng.range(-500, 500), y: rng.range(0, 30), z: rng.range(-500, 500) }, D = new Dots(), yaw = rng.range(-3, 3), pitch = rng.range(0.15, 1.2), q: Rig = { r: 0, u: 0, d: 0 }, k = Math.floor(rng.range(1, 13)); for (let i = 0; i < k; i++) D.add(o, o.x + rng.range(-28, 28), o.y + rng.range(-1, 14), o.z + rng.range(-28, 28));
      fit(o, D, yaw, pitch, TAN, ASPECT, 4, 400, q); const at = shoot(o, yaw, pitch, q); let edge = 0; for (let i = -1; i < D.n; i++) { const s = i < 0 ? at(o.x, o.y, o.z) : at(D.x[i], D.y[i], D.z[i]); expect(Math.abs(s.x)).toBeLessThan(SAFE.side + 0.01); expect(s.y).toBeLessThan(SAFE.top + 0.01); expect(s.y).toBeGreaterThan(SAFE.low - 0.01); edge = Math.max(edge, Math.abs(s.x) / SAFE.side, s.y / SAFE.top, s.y / SAFE.low); }
      const near = Math.min(...Array.from({ length: D.n }, (_, i) => v.set(D.x[i], D.y[i], D.z[i]).applyMatrix4(cam.matrixWorldInverse).z * -1)); expect(near).toBeGreaterThan(3.9); if (q.d > 5.01 && near > 5.01) expect(edge).toBeGreaterThan(0.985);
    }
  });
  test('too much for one picture: the wreck itself is still in it', () => {
    for (let n = 0; n < 60; n++) { const o = { x: 5, y: 1, z: -9 }, D = new Dots(), yaw = rng.range(-3, 3), q: Rig = { r: 0, u: 0, d: 0 }; for (let i = 0; i < 5; i++) D.add(o, rng.range(-300, 300), 1, rng.range(-300, 300)); fit(o, D, yaw, 0.5, TAN, ASPECT, 8, 50, q); expect(q.d).toBeLessThanOrEqual(50); const s = shoot(o, yaw, 0.5, q)(o.x, o.y, o.z); expect(Math.abs(s.x)).toBeLessThan(SAFE.side + 0.01); expect(s.y).toBeLessThan(SAFE.top + 0.01); expect(s.y).toBeGreaterThan(SAFE.low - 0.01); }
  });
  test('a fading dot lets the picture close bit by bit', () => { const o = { x: 0, y: 0, z: 0 }, q: Rig = { r: 0, u: 0, d: 0 }; let was = 1e9; for (let w = 1; w >= 0; w -= 0.05) { const D = new Dots(); D.add(o, 30, 0, -10, w); fit(o, D, 0.4, 0.5, TAN, ASPECT, 5, 80, q); expect(q.d).toBeLessThanOrEqual(was); if (was < 1e8) expect(was - q.d).toBeLessThan(3); was = q.d; } expect(was).toBeLessThan(5.3); });
  test('seat brings a wreck back that ran out of the picture', () => { const o = { x: 0, y: 0, z: 0 }, q: Rig = { r: 40, u: -30, d: 20 }; seat(q, TAN, ASPECT, 0.84, -0.84, 0.42); const s = shoot(o, 1, 0.4, q)(0, 0, 0); expect(Math.abs(s.x)).toBeLessThan(0.86); expect(Math.abs(s.y)).toBeLessThan(0.86); });
});
