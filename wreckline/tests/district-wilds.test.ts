import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, World, type BuiltMap } from '../src/world/world';
import { ring } from '../src/world/districts/ring';
import { DISTRICTS } from '../src/world/districts/index';
import { hill } from '../src/world/districts/hill';
import { WILDS } from '../src/world/districts/wilds-road';
import { wildsData } from '../src/world/districts/wilds-data';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';
import { along, lengthOf } from '../src/world/roads';
import { spot } from '../src/world/districts/ring-kit';

vi.setConfig({ testTimeout: 90_000 });
const spots = new Map<readonly V3[], { x: number; z: number }[]>();
const near = (w: readonly V3[], x: number, z: number): { d: number; s: number } => { let d = 1e9, at = 0, l = spots.get(w); if (!l) { l = []; for (let s = 0; s <= lengthOf(w); s += 2) l.push(spot(w, s)); spots.set(w, l); } for (let i = 0; i < l.length; i++) { const e = Math.hypot(l[i].x - x, l[i].z - z); if (e < d) { d = e; at = i * 2; } } return { d, s: at }; };

describe('the wild tracks', () => {
  let m: BuiltMap; beforeAll(() => { m = buildMap(1203, DISTRICTS); }, 90_000);
  test('something to do every few seconds, and light all the way', () => {
    for (const w of WILDS) {
      const L = lengthOf(w.pts), fun = m.b.props.filter((p) => !['lamp', 'oldlamp', 'cafe_chair', 'floodlight', 'bush', 'pine_a', 'pine_b', 'pine_c'].includes(p.type)).map((p) => near(w.pts, p.x, p.z)).filter((q) => q.d < w.hw + 2).map((q) => q.s).sort((a, b) => a - b), light = m.b.lamps.filter((l) => l.radius > 8).map((l) => near(w.pts, l.x, l.z)).filter((q) => q.d < 9).map((q) => q.s).sort((a, b) => a - b);
      let gap = 0, dark = 0; [...fun, L].reduce((a, b) => { gap = Math.max(gap, b - a); return b; }, 0); [...light, L].reduce((a, b) => { dark = Math.max(dark, b - a); return b; }, 0); expect(gap, `${w.id} longest stretch with nothing to hit`).toBeLessThan(50); expect(dark, `${w.id} longest stretch without a lamp`).toBeLessThan(45);
    }
  });
  test('nothing of the districts stands on them, no pines', () => { const bad: string[] = []; for (const w of WILDS) for (const q of m.b.models) if (near(w.pts, q.x, q.z).d < w.hw + 1.5) bad.push(`${w.id} ${q.name} ${q.x.toFixed(0)},${q.z.toFixed(0)}`); for (const w of WILDS) for (const p of m.b.props) if (p.type.startsWith('pine_') && near(w.pts, p.x, p.z).d < w.hw + 1.5) bad.push(`${w.id} pine ${p.x.toFixed(0)},${p.z.toFixed(0)}`); expect(bad).toEqual([]); });
  test('nothing thin and solid stands beside a track or on the beach: poles are props, and they snap', () => {
    const bad: string[] = []; for (const c of m.b.colliderDefs) { if (c.t !== 'box' || Math.max(c.hx, c.hz) > 0.36 || c.hy < 0.5) continue; const y = m.b.groundY(c.x, c.z); if (c.y - c.hy - y > 1.6 || c.y + c.hy - y < 0.6) continue; const on = WILDS.find((w) => near(w.pts, c.x, c.z).d < w.hw + 9); if (on || (c.z > 782 && c.x > -340 && c.x < 700 && y < 3.4)) bad.push(`${on?.id ?? 'beach'} ${c.x.toFixed(0)},${c.z.toFixed(0)} ${c.hx.toFixed(2)}`); }
    expect(bad).toEqual([]); const poles = m.b.props.filter((p) => p.type === 'stringpole'); for (const w of WILDS) expect(poles.filter((p) => near(w.pts, p.x, p.z).d < 12).length, w.id).toBeGreaterThan(5);
  });
  test('every track has its finds', () => { for (const w of WILDS) for (const k of ['gate', 'billboard', 'jump']) { const l = wildsData.collectibles.filter((c) => c.kind === k && c.id.endsWith('-' + w.id.slice(5))); expect(l.length, `${w.id} ${k}`).toBe(1); if (k === 'billboard') expect(m.b.props.some((p) => p.type.startsWith('billboard') /* planks out here, a photograph beside a road: hangBoards() in adverts.ts */ && Math.hypot(p.x - l[0].pos.x, p.z - l[0].pos.z) < 3), l[0].id).toBe(true); } });
  test('you can turn off the road into every track, at both ends', async () => {
    await initRapier(); const ph = new Physics(new Events()); m.terrain.colliders(ph); m.b.colliders(ph); ph.step(1 / 60); const bad: string[] = [];
    for (const w of WILDS) for (const e of [0, 1]) { const L = lengthOf(w.pts), a = spot(w.pts, e ? L : 0), n = m.graph.nearestLane(a, 40, undefined, true); if (!n) continue; /* two tracks that meet */ const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; m.graph.laneAt(n.lane, n.s, o); const c = spot(w.pts, e ? L - 10 : 10); let open = 0; for (const off of [-3, -1.5, 0, 1.5, 3]) { const q = { x: o.pos.x + a.rx * off, y: Math.max(o.pos.y, m.b.groundY(o.pos.x, o.pos.z)) + 0.75, z: o.pos.z + a.rz * off }, t = { x: c.x + a.rx * off, z: c.z + a.rz * off }, l = Math.hypot(t.x - q.x, t.z - q.z), ty = m.b.groundY(t.x, t.z) + 0.75, d = { x: (t.x - q.x) / l, y: (ty - q.y) / l, z: (t.z - q.z) / l }, h = ph.ray(q, d, l, Layer.WORLD); if (!h || (h.normal && h.normal.y > 0.6)) open++; } if (open < 4) bad.push(`${w.id} ${e ? 'end' : 'start'} ${a.x.toFixed(0)},${a.z.toFixed(0)} on ${n.lane.road}: ${open} of 5 open`); }
    expect(bad).toEqual([]);
  });
  test('halo lamps fit in their batch', () => { expect(m.b.lamps.filter((l) => (l.halo ?? 0) > 0).length).toBeLessThan(3900); });
});

/** The real car, real physics, real props on ring and hill. */
describe('driving the wild tracks', () => {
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
      const p0 = along(pts, s), look = along(pts, Math.min(L, s + 7 + v.speed * 0.34)), far = along(pts, Math.min(L, s + 10 + v.speed * 0.9)), ex = v.pos.x - p0.p.x, ez = v.pos.z - p0.p.z, wide = -p0.d.z * ex + p0.d.x * ez, soon = along(pts, Math.min(L, s + 5 + v.speed * 0.3)), kap = Math.atan2(p0.d.x * soon.d.z - p0.d.z * soon.d.x, p0.d.x * soon.d.x + p0.d.z * soon.d.z) / (5 + v.speed * 0.3), dx = look.p.x - v.pos.x, dz = look.p.z - v.pos.z, ang = Math.atan2(dx * v.right.x + dz * v.right.z, dx * v.fwd.x + dz * v.fwd.z), bend = Math.abs(Math.atan2(p0.d.x * far.d.z - p0.d.z * far.d.x, p0.d.x * far.d.x + p0.d.z * far.d.z)) / (10 + v.speed * 0.9), want = Math.min(vmax, Math.sqrt((o.corner ?? 16) / Math.max(1e-4, bend)));
      v.input.steer = Math.max(-1, Math.min(1, ang * 2.6 - wide * 0.05 + (kap * v.speed * v.speed) / 26)); v.input.throttle = v.speed < want ? 1 : 0; v.input.brake = v.speed > want + 5 ? 1 : 0; v.input.boost = !!o.boost && v.speed < want; v.input.drift = false; if (o.boost) v.boost = v.boostMax;
      step(); top = Math.max(top, v.speed); if (t > 60 && v.speed < slow) { slow = v.speed; at = `${v.pos.x.toFixed(0)},${v.pos.y.toFixed(1)},${v.pos.z.toFixed(0)}`; } if (v.up.y < 0.2 && !flipped) { flipped = true; at = `flip ${s.toFixed(0)}m v${v.speed.toFixed(0)}`; console.log(at); } low = Math.min(low, v.pos.y - w.groundY(v.pos.x, v.pos.z));
      if (v.grounded === 0) air += 1 / 60; else { if (air > 0.5 && !land) { land = { ...v.pos }; if (o.stopOnLand) { step(90); if (v.up.y < 0.2) flipped = true; best = Math.max(best, air); done = true; break; } } best = Math.max(best, air); air = 0; }
    }
    return { done, slow, top, air: best, flipped, seconds: t / 60, land, low, at };
  }
  test.each(WILDS.map((w) => w.id))('%s: down the middle and on the right, both ways', (id) => {
    const seg = w.skyway.segments.find((q) => q.road === id)!, mid = seg.pts as V3[]; for (const way of [1, -1] as const) for (const off of [0, 2.3]) {
      const l: V3[] = []; for (let s = 1; s < lengthOf(mid); s += 6) { const c = spot(mid, s, off * way); l.push({ x: c.x, y: w.groundY(c.x, c.z), z: c.z }); } if (way < 0) l.reverse();
      const r = drive(l, 14, 25, { limit: 70, corner: 10 }); console.log(id, way, off, JSON.stringify(r)); expect(r.done, `${id} ${way} ${off} ${JSON.stringify(r)}`).toBe(true); expect(r.flipped, `${id} ${way} ${off} ${r.at}`).toBe(false); expect(r.slow, `${id} ${way} ${off} stuck at ${r.at}`).toBeGreaterThan(3); if (off) expect(r.air, `${id} ${way} flies`).toBeGreaterThan(0.45); expect(r.low, `${id} ${way} ${off} under the ground`).toBeGreaterThan(-1);
    }
  });
});
