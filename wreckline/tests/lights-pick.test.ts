import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Pick } from '../src/render/glow';

/** Which of the island's lights are drawn: never fewer than the camera or the wet road can show. */
describe('lights in sight', () => {
  const N = 3000, A = new Float32Array(N * 4), B = new Float32Array(N * 4), a = new Float32Array(N * 4), b = new Float32Array(N * 4); let s = 7; const r = (): number => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { A.set([r() * 2200 - 1100, r() * 40, r() * 2200 - 1100, 2], i * 4); B.set([1, 1, 1, i], i * 4); }
  const cam = new THREE.PerspectiveCamera(64, 2.16, 0.15, 1800), glass = new THREE.PerspectiveCamera(), look = (x: number, y: number, z: number, tx: number, ty: number, tz: number): void => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); glass.projectionMatrix.copy(cam.projectionMatrix); glass.position.set(x, -y, z); glass.up.set(0, 1, 0); glass.lookAt(tx, -ty, tz); glass.updateMatrixWorld(true); };
  const shown = (c: THREE.Camera, reach: number): number[] => { const M = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), F = new THREE.Frustum().setFromProjectionMatrix(M), v = new THREE.Vector3(), V = new THREE.Vector3(), out: number[] = []; for (let i = 0; i < N; i++) { v.set(A[i * 4], A[i * 4 + 1], A[i * 4 + 2]); if (F.containsPoint(v) && -V.copy(v).applyMatrix4(c.matrixWorldInverse).z < reach) out.push(i); } return out; };
  it('has every light the camera and the mirror can see, also after a small move without a new choice', () => {
    const p = new Pick(); let kept = 0, all = 0; for (let k = 0; k < 60; k++) { const x = r() * 1200 - 600, y = 1 + r() * (k % 3 ? 4 : 55), z = r() * 1200 - 600, h = r() * 6.28, d = k % 3 ? -0.1 : -0.9; look(x, y, z, x + Math.sin(h) * 10, y + d * 10, z + Math.cos(h) * 10); p.stale = true; const n = p.run(cam, 0, A, B, N, a, b, 520), has = new Set(Array.from({ length: n }, (_, i) => b[i * 4 + 3])); kept += n; all += N;
      const miss = (): number => [...shown(cam, 520), ...shown(glass, 520)].filter((i) => !has.has(i)).length; expect(miss()).toBe(0); look(x + 3, y, z - 3, x + 3 + Math.sin(h + 0.03) * 10, y + d * 10, z - 3 + Math.cos(h + 0.03) * 10); expect(p.run(cam, 0, A, B, N, a, b, 520)).toBe(-1); expect(miss()).toBe(0); }
    expect(kept / all).toBeLessThan(0.4); // the point of it: most of the island is behind the camera or too far away
  });
  it('chooses again when a lamp goes out', () => { const p = new Pick(); look(0, 2, 0, 0, 2, -10); expect(p.run(cam, 0, A, B, N, a, b, 520)).toBeGreaterThan(0); expect(p.run(cam, 0, A, B, N, a, b, 520)).toBe(-1); p.stale = true; expect(p.run(cam, 0, A, B, N, a, b, 520)).toBeGreaterThan(0); });
});
