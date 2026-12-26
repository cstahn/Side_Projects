/**
 * Test page for Candy Coast (candy-dev.html). Not part of the game build. Same controls as world-dev.html:
 *   WASD + mouse drag = fly, Q/E = down/up, Shift = fast, 1..9 = named views. candy-dev.html#pier opens a view, ?props=0 leaves props out,
 *   ?all builds every district. ?game runs the whole real game (window.__wl) on Candy Coast alone. window.view('pier') / window.eye(x, y, z, tx, ty, tz, fov) move the camera and draw. window.stat() counts.
 */
import * as THREE from 'three';
import { Gfx } from '../../render/gfx';
import { Assets } from '../../render/assets';
import { midnight, U } from '../../render/midnight';
import { World } from '../world';
import { LAYERS } from '../../render/layers';
import type { Game } from '../../core/contracts';
import { DISTRICTS } from './index';
import { candy } from './candy';

const w = window as any; w.__ready = false;
const Q = new URLSearchParams(location.search), canvas = document.querySelector('#gl') as HTMLCanvasElement, info = document.querySelector('#i') as HTMLElement;
if (!Q.has('all')) { DISTRICTS.length = 0; DISTRICTS.push(candy); }
const gfx = Q.has('game') ? (null as unknown as Gfx) : new Gfx(canvas); if (gfx) gfx.autoScale = false; const assets = new Assets();
type P3 = [number, number, number];
const VIEWS: Record<string, [P3, P3, number?]> = {
  boulevard: [[120, 6.6, 763], [20, 9, 752], 64], west: [[-182, 6.6, 750], [-60, 9, 752], 64], parade: [[60, 9.6, 548], [60, 8, 700], 60], wheel: [[62, 7, 700], [60, 22, 850], 66], pier: [[60, 8, 800], [60, 14, 900], 70], pierend: [[40, 8, 960], [60, 20, 840], 66],
  parlour: [[278, 6.6, 762], [312, 13, 732], 66], brain: [[230, 7, 758], [310, 12, 740], 60], market: [[34, 9, 640], [-40, 8, 610], 68], marzipan: [[-150, 10, 578], [-60, 9, 562], 66], needle: [[139, 10, 572], [139, 7, 680], 64], dodgems: [[139, 7, 790], [139, 9, 720], 64], hall: [[125, 6.4, 690], [140, 6, 730], 72], roof: [[139, 15, 700], [139, 13, 790], 66],
  thread: [[-190, 8.4, 620], [-80, 7, 621], 66], drain: [[214, 9.5, 598], [214, 0.6, 680], 66], tunnel: [[214, 2.6, 700], [214, 1.4, 780], 70], linen: [[-180, 6.6, 664], [0, 7, 664], 64], pool: [[334, 7, 676], [334, 4, 705], 70], sherbet: [[285, 9, 600], [288, 7, 760], 64],
  beach: [[190, 3.4, 800], [90, 6, 830], 66], run: [[-150, 1.6, 838], [60, 4, 838], 64], under: [[104, 1.8, 824], [-60, 1.5, 824], 70], golf: [[-60, 7, 772], [-140, 6, 776], 66], lido: [[330, 3, 806], [250, 6, 770], 66], light: [[640, 4, 760], [716, 16, 812], 66], plank: [[0, 7, 941], [-120, 5, 898], 66], east: [[430, 6.6, 757], [600, 9, 730], 64], coast: [[700, 7.4, 652], [560, 14, 760], 62], hillroad: [[790, 10, 500], [700, 8, 660], 62],
  high: [[-120, 60, 900], [120, 10, 740], 56], above: [[150, 230, 1010], [150, 0, 720], 56], top: [[150, 520, 690], [150, 0, 689], 60], town: [[-60, 44, 540], [40, 4, 680], 60], ferris: [[150, 6, 900], [60, 22, 850], 60],
};
const cam = gfx?.camera, pos = new THREE.Vector3(), tgt = new THREE.Vector3(); let yaw = 0, pitch = 0, world: World;
function setView(n: string): void { const v = VIEWS[n] ?? VIEWS.boulevard; pos.set(...v[0]); tgt.set(...v[1]); const d = tgt.clone().sub(pos).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); cam.fov = v[2] ?? 64; cam.updateProjectionMatrix(); gfx.pipe.cut = true; }
function frame(dt = 0.016): void { cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); gfx.mirrorY = world.groundY(pos.x, pos.z); gfx.begin(); world.fixedUpdate(dt); world.update(); gfx.update(dt, dt); gfx.render(dt); }
w.view = (n: string, frames = 2) => { setView(n); for (let i = 0; i < frames; i++) frame(); return JSON.stringify(stat()); };
w.eye = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 64) => { VIEWS._ = [[x, y, z], [a, b, c], fov]; return w.view('_'); };
w.views = Object.keys(VIEWS); const stat = () => ({ calls: gfx.stats.drawCalls, tris: gfx.stats.triangles, ...world.stats });
w.stat = stat; w.gfx = gfx; w.U = U; w.THREE = THREE;

/** Minimal stand-in for the props module: same meshes, instanced, never break. */
function fakeProps(): any {
  const list: { t: string; m: THREE.Matrix4; tint?: number }[] = [], o = new THREE.Object3D();
  return { add(t: string, p: any, h: number, s = 1, tint?: number) { o.position.set(p.x, p.y, p.z); o.rotation.set(0, h, 0); o.scale.setScalar(s); o.updateMatrix(); list.push({ t, m: o.matrix.clone(), tint }); return list.length - 1; }, list, build() { const by = new Map<string, typeof list>(); for (const p of list) (by.get(p.t) ?? by.set(p.t, []).get(p.t)!).push(p); for (const [t, l] of by) { if (!assets.has('p_' + t)) { console.warn('no prop mesh', t); continue; } const im = new THREE.InstancedMesh(assets.mesh('p_' + t).geometry, midnight('prop'), l.length); l.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, new THREE.Color(p.tint ?? [0xff8fb4, 0x7fd8c0, 0xffd98a, 0x9fb8ff][i % 4])); }); im.computeBoundingSphere(); im.name = 'prop-' + t; gfx.scene.add(im); gfx.castShadow(im); gfx.reflect(im); } } };
}
async function boot(): Promise<void> {
  const mods = import.meta.glob('../../render/textures.ts'); U.uTex.value = await ((await Object.values(mods)[0]()) as any).loadTextureArray(gfx.renderer);
  for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  for (const f of ['props', 'map_candy', 'map_candytown', 'map_more']) try { const q = await fetch(`./assets/${f}.bin`); if (q.ok) assets.addPack(await q.arrayBuffer()); } catch (e) { console.warn(f, (e as Error).message); }
  const props = Q.get('props') === '0' ? undefined : fakeProps(); world = new World({ gfx, props, assets } as unknown as Partial<Game>); props?.build(); w.world = world; setView(location.hash.slice(1) || 'boulevard'); frame(); frame(); w.__ready = true; info.textContent = navigator.webdriver ? '' : JSON.stringify(world.stats);
  if (!navigator.webdriver) loop();
}
const keys = new Set<string>(); addEventListener('keydown', (e) => { keys.add(e.code); const n = +e.key; if (n) setView(w.views[n - 1]); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('pointermove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } }); addEventListener('resize', () => gfx?.resize());
let last = performance.now(); function loop(): void { requestAnimationFrame(loop); const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; const v = (keys.has('ShiftLeft') ? 90 : 25) * dt, f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); if (keys.has('KeyW')) pos.addScaledVector(f, v); if (keys.has('KeyS')) pos.addScaledVector(f, -v); if (keys.has('KeyD')) pos.addScaledVector(r, v); if (keys.has('KeyA')) pos.addScaledVector(r, -v); if (keys.has('KeyE')) pos.y += v; if (keys.has('KeyQ')) pos.y -= v; frame(dt); }
/** The start screen and the game loop of index.html, with only this district on the map. */
async function game(): Promise<void> {
  DISTRICTS.length = 0; DISTRICTS.push({ ...candy, build(b, g, r) { const o = candy.build(b, g, r); b.spawn('start', -96, 759, -Math.PI / 2, 4); return o; } });
  const page = new DOMParser().parseFromString(await (await fetch('./index.html')).text(), 'text/html'); document.querySelectorAll('style').forEach((q) => q.remove()); document.head.append(...page.head.querySelectorAll('style')); page.body.querySelectorAll('script').forEach((q) => q.remove()); document.body.replaceChildren(...page.body.childNodes); await import('../../main');
}
(Q.has('game') ? game() : boot()).catch((e) => { console.error(e); info.textContent = String(e); w.__ready = true; throw e; });
