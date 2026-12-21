/**
 * Test street for sky, weather and effects, with a pretend Game around them. Open fx-dev.html and use the console:
 *   dev.hour(0) dev.weather('storm', 0) dev.cam('chase'|'side'|'wide'|'sky'|'low'|'close') dev.step(frames, dt)
 *   dev.scene('drift'|'speed'|'park'|'crash'|'explode'|'boost'|'scrape'|'traffic')   sets cars, speeds and camera
 *   dev.burst('confetti', {power: 2}) dev.crash(force) dev.explode(radius) dev.strike(dist) dev.stats()
 *   dev.g is the pretend game: dev.g.events.emit('land', {...}) and so on.  ?live=1 runs in real time.
 */
import * as THREE from 'three';
import type { Game, LampDef } from '../core/contracts';
import type { DistrictId, FxKind, V3, Vehicle } from '../core/types';
import { Events } from '../core/events';
import { Rng } from '../core/rng';
import { quatFromHeading, rotate, set, v3 } from '../core/math';
import { Assets } from '../render/assets';
import { Gfx } from '../render/gfx';
import { Kind } from '../render/kinds';
import { identityParts, midnight, U } from '../render/midnight';
import { createSky, type Preset } from '../render/sky';
import { DEFS } from '../vehicle/defs';
import { createFx } from './fx';

declare global { interface Window { __ready?: boolean; dev: any } }
window.__ready = false; const Q = new URLSearchParams(location.search), canvas = document.querySelector('canvas')!, gfx = new Gfx(canvas); gfx.autoScale = false; gfx.quality = (Q.get('q') as any) ?? 'high'; gfx.resize();

// ------------------------------------------------------------------ stand-in textures (1 asphalt, 2 windows, 3 concrete)
function textures(): void {
  const N = 256, L = 32, d = new Uint8Array(N * N * L * 4), rnd = new Rng(3); const P = Array.from({ length: 4096 }, () => rnd.next()); const n = (x: number, y: number, w: number): number => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const m = (a: number, b: number): number => P[((a % w) + w) % w + (((b % w) + w) % w) * 64]; return (m(i, j) * (1 - u) + m(i + 1, j) * u) * (1 - v) + (m(i, j + 1) * (1 - u) + m(i + 1, j + 1) * u) * v; };
  for (let l = 0; l < L; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = (l * N * N + j * N + i) * 4, x = i / N, y = j / N, f = n(x * 6, y * 6, 6) * .5 + n(x * 13, y * 13, 13) * .3 + n(x * 40, y * 40, 40) * .2, g = P[(i * 7 + j * 131) & 4095]; let r = 128, a = 0, b = 0, q = 0;
    if (l === 1) { r = 96 + f * 44 + g * 26; a = Math.max(0, Math.min(255, (n(x * 4, y * 4, 4) * .6 + n(x * 9, y * 9, 9) * .4 - .28) * 430)); } else if (l === 2) { const u = x * 4 % 1, v = y * 4 % 1, win = u > .16 && u < .84 && v > .24 && v < .84; r = win ? 60 : 118 + f * 26; b = win ? 200 + 55 * (v > .3 ? 1 : .6) - (Math.abs(u - .5) < .02 ? 160 : 0) : 0; a = win ? 230 : 40; } else if (l === 3) { r = 104 + f * 46 + g * 14; q = f > .62 ? 90 : 0; a = 30; }
    d[o] = r; d[o + 1] = q; d[o + 2] = b; d[o + 3] = a;
  }
  const t = new THREE.DataArrayTexture(d, N, N, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.uTex.value = t;
}
// ------------------------------------------------------------------ geometry
class Sink {
  p: number[] = []; n: number[] = []; c: number[] = []; m: number[] = []; uv: number[] = []; c2: number[] = []; i: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], col: number, o: { kind?: number; gloss?: number; glow?: number; layer?: number; us?: number; vs?: number; seed?: number; ao?: number } = {}): void {
    const k = this.p.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], l = Math.hypot(nx, ny, nz), lu = Math.hypot(...u) / (o.us ?? 8), lv = Math.hypot(...v) / (o.vs ?? 8);
    [a, b, c, d].forEach((q, e) => { this.p.push(...q); this.n.push(nx / l, ny / l, nz / l); this.c.push(col >> 16, (col >> 8) & 255, col & 255, 255 * (o.ao ?? 1)); this.m.push(o.kind ?? 0, o.gloss ?? 0, o.glow ?? 0, 0); this.uv.push(e === 1 || e === 2 ? lu : 0, e > 1 ? lv : 0); this.c2.push(o.seed ?? 30, 28, 40, o.layer ?? 0); }); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number, o: Parameters<Sink['quad']>[5] = {}): void { const q = (a: number[], b: number[], c: number[], d: number[]): void => this.quad(a, b, c, d, col, o); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); }
  mesh(v: 'world' | 'road'): THREE.Mesh { const g = new THREE.BufferGeometry(), F = (a: number[], n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.m), 4)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(this.c2), 4)); g.setIndex(this.i); const m = new THREE.Mesh(g, midnight(v)); m.frustumCulled = false; return m; }
}
const W = 11, Z0 = 80, Z1 = -420;
function street(): void {
  const road = new Sink(), w = new Sink(), R = new Rng(11), lamps: LampDef[] = [], NEON = [0x29e0ff, 0xff2e9a, 0x7dff6a, 0xff2e9a, 0x29e0ff, 0xffb52e];
  road.quad([-W, 0, Z0], [W, 0, Z0], [W, 0, Z1], [-W, 0, Z1], 0x34333c, { layer: 1, gloss: 40 }); road.quad([-500, -.02, 300], [500, -.02, 300], [500, -.02, -900], [-500, -.02, -900], 0x24232c, { layer: 1, gloss: 30, us: 20, vs: 20 });
  for (let z = Z0; z > Z1; z -= 12) { w.quad([-.09, .012, z], [.09, .012, z], [.09, .012, z - 5], [-.09, .012, z - 5], 0xe8d8a8, { gloss: 70 }); for (const s of [-1, 1]) w.quad([s * 5.5 - .07, .012, z], [s * 5.5 + .07, .012, z], [s * 5.5 + .07, .012, z - 4], [s * 5.5 - .07, .012, z - 4], 0xb8b8c8, { gloss: 70 }); }
  for (const s of [-1, 1]) {
    w.box(s > 0 ? W : -W - 6, 0, Z1, s > 0 ? W + 6 : -W, .18, Z0, 0x55525e, { layer: 3, gloss: 50, us: 6, vs: 6 });
    let z = Z0, k = 0; while (z > Z1) { const d = R.range(16, 30), h = R.range(16, 62), x0 = s > 0 ? W + 6 : -W - 26, x1 = s > 0 ? W + 26 : -W - 6, col = R.pick([0x3a3444, 0x2f3a4a, 0x4a3a40, 0x34303e]); w.box(x0, 5, z - d + .6, x1, h, z, col, { kind: Kind.WINDOW, layer: 2, glow: 120, gloss: 60, seed: 30 + k * 13 % 200, us: 9, vs: 11 }); w.box(x0 + .4, 0, z - d + 1, x1 - .4, 5, z - .4, 0x2a2732, { layer: 3, gloss: 90 });
      const n = NEON[k % 6], fx = s > 0 ? W + 5.9 : -W - 5.9, f2 = fx - s * .12, a = Math.min(fx, f2), b = Math.max(fx, f2); w.box(a, 4.5, z - d + 2, b, 4.75, z - 1.5, n, { kind: Kind.GLOW, glow: 210 }); w.box(a, 1, z - d + 3, b, 3.6, z - 3, R.chance(.5) ? 0xc87a3a : 0x3f86a8, { kind: Kind.GLOW, glow: 26 }); lamps.push({ x: s * (W + 3.5), y: 4, z: z - d / 2, color: n, intensity: 1.0, radius: 11, halo: 0 }); if (R.chance(.5)) { const y = R.range(8, 14); w.box(a - .3, y, z - d / 2 - .5, b + .3, y + 6, z - d / 2 + .5, NEON[(k + 2) % 6], { kind: Kind.GLOW, glow: 120 }); lamps.push({ x: s * (W + 4), y: y + 3, z: z - d / 2, color: NEON[(k + 2) % 6], intensity: .6, radius: 14, halo: 3.2 }); } z -= d; k++; }
    for (let q = Z0 - 10 - (s > 0 ? 14 : 0); q > Z1; q -= 28) { w.box(s * (W + .9) - .09, 0, q - .09, s * (W + .9) + .09, 8.2, q + .09, 0x3a3a48, { gloss: 120 }); w.box(Math.min(s * (W + .9), s * (W - 1.6)), 8.1, q - .07, Math.max(s * (W + .9), s * (W - 1.6)), 8.25, q + .07, 0x3a3a48, { gloss: 120 }); w.box(s * (W - 1.6) - .4, 7.98, q - .16, s * (W - 1.6) + .4, 8.1, q + .16, 0xffb060, { kind: Kind.GLOW, glow: 255 }); lamps.push({ x: s * (W - 1.6), y: 7.9, z: q, color: 0xff9a3c, intensity: 1.55, radius: 16, halo: 2.4 }); }
  }
  for (let i = 0; i < 70; i++) { const a = R.range(-1.25, 1.25), r = R.range(480, 820), x = Math.sin(a) * r, z = -Math.cos(a) * r, s = R.range(14, 34), h = R.range(30, 150) * (1.2 - Math.abs(a) * .5); w.box(x - s, 0, z - s, x + s, h, z + s, 0x26243a, { kind: Kind.WINDOW, layer: 2, glow: 90, seed: i * 3, us: 26, vs: 26 }); }
  const m = [road.mesh('road'), w.mesh('world')]; gfx.scene.add(...m); gfx.castShadow(m[1]); gfx.reflect(m[1]); gfx.setLamps(lamps, { minX: -90, maxX: 90, minZ: -430, maxZ: 90 }, () => 0);
}
// ------------------------------------------------------------------ pretend cars
interface Prop2 { mesh: THREE.Mesh; yaw: number; slip: number; spd: number; bounce: number; roll: number }
const assets = new Assets(), cars: (Vehicle & { dev: Prop2 })[] = []; let nextId = 1;
function car(model: string, x: number, z: number, heading: number, paint: number, paint2: number, glow: number): Vehicle & { dev: Prop2 } {
  const geo = assets.mesh(model).geometry.clone(); geo.setAttribute('aDmg', new THREE.BufferAttribute(new Uint8Array(geo.attributes.position.count), 1, true)); const mat = midnight('car'); mat.uniforms.uPaintA.value.set(paint); mat.uniforms.uPaintB.value.set(paint2); mat.uniforms.uPart.value = identityParts(); const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; gfx.scene.add(mesh); gfx.castShadow(mesh); gfx.reflect(mesh); const id = nextId === 1 ? 1 : 100 + nextId; nextId++;
  const c: any = { rig: { spin: new Float32Array(4), steer: 0, susp: new Float32Array(4), hinge: new Float32Array(20), dents: [], dentCount: 0, scratch: 0, glass: 0, brakeLight: false, reverse: false, indicator: 0, repaired: 0 }, paint, paint2, glow, id, kind: id === 1 ? 'player' : 'traffic', def: DEFS[model], input: { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }, pos: v3(x, 0, z), rot: quatFromHeading({ x: 0, y: 0, z: 0, w: 1 }, heading), vel: v3(), ang: v3(), prevPos: v3(x, 0, z), prevRot: quatFromHeading({ x: 0, y: 0, z: 0, w: 1 }, heading), preVel: v3(), fwd: v3(0, 0, -1), right: v3(1), up: v3(0, 1), speed: 0, fwdSpeed: 0, latSpeed: 0, grounded: 4, airTime: 0, drifting: false, driftAngle: 0, driftTime: 0, boosting: false, boost: 1, boostMax: 1, wetGrip: 1, health: 1, wrecked: false, wreckTime: 0, loose: false, instigator: 0, instigatorUntil: 0, mods: { mass: 1, scale: 1, ram: 1, bounce: 0, gravity: 1 }, parts: new Uint8Array(20), heavy: false, sinceHit: 9, stun: 0, dev: { mesh, yaw: heading, slip: 0, spd: 0, bounce: 0, roll: 0 } };
  cars.push(c); return c;
}
function move(c: Vehicle & { dev: Prop2 }, dt: number): void {
  const d = c.dev; Object.assign(c.prevPos, c.pos); Object.assign(c.prevRot, c.rot); const dir = d.yaw - d.slip; c.pos.x += -Math.sin(dir) * d.spd * dt; c.pos.z += -Math.cos(dir) * d.spd * dt; quatFromHeading(c.rot, d.yaw); set(c.vel, -Math.sin(dir) * d.spd, 0, -Math.cos(dir) * d.spd); rotate(c.fwd, c.rot, { x: 0, y: 0, z: -1 }); rotate(c.right, c.rot, { x: 1, y: 0, z: 0 }); c.speed = Math.abs(d.spd); c.fwdSpeed = d.spd * Math.cos(d.slip); c.latSpeed = d.spd * Math.sin(d.slip); if (c.wrecked) c.wreckTime += dt;
  d.mesh.position.set(c.pos.x, c.pos.y, c.pos.z); d.mesh.quaternion.set(c.rot.x, c.rot.y, c.rot.z, c.rot.w); const m = (d.mesh.material as THREE.ShaderMaterial).uniforms.uState.value as THREE.Vector4; m.x = c.wrecked ? 0 : 1; m.y = c.rig.brakeLight ? 1 : 0;
}
// ------------------------------------------------------------------ pretend game
const events = new Events(), rng = new Rng(7), S = { shake: 1, slowmo: true, flashes: true, motionBlur: true }, time = { now: 0, real: 0, scale: 1, frame: 0 }; let district: DistrictId = 'glasshouse', shaken = 0;
const g = { events, rng, time, settings: { v: S, set: (p: any) => Object.assign(S, p), onChange: () => () => {} }, gfx, assets, world: { lanes: [{ id: 1, pts: [{ x: -3, y: 0, z: 40 }, { x: -3, y: 0, z: -170 }, { x: -3, y: 0, z: -390 }] }], districtAt: () => district, groundY: () => 0 }, vehicles: { list: cars, get player() { return cars[0]; } }, props: { defs: {} }, camera: { addShake: (x: number) => { shaken += x; } }, playing: true, paused: false } as unknown as Game;
let cam: (dt: number) => void = () => {}; const look = new THREE.Vector3(), put = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 60): void => { const c = gfx.camera; c.position.set(x, y, z); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } look.set(tx, ty, tz); c.lookAt(look); };
const CAMS: Record<string, () => void> = {
  chase: () => { const p = cars[0], d = p.dev.yaw - p.dev.slip * .75, x = Math.sin(d), z = Math.cos(d); put(p.pos.x + x * 6.4, 2.35, p.pos.z + z * 6.4, p.pos.x - x * 6, .95, p.pos.z - z * 6, 66); },
  side: () => { const p = cars[0]; put(p.pos.x + 8.5, 1.5, p.pos.z - 1.2, p.pos.x, .9, p.pos.z, 46); }, rear34: () => { const p = cars[0]; put(p.pos.x + 4.6, 1.5, p.pos.z + 6.2, p.pos.x - .3, .8, p.pos.z - .4, 46); }, front34: () => { const p = cars[0]; put(p.pos.x - 4.4, 1.2, p.pos.z - 6.6, p.pos.x, .8, p.pos.z, 46); },
  drift: () => { const p = cars[0]; put(p.pos.x - 7.5, 1.5, p.pos.z - 5.5, p.pos.x + 1.2, 1.1, p.pos.z + 1.6, 58); }, wide: () => put(4, 3.2, 14, -1, 3, -30, 60), sky: () => put(0, 2, 20, -6, 14, -40, 64), low: () => put(3.5, .7, 9, 0, 1.6, -14, 60), blast: () => put(5, 2.6, 13, -1, 2.6, -8, 60), roof: () => put(0, 46, 60, 0, 58, -40, 64), moon: () => put(0, 46, 60, -30, 66, 10, 50), crash: () => put(5.6, 1.7, 5.4, -1.2, 1.25, -5, 56), close: () => put(3, 1.4, 4.5, 0, .7, -1, 50),
};
let camName = 'wide'; cam = () => CAMS[camName]();
const sky = createSky(g); (g as any).sky = sky; sky.autoWeather = false; sky.clockSpeed = 0; const fx = createFx(g); (g as any).fx = fx;
function frame(dt: number, real: number, draw: boolean): void {
  time.real += real; time.now += dt; time.frame++; gfx.begin(); gfx.update(dt, real); for (const c of cars) move(c, dt); cam(dt);
  const p = cars[0]; if (p) { const l = assets.mesh(p.def.model).meta.lamps[0]; gfx.head.pos.x = p.pos.x + p.fwd.x * -l[2]; gfx.head.pos.y = .7; gfx.head.pos.z = p.pos.z + p.fwd.z * -l[2]; gfx.head.dir.x = p.fwd.x; gfx.head.dir.y = -.045; gfx.head.dir.z = p.fwd.z; gfx.head.k = p.wrecked ? 0 : 1; }
  sky.fixedUpdate(dt); sky.update(dt, real); fx.update(dt, real, 1); if (draw) gfx.render(real);
}
const reset = (): void => { for (const c of cars) { c.dev.slip = 0; c.dev.spd = 0; c.wrecked = false; c.wreckTime = 0; c.health = 1; c.boosting = c.drifting = false; c.driftAngle = 0; c.rig.brakeLight = false; c.parts.fill(0); } const [a, b, d] = cars; Object.assign(a.pos, v3(0, 0, 0)); a.dev.yaw = 0; Object.assign(b.pos, v3(-3.2, 0, -14)); b.dev.yaw = 0; Object.assign(d.pos, v3(4, 0, -26)); d.dev.yaw = Math.PI; fx.reset(); gfx.pipe.cut = true; };
const dev = {
  g, gfx, sky, fx, U, T: THREE, cars, hour: (h: number) => { sky.setHour(h); gfx['farAge'] = 9999; }, weather: (p: Preset, s = 0) => sky.setWeather(p, s), district: (d: DistrictId) => { district = d; sky.setHour(sky.w.hour); }, cam: (n: string) => { camName = n; gfx.pipe.cut = true; },
  step: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { fx.warp.update(dt); frame(dt * (dev.warp ? fx.warp.scale : 1), dt, i >= n - 3); } }, warp: false,
  scene: (n: string) => { reset(); const [a, b, c] = cars; if (n === 'drift') { a.pos.x = 3; a.dev.yaw = .62; a.dev.slip = .62; a.dev.spd = 21; a.drifting = true; a.driftAngle = .62; a.pos.z = 18; b.pos.z = -60; c.pos.z = -90; camName = 'drift'; } if (n === 'speed') { for (const q of [a, b]) q.dev.spd = 46; a.pos.z = 20; b.pos.z = 4; b.dev.spd = 40; c.dev.spd = 14; c.pos.z = -110; camName = 'chase'; } if (n === 'boost') { a.dev.spd = 60; a.pos.z = 50; a.boosting = true; b.dev.spd = 40; b.pos.z = 10; camName = 'chase'; } if (n === 'park') camName = 'rear34'; if (n === 'traffic') { a.dev.spd = 0; camName = 'wide'; } gfx.pipe.cut = true; },
  burst: (k: FxKind, o: any = {}) => fx.burst(k, o.pos ?? v3(0, 1, -4), o), explode: (r = 9, p: V3 = v3(-1, .6, -7)) => events.emit('explosion', { pos: p, radius: r, power: 1, instigator: 1 }), strike: (d?: number, a?: number) => sky.strike(d, a),
  crashScene: () => { reset(); cars[0].pos.z = 1.4; cars[1].pos.z = -4.2; cars[1].pos.x = -2.4; cars[1].dev.yaw = -.35; camName = 'crash'; gfx.pipe.cut = true; },
  crash: (f = 2.4) => { const [a, b] = cars, p = v3(-1.2, .75, -1.6); a.vel.z = -26; events.emit('impact', { a, b, point: p, normal: v3(.6, 0, .8), speed: 26, force: f, instigator: 1 }); events.emit('glass', { pos: v3(p.x, 1.1, p.z), vel: v3(0, 1, -8), amount: 1 }); if (f > 2) { events.emit('wreck', { victim: b, by: 1, cause: 'ram', force: f, pos: { ...b.pos } }); b.wrecked = true; } },
  stats: () => { const m = [fx.sprites.mesh, fx.chips.mesh, fx.decals.mesh, fx.rain.mesh]; return { sprites: fx.sprites.live, chips: fx.chips.live, fxDraws: m.filter((q) => q.visible).length + (fx.sprites.mesh.visible ? 1 : 0), calls: gfx.stats.drawCalls, tris: gfx.stats.triangles, shaken: +shaken.toFixed(2) }; },
};
window.dev = dev;
(async () => {
  assets.addPack(await (await fetch('./assets/cars.bin')).arrayBuffer()); textures(); street(); car('rivet', 0, 0, 0, 0xff3b2f, 0xf4f7ff, 0x29e0ff); car('sedan', -3.2, -14, 0, 0x2f6fd8, 0xe8e8f0, 0xff2e9a); car('taxi', 4, -26, Math.PI, 0xffb52e, 0x222230, 0); reset(); dev.step(3); window.__ready = true;
  if (Q.has('live')) { let last = performance.now(); sky.clockSpeed = .5; const tick = (t: number): void => { const r = Math.min(.05, (t - last) / 1000); last = t; fx.warp.update(r); frame(r * fx.warp.scale, r, true); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
})();
