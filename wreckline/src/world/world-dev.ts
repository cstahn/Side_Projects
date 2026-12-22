/**
 * Test page for the world (world-dev.html). Not part of the game build.
 *   WASD + mouse drag = fly, Q/E = down/up, Shift = fast, 1..9 = named views
 *   world-dev.html#avenue opens a view. window.view('plaza') moves the camera and draws one frame. ?props=0 leaves the props out.
 */
import * as THREE from 'three';
import { Gfx } from '../render/gfx';
import { Assets } from '../render/assets';
import { midnight, U } from '../render/midnight';
import { World } from './world';
import { LAYERS } from '../render/layers';
import type { Game } from '../core/contracts';

const w = window as any; w.__ready = false;
const Q = new URLSearchParams(location.search), canvas = document.querySelector('#gl') as HTMLCanvasElement, info = document.querySelector('#i') as HTMLElement;
const gfx = new Gfx(canvas); gfx.autoScale = false; const assets = new Assets();
type P3 = [number, number, number];
/** eye, target, field of view */
const VIEWS: Record<string, [P3, P3, number?]> = {
  start: [[8, 2.6, 184], [6, 2.2, 150], 66], stall: [[9.5, 2.4, 146], [6, 2, 110], 66], avenue: [[4, 2.6, 92], [0, 6, 0], 64], crossing: [[9, 2.4, 32], [-8, 9, -40], 68], crane: [[-4, 3, 0], [16, 10, -60], 66],
  plaza: [[-14, 3, -10], [-60, 7, -62], 66], plaza2: [[-70, 3.2, -92], [-40, 6, -20], 66], alley: [[-14, 2.6, 54], [-60, 4, 55], 66], alley2: [[-108, 2.6, 65.5], [-70, 4.2, 57], 66], ramp: [[94, 3, 104], [94, 5, 60], 66], roof: [[94, 9.8, 44], [92, 12, -30], 66], garage: [[46, 2.6, 54], [80, 2.6, 54], 66], landing: [[94, 6, 6], [92, 4, -50], 66],
  site: [[14, 3, -34], [70, 8, -60], 66], tanner: [[-146, 2.6, 96], [-146, 6, 0], 64], skyway: [[-84, 11, 211], [-20, 9.5, 205], 66], jump: [[0, 12.5, 146], [0, 8, 60], 66], skyjump: [[2, 2.6, 90], [0, 8, 140], 66], north: [[3, 2.6, -90], [0, 9, -170], 64], tunnel: [[0, 3, -150], [0, 4, -180], 60], west: [[-160, 2.6, 16], [-210, 5, 21], 64], east: [[158, 3, -7], [214, 6, -12], 64], beacon: [[146, 2.6, -100], [146, 8, 0], 64], canal: [[-120, 2.6, 113], [0, 6, 111], 64], halogen: [[-120, 2.6, -106], [0, 7, -112], 64], yard: [[-14, 3, 162], [-70, 4, 175], 66],
  above: [[-150, 150, 230], [10, 0, 0], 50], top: [[0, 480, 30], [0, 0, 26], 60], high: [[-40, 60, 150], [20, 10, -40], 60], corner: [[-2, 2.4, -6], [26, 6, 22], 70], marquee: [[-52, 2.6, -36], [-97, 13, -50], 72], motorway: [[-190, 11, 228], [0, 11, 226], 64], roofrun: [[94, 4.5, 76], [94, 9, 30], 66], lumen: [[-122, 2.6, 12], [0, 8, 0], 64], court: [[8, 2.6, 54], [62, 4, 54], 66],
};
const cam = gfx.camera, pos = new THREE.Vector3(), tgt = new THREE.Vector3(); let yaw = 0, pitch = 0, world: World;
function setView(n: string): void { const v = VIEWS[n] ?? VIEWS.avenue; pos.set(...v[0]); tgt.set(...v[1]); const d = tgt.clone().sub(pos).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); cam.fov = v[2] ?? 64; cam.updateProjectionMatrix(); gfx.pipe.cut = true; }
function frame(dt = 0.016): void { cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); gfx.mirrorY = pos.y > 8 && pos.z > 120 ? 8.5 : 0; gfx.begin(); world.fixedUpdate(dt); world.update(); gfx.update(dt, dt); gfx.render(dt); }
w.view = (n: string, frames = 2) => { setView(n); for (let i = 0; i < frames; i++) frame(); return stat(); };
w.eye = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 64) => { VIEWS._ = [[x, y, z], [a, b, c], fov]; return w.view('_'); };
w.views = Object.keys(VIEWS); const stat = () => { gfx.renderer.info.reset(); gfx.renderer.setRenderTarget(null); let vis = 0, tri = 0; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); world.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && fr.intersectsObject(m)) { vis++; tri += (world.root.userData.tri?.(m) ?? m.geometry.index!.count) / 3; } }); return { worldCalls: vis, worldTris: Math.round(tri), allCalls: gfx.stats.drawCalls, allTris: gfx.stats.triangles, ...world.stats }; };
w.stat = stat; w.gfx = gfx; w.U = U; w.THREE = THREE;

/** Minimal stand-in for the props module: same meshes, instanced, never break. */
function fakeProps(): Game['props'] {
  const list: { t: string; m: THREE.Matrix4; tint?: number }[] = []; const o = new THREE.Object3D();
  return { add(t: string, p: any, h: number, s = 1, tint?: number) { o.position.set(p.x, p.y, p.z); o.rotation.set(0, h, 0); o.scale.setScalar(s); o.updateMatrix(); list.push({ t, m: o.matrix.clone(), tint }); return list.length - 1; }, list, build() { const by = new Map<string, typeof list>(); for (const p of list) (by.get(p.t) ?? by.set(p.t, []).get(p.t)!).push(p); for (const [t, l] of by) { if (!assets.has('p_' + t)) { console.warn('no prop mesh', t); continue; } const im = new THREE.InstancedMesh(assets.mesh('p_' + t).geometry, midnight('prop'), l.length); l.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, new THREE.Color(p.tint ?? [0xff5a3c, 0x3cb4ff, 0xffc83c, 0x7dff6a][i % 4])); }); im.computeBoundingSphere(); im.name = 'prop-' + t; gfx.scene.add(im); gfx.castShadow(im); gfx.reflect(im); } } } as any;
}
async function boot(): Promise<void> {
  const mods = { ...import.meta.glob('../render/textures.ts') }, load = Object.values(mods)[0];
  if (load) try { U.uTex.value = await ((await load()) as any).loadTextureArray(gfx.renderer); } catch (e) { console.warn('textures', (e as Error).message); }
  for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  let props: any; if (Q.get('props') !== '0') { assets.addPack(await (await fetch('./assets/props.bin')).arrayBuffer()); props = fakeProps(); }
  world = new World({ gfx, props } as Partial<Game>); props?.build(); w.world = world; setView(location.hash.slice(1) || 'avenue'); frame(); frame(); w.__ready = true; info.textContent = navigator.webdriver ? '' : JSON.stringify(world.stats);
  if (!navigator.webdriver) loop();
}
const keys = new Set<string>(); addEventListener('keydown', (e) => { keys.add(e.code); const n = +e.key; if (n) setView(w.views[n - 1]); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('pointermove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } }); addEventListener('resize', () => gfx.resize());
let last = performance.now(); function loop(): void { requestAnimationFrame(loop); const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; const v = (keys.has('ShiftLeft') ? 90 : 25) * dt, f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); if (keys.has('KeyW')) pos.addScaledVector(f, v); if (keys.has('KeyS')) pos.addScaledVector(f, -v); if (keys.has('KeyD')) pos.addScaledVector(r, v); if (keys.has('KeyA')) pos.addScaledVector(r, -v); if (keys.has('KeyE')) pos.y += v; if (keys.has('KeyQ')) pos.y -= v; frame(dt); }
boot().catch((e) => { console.error(e); info.textContent = String(e); w.__ready = true; throw e; });
