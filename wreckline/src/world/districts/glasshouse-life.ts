/**
 * GLASSHOUSE, life on the pavements: trees in their steel beds, parked cars with their meters, bicycle stands, cafe tables, deliveries, scaffolding.
 * Runs last and has dice of its own, so nothing that stood here before moves. Everything can be knocked over.
 *
 * It keeps clear of: planned squares and lowered kerbs (b.clearZone), the crash sites with their approach and feeders, starting grids, every way without
 * traffic (arcade, atrium, market, subway, roofs), landing places, the places where bend signs will stand (bends.ts runs after us) and whatever is there.
 */
import { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { glasshouseSites } from '../../modes/crash/sites-glasshouse';
import { bendSigns } from '../bends';
import { segDist, type PropPlacement, type WorldBuilder } from '../builder';
import type { LaneGraph, RoadSegment } from '../lanes';
import { along, KERB, lengthOf } from '../roads';
import '../propdefs-street';
import { FINDS, RACES } from './glasshouse-data';
import type { Drive } from './glasshouse-ground';

type Scene = 'cafe' | 'bikes' | 'post' | 'delivery' | 'scaffold' | 'rest' | 'green' | 'snack';
interface Plan { /** Metres from one tree to the next on the right and on the left of the road's path. 0 = none. */ trees: readonly [number, number]; /** Share of the kerb with cars at it, right and left. */ cars: readonly [number, number]; /** What stands between the trees, in this order, again and again. */ things: readonly Scene[]; step: number }
const PLAN: Record<string, Plan> = {
  meridian: { trees: [14, 14], cars: [0.35, 0.35], things: ['bikes', 'cafe', 'green', 'post', 'rest'], step: 17 },
  lumen: { trees: [16, 16], cars: [0.45, 0.45], things: ['post', 'cafe', 'bikes', 'delivery', 'rest'], step: 19 },
  tanner: { trees: [15, 15], cars: [0.55, 0.55], things: ['cafe', 'bikes', 'delivery', 'rest', 'post', 'scaffold'], step: 17 },
  halogen: { trees: [0, 13], cars: [0.5, 0.5], things: ['bikes', 'scaffold', 'cafe', 'post', 'green'], step: 18 },
  beacon: { trees: [13, 0], cars: [0.55, 0.55], things: ['delivery', 'bikes', 'cafe', 'scaffold', 'snack'], step: 17 },
  canal: { trees: [17, 14], cars: [0.6, 0.6], things: ['cafe', 'bikes', 'post', 'delivery', 'green'], step: 17 },
  gh_encore: { trees: [13, 13], cars: [0.5, 0.5], things: ['cafe', 'green', 'bikes', 'rest', 'post'], step: 17 },
  gh_paperclip: { trees: [14, 0], cars: [0.5, 0.5], things: ['bikes', 'green', 'cafe', 'rest', 'snack'], step: 18 },
  gh_chimney: { trees: [0, 18], cars: [0.5, 0.5], things: ['delivery', 'scaffold', 'bikes', 'post', 'delivery', 'cafe'], step: 16 },
  gh_fountain: { trees: [15, 15], cars: [0.35, 0.35], things: ['rest', 'bikes', 'cafe', 'green', 'post'], step: 22 },
};
/** How wide things are, for finding room: radius in metres. */
const ROOM: Record<string, number> = { tree: 0.5, bikes: 1.5, table_umbrella: 1, cafe_chair: 0.35, planter: 1.05, crate: 0.75, pallet: 0.9, scaffold: 1.6, scaffold_open: 1.45, mailbox: 0.5, newsbox: 0.45, bench: 1.1, bin: 0.45, parking_meter: 0.25, vending_machine: 0.7, dumpster: 1.4, lamp: 0.6 };
/** Where a street runs through a house: x0, z0, x1, z1 (the Northgate). */
const ROOFED = [[-17, -244, 17, -174]] as const;
const CELL = 8, PI = Math.PI;

export function streetLife(b: WorldBuilder, map: LaneGraph, own: LaneGraph, ways: LaneGraph, drives: readonly Drive[]): { trees: number; cars: number; things: number } {
  const n = { trees: 0, cars: 0, things: 0 };
  // ------------------------------------------------------------ where not
  const grid = new Map<number, { x: number; z: number; y: number; r: number }[]>(), key = (x: number, z: number): number => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
  const take = (x: number, z: number, y: number, r: number): void => { const k = key(x, z), l = grid.get(k), q = { x, z, y, r }; l ? l.push(q) : grid.set(k, [q]); };
  for (const p of b.props) take(p.x, p.z, p.y, ROOM[p.type] ?? 1.2);
  { // the bend signs that are still to come: asked with a list of our own, so nothing is really placed
    const ghosts: PropPlacement[] = [...b.props], ghost = Object.create(b, { props: { value: ghosts }, prop: { value: (type: string, x: number, z: number, heading: number, o: { y: number }): PropPlacement => { const p = { type, x, z, y: o.y, heading }; ghosts.push(p); take(x, z, o.y, 2.2); return p; } } }) as WorldBuilder; bendSigns(ghost, map, ways); }
  const free = (x: number, z: number, y: number, r: number): boolean => { const e = r + 2.6, i0 = Math.floor((x - e) / CELL), i1 = Math.floor((x + e) / CELL), j0 = Math.floor((z - e) / CELL), j1 = Math.floor((z + e) / CELL); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const q of grid.get((i + 512) * 1024 + j + 512) ?? []) if (Math.abs(q.y - y) < 3 && Math.hypot(q.x - x, q.z - z) < q.r + r) return false; return true; };
  const line = (l: readonly { x: number; z: number }[], x: number, z: number): number => { let d = 1e9; for (let i = 0; i + 1 < l.length; i++) d = Math.min(d, segDist([l[i].x, l[i].z], [l[i + 1].x, l[i + 1].z], x, z)); return d; };
  /** Far enough from everything that is played here. r = how much room the thing takes, wide = a car. */
  const quiet = (x: number, z: number, y: number, r: number, wide = false): boolean => {
    for (const [x0, z0, x1, z1] of ROOFED) if (x > x0 && x < x1 && z > z0 && z < z1) return false; if (!b.isClear(x, z, r + 0.6)) return false; for (const d of drives) if (Math.hypot(d[0] - x, d[1] - z) < d[2] + r + (wide ? 3 : 1)) return false;
    for (const s of glasshouseSites) {
      if (Math.hypot(s.focus.x - x, s.focus.z - z) < s.radius + (wide ? 16 : 6) + r || Math.hypot(s.ring.x - x, s.ring.z - z) < 11 + r || line(s.line, x, z) < (wide ? 13 : 11.6)) return false;
      for (const f of s.feeders ?? []) if (line(f, x, z) < 8 + r) return false;
      for (const p of s.parked) if (Math.hypot(p.x - x, p.z - z) < 9 + 7 * (p.count ?? 1)) return false; for (const t of s.targets) if (Math.hypot(t.at.x - x, t.at.z - z) < 12) return false;
    }
    for (const q of RACES) if (Math.hypot(q.start.x - x, q.start.z - z) < (wide ? 34 : 12)) return false; for (const s of Object.values(b.spawns)) if (Math.hypot(s.pos.x - x, s.pos.z - z) < (wide ? 22 : 9)) return false;
    for (const f of FINDS) if (Math.hypot(f.pos.x - x, f.pos.z - z) < (f.kind === 'jump' ? 20 : 7)) return false;
    const w = ways.nearestLane({ x, y, z }, 14, undefined, true); return !w || w.dist > w.lane.width / 2 + 3 + r;
  };
  const put = (type: string, x: number, z: number, h: number, o: { y?: number; scale?: number; tint?: number } = {}): void => { const p = b.prop(type, x, z, h, o); take(p.x, p.z, p.y, ROOM[type] ?? 1.2); };

  // ------------------------------------------------------------ along every kerb
  own.segments.forEach((s, no) => {
    const P = PLAN[s.road], L = lengthOf(s.pts); if (!P || L < 44) return;
    for (const side of [1, -1] as const) {
      const r = new Rng(7001 + no * 131 + (side > 0 ? 0 : 57)), k = side > 0 ? 0 : 1, at = (q: number, out: number): Spot => spot(s, q, side, out); for (let i = 0; i < 3; i++) r.next();
      /** Is there pavement from the kerb to `out` metres? */ const paved = (q: number, out: number): boolean => { for (let o = 0.7; o <= out; o += 1.1) { const c = at(q, o), y = b.groundY(c.x, c.z) - c.y; if (y < KERB - 0.09 || y > KERB + 0.11) return false; } return true; };
      const spare = (q: number, out: number, rad: number): Spot | null => { const c = at(q, out), y = b.groundY(c.x, c.z); return q > 9 && q < L - 9 && paved(q, out + rad * 0.6) && free(c.x, c.z, y, rad) && quiet(c.x, c.z, y, rad) ? { ...c, y } : null; };
      // cars first: they need the longest stretch. Two to four in a row, then a gap, so that nobody is boxed in and the kerb stays readable
      if (P.cars[k] > 0) for (let q = 19 + r.next() * 12; q < L - 21; ) {
        const many = r.int(2, 4); let stood = 0; for (let i = 0; i < many && q < L - 21; i++, q += 6.1) {
          const t = r.next(), kind = t < 0.1 && s.shoulder > 2.3 ? 'van' : t < 0.52 ? 'sedan' : t < 0.9 ? 'hatch' : 'taxi', off = -1.0, c = at(q, off), a = at(q - 2.6, off), e = at(q + 2.6, off), nose = r.range(-0.025, 0.025), slip = r.range(-0.35, 0.35);
          if (Math.abs(a.y - e.y) > 0.12 || Math.abs(Math.sin(a.h - e.h)) > 0.09 || !paved(q, 0.8) || !free(c.x, c.z, c.y, 1.1) || !free(a.x, a.z, a.y, 0.9) || !free(e.x, e.z, e.y, 0.9) || !quiet(c.x, c.z, c.y, 2.2, true)) continue;
          const f = side > 0 ? 1 : -1, y = c.y + 0.005, x = c.x + c.dx * slip, z = c.z + c.dz * slip, h = headingOf(c.dx * f, c.dz * f) + nose; r.next(); put('parked_' + kind, x, z, h, { y }); take(c.x + c.dx * 1.6, c.z + c.dz * 1.6, y, 1); take(c.x - c.dx * 1.6, c.z - c.dz * 1.6, y, 1); n.cars++; stood++;
          const m = spare(q + 2.4 * f, 0.5, 0.25); if (m && r.chance(0.7)) put('parking_meter', m.x, m.z, m.h, { y: m.y });
        }
        q += (many * 6.1 * (1 - P.cars[k])) / P.cars[k] + r.range(2, 9) + (stood ? 0 : 6);
      }
      // trees, 1.3 m from the kerb. Where something is in the way the next one moves a little
      if (P.trees[k]) for (let q = 12 + r.next() * 5; q < L - 11; q += P.trees[k] + r.range(-1.2, 1.2)) for (const d of [0, 1.8, -1.8, 3.4, -3.4]) {
        const c = spare(q + d, 1.3, 0.95); if (!c) continue; put('tree', c.x, c.z, r.range(0, 6.28), { y: c.y, scale: r.range(0.88, 1.14) }); take(c.x, c.z, c.y, 1.1); n.trees++; break;
      }
      // everything else
      let i = r.int(0, P.things.length - 1); for (let q = 14 + r.next() * 8; q < L - 13; q += P.step * r.range(0.8, 1.2)) n.things += scene(P.things[i++ % P.things.length], q, r, spare, put);
    }
  });
  return n;
}
interface Spot { x: number; y: number; z: number; /** Facing the road. */ h: number; dx: number; dz: number }
/** A place `out` metres behind the kerb (negative = on the road), q metres along. y = height of the ROAD there. */
function spot(s: RoadSegment, q: number, side: 1 | -1, out: number): Spot { const { p, d, b: lean } = along(s.pts, q), o = side * (s.halfWidth + out), e = side * Math.min(s.halfWidth, s.halfWidth + out), nx = -d.z, nz = d.x; return { x: p.x + nx * o, y: p.y + lean * e, z: p.z + nz * o, h: headingOf(-nx * side, -nz * side), dx: d.x, dz: d.z }; }
/** One small group at q metres. Every part looks for its own room, so a full pavement simply gets less. Returns how many things it put down. */
function scene(what: Scene, q: number, r: Rng, spare: (q: number, out: number, rad: number) => Spot | null, put: (type: string, x: number, z: number, h: number, o?: { y?: number; tint?: number }) => void): number {
  let k = 0; const P = (type: string, dq: number, out: number, turn = 0): boolean => { const c = spare(q + dq, out, ROOM[type] ?? 1); if (!c) return false; put(type, c.x, c.z, c.h + turn, { y: c.y }); k++; return true; };
  switch (what) {
    case 'cafe': for (const dq of [-1.45, 1.55]) if (P('table_umbrella', dq, 3.5, r.range(0, 6))) for (const a of [r.range(0.3, 1.1), r.range(3.3, 4.3)]) { // chairs look at their table
      const c = spare(q + dq + Math.cos(a) * 1.4, 3.5 + Math.sin(a) * 1.4, 0.3); if (!c) continue; const way = Math.cos(c.h) * c.dx - Math.sin(c.h) * c.dz > 0 ? 1 : -1; put('cafe_chair', c.x, c.z, c.h + way * (PI / 2 - a), { y: c.y }); k++;
    } P('planter', 4.2, 3.4, PI / 2); break;
    case 'bikes': P('bikes', 0, 1.45, r.range(-0.03, 0.03)); if (r.chance(0.4)) P('bikes', 3, 1.45); break;
    case 'post': P('mailbox', 0, 0.95); P('newsbox', 0.95, 0.95); P('newsbox', 1.65, 0.95); break;
    case 'delivery': P('pallet', 0, 2.7, r.range(-0.3, 0.3)); P('crate', 1.6, 2.6, r.range(-0.2, 0.2)); P('crate', 2.8, 2.9, r.range(-0.4, 0.4)); P('crate', 1.9, 3.9, r.range(-0.2, 0.2)); if (r.chance(0.5)) P('crate', -1.7, 3, 0.2); break;
    case 'scaffold': { const tint = r.pick([0x34463d, 0x3c454c, 0x5a4a38]); for (let i = 0; i < 4; i++) { const c = spare(q + (i - 1.5) * 3.08, 3.45, 1.45); if (c) { put('scaffold_open', c.x, c.z, c.h, { y: c.y, tint }); k++; } } break; }
    case 'rest': P('bench', 0, 1.35, PI); P('bin', 1.7, 1.2); break;
    case 'green': P('planter', -1.3, 1.25); P('planter', 1.3, 1.25); P('bench', 4, 1.35, PI); break;
    case 'snack': P('vending_machine', 0, 4.1); P('vending_machine', 1.3, 4.1); P('bin', 2.4, 4); break;
  } return k;
}
