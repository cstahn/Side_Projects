import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { ring } from '../src/world/districts/ring';
import { hill } from '../src/world/districts/hill';
import { hillData } from '../src/world/districts/hill-data';
import { DAM, RUNWAY, SPILL } from '../src/world/districts/hill-road';
import { LINKS } from '../src/world/districts/plan';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';
import { World } from '../src/world/world';
import { along, lengthOf } from '../src/world/roads';
import { spot } from '../src/world/districts/ring-kit';
import { PLAN, slipLine } from '../src/world/districts/ring';
import { LEGS } from '../src/world/districts/ring-road';

vi.setConfig({ testTimeout: 90_000 });
let map: BuiltMap, ph: Physics; const down = { x: 0, y: -1, z: 0 };
beforeAll(async () => { await initRapier(); map = buildMap(1203, [ring, hill]); ph = new Physics(new Events()); map.terrain.colliders(ph); map.b.colliders(ph); ph.step(1 / 60); }, 90_000);
const blocked = (p: V3, h: number, lift = 0.6): string | null => { const c = ph.world.intersectionWithShape({ x: p.x, y: p.y + lift + 0.6, z: p.z }, { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, new ph.R.Cuboid(1, 0.6, 2.2)); if (!c) return null; const r = ph.ref(c.handle), t = c.translation(); return `${r && 'surface' in r ? r.surface : r?.kind} at ${t.x.toFixed(0)},${t.y.toFixed(1)},${t.z.toFixed(0)}`; };

describe('driving ring and hill', () => {
  let g: Game, w: World, v: Vehicle, step: (n?: number) => void;
  beforeAll(async () => {
    await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
    g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
    (g as any).props = createProps(g); (g as any).setpieces = createSetPieces(g); w = new World(g, true, [ring, hill]); (g as any).world = w; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player;
    const S: any[] = [g.world, g.vehicles, g.props, g.setpieces]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const q of S) q.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const q of S) q.postPhysics?.(1 / 60); time.now += 1 / 60; } };
  }, 90_000);
  interface Run { done: boolean; slow: number; top: number; air: number; flipped: boolean; seconds: number; land: V3 | null; low: number; at: string }
  function drive(pts: V3[], v0: number, vmax: number, o: { limit?: number; boost?: boolean; stopOnLand?: boolean; corner?: number } = {}): Run {
    g.props.restore(); const a = along(pts, 0.1), L = lengthOf(pts); g.vehicles.place(v, { x: pts[0].x, y: pts[0].y + 0.1, z: pts[0].z }, Math.atan2(-a.d.x, -a.d.z), v0, true); v.wrecked = false; let s = 0, air = 0, best = 0, slow = 1e9, top = 0, done = false, flipped = false, land: V3 | null = null, low = 1e9, at = '', t = 0;
    for (; t < (o.limit ?? 60) * 60; t++) {
      let bd = 1e9, bs = s; for (let q = Math.max(0, s - 4); q < Math.min(L, s + 40); q += 1) { const p = along(pts, q).p, d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z); if (d < bd) { bd = d; bs = q; } } s = bs; if (s > L - 6) { done = true; break; }
      const p0 = along(pts, s), look = along(pts, Math.min(L, s + 7 + v.speed * 0.34)), far = along(pts, Math.min(L, s + 10 + v.speed * 0.9)), dx = look.p.x - v.pos.x, dz = look.p.z - v.pos.z, ang = Math.atan2(dx * v.right.x + dz * v.right.z, dx * v.fwd.x + dz * v.fwd.z), bend = Math.abs(Math.atan2(p0.d.x * far.d.z - p0.d.z * far.d.x, p0.d.x * far.d.x + p0.d.z * far.d.z)) / (10 + v.speed * 0.9), want = Math.min(vmax, Math.sqrt((o.corner ?? 16) / Math.max(1e-4, bend)));
      v.input.steer = Math.max(-1, Math.min(1, ang * 2.6)); v.input.throttle = v.speed < want ? 1 : 0; v.input.brake = v.speed > want + 5 ? 1 : 0; v.input.boost = !!o.boost && v.speed < want; v.input.drift = false; if (o.boost) v.boost = v.boostMax;
      step(); top = Math.max(top, v.speed); if (t > 60 && v.speed < slow) { slow = v.speed; at = `${v.pos.x.toFixed(0)},${v.pos.y.toFixed(1)},${v.pos.z.toFixed(0)}`; } if (v.up.y < 0.2) flipped = true; low = Math.min(low, v.pos.y - w.groundY(v.pos.x, v.pos.z));
      if (v.grounded === 0) air += 1 / 60; else { if (air > 0.5 && !land) { land = { ...v.pos }; if (o.stopOnLand) { step(90); if (v.up.y < 0.2) flipped = true; best = Math.max(best, air); done = true; break; } } best = Math.max(best, air); air = 0; }
    }
    return { done, slow, top, air: best, flipped, seconds: t / 60, land, low, at };
  }
  /** Line down the middle of the right (way 1) or left (way -1) carriageway of one road or a chain of them. */
  const lane = (ids: string[], way: 1 | -1, off = 5): V3[] => { const out: V3[] = []; for (const id of ids) { const segs = w.graph.segments.filter((q) => q.road === id); for (const q of way > 0 ? segs : [...segs].reverse()) { const L = lengthOf(q.pts), l: V3[] = []; for (let s = 1; s < L; s += 6) { const c = spot(q.pts, s, off * way); l.push({ x: c.x, y: c.y, z: c.z }); } out.push(...(way > 0 ? l : l.reverse())); } } return out; };
  test('dbg', async () => { const pts = lane(['ring-dockview', 'ring-north'], 1, 7); const L: string[] = []; const o = step; let n = 0; const real = step; step = (k = 1) => { real(k); if (n++ % 3 === 0) { const q = w.graph.nearestLane(v.pos, 30); L.push(`${v.pos.x.toFixed(0)},${v.pos.z.toFixed(0)} y${v.pos.y.toFixed(2)} g${v.grounded} v${v.speed.toFixed(0)} gy${w.groundY(v.pos.x, v.pos.z).toFixed(2)} lane${q ? q.lane.pts[0].y.toFixed(1) + ' ' + q.dist.toFixed(1) + q.lane.road : '-'} up${v.up.y.toFixed(2)} vy${v.vel.y.toFixed(1)}`); } }; drive(pts.slice(20), 60, 74, { limit: 9, boost: true, corner: 34 }); step = o; (await import('node:fs')).writeFileSync('/tmp/claude-0/s/826104784036/scratchpad/ring/dbg.txt', L.join('\n')); });
});
