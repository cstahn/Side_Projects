/**
 * Test page for the ring, the hill, terrain and horizon (ring-dev.html). Not part of the game build.
 *   ?d=ring,hill,glasshouse   which modules to build (default ring,hill)     ?props=0  no props    ?hour=0..24
 *   WASD + drag = fly, Q/E, Shift = fast.
 *   window.road('ring-toll', 120)        driver's view 120 m along a road, forwards; road(id, s, -1) the other way; 4th = metres to the side, 5th = camera height
 *   window.eye(x,y,z, tx,ty,tz, fov)     free camera     window.views / view(name)     window.stat()   what is drawn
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
const VIEWS: Record<string, [P3, P3, number?]> = { top: [[0, 1500, 60], [0, 0, 0], 60], south: [[0, 90, 640], [0, 10, 300], 60], north: [[-60, 60, -560], [60, 10, -300], 62], hillcut: [[520, 40, -40], [566, 14, 60], 60], lookout: [[770, 86, 10], [300, 10, 0], 64], over: [[-620, 160, 620], [0, 0, 0], 55] };
function setCam(p: P3, t: P3, fov = 64): void { pos.set(...p); tgt.set(...t); const d = tgt.clone().sub(pos).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); cam.fov = fov; cam.updateProjectionMatrix(); gfx.pipe.cut = true; }
function frame(dt = 0.016): void { cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); gfx.mirrorY = world.groundY(pos.x, pos.z); gfx.begin(); world.fixedUpdate(dt); world.update(dt); w.__tick?.(dt); gfx.update(dt, dt); gfx.render(dt); }
const show = (n = 3) => { for (let i = 0; i < n; i++) frame(); return stat(); };
w.eye = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 64) => { setCam([x, y, z], [a, b, c], fov); return show(); };
w.view = (n: string) => { const v = VIEWS[n]; setCam(...v); return show(); }; w.views = Object.keys(VIEWS);
w.road = (id: string, s: number, way = 1, off?: number, up = 2.7) => {
  const segs = world.graph.segments.filter((q) => q.road === id); let q = segs[0], r = s; for (const c of segs) { q = c; const l = lengthOf(c.pts); if (r <= l || c === segs[segs.length - 1]) break; r -= l; }
  const o = off ?? (q.median / 2 + q.laneWidth * 0.5) * way, a = along(q.pts, r), L = lengthOf(q.pts), t = along(q.pts, Math.min(L, Math.max(0, r + way * 24))), P = (k: typeof a, u: number): P3 => [k.p.x - k.d.z * o, k.p.y + k.b * o + u, k.p.z + k.d.x * o]; const from = P(a, up), to = P(t, up * 0.62); if (Math.hypot(from[0] - to[0], from[2] - to[2]) < 3) { to[0] = from[0] + a.d.x * way * 20; to[2] = from[2] + a.d.z * way * 20; } setCam(from, to, 66); return show();
};
const stat = (w.stat = () => { let chunks = 0, land = 0, tri = 0, other = 0; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); world.root.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !(m.frustumCulled === false || fr.intersectsObject(m))) return; const im = m as THREE.InstancedMesh, t = im.isInstancedMesh ? (m.geometry.index!.count / 3) * im.count : (world.root.userData.tri(m) as number) / 3; tri += t; if (m.name === 'land') land++; else if (im.isInstancedMesh) other++; else chunks++; }); return { chunks, land, models: other, tris: Math.round(tri), calls: gfx.stats.drawCalls, allTris: gfx.stats.triangles, ...Object.fromEntries(Object.entries(world.stats).map(([k, v]) => [k, Math.round(v as number)])) }; });
function fakeProps(): any {
  const list: { t: string; m: THREE.Matrix4; tint?: number }[] = [], o = new THREE.Object3D();
  return { add(t: string, p: any, h: number, s = 1, tint?: number) { o.position.set(p.x, p.y, p.z); o.rotation.set(0, h, 0); o.scale.setScalar(s); o.updateMatrix(); list.push({ t, m: o.matrix.clone(), tint }); return list.length - 1; }, list, build() { const by = new Map<string, typeof list>(); for (const p of list) (by.get(p.t) ?? by.set(p.t, []).get(p.t)!).push(p); for (const [t, l] of by) { if (!assets.has('p_' + t)) continue; const im = new THREE.InstancedMesh(assets.mesh('p_' + t).geometry, midnight('prop'), l.length); l.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, new THREE.Color(p.tint ?? [0xff5a3c, 0x3cb4ff, 0xffc83c, 0x7dff6a][i % 4])); }); im.computeBoundingSphere(); im.name = 'prop-' + t; gfx.scene.add(im); gfx.castShadow(im); } } };
}
const packs = import.meta.glob<string>('../../../public/assets/map_*.bin', { query: '?url', import: 'default', eager: true });
async function boot(): Promise<void> {
  try { U.uTex.value = await (await import('../../render/textures')).loadTextureArray(gfx.renderer); } catch (e) { console.warn('textures', (e as Error).message); }
  for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  for (const u of Object.values(packs)) try { assets.addPack(await (await fetch(u)).arrayBuffer()); } catch (e) { console.warn('pack', u, (e as Error).message); }
  let props: any; if (Q.get('props') !== '0') { assets.addPack(await (await fetch('./assets/props.bin')).arrayBuffer()); props = fakeProps(); }
  const mods = import.meta.glob<Record<string, unknown>>('./*.ts'), list: DistrictModule[] = []; for (const n of (Q.get('d') ?? 'ring,hill').split(',')) { const m = (await mods[`./${n}.ts`]?.())?.[n] as DistrictModule | undefined; if (m) list.push(m); else console.warn('no module', n); }
  world = new World({ gfx, props, assets } as unknown as Partial<Game>, true, list); props?.build(); w.world = world; w.gfx = gfx; w.U = U; w.THREE = THREE; if (world.graph.problems.length) console.warn('graph: ' + world.graph.problems.join(' | '));
  setCam(...VIEWS.south); frame(); frame(); w.__ready = true; info.textContent = navigator.webdriver ? '' : JSON.stringify(world.stats); if (!navigator.webdriver) loop();
}
const keys = new Set<string>(); addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('pointermove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } }); addEventListener('resize', () => gfx.resize());
let last = performance.now(); function loop(): void { requestAnimationFrame(loop); const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; const v = (keys.has('ShiftLeft') ? 160 : 35) * dt, f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); if (keys.has('KeyW')) pos.addScaledVector(f, v); if (keys.has('KeyS')) pos.addScaledVector(f, -v); if (keys.has('KeyD')) pos.addScaledVector(r, v); if (keys.has('KeyA')) pos.addScaledVector(r, -v); if (keys.has('KeyE')) pos.y += v; if (keys.has('KeyQ')) pos.y -= v; frame(dt); }
boot().catch((e) => { console.error(e); info.textContent = String(e); w.__ready = true; throw e; });
