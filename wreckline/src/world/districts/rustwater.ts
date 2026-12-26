/** RUSTWATER, the docks. Layout and roads: rustwater-layout.ts. Moving things: ../setpieces/rustwater.ts. Races, crash sites, finds: rustwater-data.ts. */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { inPoly, mat, rect, type Mat, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { curbside } from '../roads';
import type { Terrain } from '../terrain';
import '../propdefs-rustwater';
import '../setpieces/rustwater';
import { line, put } from './furniture';
import { Kit } from './kit';
import { AREA, bays, canalPoly, DOCK, dockPoly, FLOOR, QX, rustwaterGraph, rustwaterSkyways, SHEDS, SHIP, STS, SX, Y } from './rustwater-layout';
import { BILLBOARDS, FUSES, rustwaterData } from './rustwater-data';
import { buildGround, RW, type Own } from './rustwater-ground';
import { Look, Pics, Screen, type AtlasRect } from './looks';
import { boxShip, freighter, market, maze, quayside, railYard, rowsOfBoxes, stsLamps, warehouses } from './rustwater-port';
import { quayLife } from './rustwater-quay';
import { breakers, bridgeFrame, depot, dryDockYard, flareStack, harbour, saltWorks } from './rustwater-south';
import { slat, stripes } from './rustwater-kit';
import { calm } from './rustwater-light';
import { streetside } from './rustwater-street';
import type { DistrictModule } from './index';
import { guideRow } from './guide';

/** Driveways, jump lines, alley mouths: x, z, width along x, depth along z. No lamps and no street furniture here. */
const CLEAR: [number, number, number, number][] = [
  [QX, 114, 20, 16], [QX, 286, 20, 16], [SX, 114, 22, 16], [SX, 286, 22, 16], ...SHEDS.flatMap((s): [number, number, number, number][] => [[-689, s.z, 12, 17], [-560, s.z, 22, 17]]),
  [-858, -151, 10, 14], [-858, -105, 10, 14], [-858, -59, 10, 14], [-711, -151, 10, 14], [-711, -105, 10, 14], [-711, -59, 10, 14], [-711, -130, 10, 12], [-689, 50, 12, 18], [-560, 50, 14, 18],
  [-857, 348.5, 14, 18], [-711, 348.5, 8, 19], [-689, 348.5, 8, 19], [-560, 350, 14, 18], [-689, 396, 8, 18], [-757, 451, 18, 10], [-757, 640, 18, 10], [-757, 660, 18, 10], [-676, 451, 28, 10], [-689, 466, 8, 26], [-689, 540, 8, 18],
  ...[...STS.z, STS.live].map((z): [number, number, number, number] => [-859, z, 6, 22]), ...[...STS.z, STS.live].map((z): [number, number, number, number] => [-885, z, 6, 22]),
];

export const rustwater: DistrictModule = {
  id: 'rustwater', name: 'Rustwater', area: AREA, graph: rustwaterGraph, skyways: rustwaterSkyways, data: rustwaterData,
  land(t: Terrain): void {
    t.floor(FLOOR, Y); t.dry(dockPoly); t.road('coldstorage', { raised: false }); t.road('riverroad', { raised: false }); t.shape((x, z, y) => { const e = Math.min(x + 616, -448 - x, z - 700); return e <= 0 ? y : Math.min(y, 1 - 7 * Math.min(1, e / 10)); }, { minX: -616, maxX: -448, minZ: 700, maxZ: 900 }); // the fishing harbour
  },
  build(b: WorldBuilder, g: LaneGraph, r: Rng): { steam: V3[] } {
    const kit = new Kit(b, r); for (const [x, z, w, d] of CLEAR) b.clearZone(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2)); for (const p of bays) b.clearZone(p);
    const lamps = b.lamps.length, own = buildGround(b, g, r);
    maze(b, kit, r); warehouses(b, kit, r); railYard(b, r); market(b, kit); freighter(b, kit); boxShip(b, kit); quayside(b, r); rowsOfBoxes(b); quayLife(b);
    bridgeFrame(b, kit); dryDockYard(b, kit, r); breakers(b, kit, r); depot(b, kit); saltWorks(b, kit, r); harbour(b, kit, r); flareStack(b); overhead(b, kit, own); { const q = streetside(b, kit, own, g, r); if (q.skipped.length) console.warn(`rustwater: no room for ${q.skipped.join('; ')}`); } kerbside(b, own, r);
    for (const [x, z] of FUSES) for (const k of [-0.45, 0.45]) put(b, 'barrel', x + k * 0.3, z + k);
    for (const c of BILLBOARDS) put(b, 'billboard_small', c.pos.x, c.pos.z, c.heading ?? 0, { y: c.pos.y }); line(b, 'fence_chain', -712.5, -131, -712.5, -125, 3.1, Math.PI / 2); line(b, 'fence_chain', -598, 638.4, -586, 638.4, 3.1, Math.PI);
    closeSlots(b, g);
    if (!b.spawns.start) b.spawn('start', QX + 4, 60, 0); // only when we are built alone
    b.spawn('rustwater', QX + 4, 60, 0); b.spawn('rw_bridge', QX + 2, 40, Math.PI); b.spawn('rw_quay', QX, 420, 0); b.spawn('rw_market', -684, 50, -Math.PI / 2); b.spawn('rw_dock', DOCK.x0 - 22, 349, -Math.PI / 2); b.spawn('rw_depot', -800, 444, -Math.PI / 2);
    b.anchor('rwbridge', QX, 200, 0, 68, 12); b.anchor('rwgantry', STS.x, STS.live, -Math.PI / 2, 40, 12); b.anchor('rwdepot', -640, 505, 0, 40, 40); stsLamps(b, STS.live);
    calm(b, lamps, { minX: -900, maxX: -418, minZ: -330, maxZ: 822 }, (x, z) => (inPoly(canalPoly, x, z) ? x > SHIP.hold0 && x < SHIP.hold1 && z > SHIP.z0 && z < SHIP.z1 : !bays.some((p) => inPoly(p, x, z)))); // last: no place so bright that a red car is not red
    return { steam: kit.steam };
  },
};
/**
 * A leg one car's width from the next leg or from a stack of boxes is a trap: you drive in and never come out. Every such slot beside a road
 * gets a concrete block across it, so you slide along instead. What is left open is wider than five metres.
 */
function closeSlots(b: WorldBuilder, g: LaneGraph): void {
  interface Foot { x: number; z: number; r: number; thin: boolean; p: [number, number][]; hx: number; hz: number }
  const foot: Foot[] = []; for (const d of b.colliderDefs) { if (d.t !== 'box' || d.x > -440 || d.x < AREA.minX || d.z < AREA.minZ || d.z > AREA.maxZ || d.hy < 0.45) continue; const y = b.groundY(d.x, d.z); if (d.y + d.hy < y + 0.8 || d.y - d.hy > y + 1.2) continue; const h = 2 * Math.atan2(d.q[1], d.q[3]), c = Math.cos(h), s = Math.sin(h); foot.push({ x: d.x, z: d.z, r: Math.hypot(d.hx, d.hz), hx: d.hx, hz: d.hz, thin: Math.max(d.hx, d.hz) < 1.3, p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]): [number, number] => { const x = i * d.hx, z = k * d.hz; return [d.x + x * c + z * s, d.z - x * s + z * c]; }) }); }
  const near = (q: readonly [number, number], f: Foot): [number, number] => { let best: [number, number] = f.p[0], e = 1e9; for (let i = 0; i < 4; i++) { const a = f.p[i], c = f.p[(i + 1) % 4], x = c[0] - a[0], z = c[1] - a[1], t = Math.min(1, Math.max(0, ((q[0] - a[0]) * x + (q[1] - a[1]) * z) / (x * x + z * z || 1))), k: [number, number] = [a[0] + x * t, a[1] + z * t], l = Math.hypot(k[0] - q[0], k[1] - q[1]); if (l < e) { e = l; best = k; } } return best; };
  for (let i = 0; i < foot.length; i++) for (let j = 0; j < foot.length; j++) {
    const a = foot[i], c = foot[j]; if (i === j || !a.thin || (c.thin && j < i) || Math.hypot(a.x - c.x, a.z - c.z) > a.r + c.r + 4.6) continue;
    const q = near([a.x, a.z], c), p = near(q, a), l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1 || l > 4.6) continue; const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, y = b.groundY(x, z);
    const n = g.nearestLane({ x, y, z }, 30, undefined, true); if (!n || n.dist > 20) continue; const seg = n.lane.segment >= 0 ? g.segments[n.lane.segment] : null; let off = 1e9; if (seg) for (let k = 0; k + 1 < seg.pts.length; k++) { const u = seg.pts[k], v = seg.pts[k + 1], dx = v.x - u.x, dz = v.z - u.z, t = Math.min(1, Math.max(0, ((x - u.x) * dx + (z - u.z) * dz) / (dx * dx + dz * dz || 1))); off = Math.min(off, Math.hypot(u.x + dx * t - x, u.z + dz * t - z)); }
    if (off < (seg?.halfWidth ?? 0) + 1 || !b.isClear(x, z, 0.5)) continue; // never on a road or in a gateway
    if (foot.some((f, k) => k !== i && k !== j && Math.hypot(near([x, z], f)[0] - x, near([x, z], f)[1] - z) < 0.4)) continue;
    b.at(x, y, z, Math.atan2(-(q[0] - p[0]), -(q[1] - p[1])), () => { const E = (l + 0.1) / 2, P = (x0: number, y0: number, x1: number, y1: number, m: Mat, a: number, c: number): void => b.quad({ x: x0, y: y0, z: x0 > 0 ? E : -E }, { x: x0, y: y0, z: x0 > 0 ? -E : E }, { x: x1, y: y1, z: x0 > 0 ? -E : E }, { x: x1, y: y1, z: x0 > 0 ? E : -E }, m, 0, y0 / 4, l / 4, y1 / 4 + 0.05, a, c); for (const s of [-1, 1]) { P(s * 0.31, 0, s * 0.17, 0.36, RW.quay, 0.4, 0.9); P(s * 0.17, 0.36, s * 0.13, 1, RW.quay, 0.9, 1); b.det(() => stripes(b, s * 0.172, s * E, s * 0.172, -s * E, 0.5, 0.84, { size: 1 })); b.at(0, 0, 0, s > 0 ? Math.PI : 0, () => { b.quad({ x: 0.27, y: 0, z: -E }, { x: -0.27, y: 0, z: -E }, { x: -0.13, y: 1, z: -E }, { x: 0.13, y: 1, z: -E }, RW.quay, 0, 0, 0.15, 0.25, 0.4, 0.9); }); } b.quad({ x: -0.13, y: 1, z: E }, { x: 0.13, y: 1, z: E }, { x: 0.13, y: 1, z: -E }, { x: -0.13, y: 1, z: -E }, RW.quay, 0, 0, 0.1, l / 4); b.solid(0, 0.6, 0, 0.3, 0.9, l / 2, 'wall'); });
  }
}
const ZINC = mat(0x858b8e, { gloss: 0.42 });
/** Lights at the crossings, guide signs over the roads, big adverts on roofs: what a driver looks for from far away. */
function overhead(b: WorldBuilder, kit: Kit, own: Own): void {
  for (const j of own.junctions) if (j.signal >= 0) for (const a of j.arms) { if (!a.lanesIn.length) continue; const rx = a.left.x - a.pos.x, rz = a.left.z - a.pos.z, l = Math.hypot(rx, rz); put(b, 'trafficlight', a.left.x + (rx / l) * 1.1, a.left.z + (rz / l) * 1.1, Math.atan2(-a.dir.x, -a.dir.z)); } // left looking out = right driving in
  const sign = (x: number, z: number, heading: number, w: number, names: readonly string[]) => b.at(x, Y, z, heading, () => {
    for (const s of [-1, 1]) { b.box((s * w) / 2, 0, 0, 0.4, 7.75, 0.4, ZINC, { aoBase: 0.6 }); b.solid((s * w) / 2, 3.8, 0, 0.275, 3.8, 0.275, 'wall'); b.box((s * w) / 2, 0, 0, 0.8, 0.5, 0.8, RW.quay, { aoBase: 0.5 }); } b.whole(() => { for (const k of [6.45, 7.65]) for (const z of [-0.35, 0.35]) b.beam(-w / 2, k, z, w / 2, k, z, 0.12, ZINC); }); b.det(() => { for (let i = 0; i < 12; i++) for (const s of [-1, 1]) slat(b, -w / 2 + (i * w) / 12, i % 2 ? 6.45 : 7.65, -w / 2 + ((i + 1) * w) / 12, i % 2 ? 7.65 : 6.45, s * 0.36, 0.08, ZINC, s); });
    guideRow(b, kit, x, Y, z, heading, w, names, 7); b.lamp({ x: 0, y: 6.2, z: -2, color: 0xdfe8ff, intensity: 0.5, radius: 13, halo: 0 });
  });
  const E = -Math.PI / 2, W = Math.PI / 2; // heading = the way the sign looks; drivers come from there
  sign(-618, -8, W, 23, ['GLASSHOUSE', 'CANDY']); sign(-760, -206, W, 23, ['REDROCK', 'GLASSHOUSE']); sign(-640, 650, W, 23, ['CANDY']); sign(-618, 441, W, 23, ['GLASSHOUSE', 'CANDY']); sign(-586, 443, E, 23, ['RUSTWATER']); sign(-600, -8, E, 23, ['RUSTWATER']); sign(QX, 421, Math.PI, 27, ['REDROCK', 'GLASSHOUSE']);
  kit.billboard(-630, Y + 14.6, -39, Math.PI, 16, 8, Pics.billboards[6], { legs: 3.4 }); kit.billboard(-816, Y + 13, 394, 0, 15, 7.5, Pics.billboards[1], { legs: 4 }); kit.billboard(-823, Y + 23.5, 631, Math.PI, 18, 9, Pics.billboards[7], { legs: 4.5 }); kit.billboard(-640, Y + 11.6, 333, Math.PI, 13, 6.5, Pics.billboards[4], { legs: 3 }); kit.billboard(-633, Y + 13.4, -178, 0, 15, 7.5, Pics.billboards[2], { legs: 3 });
}
/** Small things in loose groups a car's width beside the asphalt, where a late braker will find them. */
function kerbside(b: WorldBuilder, own: Own, r: Rng): void {
  const sets = [['cone', 'cone', 'cone', 'barrier'], ['barrel', 'barrel', 'tyre_stack'], ['crate', 'crate', 'pallet'], ['sign_arrow'], ['pallet', 'crate', 'bin'], ['tyre_stack', 'tyre_stack', 'cone'], ['barrier', 'barrier'], ['dumpster']];
  let k = 0; for (const s of own.segments) for (const side of [1, -1] as const) curbside(s, side, 150, 2.9, (x, z, h) => { const set = sets[k++ % sets.length]; if (!b.isClear(x, z, 5)) return; set.forEach((t, i) => { const q = (i - (set.length - 1) / 2) * 1.8; put(b, t, x + Math.cos(h) * q, z - Math.sin(h) * q, h + r.range(-0.25, 0.25)); }); }, side > 0 ? 28 : 103, 8);
}
