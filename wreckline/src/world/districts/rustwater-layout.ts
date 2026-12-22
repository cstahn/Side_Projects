/**
 * RUSTWATER, where everything stands. A container port on the west shore: x -900 (black water) to -516 (the Wreckline), z -225 to 700.
 *
 *            bDocksRock
 *   q0 ═══ Cold Storage Road ═ m0 ═════ e0 ══ rNW        north = -Z, three lines run south:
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
export const CANAL = { x0: EDGE, x1: -578, z0: 169, z1: 231 } as const;
/** Dry dock: drive lane on the north side, ship on blocks on the south side. */
export const DOCK = { x0: -852, x1: -728, z0: 340, z1: 377, lane: 357, floor: -4.5, in: -816, out: -768, lip: 2 } as const;
export const BRIDGE = { x: QX, hw: 7, foot0: 118, hinge0: 166, hinge1: 234, foot1: 282, deckY: 7, leaf: 20, raised: 0.288, spanY: 31 } as const;
export const SHIP = { x0: -772, x1: -640, z0: 187, z1: 213, deck: 2.6, door0: -709, door1: -691, hold0: -746, hold1: -668, top: 11.5 } as const;
/** Ship-to-shore cranes straddle Long Quay. The last one is the set piece. */
export const STS = { x: -873, half: 20, z: [-150, -97, 34], live: -40 } as const;
export const MAZE = { x0: -846, z0: -192, cw: 12.2, cd: 5.1, cols: 11, rows: 33 } as const;
/** Sheds you can drive through: z of the middle lane, x of the west and the east doors, half depth. */
export const SHEDS = [{ z: -161, x0: -684, x1: -606, hd: 19 }, { z: -108, x0: -684, x1: -582, hd: 19 }, { z: -56, x0: -684, x1: -576, hd: 19 }] as const;

export const AREA: Area = { minX: -1000, maxX: -400, minZ: -330, maxZ: 1000 };
/** Everything we draw and collide ourselves. */
export const FLOOR: P2[] = [[-898, 700], [-420, 700], [-420, 505], [-468, 440], [-500, 330], [-516, 250], [-516, -180], [-560, -225], [-898, -225]];
export const canalPoly: P2[] = [[CANAL.x0 - 4, CANAL.z1], [CANAL.x1, CANAL.z1], [CANAL.x1, CANAL.z0], [CANAL.x0 - 4, CANAL.z0]];
export const dockPoly: P2[] = [[DOCK.x0, DOCK.z1], [DOCK.x1, DOCK.z1], [DOCK.x1, DOCK.z0], [DOCK.x0, DOCK.z0]];

/** Height of the bridge approach, s metres from its foot. Ends at slope 0.25. */
export const rampY = (s: number): number => Y + 0.006 + (BRIDGE.deckY - Y - 0.006) * (s / (BRIDGE.hinge0 - BRIDGE.foot0)) ** 2;
/** Tip of a raised bridge leaf: distance from its hinge and height. */
export const LEAF_TIP = { d: BRIDGE.leaf * Math.cos(BRIDGE.raised), y: BRIDGE.deckY + BRIDGE.leaf * Math.sin(BRIDGE.raised) } as const;
/** Dry dock drive lane: down, along, up and out. */
export function dockY(x: number): number {
  const D = DOCK; if (x <= D.x0) return Y; if (x < D.in) return Y + ((D.floor - Y) * (x - D.x0)) / (D.in - D.x0); if (x <= D.out) return D.floor;
  const s = x - D.out, L = D.x1 - D.out, k = 0.2, c = 2 * (L - (D.lip - D.floor) / k); // a curve of c metres, then straight up at slope k
  return D.floor + (s < c ? (k * s * s) / (2 * c) : k * (s - c / 2));
}

export function rustwaterGraph(): RoadGraphDef {
  const district = 'rustwater' as const, y = Y, n = (id: string, x: number, z: number, o: object = {}) => ({ id, x, z, y, ...o });
  return {
    nodes: [
      n('q0', QX, -205), n('q1', QX, -8), n('q2', QX, 100), n('q3', QX, 300), n('q4', QX, 440, { signal: true }), n('q5', QX, 650),
      n('m0', SX, -208), n('m1', SX, -8, { signal: true }), n('m2', SX, 100), n('s3', SX, 300), n('s4', SX, 440, { signal: true }), n('s5', SX, 650),
      n('e0', -590, -214), n('e1', CX, 4, { signal: true }), n('e2', CX, 100), n('e3', CX, 300), n('e4', CX, 442), n('e5', -520, 652),
      { id: 'rW', x: -480, z: 40, y: 1 }, { id: 'rNW', x: -430, z: -320, y: 8 }, { id: 'rSW', x: -370, z: 390, y: 1 }, { id: 'bDocksCoast', x: -330, z: 640, y: 1 }, { id: 'bDocksRock', x: SX, z: -330, y: 6 },
    ],
    roads: [
      { id: 'longquay_n', name: 'Long Quay', district, path: ['q0', 'q1', 'q2'], lanes: 2, shoulder: 4, speed: 18 },
      { id: 'longquay_s', name: 'Long Quay South', district, path: ['q3', 'q4', 'q5'], lanes: 2, shoulder: 4, speed: 18 },
      { id: 'coldstorage', name: 'Cold Storage Road', district, path: ['q0', 'm0', 'e0', { x: -536, z: -262, y: 3.4 }, { x: -488, z: -306, y: 6.6 }, 'rNW'], lanes: 2, speed: 16 },
      { id: 'riverroad', name: 'River Road', district, path: ['m0', { x: SX, z: -262, y: 2.7 }, 'bDocksRock'], lanes: 2, speed: 16 },
      { id: 'demurrage', name: 'Demurrage Drive', district, path: ['q1', 'm1', 'e1', 'rW'], lanes: 2, speed: 16 },
      { id: 'bilge', name: 'Bilge Street', district, path: ['q2', 'm2', 'e2'], lanes: 1, shoulder: 4, speed: 15 },
      { id: 'spreader', name: 'Spreader Street', district, path: ['m0', 'm1', 'm2'], lanes: 2, speed: 16 },
      { id: 'customs', name: 'Customs Lane', district, path: ['e0', { x: -556, z: -120, y }, 'e1', 'e2', 'e3', 'e4'], lanes: 2, speed: 16 },
      { id: 'ballastrow', name: 'Ballast Row', district, path: ['q3', 's3', 'e3'], lanes: 1, shoulder: 4, speed: 15 },
      { id: 'spreader_s', name: 'Spreader Street South', district, path: ['s3', 's4', 's5'], lanes: 2, speed: 16 },
      { id: 'flashpoint', name: 'Flashpoint Road', district, path: ['q4', 's4', 'e4', { x: -470, z: 446, y }, { x: -414, z: 424, y }, 'rSW'], lanes: 2, speed: 16 },
      { id: 'slipway', name: 'Slipway Lane', district, path: ['e4', { x: -538, z: 548, y }, 'e5'], lanes: 1, shoulder: 3, speed: 14 },
      { id: 'haddock', name: 'Haddock Way', district, path: ['q5', 's5', 'e5', { x: -420, z: 650, y }, 'bDocksCoast'], lanes: 2, speed: 16 },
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
  const L = (DOCK.z0 + DOCK.lane) / 2; way('rw_drydock', 'Dry Dock', [-856, -834, DOCK.in, -792, DOCK.out, -748, DOCK.x1].map((q) => ({ x: q, z: L, y: dockY(q) })), { oneWay: true, speed: 30 });
  way('rw_breakers', 'Breakers Yard', [{ x: -686, z: L, y: Y }, { x: -620, z: L, y: Y }, { x: -564, z: L, y: Y }]);
  SHEDS.forEach((s, i) => way(`rw_shed${i}`, 'Shed', [{ x: -688, z: s.z, y: Y }, { x: (s.x0 + s.x1) / 2, z: s.z, y: Y }, { x: s.x1 + 6, z: s.z, y: Y }]));
  return { nodes, roads };
}
