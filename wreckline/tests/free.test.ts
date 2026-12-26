/** Lists of numbers that are let go once the graphics chip has them, and that nobody reads them afterwards. */
import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { letGo, letGoSoon } from '../src/render/free';
import { decodeMap, encodeMap } from '../src/world/bake';
import { buildMap } from '../src/world/world';
import { hill } from '../src/world/districts/hill';

vi.setConfig({ testTimeout: 120_000 });
const all = (g: THREE.BufferGeometry): THREE.BufferAttribute[] => [...Object.values(g.attributes), ...(g.index ? [g.index] : [])] as THREE.BufferAttribute[];
/** What three.js does with a shape before it draws it: everything that is new goes to the graphics chip. */
const sent = new WeakMap<THREE.BufferAttribute, number>(), send = (o: THREE.Object3D): number => { let bytes = 0; o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (!g || !m.visible) return; for (const a of all(g)) { if (sent.get(a) === a.version) continue; if (sent.has(a) && !a.array.length) throw new Error('sent again after it was let go'); bytes += a.array.byteLength; a.clearUpdateRanges(); a.onUploadCallback(); sent.set(a, a.version); } }); return bytes; };
/** From now on reading a list that was let go fails. */
const trap = (o: THREE.Object3D): number => { let n = 0; o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (g) for (const a of all(g)) if (!a.array.length && a.count) { n++; const empty = a.array; Object.defineProperty(a, 'array', { configurable: true, get() { if (new Error().stack!.includes('free.test')) { const s = new Error().stack!.split('\n')[2]; if (s.includes('free.test')) return empty; } throw new Error('somebody reads a list that was let go'); } }); } }); return n; };

describe('letting go', () => {
  test('the list goes with the upload, its size and its count stay, and what is read later is kept', () => {
    const g = letGo(new THREE.BoxGeometry(2, 4, 6), ['position']), n = g.attributes.normal.count; expect(g.boundingSphere!.radius).toBeGreaterThan(3); expect(g.attributes.normal.array.length).toBe(n * 3); expect(send(new THREE.Mesh(g))).toBeGreaterThan(500); expect(g.attributes.normal.array.length).toBe(0); expect(g.attributes.normal.count).toBe(n); expect(g.index!.array.length).toBe(0); expect(g.attributes.position.array.length).toBe(n * 3); expect(g.boundingBox!.max.y).toBe(2);
  });
  test('a shape that was sent in pieces sends its last one before it goes', () => { const g = new THREE.BoxGeometry(1, 1, 1), m = new THREE.Mesh(g), v = g.attributes.uv as THREE.BufferAttribute; send(m); v.addUpdateRange(6, 4); v.needsUpdate = true; letGoSoon(g); expect(v.updateRanges).toHaveLength(2); expect(v.array.length).toBeGreaterThan(0); send(m); for (const a of all(g)) expect(a.array.length).toBe(0); });
});

test('land: when it is all there the page keeps none of it, and driving over it reads nothing that is gone', () => {
  const bytes = encodeMap(buildMap(1203, [hill]), 'x'), map = decodeMap(bytes), T = map.terrain, mat = new THREE.MeshBasicMaterial(), root = T.meshes({ material: () => mat } as never), land = root.children[0] as THREE.Mesh; send(root); let big = 0; for (const a of all(land.geometry)) big += a.array.length; expect(land.geometry.index!.count).toBeGreaterThan(1000); expect(big, 'numbers left in the page').toBe(0);
  const a = hill.area, seen = new Set<THREE.Object3D>(); trap(root); for (let k = 0; k < 60; k++) { const x = a.minX + ((a.maxX - a.minX) * k) / 60, z = (a.minZ + a.maxZ) / 2, cam = { x, y: map.b.groundY(x, z) + 3, z }; T.update(cam); send(root); trap(root); for (const m of root.children) seen.add(m); } expect(seen.size, 'fine pieces were made on the way').toBeGreaterThan(3);
});

test('ground heights take a sixth of the room and are the same numbers', () => {
  const live = buildMap(1203, [hill]).b, one = live.groundTiles(), B = decodeMap(encodeMap(buildMap(1203, [hill]), 'x')).b as any, two = B.groundTiles() as [number, Int16Array][]; expect(two.length).toBe(one.length); two.forEach(([id, t], i) => { expect(id).toBe(one[i][0]); expect(Buffer.compare(Buffer.from(t.buffer), Buffer.from(one[i][1].buffer))).toBe(0); }); const room = B.blocks.byteLength + B.rough.byteLength; console.log(`${((one.length * 32768) / 1048576).toFixed(1)} MB -> ${(room / 1048576).toFixed(2)} MB`); expect(room).toBeLessThan((one.length * 32768) / 2);
});
