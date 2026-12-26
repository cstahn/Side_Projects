/** Every race on the map as data: can it be driven, are its checkpoints on roads, is there room for the grid? Runs on whatever districts exist. */
import { beforeAll, expect, test } from 'vitest';
import { buildMap } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';
import { joinData } from '../src/world/districts/data';
import { navOf, type Nav } from '../src/rivals/nav';
import { OpenRace } from '../src/rivals/open';
import { tasteOf, type Router } from '../src/rivals/taste';
import { racesOf } from '../src/modes/races';
import { duelEvent } from '../src/modes/duel';
import { RIVAL_KEYS } from '../src/rivals/drivers';
import type { EventDef } from '../src/modes/events';

let nav: Nav, world: any, all: readonly EventDef[], ground: (x: number, z: number) => number;
beforeAll(() => { const m = buildMap(); ground = m.b.groundY; world = { lanes: m.graph.lanes, roads: m.graph.roads, graph: m.graph, skyway: m.skyway, bounds: m.b.bounds, data: joinData(DISTRICTS.map((d) => d.data)), groundY: ground, districtAt: (x: number, z: number) => DISTRICTS.reduce((b, d) => { const a = d.area, k = Math.hypot(Math.max(a.minX - x, 0, x - a.maxX), Math.max(a.minZ - z, 0, z - a.maxZ)); return k < b.k ? { k, id: d.id } : b; }, { k: 1e9, id: 'glasshouse' }).id }; nav = navOf(world)!; const t = process.cpuUsage().user; all = racesOf(world).all; const ms = (process.cpuUsage().user - t) / 1000; console.log(`${all.length} races in ${ms.toFixed(0)} ms of CPU, ${nav.edges.length} roads, ${nav.nodes.length} nodes, cuts: ${[...new Set(nav.edges.filter((e) => e.cut).map((e) => `${e.cut!.id}(${e.cut!.kind})`))].join(' ')}`); }, 120000);

test('every race can be driven', () => {
  const bad: string[] = []; for (const e of all) {
    const d = e.race!, O = new OpenRace(nav, d, ground), say = (m: string) => bad.push(`${e.id}: ${m}`), s = nav.snap({ x: d.start.x, y: d.start.y ?? ground(d.start.x, d.start.z), z: d.start.z }, d.start.heading, 60); console.log(`${e.id.padEnd(16)} L${String(e.level).padEnd(3)} ${d.type.padEnd(8)} ${String(O.cps.length).padStart(2)} cp x${O.laps} ${O.length.toFixed(0).padStart(6)} m  ${d.name}  ${O.cps.map((c) => `${c.name ?? '-'}${c.goal.off ? `(${c.goal.spots[0]?.dist.toFixed(0)} m off)` : ''}`).join(', ')}`);
    if (O.length > 60000 || !(O.length > 300)) say(`length ${O.length.toFixed(0)}`); if (!s || s.dist > 14) say(`start is ${s?.dist.toFixed(0) ?? '60+'} m from a road`); if (O.cps.length < 3) say('fewer than 3 checkpoints'); if (new Set(all.map((x) => x.id)).size !== all.length) say('id twice');
    for (const c of O.cps) if (c.goal.off && (c.goal.spots[0]?.dist ?? 999) > 125) say(`checkpoint ${c.i + 1} "${c.name}" is ${c.goal.spots[0]?.dist.toFixed(0) ?? '?'} m off the road`); if (!s) continue;
    if (d.type !== 'scramble') for (const who of ['nana', 'dex', 'bot'] as Router[]) { let from = { ...s }; for (const c of O.cps) { const r = nav.find(from, c.goal, tasteOf(who, 3), 5) ?? nav.find(from, c.goal, { cut: () => 1.5 }, 5); if (!r) { say(`${who} finds no way to checkpoint ${c.i + 1} "${c.name}"`); break; } from = { edge: r.edges[r.edges.length - 1], s: r.s1, side: 0, dist: 0 }; } }
  } expect(bad).toEqual([]);
}, 120000);
test('a duel can start on any road', () => {
  let made = 0, tried = 0; for (const e of nav.edges) { if (e.cut || e.len < 60 || e.id % 7) continue; tried++; const p = nav.pointAt(e, e.len * 0.4, { x: 0, y: 0, z: 0 }), d = duelEvent(world, RIVAL_KEYS[tried % 6], { ...p, heading: nav.headingAt(e, e.len * 0.4) }, tried % 3, tried, true); if (d) { made++; expect(d.race!.checkpoints.length).toBeGreaterThanOrEqual(1); } } console.log('duels', made, 'of', tried); expect(made / tried).toBeGreaterThan(0.8);
}, 120000);
