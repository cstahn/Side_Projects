/** Squares (src/render/cut.ts): nothing the camera sees may be missing, whatever the pass, and what lies outside is not sent. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { cutHook, cutUp, fineness, Front, planesOf, ranges } from '../src/render/cut';
import { Rng } from '../src/core/rng';
import { buildMap } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';
import { readFileSync } from 'node:fs';
import { Assets, lists } from '../src/render/assets';

/** A renderer that only writes down what it is told to draw. */
function fake(multi: boolean): { r: THREE.WebGLRenderer; draw(g: THREE.BufferGeometry, cam: THREE.Camera, c: ReturnType<typeof cutUp>, l: number | Uint8Array, fill?: boolean): [number, number][] } {
  let out: [number, number][] = []; const gl = { UNSIGNED_INT: 5125, drawElements: (_m: number, n: number, _t: number, o: number) => { out.push([o / 2, n]); }, getExtension: () => (multi ? { multiDrawElementsWEBGL: (_m: number, C: Int32Array, _a: number, _t: number, S: Int32Array, _b: number, n: number) => { for (let i = 0; i < n; i++) out.push([S[i] / 2, C[i]]); } } : null) };
  const r = { info: { render: { frame: 0 } }, getContext: () => gl } as unknown as THREE.WebGLRenderer; cutHook(r); // three.js: one call, from drawRange, none when it is empty
  return { r, draw(g, cam, c, l, fill) { out = []; r.info.render.frame++; ranges(r, cam, g, c, l, fill); const d = g.drawRange, n = Math.min(d.start + d.count, g.index!.count) - Math.max(0, d.start); if (n >= 0) gl.drawElements(4, n, 5123, d.start * 2); return out; } };
}
const piece = (seed: number, tris: number): { g: THREE.BufferGeometry; counts: number[] } => {
  const q = new Rng(seed), P = new Float32Array(tris * 9), I = new Uint16Array(tris * 3); for (let t = 0; t < tris; t++) { const x = q.range(-30, 170), y = q.range(0, 60), z = q.range(-10, 160), s = t % 40 ? 3 : 60; for (let k = 0; k < 3; k++) { P[t * 9 + k * 3] = x + q.range(-s, s); P[t * 9 + k * 3 + 1] = y + q.range(-s, s); P[t * 9 + k * 3 + 2] = z + q.range(-s, s); I[t * 3 + k] = t * 3 + k; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, counts: [1, .8, .5, .3, .1].map((k) => Math.round(tris * k) * 3) };
};
const look = (seed: number): THREE.PerspectiveCamera => { const q = new Rng(seed), c = new THREE.PerspectiveCamera(q.range(35, 80), 2.16, .15, 900); c.position.set(q.range(-80, 220), q.range(1, 70), q.range(-80, 220)); c.lookAt(q.range(-80, 220), q.range(0, 40), q.range(-80, 220)); c.updateMatrixWorld(true); return c; };

describe('squares', () => {
  test('every level keeps its triangles, only their order changes', () => {
    const { g, counts } = piece(3, 3000), was = Array.from(g.index!.array), c = cutUp(g, counts), key = (I: ArrayLike<number>, o: number) => I[o] * 1e10 + I[o + 1] * 1e5 + I[o + 2], now = g.index!.array;
    counts.forEach((n, l) => { const a: number[] = [], b: number[] = []; for (let i = 0; i < n; i += 3) a.push(key(was, i)); for (let q = 0; q < c.k; q++) for (let i = c.at[q]; i < c.at[q] + c.n[q * c.levels + l]; i += 3) b.push(key(now, i)); expect(b.sort((x, y) => x - y)).toEqual(a.sort((x, y) => x - y)); });
  });
  for (const multi of [true, false]) test(`no corner inside the view is lost${multi ? '' : ', also without the extension, and then there are at most 24 calls'}`, () => {
    const { g, counts } = piece(8, 3000), c = cutUp(g, counts), f = fake(multi), P = g.attributes.position.array, I = g.index!.array, v = new THREE.Vector4(), pv = new THREE.Matrix4(); let sent = 0, all = 0;
    for (let s = 0; s < 60; s++) {
      const cam = look(s), l = s % 5, R = f.draw(g, cam, c, l), on = new Uint8Array(I.length); for (const [a, n] of R) { on.fill(1, a, a + n); sent += n; } all += counts[l]; if (!multi) expect(R.length).toBeLessThanOrEqual(24); pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let lost = 0;
      for (let q = 0; q < c.k; q++) for (let i = c.at[q]; i < c.at[q] + c.n[q * 5 + l]; i++) { v.set(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2], 1).applyMatrix4(pv); if (Math.abs(v.x) <= v.w && Math.abs(v.y) <= v.w && Math.abs(v.z) <= v.w && !on[i]) lost++; } expect(lost).toBe(0);
    } expect(sent).toBeLessThan(all); // how much it saves is asked of the real city below: triangles 60 m long in every square, as here, make every box far too big
  });
  test('land: nothing in a gap is drawn, because another level lies there', () => {
    const { g, counts } = piece(5, 2000), c = cutUp(g, counts), f = fake(false), cam = look(4); const R = f.draw(g, cam, c, 4, false), own = new Uint8Array(g.index!.count); for (let q = 0; q < c.k; q++) own.fill(1, c.at[q], c.at[q] + c.n[q * 5 + 4]); for (const [a, n] of R) for (let i = a; i < a + n; i++) expect(own[i]).toBe(1);
  });
  test('a normal thing after a piece nobody sees is drawn as ever', () => {
    const { g, counts } = piece(5, 900), c = cutUp(g, counts), f = fake(true), cam = new THREE.PerspectiveCamera(50, 2, .1, 50); cam.position.set(4000, 0, 0); cam.updateMatrixWorld(true); expect(f.draw(g, cam, c, 0)).toEqual([]); const seen = f.draw(g, look(7), c, 0); expect(seen.length).toBeGreaterThan(0);
    (f.r.getContext() as WebGL2RenderingContext).drawElements(4, 9, 5123, 12); // straight to the chip: what waits from before may not come along
  });
  test('the real bodies: every triangle that shows its front to the eye is in the list, also with an open door, while the camera wanders and after a dent; a quarter and more stays away', () => {
    const A = new Assets(), b = readFileSync('public/assets/cars.bin'); A.addPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); const q = new Rng(4), out: string[] = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const name of ['rivet', 'tusk', 'sedan']) {
      const m = A.mesh(name), L = lists(m), [first, solid, panes] = L.step[0], I = L.index.array, k = m.geometry.attributes.aMat.array, P = (m.geometry.attributes.position.array as Float32Array).slice(), part = (i: number): number => k[i * 4 + 3], parts = new Float32Array(16 * 32), set = (M: THREE.Matrix4, i: number): void => { M.toArray(parts, i * 16); }; for (let i = 0; i < 32; i++) set(new THREE.Matrix4(), i);
      let F = planesOf(I, first, solid, P, part); const f = new Front(Uint16Array), W = new THREE.Matrix4().makeRotationY(2).setPosition(900, 3, -700), cam = new THREE.PerspectiveCamera(), at = new THREE.Vector3(.6, 2.2, 6.6); let share = 0, n = 0, full = 0;
      for (let s = 0; s < 60; s++) {
        if (s === 30) for (let i = 0; i < P.length; i += 3) if (P[i + 2] > 1.2) P[i + 2] = 1.2 + Math.sin(P[i] * 30) * .12; if (s === 30) { F = planesOf(I, first, solid, P, () => 0, F); } if (s % 15 === 7) set(new THREE.Matrix4().makeRotationY(-.9).setPosition(.3, 0, .2), 5); if (s % 15 === 0) set(new THREE.Matrix4(), 5); for (let w = 10; w < 14; w++) set(new THREE.Matrix4().makeRotationX(s * .7).setPosition(0, .05, 0), w);
        at.x += q.range(-.25, .25); at.y += q.range(-.05, .05); cam.position.copy(at).applyMatrix4(W); cam.updateMatrixWorld(true); if (!f.see(cam, W, parts, F, I, first, panes)) { full++; continue; } const key = (J: ArrayLike<number>, i: number): number => (J[i] * 65536 + J[i + 1]) * 65536 + J[i + 2], on = new Set<number>(); for (let i = 0; i < f.solid; i += 3) on.add(key(f.index.array, i)); share += f.solid / solid; n++;
        if (s % 4) continue; let lost = 0; for (let i = first; i < first + solid; i += 3) { const M = new THREE.Matrix4().fromArray(parts, part(I[i]) * 16); v.forEach((c, e) => c.fromArray(P, I[i + e] * 3).applyMatrix4(M)); const e = at.clone().sub(v[0]); if (v[1].sub(v[0]).cross(v[2].sub(v[0])).dot(e) > 1e-9 && !on.has(key(I, i))) lost++; } expect(lost, name).toBe(0);
      } out.push(`${name} ${((share / n) * 100).toFixed(0)} %, in full ${full} of 60`); expect(share / n).toBeLessThan(.75); expect(full).toBeLessThan(20);
    } console.log(out.join('; '));
  }, 60e3);
  test('fine detail ends square by square, by real distance', () => {
    const { g, counts } = piece(9, 3000), c = cutUp(g, counts), steps = [25, 60, 120, 220]; fineness(c, { x: -30, y: 2, z: -10 }, steps, 1, 3); let near = 9, far = 0; for (let q = 0; q < c.k; q++) { near = Math.min(near, c.lod[q]); far = Math.max(far, c.lod[q]); } expect(near).toBe(0); expect(far).toBeGreaterThan(1);
    fineness(c, { x: 60, y: 900, z: 60 }, steps, 1, 3); expect(Math.min(...c.lod)).toBe(4); /* seen from a crane */
  });
  test('the real city: a street view sends less than two thirds of its pieces', () => {
    const b = buildMap(1203, DISTRICTS.filter((d) => d.id === 'glasshouse')).b, f = fake(true); let sent = 0, all = 0; const cam = new THREE.PerspectiveCamera(50, 2.16, .15, 2700); cam.position.set(0, 3, 40); cam.lookAt(0, 2, -100); cam.updateMatrixWorld(true); const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const p of b.finish()) { if (p.far || p.tile || !F.intersectsSphere(p.geometry.boundingSphere!)) continue; const c = cutUp(p.geometry, [p.fullCount, p.massCount, ...p.lods]); for (const [, n] of f.draw(p.geometry, cam, c, 3)) sent += n; all += p.lods[1]; } expect(all).toBeGreaterThan(20000); expect(sent).toBeLessThan(all * .67);
  }, 120e3);
});
