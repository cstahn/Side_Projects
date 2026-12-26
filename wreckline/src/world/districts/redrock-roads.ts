/**
 * REDROCK, the lines: roads, dirt cuts, the dry river, the mine tunnel. Only coordinates and small maths, no geometry.
 *
 *   bDocksRock --- rkW ===== CANYON ROAD (floor, 8 to 28 m) === rkA === [trestle] === rkM (motel) ====== rkQ --- rNE
 *                   \                                        |                        |                   \
 *                    \___ CLIFF ROAD (north rim, up to 70 m) |Arroyo Road -> rNW      |The Notch -> rN     Quarry Road
 *                        \____________________________________________________________________________ rkS --- bRockHill
 *
 * Without traffic: the dry river bed (south side of the floor), the arroyo cut with its jump, the haul ramp into the quarry,
 * the mine tunnel from the floor up to the cliff road.
 */
import type { V3 } from '../../core/types';
import type { LaneGraph, RoadGraphDef, RoadPoint } from '../lanes';
import { NODE } from './plan';

/** 'x,z,y x,z,y ...' -> points. The lines were drawn by hand and then ironed (gaussian, 26 m) so that no bend is tighter than 110 m. */
const pts = (s: string): RoadPoint[] => s.split(' ').map((q) => { const [x, z, y] = q.split(',').map(Number); return { x, y, z }; });
const link = (id: string) => ({ id, x: NODE[id].x, y: NODE[id].y, z: NODE[id].z });

export const RK = {
  /** West gate: docks, canyon and cliff road meet. */ rkW: { x: -690, y: 9.5, z: -495 },
  /** Arroyo Road joins the canyon. */ rkA: { x: -440, y: 14, z: -597 },
  /** The Notch meets the canyon in front of the motel. */ rkM: { x: 62, y: 23, z: -592 },
  /** Quarry gate. */ rkQ: { x: 437.7, y: 28.3, z: -519.2 },
  /** Top of the quarry, on the cliff road. */ rkS: { x: 712, y: 49.5, z: -555 },
} as const;
/** The demolition arena: middle of the floor, half axes of the floor, height of the floor and of the rim. */
export const BOWL = { x: 592, z: -482, rx: 48, rz: 40, floor: 27.5, rim: 35.5, bank: 12 } as const;
/** Where the railway crosses the canyon (runs north to south). */
export const TRESTLE = { x: -120, z0: -548, z1: -692, y: 50 } as const;
export const MOTEL_Y = 23.6;

export function redrockGraph(): RoadGraphDef {
  const district = 'redrock' as const;
  return {
    nodes: [link('bDocksRock'), link('rNW'), link('rN'), link('rNE'), link('bRockHill'), ...Object.entries(RK).map(([id, q]) => ({ id, ...q }))],
    roads: [
      { id: 'rk_canyon', name: 'Canyon Road', district, lanes: 2, shoulder: 3, speed: 27, bank: 0.1, path: ['bDocksRock', ...pts('-703.5,-357.8,6.49 -706.2,-385.6,7.01 -706.5,-413.4,7.57 -703.7,-441.1,8.2 -697.7,-468.3,8.85'), 'rkW', ...pts('-676.7,-519.7,9.96 -662.1,-543.5,10.4 -644.8,-565.2,10.83 -623.8,-584.7,11.27 -600.8,-600.2,11.7 -575.9,-612,12.13 -549.4,-618.6,12.54 -521.2,-618.6,12.93 -493.9,-613.6,13.28 -467.1,-605.9,13.64'), 'rkA', ...pts('-414,-588.1,14.43 -388.2,-580.4,14.86 -361,-574.5,15.32 -334.3,-571.7,15.76 -307.4,-571.8,16.19 -279.8,-575,16.62 -253.7,-581.1,17.02 -228.3,-589.9,17.41 -202.4,-600.4,17.81 -177.3,-610.4,18.21 -150.9,-619.2,18.65 -124.7,-625.2,19.08 -98.1,-627.6,19.53 -70.4,-626.4,20.02 -43.9,-622.1,20.55 -17.7,-615.7,21.12 9.3,-608.1,21.74 35.1,-600.3,22.35'), 'rkM', ...pts('88.7,-584,23.46 115.7,-577.2,23.93 143.3,-572.7,24.39 171.1,-571.3,24.85 198.8,-573.1,25.31 226.3,-577.8,25.77 253.4,-584.6,26.22 280.3,-591.9,26.67 307.6,-596.9,27.13 335.1,-597.4,27.59 362.1,-592.4,28 387.1,-581.5,28.34 408.8,-565.1,28.55 425.9,-543.9,28.58'), 'rkQ', ...pts('444.7,-490.5,27.69 446.6,-459.9,26.8 443.8,-430.3,25.89 437.5,-400.1,24.95'), 'rNE'] },
      { id: 'rk_cliff', name: 'Cliff Road', district, lanes: 1, laneWidth: 5, shoulder: 3.5, speed: 24, bank: 0.1, path: ['rkW', ...pts('-704.5,-518.9,11.06 -718.5,-543.1,12.7 -730.6,-568.2,14.59 -739.8,-594.5,16.86 -745.4,-621.6,19.48 -746.4,-649.1,22.37 -741.6,-676,25.41 -731,-701.3,28.49 -715.2,-723.6,31.5 -694.7,-741.5,34.33 -670.5,-754.5,36.88 -644.2,-762.6,39.18 -616.8,-765.9,41.27 -589.2,-764.5,43.12 -561.8,-759.4,44.75 -534.9,-752,46.2 -508.4,-743.1,47.5 -482.4,-732.6,48.64 -456.8,-721.5,49.65 -430.9,-710.8,50.6 -404.5,-701.5,51.49 -377.7,-693.6,52.34 -350.5,-687.4,53.14 -322.9,-683.7,53.91 -295.1,-683.2,54.65 -267.2,-685.4,55.35 -239.5,-689.1,56.03 -211.9,-693.5,56.68 -184.3,-698.4,57.3 -156.8,-703.6,57.92 -129.2,-708.5,58.55 -101.5,-712.6,59.22 -73.7,-715.7,59.93 -45.8,-718.1,60.68 -17.9,-720.5,61.48 10,-723.3,62.36 37.8,-726.4,63.31 65.6,-729.7,64.33 93.4,-733,65.39 121.2,-736.3,66.53 149,-739.5,67.74 176.9,-742.3,68.87 204.8,-744.2,69.66 232.8,-744.8,69.98 260.7,-744.3,69.86 288.7,-743.1,69.41 316.7,-741.5,68.7 344.6,-739.6,67.76 372.5,-737.4,66.64 400.4,-734.9,65.42 428.3,-732.3,64.19 456.2,-729.4,62.95 483.9,-725.9,61.69 511.5,-721.2,60.45 538.8,-715.2,59.23 565.8,-707.9,58.03 592,-698.5,56.82 616.9,-686.2,55.6 639.9,-670.6,54.37 660.5,-652.1,53.17 678.1,-630.7,52.07 692,-606.8,51.12 702.8,-581.1,50.28'), 'rkS', ...pts('721.7,-528.5,48.64 731.4,-501.1,47.82 740.7,-474.7,47.14 750.4,-447.4,46.54'), 'bRockHill'] },
      { id: 'rk_arroyo', name: 'Arroyo Road', district, lanes: 1, laneWidth: 5, shoulder: 3, speed: 22, path: ['rNW', ...pts('-437.2,-347.1,8.53 -443.9,-374.2,9.07 -448.7,-401.8,9.66 -451.3,-429.7,10.31 -452.3,-457.6,10.98 -451.5,-485.6,11.62 -449.4,-513.5,12.23 -446.4,-541.4,12.82 -443.1,-569.2,13.41'), 'rkA'] },
      { id: 'rk_notch', name: 'The Notch', district, lanes: 2, shoulder: 3, speed: 22, path: ['rN', ...pts('9.7,-456.3,17.28 19.9,-483.6,18.58 30.3,-510.7,19.82 40.9,-537.8,20.98 51.5,-564.9,22.02'), 'rkM'] },
      { id: 'rk_quarry', name: 'Quarry Road', district, lanes: 1, laneWidth: 5, shoulder: 3.5, speed: 20, path: ['rkQ', ...pts('464.9,-532.8,29.3 491,-545.6,30.9 517.8,-556.7,32.7 544.3,-565.8,34.5 572.4,-573,36.3 601,-577.5,38.6 628.9,-578.5,41.3 657.4,-574.5,44.4 684.9,-565.5,47.4'), 'rkS'] },
    ],
  };
}

/** Dirt ways without traffic. `hw` = half width that has to be drivable. */
export interface Track { id: string; name: string; hw: number; surface: 'dirt' | 'sand'; pts: V3[] }
const P = (x: number, z: number, y: number): V3 => ({ x, y, z });
/** Smooth curve through control points, about `step` metres apart (same family of curve as the roads). */
export function curve(c: readonly V3[], step = 5): V3[] {
  const out: V3[] = [], n = c.length, at = (i: number) => (i < 0 ? { x: 2 * c[0].x - c[1].x, y: 2 * c[0].y - c[1].y, z: 2 * c[0].z - c[1].z } : i >= n ? { x: 2 * c[n - 1].x - c[n - 2].x, y: 2 * c[n - 1].y - c[n - 2].y, z: 2 * c[n - 1].z - c[n - 2].z } : c[i]);
  for (let i = 0; i + 1 < n; i++) {
    const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2), l = Math.hypot(d.x - b.x, d.y - b.y, d.z - b.z), k = Math.max(1, Math.ceil(l / step));
    for (let j = 0; j < k; j++) { const t = j / k, f = (p0: number, p1: number, p2: number, p3: number) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); out.push({ x: f(a.x, b.x, d.x, e.x), y: f(a.y, b.y, d.y, e.y), z: f(a.z, b.z, d.z, e.z) }); }
  }
  out.push({ ...c[n - 1] }); return out;
}
/** The dry river, from the quarry end down to the docks road. */
export const RIVER: V3[] = curve([P(384, -566, 26.4), P(340, -566, 24.6), P(290, -560, 23.4), P(232, -542, 22.3), P(172, -532, 21.4), P(112, -538, 21), P(48, -556, 22.3), P(-10, -574, 18.6), P(-75, -588, 17), P(-140, -588, 16), P(-200, -568, 15), P(-260, -542, 14), P(-320, -532, 13), P(-385, -538, 12.2), P(-449, -536, 12.7), P(-500, -510, 9.6), P(-548, -466, 8), P(-596, -422, 7), P(-648, -388, 6.4), P(-704, -372, 6.9)]);
/** Arroyo cut: straight from Arroyo Road to the west end of the canyon, with a gap where the river crosses it. */
export const ARROYO = { a: P(-452, -404, 9.8), lipA: P(-518, -470, 10.6), lipB: P(-542, -494, 10.6), b: P(-604, -586, 11), kick: 1.9 } as const;
/** Haul ramp: from the cliff road straight down the terraces into the quarry yard. */
export const HAUL: V3[] = curve([P(404, -735, 65.2), P(424, -718, 62.5), P(462, -682, 54), P(505, -640, 44), P(540, -606, 37.4), P(566, -581, 35.9)]);
/** Mine tunnel: floor of the canyon, under the cliff road, a bend inside the mesa, out beside the cliff road. */
export const MINE: V3[] = curve([P(-300, -585, 16.4), P(-306, -615, 17.6), P(-309, -650, 21.6), P(-300, -700, 28), P(-268, -748, 35), P(-214, -776, 42), P(-154, -778, 49), P(-104, -754, 55.6), P(-62, -722, 60.2)]);
/** Metres along MINE between the two portals. */
export const MINE_IN = { from: 28, to: 300 } as const;

export const TRACKS: Track[] = [
  { id: 'river', name: 'Dry River', hw: 11, surface: 'sand', pts: RIVER },
  { id: 'arroyo_a', name: 'Arroyo Cut', hw: 7, surface: 'dirt', pts: curve([ARROYO.a, P(-478, -430, 9.8), P(-500, -452, 10.4), ARROYO.lipA], 4) },
  { id: 'arroyo_b', name: 'Arroyo Cut', hw: 7, surface: 'dirt', pts: curve([ARROYO.lipB, P(-564, -518, 10.6), P(-586, -550, 10.8), ARROYO.b], 4) },
  { id: 'haul', name: 'Haul Ramp', hw: 8, surface: 'dirt', pts: HAUL },
];
/** Through the Bowl: in by the north gate, out by the west gate. */
export const BOWLWAY: V3[] = [P(601, -577, 38.6), P(599, -562, 38.1), P(598, -556, 36.8), P(597, -551, 35.5), P(595.2, -540, 35.4), P(594.8, -534, 35.4), P(594.4, -531.6, 32.2), P(594, -528.6, 29.6), P(593.4, -525, 28), P(590, -508, 27.6), P(575, -486, 27.6), P(552, -484, 27.6), P(541, -484.6, 28), P(537.4, -484.8, 29.6), P(534.4, -485, 32.2), P(532, -485.2, 35.5), P(527, -486.4, 35.5), P(513, -504, 35.3), P(506, -516, 35.4), P(502, -523, 34.5), P(498, -530, 31.5), P(490, -534.5, 30.4), P(480, -540, 29.7)];
/** Ways without traffic, for resets and for rivals who know the place. The arroyo is two one-way roads that end at the take-off edges. */
export function redrockSkyways(): RoadGraphDef {
  const nodes: RoadGraphDef['nodes'] = [], roads: RoadGraphDef['roads'] = [], way = (id: string, name: string, l: readonly V3[], step: number, o: { oneWay?: boolean; speed?: number; laneWidth?: number }) => { const n = l.length; nodes.push({ id: id + '_a', ...l[0] }, { id: id + '_b', ...l[n - 1] }); roads.push({ id, name, district: 'redrock', path: [id + '_a', ...l.slice(1, n - 1).filter((_, i) => i % step === step - 1 && i < n - 2 - step / 2), id + '_b'], lanes: 1, laneWidth: 4, shoulder: 1.5, ...o }); };
  way('rk_mine', 'Nobody\'s Business Mine', MINE, 3, { speed: 22 }); way('rk_river', 'The Dry River', RIVER, 5, { speed: 24 }); way('rk_haul', 'Haul Ramp', HAUL, 4, { oneWay: true, laneWidth: 6, speed: 26 }); way('rk_bowlway', 'Through the Bowl', BOWLWAY, 1, { speed: 18 });
  way('rk_cut_a', 'Arroyo Cut', TRACKS[1].pts, 5, { oneWay: true, laneWidth: 6, speed: 40 }); way('rk_cut_b', 'Arroyo Cut', [...TRACKS[2].pts].reverse(), 5, { oneWay: true, laneWidth: 6, speed: 40 }); return { nodes, roads };
}

// ------------------------------------------------------------------ measuring
export interface OnLine { d: number; s: number; y: number; side: number; hx: number; hz: number }
/** Nearest point of a line on the ground plane. side > 0 = right of the direction of travel. */
export function onLine(pts: readonly V3[], x: number, z: number, out: OnLine = { d: 0, s: 0, y: 0, side: 0, hx: 0, hz: 0 }): OnLine {
  let best = Infinity, s = 0; for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9, l = Math.sqrt(l2), t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / l2)), ex = x - a.x - dx * t, ez = z - a.z - dz * t, d = ex * ex + ez * ez;
    if (d < best) { best = d; out.s = s + l * t; out.y = a.y + (b.y - a.y) * t; out.side = dx * ez - dz * ex > 0 ? 1 : -1; out.hx = dx / l; out.hz = dz / l; } s += l;
  } out.d = Math.sqrt(best); return out;
}
export const roadLine = (g: LaneGraph, id: string): V3[] => { const out: V3[] = []; for (const s of g.segments) if (s.road === id) out.push(...(out.length ? s.full.slice(1) : s.full)); return out; };
