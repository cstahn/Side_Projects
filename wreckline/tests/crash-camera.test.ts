/** What the player sees during a crash (src/modes/crash/camera.ts) and what is written under the counter (src/ui/hud/crash.ts), with real physics in Glasshouse. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { crashRig, type CrashRig } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { CallGate } from '../src/ui/hud/crash';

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
  test('the stick moves the wreck also while the picture shows something that falls elsewhere, and a BOOM brings the picture back', async () => {
    const r = await hit('four-way', 3), c = r.crash, D = c.director; r.secs(1.5); (D as any).swing = () => {}; (D as any).shows = () => false; (r.g.setpieces as any).hold = null; /* this is about the picture, not about who may do it */ r.g.setpieces.fire('crane', 1, { x: 0, y: 0, z: 0 });
    expect(r.until(() => D.away, 8), 'a picture of its own').toBe(true); expect(D.falling, 'before it lands').toBe(true); const b = r.g.vehicles.player.body, A = b.linvel(), a = { x: A.x, z: A.z }, hand = D.hand; r.pad.override = { ...r.pad.override!, steer: 1 }; r.secs(0.4); const B = b.linvel(); expect(D.away).toBe(true); expect(D.hand).toBe(hand); expect(Math.hypot(B.x - a.x, B.z - a.z)).toBeGreaterThan(1.5);
    c.crash.detonator.ready = true; r.pad.press('detonate'); r.until(() => c.crash.detonator.blasts > 0, 1); r.frame(2); expect(D.away).toBe(false); delete (D as any).swing; delete (D as any).shows; r.pad.override = null;
  }, SLOW);
  test('under a roof the camera stays under it', async () => {
    const r = await hit('four-way', 5), D = r.crash.director as any; r.secs(1); const P = r.g.vehicles.player, R = r.g.physics.R, body = r.g.physics.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(P.pos.x, P.pos.y + 5, P.pos.z)), W = 1; r.g.physics.world.createCollider(R.ColliderDesc.cuboid(30, 0.3, 30).setCollisionGroups(r.g.physics.groups(W, 0xffff)), body); let above = 0, n = 0; const y = P.pos.y + 5;
    r.until(() => { n++; if (n > 40 && D.tight && r.camera.position.y > y) above++; return n > 150; }, 4); r.g.physics.world.removeRigidBody(body); expect(above).toBe(0); r.frame(5); r.pad.override = null;
  }, SLOW);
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
