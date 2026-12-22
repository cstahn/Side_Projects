import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { FxKind } from '../src/core/types';
import { createFx, LIMITS } from '../src/fx/fx';
import { bakePuffs } from '../src/fx/atlas';
import { FlashBudget } from '../src/fx/shared';
import { TimeWarp } from '../src/fx/timewarp';
import { DEFS } from '../src/vehicle/defs';

const KINDS: FxKind[] = ['sparks', 'dust', 'smoke', 'fire', 'glass', 'splinters', 'chunks', 'leaves', 'papers', 'confetti', 'water', 'explosion', 'shockwave', 'skidsmoke', 'boostflame', 'splash', 'fruit', 'metal'];
function car(id: number, x = 0) { const p = () => ({ x, y: 0, z: -6 }), q = () => ({ x: 0, y: 0, z: 0, w: 1 }); return { id, kind: id === 1 ? 'player' : 'traffic', def: DEFS.rivet, rig: { brakeLight: false, indicator: 0 }, paint: 0xff0000, paint2: 0xffffff, glow: 0x29e0ff, input: { brake: 0 }, pos: p(), prevPos: p(), rot: q(), prevRot: q(), vel: { x: 0, y: 0, z: -30 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 }, speed: 30, fwdSpeed: 30, latSpeed: 0, grounded: 4, drifting: false, driftAngle: 0, boosting: false, health: 1, wrecked: false, wreckTime: 0, mods: { scale: 1 }, parts: new Uint8Array(20), heavy: false } as any; }
function make() {
  let real = 0; const log = { shake: 0, lights: 0 }, cars = [car(1), car(100, 3)], cam = new THREE.PerspectiveCamera(); cam.position.set(0, 2, 0); const S = { shake: 1, slowmo: true, flashes: true, motionBlur: true };
  const g = { events: new Events(), rng: new Rng(1), time: { now: 0, get real() { return real; }, scale: 1, frame: 0 }, settings: { v: S }, world: { groundY: () => 0, lanes: [], districtAt: () => 'glasshouse' }, vehicles: { list: cars, player: cars[0] }, props: { defs: { hyd: { effect: 'hydrant' } } }, camera: { addShake: (x: number) => { log.shake += x; } }, sky: { w: { wet: 0, rain: 0, fog: 0, wind: .2, storm: 0, cloud: 0, hour: 0 }, night: 1 },
    assets: { mesh: () => { throw new Error('none'); } }, gfx: { scene: new THREE.Scene(), camera: cam, quality: 'high', reflect: () => {}, post: { boost: 0, wreck: 0, hit: 0, flash: 0, fade: 0, desat: 0 }, light: (p: any) => { log.lights++; return { pos: { ...p }, intensity: 1, radius: 1, color: new THREE.Color(), alive: true, kill() { this.alive = false; } }; } } } as unknown as Game;
  const fx = createFx(g); const run = (sec: number, dt = 1 / 60) => { for (let i = 0; i < Math.round(sec / dt); i++) { real += dt; (g.time as any).now += dt; fx.update(dt, dt, 1); } }; return { g, fx, run, cars, S, log };
}

describe('particles', () => {
  test('every kind makes something and all of it goes away', () => { const { fx, run, cars } = make(); cars.length = 0; for (const k of KINDS) { fx.reset(); fx.burst(k, { x: 0, y: 1, z: -5 }); run(.05); expect(fx.live, k).toBeGreaterThan(0); run(9, 1 / 30); expect(fx.live, k).toBe(0); } });
  test('budget: never more than 1500 alive and five draw calls, whatever happens', () => { const { fx, run, g } = make(); expect(LIMITS.sprites + LIMITS.chips).toBeLessThanOrEqual(1500); g.sky.w.rain = g.sky.w.wet = 1; for (let i = 0; i < 60; i++) { for (const k of KINDS) fx.burst(k, { x: i % 5, y: 1, z: -8 }, { power: 3 }); run(1 / 60); expect(fx.live).toBeLessThanOrEqual(1500); } const m = [fx.sprites.mesh, fx.chips.mesh, fx.decals.mesh, fx.rain.mesh].filter((x) => x.visible); expect(m.length + 1).toBeLessThanOrEqual(5); });
  test('nothing falls through the road and numbers stay sane', () => { const { fx, run } = make(); for (const k of KINDS) fx.burst(k, { x: 0, y: 1, z: -5 }, { power: 2 }); run(1.5); const a = (fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry), P = a.attributes.iP.array as Float32Array; for (let i = 0; i < a.instanceCount * 4; i++) expect(Number.isFinite(P[i])).toBe(true); for (let i = 0; i < a.instanceCount; i++) expect(P[i * 4 + 1]).toBeGreaterThan(-.6); });
  test('sprites are written far to near', () => { const { fx, run, cars } = make(); cars.length = 0; for (let i = 0; i < 40; i++) fx.sprites.add(0, 0, 1, -2 - ((i * 17) % 40), 0, 0, 0, 5, 1, 1, 1, 1, 1, 1); run(1 / 60); const a = fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry, P = a.attributes.iP.array as Float32Array; for (let i = 1; i < a.instanceCount; i++) expect(P[i * 4 + 2]).toBeGreaterThan(P[i * 4 - 2] - .75); });
  test('drifting smokes and leaves marks, wet drifting does not mark', () => { const a = make(); Object.assign(a.cars[0], { drifting: true, driftAngle: .6, latSpeed: 10 }); const go = (m: ReturnType<typeof make>) => { for (let i = 0; i < 40; i++) { m.cars[0].pos.z -= .5; m.run(1 / 60); } }; go(a); expect(a.fx.sprites.live).toBeGreaterThan(8); expect(a.fx.decals.mesh.visible).toBe(true); const b = make(); b.g.sky.w.wet = 1; Object.assign(b.cars[0], { drifting: true, driftAngle: .6, latSpeed: 10 }); const K = () => { const c = b.fx.decals.mesh.geometry.attributes.iK.array as Float32Array; let n = 0; for (let i = 0; i < b.fx.decals.skids; i++) if (c[i * 2] > 0) n++; return n; }; go(b); expect(K()).toBe(0); });
  test('a boost flame lives only while boosting and its light goes out', () => { const { fx, run, cars } = make(); cars[0].boosting = true; run(.3); expect(fx.sprites.live).toBeGreaterThan(0); cars[0].boosting = false; run(2); expect(fx.sprites.live).toBe(0); });
  test('a restart wipes old marks from the graphics card too, even if nothing was drawn in between', () => {
    const { fx, run, cars } = make(); cars.length = 0; const K = fx.decals.mesh.geometry.attributes.iK as THREE.InstancedBufferAttribute, gpu = new Float32Array(K.array.length); const draw = () => { if (!fx.decals.mesh.visible) return; for (const r of K.updateRanges) gpu.set((K.array as Float32Array).subarray(r.start, r.start + r.count), r.start); K.clearUpdateRanges(); };
    draw(); fx.burst('explosion', { x: 0, y: .5, z: -20 }); run(1 / 60); draw(); expect(gpu.some((v, i) => i % 2 === 0 && v > 0)).toBe(true);
    fx.reset(); run(.5); draw(); fx.decals.tyre(0, 0, 0, 0, 0, -1, .1, 0, .1, 0, 1); run(1 / 60); draw(); let on = 0; for (let i = 0; i < gpu.length; i += 2) if (gpu[i] > 0) on++; expect(on).toBe(1);
  });
  test('the smoke detail repeats without a seam', () => { const p = bakePuffs(), at = (x: number, y: number) => p[(y * 512 + x) * 4 + 2]; let edge = 0, inside = 0; for (let i = 0; i < 512; i++) { edge = Math.max(edge, Math.abs(at(511, i) - at(0, i)), Math.abs(at(i, 511) - at(i, 0))); inside = Math.max(inside, Math.abs(at(200, i) - at(201, i))); } expect(edge).toBeLessThan(inside * 1.6 + 8); });
  test('a blast that is reported twice is shown once', () => { const n = (twice: boolean) => { const { fx, run, g, cars } = make(); cars.length = 0; run(1); const p = { x: 0, y: .5, z: -9 }; g.events.emit('explosion', { pos: p, radius: 9, power: 9, instigator: 1 }); if (twice) fx.burst('explosion', { x: 0, y: 1.5, z: -9 }, { power: 1.6 }); return fx.live; }; expect(n(true)).toBe(n(false)); });
  test('pausing freezes, it does not pile up', () => { const { fx, run, cars, g } = make(); cars[0].boosting = true; run(.3); fx.update(0, 1 / 60, 1); const n = (fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount; for (let i = 0; i < 120; i++) fx.update(0, 1 / 60, 1); expect((fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBeLessThanOrEqual(n + 1); void g; });
});

describe('comfort', () => {
  test('never more than three flashes in a second', () => { const b = new FlashBudget(); const ok: number[] = []; for (let t = 0; t < 10; t += .05) if (b.ask(t)) ok.push(t); for (let i = 3; i < ok.length; i++) expect(ok[i] - ok[i - 3]).toBeGreaterThanOrEqual(1 - 1e-9); expect(ok.length).toBeGreaterThan(20); });
  test('switches are respected', () => { const { fx, run, S, g, log } = make(); S.flashes = false; S.slowmo = false; S.shake = 0; fx.impactFrame(1); fx.slowmo(.2, 1); fx.shake(1); run(1 / 60); expect(g.gfx.post.flash).toBe(0); expect(fx.warp.scale).toBe(1); expect(log.shake).toBe(0); });
  test('an impact frame is over after a few frames', () => { const { fx, run, g } = make(); run(5); fx.impactFrame(1); run(1 / 60); expect(g.gfx.post.flash).toBeGreaterThan(.9); run(.2); expect(g.gfx.post.flash).toBeLessThan(.05); run(.5); expect(g.gfx.post.hit).toBe(0); });
});

describe('slow motion', () => {
  const S = { v: { slowmo: true } } as any;
  test('drops fast, holds, comes back', () => { const w = new TimeWarp(S); w.request(.25, .5, .3); for (let i = 0; i < 6; i++) w.update(1 / 60); expect(w.scale).toBeCloseTo(.25, 5); for (let i = 0; i < 60; i++) w.update(1 / 60); expect(w.scale).toBe(1); });
  test('the slowest request wins, a weaker one never speeds it up', () => { const w = new TimeWarp(S); w.request(.2, .5); for (let i = 0; i < 6; i++) w.update(1 / 60); w.request(.6, .8); w.update(1 / 60); expect(w.scale).toBeCloseTo(.2, 5); });
  test('fx.update keeps it moving by itself, and a pause holds it', () => { const { fx, run, g } = make(); fx.slowmo(.3, .5, .2); run(.1); expect(fx.warp.scale).toBeCloseTo(.3, 5); (g as any).paused = true; run(2); expect(fx.warp.scale).toBeCloseTo(.3, 5); (g as any).paused = false; run(1); expect(fx.warp.scale).toBe(1); });
  test('drama has cool-downs: twenty wrecks in ten seconds do not drown the game in slow motion', () => { const { fx, run, g, cars } = make(); for (let i = 0; i < 20; i++) { g.events.emit('wreck', { victim: cars[1], by: 1, cause: 'ram', force: 3, pos: { x: 0, y: 0, z: -6 } }); run(.5); } expect(fx.warp.total).toBeLessThan(2.2); expect(fx.warp.total).toBeGreaterThan(.3); });
  test('the first touch of a payback slows time, the second does not', () => { const { fx, run, g, cars } = make(); run(6); cars[0].wrecked = true; g.events.emit('wreck', { victim: cars[0], by: 2, cause: 'ram', force: 2, pos: { x: 0, y: 0, z: -6 } }); run(4); const hit = () => g.events.emit('impact', { a: cars[0], b: cars[1], point: { x: 1, y: .5, z: -6 }, normal: { x: 1, y: 0, z: 0 }, speed: 12, force: 1.2, instigator: 1 }); hit(); run(.1); expect(fx.warp.scale).toBeLessThan(.3); run(3); hit(); run(.1); expect(fx.warp.scale).toBe(1); });
});
