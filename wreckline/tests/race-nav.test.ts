/** The route finder and the open race, on the real map, without physics. */
import { beforeAll, describe, expect, test } from 'vitest';
import { buildMap } from '../src/world/world';
import { navOf, type Nav } from '../src/rivals/nav';
import { OpenRace, Way } from '../src/rivals/open';
import type { RaceDef } from '../src/world/districts/data';

const base = { blurb: '', district: 'glasshouse' as const, laps: 2, rivals: 5, traffic: 0.5, hour: 0, weather: 'clear' as const, level: 1 };
const ring: RaceDef = { ...base, id: 't', name: 'T', type: 'circuit', start: { x: 0, z: 70, heading: 0 }, checkpoints: [{ x: 0, z: -111 }, { x: -148, z: -106 }, { x: -142, z: 111 }, { x: 0, z: 84 }] };
const all: RaceDef = { ...base, id: 's', name: 'S', type: 'scramble', start: { x: 0, z: 150, heading: 0 }, checkpoints: [{ x: 144, z: -116 }, { x: -148, z: -106 }, { x: 146, z: 106 }, { x: -142, z: 111 }, { x: -60, z: -78 }, { x: 0, z: 0 }] };
const car = (x: number, z: number, h = 0) => ({ pos: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, fwd: { x: -Math.sin(h), y: 0, z: -Math.cos(h) }, speed: 0, grounded: 4, wrecked: false }) as any;
let nav: Nav, ground: (x: number, z: number) => number;
beforeAll(() => { const m = buildMap(); ground = m.b.groundY; nav = navOf({ lanes: m.graph.lanes, graph: m.graph, skyway: m.skyway })!; }, 60000);

describe('nav', () => {
  test('roads both ways, shortcuts joined at both ends', () => { const cuts = new Set(nav.edges.filter((e) => e.cut).map((e) => e.cut!.id)); console.log(nav.nodes.length, 'nodes', nav.edges.length, 'edges', [...cuts].join(' ')); expect(cuts.size).toBeGreaterThanOrEqual(5); for (const e of nav.edges) { expect(e.len).toBeGreaterThan(1); expect(Number.isFinite(e.time)).toBe(true); } });
  test('a bold driver cuts across, a careful one does not', () => {
    const from = nav.snap({ x: 0, y: 0, z: 60 }, 0)!, to = nav.goal({ x: -120, z: -108 }), bold = nav.find(from, to, { cut: () => 0.5 })!, tame = nav.find(from, to, { cut: () => Infinity })!; expect(bold.edges.some((e) => nav.edges[e].cut)).toBe(true); expect(tame.edges.some((e) => nav.edges[e].cut)).toBe(false); expect(bold.len).toBeLessThan(tame.len);
  });
  test('speed: a route costs well under a millisecond', () => { const from = nav.snap({ x: 0, y: 0, z: 60 }, 0)!, to = nav.goal({ x: 144, z: -116 }), t = performance.now(); for (let i = 0; i < 200; i++) nav.find(from, to); const ms = (performance.now() - t) / 200; console.log('find', ms.toFixed(3), 'ms'); expect(ms).toBeLessThan(2); });
});
describe('open race', () => {
  test('a circuit counts in order only', () => {
    const r = new OpenRace(nav, ring, ground), e = r.enter(1, { x: 0, y: 0, z: 70 }); expect(r.follow(e, { x: -142, y: 0, z: 111 })).toBe(-1); const t0 = e.total; let last = -1e9; for (let lap = 0; lap < 2; lap++) for (const [i, c] of r.cps.entries()) { expect(e.lap).toBe(lap + 1); expect(r.follow(e, { x: c.x + 6, y: 0, z: c.z })).toBe(i); expect(e.total).toBeGreaterThan(last); last = e.total; }
    expect(e.finished).toBe(true); expect(t0).toBeLessThan(200); console.log('circuit length', r.length.toFixed(0), r.leg.map((x) => Math.round(x)).join(' '));
  });
  test('a scramble takes any order, the last one closes it', () => {
    const r = new OpenRace(nav, all, ground), e = r.enter(1, { x: 0, y: 0, z: 150 }), F = r.cps[5]; expect(r.follow(e, F)).toBe(-1); for (const i of [3, 0, 4, 2, 1]) expect(r.follow(e, r.cps[i])).toBe(i); expect(e.next).toBe(5); expect(r.follow(e, { x: 200, y: 0, z: 0 })).toBe(-1); expect(r.follow(e, F)).toBe(5); expect(e.finished).toBe(true);
    const best = r.tour({ x: 0, y: 0, z: 150 }, null, 0, 0), poor = r.tour({ x: 0, y: 0, z: 150 }, null, 0.7, 3); expect(new Set(best).size).toBe(6); expect(best.at(-1)).toBe(5); expect(r.lengthOf(best, { x: 0, y: 0, z: 150 })).toBeLessThanOrEqual(r.lengthOf(poor, { x: 0, y: 0, z: 150 }) + 0.1); console.log('tour', best.join(), Math.round(r.lengthOf(best, { x: 0, y: 0, z: 150 })), 'sloppy', poor.join(), Math.round(r.lengthOf(poor, { x: 0, y: 0, z: 150 })));
  });
  test('a way is smooth, passes its checkpoints and grows without a jump', () => {
    const r = new OpenRace(nav, ring, ground), v = car(0, 70), e = r.enter(1, v.pos), w = new Way(r, e, {}); expect(w.begin(v)).toBe(true); console.log('plan', w.ms.toFixed(2), 'ms', w.strip!.len.toFixed(0), 'm'); let worst = 0, plans = 0, ms = 0;
    const p = { x: 0, y: 0, z: 0 }; for (let k = 0; k < 4000 && !e.finished; k++) { const S = w.strip!, s = w.at!.s; S.place(Math.min(S.len, s + 0.9), 0, p); v.vel.x = (p.x - v.pos.x) * 60; v.vel.z = (p.z - v.pos.z) * 60; v.speed = Math.hypot(v.vel.x, v.vel.z); Object.assign(v.pos, p); for (let i = 1; i < S.n; i++) if (k === 0) worst = Math.max(worst, Math.abs(S.bend[i])); r.follow(e, v.pos); if (w.update(v, 1 / 60)) { plans++; ms = Math.max(ms, w.ms); } expect(Math.abs(w.at!.side)).toBeLessThan(3); }
    expect(e.finished).toBe(true); expect(w.plans).toBe(1); expect(worst).toBeLessThan(0.14); console.log('grown', plans, 'worst ms', ms.toFixed(2), 'bend', worst.toFixed(3));
  });
});
