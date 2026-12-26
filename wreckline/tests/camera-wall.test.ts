/** The chase camera of a car that stands against a wall: near and over the roof, looking where the car can go. Never from straight above, never from inside the house. */
import { expect, test } from 'vitest';
import * as THREE from 'three';
import type { Game } from '../src/core/contracts';
import { Layer } from '../src/core/contracts';
import { CameraRig } from '../src/render/camera';
import { rig } from './modes-kit';

const T = 1 / 60, D = new THREE.Vector3();
export function lens(g: Game, Rig: new (g: Game) => any = CameraRig): { camera: THREE.PerspectiveCamera; cam: any } { const camera = new THREE.PerspectiveCamera(50, 844 / 390, 0.15, 2700); return { camera, cam: new Rig(Object.create(g, { gfx: { value: { camera, pipe: {} } }, assets: { value: { has: () => false } }, settings: { value: { v: { shake: 1 } } }, events: { value: { on() {} } } }) as Game) }; }
/** Degrees the lens looks down. */ const down = (c: THREE.PerspectiveCamera): number => { c.updateMatrixWorld(true); return (-Math.asin(c.getWorldDirection(D).y) * 180) / Math.PI; };

test('tail, side or nose against a house: the picture shows the way ahead', async () => {
  const r = await rig(), g = r.g, v = g.vehicles.player as any, W = g.world; r.start('roam', 'roam'); for (const o of [...g.vehicles.list]) if (o !== v) g.vehicles.despawn(o); const { camera, cam } = lens(g), out = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, n = { tail: 0, side: 0, nose: 0 }, bad: string[] = [];
  const step = Math.max(1, Math.floor(W.lanes.length / 260)); for (let i = 0; i < W.lanes.length; i += step) {
    const l = W.lanes[i]; W.laneAt(l, l.len * ((i * 0.37) % 1), out as never); const a = (i * 2.399) % 6.28, dx = Math.sin(a), dz = Math.cos(a), h = g.physics.ray({ x: out.pos.x, y: out.pos.y + 1.2, z: out.pos.z }, { x: dx, y: 0, z: dz }, 40, Layer.WORLD); if (!h || Math.abs(h.normal.y) > 0.3 || h.dist < 6) continue; const nx = h.normal.x, nz = h.normal.z, how = (['tail', 'side', 'nose'] as const)[i % 3], off = how === 'side' ? v.def.half.x + 0.3 : v.def.half.z + 0.4;
    const x = h.point.x + nx * off, z = h.point.z + nz * off, y = W.groundY(x, z); if (Math.abs(y - out.pos.y) > 2) continue; const face = Math.atan2(-nx, -nz) + (how === 'side' ? Math.PI / 2 : how === 'nose' ? Math.PI : 0); g.vehicles.place(v, { x, y: y + 0.05, z }, face, 0, true); g.physics.step(T); cam.mode = 'chase'; cam.cut(); v.grounded = 4; for (let k = 0; k < 150; k++) cam.update(T, T, 1); n[how]++;
    const c = camera.position, q = down(camera), ux = c.x - v.pos.x, uy = c.y - v.pos.y - 1.25, uz = c.z - v.pos.z, L = Math.hypot(ux, uy, uz), shut = g.physics.ray({ x: v.pos.x, y: v.pos.y + 1.25, z: v.pos.z }, { x: ux / L, y: uy / L, z: uz / L }, L, Layer.WORLD | Layer.SETPIECE), ahead = D.x * v.fwd.x + D.z * v.fwd.z; if (q > 41 || shut || ahead < 0.3) bad.push(`${how} ${l.road} ${x.toFixed(0)} ${z.toFixed(0)}: ${q.toFixed(0)} down${shut ? `, wall ${shut.dist.toFixed(1)} of ${L.toFixed(1)}` : ''}, ahead ${ahead.toFixed(2)}`);
  }
  console.log(JSON.stringify(n), bad.length, bad.slice(0, 14).join('\n')); expect(Math.min(n.tail, n.side, n.nose)).toBeGreaterThan(12); expect(bad.length, bad.join('\n')).toBeLessThanOrEqual((n.tail + n.side + n.nose) * 0.03); r.menu();
}, 240_000);
