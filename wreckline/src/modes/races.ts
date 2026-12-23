/**
 * RACES: the list of everything that can be raced, and the course maker.
 *  - DOWNTOWN: our own, drawn for the 3 x 3 blocks that exist today; they keep working when the map grows round them.
 *  - every district hands over its own in `world.data.races`. The old menu rows (race-rust, race-candy ...) show the district's 1st and 2nd race
 *    as soon as it has them, and something made up from its streets until then.
 *  - `cityRace` invents sprints, scrambles and loops across the whole map through named landmarks. Same map, same seed: same race.
 */
import type { IWorld } from '../core/contracts';
import type { V3 } from '../core/types';
import type { Landmark, RaceDef } from '../world/districts/data';
import type { RivalKey } from '../rivals/drivers';
import { Rng } from '../core/rng';
import { wrapPi } from '../core/math';
import { navOf, type Edge, type Goal, type Nav } from '../rivals/nav';
import { RING } from '../world/districts/plan';
import { EVENTS, type EventDef } from './events';

const E = -Math.PI / 2, W = Math.PI / 2;
const base = { district: 'glasshouse' as const, laps: 1, rivals: 6, traffic: 0.6, hour: 0, weather: 'clear' as const };
export const DOWNTOWN: readonly RaceDef[] = [
  { ...base, id: 'race-glass', name: 'Glass Half Empty', blurb: 'Three laps of expensive windows.', type: 'circuit', laps: 3, level: 1, rivals: 5, traffic: 0.45, hour: 23.5, start: { x: 0, z: 52, heading: 0 },
    checkpoints: [{ x: 0, z: -111, name: 'Halogen Cross' }, { x: -148, z: -106, name: 'Halcyon Corner' }, { x: -142, z: 12, name: 'Tanner Lights' }, { x: -142, z: 111, name: 'Canal Bend' }, { x: 0, z: 52, name: 'Meridian Avenue' }], breaker: { setPiece: 'crane', name: 'Tower Crane' } },
  { ...base, id: 'race-glass2', name: 'Corner Office', blurb: 'Tight, tall and full of glass.', type: 'circuit', laps: 3, level: 9, traffic: 0.7, hour: 2, weather: 'cloudy', later: { at: 35, weather: 'rain' }, pursuit: 1, start: { x: -62, z: 111, heading: E },
    checkpoints: [{ x: 0, z: 111, name: 'Skyway Foot' }, { x: 146, z: 106, name: 'Beacon Corner' }, { x: 144, z: -116, name: 'North Beacon' }, { x: 0, z: -111, name: 'Halogen Cross' }, { x: 0, z: 0, name: 'Four Ways' }, { x: -142, z: 12, name: 'Tanner Lights' }, { x: -62, z: 111, name: 'Canal Row' }], breaker: { setPiece: 'crane', name: 'Tower Crane' } },
  { ...base, id: 'race-post', name: 'Paper Round', blurb: 'Five corners in any order. The finish is in the middle.', type: 'scramble', level: 1, rivals: 5, traffic: 0.5, hour: 8.3, start: { x: 0.7, z: 225, heading: 0.02 },
    checkpoints: [{ x: 0, z: 111, name: 'Skyway Foot' }, { x: -142, z: 111, name: 'Canal Bend' }, { x: -148, z: -106, name: 'Halcyon Corner' }, { x: 144, z: -116, name: 'North Beacon' }, { x: 146, z: 106, name: 'Beacon Corner' }, { x: 0, z: 0, name: 'Four Ways' }] },
  { ...base, id: 'race-lumen', name: 'Lumen Dash', blurb: 'One end of town to the other. Not in a straight line.', type: 'sprint', level: 3, rivals: 6, traffic: 0.7, hour: 1, start: { x: -248.5, z: 24.8, heading: E + 0.12 },
    checkpoints: [{ x: -148, z: -106, name: 'Halcyon Corner' }, { x: 0, z: -111, name: 'Halogen Cross' }, { x: 0, z: 0, name: 'Four Ways' }, { x: 144, z: -6, name: 'Beacon Lights' }, { x: 146, z: 106, name: 'Beacon Corner' }, { x: 0, z: 111, name: 'Skyway Foot' }, { x: -142, z: 111, name: 'Canal Bend' }, { x: -142, z: 12, name: 'Tanner Lights' }, { x: 60, z: -2, name: 'Lumen Street' }] },
  { ...base, id: 'race-tow', name: 'Overdue Payment', blurb: 'The recovery trucks are racing too. For you.', type: 'circuit', laps: 4, level: 6, rivals: 5, traffic: 0.7, hour: 3, pursuit: 2, start: { x: 108, z: -114.7, heading: W + 0.03 },
    checkpoints: [{ x: 0, z: -111, name: 'Halogen Cross' }, { x: 0, z: 111, name: 'Skyway Foot' }, { x: 146, z: 106, name: 'Beacon Corner' }, { x: 144, z: -6, name: 'Beacon Lights' }, { x: 108, z: -114.7, name: 'Halogen Street' }] },
];

// ------------------------------------------------------------------ the course maker
interface Place { name: string; pos: V3; edge: number; s: number }
/** Named places on real roads. When the map has too few, crossings get names from their streets. */
export function placesOf(world: Pick<IWorld, 'data'>, nav: Nav, /** Crossings too, and points along long roads. */ more = false): Place[] {
  const out: Place[] = [], add = (name: string, x: number, z: number, y?: number) => { const s = nav.snap({ x, y: y ?? 0, z }, undefined, 45, true) ?? (y === undefined ? near(nav, x, z) : null); if (!s) return; const e = nav.edges[s.edge], p = nav.pointAt(e, s.s, { x: 0, y: 0, z: 0 }); if (out.some((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 70)) return; out.push({ name, pos: p, edge: s.edge, s: s.s }); };
  for (const l of (world.data?.landmarks ?? []) as Landmark[]) if (!l.secret) add(l.name, l.at.x, l.at.z, l.at.y);
  if (out.length < 9 || more) for (const n of nav.nodes) { const names = new Set(n.out.map((i) => nav.edges[i]).filter((e) => !e.cut).map((e) => e.name.replace(/ (Avenue|Street|Road|Row|Drive|Lane)$/, ''))); if (names.size >= 2) add([...names].slice(0, 2).join(' & '), n.x, n.z, n.y); }
  if (more) for (const e of nav.edges) if (!e.cut && e.len > 300 && (e.back < 0 || e.id < e.back)) for (let s = 150; s < e.len - 100; s += 260) { const p = nav.pointAt(e, s, { x: 0, y: 0, z: 0 }); add(e.name, p.x, p.z, p.y); } return out;
}
const near = (nav: Nav, x: number, z: number) => { let b = null as ReturnType<Nav['snap']>, bd = 45; for (const e of nav.edges) { if (e.cut) continue; for (let i = 0; i < e.pts.length; i++) { const d = Math.hypot(e.pts[i].x - x, e.pts[i].z - z); if (d < bd) { bd = d; b = { edge: e.id, s: e.cum[i], side: 0, dist: d }; } } } return b; };
/** A straight bit of road for a grid, near a place, pointing where the race goes. */
function gridAt(nav: Nav, p: Place, first: V3): { x: number; y: number; z: number; heading: number } {
  const list: { e: Edge; s: number; k: number }[] = [], to = nav.goal(first, 12);
  for (const e of nav.edges) { if (e.cut || e.len < 74 || e.half < 6.5) continue; const s = Math.min(e.len - 12, Math.max(58, e.len * 0.6)), q = nav.pointAt(e, s, { x: 0, y: 0, z: 0 }), d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (d > 260) continue; let bend = 0; const h = nav.headingAt(e, s); for (let b = 8; b <= 54; b += 8) bend = Math.max(bend, Math.abs(wrapPi(nav.headingAt(e, Math.max(0, s - b)) - h))); list.push({ e, s, k: d / 60 + bend * 12 }); }
  let best: { e: Edge; s: number } | null = null, bs = Infinity; for (const c of list.sort((a, b) => a.k - b.k).slice(0, 8)) { const r = nav.find({ edge: c.e.id, s: c.s, side: 0, dist: 0 }, to, {}, Infinity), score = c.k + (r ? r.time / 12 : 9); if (score < bs) { bs = score; best = c; } }
  const e = best?.e ?? nav.edges[p.edge], s = best?.s ?? p.s, q = nav.pointAt(e, s, { x: 0, y: 0, z: 0 }); return { ...q, heading: nav.headingAt(e, s) };
}
/** Named places and the metres by road between them, worked out once per map (about 10 ms; with crossings 30 to 60 ms). */
export interface Table { n: number; P: Place[]; goals: Goal[]; /** From place a to place b. */ D: number[][] }
const tables = new WeakMap<Nav, [Table?, Table?]>();
export function table(world: Pick<IWorld, 'data'>, nav: Nav, more = false): Table {
  const n = world.data?.landmarks?.length ?? 0, slot = more ? 1 : 0, all = tables.get(nav) ?? []; tables.set(nav, all as [Table?, Table?]); const had = all[slot]; if (had && had.n === n) return had;
  const P = placesOf(world, nav, more), goals = P.map((b) => nav.goal(b.pos, 12)), D = P.map(() => P.map(() => 0)); goals.forEach((g, k) => { const F = nav.field(g); P.forEach((a, i) => { D[i][k] = nav.distance(F, g, a.pos, { edge: a.edge, s: a.s, side: 0, dist: 0 }); }); }); return (all[slot] = { n, P, goals, D });
}
export interface CityPlan { id: string; name: string; blurb: string; type: RaceDef['type']; seed: number; /** Wanted length in metres, of one lap for a circuit. */ length: number; level: number; pursuit?: RaceDef['pursuit']; hour?: number; weather?: RaceDef['weather']; later?: RaceDef['later']; /** Only this district's places. */ only?: string; laps?: number }
/** Never throws; null when there are hardly any roads. */
export function cityRace(world: IWorld, plan: CityPlan): RaceDef | null {
  const nav = navOf(world as never); if (!nav) return null; const T = table(world, nav); let use = T.P.map((_, i) => i); if (plan.only) { const mine = use.filter((i) => world.districtAt(T.P[i].pos.x, T.P[i].pos.z) === plan.only); if (mine.length >= 5) use = mine; } const P = use.map((i) => T.P[i]); if (P.length < 4) return null; const rng = new Rng(plan.seed * 7919 + 13); rng.next();
  const n = P.length, D = use.map((i) => use.map((k) => T.D[i][k])), where = P.map((p) => world.districtAt(p.pos.x, p.pos.z)), ok = (d: number) => d < 1e5, far = Math.max(...D.flat().filter(ok)); let pick: number[] = [];
  if (plan.type === 'scramble') { // spread out over an area of the right size
    const size = Math.min(far, plan.length / 3.2), c = Math.floor(rng.next() * n), pool = P.map((_, i) => i).filter((i) => ok(D[c][i]) && D[c][i] < size); pick = [c]; const want = Math.min(8, pool.length); while (pick.length < want) { let b = -1, bd = -1; for (const i of pool) { if (pick.includes(i)) continue; const d = Math.min(...pick.map((k) => D[i][k])) * (0.75 + rng.next() * 0.5); if (d > bd) { bd = d; b = i; } } if (b < 0) break; pick.push(b); } pick.push(pick.shift()!);
  } else {
    const loop = plan.type === 'circuit'; let best = -Infinity; // many random walks from place to place, the best one wins
    for (let k = 0; k < 260; k++) {
      const path = [Math.floor(rng.next() * n)]; let len = 0, turn = 0; const goal = plan.length * (0.85 + rng.next() * 0.3);
      while (path.length < 12 && len < goal) { const a = path[path.length - 1], opts = P.map((_, i) => i).filter((i) => !path.includes(i) && ok(D[a][i]) && D[a][i] > 90 && D[a][i] < Math.max(260, plan.length / 3)); if (!opts.length) break; const b = opts[Math.floor(rng.next() * opts.length)]; if (path.length > 1) { const z = path[path.length - 2], h = Math.abs(wrapPi(Math.atan2(P[b].pos.x - P[a].pos.x, P[b].pos.z - P[a].pos.z) - Math.atan2(P[a].pos.x - P[z].pos.x, P[a].pos.z - P[z].pos.z))); if (h > 2.3) turn += 1.2; } len += D[a][b]; path.push(b); }
      if (path.length < 4) continue; const back = D[path[path.length - 1]][path[0]], total = loop ? len + back : len, places = new Set(path.map((i) => where[i])).size, score = -Math.abs(total - plan.length) / plan.length * 5 - turn + (loop ? -back / plan.length : (2 * back) / Math.min(far, plan.length)) + places * 0.5 + Math.min(path.length, 8) * 0.12; if (score > best) { best = score; pick = path; }
    }
    if (pick.length < 3) return null; const first = pick.shift()!; if (loop) pick.push(first); else { const g = gridAt(nav, P[first], P[pick[0]].pos); return done(plan, pick.map((i) => P[i]), g); } return done(plan, pick.map((i) => P[i]), gridAt(nav, P[first], P[pick[0]].pos));
  }
  return done(plan, pick.map((i) => P[i]), gridAt(nav, P[pick[pick.length - 1]], P[pick[0]].pos));
}
function done(p: CityPlan, places: Place[], start: { x: number; y: number; z: number; heading: number }): RaceDef { return { id: p.id, name: p.name, blurb: p.blurb.replace('{n}', NUMBER[places.length - 1] ?? String(places.length - 1)), type: p.type, district: 'city', laps: p.type === 'circuit' ? p.laps ?? 2 : 1, start, checkpoints: places.map((q) => ({ x: q.pos.x, y: q.pos.y, z: q.pos.z, name: q.name })), rivals: 6, traffic: 0.7, pursuit: p.pursuit, hour: p.hour ?? 0, weather: p.weather ?? 'clear', later: p.later, level: p.level }; }

const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/** What a card must say so that it fits the rules, where the district's own text does not (the finish is no errand, and laps can be cut above). A test counts them. */
const CARD: Record<string, string> = {
  'glass-errands': 'Six errands in any order, then the finish. No parking. Leave a crumb trail.',
  'wreckline-lap': 'Twice round the whole Write-Off, flat out. The tunnel echoes. So do mistakes.',
  'lost-property': 'Five things were left lying around the canyon. Bring the car, forget the order.',
};
/** Across the whole bay. They grow with the map: on the small one they are short. */
export const CITY: readonly CityPlan[] = [
  { id: 'city-1', name: 'Last Train Home', blurb: 'Straight across the bay. No timetable.', type: 'sprint', seed: 1, length: 3600, level: 2 },
  { id: 'city-2', name: 'Midnight Errands', blurb: '{n} places in any order, all of them far away. Then the finish.', type: 'scramble', seed: 5, length: 5200, level: 5 },
  { id: 'city-3', name: 'The Late Late Shift', blurb: 'Long, fast and watched by City Recovery.', type: 'sprint', seed: 8, length: 5200, level: 10, pursuit: 2, hour: 2.5, weather: 'drizzle' },
  { id: 'city-4', name: 'The Long Way Round', blurb: 'A loop of everything we have not knocked down yet.', type: 'circuit', seed: 11, length: 2900, level: 14, hour: 16.6 },
  { id: 'city-5', name: 'Everything Everywhere', blurb: 'The big one. Save some boost for the end.', type: 'sprint', seed: 21, length: 7000, level: 22, pursuit: 3, hour: 3.5, weather: 'cloudy', later: { at: 60, weather: 'storm' } },
];
/** Once round the ring road, through its eight junctions with the rest of the bay. */
function ringRace(world: IWorld, e: EventDef): RaceDef | null {
  const nav = navOf(world as never); if (!nav) return null; const P = placesOf(world, nav), C: Place[] = []; for (const n of RING) { const s = nav.snap(n, undefined, 25, true); if (!s) return null; const near = [...(world.data?.races ?? []).flatMap((r) => r.checkpoints), ...P.map((p) => ({ x: p.pos.x, z: p.pos.z, name: p.name }))].filter((p) => p.name).map((p) => ({ name: p.name!, d: Math.hypot(p.x - n.x, p.z - n.z) })).sort((a, b) => a.d - b.d)[0]; C.push({ name: near && near.d < 220 ? near.name : 'The Wreckline', pos: nav.pointAt(nav.edges[s.edge], s.s, { x: 0, y: 0, z: 0 }), edge: s.edge, s: s.s }); }
  return done({ id: e.id, name: e.name, blurb: e.blurb, type: 'circuit', seed: 0, length: 0, laps: 2, level: e.level, pursuit: 3, hour: e.hour, weather: e.weather, later: e.later }, C, gridAt(nav, C[C.length - 1], C[0].pos));
}
/** What the old menu rows become while their district has no race of its own. */
const STAND_IN: Record<string, Partial<CityPlan>> = {
  'race-rust': { type: 'circuit', seed: 2, length: 1500, only: 'rustwater', laps: 3 }, 'race-rust2': { type: 'circuit', seed: 9, length: 1900, only: 'rustwater', laps: 3, pursuit: 1 }, 'race-candy': { type: 'sprint', seed: 3, length: 2600, only: 'candy' }, 'race-candy2': { type: 'scramble', seed: 12, length: 2600, only: 'candy' },
  'race-red': { type: 'sprint', seed: 4, length: 3200, only: 'redrock' }, 'race-red2': { type: 'circuit', seed: 13, length: 2000, only: 'redrock', laps: 3 }, 'race-ring': { type: 'circuit', seed: 28, length: 6000, laps: 1, pursuit: 3 },
};
const ALL: RivalKey[] = ['nana', 'dex', 'moose', 'prudence', 'kid', 'accountant'];
/** A race definition as an event the menu and the modes understand. */
export function asEvent(d: RaceDef, over: Partial<EventDef> = {}): EventDef { const l = d.level; return { id: d.id, mode: 'race', name: d.name, blurb: CARD[d.id] ?? d.blurb, district: d.district === 'city' ? 'glasshouse' : d.district, level: l, rivals: ALL.slice(0, Math.max(1, Math.min(7, d.rivals))), traffic: d.traffic, hour: d.hour, weather: d.weather, later: d.later, jobs: false, race: d.rivals > ALL.length ? { ...d, rivals: ALL.length } : d, ...over }; }

/** Does this race end on the pier or on the open square in front of it? There is no road to follow there. */
export const onPier = (d: RaceDef): boolean => { const e = d.checkpoints[d.checkpoints.length - 1]; return e.z > 745 && Math.abs(e.x - 60) < 130; };

/** Grids of the districts that stood too close to the first corner. The player starts in the last row and has at least 120 m from there: whoever is on the gas at GO needs a moment to find out where they are. */
const GRID: Record<string, { x: number; y?: number; z: number; heading: number }> = {
  'city-2': { x: -106, z: -270, heading: -1.55 }, 'flash-flood': { x: 240, z: -581, heading: 1.78 }, 'candy-lost-property': { x: 389, z: 749, heading: 1.6 }, /* it stood on the wrong half of the boulevard */ 'candy-needlework': { x: 60, y: 4, z: 728, heading: 0 }, 'rw-inventory': { x: -758, y: 1, z: 439.8, heading: 1.572 },
  'lost-property': { x: 24.5, y: 18.7, z: -495.6, heading: -0.365 }, 'glass-errands': { x: 253.6, y: 0, z: 105.3, heading: -0.51 },
};
/**
 * The races of the first three levels stay on streets. A checkpoint of theirs in an alley eight metres wide moves to the street outside it (null = left out):
 * whoever drives with one thumb cannot turn into an alley at full speed. The alleys themselves stay open to everybody who knows them.
 */
const STREET: Record<string, Record<string, { name?: string; x: number; y?: number; z: number } | null>> = {
  'candy-lost-property': { Lighthouse: { name: 'Taffy Hill', x: 510, z: 656 }, 'Lido Steps': { name: 'Brain Freeze', x: 288, z: 756 }, 'Market Square': { x: -10, z: 664 }, 'Clock Tower': { x: 398, z: 582 } },
  'rw-inventory': { 'The maze': { name: 'Cold storage', x: -700, z: -208 }, 'Midnight Market': { x: -700, z: 50 }, 'Dry dock': { x: -872, z: 348 }, 'Half a ship': { x: -548, z: 396 } },
  'lost-property': { 'The Bowl': null, "Nobody's Business": { name: 'The Croquet Hoop', x: -388, z: -580 } },
};
/** Sugar Rush is the second race of most players: along the beach and round the houses, on marked streets all the way. The square in front of the pier and the deck behind it have none. */
const COURSE: Record<string, Pick<RaceDef, 'start' | 'checkpoints' | 'blurb'>> = {
  'candy-sugar-rush': {
    blurb: 'Along the beach, round the houses, round again.', start: { x: -90, y: 4, z: 760.5, heading: E },
    checkpoints: [{ x: 174, z: 759, name: 'Dodge This' }, { x: 288, z: 664, name: 'Laundry Corner' }, { x: 170, z: 548, name: 'Marzipan Lane' }, { x: -72, z: 562, name: 'Nougat Row' }, { x: -90, z: 759, name: 'Flamingone' }],
  },
};
/** Harder than their district thinks: a race that is nothing but alleys, and one along the edge of the canyon. */
const LEVEL: Record<string, number> = { 'candy-needlework': 5, /* cliffs, a quarry and a kilometre back after one missed corner */ 'lost-property': 4 };
function streets(d: RaceDef): RaceDef {
  if (COURSE[d.id]) d = { ...d, ...COURSE[d.id] }; const M = STREET[d.id], level = LEVEL[d.id] ?? d.level; if (!M) return level === d.level ? d : { ...d, level };
  return { ...d, level, checkpoints: d.checkpoints.flatMap((c) => { const to = M[c.name ?? '']; return to === undefined ? [c] : to ? [{ name: c.name, ...to }] : []; }) };
}
function grid(d: RaceDef): RaceDef { // a lap ends where its grid is
  const L = GRID[d.id], last = d.checkpoints[d.checkpoints.length - 1]; if (!L) return d; const own = d.type === 'circuit' && Math.hypot(last.x - d.start.x, last.z - d.start.z) < 60;
  return { ...d, start: { ...d.start, ...L }, checkpoints: own ? [...d.checkpoints.slice(0, -1), { ...last, x: L.x, y: L.y ?? last.y, z: L.z }] : d.checkpoints };
}
/** Checkpoints of a district's own race that stand in a yard or inside a building move to the road outside: everybody has to find a way through them, at speed. */
function onRoads(nav: Nav, d: RaceDef): RaceDef {
  d = streets(grid(d));
  let moved = false; const checkpoints = d.checkpoints.map((c) => { const g = nav.goal(c, 13); if (!g.off || g.spots[0].dist < 14) return c; const q = g.spots[0], e = nav.edges[q.edge]; if (e.cut) return c; moved = true; return { ...c, ...nav.pointAt(e, Math.min(e.len - 6, Math.max(6, q.s)), { x: 0, y: 0, z: 0 }) }; }); let laps = d.laps;
  if (d.type === 'circuit' && laps > 1) { const goals = checkpoints.map((c) => nav.goal(c, 13)); let lap = 0; goals.forEach((g, i) => { lap += nav.distance(nav.field(g), g, goals[(i + goals.length - 1) % goals.length]); }); if (lap > 4050 && lap < 1e5) laps = 1; } // a lap of more than four kilometres is a whole race
  return moved || laps !== d.laps ? { ...d, checkpoints, laps } : d;
}

const lists = new WeakMap<object, { n: number; all: EventDef[]; byId: Map<string, EventDef> }>();
/** Every race on this map, easiest first. Built once per map, 5 to 30 ms. */
export function racesOf(world: IWorld): { all: readonly EventDef[]; byId: ReadonlyMap<string, EventDef> } {
  const data = world.data?.races ?? [], had = lists.get(world.lanes); if (had && had.n === data.length) return had; const all: EventDef[] = [], used = new Set<string>(), put = (e: EventDef) => { if (used.has(e.id)) return; used.add(e.id); all.push(e); };
  const nav = navOf(world as never), down = new Map(DOWNTOWN.map((d) => [d.id, d])), left = data.map((d) => (nav ? onRoads(nav, d) : d)), home = (world as { roads?: { id: string }[] }).roads?.some((r) => r.id === 'meridian');
  for (const e of EVENTS) { // rows the menu has always had
    if (e.mode !== 'race') continue; const own = home ? down.get(e.id) : undefined, i = own ? -1 : left.findIndex((d) => d.id === e.id || (d.district === e.district && !down.has(e.id) && e.id !== 'race-ring')); let d: RaceDef | null | undefined = own; if (i >= 0) d = left.splice(i, 1)[0]; if (e.id === 'race-ring') d = ringRace(world, e);
    d ??= cityRace(world, { id: e.id, name: e.name, blurb: e.blurb, type: 'circuit', seed: 1, length: 1400, level: e.level, hour: e.hour, weather: e.weather, later: e.later, ...STAND_IN[e.id] }); if (d) put({ ...asEvent(d), id: e.id, name: i >= 0 ? d.name : e.name, blurb: i >= 0 ? d.blurb : e.blurb, level: e.level, district: e.district });
  }
  if (home) for (const d of DOWNTOWN) put(asEvent(d)); for (const d of left) put(asEvent(d)); for (const c of CITY) { const d = cityRace(world, c); if (d) put(asEvent(grid(d))); }
  all.sort((a, b) => a.level - b.level); const made = { n: data.length, all, byId: new Map(all.map((e) => [e.id, e])) }; lists.set(world.lanes, made); return made;
}
