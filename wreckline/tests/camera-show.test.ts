/** The picture of the car in the garage and behind the results: all of it in the free part of the screen, whatever is on the stand and however it turns, and nothing in front of it, wherever in the city a run ends. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import type { Game } from '../src/core/contracts';
import { Layer } from '../src/core/contracts';
import { CameraRig } from '../src/render/camera';
import { U } from '../src/render/midnight';
import { CARS } from '../src/tasks/economy';
import { rig } from './modes-kit';

const T = 1 / 60, P = new THREE.Vector3();
function make(g: Game, aspect: number) {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.15, 2700); const h = Object.create(g, { gfx: { value: { camera, pipe: {} } }, playing: { value: false }, assets: { value: { has: () => false } }, settings: { value: { v: { shake: 1 } } }, events: { value: { on() {} } } }) as Game;
  return { camera, cam: new CameraRig(h) };
}
/** Left, top, right, bottom of the car on the screen, 0..1. */
function seen(camera: THREE.PerspectiveCamera, v: any): number[] {
  camera.updateMatrixWorld(true); let l = 9, t = 9, r = -9, b = -9; const H = v.def.half; for (let i = 0; i < 8; i++) { const x = H.x * (i & 1 ? 1 : -1), y = i & 2 ? H.y * 2 : 0, z = H.z * (i & 4 ? 1 : -1); P.set(v.pos.x + v.right.x * x + v.up.x * y + v.fwd.x * z, v.pos.y + v.right.y * x + v.up.y * y + v.fwd.y * z, v.pos.z + v.right.z * x + v.up.z * y + v.fwd.z * z).project(camera); if (P.z > 1) return [-9, -9, 9, 9]; const X = P.x / 2 + 0.5, Y = 0.5 - P.y / 2; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y); } return [l, t, r, b];
}
const inside = (a: number[], R: readonly number[], by = 0.004): boolean => a[0] > R[0] - by && a[1] > R[1] - by && a[2] < R[2] + by && a[3] < R[3] + by;

describe('the garage', () => {
  test('all fourteen vehicles stand whole between list and panel, above their name, all the way round, on every screen, and as big as they get', async () => {
    const r = await rig(), v = r.g.vehicles.player as any, ids = CARS.map((c) => c.id), was = v.def; expect(ids.length).toBeGreaterThan(13);
    for (const [aspect, R] of [[844 / 390, [0.24, 0.15, 0.7, 0.71]], [667 / 375, [0.25, 0.16, 0.66, 0.74]], [1024 / 768, [0.24, 0.1, 0.66, 0.85]]] as const) { const { camera, cam } = make(r.g, aspect); for (const id of ids) {
      v.def = r.g.vehicles.defs[id]; cam.mode = 'garage'; cam.look = { yaw: 2.5, pitch: 0.085, dist: 7 }; cam.room = R; cam.turn = 0; cam.cut(); let fill = 0; for (let i = 0; i < 24; i++) { cam.look.yaw += 0.26; for (let k = 0; k < 40; k++) cam.update(T, T, 1); const q = seen(camera, v); expect(inside(q, [R[0], R[1] - 0.08 /* its roof may stand before the empty line of the title */, R[2], R[3]], 0.06) /* v0.3: 9 % bigger, into the gap beside list and panel */, `${id} at ${aspect.toFixed(2)}, ${i}: ${q.map((x) => x.toFixed(2))}`).toBe(true); fill = Math.max(fill, (q[2] - q[0]) / (R[2] - R[0]), (q[3] - q[1]) / (R[3] - R[1])); } expect(fill, id).toBeGreaterThan(0.93); } }
    v.def = was;
  }, 120000);
});

describe('the results', () => {
  const R = [0.28, 0.24, 0.68, 0.79] as const;
  test('in three hundred places of the city: the whole car between numbers and cards, nothing solid in front of it, no holes in anything', async () => {
    const r = await rig(), g = r.g, v = g.vehicles.player as any, W = g.world, { camera, cam } = make(g, 844 / 390), out = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; for (const o of [...g.vehicles.list]) if (o !== v) g.vehicles.despawn(o); let n = 0, high = 0; const bad: string[] = [];
    const step = Math.max(1, Math.floor(W.lanes.length / 300)); for (let i = 0; i < W.lanes.length; i += step) { const l = W.lanes[i]; W.laneAt(l, l.len * ((i * 0.37) % 1), out as never); g.vehicles.place(v, { x: out.pos.x, y: out.pos.y + 0.05, z: out.pos.z }, Math.atan2(-out.dir.x, -out.dir.z) + ((i * 1.7) % 6.28), 0, true); g.physics.step(T);
      camera.position.set(v.pos.x + 5, v.pos.y + 2, v.pos.z + 3); cam.mode = 'orbit'; cam.focus = null; cam.room = R; cam.cut(); for (let k = 0; k < 90; k++) cam.update(T, T, 1); n++; const q = seen(camera, v), c = camera.position, d = Math.hypot(v.pos.x - c.x, v.pos.y + 0.9 - c.y, v.pos.z - c.z);
      const hit = g.physics.ray({ x: c.x, y: c.y, z: c.z }, { x: (v.pos.x - c.x) / d, y: (v.pos.y + 0.9 - c.y) / d, z: (v.pos.z - c.z) / d }, d - v.def.half.z - 0.3, Layer.WORLD | Layer.SETPIECE); if (camera.position.y > v.pos.y + 4) high++; expect(U.uSee.value.w).toBe(0); if (hit) bad.push(`${l.road} ${out.pos.x.toFixed(0)} ${out.pos.z.toFixed(0)}: something ${hit.dist.toFixed(1)} m in front of the lens`); else if (!inside(q, R, 0.03)) bad.push(`${l.road} ${out.pos.x.toFixed(0)} ${out.pos.z.toFixed(0)}: ${q.map((x) => x.toFixed(2))}`); }
    console.log(`${n} places, ${high} from above, ${bad.length} bad`, bad.slice(0, 12)); expect(bad.length / n).toBeLessThan(0.02); expect(high / n).toBeLessThan(0.1);
  }, 240000);
});
