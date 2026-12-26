/** What the player sees during a crash (src/modes/crash/camera.ts) and what is written under the counter (src/ui/hud/crash.ts), with real physics in Glasshouse. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { crashRig, type CrashRig } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { CallGate } from '../src/ui/hud/crash';
import { Veil } from '../src/modes/crash/veil';
import { U } from '../src/render/midnight';
import { wrapPi } from '../src/core/math';

const O = { districts: [glasshouse] }, SLOW = 300_000, v = new THREE.Vector3(), q = new THREE.Quaternion(), GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 };
/** Width of the player's car on the screen, as a share of it, and where its middle is (-1..1). */
function wreck(r: CrashRig): { w: number; x: number; y: number } {
  const P = r.g.vehicles.player, h = P.def.half, c = r.camera; let a = 9, b = -9, y0 = 9, y1 = -9; q.set(P.rot.x, P.rot.y, P.rot.z, P.rot.w);
  for (let i = 0; i < 8; i++) { v.set(i & 1 ? h.x : -h.x, i & 2 ? h.y : -h.y, i & 4 ? h.z : -h.z).applyQuaternion(q); v.x += P.pos.x; v.y += P.pos.y; v.z += P.pos.z; v.applyMatrix4(c.matrixWorldInverse); if (v.z > -0.3) return { w: 0, x: 9, y: 9 }; v.applyMatrix4(c.projectionMatrix); a = Math.min(a, v.x); b = Math.max(b, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return { w: (b - a) / 2, x: (a + b) / 2, y: (y0 + y1) / 2 };
}
/** To the first hit, straight on. */
async function hit(id: string, seed: number): Promise<CrashRig> { const r = await crashRig(O); r.bot.stop(); r.start('crash-' + id, seed, true); r.pad.override = { ...GAS }; expect(r.until(() => r.crash.crash.phase === 'crash', 14)).toBe(true); r.pad.override = { ...GAS, throttle: 0, boost: false }; return r; }

describe('the picture', () => {
  test('while the player steers, the wreck is as large as a car and clear of bill and thumbs; the picture never leaves it for more than two and a half seconds', async () => {
    const size: number[] = []; let seat = 0, wide = 0; for (const [id, seed, k] of [['four-way', 1, 'decent'], ['window-shopping', 2, 'great'], ['level-five', 3, 'decent'], ['off-ramp', 4, 'clumsy']] as const) {
      const r = await crashRig(O), c = r.crash, D = c.director as unknown as { away: boolean; tight: boolean }; let t = 0, gone = 0, most = 0; r.start('crash-' + id, seed, true); r.bot.start(k, seed * 31 + 5); expect(r.until(() => c.phase === 'crash', 20)).toBe(true);
      r.until(() => { if (c.phase !== 'crash') return true; t += 1 / 60; gone = D.away ? gone + 1 / 60 : 0; most = Math.max(most, gone); const s = wreck(r); if (!D.away && !c.crash.last) wide = Math.max(wide, r.camera.position.distanceTo(v.set(c.m.g.vehicles.player.pos.x, c.m.g.vehicles.player.pos.y, c.m.g.vehicles.player.pos.z))); if (D.tight && t > 0.4) { size.push(s.w); if (Math.abs(s.x) < 0.72 && s.y < 0.45 && s.y > -0.8) seat++; } return false; }, 60); r.bot.stop(); expect(most, `${id}: away`).toBeLessThan(2.6);
    }
    size.sort((a, b) => a - b); expect(size[size.length >> 1], 'half of the time wider than a tenth of the picture').toBeGreaterThan(0.1); expect(size.filter((x) => x > 0.06).length / size.length).toBeGreaterThan(0.85); expect(seat / size.length).toBeGreaterThan(0.93); expect(wide, 'but it steps back for the big moments').toBeGreaterThan(28);
  }, SLOW);
  test('the picture leaves the wreck only while nobody steers: not with the thumb on the stick, and a thumb that comes back brings the wreck back at once, still going the same way', async () => {
    const r = await hit('four-way', 3), c = r.crash, D = c.director; r.secs(1.5); (D as any).swing = () => {}; (D as any).shows = () => false; Object.defineProperty(D, 'waits', { value: false, configurable: true }); /* nothing to do: only then it leaves the wreck */ (r.g.setpieces as any).hold = null; /* this is about the picture, not about who may do it */ r.g.setpieces.fire('crane', 1, { x: 0, y: 0, z: 0 });
    expect(r.until(() => D.away, 8), 'a picture of its own').toBe(true); expect(D.falling, 'before it lands').toBe(true); const b = r.g.vehicles.player.body, A = b.linvel(), a = { x: A.x, z: A.z }, hand = D.hand; r.pad.override = { ...r.pad.override!, steer: 1 }; r.frame(4); expect(D.away, 'the thumb is back').toBe(false); expect(Math.abs(wrapPi(D.hand - hand)), 'left stays left').toBeLessThan(0.05); r.secs(0.4); const B = b.linvel(); expect(D.away).toBe(false); expect(Math.hypot(B.x - a.x, B.z - a.z)).toBeGreaterThan(1.5);
    (D as any).leave(null); (D as any).pieces.length = 0; (D as any).rested = 9; r.g.setpieces.restore(); r.g.setpieces.fire('crane', 1, { x: 0, y: 0, z: 0 }); let left = 0; r.until(() => { if (D.away) left++; return !D.falling; }, 9); expect(left, 'steered all the time').toBe(0); delete (D as any).swing; delete (D as any).shows; delete (D as any).waits; r.pad.override = null;
  }, SLOW);
  test('no cut to something that falls elsewhere while a loaded BOOM or an open step near by waits for the player, and none to a place that does not see it', async () => {
    const r = await hit('four-way', 3), C = r.crash.crash, D = r.crash.director as any, P = r.g.vehicles.player.pos; r.secs(1.5); D.aim = null; C.detonator.ready = false; expect(D.waits).toBe(false); C.detonator.ready = true; expect(D.waits, 'BOOM is loaded').toBe(true); C.detonator.ready = false; D.aim = { x: P.x + 30, y: 0, z: P.z }; expect(D.waits, 'the target is near').toBe(true); D.aim = { x: P.x + 90, y: 0, z: P.z }; expect(D.waits, 'out of reach').toBe(false);
    D.swing = () => {}; D.shows = () => false; (r.g.setpieces as any).hold = null; C.detonator.ready = true; r.g.setpieces.fire('crane', 1, { x: 0, y: 0, z: 0 }); let away = 0; r.until(() => { C.detonator.ready = true; if (D.away) away++; return !D.falling; }, 8); expect(away, 'pictures without the wreck').toBe(0); C.detonator.ready = false;
    const q = { id: 'nobody-knows', at: { x: P.x + 20, y: 0, z: P.z }, t: 0, down: -1, cols: [], roll: null, mid: { x: P.x, y: 0, z: P.z }, T: 2, had: false }, yaw = D.yaw; D.pieces.push(q); D.view = () => 1; D.leave(q); expect(D.away, 'everything there is covered').toBe(false); expect(D.yaw).toBe(yaw); D.view = () => 5; D.leave(q); expect(D.away).toBe(true); D.leave(null); delete D.view; delete D.swing; delete D.shows; D.pieces.length = 0; r.pad.override = null;
  }, SLOW);
  test('with the stick held the picture turns by sixty degrees at most, however good the other side is; only when the wreck cannot be seen from there it cuts farther', async () => {
    const r = await hit('four-way', 6), D = r.crash.director as any, turned = () => Math.abs(wrapPi(D.yaw - from)); r.secs(1.5); D.note = () => {}; D.hot.length = 0; r.pad.override = { ...r.pad.override!, steer: -1 }; r.frame(2); const from = D.yaw; let most = 0; expect(D.tied).toBe(true);
    D.view = (_o: unknown, y: number) => (Math.abs(wrapPi(y - from - Math.PI)) < 0.6 ? 9 : 4); r.until(() => { D.screen = 1; D.away_ = 1; most = Math.max(most, turned()); return D.age > 6; }, 6); expect(most, 'held').toBeLessThan(1.1);
    D.view = (_o: unknown, y: number) => { const behind = Math.abs(wrapPi(y - from - Math.PI)) < 0.6; D.sight = behind ? 1 : 0; return behind ? 5 : 4; }; D.round(); expect(Math.abs(wrapPi(D.goal - from)), 'hidden from everywhere near').toBeGreaterThan(2.2); D.goal = D.yaw;
    D.view = (_o: unknown, y: number) => (Math.abs(wrapPi(y - from - Math.PI)) < 0.6 ? 9 : 4); r.pad.override = { ...r.pad.override!, steer: 0 }; r.until(() => { D.away_ = 1; return turned() > 2; }, 5); expect(turned(), 'let go: free again').toBeGreaterThan(2); delete D.view; delete D.note; r.pad.override = null;
  }, SLOW);
  test('played with the stick held to the left at four sites: no swing while the wreck is seen', async () => {
    for (const id of ['four-way', 'window-shopping', 'level-five', 'off-ramp']) { const r = await hit(id, 2), D = r.crash.director as any; r.secs(0.3); r.pad.override = { ...r.pad.override!, steer: -1 }; r.frame(2); let from = D.yaw, most = 0, dark = 0; r.until(() => { const was = dark; dark = D.blind; if (D.away) return false; if (was > 0 || dark > 0) from = D.yaw; else most = Math.max(most, Math.abs(wrapPi(D.yaw - from))); return !!r.crash.crash.last; }, 14); expect(most, id).toBeLessThan(1.15); r.pad.override = null; }
  }, SLOW);
  test('under a roof the camera stays under it', async () => {
    const r = await hit('four-way', 5), D = r.crash.director as any; r.secs(1); const P = r.g.vehicles.player, R = r.g.physics.R, body = r.g.physics.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(P.pos.x, P.pos.y + 5, P.pos.z)), W = 1; r.g.physics.world.createCollider(R.ColliderDesc.cuboid(30, 0.3, 30).setCollisionGroups(r.g.physics.groups(W, 0xffff)), body); let above = 0, n = 0; const y = P.pos.y + 5, x0 = P.pos.x, z0 = P.pos.z, under = () => Math.abs(P.pos.x - x0) < 29 && Math.abs(P.pos.z - z0) < 29; /* rolled out from under it the picture may rise again */
    r.until(() => { n++; if (n > 40 && D.tight && under() && r.camera.position.y > y) above++; return n > 150; }, 4); r.g.physics.world.removeRigidBody(body); expect(above).toBe(0); r.frame(5); r.pad.override = null;
  }, SLOW);
  test('a thin roof (petrol station): it dissolves when the camera is above it, the picture does not jump, the camera comes down to the eaves, and the wreck never fills the picture', async () => {
    const r = await hit('four-way', 7), D = r.crash.director as any, V = D.veil, P = r.g.vehicles.player; r.secs(2.6); /* a run in which the wreck stays under it for most of the time */ const own = { eaves: V.eaves, ray: V.ray, ready: V.ready }, y = P.pos.y + 5, x0 = P.pos.x, z0 = P.pos.z, over = (x: number, z: number) => Math.abs(x - x0) < 13 && Math.abs(z - z0) < 9;
    // a sheet without a collider, as they stand in the city: only the map of drawn things knows it
    V.ready = true; V.eaves = (x: number, z: number) => (over(x, z) ? y : -1e9); V.ray = (o: any, dx: number, dy: number, dz: number, len: number, through?: any) => { const t = (y + 0.4 - o.y) / dy, X = o.x + dx * t, Z = o.z + dz * t; return t > 0 && t < len && over(X, Z) && !through?.(X, y + 0.4, Z) ? t : -1; };
    let was = r.camera.position.y, py = P.pos.y, jump = 0, n = 0, jumps = 0, shut = 0, big = 0, above = 0, solid = 0, low = 0; const cut = D.cut.bind(D); D.cut = () => { jumps++; cut(); }; D.hot.length = 0; D.note = () => {}; /* only the roof counts here: something dear that breaks behind the camera is a reason of its own to turn round */
    r.until(() => { n++; if (D.tight) { const c = r.camera.position; jump = Math.max(jump, Math.abs(c.y - was - (P.pos.y - py))); if (c.y > y + 1) { above++; if (n > 10 && U.uLid.value.w <= 8 && Math.abs(P.pos.z - z0) < 15 /* the wreck is still there, not thirty metres down the road */) solid++; } else if (n > 50) low++; if (!D.sees(D.p, P.pos.x, P.pos.y + 1, P.pos.z)) shut++; if (n > 8 && wreck(r).w > 0.36) big++; } was = r.camera.position.y; py = P.pos.y; return n > 150; }, 4);
    expect(jumps, 'cuts').toBe(0); expect(jump, 'metres between two pictures').toBeLessThan(0.6); expect(above, 'it begins above the roof').toBeGreaterThan(8); expect(solid, 'pictures with a solid roof under the lens, a sixth of a second after the beginning').toBe(0); expect(low, 'and ends below it').toBeGreaterThan(60); expect(shut, 'wreck behind the roof').toBeLessThan(4); expect(big, 'close-ups').toBeLessThan(4);
    Object.assign(V, { ready: own.ready }); delete V.eaves; delete V.ray; delete D.cut; delete D.note; r.frame(5); r.crash.clear(); expect(U.uLid.value.w + U.uLens.value.y, 'nothing dissolves outside a crash').toBe(0); r.pad.override = null;
  }, SLOW);
  test('after a cut a held stick keeps its meaning; on the other side or clearly elsewhere it is read fresh, however fast the thumb was', async () => {
    const r = await hit('four-way', 6), D = r.crash.director as any; r.secs(1.2); D.sweep = () => {}; const put = (steer: number, brake = 0) => { r.pad.override = { ...r.pad.override!, steer, brake, throttle: 0 }; r.frame(2); }, off = () => Math.abs(wrapPi(D.hand - D.yaw));
    const cut = () => { put(0); put(1); D.grip = 1.3; r.frame(3); expect(off(), 'held').toBeCloseTo(1.3, 1); }; const D2 = D.age; expect(D2).toBeGreaterThan(1);
    cut(); put(0.6); expect(off(), 'a little less of the same').toBeCloseTo(1.3, 1); put(-1); expect(off(), 'full right to full left between two pictures').toBeLessThan(0.05);
    cut(); put(0.3, 1); expect(off(), 'from right to down').toBeLessThan(0.05); cut(); put(0); expect(off(), 'let go').toBeLessThan(0.05); delete D.sweep; r.pad.override = null;
  }, SLOW);
  test('what is right at the lens has dissolved and is no wall; a surface over half of the picture is a reason to swing round, also while somebody steers and although the wreck shows in a gap', async () => {
    const r = await hit('four-way', 5), D = r.crash.director as any, P = r.g.vehicles.player, R = r.g.physics.R, W = r.g.physics.world; r.secs(2.6); D.note = () => {}; D.hot.length = 0; const at = () => { const l = Math.hypot(P.pos.x - D.p.x, P.pos.z - D.p.z); return { x: (P.pos.x - D.p.x) / l, z: (P.pos.z - D.p.z) / l, l }; };
    const board = (m: number, f: () => void) => { const { x, z } = at(), h = Math.atan2(x, z) / 2, b = W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(D.p.x + x * m, D.p.y, D.p.z + z * m).setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) })); W.createCollider(R.ColliderDesc.cuboid(12, 12, 0.2).setCollisionGroups(r.g.physics.groups(1, 0xffff)), b); r.g.physics.step(1 / 60); f(); W.removeRigidBody(b); r.g.physics.step(1 / 60); }, sees = (near: number) => D.sees(D.p, P.pos.x, P.pos.y + 1, P.pos.z, near);
    board(3, () => { expect(sees(0), 'for a place to go to it is a wall').toBe(0); expect(sees(5.2), 'in the picture as it is it has dissolved').toBeGreaterThan(0); }); board(at().l * 0.6, () => expect(sees(5.2), 'farther away it is a wall').toBe(0));
    // a long sign: it hides half of every picture that looks this way, but the wreck shows in a gap (a hidden wreck has a rule of its own)
    const yaw = D.yaw; D.sees = () => 1; D.cover = (_c: unknown, y: number) => (Math.abs(wrapPi(y - yaw)) < 0.7 ? 0.6 : 0); (r.crash as any).steer = () => {}; /* the thumb is on the stick, but the wreck stays where it is */ D.cutAge = 9; D.rush = 0; D.goal = D.yaw; D.i = 0; /* and no other turn is on its way: with the stick held there are sixty degrees to each side */ r.pad.override = { ...r.pad.override!, steer: 1 }; let secs = 0; r.until(() => { secs += 1 / 60; return D.cover(null, D.yaw) === 0; }, 5);
    delete D.sees; delete D.cover; delete D.note; delete (r.crash as any).steer; r.pad.override = null; expect(secs, 'seconds until the sign is out of the picture (0.9 without the rule)').toBeLessThan(0.7);
  }, SLOW);
  test('a picture of its own shows a big wheel from its broad side', async () => {
    const r = await hit('four-way', 7), D = r.crash.director as any, P = r.g.vehicles.player.pos; r.secs(0.5); const q = { at: { x: P.x, y: 0, z: P.z }, roll: { pos: { x: P.x, y: 40, z: P.z }, s: 0, path: Array.from({ length: 80 }, (_v, i) => ({ x: P.x + i, z: P.z })) } }, c = { x: P.x, y: 60, z: P.z + 50 };
    const along = D.missing(c, q, Math.PI / 2), across = D.missing(c, q, 0), three = D.missing(c, q, 0.7); expect(along - across, 'edge on').toBeGreaterThan(4); expect(three - across, 'three quarters is fine').toBeLessThan(1.5);
    const w = { ...q, id: 'wheel-x', t: 2.4, down: -1 }; D.pieces.push(w); D.far = w; expect(D.overdue(), 'it still rolls through the picture').toBeNull(); w.t = 2.6; expect(D.overdue()?.id, 'then it is paid').toBe('wheel-x'); D.far = null; D.pieces.length = 0;
  }, SLOW);
});

describe('roofs one can drive under', () => {
  test('a petrol station is one, a house and a sign are not', () => {
    const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed(), geo = (parts: THREE.BufferGeometry[]) => { const n = parts.reduce((a, p) => a + p.getAttribute('position').count, 0), pos = new Float32Array(n * 3); let k = 0; for (const p of parts) { pos.set(p.getAttribute('position').array as Float32Array, k); k += p.getAttribute('position').count * 3; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(Array.from({ length: n }, (_v, i) => i)); g.computeBoundingBox(); return g; };
    const mesh = { name: 'world', geometry: geo([box(0, 5.3, 0, 25, 1.1, 14), ...[-8, 8].flatMap((x) => [-4, 4].map((z) => box(x, 0, z, 0.5, 5.3, 0.5))), box(40, 0, 0, 16, 6, 16), box(-40, 5, 0, 5, 2, 0.3)]) };
    const V = new Veil({ world: { root: { children: [mesh] }, groundY: () => 0 }, gfx: { scene: {} }, setpieces: {} } as never); V.load({ x: 0, z: 0 }, 'x'); for (let i = 0; i < 400 && !V.ready; i++) V.work(50);
    expect(V.ready).toBe(true); expect(V.eaves(0, 0)).toBeGreaterThan(4); expect(V.eaves(0, 0)).toBeLessThan(6); expect(V.eaves(10, 5)).toBeGreaterThan(4); expect(V.eaves(0, 14)).toBeLessThan(-1e8); expect(V.eaves(40, 0), 'a house').toBeLessThan(-1e8); expect(V.eaves(-40, 0), 'a sign').toBeLessThan(-1e8);
    expect(V.ray({ x: 0, y: 12, z: 0 }, 0, -1, 0, 11)).toBeGreaterThan(4); expect(V.ray({ x: 0, y: 12, z: 0 }, 0, -1, 0, 11, (_x, y) => y > 4)).toBe(-1);
  });
});

describe('call-outs', () => {
  test('at once, the newer one wins; a lesser one within a third of a second is dropped, a medal waits a moment; nothing is queued', () => {
    const g = new CallGate(), run = (s: number) => { let c = null; for (let t = 0; t < s - 1e-6; t += 1 / 60) c = g.tick(1 / 60) ?? c; return c; };
    expect(g.offer('KABOOM', '', 'hot')?.a).toBe('KABOOM'); run(0.1); expect(g.offer('BILL x4', '', 'hot')).toBeNull(); expect(g.offer('SILVER', '', 'good')).toBeNull(); expect(run(0.3)?.a, 'the medal').toBe('SILVER');
    run(0.5); expect(g.offer('BILL x5', '', 'hot')?.a, 'the old one goes').toBe('BILL x5'); run(0.05); expect(g.offer('$2.5 MILLION', '', 'hot')?.a, 'more important: at once').toBe('$2.5 MILLION'); expect(g.offer('TANKER', '', 'hot')).toBeNull(); expect(run(3), 'dropped for good').toBeNull(); expect(g.on).toBe(false);
  });
  test('STEP n DONE wins over the BOOM that did it and stays long enough to be read; a medal comes right after it', () => {
    const g = new CallGate(), run = (s: number) => { let c = null; for (let t = 0; t < s - 1e-6; t += 1 / 60) c = g.tick(1 / 60) ?? c; return c; };
    expect(g.offer('KABOOM', '', 'hot')).toBeTruthy(); expect(g.offer('STEP 2 DONE', '', 'good')?.a).toBe('STEP 2 DONE'); expect(g.offer('KABOOM', '', 'hot')).toBeNull(); run(0.6); expect(g.offer('BILL x4', '', 'hot')).toBeNull(); expect(g.offer('SILVER', '', 'good')).toBeNull(); expect(run(0.2)).toBeNull(); expect(run(0.3)?.a).toBe('SILVER'); expect(g.offer('ALL TO PLAN', '', 'good')?.a).toBe('ALL TO PLAN'); run(1); expect(g.offer('DETONATOR', '', 'hot')?.a, 'then the next one').toBe('DETONATOR');
  });
});
