import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { FxKind } from '../src/core/types';
import { createFx, LIMITS } from '../src/fx/fx';
import { bakePuffs } from '../src/fx/atlas';
import { D } from '../src/fx/decals';
import { denser, RATION, Sprites, T } from '../src/fx/sprites';
import { Trails } from '../src/fx/trails';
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
  test('budget: never more than 1820 alive and five draw calls, whatever happens', () => { const { fx, run, g } = make(); expect(LIMITS.sprites).toBeLessThanOrEqual(1400); expect(LIMITS.chips).toBeLessThanOrEqual(420); g.sky.w.rain = g.sky.w.wet = 1; for (let i = 0; i < 60; i++) { for (const k of KINDS) fx.burst(k, { x: i % 5, y: 1, z: -8 }, { power: 3 }); run(1 / 60); expect(fx.live).toBeLessThanOrEqual(1820); } const m = [fx.sprites.mesh, fx.chips.mesh, fx.decals.mesh, fx.rain.mesh].filter((x) => x.visible); expect(m.length + 1).toBeLessThanOrEqual(5); });
  test('nothing falls through the road and numbers stay sane', () => { const { fx, run } = make(); for (const k of KINDS) fx.burst(k, { x: 0, y: 1, z: -5 }, { power: 2 }); run(1.5); const a = (fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry), P = a.attributes.iP.array as Float32Array; for (let i = 0; i < a.instanceCount * 4; i++) expect(Number.isFinite(P[i])).toBe(true); for (let i = 0; i < a.instanceCount; i++) expect(P[i * 4 + 1]).toBeGreaterThan(-.6); });
  test('sprites are written far to near', () => { const { fx, run, cars } = make(); cars.length = 0; for (let i = 0; i < 40; i++) fx.sprites.add(0, 0, 1, -2 - ((i * 17) % 40), 0, 0, 0, 5, 1, 1, 1, 1, 1, 1); run(1 / 60); const a = fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry, P = a.attributes.iP.array as Float32Array; for (let i = 1; i < a.instanceCount; i++) expect(P[i * 4 + 2]).toBeGreaterThan(P[i * 4 - 2] - .75); });
  test('drifting smokes and leaves marks, wet drifting does not mark', () => { const a = make(); Object.assign(a.cars[0], { drifting: true, driftAngle: .6, latSpeed: 10 }); const go = (m: ReturnType<typeof make>) => { for (let i = 0; i < 40; i++) { m.cars[0].pos.z -= .5; m.run(1 / 60); } }; go(a); expect(a.fx.sprites.live).toBeGreaterThan(8); expect(a.fx.decals.mesh.visible).toBe(true); const b = make(); b.g.sky.w.wet = 1; Object.assign(b.cars[0], { drifting: true, driftAngle: .6, latSpeed: 10 }); const K = () => { const c = b.fx.decals.mesh.geometry.attributes.iK.array as Float32Array; let n = 0; for (let i = 0; i < b.fx.decals.skids; i++) if (c[i * 2] > 0) n++; return n; }; go(b); expect(K()).toBe(0); });
  test('a boost flame lives only while boosting and its light goes out', () => { const { fx, run, cars } = make(); cars[0].boosting = true; run(.3); expect(fx.sprites.live).toBeGreaterThan(0); cars[0].boosting = false; run(2); expect(fx.sprites.live).toBe(0); });
  test('a restart wipes old marks from the graphics card too, even if nothing was drawn in between', () => {
    const { fx, run, cars } = make(); cars.length = 0; const K = fx.decals.mesh.geometry.attributes.iK as THREE.InstancedBufferAttribute, gpu = new Float32Array(K.array.length); const draw = () => { if (!fx.decals.mesh.visible) return; for (const r of K.updateRanges) gpu.set((K.array as Float32Array).subarray(r.start, r.start + r.count), r.start); K.clearUpdateRanges(); };
    draw(); fx.burst('explosion', { x: 0, y: .5, z: -20 }); run(1 / 60); draw(); expect(gpu.some((v, i) => i % 2 === 0 && v > 0)).toBe(true);
    fx.reset(); run(.5); draw(); fx.decals.tyre(0, 0, 0, 0, 0, -1, .1, 0, .1, 0, 1); run(1 / 60); draw(); let on = 0; for (let i = 0; i < gpu.length; i += 2) if (gpu[i] > 0) on++; expect(on).toBe(1);
  });
  test('a place that burns again keeps one scorch mark, a place beside it gets its own', () => {
    const { fx } = make(), K = fx.decals.mesh.geometry.attributes.iK.array as Float32Array, n = () => { let k = 0; for (let i = fx.decals.skids; i < fx.decals.skids + fx.decals.marks; i++) if (K[i * 2] > 0) k++; return k; };
    fx.decals.mark(D.SCORCH, 0, 0, 0, 5, 45, 0, 0, 0, 1); expect(n()).toBe(1); fx.decals.mark(D.SCORCH, .8, 0, 0, 6, 45, 0, 0, 0, 1); expect(n()).toBe(1); fx.decals.mark(D.SCORCH, 1, 0, 0, 2, 45, 0, 0, 0, 1); expect(n()).toBe(2); fx.decals.mark(D.SCORCH, 9, 0, 0, 6, 45, 0, 0, 0, 1); expect(n()).toBe(3); fx.decals.mark(D.RING, 1, 0, 0, 9, .4, 1, 1, 1, 1); expect(n()).toBe(4);
  });
  test('the smoke detail repeats without a seam', () => { const p = bakePuffs(), at = (x: number, y: number) => p[(y * 512 + x) * 4 + 2]; let edge = 0, inside = 0; for (let i = 0; i < 512; i++) { edge = Math.max(edge, Math.abs(at(511, i) - at(0, i)), Math.abs(at(i, 511) - at(i, 0))); inside = Math.max(inside, Math.abs(at(200, i) - at(201, i))); } expect(edge).toBeLessThan(inside * 1.6 + 8); });
  test('a blast that is reported twice is shown once', () => { const n = (twice: boolean) => { const dice = new Rng(7), was = Math.random; Math.random = () => dice.next(); /* the same dice for both: how many sparks there are is partly chance */ const { fx, run, g, cars } = make(); cars.length = 0; run(1); const p = { x: 0, y: .5, z: -9 }; g.events.emit('explosion', { pos: p, radius: 9, power: 9, instigator: 1 }); if (twice) fx.burst('explosion', { x: 0, y: 1.5, z: -9 }, { power: 1.6 }); Math.random = was; return fx.live; }; expect(n(true)).toBe(n(false)); });
  test('pausing freezes, it does not pile up', () => { const { fx, run, cars, g } = make(); cars[0].boosting = true; run(.3); fx.update(0, 1 / 60, 1); const n = (fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount; for (let i = 0; i < 120; i++) fx.update(0, 1 / 60, 1); expect((fx.sprites.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBeLessThanOrEqual(n + 1); void g; });
});

describe('light trails', () => {
  /** A car that boosts down a road with this slope, the camera low behind it as in play: at the end every corner of every ribbon, and the lamp it hangs on. */
  function run(slope: number) {
    const t = new Trails(), cam = new THREE.PerspectiveCamera(), y = (z: number) => z * slope; let z = 0; // drives to -z, so a slope > 0 is downhill
    for (let i = 0; i < 60; i++) { z -= 80 / 60; t.tick(1 / 60); for (const [k, x] of [[0, -.6], [1, .6]]) t.put(8 + k, x, y(z + 2.2) + .8, z + 2.2, .71, 1, 1, .1, .1); }
    cam.position.set(0, Math.max(y(z) + 1.7, y(z + 6.2) + .55), z + 6.2); cam.lookAt(0, y(z) + 1, z - 6); cam.updateMatrixWorld(); t.flush(cam);
    const P = t.mesh.geometry.attributes.position.array as Float32Array, C = t.mesh.geometry.attributes.aC.array as Float32Array, n = t.mesh.geometry.drawRange.count, I = t.mesh.geometry.index!.array, out: { y: number; road: number; z: number; k: number; ndc: number }[] = [], v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const q = I[i]; v.set(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]); const behind = v.clone().applyMatrix4(cam.matrixWorldInverse).z > -.1; out.push({ y: v.y, road: y(v.z), z: v.z, k: C[q * 3], ndc: behind ? -9 : v.project(cam).y }); } return { out, cam, lamp: z + 2.2, tail: y(z + 2.2) + .8 };
  }
  test('on the flat, uphill and on the steepest downhill they lie on the road and stay below the lens: never a line across the sky', () => {
    for (const slope of [0, -.2, .1, .2, .35]) { const { out, cam, lamp, tail } = run(slope); expect(out.length).toBeGreaterThan(60); const seen = out.filter((q) => q.k > .01 && q.ndc > -9);
      expect(seen.length, `slope ${slope}`).toBeGreaterThan(20); const horizon = new THREE.Vector3(0, tail + .15, lamp).project(cam).y; for (const q of seen) { expect(q.y, `slope ${slope} at ${q.z}`).toBeLessThan(cam.position.y); expect(q.ndc, `slope ${slope} at ${q.z}`).toBeLessThan(horizon); if (q.z > lamp + 3.5) expect(q.y - q.road).toBeLessThan(.25); } }
  });
  test('nothing is drawn beyond the lamp it comes from', () => {
    const t = new Trails(), cam = new THREE.PerspectiveCamera(); for (let i = 0; i < 60; i++) { t.tick(1 / 60); t.put(8, 0, .8, -40 + i * .5, .7, 1, 1, .1, .1); } cam.position.set(0, 2, 10); cam.lookAt(0, 1, -40); cam.updateMatrixWorld(); t.flush(cam); // a car that comes towards you: its trail would lie on your road ahead
    const P = t.mesh.geometry.attributes.position.array as Float32Array, C = t.mesh.geometry.attributes.aC.array as Float32Array, I = t.mesh.geometry.index!.array; for (let i = 0; i < t.mesh.geometry.drawRange.count; i++) if (P[I[i] * 3 + 2] < -10.5 - 1.6) expect(C[I[i] * 3]).toBe(0);
  });
});

describe('light trails of a real car', () => {
  /** Boosting along -z on a road of this slope, the body `sunk` metres lower than the model stands. Heights of the lines over the road, more than 3 m behind the lamps. */
  function over(sunk: number, slope: number, wheels: boolean, wet = 1): number[] {
    const { g, fx, run, cars } = make(), c = cars[0]; cars.length = 1; (g.sky as { night: number }).night = 1; g.sky.w.wet = wet; const y = (z: number): number => 40 + z * slope /* a bridge: the land is 40 m lower */, l = Math.hypot(1, slope); if (wheels) { c.hit = new Uint8Array(4).fill(1); c.plane = new Float32Array(16); for (let i = 0; i < 4; i++) c.plane.set([0, 1 / l, -slope / l, 40 / l], i * 4); }
    const a = Math.atan(slope), up = { x: 0, y: Math.cos(a), z: -Math.sin(a) }; c.up = up; c.rot = c.prevRot = { x: Math.sin(a / 2) * -1, y: 0, z: 0, w: Math.cos(a / 2) }; c.fwd = { x: 0, y: -Math.sin(a), z: -Math.cos(a) }; c.boosting = true; c.speed = c.fwdSpeed = 60; let z = 0;
    const put = (): void => { c.pos.x = c.prevPos.x = 0; c.pos.z = c.prevPos.z = z; c.pos.y = c.prevPos.y = y(z) - sunk; }; for (let i = 0; i < 60; i++) { z -= 1; put(); g.gfx.camera.position.set(0, y(z + 7) + 2, z + 7); g.gfx.camera.lookAt(0, y(z) + 1, z); run(1 / 60); }
    const G = fx.trails.mesh.geometry, P = G.attributes.position.array as Float32Array, I = G.index!.array, out: number[] = []; for (let i = 0; i < G.drawRange.count; i += 6) { const q = I[i] >> 1, Y = (P[q * 6 + 1] + P[q * 6 + 4]) / 2, Z = (P[q * 6 + 2] + P[q * 6 + 5]) / 2; if (Z > z + 2.4 + 3.2) out.push(Y - y(Z)); } return out;
  }
  test('lie on the asphalt, not under it, however low the body sits: on the flat, uphill, downhill and on a bridge', () => { for (const sunk of [0, .12, .2, .6]) for (const slope of [0, .2, -.2]) { const h = over(sunk, slope, true); expect(h.length, `${sunk} ${slope}`).toBeGreaterThan(40); expect(Math.min(...h), `${sunk} ${slope}`).toBeGreaterThan(.08); expect(Math.max(...h), `${sunk} ${slope}`).toBeLessThan(.2); } });
  test('on a dry road there are none: no laser lines behind a car', () => { expect(over(0, 0, true, 0).length).toBe(0); });
  test('without a wheel on the ground the height comes from the model', () => { const h = over(0, 0, false); expect(Math.min(...h)).toBeGreaterThan(.08); expect(Math.max(...h)).toBeLessThan(.2); });
});

describe('smoke in Crash Mode', () => {
  /** A wreck 17 m ahead in `n` puffs, and `near` more between it and the lens. */
  function scene(ration: boolean, n: number, near: number, heat = 0) {
    const s = new Sprites(900, () => 0), cam = new THREE.PerspectiveCamera(64, 2.16); cam.position.set(0, 6, 0); cam.lookAt(0, 1.5, -17); cam.updateMatrixWorld(); s.car.value.set(0, 1, -17, 1.1); s.ration = ration; const r = new Rng(5), kind = heat ? T.BALL : T.SMOKE;
    for (let i = 0; i < n; i++) s.add(kind, r.range(-5, 5), r.range(1, 6), -21 + r.range(-3, 3), 0, 0, 0, 4, 3, 4, .1, .1, .1, .5, 0, 0, heat); for (let i = 0; i < near; i++) s.add(kind, r.range(-6, 6), r.range(3, 6), -8 + r.range(-2, 2), 0, 0, 0, 4, 2, 3, .1, .1, .1, .5);
    for (let i = 0; i < 40; i++) { s.sim(1 / 60, 0, 0); s.flush(cam, 780); } const G = s.mesh.geometry as THREE.InstancedBufferGeometry, P = G.attributes.iP.array as Float32Array, C = G.attributes.iC.array as Float32Array, lens = 1 / Math.tan(32 * Math.PI / 180), list: { x: number; y: number; h: number; a: number; d: number }[] = [], v = new THREE.Vector3();
    for (let i = 0; i < G.instanceCount; i++) { v.set(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]); const d = -v.clone().applyMatrix4(cam.matrixWorldInverse).z; v.project(cam); list.push({ x: v.x * 2.16, y: v.y, h: P[i * 4 + 3] / d * lens, a: C[i * 4 + 3], d }); }
    /** Layers over the whole picture, and how much one sees through the cloud behind the wreck. */
    let layers = 0, through = 0, m = 0; for (let x = -2.1; x < 2.16; x += .06) for (let y = -.97; y < 1; y += .06) { let t = 1, k = 0; for (const q of list) if (Math.abs(q.x - x) < q.h && Math.abs(q.y - y) < q.h) { k++; if (Math.hypot(q.x - x, q.y - y) < q.h * .7) t *= 1 - q.a; } layers += k; m++; if (Math.abs(x) < .25 && Math.abs(y - .25) < .1) through += t / 48; } return { s, n: list.length, layers: layers / m, through, near: list.filter((q) => q.d < 12).length };
  }
  test('never more than its ration, and the cloud behind the wreck stays as thick', () => { const a = scene(false, 230, 0), b = scene(true, 230, 0); expect(a.layers).toBeGreaterThan(6); expect(b.layers).toBeLessThan(RATION.soft * 1.6); expect(a.through).toBeLessThan(.02); expect(b.through).toBeLessThan(.06); });
  test('a small cloud is drawn puff for puff', () => { const a = scene(false, 20, 0), b = scene(true, 20, 0); expect(a.layers).toBeLessThan(RATION.soft); expect(b.n).toBe(a.n); expect(b.s.keep.soft).toBe(1); });
  test('what drifts between the lens and the wreck steps aside', () => { const a = scene(false, 0, 30), b = scene(true, 0, 30); expect(a.layers).toBeGreaterThan(1); expect(b.layers).toBeLessThan(a.layers); expect(b.through).toBeGreaterThan(a.through); });
  test('first go the puffs nobody can see: those behind a thick cloud; the same ones beside it all stay', () => {
    const count = (x: number): number => { const s = new Sprites(300, () => 0), cam = new THREE.PerspectiveCamera(64, 2.16); cam.position.set(0, 2, 0); cam.lookAt(0, 2, -20); cam.updateMatrixWorld(); s.car.value.set(0, -40, -17, 1.1); s.ration = true; for (let i = 0; i < 24; i++) s.add(T.SMOKE, -7 + (i % 3) * .3, 2 + (i % 2) * .3, -25, 0, 0, 0, 40, 4, 4, .1, .1, .1, .9); for (let i = 0; i < 12; i++) s.add(T.SMOKE, x + (i % 4) * .2, 2, -34, 0, 0, 0, 40, 1.2, 1.2, .1, .1, .1, .5);
      for (let i = 0; i < 300; i++) { s.sim(1 / 60, 0, 0); s.flush(cam, 780); } const G = s.mesh.geometry as THREE.InstancedBufferGeometry, P = G.attributes.iP.array as Float32Array; let n = 0; for (let i = 0; i < G.instanceCount; i++) if (P[i * 4 + 2] < -33) n++; return n; };
    expect(count(-9)).toBe(0); expect(count(9)).toBe(12);
  });
  test('puffs that stand for others are denser, never thinner', () => { expect(denser(.3, 1)).toBeCloseTo(.3, 5); expect(denser(.3, .5)).toBeCloseTo(.51, 2); expect(denser(.5, .2)).toBeLessThanOrEqual(.94); expect(denser(.96, .5)).toBe(.96); expect(denser(0, .2)).toBe(0); });
  test('every mode rations smoke, only Crash Mode clears the view of the wreck', () => { const { g, fx, run } = make(); const now = () => { run(1 / 60); return [fx.sprites.ration, fx.sprites.watch]; }; expect(now()).toEqual([true, false]); (g as any).modes = { view: { mode: 'pileup' } }; expect(now()).toEqual([true, true]); (g as any).modes.view.mode = 'race'; expect(now()).toEqual([true, false]); });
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
