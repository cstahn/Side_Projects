/**
 * Films the real sim with the real car drawing on an empty wet road.
 *   tools/lock.sh node tools/shot.mjs --page "tools/telemetry/crash.html#shunt" --out a.png --seq 9 --sheet 3 --every "go(8)"
 * Scenes: shunt, headon, wall, drift, corner, jump, brake, row (all models side by side), beaten (damage states), pile.   Query: car=, side= (camera angle), dist=
 */
import * as THREE from 'three';
import { Gfx } from '../../src/render/gfx';
import { Assets } from '../../src/render/assets';
import { midnight, U } from '../../src/render/midnight';
import { Kind } from '../../src/render/kinds';
import { VehicleView } from '../../src/vehicle/view';
import { DEFS, HERO_IDS, TRAFFIC_IDS, HEAVY_IDS } from '../../src/vehicle/defs';
import type { Car } from '../../src/vehicle/sim';
import { box, drive, lab, step } from './harness';
declare global { interface Window { go: (n: number) => void } }
(window as any).__ready = false;
const Q = new URLSearchParams(location.search), scene = location.hash.slice(1) || 'shunt', carId = Q.get('car') ?? 'rivet';
(async () => {
  const gfx = new Gfx(document.querySelector('canvas')!); gfx.autoScale = false; U.uWet.value = 0.5; const assets = new Assets(); assets.addPack(await (await fetch('/assets/' + (Q.get('pack') ?? 'cars') + '.bin')).arrayBuffer());
  try { const m = await import('../../src/render/textures'); U.uTex.value = await m.loadTextureArray(gfx.renderer); } catch (e) { console.warn('no textures', (e as Error).message); }
  const g = new THREE.PlaneGeometry(900, 900); g.rotateX(-Math.PI / 2); const col = new Uint8Array(16), mat = new Uint8Array(16), c2 = new Uint8Array(16); for (let i = 0; i < 4; i++) { col.set([62, 60, 74, 255], i * 4); mat.set([Kind.MATTE, 60, 0, 0], i * 4); c2.set([20, 20, 30, 1], i * 4); }
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 110, uv.getY(i) * 110); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aCol2', new THREE.BufferAttribute(c2, 4)); gfx.scene.add(new THREE.Mesh(g, midnight('road')));
  const lamps: any[] = []; for (let i = -14; i <= 6; i++) lamps.push({ x: 9, y: 7.5, z: i * 14, color: 0xff9a3c, intensity: 1.7, radius: 16, halo: 1.6 }, { x: -9, y: 6.5, z: i * 14 + 7, color: i % 2 ? 0x29e0ff : 0xff2e9a, intensity: 1.2, radius: 14, halo: 1.4 }); gfx.setLamps(lamps, { minX: -240, maxX: 240, minZ: -240, maxZ: 240 }, () => 0);
  U.uAmbUp.value.set(0xaab0ff).multiplyScalar(0.45); U.uSunCol.value.set(0xffe0c0).multiplyScalar(0.7);
  const L = await lab({ car: carId }); Object.assign(L.g, { gfx, assets }); const v = L.car, view = new VehicleView(L.g); v.paint = 0xff5a1a; v.paint2 = 0x14142a; let focus: Car = v, dist = +(Q.get('dist') ?? 11), ang = +(Q.get('side') ?? 1.2), high = 0.3, tick: (i: number) => void = () => {}, wallBox: THREE.Mesh | null = null;
  const pod = (id: string, x: number, z: number, h = 0, sp = 0) => { const c = L.vs.spawn(id, 'traffic', { x, y: 0, z }, h, { speed: sp, paint: [0x2f7d4f, 0x0fb4d8, 0xe9e6f2, 0xffb719][L.vs.list.length % 4], paint2: 0x222233 }) as Car; drive(c, { throttle: 0.5 }); return c; };
  const wall = (x: number, z: number, hx: number, hz: number) => { box(L, x, 3, z, hx, 3, hz); wallBox = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, 6, hz * 2), new THREE.MeshBasicMaterial({ color: 0x18183a })); wallBox.position.set(x, 3, z); gfx.scene.add(wallBox); };
  if (scene === 'shunt') { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 42, true); focus = pod(Q.get('pod') ?? 'sedan', 0.4, -14, 0, 14); drive(v, { throttle: 1 }); step(L, 16); }
  if (scene === 'headon') { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 42, true); pod(Q.get('pod') ?? 'mixer', 0.4, -24, Math.PI, 12); drive(v, { throttle: 1 }); step(L, 18); }
  if (scene === 'wall') { wall(0, -22, 40, 1); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0.12, 46, true); drive(v, { throttle: 1 }); step(L, 22); }
  if (scene === 'glance') { wall(6, -40, 1, 90); L.vs.place(v, { x: 0, y: 0, z: 0 }, -0.3, 45, true); drive(v, { throttle: 1 }); step(L, 10); ang = -2.6; }
  if (scene === 'drift') { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 36, true); tick = (i) => drive(v, { throttle: 1, steer: i < 100 ? 1 : 0, drift: i < 20 }); ang = 0.2; high = 0.55; }
  if (scene === 'jump') { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 30, true); L.vs.kick(v, { x: 0, y: 11 * v.h.mass, z: 0 }); step(L, 50); }
  if (scene === 'brake') { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); drive(v, { brake: 1 }); ang = 1.57; high = 0.05; dist = 7; }
  if (scene === 'row') { const ids = [...HERO_IDS, ...TRAFFIC_IDS, ...HEAVY_IDS].filter((d) => assets.has(DEFS[d].model)); ids.forEach((d, i) => { const c = pod(d, i * 4 - ids.length * 2 + 2, 0); drive(c, {}); }); L.vs.place(v, { x: 0, y: 0, z: -90 }, 0, 0, true); step(L, 40); focus = L.vs.list[1 + (ids.length >> 1)] as Car; dist = 26; ang = 0.5; high = 0.4; }
  if (scene === 'beaten') { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 0, true); const n = +(Q.get('hits') ?? 5); const H = [[0.3, 0.55, -2.3, 0, 0, 1], [0.95, 0.6, 0.2, -1, 0, 0], [-0.6, 0.6, 2.2, 0, 0, -1], [0.7, 0.7, -2.1, -0.5, 0, 0.8], [0, 1.3, 0.3, 0, -1, 0], [-0.95, 0.6, -0.8, 1, 0, 0], [0.2, 0.7, 2.2, 0, 0, -1]]; for (let i = 0; i < n; i++) { const h = H[i % H.length]; L.vs.damage(v, { x: v.pos.x + h[0], y: h[1], z: v.pos.z + h[2] }, { x: h[3], y: h[4], z: h[5] }, +(Q.get('force') ?? 1.2)); step(L, 12); } ang = +(Q.get('side') ?? -2.5); dist = 7; }
  if (scene === 'pile') { L.vs.place(v, { x: 0, y: 0, z: 10 }, 0, 55, true); for (let i = 0; i < 12; i++) pod(['sedan', 'hatch', 'taxi', 'van'][i % 4], (i % 4) * 3 - 4.5, -14 - Math.floor(i / 4) * 7, i * 1.1); drive(v, { throttle: 1 }); step(L, 18); dist = 17; high = 0.5; }
  let n = 0; const P = new THREE.Vector3(), Qt = new THREE.Quaternion(), T = new THREE.Vector3();
  const draw = () => { view.pose(focus, 1, P, Qt); T.copy(P).setY(P.y * 0.7 + 0.8); const cam = gfx.camera; cam.fov = 40; cam.updateProjectionMatrix(); cam.position.set(T.x + Math.sin(ang) * dist, T.y + high * dist, T.z + Math.cos(ang) * dist); cam.lookAt(T); gfx.pipe.cut = true; gfx.begin(); view.update(1 / 60, 1 / 60, 1); (gfx as any).update?.(1 / 60, 1 / 60, 1); gfx.render(1 / 60); };
  window.go = (k) => { for (let i = 0; i < k; i++) { tick(n++); step(L, 1); view.update(1 / 60, 1 / 60, 1); } draw(); draw(); }; window.go(1); (window as any).lab = L; (window as any).__ready = true;
})();
