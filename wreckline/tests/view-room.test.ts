/** What the bodies of the cars take up: room for lost parts, and bodies nobody drives any more. */
import fs from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Events } from '../src/core/events';
import type { Game } from '../src/core/contracts';
import type { Vehicle } from '../src/core/types';
import { budget } from '../src/core/tier';
import { Assets, lists } from '../src/render/assets';
import { Heap, VehicleView } from '../src/vehicle/view';

const assets = new Assets(), read = (f: string): ArrayBuffer => { const b = fs.readFileSync('public/assets/' + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
beforeAll(() => { assets.addPack(read('cars.bin')); assets.addMids(read('cars_mid.bin')); });
const RACERS = ['rivet', 'vesper', 'tusk', 'pico', 'meter', 'ballast'];
function rig() {
  const list: any[] = [], out = new Set<unknown>(), g = { events: new Events(), assets, gfx: { scene: new THREE.Scene(), castShadow: (m: unknown, on = true) => { if (on) out.add(m); else out.delete(m); }, reflect() {} }, vehicles: { list, player: undefined } } as unknown as Game, view = new VehicleView(g) as any;
  const car = (model: string, kind = 'rival'): Vehicle => { const v = { id: list.length + 1, kind, def: { id: model, model }, rig: { whole: 0, dentCount: 0, repaired: 0 }, wrecked: false }; list.push(v); return v as unknown as Vehicle; };
  /** The body leaves the picture. */ const leave = (v: Vehicle) => { view.release(v, view.byV.get(v)); const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); }, drawn = () => view.root.children.length; return { g, view, car, list, out, leave, drawn };
}

describe('bodies', () => {
  test('every part of every car fits into the place of a lost part, all together under 65536 corners', () => {
    let most = 0, long = 0; for (const n of assets.names()) { if (n.endsWith('_lo')) continue; const m = assets.mesh(n), M = m.geometry.attributes.aMat.array, view = rig().view; for (let p = 1; p < 20; p++) { if (p >= 14 && p <= 18) continue; const I = view.subsetOf(m, p) as number[]; most = Math.max(most, new Set(I).size); long = Math.max(long, I.length); expect(M.length).toBeGreaterThan(0); } }
    console.log({ most, long }); expect(most).toBeGreaterThan(1000); expect(most + 3).toBeLessThanOrEqual(Heap.V); expect(long * 20).toBeLessThanOrEqual(Heap.I); expect(Heap.V * 20).toBeLessThan(65536);
  });
  for (const phone of [true, false]) test(`the garage does not end with a body for every car one has looked at (${phone ? 'phone' : 'desk'})`, () => {
    const was = budget.phone; budget.phone = phone; try {
      const r = rig(); let freed = 0; const me = r.car('switchblade', 'player'); r.view.take(me).used = 1e6; for (const m of RACERS) { const v = r.car(m, 'player'), b = r.view.take(v); b.mesh.geometry.addEventListener('dispose', () => { freed++; }); b.used = r.view.stamp; r.leave(v); r.view.stamp += 64; r.view.trim(); }
      const keep = phone ? 1 : 3; expect(freed).toBe(RACERS.length - keep); expect(r.view.bodies.size).toBe(keep + 1); expect(r.drawn(), 'body and panes').toBe((keep + 1) * 2); expect(r.out.size).toBe(keep + 1); expect(r.view.byV.get(me), 'the one that is driven stays').toBeTruthy();
      // what was worked out for a model goes with its last body, and comes back when somebody drives it again
      const m = assets.mesh('rivet'), L = lists(m); const v = r.car('rivet', 'player'), b = r.view.take(v); expect(b.mesh.geometry.index!.count).toBe(L.index.count); expect(b.metal.pos.length).toBe(m.geometry.attributes.position.array.length);
    } finally { budget.phone = was; }
  });
  test('wrecks of the traffic: some bodies wait for the next crash, the rest goes after ten seconds, and what they share stays', () => {
    const was = budget.phone; budget.phone = true; try {
      const r = rig(), cars = Array.from({ length: 9 }, () => r.car('sedan', 'traffic')); for (const v of cars) r.view.take(v).used = 1; const all = [...r.view.pool('sedan')] as any[]; for (const v of cars.slice(1)) r.leave(v); r.view.stamp = 300; r.view.trim(); expect(r.view.pool('sedan')).toHaveLength(9); r.view.stamp = 700; r.view.trim(); expect(r.view.pool('sedan')).toHaveLength(3); const left = r.view.pool('sedan') as any[], gone = all.find((b) => !left.includes(b));
      expect(gone.mesh.geometry.attributes.aCol, 'the colours belong to all of them: not thrown away with this one').toBeUndefined(); expect(left[0].mesh.geometry.attributes.aCol).toBe(assets.mesh('sedan').geometry.attributes.aCol);
      r.view.lent = true; r.view.stamp = 9999; for (const b of left) b.used = 0; r.view.trim(); expect(r.view.pool('sedan'), 'the replay has borrowed them').toHaveLength(3);
    } finally { budget.phone = was; }
  });
});
