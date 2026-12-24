/**
 * Test page for Redrock (redrock-dev.html). Not part of the game build. Same controls as world-dev.html:
 *   WASD + mouse drag = fly, Q/E = down/up, Shift = fast, 1..9 = named views. redrock-dev.html#motel opens a view, ?props=0 leaves props out,
 *   ?all builds every district. window.view('motel') / window.eye(x, y, z, tx, ty, tz, fov) move the camera and draw. window.stat() counts.
 */
import * as THREE from 'three';
import { Gfx } from '../../render/gfx';
import { Assets } from '../../render/assets';
import { midnight, U } from '../../render/midnight';
import { World } from '../world';
import { LAYERS } from '../../render/layers';
import type { Game } from '../../core/contracts';
import { DISTRICTS } from './index';
import { redrock } from './redrock';
import { Events } from '../../core/events';
import { Rng } from '../../core/rng';
import { createSettings } from '../../core/settings';
import { createSky } from '../../render/sky';
import { createSetPieces } from '../setpieces';
import { createFx } from '../../fx/fx';
import { initRapier, Physics } from '../../physics/physics';

const w = window as any; w.__ready = false;
const Q = new URLSearchParams(location.search), canvas = document.querySelector('#gl') as HTMLCanvasElement, info = document.querySelector('#i') as HTMLElement;
if (!Q.has('all')) { DISTRICTS.length = 0; DISTRICTS.push(redrock); }
const gfx = new Gfx(canvas); gfx.autoScale = false; const assets = new Assets();
type P3 = [number, number, number];
const VIEWS: Record<string, [P3, P3, number?]> = {
  canyon: [[-300, 18.6, -572], [-180, 24, -610], 64], west: [[-705, 9.6, -400], [-660, 22, -560], 64], bend: [[-560, 15, -616], [-440, 20, -600], 64], needle: [[-420, 17, -588], [-300, 22, -572], 64], trestle: [[-230, 20, -590], [-110, 34, -628], 68], trestle2: [[-20, 24, -618], [-140, 34, -628], 68],
  motel: [[30, 25, -596], [130, 30, -650], 66], notch: [[16, 20.4, -470], [70, 28, -610], 66], forecourt: [[74, 26, -606], [110, 34, -660], 70], bay: [[250, 30, -600], [120, 30, -640], 64], east: [[330, 30, -600], [430, 32, -540], 64],
  quarry: [[470, 34, -536], [600, 44, -620], 66], yard: [[520, 37, -585], [620, 50, -640], 66], bowl: [[590, 44, -540], [590, 28, -470], 66], bowlfloor: [[560, 30, -476], [630, 34, -480], 70], haul: [[410, 70, -735], [520, 40, -625], 64],
  cliff: [[-460, 52, -724], [-340, 54, -680], 64], cliff2: [[-60, 63, -717], [80, 66, -732], 64], summit: [[200, 74, -748], [60, 20, -560], 66], cliffeast: [[560, 60.5, -710], [690, 54, -610], 64], climb: [[-742, 26, -640], [-700, 44, -745], 64], city: [[230, 90, -760], [60, 30, 0], 60],
  arroyo: [[-470, 12, -420], [-560, 12, -512], 66], river: [[-260, 16, -541], [-150, 18, -585], 66], mine: [[-296, 20, -590], [-309, 24, -650], 66], mineout: [[-60, 63, -716], [-120, 60, -760], 66], gap: [[0, 68, -745], [-6, 20, -620], 66],
  high: [[-420, 130, -380], [-60, 20, -640], 56], high2: [[330, 150, -400], [150, 20, -640], 56], high3: [[760, 130, -380], [540, 30, -600], 56], top: [[-180, 620, -560], [-180, 0, -561], 60], top2: [[420, 560, -560], [420, 0, -561], 60],
};
const cam = gfx.camera, pos = new THREE.Vector3(), tgt = new THREE.Vector3(); let yaw = 0, pitch = 0, world: World;
function setView(n: string): void { const v = VIEWS[n] ?? VIEWS.canyon; pos.set(...v[0]); tgt.set(...v[1]); const d = tgt.clone().sub(pos).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(d.y); cam.fov = v[2] ?? 64; cam.updateProjectionMatrix(); gfx.pipe.cut = true; }
let G: any, sky: any, pieces: any, fx: any; const told = new Set<string>(), safe = (f: () => void): void => { try { f(); } catch (e) { const m = (e as Error).message; if (!told.has(m)) { told.add(m); console.warn('dev:', m, (e as Error).stack?.split('\n')[1]); } } };
function frame(dt = 0.016): void { cam.position.copy(pos); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld(true); gfx.mirrorY = world.groundY(pos.x, pos.z); gfx.begin(); G.time.now += dt; G.time.real += dt; world.fixedUpdate(dt); sky?.fixedUpdate?.(dt); pieces?.fixedUpdate(dt); G.physics?.step(dt); pieces?.postPhysics(); safe(() => fx?.fixedUpdate?.(dt)); world.update(); safe(() => sky?.update?.(dt, dt, 1)); pieces?.update(dt, dt, 1); safe(() => fx?.update?.(dt, dt, 1)); gfx.update(dt, dt); gfx.render(dt); }
/** fire('trestle') sets a piece off, run(1.5) lets time pass; hour(18.5), weather('rain') change the sky. */
w.fire = (id: string) => pieces.fire(id, 0); w.run = (s: number) => { for (let i = 0; i < s * 60 - 1; i++) { G.time.now += 1 / 60; G.time.real += 1 / 60; pieces.fixedUpdate(1 / 60); G.physics.step(1 / 60); pieces.postPhysics(); if (i % 2 === 0) safe(() => fx?.update?.(1 / 30, 1 / 30, 1)); } frame(1 / 60); }; w.restore = () => pieces.restore(); w.hour = (h: number) => { sky.setHour(h); frame(); frame(); }; w.weather = (p: string) => { sky.setWeather(p, 0); for (let i = 0; i < 30; i++) sky.fixedUpdate?.(0.1); frame(); frame(); };
w.view = (n: string, frames = 2) => { setView(n); for (let i = 0; i < frames; i++) frame(); return JSON.stringify(stat()); };
w.eye = (x: number, y: number, z: number, a: number, b: number, c: number, fov = 64) => { VIEWS._ = [[x, y, z], [a, b, c], fov]; return w.view('_'); };
w.views = Object.keys(VIEWS); const stat = () => ({ calls: gfx.stats.drawCalls, tris: gfx.stats.triangles, ...world.stats });
w.stat = stat; w.gfx = gfx; w.U = U; w.THREE = THREE;

/** Minimal stand-in for the props module: same meshes, instanced, never break. */
function fakeProps(): any {
  const list: { t: string; m: THREE.Matrix4; tint?: number }[] = [], o = new THREE.Object3D();
  return { add(t: string, p: any, h: number, s = 1, tint?: number) { o.position.set(p.x, p.y, p.z); o.rotation.set(0, h, 0); o.scale.setScalar(s); o.updateMatrix(); list.push({ t, m: o.matrix.clone(), tint }); return list.length - 1; }, list, smashInRadius: () => 0, build() { const by = new Map<string, typeof list>(); for (const p of list) (by.get(p.t) ?? by.set(p.t, []).get(p.t)!).push(p); for (const [t, l] of by) { if (!assets.has('p_' + t)) { console.warn('no prop mesh', t); continue; } const im = new THREE.InstancedMesh(assets.mesh('p_' + t).geometry, midnight('prop'), l.length); l.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, new THREE.Color(p.tint ?? [0xff8fb4, 0x7fd8c0, 0xffd98a, 0x9fb8ff][i % 4])); }); im.computeBoundingSphere(); im.name = 'prop-' + t; gfx.scene.add(im); gfx.castShadow(im); gfx.reflect(im); } } };
}
async function boot(): Promise<void> {
  const mods = import.meta.glob('../../render/textures.ts'); U.uTex.value = await ((await Object.values(mods)[0]()) as any).loadTextureArray(gfx.renderer);
  for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  for (const f of ['props', 'map_redrock', 'map_rocks']) try { const q = await fetch(`./assets/${f}.bin`); if (q.ok) assets.addPack(await q.arrayBuffer()); } catch (e) { console.warn(f, (e as Error).message); }
  const props = Q.get('props') === '0' ? undefined : fakeProps(); await initRapier(); const events = new Events(); G = { gfx, props, assets, events, rng: new Rng(1), settings: createSettings(), time: { now: 0, real: 0, scale: 1, frame: 0 }, playing: true, physics: new Physics(events), haptics: { pulse() {} }, audio: { play() {} }, vehicles: { list: [], player: undefined, defs: {}, byId() {}, nearby: () => [] }, score: { mayhem: 0, streak: { count: 0 } }, camera: { focus: null, addShake() {}, kick() {}, cut() {} }, input: { pressed: () => false }, ui: { callout() {} } }; world = new World(G as Partial<Game>); G.world = world; try { sky = createSky(G); G.sky = sky; sky.autoWeather = false; sky.setHour(0); sky.setWeather('clear', 0); } catch (e) { console.warn('sky', (e as Error).message); } G.setpieces = pieces = createSetPieces(G); try { G.fx = fx = createFx(G); } catch (e) { console.warn('fx', (e as Error).message); } props?.build(); w.world = world; setView(location.hash.slice(1) || 'canyon'); frame(); frame(); w.__ready = true; info.textContent = navigator.webdriver ? '' : JSON.stringify(world.stats);
  if (!navigator.webdriver) loop();
}
const keys = new Set<string>(); addEventListener('keydown', (e) => { keys.add(e.code); const n = +e.key; if (n) setView(w.views[n - 1]); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('pointermove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } }); addEventListener('resize', () => gfx.resize());
let last = performance.now(); function loop(): void { requestAnimationFrame(loop); const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; const v = (keys.has('ShiftLeft') ? 90 : 25) * dt, f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); if (keys.has('KeyW')) pos.addScaledVector(f, v); if (keys.has('KeyS')) pos.addScaledVector(f, -v); if (keys.has('KeyD')) pos.addScaledVector(r, v); if (keys.has('KeyA')) pos.addScaledVector(r, -v); if (keys.has('KeyE')) pos.y += v; if (keys.has('KeyQ')) pos.y -= v; frame(dt); }
boot().catch((e) => { console.error(e); info.textContent = String(e); w.__ready = true; throw e; });
