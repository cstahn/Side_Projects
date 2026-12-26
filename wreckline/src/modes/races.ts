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
import { deal } from '../tasks/economy';

const E = -Math.PI / 2, W = Math.PI / 2;
const base = { district: 'glasshouse' as const, laps: 1, rivals: 6, traffic: 0.6, hour: 0, weather: 'clear' as const };
export const DOWNTOWN: readonly RaceDef[] = [
  { ...base, id: 'race-glass', name: 'Glass Half Empty', blurb: 'Three laps of expensive windows.', type: 'circuit', laps: 3, level: 1, rivals: 5, traffic: 0.45, hour: 23.5, start: { x: 0, z: 52, heading: 0 },
    checkpoints: [{ x: 0, z: -111, name: 'Halogen Cross' }, { x: -148, z: -106, name: 'Halcyon Corner' }, { x: -142, z: 12, name: 'Tanner Lights' }, { x: -142, z: 111, name: 'Canal Bend' }, { x: 0, z: 52, name: 'Meridian Avenue' }], breaker: { setPiece: 'crane', name: 'Tower Crane' } },
  { ...base, id: 'race-glass2', name: 'Corner Office', blurb: 'Tight, tall and full of glass.', type: 'circuit', laps: 4, level: 9, traffic: 0.7, hour: 2, weather: 'cloudy', later: { at: 25, weather: 'rain' }, pursuit: 1, start: { x: -62, z: 111, heading: E },
    checkpoints: [{ x: 0, z: 111, name: 'Skyway Foot' }, { x: 146, z: 106, name: 'Beacon Corner' }, { x: 144, z: -116, name: 'North Beacon' }, { x: 0, z: -111, name: 'Halogen Cross' }, { x: 0, z: 0, name: 'Four Ways' }, { x: -142, z: 12, name: 'Tanner Lights' }, { x: -62, z: 111, name: 'Canal Row' }], breaker: { setPiece: 'crane', name: 'Tower Crane' } },
  { ...base, id: 'race-post', name: 'Paper Round', blurb: 'Six corners in any order. The finish is in the middle.', type: 'scramble', level: 1, rivals: 5, traffic: 0.5, hour: 8.3, start: { x: 0.7, z: 225, heading: 0.02 },
    checkpoints: [{ x: -266, z: 362, name: 'Chimney Foot' }, { x: -236, z: 118, name: 'Night Market' }, { x: -152, z: -268, name: 'The Grand Pause' }, { x: 374, z: -225, name: 'Paperclip Point' }, { x: 254, z: 92, name: 'The Doorstop' }, { x: 330, z: 331, name: 'Buffer Yard' }, { x: 0, z: 0, name: 'Four Ways' }] },
  { ...base, id: 'race-lumen', name: 'Lumen Dash', blurb: 'All of downtown, corner by corner. Not in a straight line.', type: 'sprint', level: 3, rivals: 6, traffic: 0.7, hour: 1, start: { x: -248.5, z: 24.8, heading: E + 0.12 },
    checkpoints: [{ x: -148, z: -106, name: 'Halcyon Corner' }, { x: 0, z: -111, name: 'Halogen Cross' }, { x: 0, z: 0, name: 'Four Ways' }, { x: 144, z: -6, name: 'Beacon Lights' }, { x: 146, z: 106, name: 'Beacon Corner' }, { x: 0, z: 111, name: 'Skyway Foot' }, { x: -142, z: 111, name: 'Canal Bend' }, { x: -142, z: 12, name: 'Tanner Lights' }, { x: 292, z: -14.5, name: 'Touchdown' }, { x: 373.7, z: -225, name: 'Paperclip Point' }, { x: -152, z: -268, name: 'The Grand Pause' }, { x: -318, z: 33, name: 'Lumen West' }, { x: -266, z: 362, name: 'Chimney Foot' }, { x: 14, z: 318, name: 'Fountain Cross' }, { x: 254, z: 92, name: 'The Doorstop' }, { x: 330, z: 331, name: 'Buffer Yard' }] },
  { ...base, id: 'race-tow', name: 'Overdue Payment', blurb: 'The recovery trucks are racing too. For you.', type: 'circuit', laps: 6, level: 6, rivals: 5, traffic: 0.7, hour: 3, pursuit: 2, start: { x: 108, z: -114.7, heading: W + 0.03 },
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
/** From this road into that one is a U-turn. Nobody begins a race with one. */
export const turnsBack = (nav: Nav, from: number, to: number): boolean => Math.abs(wrapPi(nav.edges[to].h0 - nav.edges[from].h1)) > 2.4;
/** A straight bit of road for a grid, near a place, pointing where the race goes. */
function gridAt(nav: Nav, p: Place, first: V3): { x: number; y: number; z: number; heading: number } {
  const list: { e: Edge; s: number; k: number }[] = [], to = nav.goal(first, 12);
  for (const e of nav.edges) { if (e.cut || e.len < 74 || e.half < 6.5) continue; const s = Math.min(e.len - 12, Math.max(58, e.len * 0.6)), q = nav.pointAt(e, s, { x: 0, y: 0, z: 0 }), d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (d > 260) continue; let bend = 0; const h = nav.headingAt(e, s); for (let b = 8; b <= 54; b += 8) bend = Math.max(bend, Math.abs(wrapPi(nav.headingAt(e, Math.max(0, s - b)) - h))); list.push({ e, s, k: d / 60 + bend * 12 }); }
  let best: { e: Edge; s: number } | null = null, bs = Infinity; let seen = 0; for (const c of list.sort((a, b) => a.k - b.k)) { if (seen++ >= 8 && bs < 40) break; /* the eight nearest, and more only while each of them begins with a U-turn */ const r = nav.find({ edge: c.e.id, s: c.s, side: 0, dist: 0 }, to, {}, Infinity), score = c.k + (r ? r.time / 12 + (r.edges.some((q, i) => i > 0 && turnsBack(nav, r.edges[i - 1], q)) ? 40 : 0) : 60); if (score < bs) { bs = score; best = c; } }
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
  { id: 'city-5', name: 'Everything Everywhere', blurb: 'The big one. Save some turbo for the end.', type: 'sprint', seed: 21, length: 7000, level: 22, pursuit: 3, hour: 3.5, weather: 'cloudy', later: { at: 60, weather: 'storm' } },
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
export function asEvent(d: RaceDef, over: Partial<EventDef> = {}): EventDef { const l = d.level; return { id: d.id, mode: 'race', name: d.name, blurb: CARD[d.id] ?? d.blurb, district: d.district === 'city' ? 'glasshouse' : d.district, level: l, rivals: ALL.slice(0, Math.max(1, Math.min(7, d.rivals))), traffic: d.traffic, hour: d.hour, weather: d.weather, later: d.later, rain: rainOf(d), jobs: false, race: d.rivals > ALL.length ? { ...d, rivals: ALL.length } : d, ...over }; }

/** Does this race end on the pier or on the open square in front of it? There is no road to follow there. */
/** Rain on its card: 'now' = the road is wet at the start, 'later' = it begins on the way. */
export const rainOf = (d: Pick<RaceDef, 'weather' | 'later'>): 'now' | 'later' | undefined => { const wet = (w?: string): boolean => w === 'rain' || w === 'storm'; return wet(d.weather) ? 'now' : wet(d.later?.weather) ? 'later' : undefined; };
export const onPier = (d: RaceDef): boolean => { const e = d.checkpoints[d.checkpoints.length - 1]; return e.z > 745 && Math.abs(e.x - 60) < (e.z > 775 ? 130 : 75); };

/** Grids of the districts that stood too close to the first corner. The player starts in the last row and has at least 120 m from there: whoever is on the gas at GO needs a moment to find out where they are. */
const GRID: Record<string, { x: number; y?: number; z: number; heading: number }> = {
  'city-2': { x: -106, z: -270, heading: -1.55 }, /* it stood across its road */ 'glass-crosstown': { x: -300, y: 0, z: 377.4, heading: -1.308 }, 'candy-lost-property': { x: 389, z: 749, heading: 1.6 }, /* it stood on the wrong half of the boulevard */ 'rw-inventory': { x: -758, y: 1, z: 439.8, heading: 1.572 },
  'lost-property': { x: 24.5, y: 18.7, z: -495.6, heading: -0.365 }, 'glass-errands': { x: 253.6, y: 0, z: 105.3, heading: -0.51 },
};
/**
 * The races of the first three levels stay on streets. A checkpoint of theirs in an alley eight metres wide moves to the street outside it (null = left out):
 * whoever drives with one thumb cannot turn into an alley at full speed. The alleys themselves stay open to everybody who knows them.
 */
const STREET: Record<string, Record<string, { name?: string; x: number; y?: number; z: number } | null>> = {
  'candy-lost-property': { Lighthouse: { name: 'Lighthouse Bend', x: 632, z: 708 }, 'Lido Steps': { name: 'Brain Freeze', x: 288, z: 756 }, 'Market Square': { x: -10, z: 664 }, Minigolf: { name: 'Last Gas', x: -265, z: 708 }, 'Clock Tower': { x: 398, z: 582 } },
  'rw-inventory': { 'The maze': { name: 'Cold storage', x: -700, z: -208 }, 'Midnight Market': { x: -700, z: 50 }, 'Dry dock': { x: -872, z: 348 }, 'Half a ship': { x: -548, z: 396 } },
  'lost-property': { 'The Bowl': null, "Nobody's Business": { name: 'The Croquet Hoop', x: -388, z: -580 } },
};
/**
 * Courses of the districts that are drawn anew here. Sugar Coated is the second race of most players: along the beach and round the houses, on marked streets all the way.
 * The others were over in 20 to 60 seconds, or began with the whole field turning round: a race lasts a minute and a half to three minutes. The very first one stays short.
 */
const at = (name: string, x: number, z: number, more: { y?: number; radius?: number } = {}) => ({ name, x, z, ...more });
const COURSE: Record<string, Partial<RaceDef>> = {
  'candy-sugar-rush': { // the line lies behind the corner of Nougat Row: before it, on the wrong side of the divided road, the whole field had to turn round in every lap
    blurb: 'Along the beach, round the houses, round again.', start: { x: -20, y: 4, z: 760.5, heading: E },
    checkpoints: [at('Dodge This', 174, 759), at('Laundry Corner', 288, 664), at('Marzipan Lane', 170, 548), at('Nougat Row', -72, 562), at('Beach Boulevard', -20, 760.5)],
  },
  // a lap ends at the crossing and goes straight on. The grid stands round the corner: whoever finished a lap there had to turn round for the next one
  'candy-needlework': {
    start: { x: 60, y: 4, z: 728, heading: 0 },
    checkpoints: [at('Market Square', -10, 622), at('The Thread, West', -140, 620), at('Linen Lane', -130, 664), at('Dodge This', 131, 716), at('Sherbet Street', 288, 690), at('Clock Tower', 400, 620), at('The Thread, East', 240, 594), at('Grand Parade', 60, 621)],
  },
  // rain from the first metre: the one wet race everybody meets early, on wide and well lit streets
  'glass-curtain': {
    blurb: 'All over town to the red carpet, in pouring rain. The doors close at midnight. It is midnight.', weather: 'rain', later: undefined, traffic: 0.5, start: { x: 52, y: 0, z: 292, heading: 2.14 }, /* on Fountain Avenue, straight on for 300 m: the way of everybody turns off there */
    checkpoints: [at('Chimney & Canal', -308, 126), at('Skyway Foot', 0, 111), at('Four Ways', 0, 0), at('Lumen West', -318, 33), at('Halogen West', -240, -109), at('Paperclip Street', 249, -246), at('Paperclip Point', 373.7, -225), at('Touchdown', 292, -14.5), at('The Doorstop', 254, 92), at('Buffer Yard', 330, 331), at('Beacon Corner', 146, 106), at('North Beacon', 144, -116), at('Northgate', 0, -272), at('The Grand Pause', -152, -268)],
  },
  'hairpin-happiness': {
    blurb: 'Over the dam, round the stars, over the dam again and down to the sea. The brakes have been told.',
    checkpoints: [at('The Dam', 800, -200), at('Look-out', 763, -12, { radius: 18 }), at('Switchback', 655, 12), at('The Ford', 646, -213), at('The Dam', 800, -200), at('Look-out', 763, -12, { radius: 18 }), at('Long Way Down', 836, 170), at('Coast Road', 803, 402, { radius: 16 }), at('Lighthouse Bend', 632, 708), at('Brain Freeze', 288, 756), at('Flamingone', -150, 754), at('Saltwater Road', -226, 566), at('Scarecrow Mile', -413, 423)],
  },
  'flood-warning': { blurb: 'Four laps over a dam and through a ford. Somebody will press the button.', laps: 4, weather: 'rain', later: { at: 45, weather: 'storm' } },
  'glass-crosstown': {
    checkpoints: [at('Fountain Cross', 14, 318), at('Night Market', -236, 118), at('Lumen West', -318, 33), at('Halogen West', -240, -109), at('Halcyon Corner', -148, -106), at('The Grand Pause', -152, -268), at('Halogen Cross', 0, -111), at('Skyway Foot', 0, 111), at('Goods Shed', 160, 210), at('Buffer Yard', 330, 330), at('Low Bridge', 451, 205, { y: -5.6 }), at('The Doorstop', 254, 92), at('Beacon Lights', 144, -6), at('Halogen East', 240, -117.6), at('Overkill & Sons', 396, -282, { radius: 15 }), at('Top of the Hill', 430, -370, { radius: 17 })],
  },
  // the river bed begins at the bridge beyond the quarry: down the hill and straight into it, not off along the road and back
  'flash-flood': {
    blurb: 'The river was dry. The forecast disagreed. Dirt, mud, rain and one short flight.', type: 'sprint', laps: 1, weather: 'rain', later: { at: 40, weather: 'storm' }, start: { x: 444.9, y: 25.8, z: -438.3, heading: -0.129 },
    checkpoints: [at('Under the Bridge', -125, -590), at('River Bend', -315, -532), at('Arroyo Leap', -451, -432), at('The Lizard', -597, -570), at('The Croquet Hoop', -388, -580), at("Nobody's Business", -264, -751), at('Scenic Drop', 232, -744.8), at('Haul Ramp', 477, -667), at('Quarry Gate', 434, -527), at('Canyon Road', 262, -587.5)],
  },
  'rw-night-shift': { laps: 4 },
  'rw-express': {
    checkpoints: [at('Haddock Way', -760, 650), at('Long Quay South', -872, 540), at('Flashpoint Road', -780, 440), at('Half a Ship', -700, 340), at('MV Roughly Seaworthy', -700, 200, { y: 2.6, radius: 14 }), at('Spreader Street', -700, 40), at('Coldish Storage', -610, -108, { radius: 15 }), at('Returns Desk', -470, -293), at('Back of Beyond', -480, 40), at('Demurrage Drive', -700, -8), at('Crane Row', -872, -97), at('Cold Storage Road', -700, -208), at('West Gate', -690, -495), at('The Lizard', -590, -606), at('The Croquet Hoop', -388, -580)],
  },
  'candy-last-resort': {
    checkpoints: [at('Old Town', -72, 562), at('Grand Parade', 60, 664), at('The End of the Pier', 60, 958, { y: 4.4 }), at('Brain Freeze', 288, 756), at('Taffy Hill', 504, 558), at('Lighthouse Bend', 640, 702), at('Coast Road', 792, 470), at('Long Way Down', 845, 213), at('Look-out', 768, -8, { radius: 17 }), at('The Dam', 800, -200), at('Gatehouse', 772, -330)],
  },
  'gravity-assisted': {
    start: { x: 567.8, y: 57.9, z: -707.3, heading: 1.268 }, checkpoints: [at('Scenic Drop', 232, -744.8), at('No Refunds', -20, -721), at('Very Short Cut', -350, -687.3), at('The Bend', -692, -743), at('West Gate', -690, -495, { radius: 16 }), at('The Lizard', -590, -606), at('Arroyo Road', -452, -450), at('Back Way Out', -434, -335), at('Dockview', -480, -183), at('Tollgate', -474, 230), at('Scarecrow Mile', -419, 427)],
  },
};
/** Short cuts the player's sign knows in this race: the others take them in every lap, and round the block it is half as far again. Everywhere else they are for those who find them. */
export const SHOWN: Record<string, readonly string[]> = { 'rw-bridge-too-short': ['MV Roughly Seaworthy', 'Lost in Transit'], 'candy-needlework': ['The Thread', 'Dodge This'] };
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
  all.sort((a, b) => a.level - b.level); const made = { n: data.length, all, byId: new Map(all.map((e) => [e.id, e])) }; lists.set(world.lanes, made); deal(all); /* which level opens which race: src/tasks/economy.ts */ return made;
}
