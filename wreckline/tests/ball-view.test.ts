/** BALL & PAIN is a show, but the car one drives comes first: how often does the ball hang between the lens and the player's own car? */
import { expect, test } from 'vitest';
import * as THREE from 'three';
import type { Game } from '../src/core/contracts';
import { CameraRig } from '../src/render/camera';
import { rig } from './powerups-rig';

test('the ball swings beside the car, not in front of the picture of it', async () => {
  const r = await rig(), g = r.g, camera = new THREE.PerspectiveCamera(50, 844 / 390, 0.15, 2700), cam = new CameraRig(Object.create(g, { gfx: { value: { camera, pipe: {} } }, assets: { value: { has: () => false } }, settings: { value: { v: { shake: 1 } } }, events: { value: { on() {} } } }) as Game), n = { all: 0, hides: 0, longest: 0 }; let row = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (const [how, speed] of [['straight', 70], ['straight', 45], ['weave', 55], ['drift', 36], ['hop', 60], ['brake', 50]] as const) {
    r.p.reset!(); r.v.place(r.me, { x: 0, y: 0, z: 700 }, 0, speed, true); let t = 0; r.auto.set(r.me, (v) => { v.boost = 1; v.input.throttle = v.fwdSpeed < speed ? 1 : 0; v.input.boost = speed > 58; v.input.steer = how === 'weave' ? Math.sin(t * 1.4) * 0.6 : how === 'drift' ? (Math.sin(t * 0.8) > 0 ? 1 : -1) : 0; v.input.drift = how === 'drift' && t % 2 < 1; v.input.brake = how === 'brake' && t % 3 > 2.4 ? 1 : 0; if (r.me.pos.z < -700 || Math.abs(r.me.pos.x) > 700) r.v.place(r.me, { x: 0, y: 0, z: 700 }, 0, speed, true); }); r.p.give(r.me, 'ballpain'); r.p.use(r.me); cam.cut();
    for (let i = 0; i < 60 * 10; i++) {
      t += 1 / 60; r.step(); const E = r.p.effects.find((e) => e.id === 'ballpain') as any; if (!E?.joint) break; if (how === 'hop' && i % 90 === 60) { const q = E.body.linvel(); E.body.setLinvel({ x: q.x, y: 11, z: q.z }, true); } /* it jumps off kerbs, cars and rubble */
      cam.mode = 'chase'; cam.update(1 / 60, 1 / 60, 1); camera.updateMatrixWorld(true); if (i < 40) continue; const p = E.body.translation(); A.copy(camera.position); B.set(r.me.pos.x, r.me.pos.y + 0.7, r.me.pos.z).sub(A); C.set(p.x, p.y, p.z).sub(A); const L = B.length(), k = C.dot(B) / (L * L), off = C.addScaledVector(B, -k).length(); const hides = k > 0.05 && k < 0.95 && off < 0.8 * 0.85; n.all++; if (hides) { n.hides++; row++; n.longest = Math.max(n.longest, row); } else row = 0;
    }
  }
  expect(n.all).toBeGreaterThan(2500); expect(n.hides / n.all).toBeLessThan(0.01); expect(n.longest, 'pictures in a row').toBeLessThan(16);
}, 200_000);
