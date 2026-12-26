/** GUTTER BALL is a joke one has to see: from the hand until it hits something it is in the picture, on both shapes of phone, and not behind the buttons under the right thumb or behind one's own car. The real city and the real camera; a robot drives, somebody else throws. */
import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { BotStyle } from '../src/debug/bot';
import { BALL } from '../src/weapons/ball';
import { watch } from './view-kit';

/** FIRE, BRAKE, DRIFT and GAS on a picture 390 high: metres from the right edge, from the top, radius (units of the screen, measured in the game). */
const PADS = [[57, 243, 31], [129, 274, 29], [137, 338, 33], [60, 328, 43]] as const, A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion();
const E = process.env, SLOW = 3_600_000;
test('eight of ten balls stay in the picture until they have hit something, on the wide and on the upright phone', async () => {
  const w = await watch(), g = w.r.g as any, W = g.weapons, out: Record<string, { n: number; good: number; first: number; why: Record<string, number> }> = {}; g.save.d.level = 30; g.save.d.gear = 'ball'; expect(W.open('ball')).toBe(true);
  for (const [name, wide] of [['upright', 700], ['wide', 844]] as const) {
    const T = (out[name] = { n: 0, good: 0, first: 0, why: {} as Record<string, number> }); w.lens.aspect = wide / 390; w.lens.updateProjectionMatrix();
    /** Where does one lose it? '' = one sees at least a third of it. */ const lost = (p: THREE.Vector3): string => {
      const v = g.vehicles.player, e = w.lens.matrixWorld.elements; let seen = 0, why = 'edge'; w.lens.updateMatrixWorld(true); for (const [a, b] of [[0, 0], [0, 0.75], [0.7, 0], [-0.7, 0], [0.5, 0.5], [-0.5, 0.5]]) {
        A.set(p.x + e[0] * a * BALL.r, p.y + b * BALL.r, p.z + e[2] * a * BALL.r); B.copy(A).applyMatrix4(w.lens.matrixWorldInverse); if (B.z > -0.5) continue; B.applyMatrix4(w.lens.projectionMatrix); const x = (B.x * 0.5 + 0.5) * wide, y = (0.5 - B.y * 0.5) * 390; if (x < 0 || x > wide || y < 0 || y > 390) continue; if (PADS.some(([r, t, s]) => Math.hypot(wide - r - x, t - y) < s)) { why = 'pads'; continue; }
        // behind one's own car: the line from the lens to it goes through the box of the body
        Q.set(v.rot.x, v.rot.y, v.rot.z, v.rot.w).invert(); const c = v.def.half, o = B.copy(w.lens.position).sub(v.pos).applyQuaternion(Q), d = A.clone().sub(v.pos).applyQuaternion(Q).sub(o); let t0 = 0, t1 = 1; for (const [s, m, n, h] of [[o.x, d.x, -c.x, c.x], [o.y, d.y, 0, c.y * 2], [o.z, d.z, -c.z, c.z]]) { let a0 = (n - s) / (m || 1e-9), a1 = (h - s) / (m || 1e-9); if (a0 > a1) [a0, a1] = [a1, a0]; t0 = Math.max(t0, a0); t1 = Math.min(t1, a1); } if (t0 < t1) { why = 'car'; continue; } seen++;
      } return seen >= 2 ? '' : why; };
    for (const [mode, id, style, sd] of [['roam', 'rush', 'hands', 7], ['roam', 'rush', 'casual', 18], ['race', 'race-glass', 'hands', 5], ['roam', 'rush', 'hands', 29]] as [string, string, BotStyle, number][]) {
      (w.r as any).renew(sd); g.settings.v.rivalsShoot = false; w.r.start(mode as never, id); w.r.bot(style, sd); w.cam.cut(); let hits = 0, wait = 1, shot: { b: any; bad: number; n: number; why: string } | null = null; const off = g.events.on('smash', (e: any) => { if (shot && e.instigator === 1 && Math.hypot(e.pos.x - shot.b.p.x, e.pos.z - shot.b.p.z) < 4) hits++; });
      const end = (): void => { if (!shot || shot.n < 6) { shot = null; return; } T.n++; if (shot.bad <= 2) T.good++; else T.why[shot.why] = (T.why[shot.why] ?? 0) + 1; if (E.DUMP) console.log(name, id, style, sd, shot.n, 'bad', shot.bad, shot.why, 'mark', shot.b.mark?.v?.def.id ?? '-', 'pins', shot.b.pins, 'end', shot.b.done); shot = null; };
      for (let i = 0; i < 60 * +(E.SECS ?? 45) && g.playing; i++) {
        w.frame(); if (g.modes.view.phase !== 'play') continue; if (shot) { const s: { b: any; bad: number; n: number; why: string } = shot; s.n++; const y = lost(s.b.now); if (y && s.n > 6 /* it comes over the bonnet */) { s.bad++; s.why = y; if (E.DUMP && s.bad === 1) { const v = g.vehicles.player, x = s.b.p.x - v.pos.x, z = s.b.p.z - v.pos.z; console.log('  lost', y, 'after', s.n, 'at', (x * v.fwd.x + z * v.fwd.z).toFixed(0), 'm ahead', (x * v.right.x + z * v.right.z).toFixed(0), 'm right, car', v.speed.toFixed(0), 'm/s, turns', v.ang.y.toFixed(2), 'ball', Math.hypot(s.b.v.x, s.b.v.z).toFixed(0)); } } if (s.b.pins || s.b.done >= 0 || hits || !W.ball.balls.includes(s.b) || s.n > 150) end(); }
        if ((wait -= 1 / 60) < 0 && !shot && !g.vehicles.player.wrecked && g.vehicles.player.speed > 12) { for (const b of [...W.ball.balls]) W.ball.drop(b); wait = 1.6; hits = 0; const M = W.aim.mark; if (W.ball.fire(g.vehicles.player, M && { ...M, pos: { ...M.pos } })) shot = { b: W.ball.balls.at(-1), bad: 0, n: 0, why: '' }; }
      } off?.(); W.ball.reset();
    }
  }
  const say = JSON.stringify(out); console.log(say); if (E.OUT) (await import('node:fs')).appendFileSync(E.OUT, say + '\n'); w.lens.aspect = 844 / 390; w.lens.updateProjectionMatrix(); for (const T of Object.values(out)) { expect(T.n).toBeGreaterThan(40); expect(T.good / T.n, say).toBeGreaterThanOrEqual(0.8); }
}, SLOW);
