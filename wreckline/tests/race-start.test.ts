/** The start of every race on the map and of duels: the grid looks the way the race goes, everybody drives off the same way, and the first checkpoint is not behind anybody. */
import { beforeAll, expect, test } from 'vitest';
import { buildMap } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';
import { joinData, type RaceDef } from '../src/world/districts/data';
import { wrapPi } from '../src/core/math';
import { navOf, type Nav, type Route, type Spot } from '../src/rivals/nav';
import { guided, OpenRace } from '../src/rivals/open';
import { SLOPPY, tasteOf, type Router } from '../src/rivals/taste';
import { racesOf } from '../src/modes/races';
import { duelEvent } from '../src/modes/duel';
import { RIVAL_KEYS } from '../src/rivals/drivers';
import type { EventDef } from '../src/modes/events';

let nav: Nav, world: any, all: readonly EventDef[], ground: (x: number, z: number) => number;
beforeAll(() => { const m = buildMap(); ground = m.b.groundY; world = { lanes: m.graph.lanes, roads: m.graph.roads, graph: m.graph, skyway: m.skyway, bounds: m.b.bounds, data: joinData(DISTRICTS.map((d) => d.data)), groundY: ground, districtAt: (x: number, z: number) => DISTRICTS.reduce((b, d) => { const a = d.area, k = Math.hypot(Math.max(a.minX - x, 0, x - a.maxX), Math.max(a.minZ - z, 0, z - a.maxZ)); return k < b.k ? { k, id: d.id } : b; }, { k: 1e9, id: 'glasshouse' }).id }; nav = navOf(world)!; all = racesOf(world).all; }, 120000);

/** What is wrong with the start of this race, in words. Empty = nothing. */
function faults(d: RaceDef): string[] {
  const O = new OpenRace(nav, d, ground), h = d.start.heading, bad: string[] = [], p = { x: d.start.x, y: d.start.y ?? ground(d.start.x, d.start.z), z: d.start.z }, s = nav.snap(p, h, 40); if (!s) return ['no road under the grid'];
  const E = nav.edges, e = E[s.edge], off = Math.abs(wrapPi(nav.headingAt(e, s.s) - h)); if (off > 0.35) bad.push(`grid stands ${(off * 57.3).toFixed(0)} deg across the road`);
  const flips = (r: Route | null) => !!r && r.edges.some((q, i) => (i ? Math.abs(wrapPi(E[q].h0 - E[r.edges[i - 1]].h1)) > 2.4 : q !== s.edge));
  // how far the way over the front of the grid is, against the way for somebody who may turn round on the spot
  const first = O.scramble ? O.nearest(O.enter(1, p), p, h, Infinity)[0] : 0, goal = O.cps[first].goal, on = nav.find(s, goal, { cut: () => 1.5 }, Infinity), any = nav.find(s, goal, { cut: () => 1.5 }, 0); if (!on || !any) return [...bad, 'no way to the first checkpoint'];
  if (any.edges[0] !== s.edge) bad.push(`shorter the other way: ${any.len.toFixed(0)} m against ${on.len.toFixed(0)}`); if (flips(on)) bad.push('turns round on the way to the first checkpoint'); const g = guided(nav, s, goal, tasteOf('guide', 1), Infinity); if (flips(g)) bad.push('the sign turns round');
  // the first corner: the same one for nearly everybody
  const turn = (r: Route | null): string => { if (!r) return '-'; let at = E[r.edges[0]].len - r.s0; for (let i = 1; i < r.edges.length; i++) { const a = wrapPi(E[r.edges[i]].h0 - E[r.edges[i - 1]].h1); if (Math.abs(a) > 0.6) return `${a > 0 ? 'L' : 'R'}${E[r.edges[i]].a}`; at += E[r.edges[i]].len; } return 'end'; };
  const says = turn(g); let other = 0; for (const [i, k] of RIVAL_KEYS.entries()) { const e2 = O.enter(10 + i, p), o = O.scramble ? O.tour(p, e2, SLOPPY[k as Router], i * 131 + 1)[0] : 0, r = nav.find(s, O.cps[o].goal, tasteOf(k as Router, i * 131), Infinity) ?? nav.find(s, O.cps[o].goal, { cut: () => 1.5 }, Infinity); if (r?.edges[0] !== s.edge) bad.push(`${k} drives off the other way`); if (turn(r) !== says && !O.scramble) other++; } if (other > 3) bad.push(`${other} of 6 take another first corner than the sign says`);
  const c = O.cps[first], x = c.x - p.x, z = c.z - p.z, l = Math.hypot(x, z), face = (-Math.sin(h) * x - Math.cos(h) * z) / l; if (face < -0.2 && l < 400) bad.push(`first checkpoint ${l.toFixed(0)} m behind the grid (by road ${on.len.toFixed(0)})`);
  return bad;
}
test('every race: the grid looks the way the race goes', () => {
  const bad: string[] = []; for (const e of all) { const f = faults(e.race!); if (f.length) bad.push(`${e.id}: ${f.join('; ')}`); } console.log(bad.join('\n')); expect(bad).toEqual([]);
}, 120000);
test('duels from anywhere: the same', () => {
  const bad: string[] = []; let n = 0; for (const e of nav.edges) { if (e.cut || e.len < 60 || e.id % 11) continue; const p = nav.pointAt(e, e.len * 0.4, { x: 0, y: 0, z: 0 }), d = duelEvent(world, RIVAL_KEYS[n % 6], { ...p, heading: nav.headingAt(e, e.len * 0.4) }, n % 3, n, true); if (!d) continue; n++; const f = faults(d.race!); if (f.length) bad.push(`${e.name} ${p.x.toFixed(0)},${p.z.toFixed(0)}: ${f.join('; ')}`); } console.log(`${n} duels, ${bad.length} bad\n` + bad.slice(0, 20).join('\n')); expect(n).toBeGreaterThan(20); expect(bad.length).toBeLessThanOrEqual(n * 0.03);
}, 120000);
