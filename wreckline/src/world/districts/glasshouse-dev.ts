/**
 * Test page for Glasshouse (glasshouse-dev.html). Not part of the game build.
 *   ?d=glasshouse,ring   which modules (default glasshouse,ring)     ?props=0  no props     #name opens a view
 *   WASD + drag = fly, Q/E, Shift = fast.
 *   window.view(name)     window.views     window.eye(x,y,z, tx,ty,tz, fov)     window.road(id, s, way, off, up)  driver's view     window.stat()
 */
import * as THREE from 'three';
import { Gfx } from '../../render/gfx';
import { Assets } from '../../render/assets';
import { midnight, U } from '../../render/midnight';
import { LAYERS } from '../../render/layers';
import { World } from '../world';
import { along, lengthOf } from '../roads';
import type { Game } from '../../core/contracts';
import type { DistrictModule } from './index';

const w = window as any; w.__ready = false; const Q = new URLSearchParams(location.search), canvas = document.querySelector('#gl') as HTMLCanvasElement, info = document.querySelector('#i') as HTMLElement;
const gfx = new Gfx(canvas); gfx.autoScale = false; const assets = new Assets(), cam = gfx.camera, pos = new THREE.Vector3(0, 40, 520), tgt = new THREE.Vector3(); let yaw = 0, pitch = 0, world: World;
type P3 = [number, number, number];
/** eye, target, field of view. Heights are above the ground at that spot. */
const VIEWS: Record<string, [P3, P3, number?]> = {
  hill: [[420, 3, -346], [380, 1, -240], 66], hillup: [[318, 3, -84], [396, 8, -284], 62], overkill: [[372, 3, -218], [398, 12, -284], 60], fountain: [[262, 3, 70], [180, 3, 190], 66], doorstop: [[258, 3, 88], [190, 20, 140], 70], avenue: [[120, 3, 246], [10, 4, 320], 66],
  theatre: [[-60, 3, -270], [-150, 7, -276], 66], pause: [[-151, 3, -200], [-152, 12, -286], 66], encore: [[-262, 3, -258], [-150, 8, -276], 66], arcade: [[-80, 2.8, -112], [-86, 4, -200], 66], arcadein: [[-83, 2.8, -150], [-88, 4, -256], 70], northgate: [[4, 3, -140], [0, 14, -210], 66], northin: [[4, 3, -186], [0, 5, -290], 66], paperclip: [[60, 3, -270], [260, 12, -252], 66],
  atrium: [[94, 3, -112], [94, 9, -190], 68], atriumin: [[90, 3, -142], [96, 10, -240], 72], atriumn: [[94, 3, -276], [94, 11, -200], 66], market: [[-152, 2.8, 64], [-200, 4, 84], 68], marketin: [[-226, 2.8, 100], [-262, 4, 78], 70], hall: [[-214, 2.8, 30], [-214, 6, 90], 66], rooftop: [[-214, 11, 100], [-212, 8, 160], 68], roof2: [[-214, 9.4, 186], [-160, 11, 235], 68], roofend: [[-160, 11.6, 226], [-215, 8, 222], 66],
  subway: [[-274, 3, -232], [-274, -4, -170], 66], station: [[-270, -4.6, -98], [-276, -4.6, -20], 72], yard: [[330, 3, 98], [330, 4, 200], 66], yard2: [[238, 6, 180], [380, 2, 190], 66], underpass: [[446, 1, 150], [451, -2, 210], 66], landing: [[520, 24, -4], [300, 4, -14], 64], strip: [[318, 3, -10], [470, 12, -10], 64], chimney: [[-318, 3, -60], [-316, 6, 60], 66], westlink: [[-450, 3, 44], [-320, 10, 34], 62],
  above: [[-380, 190, 420], [20, 0, 20], 56], east: [[520, 150, -330], [120, 0, 0], 58], top: [[0, 980, 20], [0, 0, 0], 56], south: [[40, 60, 470], [-10, 10, 100], 60], north: [[0, 24, -424], [0, 8, -180], 64],
};
function setCam(p: P3, t: P3, fov = 64): void { pos.set(...p); tgt.set(...t); const d = tgt.clone().sub(pos).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); cam.fov = fov; cam.updateProjectionMatrix(); gfx.pipe.cut = true; }
function frame(dt = 0.016): void { cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); gfx.mirrorY = world.groundY(pos.x, pos.z); gfx.begin(); world.fixedUpdate(dt); world.update(dt); gfx.update(dt, dt); gfx.render(dt); }
const show = (n = 2) => { for (let i = 0; i < n; i++) frame(); return stat(); }, G = (x: number, z: number) => world.groundY(x, z);
w.eye = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 64) => { setCam([x, y, z], [a, b, c], fov); return show(); };
w.view = (n: string) => { const v = VIEWS[n]; if (!v) return 'no view ' + n; const [p, t, f] = v, a = p[1] < 0 || p[1] > 8.9 ? 0 : G(p[0], p[2]), c = t[1] < 0 ? 0 : p[1] > 8.9 && p[1] < 20 ? 0 : G(t[0], t[2]); setCam([p[0], p[1] + a, p[2]], [t[0], t[1] + c, t[2]], f); return show(); }; w.views = Object.keys(VIEWS);
w.road = (id: string, s: number, way = 1, off?: number, up = 2.7) => {
  const segs = world.graph.segments.filter((q) => q.road === id); let q = segs[0], r = s; for (const c of segs) { q = c; const l = lengthOf(c.pts); if (r <= l || c === segs[segs.length - 1]) break; r -= l; }
  const o = off ?? (q.median / 2 + q.laneWidth * 0.5) * way, a = along(q.pts, r), P: P3 = [a.p.x - a.d.z * o, a.p.y + up, a.p.z + a.d.x * o]; setCam(P, [P[0] + a.d.x * way * 24, P[1] - up * 0.3 + a.d.y * way * 24, P[2] + a.d.z * way * 24], 66); return show();
};
const stat = (w.stat = () => { let chunks = 0, land = 0, tri = 0, other = 0; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); world.root.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !(m.frustumCulled === false || fr.intersectsObject(m))) return; const im = m as THREE.InstancedMesh, t = im.isInstancedMesh ? (m.geometry.index!.count / 3) * im.count : (world.root.userData.tri(m) as number) / 3; tri += t; if (m.name === 'land') land++; else if (im.isInstancedMesh) other++; else chunks++; }); return { chunks, land, models: other, tris: Math.round(tri), calls: gfx.stats.drawCalls, allTris: gfx.stats.triangles }; });
function fakeProps(): any {
  const list: { t: string; m: THREE.Matrix4; tint?: number }[] = [], o = new THREE.Object3D();
  return { add(t: string, p: any, h: number, s = 1, tint?: number) { o.position.set(p.x, p.y, p.z); o.rotation.set(0, h, 0); o.scale.setScalar(s); o.updateMatrix(); list.push({ t, m: o.matrix.clone(), tint }); return list.length - 1; }, list, build() { const by = new Map<string, typeof list>(); for (const p of list) (by.get(p.t) ?? by.set(p.t, []).get(p.t)!).push(p); for (const [t, l] of by) { if (!assets.has('p_' + t)) { console.warn('no prop mesh', t); continue; } const im = new THREE.InstancedMesh(assets.mesh('p_' + t).geometry, midnight('prop'), l.length); l.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, new THREE.Color(p.tint ?? [0xff5a3c, 0x3cb4ff, 0xffc83c, 0x7dff6a][i % 4])); }); im.computeBoundingSphere(); im.name = 'prop-' + t; gfx.scene.add(im); gfx.castShadow(im); } } };
}
const packs = import.meta.glob<string>('../../../public/assets/map_*.bin', { query: '?url', import: 'default', eager: true });
async function boot(): Promise<void> {
  try { U.uTex.value = await (await import('../../render/textures')).loadTextureArray(gfx.renderer); } catch (e) { console.warn('textures', (e as Error).message); }
  for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  for (const u of Object.values(packs)) try { assets.addPack(await (await fetch(u)).arrayBuffer()); } catch (e) { console.warn('pack', u, (e as Error).message); }
  let props: any; if (Q.get('props') !== '0') { assets.addPack(await (await fetch('./assets/props.bin')).arrayBuffer()); props = fakeProps(); }
  const mods = import.meta.glob<Record<string, unknown>>('./*.ts'), list: DistrictModule[] = []; for (const n of (Q.get('d') ?? 'glasshouse,ring').split(',')) { const m = (await mods[`./${n}.ts`]?.())?.[n] as DistrictModule | undefined; if (m) list.push(m); else console.warn('no module', n); }
  world = new World({ gfx, props, assets } as unknown as Partial<Game>, true, list); props?.build(); w.world = world; w.gfx = gfx; w.U = U; w.THREE = THREE; if (world.graph.problems.length) console.warn('graph: ' + world.graph.problems.join(' | '));
  w.view(location.hash.slice(1) in VIEWS ? location.hash.slice(1) : 'hill'); w.__ready = true; info.textContent = navigator.webdriver ? '' : JSON.stringify(world.stats); if (!navigator.webdriver) loop();
}
const keys = new Set<string>(); addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('pointermove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } }); addEventListener('resize', () => gfx.resize());
let last = performance.now(); function loop(): void { requestAnimationFrame(loop); const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; const v = (keys.has('ShiftLeft') ? 160 : 35) * dt, f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); if (keys.has('KeyW')) pos.addScaledVector(f, v); if (keys.has('KeyS')) pos.addScaledVector(f, -v); if (keys.has('KeyD')) pos.addScaledVector(r, v); if (keys.has('KeyA')) pos.addScaledVector(r, -v); if (keys.has('KeyE')) pos.y += v; if (keys.has('KeyQ')) pos.y -= v; frame(dt); }
boot().catch((e) => { console.error(e); info.textContent = String(e); w.__ready = true; throw e; });
