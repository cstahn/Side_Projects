/** Drives a car along a line with real physics through Rustwater. Used by district-rustwater.test.ts. */
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { createSave } from '../src/core/save';
import { clamp, headingOf, wrapPi } from '../src/core/math';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { World } from '../src/world/world';
import { createVehicles } from '../src/vehicle/vehicles';
import { DISTRICTS } from '../src/world/districts/index';
import { rustwater } from '../src/world/districts/rustwater';

export interface Drive { done: boolean; seconds: number; air: number; maxY: number; minY: number; top: number; land: V3 | null; end: V3; speed: number; smashed: number; hits: string[]; stuckAt: V3 | null; wrecked: boolean }
export interface Rig { g: Game; v: Vehicle; step(n?: number): void; reset(): void; drive(pts: readonly { x: number; z: number }[], o?: { speed?: number; boost?: boolean; cruise?: number; secs?: number; loop?: boolean; near?: number }): Drive }
export async function rustwaterRig(car = 'rivet'): Promise<Rig> {
  await initRapier(); DISTRICTS.splice(0, DISTRICTS.length, rustwater); const events = new Events(), physics = new Physics(events), time = { now: 0, real: 0, scale: 1, frame: 0 };
  const g = { events, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0.2, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game, G = g as any;
  G.props = createProps(g); G.setpieces = createSetPieces(g); G.world = new World(g); G.vehicles = createVehicles(g); G.vehicles.autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar(car); const v = g.vehicles.player, S: any[] = [g.world, g.vehicles, g.props, g.setpieces]; let smashed = 0, hits: string[] = [];
  events.on('smash', () => smashed++); events.on('impact', (e) => { if (e.a === v && !e.b && e.speed > 9 && Math.abs(e.normal.y) < 0.6) hits.push(`${Math.round(e.point.x)},${e.point.y.toFixed(1)},${Math.round(e.point.z)} at ${Math.round(e.speed)}`); });
  const step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; } };
  const rig: Rig = {
    g, v, step, reset() { g.props.restore(); g.setpieces.restore(); },
    drive(pts, o = {}) {
      const a = pts[0], c = pts[1]; smashed = 0; hits = []; g.vehicles.place(v, { x: a.x, y: g.world.groundY(a.x, a.z) + 0.1, z: a.z }, headingOf(c.x - a.x, c.z - a.z), o.speed ?? 20, true); v.boost = v.boostMax;
      const r: Drive = { done: false, seconds: 0, air: 0, maxY: -99, minY: 99, top: 0, land: null, end: v.pos, speed: 0, smashed: 0, hits, stuckAt: null, wrecked: false }; let i = 1, still = 0, flying = 0; const N = o.near ?? 9;
      for (let k = 0; k < (o.secs ?? 60) * 60; k++) {
        // pure pursuit: a point some way ahead on the line
        while (i < pts.length - 1 && Math.hypot(pts[i].x - v.pos.x, pts[i].z - v.pos.z) < Math.max(N, v.speed * 0.42)) i++; const t = pts[i], e = wrapPi(headingOf(t.x - v.pos.x, t.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)), I = v.input, want = Math.abs(e) > 0.5 ? 14 : Math.abs(e) > 0.22 ? 24 : (o.cruise ?? 99);
        I.steer = clamp(-e * 2.6, -1, 1); I.throttle = v.speed < want ? 1 : 0; I.brake = v.speed > want + 4 ? 0.8 : 0; I.boost = !!o.boost && Math.abs(e) < 0.15; if (o.boost) v.boost = v.boostMax; I.drift = false; I.pitch = 0; step();
        r.seconds = k / 60; r.top = Math.max(r.top, v.speed); r.maxY = Math.max(r.maxY, v.pos.y); r.minY = Math.min(r.minY, v.pos.y); if (v.airTime > 0.25) flying = v.airTime; else if (flying) { if (flying > r.air) { r.air = flying; r.land = { ...v.pos }; } flying = 0; }
        still = v.speed < 1.5 ? still + 1 : 0; if (still > 90 || v.wrecked || v.pos.y < -6) { r.stuckAt = { ...v.pos }; break; } if (i === pts.length - 1 && Math.hypot(pts[i].x - v.pos.x, pts[i].z - v.pos.z) < Math.max(N, 12)) { r.done = true; break; }
      }
      r.end = { ...v.pos }; r.speed = v.speed; r.smashed = smashed; r.wrecked = v.wrecked; return r;
    },
  };
  step(20); return rig;
}
