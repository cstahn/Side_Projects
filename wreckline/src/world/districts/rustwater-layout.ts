/**
 * RUSTWATER, where everything stands. A container port on the west shore: x -900 (black water) to -516 (the Wreckline), z -225 to 700.
 *
 *            bDocksRock
 *   q0 ═══ Cold Storage Road ═ m0 ═════ e0 ══ rNW        node ids are rw_q0 ... north = -Z, three lines run south:
 *   ║  container maze  ║  sheds      ║                    Long Quay x -872, Spreader Street x -700, Customs Lane x -548
 *   q1 ═ Demurrage Drive m1 ════════ e1 ══ rW
 *   ║  rail yard       ║ night market ║
 *   q2 ═ Bilge Street ═ m2 ═════════ e2
 *  [bridge]           [freighter]     ║ (lock)            the ship canal, z 169 to 231, three ways over it:
 *   q3 ═ Ballast Row ══ s3 ═════════ e3                   the stuck lifting bridge, the hold of a freighter, the lock road
 *   ║  dry dock        ║ breakers    ║
 *   q4 ═ Flashpoint Road s4 ════════ e4 ══ rSW
 *   ║  salt works      ║ fuel depot  ║
 *   q5 ═ Haddock Way ══ s5 ═════════ e5 ══ bDocksCoast
 *        south mole       fishing harbour
 *
 * The whole port is one flat concrete platform at y = 1 (map-ring calls it our floor). Quays have no kerbs: drive anywhere.
 */
import type { RoadDef, RoadGraphDef, RoadNodeDef, RoadPoint } from '../lanes';
import type { P2 } from '../builder';
import type { Area } from './index';

/** Quay level and water level. */
export const Y = 1, SEA = -2;
/** The three long north-south lines. */
export const QX = -872, SX = -700, CX = -548;
/** Edge of the west quay. */
export const EDGE = -898;
export const CANAL = { x0: EDGE, x1: -568, z0: 169, z1: 231 } as const;
/** Dry dock: drive lane on the north side, ship on blocks on the south side. */
export const DOCK = { x0: -852, x1: -728, z0: 340, z1: 377, lane: 357, floor: -3.5, in: -818, out: -771, lip: 2 } as const;
export const BRIDGE = { x: QX, hw: 7, foot0: 118, hinge0: 166, hinge1: 234, foot1: 282, deckY: 7, leaf: 20, raised: 0.288, spanY: 31 } as const;
export const SHIP = { x0: -772, x1: -640, z0: 187, z1: 213, deck: 2.6, door0: -709, door1: -691, hold0: -746, hold1: -668, top: 11.5 } as const;
/** Ship-to-shore cranes straddle Long Quay. The last one is the set piece. */
export const STS = { x: -873, half: 20, z: [-128, -82, 34], live: -40 } as const;
export const MAZE = { x0: -846, z0: -192, cw: 12.2, cd: 5.1, cols: 11, rows: 33 } as const;
/** Sheds you can drive through: z of the middle lane, x of the west and the east doors, half depth. */
export const SHEDS = [{ z: -161, x0: -684, x1: -606, hd: 19 }, { z: -108, x0: -684, x1: -582, hd: 19 }, { z: -56, x0: -684, x1: -576, hd: 19 }] as const;

export const AREA: Area = { minX: -1000, maxX: -400, minZ: -330, maxZ: 1000 };
/** Everything we draw and collide ourselves. */
export const FLOOR: P2[] = [[-898, 700], [-420, 700], [-420, 505], [-468, 440], [-500, 330], [-516, 250], [-516, -180], [-560, -225], [-898, -225]];
export const canalPoly: P2[] = [[CANAL.x0 - 4, CANAL.z1], [CANAL.x1, CANAL.z1], [CANAL.x1, CANAL.z0], [CANAL.x0 - 4, CANAL.z0]];
/** Bites out of the west quay: here the black water comes to within three metres of Long Quay, so you see it from the road. */
export const BAY = { x: -887, z: [[76, 110], [330, 455], [582, 640]] } as const;
export const bays: P2[][] = BAY.z.map(([a, c]) => [[EDGE - 4, c], [BAY.x, c], [BAY.x, a], [EDGE - 4, a]]);
export const dockPoly: P2[] = [[DOCK.x0, DOCK.z1], [DOCK.x1, DOCK.z1], [DOCK.x1, DOCK.z0], [DOCK.x0, DOCK.z0]];

/** Height of the bridge approach, s metres from its foot. Ends at slope 0.25. */
export const rampY = (s: number): number => Y + 0.006 + (BRIDGE.deckY - Y - 0.006) * (s / (BRIDGE.hinge0 - BRIDGE.foot0)) ** 2;
/** Tip of a raised bridge leaf: distance from its hinge and height. */
export const LEAF_TIP = { d: BRIDGE.leaf * Math.cos(BRIDGE.raised), y: BRIDGE.deckY + BRIDGE.leaf * Math.sin(BRIDGE.raised) } as const;
/** Points along the dock lane where its slope changes enough to matter. */
export const DOCK_X: readonly number[] = [DOCK.x0, -844, -838, -834, -830, -826, -822, DOCK.in, -794, DOCK.out, -765, -759, -753, -747, -741, DOCK.x1];
/** Dry dock drive lane: down, along, up and out. */
export function dockY(x: number): number {
  const D = DOCK; if (x <= D.x0) return Y; if (x >= D.in && x <= D.out) return D.floor;
  // both ramps: a curve of c metres next to the floor, wide enough that no spring runs out of travel at 200 km/h, then straight at slope k
  const down = x < D.in, s = down ? D.in - x : x - D.out, L = down ? D.in - D.x0 : D.x1 - D.out, H = (down ? Y : D.lip) - D.floor, k = 0.2, c = 2 * (L - H / k);
  return D.floor + (s < c ? (k * s * s) / (2 * c) : k * (s - c / 2));
}

export function rustwaterGraph(): RoadGraphDef {
  const district = 'rustwater' as const, y = Y, n = (id: string, x: number, z: number, o: object = {}) => ({ id, x, z, y, ...o });
  return {
    nodes: [
      n('rw_q0', QX, -205), n('rw_q1', QX, -8), n('rw_q2', QX, 100), n('rw_q3', QX, 300), n('rw_q4', QX, 440, { signal: true }), n('rw_q5', QX, 650),
      n('rw_m0', SX, -208), n('rw_m1', SX, -8, { signal: true }), n('rw_m2', SX, 100), n('rw_s3', SX, 300), n('rw_s4', SX, 440, { signal: true }), n('rw_s5', SX, 650),
      n('rw_e0', -590, -214), n('rw_e1', -557, 0, { signal: true }), n('rw_e2', CX, 100), n('rw_e3', CX, 300), n('rw_e4', CX, 442), n('rw_e5', -520, 652),
      { id: 'rW', x: -480, z: 40, y: 1 }, { id: 'rNW', x: -430, z: -320, y: 8 }, { id: 'rSW', x: -370, z: 390, y: 1 }, { id: 'bDocksCoast', x: -330, z: 640, y: 1 }, { id: 'bDocksRock', x: SX, z: -330, y: 6 },
    ],
    roads: [
      { id: 'longquay_n', name: 'Long Quay', district, path: ['rw_q0', 'rw_q1', 'rw_q2'], lanes: 2, shoulder: 4, speed: 18 },
      { id: 'longquay_s', name: 'Long Quay South', district, path: ['rw_q3', 'rw_q4', 'rw_q5'], lanes: 2, shoulder: 4, speed: 18 },
      { id: 'coldstorage', name: 'Cold Storage Road', district, path: ['rw_q0', 'rw_m0', { x: -645, z: -211, y }, 'rw_e0', { x: -566, z: -229, y: 1.1 }, { x: -536, z: -260, y: 2.9 }, { x: -488, z: -304, y: 6.4 }, 'rNW'], lanes: 2, speed: 16 },
      { id: 'riverroad', name: 'River Road', district, path: ['rw_m0', { x: SX, z: -234, y: 1.1 }, { x: SX, z: -270, y: 2.8 }, 'bDocksRock'], lanes: 2, speed: 16 },
      { id: 'demurrage', name: 'Demurrage Drive', district, path: ['rw_q1', 'rw_m1', 'rw_e1', 'rW'], lanes: 2, speed: 16 },
      { id: 'bilge', name: 'Bilge Street', district, path: ['rw_q2', 'rw_m2', 'rw_e2'], lanes: 1, shoulder: 4, speed: 15 },
      { id: 'spreader', name: 'Spreader Street', district, path: ['rw_m0', 'rw_m1', 'rw_m2'], lanes: 2, speed: 16 },
      { id: 'customs', name: 'Customs Lane', district, path: ['rw_e0', { x: -560, z: -120, y }, 'rw_e1', { x: -549, z: 42, y }, 'rw_e2', 'rw_e3', 'rw_e4'], lanes: 2, speed: 16 },
      { id: 'ballastrow', name: 'Ballast Row', district, path: ['rw_q3', 'rw_s3', 'rw_e3'], lanes: 1, shoulder: 4, speed: 15 },
      { id: 'spreader_s', name: 'Spreader Street South', district, path: ['rw_s3', 'rw_s4', 'rw_s5'], lanes: 2, speed: 16 },
      { id: 'flashpoint', name: 'Flashpoint Road', district, path: ['rw_q4', 'rw_s4', 'rw_e4', { x: -470, z: 446, y }, { x: -414, z: 424, y }, 'rSW'], lanes: 2, speed: 16 },
      { id: 'slipway', name: 'Slipway Lane', district, path: ['rw_e4', { x: -538, z: 548, y }, 'rw_e5'], lanes: 1, shoulder: 3, speed: 14 },
      { id: 'haddock', name: 'Haddock Way', district, path: ['rw_q5', 'rw_s5', 'rw_e5', { x: -420, z: 650, y }, 'bDocksCoast'], lanes: 2, speed: 16 },
    ],
  };
}
/**
 * Ways without traffic. Rivals use them as shortcuts, lost cars are put back on them. A jump is a one-way road that ends at the take-off
 * edge, with a second one-way road where you come down.
 */
export function rustwaterSkyways(): RoadGraphDef {
  const nodes: RoadNodeDef[] = [], roads: RoadDef[] = []; let k = 0;
  const way = (id: string, name: string, pts: RoadPoint[], o: { oneWay?: boolean; w?: number; speed?: number } = {}) => {
    const a = `rwx${k++}`, c = `rwx${k++}`, L = pts.length - 1; nodes.push({ id: a, ...pts[0] }, { id: c, ...pts[L] });
    roads.push({ id, name, district: 'rustwater', path: [a, ...pts.slice(1, L), c], lanes: 1, oneWay: o.oneWay, laneWidth: o.w ?? 5, shoulder: 1, speed: o.speed ?? 20 });
  };
  const B = BRIDGE, x = B.x, up = (north: boolean): RoadPoint[] => { const Z = (d: number) => (north ? B.foot0 + d : B.foot1 - d); return [{ x, z: Z(-8), y: Y }, { x, z: Z(2), y: Y + 0.02 }, { x, z: Z(24), y: rampY(24) }, { x, z: Z(48), y: B.deckY }, { x, z: Z(48 + LEAF_TIP.d), y: LEAF_TIP.y }]; };
  for (const [id, n] of [['rw_bridge_n', true], ['rw_bridge_s', false]] as const) { way(id, 'Lifting Bridge', up(n), { oneWay: true, speed: 34 }); way(`${id}_down`, 'Lifting Bridge', up(!n).reverse(), { oneWay: true, speed: 30 }); }
  way('rw_hold', 'MV Roughly Seaworthy', [{ x: SX, z: 116, y: Y }, { x: SX, z: 156, y: Y }, { x: SX, z: SHIP.z0, y: SHIP.deck }, { x: SX, z: SHIP.z1, y: SHIP.deck }, { x: SX, z: 244, y: Y }, { x: SX, z: 284, y: Y }]);
  const L = (DOCK.z0 + DOCK.lane) / 2; way('rw_drydock', 'Dry Dock', [-856, -844, -834, -826, DOCK.in, -794, DOCK.out, -757, -742, DOCK.x1].map((q) => ({ x: q, z: L, y: dockY(q) })), { oneWay: true, speed: 30 });
  way('rw_breakers', 'Breakers Yard', [{ x: -686, z: L, y: Y }, { x: -620, z: L, y: Y }, { x: -564, z: L, y: Y }]);
  way('rw_maze', 'Lost in Transit', [{ x: -858, z: -105, y: Y }, { x: -803, z: -105, y: Y }, { x: -712, z: -105, y: Y }]); way('rw_market', 'Midnight Market', [{ x: -690, z: 50, y: Y }, { x: -620, z: 50, y: Y }, { x: -562, z: 50, y: Y }]); way('rw_half', 'Half a Ship', [{ x: -688, z: 396, y: Y }, { x: -624, z: 396, y: Y }, { x: -562, z: 394, y: Y }]);
  SHEDS.forEach((s, i) => way(`rw_shed${i}`, 'Shed', [{ x: -688, z: s.z, y: Y }, { x: (s.x0 + s.x1) / 2, z: s.z, y: Y }, { x: s.x1 + 6, z: s.z, y: Y }]));
  return { nodes, roads };
}
