/**
 * GLASSHOUSE, the heart of downtown at midnight. About 520 x 440 m, centre crossing at (0, 0), north = -Z.
 *
 *            N tunnel
 *   Tanner ---+--- Halogen St ---+--- Beacon
 *     |  PLAZA | Meridian | SITE + crane |
 *  W =+= Lumen St ======= + ============ += E roadworks
 *     | ALLEY  |  Ave     | CAR PARK     |
 *     +--- Canal Row -----+--------------+= SE tunnel
 *   ramp       start (under the Skyway)
 *
 * The four blocks each have a way through:
 *   plaza     diagonal cut from the centre crossing to Halogen Street
 *   site      landing zone of the car-park jump, out through the north gate; crane falls west over Meridian Avenue
 *   alley     Meridian <-> Tanner, neon-lit, with a wide pocket in the middle
 *   car park  drive through at street level (court on Meridian -> Beacon) or up the straight ramp and off the roof
 * The Skyway: ramp up from the south end of Tanner, along the closed motorway, then the broken slip road that throws
 * you north over Canal Row onto Meridian Avenue.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { inset, mat, rect, roundCorners, withMat, type P2, type WorldBuilder } from '../builder';
import { buildLaneGraph, offsetLine, type LaneGraph, type RoadGraphDef } from '../lanes';
import { along, curbside, deck, flatTris, KERB, lengthOf, paveBlock, paveRoads, ribbon, traceBlocks, type Zone } from '../roads';
import { triangulate } from '../builder';
import { line, put } from './furniture';
import { Kit } from './kit';
import { Look, Neon, Pics, Screen, Skin, Tube, type AtlasRect } from './looks';
import { NODE } from './plan';
import { countryRoad, piece as section, spot } from './ring-kit';
import { buildSkyline } from './skyline';
import type { DistrictModule } from './index';

export const AREA = { minX: -250, maxX: 256, minZ: -196, maxZ: 250 };
export const DECK_Y = 8.5;

/** What traffic drives on: our streets, with Lumen Street carried on west to rW and east to rE (the Wreckline). */
export function glasshouseGraph(): RoadGraphDef {
  const g = coreGraph(), n = (id: string) => NODE[id], lumen = g.roads.find((q) => q.id === 'lumen')!;
  g.nodes.push({ ...n('rW') }, { ...n('rE') });
  lumen.path = ['rW', { x: -400, z: 38, y: 0.7 }, { x: -320, z: 33, y: 0.2 }, { x: -250, z: 26, y: 0.15 }, { x: -226, z: 22.5, y: 0.15 }, 'w0', 'mw', 'mm', 'me', 'e0', { x: 232, z: -12.6, y: 0.15 }, { x: 256, z: -13.6, y: 0.15 }, { x: 330, z: -16, y: 0.4 }, { x: 410, z: -14, y: 6 }, { x: 490, z: -7, y: 13.4 }, 'rE']; return g;
}
/** The nine blocks themselves, with dead ends at the edge. Kerbs, pavements and furniture are made from this one. */
export function coreGraph(): RoadGraphDef {
  const district = 'glasshouse' as const;
  return {
    nodes: [
      { id: 'nw', x: -148, z: -106 }, { id: 'nm', x: 0, z: -111, signal: true }, { id: 'ne', x: 144, z: -116 },
      { id: 'mw', x: -142, z: 12, signal: true }, { id: 'mm', x: 0, z: 0, signal: true }, { id: 'me', x: 144, z: -6, signal: true },
      { id: 'sw', x: -142, z: 111 }, { id: 'sm', x: 0, z: 111, signal: true }, { id: 'se', x: 146, z: 106 },
      { id: 'n0', x: 0, z: -178 }, { id: 's0', x: 0, z: 188 }, { id: 'w0', x: -210, z: 20 }, { id: 'e0', x: 214, z: -12 }, { id: 'e1', x: 216, z: 98 },
    ],
    roads: [
      { id: 'meridian', name: 'Meridian Avenue', district, path: ['s0', 'sm', 'mm', 'nm', 'n0'], lanes: 2, shoulder: 4, speed: 17 },
      { id: 'lumen', name: 'Lumen Street', district, path: ['w0', 'mw', 'mm', 'me', 'e0'], lanes: 2, shoulder: 3, speed: 16 },
      { id: 'canal', name: 'Canal Row', district, path: ['sw', 'sm', 'se', 'e1'], lanes: 2, speed: 15 },
      { id: 'halogen', name: 'Halogen Street', district, path: ['nw', 'nm', 'ne'], lanes: 2, speed: 15 },
      { id: 'tanner', name: 'Tanner Street', district, path: ['nw', { x: -155, z: -48 }, 'mw', 'sw'], lanes: 2, speed: 15 },
      { id: 'beacon', name: 'Beacon Street', district, path: ['ne', 'me', { x: 152, z: 50 }, 'se'], lanes: 2, speed: 15 },
    ],
  };
}
/** Raised roads, kept apart from the traffic network: nobody but you is silly enough to drive up there. */
export function skywayGraph(): RoadGraphDef {
  const slip = slipLine(); const pick = (i: number) => ({ x: slip[i].x, z: slip[i].z, y: slip[i].y }); const n = slip.length;
  const mid: { x: number; z: number; y: number }[] = []; for (let i = 6; i < n - 6; i += 4) mid.push(pick(i));
  return { nodes: [{ id: 'a', ...pick(0) }, { id: 'b', ...pick(n - 1) }], roads: [{ id: 'slip', name: 'Skyway Slip', district: 'glasshouse', path: ['a', ...mid, 'b'], lanes: 1, oneWay: true, laneWidth: 5, speed: 24 }] };
}
const RAMP0 = { x: -142, z: 129 };
/** Centre line of the ramp and slip road: south from Tanner, left turn while climbing, left again, then north to the break. */
export function slipLine(): V3[] {
  const p: [number, number][] = []; const add = (x: number, z: number) => p.push([x, z]);
  for (let z = RAMP0.z; z < 158; z += 4) add(-142, z);
  const R1 = 53; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; add(-142 + R1 - R1 * Math.cos(a), 158 + R1 * Math.sin(a)); } // to (-89, 211)
  for (let x = -83; x < -62; x += 6) add(x, 211);
  const R2 = 60; for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI / 2; add(-60 + R2 * Math.sin(a), 151 + R2 * Math.cos(a)); } // to (0, 151)
  for (let z = 146; z >= 127.5; z -= 3) add(0, z);
  let s = 0; const cum = p.map((q, i) => (i ? (s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1])) : 0)), climb = 112;
  return p.map(([x, z], i) => { const t = Math.min(1, cum[i] / climb), e = t * t * (3 - 2 * t) * 0.35 + t * 0.65, kick = Math.max(0, cum[i] - (s - 11)); return { x, z, y: KERB + 0.006 + (DECK_Y - KERB - 0.006) * e + (kick * kick) * 0.0095 }; });
}

export const glasshouse: DistrictModule = { id: 'glasshouse', name: 'Glasshouse', area: AREA, graph: glasshouseGraph, skyways: skywayGraph, land: (t) => { const all = rect(AREA.minX, AREA.minZ, AREA.maxX, AREA.maxZ); t.floor(all, 0); t.dry(all); t.road('lumen', { raised: false }); }, build: buildGlasshouse };

export function buildGlasshouse(b: WorldBuilder, map: LaneGraph, r: Rng): { steam: V3[] } {
  const g = buildLaneGraph(coreGraph()); // only our own streets: `map` holds the roads of the whole island
  const kit = new Kit(b, r), slip = slipLine();
  // ------------------------------------------------------------ ground
  b.solid((AREA.minX + AREA.maxX) / 2, -2, (AREA.minZ + AREA.maxZ) / 2, (AREA.maxX - AREA.minX) / 2, 2, (AREA.maxZ - AREA.minZ) / 2, 'asphalt'); // the floor of the district; the land around it belongs to terrain.ts
  const plaza: P2[] = [[-17, -16.5], [-17, -95.5], [-90, -94], [-97, -86], [-97, -15.5], [-60, -14]];
  const yard: P2[] = [[-17.5, 151], [-17.5, 198], [-56, 200], [-112, 200], [-124, 188], [-124, 151]];
  const alleyN: P2[] = [[-17.3, 49], [-82, 49], [-82, 59], [-127, 59]], alleyS: P2[] = [[-127, 69], [-79, 69], [-59, 59], [-17.3, 59]];
  const zones: Record<string, Zone[]> = {
    nw: [{ pts: plaza.slice().reverse(), mat: Look.plaza }],
    ne: [{ pts: [[17, -17], [129, -22.5], [129, -99.5], [17, -96]], mat: Look.dirt, surface: 'dirt' }],
    sw: [{ pts: [...alleyS, ...alleyN], mat: Look.asphaltOld, surface: 'asphalt' }],
    se: [{ pts: [[17.3, 62.3], [62, 62.3], [62, 45.4], [17.3, 45.4]], mat: Look.asphaltOld, surface: 'asphalt' }, { pts: [[62.2, 92], [126, 92], [126, 18], [62.2, 18]], mat: Look.concreteFloor }],
    outer: [{ pts: yard.slice().reverse(), mat: Look.asphaltOld, surface: 'asphalt' }],
  };
  const drives: [number, number, number][] = [
    [-12, 54, 6], [-132, 64, 6], [-13, -13, 10], [-68, -98, 13], [12, -34, 7], [134, -41, 7], [94, -102, 9], [94, -14, 10], [12, 54, 8], [94, 99, 9], [141, 54, 9], [-12, 162, 9], [-142, 124, 12], [-227, 22.5, 15], [231, -12.6, 15],
  ];
  paveRoads(b, g, { rnd: () => r.next() });
  for (const blk of traceBlocks(g)) {
    const key = blk.outer ? 'outer' : (blk.cz < 0 ? 'n' : 's') + (blk.cx < 0 ? 'w' : 'e');
    paveBlock(b, blk, { zones: (zones[key] ?? []).map((z) => ({ ...z, pts: ccwP(z.pts) })), drives, bounds: AREA });
  }
  // places the automatic furniture must leave open
  for (const [x, z, w, d] of [[-12, 54, 30, 13], [-132, 64, 30, 13], [12, 54, 30, 17], [94, 101, 16, 26], [94, -2, 22, 60], [94, -102, 20, 30], [12, -34, 30, 14], [134, -41, 36, 14], [142, 54, 40, 18], [-70, -98, 34, 24], [-142, 128, 26, 40], [-12, 162, 26, 18], [-14, -14, 16, 16]] as const) b.clearZone(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2));

  plazaBlock(b, kit, r); siteBlock(b, kit, r); alleyBlock(b, kit, r); parkBlock(b, kit, r);
  skyway(b, kit, slip); underDeck(b, kit, r, yard); frontages(b, g, kit, r); streetEnds(b, kit, r); streetFurniture(b, g, kit, r); racingLine(b, r);

  // the run starts under the Skyway, rolling north, lined up with the cones and the noodle stall
  b.spawn('start', 8, 178, 0, 0); b.spawn('grid', 2, 172, 0, 0); b.spawn('plaza', -30, -30, 0.7); b.spawn('alley', -24, 54, Math.PI / 2); b.spawn('roof', 94, 100, 0); b.spawn('ramp', -146, 96, Math.PI, 0); b.spawn('site', 94, -30, 0); b.spawn('garage', 30, 54, -Math.PI / 2); b.spawn('skyway', -75, 211, -Math.PI / 2, DECK_Y);
  b.anchor('crane', 31, -58, Math.PI / 2, 47, 13);
  walls(b);
  links(b, map); buildSkyline(b, kit, r, undefined, (x, z) => { const n = map.nearestLane({ x, y: 0, z }, 60, undefined, true); return (!!n && n.dist < 34) || (x > 310 && Math.abs(z) < 62); }); // roads and the landing of the mega jump stay open
  kit.steam.push({ x: 6, y: 0.1, z: 74 }, { x: -7, y: 0.1, z: -46 }, { x: -70, y: 0.2, z: 54 }, { x: -96, y: 0.1, z: 14 }, { x: 60, y: 0.1, z: -4 }, { x: 3, y: 0.1, z: 138 }, { x: -148, y: 0.1, z: -70 }, { x: 150, y: 0.1, z: 30 });
  return { steam: kit.steam };
}
const ccwP = (p: P2[]): P2[] => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s > 0 ? [...p].reverse() : [...p]; };

// ================================================================== north-west: the plaza and the Halcyon
function plazaBlock(b: WorldBuilder, kit: Kit, r: Rng): void {
  // the Halcyon picture palace, facing the plaza
  const H: P2[] = [[-138, -20], [-97, -20], [-97, -78], [-141, -78]]; b.chunkAt(-116, -50);
  kit.tower(H, { skin: 'deco', h: 24, col: 0x8a5a5e, col2: 0xe0a24a, fronts: [0, 2, 3], ground: 'shops', neon: 'magenta', roof: 'none', lit: 0.55 });
  kit.tower([[-134, -30], [-108, -30], [-108, -68], [-136, -68]], { skin: 'deco', h: 66, col: 0x7a5564, col2: 0xe8a04a, ground: 'plain', fronts: [], neon: 'magenta', edges: true, setbacks: 1, crown: 'steps', roof: 'none', solid: false, lit: 0.45 });
  marquee(b, kit);
  // north row: a brick hotel by the avenue, offices behind the picture palace
  kit.brick([[-46, -76], [-17.5, -76], [-17.5, -95.5], [-46, -95]], 33, [0, 1, 2], { escape: 1, neon: 'red', col: 0x7a3e3a, col2: 0x3a6a70 });
  kit.letters('HOTEL', -31.8, 35.6, -77.5, Math.PI, 3.6, Tube.red, { frame: true });
  kit.tower([[-138, -82], [-92.5, -82], [-92.5, -93], [-137, -91.5]], { skin: 'office', h: 26, fronts: [1, 2], neon: 'cyan' });
  // fountain
  fountain(b, -60, -50, 7);
  // raised terrace with ramps at both ends: a small jump in front of the palace
  terrace(b, -91, -73, -70, -30);
  // light lines in the paving lead along the shortcut
  b.chunkAt(-45, -55);
  for (const off of [-7.5, 7.5]) { const a: P2 = [-19 + off * 0.84, -17.5 + off * -0.0], pts: V3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = -19 - 50 * t, z = -20 - 74 * t; pts.push({ x: x + off * 0.83, y: KERB + 0.012, z: z - off * 0.56 }); } void a; for (let i = 0; i + 1 < pts.length; i++) { const p = pts[i], q = pts[i + 1], u = 0.62, x1 = p.x + (q.x - p.x) * u, z1 = p.z + (q.z - p.z) * u; b.strip([{ x: p.x - 0.09, y: p.y, z: p.z + 0.06 }, { x: x1 - 0.09, y: p.y, z: z1 + 0.06 }], [{ x: p.x + 0.09, y: p.y, z: p.z - 0.06 }, { x: x1 + 0.09, y: p.y, z: z1 - 0.06 }], withMat(off < 0 ? Tube.cyan : Tube.magenta, { variant: 'road', glow: 0.6 })); if (i % 2 === 0) b.lamp({ x: p.x, y: 0.4, z: p.z, color: off < 0 ? Neon.cyan : Neon.magenta, intensity: 0.55, radius: 7, halo: 0 }); } }
  // stalls, tables, trees
  for (const [x, z, h] of [[-26, -52, -2.2], [-33, -66, -2.0], [-47, -26, 0.4], [-62, -28, 0.1]] as const) put(b, r.chance(0.5) ? 'noodle_stall' : 'fruit_stall', x, z, h);
  put(b, 'fruit_stall', -24, -40, -1.9); put(b, 'planter', -39, -47.5, 0.9); put(b, 'bench', -55, -76.5, 0.9); line(b, 'cafe_chair', -47, -62, -50, -60, 1.3, 1); put(b, 'kiosk', -78, -22, 0.3); put(b, 'statue', -84, -84, 0.6);
  for (let i = 0; i < 9; i++) { const x = -88 + (i % 3) * 6, z = -62 + Math.floor(i / 3) * 11.5; put(b, 'table_umbrella', x, z, r.range(0, 6)); for (const k of [0, 2.1, 4.2]) put(b, 'cafe_chair', x + Math.sin(k + i) * 1.75, z + Math.cos(k + i) * 1.75, k + i); }
  for (const [x, z] of [[-22, -24], [-36, -20], [-66, -18], [-90, -24], [-52, -84], [-86, -78], [-22, -72], [-70, -74]]) put(b, 'tree', x, z, r.range(0, 6));
  for (const [x, z, h] of [[-52, -40, 0.8], [-68, -40, -0.8], [-52, -60, 2.3], [-68, -60, -2.3], [-28, -30, 1.4], [-40, -78, 3.6]]) put(b, 'bench', x, z, h);
  for (const [x, z, h] of [[-44, -20.5, 0], [-54, -19, 0], [-27, -60, 1.57], [-27, -68, 1.57], [-94.5, -46, 1.57], [-94.5, -54, 1.57], [-80, -90, 0], [-74, -20, 0]]) put(b, 'planter', x, z, h);
  line(b, 'bollard', -30, -14.2, -56, -13, 3.2, 0); line(b, 'bollard', -16, -24, -16, -44, 3.4, 0);
  put(b, 'vending_machine', -45, -74.8, Math.PI); put(b, 'vending_machine', -43.4, -74.8, Math.PI); put(b, 'phonebox', -48, -90, 1.57); put(b, 'newsbox', -40, -74.9, Math.PI); put(b, 'neon_sign_post', -18.6, -47.5, Math.PI / 2 + 0.3);
  // lantern strings over the shortcut
  for (const [a, c] of [[[-46, 9, -77], [-97, 11, -58]], [[-34, 9, -76], [-97, 12, -36]]] as const) kit.cable({ x: a[0], y: a[1], z: a[2] }, { x: c[0], y: c[1], z: c[2] }, 1.8, { lanterns: 9, hues: ['warm', 'sodium', 'pink', 'warm'] });
}
function marquee(b: WorldBuilder, kit: Kit): void {
  b.at(-97, 0, -49, -Math.PI / 2, () => { // front (-Z) looks east over the plaza
    // canopy with chasing bulbs
    b.box(0, 4.7, -2.3, 22, 1.7, 4.6, Look.metalDark, { bottom: true, bevel: 0.12 });
    b.quad({ x: 10.6, y: 4.69, z: -0.2 }, { x: -10.6, y: 4.69, z: -0.2 }, { x: -10.6, y: 4.69, z: -4.3 }, { x: 10.6, y: 4.69, z: -4.3 }, mat(0xffc27a, { kind: 7, glow: 0.2 }));
    b.det(() => { for (let i = 0; i <= 26; i++) for (const y of [4.95, 6.15]) b.box(10.7 - i * 0.823, y, -4.68, 0.2, 0.2, 0.12, i % 2 ? Tube.warm : Tube.amber); });
    b.wall(9.8, -4.63, -9.8, -4.63, 5.25, 6.1, mat(0xfff0d0, { kind: 7, glow: 0.16 })); kit.letters('NOW FALLING DOWN', 0, 5.36, -4.72, 0, 0.62, mat(0x14101c), { thick: 0.09 });
    for (const x of [-7.5, 0, 7.5]) b.lamp({ x, y: 4.4, z: -4, color: 0xffb060, intensity: 1.25, radius: 13, halo: 0 });
    // the great vertical sign
    b.box(0, 8.4, -0.9, 3.8, 27, 1.5, withMat(Look.metalDark, { col: 0x3a1430 }), { bottom: true, bevel: 0.2 }); kit.letters('HALCYON', 0, 30.2, -1.78, 0, 3, Tube.magenta, { align: 'v', thick: 0.2 });
    for (const x of [-1.95, 1.95]) b.beam(x, 8.4, -1.72, x, 35.4, -1.72, 0.16, Tube.amber); b.tube([{ x: 1.95, y: 35.4, z: -1.72 }, { x: 0, y: 37.6, z: -1.72 }, { x: -1.95, y: 35.4, z: -1.72 }], 0.16, Tube.amber);
    b.lamp({ x: 0, y: 14, z: -4, color: Neon.magenta, intensity: 1.3, radius: 26, halo: 0 }); b.lamp({ x: 0, y: 37.8, z: -1.8, color: Neon.amber, intensity: 0.1, radius: 1, halo: 4, mode: 'blink' });
    // two giant screens beside it
    for (const s of [-1, 1]) { kit.billboard(s * 14.5, 9.5, -0.7, 0, 18, 10.1, Pics.billboards[s < 0 ? 0 : 1], { power: 0.34 }); }
  });
}
function fountain(b: WorldBuilder, x: number, z: number, R: number): void {
  b.at(x, KERB, z, 0, () => {
    const ring = (rr: number) => Array.from({ length: 12 }, (_, i) => [Math.cos(-i / 12 * Math.PI * 2) * rr, Math.sin(-i / 12 * Math.PI * 2) * rr] as P2), o = ring(R), n = ring(R - 0.9), m = Look.concrete;
    b.extrude(o, 0, 0.75, m, { top: null, aoBase: 0.5 }); for (let i = 0; i < 12; i++) { const k = (i + 1) % 12; b.quad({ x: o[i][0], y: 0.75, z: o[i][1] }, { x: o[k][0], y: 0.75, z: o[k][1] }, { x: n[k][0], y: 0.75, z: n[k][1] }, { x: n[i][0], y: 0.75, z: n[i][1] }, m); }
    b.flat(n, 0.55, Look.water); b.neonRing(o, 0.5, Tube.cyan, 0.1, 0.06); b.solidPoly(o, 0, 0.75, 'wall');
    b.cyl(0, 0.4, 0, 1.5, 1.7, m, { seg: 10, r2: 0.8 }); b.cyl(0, 2, 0, 0.9, 0.5, m, { seg: 10, r2: 2.3 }); b.cyl(0, 2.46, 0, 2.2, 0.06, Look.water, { seg: 10 }); b.cyl(0, 2.4, 0, 0.4, 1.4, m, { seg: 8, r2: 0.3 }); b.solid(0, 1.4, 0, 1.4, 1.4, 1.4, 'wall');
    const P: V3[] = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 4; P.push({ x: Math.cos(a) * (1.2 - i * 0.045), y: 3.8 + i * 0.2, z: Math.sin(a) * (1.2 - i * 0.045) }); } b.tube(P, 0.14, Tube.cyan);
    b.lamp({ x: 0, y: 2.2, z: 0, color: Neon.cyan, intensity: 1.5, radius: 17, halo: 2.4 }); b.lamp({ x: 0, y: 7.4, z: 0, color: Neon.cyan, intensity: 0.05, radius: 2, halo: 3 });
  });
  b.ground(rect(x - R * 0.7, z - R * 0.7, x + R * 0.7, z + R * 0.7), KERB + 0.75, true);
}
/** Low platform (0.9 m) with a ramp at each end, running north to south. */
function terrace(b: WorldBuilder, x0: number, x1: number, z0: number, z1: number): void {
  const h = 0.95, l = 6.5, y = KERB; b.chunkAt((x0 + x1) / 2, (z0 + z1) / 2);
  b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, 0, () => {
    const X = (x1 - x0) / 2, Z = (z1 - z0) / 2, m = Look.plazaDark, s = Look.concrete;
    const A = (z: number, yy: number): [V3, V3] => [{ x: -X, y: yy, z }, { x: X, y: yy, z }];
    const rows: [number, number][] = [[Z + l, y + 0.01], [Z, y + h], [-Z, y + h], [-Z - l, y + 0.01]]; for (let i = 0; i < 3; i++) { const [a, c] = A(rows[i][0], rows[i][1]), [d, e] = A(rows[i + 1][0], rows[i + 1][1]); b.strip([a, d], [c, e], m); }
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const [za, ya] = rows[i], [zb, yb] = rows[i + 1], p = { x: sx * X, y, z: za }, q = { x: sx * X, y, z: zb }, u = { x: sx * X, y: yb, z: zb }, v = { x: sx * X, y: ya, z: za }; sx > 0 ? b.quad(p, q, u, v, s, 0, 0, 3, 0.2, 0.5, 1) : b.quad(q, p, v, u, s, 0, 0, 3, 0.2, 0.5, 1); b.beam(sx * (X + 0.03), ya - 0.12, za, sx * (X + 0.03), yb - 0.12, zb, 0.09, Tube.magenta); }
    b.hull([[Z + l, y], [Z, y + h], [-Z, y + h], [-Z - l, y]].flatMap(([z, t]) => [-X, X].map((x) => ({ x, y: t, z }))).concat([[Z + l, -0.4], [-Z - l, -0.4]].flatMap(([z, t]) => [-X, X].map((x) => ({ x, y: t, z })))), 'concrete');
  });
  b.ground(rect(x0, z0, x1, z1), y + h, true); b.ground(rect(x0, z1, x1, z1 + l), (_x, z) => y + h * (1 - (z - z1) / l), true); b.ground(rect(x0, z0 - l, x1, z0), (_x, z) => y + h * (1 - (z0 - z) / l), true);
}

// ================================================================== north-east: the construction site
function siteBlock(b: WorldBuilder, kit: Kit, r: Rng): void {
  // concrete frame going up
  const fx0 = 40, fx1 = 76, fz0 = -97, fz1 = -65, fh = 3.7, floors = 9; b.chunkAt(58, -81);
  for (let f = 0; f <= floors; f++) {
    const cut = f >= floors - 1 ? 12 : 0, y = f * fh; if (f > 0) { b.box((fx0 + fx1 - cut) / 2, y - 0.3, (fz0 + fz1) / 2, fx1 - fx0 - cut, 0.42, fz1 - fz0, withMat(Look.concrete, { col: 0x9a94a4 }), { bottom: true }); const lit = [0xff9a48, 0xff9a48, 0x9fc4ff][f % 3]; if (f !== 4 && f !== 7) b.quad({ x: fx0 + 2, y: y - 0.33, z: fz0 + 2 }, { x: fx1 - cut - 2, y: y - 0.33, z: fz0 + 2 }, { x: fx1 - cut - 2, y: y - 0.33, z: fz1 - 2 }, { x: fx0 + 2, y: y - 0.33, z: fz1 - 2 }, mat(lit, { kind: 7, glow: 0.045 })); }
    if (f < floors) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if (f === floors - 1 && i === 3) continue; const x = fx0 + 0.7 + i * (fx1 - fx0 - 1.4) / 3, z = fz0 + 0.7 + j * (fz1 - fz0 - 1.4) / 3; if ((i === 1 || i === 2) && (j === 1 || j === 2) && f % 2) continue; b.box(x, y, z, 0.8, fh - 0.3, 0.8, withMat(Look.concrete, { col: 0xa49cae }), { skipTop: true }); }
    // work lights and safety net edge
    if (f > 0 && f < floors) { b.det(() => { for (const [ax, az, cx, cz] of [[fx0, fz1, fx1, fz1], [fx1, fz1, fx1, fz0], [fx0, fz0, fx0, fz1]]) { b.beam(ax, y + 1, az, cx, y + 1, cz, 0.08, Look.hazard); } }); const k = f % 3; const w = [[fx0 + 8, fz1 - 6], [fx1 - 7, fz1 - 7], [fx1 - 8, fz0 + 9]][k]; b.box(w[0], y + 2.6, w[1], 1.6, 0.14, 0.3, f % 2 ? Tube.sodium : Tube.white, { bottom: true }); b.lamp({ x: w[0], y: y + 2.6, z: w[1], color: f % 2 ? Neon.sodium : 0xdfeaff, intensity: 0.25, radius: 12, halo: 3.4 }); }
  }
  b.solidPoly(rect(fx0, fz0, fx1, fz1), 0, floors * fh, 'wall'); b.box(58, floors * fh, -84, 6, 6, 7, Look.concrete, {}); b.det(() => { for (let i = 0; i < 12; i++) b.beam(fx0 + 2 + i * 1.7, floors * fh - 3.7, fz1 - 1 - (i % 3), fx0 + 2 + i * 1.7, floors * fh - 1.6, fz1 - 1 - (i % 3), 0.08, mat(0x9a4a2c)); });
  for (const s of [0, 1]) { b.sign(s ? fx1 + 0.1 : fx0 + 4, s ? fz1 - 4 : fz1 + 0.1, s ? fx1 + 0.1 : fx0 + 22, s ? fz1 - 22 : fz1 + 0.1, 11.5, 21.6, Screen.board, Pics.billboards[2 + s]); }
  kit.letters('OVERKILL & SONS', 58, floors * fh + 1.2, fz1 - 0.4, Math.PI, 2.6, Tube.amber, { frame: true });
  // old brick block that refuses to leave, with an advert on its side
  kit.brick([[104.5, -66], [129.5, -66], [129.5, -99], [104.5, -98]], 30, [1, 2], { escape: 1, neon: 'violet' }); kit.billboard(104.1, 9, -82, Math.PI / 2, 20, 11.2, Pics.billboards[1], { power: 0.34 });
  // site cabins, two high
  for (const [x, z, c] of [[113, -58, 0x3a7aa0], [122.5, -58, 0xc8862a]] as const) for (const y of [0, 1]) { b.box(x, KERB + y * 2.9, z, 9, 2.8, 4.4, mat(c, { layer: 11, m: 3, col2: 0x2c3048, gloss: 0.3 }), { bevel: 0.08, solid: 'metal' }); b.det(() => { for (const k of [-2.6, 0.4]) b.wall(x + k, z + 2.24, x + k + 1.8, z + 2.24, KERB + y * 2.9 + 1, KERB + y * 2.9 + 2.1, mat(0xffc98a, { kind: 7, glow: 0.22 })); b.wall(x + 2.9, z + 2.24, x + 3.8, z + 2.24, KERB + y * 2.9, KERB + y * 2.9 + 2.1, Look.metalDark); }); }
  b.lamp({ x: 117, y: 2, z: -53.5, color: 0xffb870, intensity: 0.9, radius: 11 });
  // earth ramp by the east gate, and spoil heaps
  mound(b, 112, -40, 7, 10, 1.9, Math.PI / 2);
  for (const [x, z, s] of [[24, -88, 5], [84.5, -92, 0], [120, -29, 4]] as const) if (s) heap(b, x, z, s);
  // landing corridor: things to plough through
  line(b, 'glass_panel', 88.6, -46, 99.6, -46, 2.8, 0); line(b, 'glass_panel', 88.6, -50, 99.6, -50, 2.8, 0); line(b, 'crate', 87, -62, 91.5, -62, 1.5, 0); line(b, 'crate', 96.5, -64, 101, -64, 1.5, 0.1);
  for (const [x, z] of [[88, -76], [100, -80], [99, -70]]) put(b, 'pallet', x, z, r.range(0, 3));
  line(b, 'barrel', 90.5, -31, 97.5, -31, 1.4, 0); line(b, 'glass_panel', 88.6, -73, 99.6, -73, 2.8, 0); line(b, 'fence_wood', 88.4, -86, 99.6, -86, 2.6, 0); line(b, 'crate', 92.4, -92, 95.6, -92, 1.6, 0.2);
  // scaffolds along the frame
  line(b, 'scaffold', fx1 + 2, fz1 - 3, fx1 + 2, fz0 + 6, 3.4, -Math.PI / 2); line(b, 'scaffold', fx0 + 3, fz1 + 2, fx1 - 4, fz1 + 2, 3.4, Math.PI);
  line(b, 'glass_panel', 44, -56, 60, -56, 2.9, Math.PI); line(b, 'glass_panel', 44, -53.6, 54, -53.6, 2.9, Math.PI);
  for (const [t, x, z, h] of [['generator', 68, -50, 0.3], ['generator', 108, -28, 1.6], ['pipe_stack', 52, -48, 0.4], ['pipe_stack', 57, -46.5, 0.2], ['pipe_stack', 104, -30, 1.2], ['portable_toilet', 80.5, -58, -1.4], ['portable_toilet', 80.5, -60, -1.6], ['container_small', 62, -23.5, 0.05], ['container_small', 69, -23.8, -0.08], ['container_small', 24, -74, 1.5], ['barrel', 72, -46, 0], ['barrel', 73, -46.8, 0], ['barrel', 72.4, -47.8, 0], ['tyre_stack', 82, -44, 0], ['tyre_stack', 105, -46, 0], ['tyre_stack', 82, -33, 0], ['crate', 36, -46, 0.4], ['crate', 37.4, -46.4, 0.1], ['pallet', 40, -44, 0.3]] as const) put(b, t, x, z, h);
  for (const [x, z, h] of [[84, -24, Math.PI * 0.9], [106, -24, Math.PI * 1.15], [36, -64, -2.2], [84, -99, 0.4], [128, -46, 1.4]]) put(b, 'floodlight', x, z, h);
  // hoardings: chain link on the avenue and on Lumen Street, metal barriers at the gates
  line(b, 'fence_chain', 16.6, -19, 16.6, -24.5, 3.15, Math.PI / 2); line(b, 'fence_chain', 16.6, -43.5, 16.6, -94, 3.15, Math.PI / 2); line(b, 'fence_chain', 19, -17.2, 81, -19.6, 3.15, 0); line(b, 'fence_chain', 107, -21.5, 128, -22.6, 3.15, 0); line(b, 'fence_chain', 84, -100.5, 103, -100.8, 3.15, 0); line(b, 'fence_chain', 130.2, -47.6, 130.2, -63, 3.15, Math.PI / 2);
  line(b, 'fence_metal', 85, -20.4, 103, -21, 2.9, 0); line(b, 'barrier', 17, -28, 17, -40, 3.2, Math.PI / 2); line(b, 'barrier', 131, -36, 131, -46, 3.2, Math.PI / 2);
  put(b, 'sign_arrow', 19, -26, -0.4); put(b, 'sign_arrow', 128, -33, 2);
}
/** Earth ramp along `heading` (rising that way), hull collider and ground patch. */
function mound(b: WorldBuilder, x: number, z: number, w: number, l: number, h: number, heading: number): void {
  b.at(x, KERB, z, heading, () => {
    const m = withMat(Look.dirt, { variant: 'world' }), X = w / 2, p: V3[] = [{ x: -X, y: 0, z: l / 2 }, { x: X, y: 0, z: l / 2 }, { x: X * 0.8, y: h, z: -l / 2 + 1 }, { x: -X * 0.8, y: h, z: -l / 2 + 1 }, { x: -X, y: 0, z: -l / 2 }, { x: X, y: 0, z: -l / 2 }];
    b.quad(p[0], p[1], p[2], p[3], m, 0, 0, 2, 2); b.quad(p[5], p[4], p[3], p[2], m, 0, 0, 2, 0.6, 0.5, 1); b.quad(p[1], p[5], p[2], p[2], m, 0, 0, 2, 1, 0.6, 1); b.quad(p[4], p[0], p[3], p[3], m, 0, 0, 2, 1, 0.6, 1); b.hull(p, 'dirt');
  });
  const c = Math.cos(heading), s = Math.sin(heading), P = (a: number, d: number): P2 => [x + a * c + d * s, z - a * s + d * c], X = w / 2;
  b.ground([P(-X, l / 2), P(X, l / 2), P(X * 0.82, -l / 2 + 1), P(-X * 0.82, -l / 2 + 1)], (px, pz) => { const d = (px - x) * s + (pz - z) * c; return KERB + h * Math.min(1, Math.max(0, (l / 2 - d) / (l - 1))); }, true);
}
function heap(b: WorldBuilder, x: number, z: number, s: number): void {
  const m = withMat(Look.dirt, { variant: 'world' }), n = 9, base = Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2, q = s * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.7 + x))); return { x: x + Math.cos(a) * q, y: KERB, z: z + Math.sin(a) * q }; }), top = { x: x + s * 0.1, y: KERB + s * 0.5, z }; b.chunkAt(x, z);
  for (let i = 0; i < n; i++) b.quad(base[i], base[(i + 1) % n], top, top, m, 0, 0, 1, 1, 0.55, 1); b.hull([...base, top], 'dirt'); b.ground(base.map((p) => [p.x, p.z] as P2), (px, pz) => KERB + Math.max(0, s * 0.5 * (1 - Math.hypot(px - x, pz - z) / s)), true);
}

// ================================================================== south-west: the alley block
function alleyBlock(b: WorldBuilder, kit: Kit, r: Rng): void {
  // The Meridian, round-cornered, on the centre crossing
  const M = roundCorners([[-50, 49], [-17.5, 49], [-17.5, 17], [-50, 18.8]], [0, 0, 13, 0], 7);
  kit.tower(M, { skin: 'deco', h: 58, col: 0x8a6a78, col2: 0xe8a450, fronts: [1, M.length - 2], ground: 'shops', neon: 'cyan', podium: 3, bands: 4, setbacks: 1, crown: 'steps', roof: 'none', edges: false, lit: 0.6, back: Look.brickDark });
  for (const y of [4.45, 5.1]) { const q = inset(M, -0.42); b.tube(q.slice(1).map(([x, z]) => ({ x, y, z })), 0.15, Tube.cyan); } // street sides only
  b.at(-21.6, 0, 20.9, -Math.PI / 4, () => { b.box(0, 5.9, -0.9, 2.9, 25, 1.2, withMat(Look.metalDark, { col: 0x10243c }), { bottom: true, bevel: 0.15 }); kit.letters('MERIDIAN', 0, 28, -1.6, 0, 2.4, Tube.cyan, { align: 'v', thick: 0.17 }); for (const x of [-1.5, 1.5]) b.beam(x, 5.9, -1.56, x, 30.9, -1.56, 0.12, Tube.sodium); b.lamp({ x: 0, y: 8, z: -3, color: Neon.cyan, intensity: 1.3, radius: 22, halo: 0 }); });
  kit.tower([[-82, 49], [-50.2, 49], [-50.2, 18.8], [-82, 22]], { skin: 'ribbon', h: 40, fronts: [2], neon: 'violet', bands: 5, lit: 0.5, back: Look.brick });
  kit.brick([[-126.5, 59], [-82.2, 59], [-82.2, 22.6], [-126.5, 27]], 27, [2, 3], { escape: 0, neon: 'green' });
  kit.tower([[-56, 95.5], [-17.5, 95.5], [-17.5, 59.5], [-56, 59.5]], { skin: 'glass', h: 96, col: 0x2a4a80, col2: 0x4c80d0, fronts: [0, 1], ground: 'shops', neon: 'magenta', podium: 3, setbacks: 2, edges: true, crown: 'lantern', roof: 'none', lit: 0.45, back: Look.brick });
  kit.tower([[-90, 95.5], [-56.2, 95.5], [-56.2, 69.5], [-90, 69.5]], { skin: 'office', h: 36, fronts: [0], neon: 'cyan', back: Look.brickDark });
  kit.brick([[-126.5, 95.5], [-90.2, 95.5], [-90.2, 69.5], [-126.5, 69.5]], 20, [0, 3], { escape: 2, neon: 'red' });
  kit.billboard(-108, 25.5, 93, Math.PI, 13, 7.3, Pics.billboards[3], { legs: 4 });
  // alley walls: doors, pipes, posters, caged lamps
  const N: [P2, P2][] = [[[-50, 49], [-17.5, 49]], [[-82, 49], [-50.2, 49]], [[-126.5, 59], [-82.2, 59]]], S: [P2, P2][] = [[[-17.5, 59.5], [-56, 59.5]], [[-90.2, 69.5], [-126.5, 69.5]], [[-56.2, 69.5], [-90, 69.5]]];
  for (const [a, c] of [...N, ...S]) kit.serviceWall(a, c, 16, 1.25);
  kit.door([-82, 49], [-50.2, 49], 8); kit.door([-126.5, 59], [-82.2, 59], 30); kit.door([-17.5, 59.5], [-56, 59.5], 18); kit.door([-90.2, 69.5], [-126.5, 69.5], 9);
  // signs that hang over the alley, and gates of light at both ends
  const over = (x: number, z: number, y: number, heading: number, i: number, hue: 'cyan' | 'magenta' | 'red' | 'green' | 'amber' | 'violet') => b.at(x, 0, z, heading, () => { const s = Pics.wide[i % Pics.wide.length], h = 1.6, w = h * 4; b.box(0, y - 0.12, 0, w + 0.3, h + 0.24, 0.3, Look.metalDark, { bottom: true }); b.sign(w / 2, -0.17, -w / 2, -0.17, y, y + h, Screen.sign, s); b.sign(-w / 2, 0.17, w / 2, 0.17, y, y + h, Screen.sign, s); b.beam(-5, y + h + 0.25, 0, 5, y + h + 0.25, 0, 0.16, Look.metal); b.lamp({ x: 0, y, z: 0, color: Neon[hue], intensity: 1, radius: 11, halo: 0 }); });
  over(-28, 54, 6, Math.PI / 2, 1, 'cyan'); over(-46, 54, 7.2, Math.PI / 2, 0, 'red'); over(-92, 64, 6.2, Math.PI / 2, 3, 'amber'); over(-112, 64, 7, Math.PI / 2, 2, 'cyan');
  for (const [x, w0, w1] of [[-17.2, 49.1, 58.9], [-126.8, 59.1, 68.9]] as const) { const hue = x > -50 ? Tube.magenta : Tube.cyan; b.chunkAt(x, (w0 + w1) / 2); b.tube([{ x, y: 0.2, z: w0 }, { x, y: 5.4, z: w0 }, { x, y: 6.4, z: w0 + 1 }, { x, y: 6.4, z: w1 - 1 }, { x, y: 5.4, z: w1 }, { x, y: 0.2, z: w1 }], 0.17, hue); b.lamp({ x, y: 5, z: (w0 + w1) / 2, color: hue.col, intensity: 0.75, radius: 12, halo: 0 }); }
  for (const [x, z0, z1, y] of [[-34, 49, 59.5, 10], [-52, 49, 59.5, 11], [-66, 49, 69.5, 9.5], [-88, 59, 69.5, 9], [-102, 59, 69.5, 10], [-120, 59, 69.5, 9]] as const) kit.cable({ x, y, z: z0 }, { x: x - 3, y: y + 0.6, z: z1 }, 1, { lanterns: 4, hues: ['red', 'warm', 'sodium'] });
  // rubbish worth hitting, kept to the sides
  for (const [t, x, z, h] of [['dumpster', -23, 57.8, 0], ['bin', -28, 50, 0], ['bin', -29, 50.1, 0], ['crate', -38, 58.4, 0.2], ['crate', -39.3, 58.3, 0.5], ['dumpster', -47, 50.2, Math.PI], ['tyre_stack', -56, 50.2, 0], ['barrel', -57.4, 50.1, 0], ['vending_machine', -60, 49.8, Math.PI], ['dumpster', -72, 51, Math.PI], ['dumpster', -76, 51.2, Math.PI], ['crate', -80, 52, 0.3], ['crate', -80, 53.6, 0.1], ['pallet', -80, 56, 0.4], ['pallet', -76, 56.5, 0], ['crate', -72, 65.6, 0.3], ['barrel', -84, 68, 0], ['barrel', -85.2, 68.2, 0], ['dumpster', -96, 60.4, Math.PI], ['bin', -102, 68.4, 0], ['bin', -103.1, 68.3, 0], ['crate', -108, 60.2, 0], ['tyre_stack', -114, 68.2, 0], ['dumpster', -119, 60.3, Math.PI], ['bin', -124, 68.2, 0], ['noodle_stall', -73.5, 55, Math.PI * 0.95], ['crate', -66.4, 60.6, 0.4], ['crate', -67.8, 61.3, 0.1], ['pallet', -70, 60.4, 0.5], ['bin', -61, 53.2, 0], ['bin', -99, 62.6, 0], ['crate', -107, 66, 0.3], ['crate', -34, 52.4, 0.2], ['bin', -41, 55.6, 0], ['container_small', -66, 51.2, 0.06], ['crate', -84.5, 60.4, 0.2]] as const) put(b, t, x, z, h);
  void r;
}

// ================================================================== south-east: glass tower and the car park
function parkBlock(b: WorldBuilder, kit: Kit, r: Rng): void {
  // the tallest tower stands on the centre crossing
  const T = roundCorners([[17.5, 45], [49, 45], [49, 14.8], [17.5, 16.5]], [4, 4, 4, 4], 1);
  kit.tower(T, { skin: 'glass', h: 132, col: 0x24547c, col2: 0x3aa8c8, fronts: [5, 7, 3], ground: 'lobby', neon: 'cyan', edges: true, podium: 4, setbacks: 2, crown: 'slant', roof: 'none', lit: 0.5, seed: 31, back: withMat(Look.concrete, { col: 0x8c88a0 }) });
  kit.billboard(17.1, 9.4, 31, Math.PI / 2, 19, 10.7, Pics.billboards[0], { power: 0.34 });
  kit.tower([[17.5, 95.5], [56, 95.5], [56, 62.8], [17.5, 62.8]], { skin: 'ribbon', h: 47, fronts: [0, 3], neon: 'magenta', bands: 4, roof: 'mast', back: Look.brick });
  kit.brick([[49.4, 45], [61.6, 45], [61.6, 14.2], [49.4, 14.6]], 13, [2], { escape: -1, neon: 'pink', back: Look.brickDark });
  kit.serviceWall([56, 62.8], [17.5, 62.8], 18); kit.serviceWall([17.5, 45], [61.6, 45], 12); kit.door([56, 62.8], [17.5, 62.8], 12, 4); kit.door([17.5, 45], [61.6, 45], 30, 4);
  for (const x of [26, 44]) kit.cable({ x, y: 11, z: 45 }, { x: x + 2, y: 12, z: 62.8 }, 1.2, { lanterns: 6, hues: ['cyan', 'white', 'blue'] });
  for (const [t, x, z, h] of [['dumpster', 24, 61.4, 0], ['dumpster', 27.5, 61.5, 0], ['crate', 34, 46.4, 0], ['crate', 35.4, 46.3, 0.3], ['barrel', 50, 61.8, 0], ['barrel', 51.2, 61.6, 0], ['pallet', 40, 61.4, 0.2], ['bin', 20, 46.2, 0], ['tyre_stack', 57, 46.4, 0], ['tyre_stack', 58.2, 46.5, 0]] as const) put(b, t, x, z, h);
  carPark(b, kit, r);
}
function carPark(b: WorldBuilder, kit: Kit, r: Rng): void {
  const x0 = 62, x1 = 126, z0 = 18, z1 = 92, c0 = 87, c1 = 101, L1 = 3.75, L2 = 7.5, th = 0.32, m = Look.concrete, fl = Look.concreteFloor; b.chunkAt(94, 55);
  const slab = (ax: number, az: number, cx: number, cz: number, y: number) => {
    b.box((ax + cx) / 2, y - th, (az + cz) / 2, cx - ax, th, cz - az, withMat(Look.concreteDark, { col: 0x8a8698 }), { bottom: true, skipTop: true }); flatTris(b, rect(ax, az, cx, cz), [[0, 1, 2], [0, 2, 3]], y + 0.005, fl); b.solid((ax + cx) / 2, y - th / 2, (az + cz) / 2, (cx - ax) / 2, th / 2, (cz - az) / 2, 'concrete');
  };
  for (const y of [L1, L2]) { slab(x0, z0, c0, z1, y); slab(c1, z0, x1, z1, y); }
  // straight ramp from the street to the edge of the roof: 6.6 degrees all the way
  const rz0 = 91, rz1 = 17.2, top = 8.55, Y = (z: number) => KERB + (top - KERB) * ((rz0 - z) / (rz0 - rz1)), hw = (c1 - c0) / 2 - 0.15, cx = (c0 + c1) / 2;
  const cuts = [rz0, 78, 65, 52, 39, 28, rz1]; for (let i = 0; i + 1 < cuts.length; i++) { const a = cuts[i], d = cuts[i + 1]; b.strip([{ x: cx - hw, y: Y(a), z: a }, { x: cx - hw, y: Y(d), z: d }], [{ x: cx + hw, y: Y(a), z: a }, { x: cx + hw, y: Y(d), z: d }], fl); const u = (z: number) => Math.max(KERB, Y(z) - th - 0.05); for (const sx of [-1, 1]) { const A = { x: cx + sx * hw, y: u(a), z: a }, D = { x: cx + sx * hw, y: u(d), z: d }, E = { x: cx + sx * hw, y: Y(d), z: d }, F = { x: cx + sx * hw, y: Y(a), z: a }; sx > 0 ? b.quad(A, D, E, F, m, 0, 0, 3, 0.1) : b.quad(D, A, F, E, m, 0, 0, 3, 0.1); } if (Y(a) > 1.4) b.quad({ x: cx - hw, y: u(d), z: d }, { x: cx + hw, y: u(d), z: d }, { x: cx + hw, y: u(a), z: a }, { x: cx - hw, y: u(a), z: a }, m, 0, 0, 3, 3, 0.4, 0.4); }
  b.quad({ x: cx + hw, y: top - 0.6, z: rz1 }, { x: cx - hw, y: top - 0.6, z: rz1 }, { x: cx - hw, y: top, z: rz1 }, { x: cx + hw, y: top, z: rz1 }, Look.hazard, 0, 0, 6, 0.3);
  { const len = Math.hypot(rz0 - rz1, top - KERB), a = Math.atan2(top - KERB, rz0 - rz1); b.at(cx, (top + KERB) / 2, (rz0 + rz1) / 2, 0, () => b.solid(0, -0.2, 0, hw, 0.2, len / 2, 'concrete'), a); }
  b.ground(rect(cx - hw, 78, cx + hw, rz0), (_x, z) => Y(z), true); // the low end counts as street level
  // chevrons and light strips on the way up
  for (let z = 84; z > 22; z -= 9) for (const sx of [-1, 1]) { const y = (q: number) => Y(q) + 0.02; b.quad({ x: cx + sx * 0.0, y: y(z - 2.2), z: z - 2.2 }, { x: cx + sx * 2.6, y: y(z), z }, { x: cx + sx * 2.6, y: y(z - 1), z: z - 1 }, { x: cx, y: y(z - 3.2), z: z - 3.2 }, withMat(Tube.amber, { variant: 'road', glow: 0.35 })); if (sx < 0) b.quad({ x: cx - 2.6, y: y(z), z }, { x: cx, y: y(z - 2.2), z: z - 2.2 }, { x: cx, y: y(z - 3.2), z: z - 3.2 }, { x: cx - 2.6, y: y(z - 1), z: z - 1 }, withMat(Tube.amber, { variant: 'road', glow: 0.35 })); }
  // low walls: around every deck, open at the roof edge above the ramp and at the level crossings
  const rail = (ax: number, az: number, bx: number, bz: number, y: number) => { const l = Math.hypot(bx - ax, bz - az), h = Math.atan2(ax - bx, az - bz); b.at((ax + bx) / 2, y, (az + bz) / 2, h, () => { b.box(0, 0, 0, 0.3, 1, l, m, { bottom: false }); b.solid(0, 0.6, 0, 0.16, 0.8, l / 2, 'wall'); }); };
  const neonEdge = (ax: number, az: number, bx: number, bz: number, y: number, t = Tube.cyan) => b.beam(ax, y, az, bx, y, bz, 0.13, t);
  for (const y of [L1, L2]) {
    rail(x0 + 0.15, z0, x0 + 0.15, z1, y); rail(x1 - 0.15, z0, x1 - 0.15, z1, y); rail(x0, z1 - 0.15, c0, z1 - 0.15, y); rail(c1, z1 - 0.15, x1, z1 - 0.15, y); rail(x0, z0 + 0.15, c0, z0 + 0.15, y); rail(c1, z0 + 0.15, x1, z0 + 0.15, y);
    // inside edge beside the ramp, open where ramp and deck are level
    const open = rz0 - ((y - KERB) / (top - KERB)) * (rz0 - rz1); for (const x of [c0 - 0.15, c1 + 0.15]) { rail(x, z1, x, open + 5, y); if (open - 5 > z0 + 1) rail(x, open - 5, x, z0, y); }
    const t = y === L1 ? Tube.magenta : Tube.cyan; neonEdge(x0 - 0.06, z0 - 0.06, x0 - 0.06, z1 + 0.06, y + 0.75, t); neonEdge(x0 - 0.06, z0 - 0.06, c0, z0 - 0.06, y + 0.75, t); neonEdge(c1, z0 - 0.06, x1 + 0.06, z0 - 0.06, y + 0.75, t); neonEdge(x1 + 0.06, z0 - 0.06, x1 + 0.06, z1 + 0.06, y + 0.75, t); neonEdge(x0 - 0.06, z1 + 0.06, c0, z1 + 0.06, y + 0.75, t); neonEdge(c1, z1 + 0.06, x1 + 0.06, z1 + 0.06, y + 0.75, t);
  }
  // columns and ceiling tubes
  for (const x of [x0 + 0.5, 74.6, c0 - 0.5, c1 + 0.5, 113.4, x1 - 0.5]) for (const z of [18.6, 30.5, 42.6, 65, 78, 91.4]) { b.box(x, KERB, z, 0.62, L2 - KERB - th, 0.62, m, { solid: 'wall', skipTop: true, aoBase: 0.6 }); b.det(() => b.box(x, KERB, z, 0.68, 1.1, 0.68, Look.hazard, { skipTop: true })); }
  for (const x of [68.5, 81, 107, 119.6]) for (const z of [24, 36, 48, 60, 72, 85]) for (const y of [L1, L2]) { b.box(x, y - th - 0.12, z, 0.28, 0.12, 3.4, Tube.white, { bottom: true, skipTop: true }); if (y === L1) b.lamp({ x, y: 3.2, z, color: z % 24 ? 0xbfe8d8 : 0xdfe8ff, intensity: 0.8, radius: 10 }); }
  // bay lines
  for (const y of [KERB, L1, L2]) for (const [ax, sx] of [[x0 + 1.2, 1], [x1 - 1.2, -1]] as const) for (let z = 21; z < 90; z += 3.1) { if (y === KERB && z > 42 && z < 66) continue; b.quad({ x: ax + (sx > 0 ? 0 : -5), y: y + 0.02, z: z + 0.07 }, { x: ax + (sx > 0 ? 5 : 0), y: y + 0.02, z: z + 0.07 }, { x: ax + (sx > 0 ? 5 : 0), y: y + 0.02, z: z - 0.07 }, { x: ax + (sx > 0 ? 0 : -5), y: y + 0.02, z: z - 0.07 }, Look.paintWhite, 0, 0, 0.6, 0.02); }
  // stair tower with the big P
  b.box(65.5, 0, 15.2, 6.4, 17, 5, withMat(m, { col: 0x5c5a78 }), { bevel: 0.12, solid: 'wall' }); kit.letters('P', 65.5, 9.4, 12.5, 0, 5.4, Tube.blue, { thick: 0.42 }); b.lamp({ x: 65.5, y: 8, z: 9, color: Neon.blue, intensity: 1.2, radius: 16, halo: 0 }); kit.beacon(65.5, 17.6, 15.2);
  for (const z of [12.68, 17.72]) b.beam(62.4, 16.6, z, 68.6, 16.6, z, 0.14, Tube.blue);
  // entrances
  b.at(94, 0, 92.6, Math.PI, () => { b.box(0, 4.6, 0, 15.6, 1.5, 0.7, Look.metalDark, { bottom: true }); for (const x of [-7.6, 7.6]) b.box(x, 0, 0, 0.7, 4.7, 0.7, Look.hazard, { solid: 'wall' }); kit.letters('ROOF - NO EXIT', 0, 4.85, -0.42, 0, 0.95, Tube.amber); b.lamp({ x: 0, y: 4.2, z: -2, color: Neon.amber, intensity: 1.3, radius: 13, halo: 0 }); });
  for (const [x, h] of [[61.6, Math.PI / 2], [126.4, -Math.PI / 2]] as const) b.at(x, 0, 54, h, () => { b.box(0, 3.2, 0, 17, 0.7, 0.4, Look.metalDark, { bottom: true }); kit.letters('DRIVE THRU', 0, 3.3, -0.26, 0, 0.5, Tube.green, { thick: 0.07 }); b.lamp({ x: 0, y: 3, z: -1.5, color: Neon.green, intensity: 0.9, radius: 11, halo: 0 }); });
  // things parked, stored and forgotten inside
  for (const [t, x, z, h, y] of [['crate', 72, 30, 0.2, 0], ['crate', 73.2, 30.4, 0.5, 0], ['barrel', 84, 84, 0, 0], ['tyre_stack', 66, 70, 0, 0], ['tyre_stack', 67.2, 70.4, 0, 0], ['cone', 78, 46, 0, 0], ['cone', 78, 48, 0, 0], ['cone', 78, 60, 0, 0], ['cone', 78, 62, 0, 0], ['vending_machine', 85.6, 31, 1.57, 0], ['pallet', 108, 34, 0.3, 0], ['crate', 109.6, 74, 0, 0], ['crate', 111, 74.2, 0.2, 0], ['barrel', 104, 86, 0, 0], ['cone', 110, 46, 0, 0], ['cone', 110, 61, 0, 0], ['crate', 70, 34, 0, L1], ['tyre_stack', 82, 50, 0, L1], ['tyre_stack', 82, 47, 0, L1], ['barrel', 108, 58, 0, L1], ['pallet', 114, 62, 0, L1], ['container_small', 116, 30, 0.1, L1]] as const) put(b, t, x, z, h, { y: y || KERB });
  for (const [x, z, h] of [[84, 24, -0.9], [104, 24, 0.9], [64.5, 60, -1.57], [123.5, 60, 1.57]]) put(b, 'floodlight', x, z, h, { y: L2 }); line(b, 'cone', 85.5, 70, 85.5, 36, 5.5, 0, { y: L2 }); line(b, 'cone', 102.5, 70, 102.5, 36, 5.5, 0, { y: L2 }); for (const [x, z] of [[72, 40], [73, 41.4], [112, 52], [118, 30]]) put(b, 'tyre_stack', x, z, 0, { y: L2 }); put(b, 'billboard_small', 113, 21, 0, { y: L2 }); put(b, 'billboard_small', 75, 21, 0, { y: L2 }); put(b, 'crate', 78, 58, 0.3, { y: L2 }); put(b, 'crate', 78, 59.6, 0.1, { y: L2 });
  line(b, 'fence_metal', 90, 91.6, 98.4, 91.6, 2.9, 0, { y: KERB + 0.02, skip: (i) => i === 1 || i === 2 }); void r;
}

// ================================================================== the Skyway
function skyway(b: WorldBuilder, kit: Kit, slip: V3[]): void {
  const L = lengthOf(slip), sOf = (x: number, z: number) => { let best = 0, d = 1e9; for (let q = 0; q <= L; q += 1) { const p = along(slip, q).p, k = Math.hypot(p.x - x, p.z - z); if (k < d) { d = k; best = q; } } return best; };
  const g0 = sOf(-88, 211), g1 = sOf(-60, 211);
  deck(b, { pts: slip, halfWidth: 5, gapsR: [[g0, g1]], neon: Tube.cyan, columns: 27, keep: (x, z) => Math.abs(x) < 14 && z < 190, lanes: 1, endCap: true });
  { const n = slip.findIndex((p) => p.y > 1.6); for (let i = 0; i < n; i++) { const a = slip[i], c = slip[i + 1]; b.ground(rect(a.x - 5, a.z, a.x + 5, c.z), (_x, z) => Math.max(KERB, a.y + ((c.y - a.y) * (z - a.z)) / (c.z - a.z)), true); } } // the foot of the ramp counts as street level
  // the closed motorway behind it
  const main: V3[] = []; for (let i = 0; i <= 40; i++) { const x = -246 + (i / 40) * 496; main.push({ x, y: DECK_Y, z: 225 + 0.00012 * (x + 74) * (x + 74) }); }
  const ML = lengthOf(main), mAt = (x: number) => { let q = 0; for (; q < ML; q += 1) if (along(main, q).p.x >= x) break; return q; };
  deck(b, { pts: main, halfWidth: 9, gapsL: [[mAt(-89), mAt(-59)]], neon: Tube.magenta, columns: 34, keep: (x) => Math.abs(x) < 13, lanes: 4 });
  // apron that joins slip road and motorway where they touch
  { const A: V3[] = [], C: V3[] = []; for (let i = 0; i <= 5; i++) { const x = -90 + i * 6.2; A.push({ x, y: DECK_Y + 0.004, z: 215.4 }); C.push({ x, y: DECK_Y + 0.004, z: along(main, mAt(x)).p.z - 8.6 }); } b.chunkAt(-74, 215); b.strip(A, C, Look.deckRoad); b.solid(-74.5, DECK_Y - 0.5, 215.9, 16, 0.5, 1.4, 'asphalt'); b.box(-74.5, DECK_Y - 1.1, 215.9, 32, 1.08, 3, Look.deckSide, { bottom: true, skipTop: true }); }
  // supports that straddle the avenue under the slip road
  for (const z of [134, 158]) { b.at(0, 0, z, 0, () => { for (const x of [-15.2, 15.2]) b.box(x, 0, 0, 1.8, 7.1, 1.6, Look.deckSide, { bevel: 0.2, solid: 'wall', aoBase: 0.4 }); b.box(0, 6.25, 0, 32.4, 1.15, 1.9, Look.deckSide, { bottom: true, bevel: 0.15 }); b.beam(-13.5, 6.15, -1.0, 13.5, 6.15, -1.0, 0.12, Tube.cyan); b.det(() => { for (const x of [-15.2, 15.2]) b.box(x, 0.9, 0, 1.9, 0.8, 1.7, Look.hazard, { skipTop: true }); }); }); }
  // broken end: bent bars, warning boards, chevrons
  const e = slip[slip.length - 1]; b.at(0, e.y, e.z, 0, () => { b.det(() => { for (let i = 0; i < 13; i++) { const x = -4.6 + i * 0.77; b.beam(x, -0.3 - (i % 3) * 0.25, 0.1, x + Math.sin(i * 4) * 0.4, -0.5 - (i % 4) * 0.25, -0.9 - (i % 5) * 0.3, 0.07, mat(0x8a4a30)); } }); b.wall(-4.9, -0.02, 4.9, -0.02, -0.95, -0.15, Look.hazard); b.wall(4.9, -0.03, -4.9, -0.03, -0.95, -0.15, Look.hazard); b.beam(-5, -0.05, -0.06, 5, -0.05, -0.06, 0.16, Tube.amber); });
  for (let q = L - 34; q < L - 4; q += 7) { const { p } = along(slip, q), y = (z: number) => { const t = along(slip, L - Math.max(0, z - e.z)).p; return t.y + 0.025; }; for (const sx of [-1, 1]) { const A = { x: 0, y: y(p.z - 2.2), z: p.z - 2.2 }, B2 = { x: sx * 2.4, y: y(p.z), z: p.z }, C = { x: sx * 2.4, y: y(p.z - 1), z: p.z - 1 }, D = { x: 0, y: y(p.z - 3.2), z: p.z - 3.2 }; const m = withMat(Tube.magenta, { variant: 'road', glow: 0.4 }); sx > 0 ? b.quad(A, B2, C, D, m) : b.quad(B2, A, D, C, m); } }
  b.lamp({ x: 0, y: 9.5, z: 128, color: Neon.amber, intensity: 0.8, radius: 14, halo: 3 });
  // lamps, gantries, closed ends
  for (let q = 12; q < ML; q += 31) { const { p } = along(main, q); if (p.x > -96 && p.x < -52) continue; put(b, 'lamp', p.x, p.z - 8.2, Math.PI, { y: DECK_Y }); } for (let q = 27; q < ML; q += 31) { const { p } = along(main, q); put(b, 'lamp', p.x, p.z + 8.2, 0, { y: DECK_Y }); }
  for (const q of [40, 92, 150, 205, L - 26]) { const { p, d } = along(slip, q), nx = -d.z, nz = d.x; put(b, 'lamp', p.x + nx * -4.2, p.z + nz * -4.2, Math.atan2(-nx, -nz), { y: p.y }); }
  gantry(b, kit, -20, 226, 20, DECK_Y, Math.PI / 2, [Pics.guide.rustwater, Pics.guide.glasshouse]); gantry(b, kit, 120, 230, 20, DECK_Y, -Math.PI / 2, [Pics.guide.redrock, Pics.guide.candy]);
  for (const [x, h] of [[-236, 1], [238, -1]] as const) { const z = along(main, mAt(x)).p.z; for (let i = 0; i < 6; i++) put(b, i % 2 ? 'barrier' : 'sign_arrow', x + h * 5, z - 7 + i * 2.8, h * -Math.PI / 2, { y: DECK_Y }); line(b, 'barrel', x + h * 9, z - 6, x + h * 9, z + 6, 3, 0, { y: DECK_Y }); b.at(x, DECK_Y, z, 0, () => { b.box(0, 0, 0, 0.9, 1.3, 17.4, Look.barrier, { bevel: 0.12 }); b.solid(0, 3, 0, 0.5, 3, 9, 'wall'); }); }
  for (const [t, x, z] of [['barrier', -30, 222], ['barrier', -33, 222.6], ['cone', -44, 220], ['cone', -46, 221], ['cone', -48, 222], ['cone', -50, 223], ['generator', 30, 231], ['crate', 60, 220], ['crate', 61.6, 220.4], ['pipe_stack', 80, 232], ['cone', -105, 228], ['cone', -110, 227], ['tyre_stack', -130, 219], ['tyre_stack', -131.4, 219.3], ['barrel', 100, 222], ['barrel', 101.4, 222.6]] as const) put(b, t, x, z, 0.2, { y: DECK_Y });
  // foot of the ramp
  put(b, 'sign_arrow', -148.6, 128, Math.PI * 0.02); put(b, 'neon_sign_post', -134.2, 122.5, 0); b.at(-142, 0, 130, 0, () => { for (const x of [-6.2, 6.2]) b.box(x, 0, 0, 0.6, 7.4, 0.6, Look.metal, { solid: 'wall' }); b.box(0, 6, 0, 13, 1.7, 0.4, Look.metalDark, { bottom: true }); kit.letters('SKYWAY 9', 0, 6.3, -0.28, 0, 1.05, Tube.cyan); b.lamp({ x: 0, y: 5.6, z: -2, color: Neon.cyan, intensity: 1.3, radius: 14, halo: 0 }); });
}
/** Overhead sign bridge across a road of width w. Faces `heading`. */
function gantry(b: WorldBuilder, _kit: Kit, x: number, z: number, w: number, y: number, heading: number, pics: AtlasRect[]): void {
  b.at(x, y, z, heading, () => {
    for (const s of [-1, 1]) b.box(s * w / 2, 0, 0, 0.5, 7, 0.5, Look.metal, { solid: 'wall' }); for (const k of [6.1, 7]) b.beam(-w / 2, k, 0, w / 2, k, 0, 0.26, Look.metal); b.det(() => { for (let i = 0; i < 10; i++) b.beam(-w / 2 + (i * w) / 10, i % 2 ? 6.1 : 7, 0, -w / 2 + ((i + 1) * w) / 10, i % 2 ? 7 : 6.1, 0, 0.12, Look.metal); });
    pics.forEach((p, i) => { const c = (0.5 - (i + 0.5) / pics.length) * (w - 2), W = Math.min(8, (w - 3) / pics.length), h = W / 4; b.box(c, 6.6 - h / 2 - 0.08, -0.3, W + 0.16, h + 0.16, 0.12, Look.metalDark, { bottom: true }); b.sign(c + W / 2, -0.38, c - W / 2, -0.38, 6.6 - h / 2, 6.6 + h / 2, Screen.guide, p); b.det(() => { for (const e of [-0.3, 0.3]) b.box(c + e * W, 6.6 - h / 2 - 0.2, -1, 0.5, 0.1, 0.24, Tube.white, { bottom: true }); }); });
    b.lamp({ x: 0, y: 6, z: -2, color: 0xdfe8ff, intensity: 0.5, radius: 13, halo: 0 });
  });
}

// ================================================================== under and behind the Skyway
function underDeck(b: WorldBuilder, kit: Kit, r: Rng, yard: P2[]): void {
  // night market of scrap: open yard beneath the slip road, reached from the south end of the avenue
  const c = Look.concreteDark; void yard;
  for (const [x, z, h] of [[-30, 176, 0.3], [-44, 170, -0.4], [-34, 190, 1.2]]) put(b, 'container_small', x, z, h);
  line(b, 'tyre_stack', -24, 154, -48, 154, 1.7, 0); line(b, 'tyre_stack', -62, 166, -62, 186, 2.2, 0); line(b, 'crate', -72, 156, -80, 156, 1.6, 0.1); line(b, 'barrel', -86, 158, -86, 168, 1.5, 0);
  for (const [t, x, z, h] of [['generator', -52, 158, 0.2], ['floodlight', -58, 154, Math.PI], ['floodlight', -108, 160, Math.PI * 0.7], ['floodlight', -24, 196, 0.6], ['noodle_stall', -70, 176, 1.2], ['fruit_stall', -76, 184, 0.7], ['gas_pump', -96, 178, 0], ['gas_pump', -100, 178, 0], ['pipe_stack', -92, 192, 0.7], ['pallet', -66, 160, 0], ['pallet', -46, 186, 0.4], ['crate', -56, 178, 0.4], ['crate', -57.3, 178.6, 0], ['portable_toilet', -116, 170, 1.5], ['neon_sign_post', -21, 153, 1.2], ['sign_arrow', -21, 170, 1.57]] as const) put(b, t, x, z, h);
  kit.serviceWall([-17.8, 149.2], [-124, 149.2], 12, 0.8); for (const [x, z, h] of [[-40, 163, 0], [-78, 170, 1.2], [-104, 186, 2.5], [-50, 192, 3.1]]) put(b, 'lamp', x, z, h);
  for (const [ax, az, cx, cz] of [[-24, 152, -60, 200], [-62, 151, -100, 200], [-100, 151, -124, 186]]) kit.cable({ x: ax, y: 7, z: az }, { x: cx, y: 6.4, z: cz }, 1.6, { lanterns: 8, hues: ['warm', 'sodium', 'red', 'warm'] });
  kit.billboard(-72, 3.7, 201.2, 0, 8.4, 4.2, Pics.billboards[2]); kit.billboard(-40, 3.7, 201.9, 0, 8.4, 4.2, Pics.billboards[6]); kit.letters('SCRAP MARKET', -101, 4.2, 200.6, 0, 2, Tube.amber); // all below the deck, or they would hide the view from up there
  for (let i = 0; i < 3; i++) { put(b, 'table_umbrella', -66 - i * 4.6, 180 + (i % 2) * 4, i); put(b, 'cafe_chair', -64.4 - i * 4.6, 180.6 + (i % 2) * 4, i * 2); } line(b, 'glass_panel', -86, 174, -86, 188, 2.8, Math.PI / 2); for (const [x, z] of [[-110, 178], [-111.6, 178.4], [-110.8, 179.9], [-34, 158], [-35.4, 158.6]]) put(b, 'crate', x, z, x);
  // yard walls and low sheds that close the back
  const wall = (ax: number, az: number, bx: number, bz: number, h = 3.4) => { const l = Math.hypot(bx - ax, bz - az); b.at((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(ax - bx, az - bz), () => { b.box(0, 0, 0, 0.5, h, l, Look.brickDark, { aoBase: 0.4, solid: 'wall' }); b.box(0, h, 0, 0.7, 0.2, l, c); }); };
  wall(-127, 150, -127, 196); wall(-127, 201, -18, 203); wall(-18, 203, -18, 171);
  for (const [x, z, w, d, h, k] of [[60, 178, 60, 26, 7, 2], [120, 176, 44, 30, 8, 2], [-170, 190, 30, 40, 9, 1], [190, 186, 50, 50, 10, 3], [-215, 150, 40, 40, 12, 1]] as const) kit.tower(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2), { skin: 'warehouse', h: h + 5, fronts: [k], ground: 'plain', roof: 'plant', col: r.pick([0x6a4a48, 0x4c566e, 0x7a5a4c]), col2: 0x3f7a78, lit: 0.6 });
  // light under the motorway
  for (let x = -230; x < 240; x += 26) { if (Math.abs(x) < 6) continue; b.box(x, DECK_Y - 1.75, 221, 0.4, 0.16, 5, x % 52 ? Tube.sodium : Tube.cyan, { bottom: true }); b.lamp({ x, y: 6, z: 221, color: x % 52 ? Neon.sodium : Neon.cyan, intensity: 0.9, radius: 17, halo: 0 }); }
}

// ================================================================== the far side of the outer streets
function frontages(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): void {
  const roadLine = (id: string): V3[] => { const out: V3[] = []; for (const s of g.segments) if (s.road === id) out.push(...(out.length ? s.full.slice(1) : s.full)); return out; };
  /** Piece of a road's building line between two z (or x) values, running from `from` to `to`. */
  const piece = (id: string, off: number, axis: 0 | 1, from: number, to: number): P2[] => {
    const l = offsetLine(roadLine(id), off).map((p) => [p.x, p.z] as P2), at = (v: number): P2 => { for (let i = 0; i + 1 < l.length; i++) { const a = l[i][axis], c = l[i + 1][axis]; if ((a - v) * (c - v) <= 0 && a !== c) { const t = (v - a) / (c - a); return [l[i][0] + (l[i + 1][0] - l[i][0]) * t, l[i][1] + (l[i + 1][1] - l[i][1]) * t]; } } return Math.abs(l[0][axis] - v) < Math.abs(l[l.length - 1][axis] - v) ? l[0] : l[l.length - 1]; };
    const lo = Math.min(from, to), hi = Math.max(from, to), mid = l.filter((p) => p[axis] > lo + 1 && p[axis] < hi - 1).sort((p, q) => (p[axis] - q[axis]) * Math.sign(to - from)); return [at(from), ...mid, at(to)];
  };
  const mixTall = ['glass', 'office', 'deco', 'ribbon', 'brick', 'flats'] as const, K = [...mixTall];
  // west side of Tanner, seen from the street with south on the left
  kit.row(piece('tanner', 15.4, 1, 104, 32), 22, { hMin: 14, hMax: 58, kinds: K, endSide: true }); kit.row(piece('tanner', 15.4, 1, -5, -92), 22, { hMin: 16, hMax: 74, kinds: K, startSide: true });
  kit.row([[-157.4, 150], [-157.4, 104]], 24, { hMin: 14, hMax: 26, kinds: ['brick', 'flats'] });
  // corner towers
  kit.tower([[-187, -92.5], [-164.4, -92.5], [-164.4, -145], [-187, -145]], { skin: 'glass', h: 92, fronts: [1], neon: 'violet', edges: true, crown: 'lantern', podium: 3, setbacks: 1 });
  kit.tower([[-164.2, -121.6], [-135, -121.9], [-135, -146], [-164.2, -146]], { skin: 'office', h: 46, fronts: [0], neon: 'cyan', bands: 4 });
  kit.tower([[160, -100], [184, -100], [184, -150], [160, -150]], { skin: 'deco', h: 78, fronts: [3], neon: 'magenta', edges: true, crown: 'steps', podium: 3, setbacks: 1 });
  // north side of Halogen
  kit.row(piece('halogen', -15.4, 0, -134.8, -17.6), 22, { hMin: 18, hMax: 84, kinds: K, endSide: true }); kit.row(piece('halogen', -15.4, 0, 17.6, 159.8), 22, { hMin: 18, hMax: 76, kinds: K, startSide: true });
  // east side of Beacon
  kit.row(piece('beacon', -15.4, 1, -100, -23), 22, { hMin: 16, hMax: 70, kinds: K, endSide: true }); kit.row(piece('beacon', -15.4, 1, 8, 87), 22, { hMin: 16, hMax: 64, kinds: K, startSide: true, endSide: true });
  // south side of Canal, lower so the Skyway shows above it
  kit.row(piece('canal', 15.4, 0, 158, 17.6), 22, { hMin: 11, hMax: 26, kinds: ['brick', 'flats', 'office', 'brick'], endSide: true }); kit.row(piece('canal', 15.4, 0, -17.6, -125), 22, { hMin: 11, hMax: 24, kinds: ['brick', 'office', 'flats', 'brick'], startSide: true, flatBack: true });
  // avenue south end, east side; west side is the yard gate
  kit.row([[17.6, 149], [17.6, 208]], 20, { hMin: 11, hMax: 16, kinds: ['brick', 'flats'] });
  // side walls of the short streets
  kit.row([[-248, 0.5], [-184, -2]], 20, { hMin: 18, hMax: 50, kinds: K }); kit.row([[-184, 34], [-248, 37]], 20, { hMin: 16, hMax: 44, kinds: K });
  kit.row([[182, -26.5], [252, -29]], 20, { hMin: 18, hMax: 56, kinds: K }); kit.row([[252, 3], [182, 7]], 20, { hMin: 18, hMax: 50, kinds: K });
  kit.row([[182, 86], [252, 82]], 18, { hMin: 14, hMax: 36, kinds: K }); kit.row([[252, 113], [160, 119.5]], 22, { hMin: 12, hMax: 30, kinds: ['brick', 'office', 'flats'] });
  void r;
}

// ================================================================== how the streets end
function streetEnds(b: WorldBuilder, kit: Kit, r: Rng): void {
  // north: the avenue dives into a tunnel under the Northgate tower
  tunnel(b, kit, 0, -168, 0, 12, 'NORTHGATE'); tower2(b, kit);
  // south-east: Canal Row runs into a second tunnel
  tunnel(b, kit, 226, 97.2, -Math.PI / 2 + 0.07, 10, 'HARBOUR');
  // west: barricades and tape, the street goes on into the haze
  // (open: Lumen Street runs on to the Wreckline, see links())
  // east: roadworks
  // the works moved to the shoulder when the road opened
  for (const [t, x, z, h] of [['generator', 204, -24.6, 0.4], ['barrel', 199, -24.4, 0], ['barrel', 200.3, -24.8, 0], ['floodlight', 206, -24.8, 1.9]] as const) put(b, t, x, z, h);
  // south: works under the motorway
  barricade(b, 0, 194, 0, 12, 'BRIDGE OUT', kit); for (const [t, x, z, h] of [['floodlight', 10, 191, 0.4], ['generator', -9, 191, 0.2], ['pipe_stack', -6, 197, 1.2], ['container_small', 6, 199, 0.4]] as const) put(b, t, x, z, h);
}
function tower2(b: WorldBuilder, kit: Kit): void {
  kit.tower(rect(-31, -238, 31, -180.4), { skin: 'ribbon', h: 34, fronts: [], ground: 'plain', neon: 'cyan', roof: 'none', solid: false, bands: 3, col: 0x34406c, col2: 0x6a7cc0 });
  kit.tower(roundCorners(rect(-21, -228, 21, -190), 5, 2), { skin: 'glass', h: 158, fronts: [], ground: 'plain', neon: 'cyan', edges: true, setbacks: 3, crown: 'spire', roof: 'none', solid: false, lit: 0.55, col: 0x2a4688, col2: 0x5c90e0 });
  for (const s of [-1, 1]) kit.billboard(s * 22, 13, -180, Math.PI, 14, 15, Pics.billboards[s > 0 ? 2 : 3], { power: 0.34 });
}
/** Lumen Street outside the blocks: open road with lamps up to the ring. */
function links(b: WorldBuilder, map: LaneGraph): void {
  for (const s of map.segments) {
    if (s.road !== 'lumen') continue; const west = s.pts[0].x < -260, east = s.pts[s.pts.length - 1].x > 260; if (!west && !east) continue; const L = lengthOf(s.pts); let edge = 0; for (let q = 0; q < L; q += 1) { const x = along(s.pts, q).p.x; if (west ? x < -216 : x < 221) edge = q; }
    const pts = section(s.pts, west ? 0 : edge, west ? edge : L, 7); countryRoad(b, pts, s.halfWidth, { posts: 16 }); for (const side of [1, -1] as const) for (let q = side > 0 ? 14 : 28; q < lengthOf(pts) - 6; q += 30) { const c = spot(pts, q, side * (s.halfWidth + 1.3)); put(b, 'lamp', c.x, c.z, c.h + (side * Math.PI) / 2); }
  }
}
/** Portal, ten bays of lit tiles, then a wall of barriers. `heading` points into the tunnel. */
function tunnel(b: WorldBuilder, kit: Kit, x: number, z: number, heading: number, hw: number, name: string): void {
  b.at(x, 0, z, heading, () => {
    const W = hw + 1.2, H = 6.4, D = 42, t = Look.tile, arch = (y: number) => W * (1 - Math.max(0, (y - 4) / (H - 4)) ** 2 * 0.28);
    // portal face with a stepped frame
    for (const s of [-1, 1]) b.box(s * (W + 2.6), 0, -1, 5.2, H + 3.6, 3, Look.concrete, { bevel: 0.25, solid: 'wall', aoBase: 0.5 }); b.box(0, H, -1, W * 2 + 0.4, 3.6, 3, Look.concrete, { bevel: 0.25, bottom: true, solid: 'wall' });
    b.tube([{ x: -W, y: 0.2, z: 0.6 }, { x: -W, y: H - 1, z: 0.6 }, { x: -W + 1.4, y: H + 0.12, z: 0.6 }, { x: W - 1.4, y: H + 0.12, z: 0.6 }, { x: W, y: H - 1, z: 0.6 }, { x: W, y: 0.2, z: 0.6 }], 0.2, Tube.sodium); kit.letters(name, 0, H + 0.8, 0.72, Math.PI, 1.9, Tube.cyan); b.lamp({ x: 0, y: 6, z: 3, color: Neon.sodium, intensity: 1.8, radius: 20, halo: 0 }); b.lamp({ x: 0, y: 8.4, z: 1.2, color: Neon.cyan, intensity: 0.8, radius: 16, halo: 0 });
    // inside
    const prof: [number, number][] = [[W, 0], [W, 2.2], [W, 4], [arch(5.4), 5.4], [arch(H) * 0.86, H]];
    for (let k = 0; k < 4; k++) { const z0 = -k * (D / 4) - 1, z1 = -(k + 1) * (D / 4) - 1; for (let i = 0; i + 1 < prof.length; i++) for (const s of [-1, 1]) { const [xa, ya] = prof[i], [xb, yb] = prof[i + 1], q = [{ x: s * xa, y: ya, z: z0 }, { x: s * xa, y: ya, z: z1 }, { x: s * xb, y: yb, z: z1 }, { x: s * xb, y: yb, z: z0 }], m = i === 0 ? withMat(t, { col: 0x6a5a48 }) : t; s > 0 ? b.quad(q[1], q[0], q[3], q[2], m, 0, ya / 4, D / 16, yb / 4, 0.7, 1) : b.quad(q[0], q[1], q[2], q[3], m, 0, ya / 4, D / 16, yb / 4, 0.7, 1); } const c = prof[4][0]; b.quad({ x: c, y: H, z: z0 }, { x: -c, y: H, z: z0 }, { x: -c, y: H, z: z1 }, { x: c, y: H, z: z1 }, withMat(Look.concreteDark, {}), 0, 0, 4, 2, 0.6, 0.6); for (const s of [-1, 1]) { b.box(s * hw * 0.55, H - 0.3, (z0 + z1) / 2, 0.5, 0.16, 5, Tube.sodium, { bottom: true, skipTop: true }); b.lamp({ x: s * hw * 0.55, y: 5.6, z: (z0 + z1) / 2, color: Neon.sodium, intensity: 1.1, radius: 14, halo: k < 2 ? 2 : 0 }); } }
    ribbon(b, [{ x: 0, y: 0.004, z: 0 }, { x: 0, y: 0.004, z: -D * 0.5 }, { x: 0, y: 0.004, z: -D - 1 }], W, Look.asphalt);
    b.wall(-W, -D - 1, W, -D - 1, 0, H, mat(0x120c18)); for (const s of [-1, 1]) b.solid(s * (W + 0.5), 3, -D / 2, 0.5, 3, D / 2, 'wall');
    // blocked a little way in
    b.box(0, 0, -13, W * 2, 1.1, 0.9, Look.barrier, { bevel: 0.15 }); b.solid(0, 4, -13, W, 4, 0.6, 'wall'); b.box(0, 1.1, -13, W * 1.7, 0.5, 0.2, Look.hazard);
    const n = Math.floor(W / 1.5); for (let i = 0; i < n; i++) put(b, i % 3 === 1 ? 'sign_arrow' : 'barrier', -W + 1.8 + (i * (W * 2 - 3.6)) / (n - 1), -8.6 + (i % 2) * 0.7, Math.PI, { y: 0 }); for (let i = 0; i < 6; i++) put(b, 'cone', -W + 2 + i * 3.4, -4.5 + (i % 2), 0, { y: 0 });
  });
}
/** Concrete blocks, boards, tape and lamps across a road. Traffic comes from the +Z side of `heading`. */
function barricade(b: WorldBuilder, x: number, z: number, heading: number, hw: number, text: string, kit: Kit): void {
  b.at(x, 0, z, heading + (z > 190 ? Math.PI : 0), () => {
    const W = hw + 4.6; b.solid(0, 4, -1, W + 1, 4, 0.7, 'wall'); const n = 5; for (let i = 0; i < n; i++) b.box(-W + (W * 2 * (i + 0.5)) / n, 0, -1, (W * 2) / n - 0.25, 1.05, 0.8, i % 2 ? Look.barrier : Look.hazard, { bevel: 0.14 });
    for (const s of [-1, 0, 1]) b.box(s * W * 0.62, 0, -1.4, 0.26, 6.4, 0.26, Look.metal, {}); b.box(0, 3.2, -1.2, W * 1.5, 2.2, 0.2, mat(0xd8771c, { gloss: 0.3 }), { bottom: true }); kit.letters(text, 0, 3.75, -1.04, Math.PI, Math.min(1.25, (W * 1.36) / (text.length * 0.9)), mat(0x100c14), { thick: 0.17 }); b.beam(-W * 0.75, 5.55, -1.05, W * 0.75, 5.55, -1.05, 0.12, Tube.amber); b.beam(-W * 0.75, 3.1, -1.05, W * 0.75, 3.1, -1.05, 0.12, Tube.amber);
    b.lamp({ x: 0, y: 4, z: 2.5, color: Neon.amber, intensity: 1.4, radius: 17, halo: 0 });
    // tape zig-zag
    b.det(() => { for (let i = 0; i < 6; i++) { const a = -hw + (i * hw) / 3, c = a + hw / 3; b.beam(a, 1.05 + (i % 2) * 0.12, 4.2 + (i % 2) * 1.2, c, 1.05 + ((i + 1) % 2) * 0.12, 4.2 + ((i + 1) % 2) * 1.2, 0.09, i % 2 ? mat(0xffd23c, { kind: 7, glow: 0.12 }) : mat(0x18141c), 0.09); } });
    for (let i = 0; i <= 6; i++) put(b, i % 3 === 0 ? 'barrier' : i % 3 === 1 ? 'barrel' : 'sign_arrow', -hw + (i * hw) / 3, 2 + (i % 2) * 0.8, Math.PI, { y: 0 }); for (let i = 0; i < 7; i++) put(b, 'cone', -hw + 1 + i * ((hw * 2 - 2) / 6), 6 + (i % 2) * 1.2, 0, { y: 0 });
  });
}
/** Scenery road past a barricade, with lamps that shrink into the haze. */

// ================================================================== lamps, signs and small things along every kerb
function streetFurniture(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): void {
  for (const s of g.segments) {
    const ave = s.road === 'meridian', L = lengthOf(s.pts), stub = L < 60;
    for (const side of [1, -1] as const) {
      curbside(s, side, ave ? 27 : 29, 1.05, (x, z, h) => { if (b.isClear(x, z, 1.5)) put(b, 'lamp', x, z, h); }, side > 0 ? 8 : 21, 3);
      // small things between the lamps, in loose groups so there is always something at the kerb
      let k = r.int(0, 5); curbside(s, side, 5.1, 1.15, (x, z, h, q) => {
        k++; if (!b.isClear(x, z, 1) || r.chance(0.2)) return; const w = k % 12, near = q < 14 || q > L - 14;
        if (near) { put(b, 'bollard', x, z, h); return; } if (stub && r.chance(0.4)) return;
        if (w < 3) put(b, 'parking_meter', x, z, h); else if (w === 3) put(b, 'hydrant', x, z, h); else if (w === 4) put(b, 'bin', x, z, h); else if (w === 5) { put(b, 'newsbox', x, z, h); const a = b.world(x, 0, z); void a; } else if (w === 6) put(b, 'mailbox', x, z, h); else if (w === 7) put(b, ave ? 'tree' : 'planter', x, z, h + (ave ? 0 : 0)); else if (w === 8) put(b, 'parking_meter', x, z, h); else if (w === 9) put(b, 'bench', x, z, h); else if (w === 10) put(b, r.chance(0.5) ? 'phonebox' : 'vending_machine', x, z, h); else put(b, ave ? 'tree' : 'bin', x, z, h);
      }, 4.5, 3);
      // against the walls
      if (!stub) curbside(s, side, 34, 4.1, (x, z, h) => { if (b.isClear(x, z, 3)) { const t = r.pick(['vending_machine', 'crate', 'neon_sign_post', 'bin', 'planter'] as const); put(b, t, x, z, h); if (t === 'crate') put(b, 'crate', x + 1.4 * Math.cos(h), z - 1.4 * Math.sin(h), h + 0.3); } }, 15, 12);
    }
  }
  // traffic lights at every signalled arm, on the right-hand kerb facing the drivers
  for (const j of g.junctions) if (j.signal >= 0) for (const a of j.arms) {
    if (!a.lanesIn.length) continue; const rx = a.left.x - a.pos.x, rz = a.left.z - a.pos.z, l = Math.hypot(rx, rz), x = a.left.x + (rx / l) * 0.9 - a.dir.x * 0.2, z = a.left.z + (rz / l) * 0.9 - a.dir.z * 0.2; // left looking out = right driving in
    if (b.isClear(x, z)) put(b, 'trafficlight', x, z, Math.atan2(-a.dir.x, -a.dir.z));
  }
  // bus shelters and bigger street pieces
  for (const [t, x, z, h] of [['bus_shelter', 15.2, 80, Math.PI / 2], ['bus_shelter', -15.2, 34, -Math.PI / 2], ['bus_shelter', -84, 15.6, 0], ['kiosk', 15.5, 92, Math.PI / 2], ['phonebox', -14.6, 88, -Math.PI / 2], ['billboard_small', 14.6, -52, 0], ['billboard_small', -140.4, -30, -Math.PI / 2], ['fruit_stall', 72, 125, Math.PI], ['noodle_stall', -60, -118.4, Math.PI], ['noodle_stall', -127.6, 44, Math.PI / 2], ['fruit_stall', 131, 74, Math.PI * 1.5], ['neon_sign_post', 15.2, 18, 0.8], ['neon_sign_post', -14.6, -92, 0]] as const) if (b.isClear(x, z)) put(b, t, x, z, h);
  // gantry sign over the avenue
  gantry(b, kit, 0, 40, 27.6, 0, Math.PI, [Pics.guide.redrock, Pics.guide.candy]); gantry(b, kit, 0, -86, 27.6, 0, 0, [Pics.guide.rustwater, Pics.guide.candy]);
  // cables and lights across the streets
  for (const [x, z0, z1, y, k] of [[-40, -14, 18, 13, 7], [70, -17, 12, 9, 6], [-100, -5, 23, 12, 7]] as const) kit.cable({ x, y, z: z0 }, { x: x + 4, y: y + 1, z: z1 }, 1.4, { lanterns: k, hues: ['cyan', 'magenta', 'violet'] });
  for (const z of [66, 32, -26, -70]) kit.cable({ x: -17.5, y: 15, z }, { x: 17.5, y: 15.5, z: z + 3 }, 1.4, { lanterns: 0, w: 0.07 });
  // glazed footbridge over Lumen Street, west of the plaza
  footbridge(b, kit, -118);
}
function footbridge(b: WorldBuilder, kit: Kit, x: number): void {
  b.at(x, 0, 9, 0, () => { const z0 = -30, z1 = 18, m = Look.metalDark, l = z1 - z0, c = (z0 + z1) / 2; b.box(0, 7.6, c, 4.2, 0.5, l, m, { bottom: true }); b.box(0, 11, c, 4.4, 0.35, l, m, { bottom: true }); b.solid(0, 9.4, c, 2.1, 1.9, l / 2, 'wall');
    for (const s of [-1, 1]) { const u = Skin.ribbon(0x3a5a8c, 0x8cb4e8, 1, 77), A = { x: s * 2, y: 8.1, z: s > 0 ? z1 : z0 }, B2 = { x: s * 2, y: 8.1, z: s > 0 ? z0 : z1 }; b.quad(A, B2, { ...B2, y: 11 }, { ...A, y: 11 }, u, 0, 0.11, l / 12, 0.25); b.beam(s * 2.25, 7.7, z0, s * 2.25, 7.7, z1, 0.16, Tube.magenta); b.beam(s * 2.3, 11.2, z0, s * 2.3, 11.2, z1, 0.14, Tube.cyan); }
    b.lamp({ x: 0, y: 7.4, z: c, color: Neon.magenta, intensity: 0.9, radius: 14, halo: 0 }); }); void kit;
}

/** The line a good driver takes, dressed with things that break. Nothing solid, never in the middle of the road. */
function racingLine(b: WorldBuilder, r: Rng): void {
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h, { y: b.groundY(x, z) });
  // 0 to 2 seconds: cones, then the noodle stall, on the hard shoulder right in front of the start
  for (let i = 0; i < 9; i++) T('cone', 10.6 - i * 0.3, 158 - i * 2.6); T('sign_arrow', 10.4, 161, Math.PI); T('noodle_stall', 9.2, 131.5, Math.PI); T('crate', 10.8, 134.4, 0.3); T('table_umbrella', 10, 126.8); T('cafe_chair', 8.6, 126.2, 1); T('cafe_chair', 10.8, 128.4, 4);
  // corner cuts: bollards and boards on the inside of each bend of the street grid
  for (const [x, z, h] of [[-15.5, 98, 0.8], [15.5, 97.5, -0.8], [15.8, -13.8, -2.3], [15.6, 14, -0.8], [-15.6, 14.6, 0.8], [-15.6, -97, 2.3], [15.6, -97, -2.3], [-129, 22, -0.8], [130.6, 10, 0.8], [131.5, 92, 0.8], [130, -103, 2.3], [-134, -92, -2.3]]) if (b.isClear(x, z)) { for (const k of [-1, 0, 1]) T(k ? 'barrier' : 'sign_arrow', x + Math.cos(h) * k * 2.3, z - Math.sin(h) * k * 2.3, h); }
  // hard shoulders along the avenue: roadworks, deliveries, a second stall
  for (let i = 0; i < 6; i++) { T('cone', 10.2 - (i % 2) * 0.5, 66 - i * 3); T('cone', -10.2 + (i % 2) * 0.5, -28 - i * 3); } T('barrier', 10.2, 45.5, 0); T('crate', 10.4, 30, 0.3); T('crate', 10, 31.6, 0.1); T('crate', 10.6, 33.2, 0.6); T('pallet', 10.2, 35.4, 0.2); T('fruit_stall', -10, 78, -Math.PI / 2); T('barrel', 10.4, -72, 0); T('barrel', 10.2, -74, 0); T('barrel', 10.5, -76, 0); T('barrier', 10.2, -80, 0);
  // Lumen Street
  for (let i = 0; i < 5; i++) { T('cone', 40 + i * 3, 7.9 - i * 0.1); T('cone', -44 - i * 3, -5.2); } T('crate', -70, 14, 0.4); T('crate', -71.6, 14.2, 0.1); T('barrel', 112, -13.2, 0); T('barrel', 114, -13.2, 0);
  // Canal, Halogen, Tanner, Beacon: groups at the kerb every few seconds
  for (const [x, z, k] of [[-40, 102.4, 0], [40, 102.2, 1], [-98, 119.6, 2], [100, 116.6, 0], [-60, -100.6, 1], [48, -121.8, 2], [104, -106.8, 0], [-112, -116.6, 1]] as const) { const S = [['crate', 'crate', 'pallet'], ['cone', 'cone', 'barrier'], ['barrel', 'barrel', 'tyre_stack']][k]; S.forEach((t, i) => T(t, x + i * 1.9, z, r.range(-0.4, 0.4))); }
  for (const [x, z, k] of [[-162.6, -40, 0], [-145.9, -66, 1], [-133.6, 80, 2], [-150.4, 60, 0], [134.8, -80, 1], [153, -60, 2], [141, 78, 0], [161, 50, 1]] as const) { const S = [['crate', 'crate', 'pallet'], ['cone', 'cone', 'barrier'], ['barrel', 'barrel', 'tyre_stack']][k]; S.forEach((t, i) => T(t, x, z + i * 1.9, r.range(-0.4, 0.4) + Math.PI / 2)); }
}
/** Invisible fence around everything, far above any jump. */
function walls(b: WorldBuilder): void {
  const { minX, maxX, minZ, maxZ } = AREA, H = 40, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, w = (maxX - minX) / 2, d = (maxZ - minZ) / 2;
  b.solid(cx, H, minZ - 2, w + 4, H, 2, 'wall'); b.solid(cx, H, maxZ + 2, w + 4, H, 2, 'wall'); for (const [x, z] of [[minX - 2, 26], [maxX + 2, -13.6]]) for (const [a, c] of [[minZ - 4, z - 17], [z + 17, maxZ + 4]]) b.solid(x, H, (a + c) / 2, 2, H, (c - a) / 2, 'wall'); void cz; void d; // gaps where Lumen Street leaves
}
void inset; void triangulate;
