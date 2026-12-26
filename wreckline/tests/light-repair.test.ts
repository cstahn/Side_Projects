/** Small promises of light and effects that one sees at once when they break (repairs of v0.3). */
import fs from 'node:fs';
import * as THREE from 'three';
import { beforeAll, expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import { v3 } from '../src/core/math';
import { initRapier, Physics } from '../src/physics/physics';
import { Assets } from '../src/render/assets';
import { MAX_BLOBS, midnight } from '../src/render/midnight';
import { shapeOf } from '../src/vehicle/metal';
import { lettersOf, ORDERS, plated } from '../src/vehicle/plates';
import { Props } from '../src/world/props';
import '../src/world/propdefs-street';
import { round } from '../src/world/under';

const assets = new Assets(); beforeAll(async () => { await initRapier(); for (const f of ['props', 'map_wilds']) { const b = fs.readFileSync(`public/assets/${f}.bin`); assets.addPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); } });
const code = (v: Parameters<typeof midnight>[0]): string => midnight(v).fragmentShader.replace(/\/\*[\s\S]*?\*\//g, '');

test('what steps aside for the camera is gone to the last dot: a hundredth that stays is a grid of dots over the whole picture', () => {
  for (const v of ['world', 'prop', 'car'] as const) for (const l of code(v).split('\n')) if (/holes\(\)</.test(l)) expect(l, v).not.toMatch(/\*\.9\d*\)/); expect(code('world')).not.toContain('gone=.98');
});
test('the road in your own beam is never brighter than half a light: the strong part is held back', () => { expect(code('road')).toContain('floor_*.80/(1.+floor_*1.1)'); });
test('parked cars tell where they stand, until somebody hits them', () => {
  const events = new Events(), g = { physics: new Physics(events), events, rng: new Rng(3), assets } as unknown as Game, P = new Props(g); P.add('parked_sedan', v3(3, 1, 4), .5); P.add('parked_van', v3(20, 0, 0), 0); P.add('parked_hatch', v3(60, 0, 0), 0); P.add('cone', v3(1, 0, 1), 0);
  const at = (r: number): number[][] => { const l: number[][] = []; P.parkedNear(0, 0, r, (...n) => l.push(n)); return l; }; expect(at(30).length).toBe(2); expect(at(10).length).toBe(1); const [x, y, z, h, hx, hz] = at(10)[0]; expect([x, y, z]).toEqual([3, 1, 4]); expect(h).toBeCloseTo(.5); expect(hz).toBeGreaterThan(hx); P.clear([0]); expect(at(10).length).toBe(0); expect(MAX_BLOBS).toBeGreaterThan(8);
});
test('air under water comes up in round bubbles made of the same stuff', () => {
  const o = assets.mesh('uw_bubble').geometry, g = round(o), N = g.attributes.normal; expect(g.attributes.position.count).toBeGreaterThan(150); expect(Object.keys(o.attributes).every((k) => g.attributes[k]?.count === g.attributes.position.count)).toBe(true); expect(g.attributes.aMat.array[0]).toBe(o.attributes.aMat.array[0]); g.computeBoundingSphere(); expect(g.boundingSphere!.radius).toBeCloseTo(o.boundingSphere!.radius, 1);
  const c = g.boundingSphere!.center, p = g.attributes.position; for (let i = 0; i < N.count; i += 9) expect(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).sub(c).normalize().dot(new THREE.Vector3(N.getX(i), N.getY(i), N.getZ(i)))).toBeGreaterThan(.95);
});
test('a rival in your model has another number: the letters change places, on every plate of every car one can drive', () => {
  const A = new Assets(), b = fs.readFileSync('public/assets/cars.bin'); A.addPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); const say: string[] = [];
  for (const n of ['rivet', 'vesper', 'pico', 'tusk', 'dunerat', 'switchblade', 'oldflame']) { if (!A.has(n)) continue; const m = A.mesh(n), g = m.geometry, S = shapeOf(m, { rest: g.attributes.position.array as Float32Array, restN: g.attributes.normal.array as Int16Array, stride: 4, mat: g.attributes.aMat.array, index: g.index!.array }), L = lettersOf(S); say.push(`${n} ${L.length}`); if (n === 'rivet') expect(L.length, say.join()).toBeGreaterThan(0);
    for (let k = 1; k < ORDERS; k++) { const T = plated(S, k); if (!L.length) { expect(T).toBe(S); continue; } let moved = 0, most = 0; for (let i = 0; i < S.n; i++) { const d = Math.abs(T.rest[i * 3] - S.rest[i * 3]); if (d > 1e-4) moved++; most = Math.max(most, d); } expect(moved).toBeGreaterThan(40); expect(most).toBeLessThan(.2); expect(plated(S, k)).toBe(T); for (const r of lettersOf({ ...S, rest: T.rest })) for (let i = 1; i < 6; i++) expect(r[i].x0, `${n} ${k}`).toBeGreaterThan(r[i - 1].x1 - .004); } }
  fs.writeSync(1, say.join(', ') + '\n');
});
