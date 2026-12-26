/**
 * Test page for RUSTWATER alone (rustwater-dev.html), with the real props, set pieces and sky colours. Not part of the game build.
 *   #quay opens a view, window.views lists them, WASD + mouse drag = fly, 1..9 = views, F G B = fire bridge, gantry, depot
 *   view('quay') draws it, sheet() returns every view's numbers, fire('rwgantry'), run(seconds)
 */
import * as THREE from 'three';
import type { Game } from '../../core/contracts';
import { Events } from '../../core/events';
import { Rng } from '../../core/rng';
import { initRapier, Physics } from '../../physics/physics';
import { Assets, grabPack } from '../../render/assets';
import { Gfx } from '../../render/gfx';
import { LAYERS } from '../../render/layers';
import { U } from '../../render/midnight';
import { createSky } from '../../render/sky';
import { loadTextureArray } from '../../render/textures';
import { mat, WorldBuilder } from '../builder';
import { createProps } from '../props';
import { createSetPieces } from '../setpieces';
import { World } from '../world';
import { DISTRICTS } from './index';
import { rustwater } from './rustwater';

const w = window as any; w.__ready = false; const Q = new URLSearchParams(location.search), canvas = document.querySelector('#gl') as HTMLCanvasElement, info = document.querySelector('#i') as HTMLElement;
if (!Q.has('all')) DISTRICTS.splice(0, DISTRICTS.length, rustwater); else if (!DISTRICTS.includes(rustwater)) DISTRICTS.push(rustwater);
type P3 = [number, number, number];
/** eye, target, field of view. Driver views are 2.6 m up in the right-hand lane. */
export const VIEWS: Record<string, [P3, P3, number?]> = {
  quay: [[-868, 3.6, 92], [-874, 8, -40], 64], bridge: [[-868, 3.6, 60], [-872, 14, 200], 64], jump: [[-872, 14, 178], [-872, 12, 240], 66], south: [[-876, 3.6, 380], [-871, 12, 220], 64], canal: [[-812, 3.4, 160], [-690, 7, 196], 66], ship: [[-700, 4, 118], [-700, 6, 200], 62], hold: [[-701, 5, 184], [-700, 5, 240], 70], market: [[-692, 3.4, 51], [-600, 5, 49], 62],
  alley: [[-690, 3.4, 578], [-600, 5, 578], 66], coaster: [[-868, 3.6, 432], [-884, 7, 520], 64], channel: [[-876, 3.6, 330], [-960, 2, 250], 66], row: [[-552, 3.6, 330], [-548, 5, 400], 66],
  maze: [[-791, 3.4, -16], [-791, 6, -120], 66], maze2: [[-856, 3.4, -104], [-740, 7, -106], 66], pocket: [[-754, 3.4, -146], [-752, 6, -60], 68], shed: [[-694, 3.6, -108], [-620, 5, -108], 64], rail: [[-716, 3.6, 34], [-800, 6, 26], 64], dock: [[-862, 4.4, 349], [-760, 2, 356], 66], dockfloor: [[-818, -1.4, 347], [-740, 3, 362], 68], breakers: [[-692, 3.6, 392], [-600, 7, 398], 64], depot: [[-790, 3.6, 443], [-640, 9, 480], 62], tanks: [[-662, 4, 505], [-615, 9, 520], 66], salt: [[-757, 3.4, 540], [-757, 7, 620], 64], harbour: [[-618, 4, 676], [-520, 4, 716], 64], haddock: [[-690, 3.4, 652], [-560, 6, 660], 62],
  entry: [[-486, 9, -296], [-640, 6, -190], 62], rock: [[-697, 9, -318], [-704, 6, -180], 62], gate: [[-505, 4, 32], [-640, 10, -8], 62], customs: [[-545, 3.6, 150], [-551, 7, -40], 62], ringsouth: [[-405, 4, 420], [-560, 12, 450], 62], lock: [[-540, 5, 240], [-620, 6, 196], 64],
  above: [[-560, 170, 420], [-740, 0, 130], 56], north: [[-1010, 120, -220], [-740, 0, 60], 56], top: [[-700, 620, 240], [-700, 0, 239], 74], sea: [[-1010, 26, 330], [-840, 14, 120], 56], high: [[-790, 60, 330], [-690, 10, 180], 60],
};
const gfx = new Gfx(canvas); gfx.autoScale = false; const cam = gfx.camera, pos = new THREE.Vector3(), tgt = new THREE.Vector3(); let yaw = 0, pitch = 0, S: any[] = [], g: any;
function setView(n: string): void { const v = VIEWS[n] ?? VIEWS.quay; pos.set(...v[0]); tgt.set(...v[1]); const d = tgt.clone().sub(pos).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); cam.fov = v[2] ?? 64; cam.updateProjectionMatrix(); gfx.pipe.cut = true; }
function sim(dt: number): void { for (const s of S) s.fixedUpdate?.(dt); g.physics.step(dt); for (const s of S) s.postPhysics?.(dt); g.time.now += dt; }
function frame(dt = 1 / 60): void { cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld(true); const y = g.world.groundY(pos.x, pos.z); gfx.mirrorY = Math.max(-2, y); gfx.begin(); g.time.real += dt; for (const s of S) s.update?.(dt, dt, 1); gfx.update(dt, dt); gfx.render(dt); }
const stat = () => ({ calls: gfx.stats.drawCalls, tris: gfx.stats.triangles, mirror: gfx.stats.mirrorCalls, shadow: gfx.stats.shadowCalls });
w.view = (n: string, frames = 3) => { setView(n); cam.position.copy(pos); g.sky.setHour(g.sky.w.hour); for (let i = 0; i < frames; i++) { sim(1 / 60); frame(); } return stat(); }; w.eye = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 64) => { VIEWS._ = [[x, y, z], [a, b, c], fov]; return w.view('_'); };
w.views = Object.keys(VIEWS); w.sheet = () => Object.fromEntries(w.views.map((n: string) => [n, w.view(n)])); w.fire = (id: string) => g.setpieces.fire(id, 1); w.run = (s: number) => { for (let i = 0; i < s * 60; i++) sim(1 / 60); frame(); frame(); return stat(); }; w.hour = (h: number) => { g.sky.setHour(h); frame(); }; w.weather = (p: string) => { g.sky.setWeather(p, 0); frame(); };
async function boot(): Promise<void> {
  await initRapier(); const assets = new Assets(), packs = import.meta.glob<string>('../../../public/assets/map_*.bin', { query: '?url', import: 'default', eager: true }); assets.addPack(await grabPack('./assets/props.bin')); for (const u of Object.values(packs)) assets.addPack(await grabPack(u));
  U.uTex.value = await loadTextureArray(gfx.renderer); for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  const events = new Events(); g = { events, rng: new Rng(5), time: { now: 0, real: 0, scale: 1, frame: 0 }, assets, gfx, physics: new Physics(events), playing: true, paused: false, settings: { v: { flashes: true, slowmo: true, shake: 1 } }, vehicles: { list: [], player: null, byId: () => undefined, kick() {}, wreck() {}, damage() {} }, camera: { focus: null } } as unknown as Game;
  g.props = createProps(g); g.setpieces = createSetPieces(g); g.world = new World(g); g.sky = createSky(g); g.sky.autoWeather = false; g.sky.setHour(0); g.sky.setWeather('clear', 0); g.sky.at = 'rustwater'; S = [g.world, g.sky, g.props, g.setpieces]; w.g = g;
  if (!Q.has('all') && !Object.keys(import.meta.glob('../horizon.ts')).length) { const b = new WorldBuilder(); b.group(0, () => b.quad({ x: -1400, y: -2, z: 1400 }, { x: 0, y: -2, z: 1400 }, { x: 0, y: -2, z: -1400 }, { x: -1400, y: -2, z: -1400 }, mat(0x0e2c32, { kind: 12, gloss: 1, variant: 'road' }))); for (const c of b.finish()) { const m = new THREE.Mesh(c.geometry, gfx.material(c.variant)); m.frustumCulled = false; gfx.scene.add(m); } } // stand-in until horizon.ts brings the sea
  setView(location.hash.slice(1) || 'quay'); for (let i = 0; i < 3; i++) { sim(1 / 60); frame(); } w.__ready = true; info.textContent = navigator.webdriver ? '' : JSON.stringify(g.world.stats); if (!navigator.webdriver) loop();
}
const keys = new Set<string>(); addEventListener('keydown', (e) => { keys.add(e.code); const n = +e.key; if (n) setView(w.views[n - 1]); const f = ({ KeyF: 'rwbridge', KeyG: 'rwgantry', KeyB: 'rwdepot' } as Record<string, string>)[e.code]; if (f) w.fire(f); if (e.code === 'KeyR') g.setpieces.restore(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('pointermove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } }); addEventListener('resize', () => gfx.resize());
let last = performance.now(); function loop(): void { requestAnimationFrame(loop); const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; const v = (keys.has('ShiftLeft') ? 90 : 25) * dt, f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); if (keys.has('KeyW')) pos.addScaledVector(f, v); if (keys.has('KeyS')) pos.addScaledVector(f, -v); if (keys.has('KeyD')) pos.addScaledVector(r, v); if (keys.has('KeyA')) pos.addScaledVector(r, -v); if (keys.has('KeyE')) pos.y += v; if (keys.has('KeyQ')) pos.y -= v; sim(1 / 60); frame(dt); }
boot().catch((e) => { console.error(e); info.textContent = String(e); w.__ready = true; throw e; });
