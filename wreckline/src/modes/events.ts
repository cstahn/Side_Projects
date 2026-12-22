/**
 * EVENTS: everything you can start, as data. The menu reads id, mode, name, blurb, district and level (the same rows as
 * EVENTS in src/tasks/economy.ts; tests/modes-course.test.ts checks that both lists agree); the modes read the rest.
 *
 * Courses: `made` is drawn by hand on junction names (see the district files), `auto` describes something alike for streets
 * that do not exist yet. When a district lands, add a `made` course and nothing else has to change.
 */
import type { DistrictId, ModeId } from '../core/types';
import type { RivalKey } from '../rivals/drivers';
import type { RaceDef } from '../world/districts/data';
import type { CoursePlan } from './courses';

export type Weather = 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'fog' | 'storm';
export interface EventDef {
  id: string; mode: ModeId; name: string; blurb: string; district: DistrictId; level: number;
  /** Race: the checkpoints. Filled by racesOf() in races.ts, which also knows the races of every district. */ race?: RaceDef; /** One against one: whose ladder this is. */ duel?: RivalKey; /** Starts rolling from where the cars are, without the opening shot. */ here?: boolean;
  /** Old fixed courses, only for thumbnails until the interface reads `race`. */ course?: CoursePlan;
  /** Pile-Up and Arena: spawn name to use when the map has it. */ place?: string;
  /** Who turns up. */ rivals?: RivalKey[];
  /**
   * What the three stars ask for.
   *  - race: the points that earn an extra star (goals[0]); the places are always 1st, podium, finish
   *  - arena: arena points for 1, 2 and 3 stars (winning and staying whole count too)
   *  - pile-up: the bill in dollars; roam: banked points
   */
  goals?: [number, number, number];
  /** 0..1.5 */ traffic: number;
  /** Clock on the wall, 0..24 */ hour: number; weather: Weather;
  /** The weather turns while you are at it. */ later?: { at: number; weather: Weather };
  /** Seconds, for modes with a clock. */ time?: number;
  /** Heavies wanted among the pods that feed a pile-up, 0..1. */ heavies?: number;
  /** Side jobs may turn up. Not in your very first race: that one has enough going on. */ jobs?: boolean;
}

const ALL: RivalKey[] = ['nana', 'dex', 'moose', 'prudence', 'kid', 'accountant'];
export const RUSH = 'rush', FREE = 'roam';

export const EVENTS: readonly EventDef[] = [
  // ---------------------------------------------------------------- free roam
  { id: FREE, mode: 'roam', name: 'Splinter Bay', district: 'glasshouse', level: 1, blurb: 'The whole city. No plan.', traffic: 1, hour: 0.2, weather: 'clear', jobs: true },
  { id: RUSH, mode: 'roam', name: 'Midnight Rush', district: 'glasshouse', level: 1, blurb: 'Two minutes. As much as you can bank.', traffic: 1.15, hour: 23.9, weather: 'drizzle', time: 120, jobs: true, goals: [20000, 90000, 260000] },

  // ---------------------------------------------------------------- Glasshouse, downtown
  {
    id: 'race-glass', mode: 'race', name: 'Glass Half Empty', district: 'glasshouse', level: 1, blurb: 'Three laps of expensive windows.', traffic: 0.55, hour: 23.5, weather: 'drizzle', rivals: ALL, goals: [50000, 60000, 90000],
    course: {
      made: { // up Meridian, left on Halogen, down Tanner, back along Canal Row
        laps: 3, via: ['sm', 'mm', 'nm', 'nw', 'mw', 'sw'], start: 58,
        shortcuts: [{ id: 'plaza', name: 'Picture Palace Plaza', risk: 0.55, kind: 'yard', half: 6, points: PLAZA() }],
        routeBreaker: { id: 'plaza-way', name: 'Through the Plaza', setPiece: 'crane', half: 7, points: PLAZA() },
      },
      auto: { laps: 3, length: 900, seed: 1 },
    },
  },
  { id: 'pile-cross', mode: 'pileup', name: 'Four-Way Stop', district: 'glasshouse', level: 1, blurb: 'Nobody stops.', place: 'pileup_glasshouse', traffic: 0.8, hour: 0.5, weather: 'drizzle', heavies: 0.12, goals: [40000, 180000, 420000] },
  {
    id: 'race-glass2', mode: 'race', name: 'Corner Office', district: 'glasshouse', level: 9, blurb: 'Tight, tall and full of glass.', traffic: 0.7, hour: 2, weather: 'cloudy', later: { at: 35, weather: 'rain' }, rivals: ALL, jobs: true, goals: [45000, 90000, 140000],
    course: {
      made: { // all four blocks, eight corners, straight through the middle once
        laps: 3, via: ['sw', 'sm', 'se', 'me', 'ne', 'nm', 'mm', 'mw'], start: 72,
        routeBreaker: { id: 'site-way', name: 'Through the Building Site', setPiece: 'crane', half: 5, points: [{ x: 103, z: -113 }, { x: 95, z: -101 }, { x: 94, z: -84 }, { x: 94, z: -58 }, { x: 94, z: -34 }, { x: 93, z: -17 }, { x: 80, z: -4 }, { x: 62, z: -2.6 }, { x: 30, z: -1.2 }, { x: -2, z: 0 }, { x: -40, z: 3.4 }] },
      },
      auto: { laps: 3, length: 1200, seed: 7 },
    },
  },
  { id: 'pile-mall', mode: 'pileup', name: 'Everything Must Go', district: 'glasshouse', level: 17, blurb: 'Closing-down sale. Very closing. Very down.', place: 'pileup_mall', traffic: 1, hour: 21, weather: 'clear', heavies: 0.2, goals: [90000, 260000, 600000] },

  // ---------------------------------------------------------------- Rustwater, the docks
  { id: 'arena-bowl', mode: 'arena', name: 'The Bowl', district: 'rustwater', level: 2, blurb: 'Three minutes. Seven cars. No road.', place: 'arena', traffic: 0, hour: 0, weather: 'clear', time: 180, rivals: ALL, goals: [1200, 4000, 8500] },
  { id: 'race-rust', mode: 'race', name: 'Rust Hour', district: 'rustwater', level: 2, blurb: 'Cranes on the left, water on the right.', traffic: 0.5, hour: 1, weather: 'fog', rivals: ALL, jobs: true, goals: [30000, 60000, 90000], course: { auto: { laps: 3, length: 1500, seed: 2 } } },
  { id: 'pile-docks', mode: 'pileup', name: 'Container Error', district: 'rustwater', level: 5, blurb: 'Lorries, a crossroads, a full tank.', place: 'pileup_rustwater', traffic: 0.8, hour: 3, weather: 'fog', heavies: 0.35, goals: [80000, 230000, 520000] },
  { id: 'arena-heavy', mode: 'arena', name: 'Heavy Company', district: 'rustwater', level: 8, blurb: 'Gold stripes join in.', place: 'arena', traffic: 0, hour: 2, weather: 'cloudy', time: 180, heavies: 1, rivals: ALL, goals: [2500, 6500, 12000] },
  { id: 'race-rust2', mode: 'race', name: 'Dock Block', district: 'rustwater', level: 13, blurb: 'The bridge may or may not be there.', traffic: 0.7, hour: 4, weather: 'rain', later: { at: 50, weather: 'storm' }, rivals: ALL, jobs: true, goals: [50000, 100000, 150000], course: { auto: { laps: 3, length: 1900, seed: 9 } } },
  { id: 'arena-last', mode: 'arena', name: 'Overkill Invitational', district: 'rustwater', level: 24, blurb: 'Everyone who hates you, in one place.', place: 'arena', traffic: 0, hour: 0, weather: 'storm', time: 180, heavies: 1, rivals: ALL, goals: [4000, 9000, 16000] },
  { id: 'pile-fuel', mode: 'pileup', name: 'Premium Unleaded', district: 'rustwater', level: 25, blurb: 'The fuel depot was a mistake.', place: 'pileup_fuel', traffic: 1.1, hour: 5, weather: 'cloudy', heavies: 0.4, goals: [140000, 380000, 850000] },

  // ---------------------------------------------------------------- Candy Coast, the boardwalk
  { id: 'race-candy', mode: 'race', name: 'Sugar Rush', district: 'candy', level: 4, blurb: 'Boardwalk sprint. Mind the ferris wheel.', traffic: 0.6, hour: 21.5, weather: 'clear', rivals: ALL, jobs: true, goals: [30000, 60000, 90000], course: { auto: { laps: 0, length: 2600, seed: 3 } } },
  { id: 'pile-pier', mode: 'pileup', name: 'Boardwalk Tax', district: 'candy', level: 10, blurb: 'Stalls count as damages.', place: 'pileup_candy', traffic: 0.9, hour: 22, weather: 'clear', heavies: 0.15, goals: [80000, 220000, 500000] },
  { id: 'arena-storm', mode: 'arena', name: 'Foul Weather Friends', district: 'candy', level: 15, blurb: 'The Bowl, wet, with lightning.', place: 'arena', traffic: 0, hour: 1, weather: 'storm', time: 180, rivals: ALL, goals: [3000, 7500, 14000] },
  { id: 'race-candy2', mode: 'race', name: 'Pier Pressure', district: 'candy', level: 18, blurb: 'Fast, narrow, wooden.', traffic: 0.7, hour: 20.5, weather: 'cloudy', later: { at: 60, weather: 'storm' }, rivals: ALL, jobs: true, goals: [55000, 110000, 170000], course: { auto: { laps: 3, length: 1800, seed: 11 } } },

  // ---------------------------------------------------------------- Redrock, the canyon
  { id: 'race-red', mode: 'race', name: 'Red Eye', district: 'redrock', level: 6, blurb: 'Canyon run with a great deal of cliff.', traffic: 0.4, hour: 4.8, weather: 'clear', rivals: ALL, jobs: true, goals: [35000, 70000, 110000], course: { auto: { laps: 0, length: 3200, seed: 4 } } },
  { id: 'pile-canyon', mode: 'pileup', name: 'Rock Bottom', district: 'redrock', level: 12, blurb: 'A long way down to the junction.', place: 'pileup_redrock', traffic: 0.9, hour: 1.5, weather: 'clear', heavies: 0.25, goals: [90000, 250000, 560000] },
  { id: 'pile-tunnel', mode: 'pileup', name: 'Tunnel Vision', district: 'redrock', level: 20, blurb: 'One way in. Many ways to pay.', place: 'pileup_tunnel', traffic: 1, hour: 3, weather: 'fog', heavies: 0.25, goals: [110000, 300000, 680000] },
  { id: 'race-red2', mode: 'race', name: 'Loose Gravel', district: 'redrock', level: 23, blurb: 'The quarry road, at night, in rain.', traffic: 0.5, hour: 2.5, weather: 'rain', rivals: ALL, jobs: true, goals: [60000, 120000, 190000], course: { auto: { laps: 3, length: 2000, seed: 12 } } },

  // ---------------------------------------------------------------- the whole bay
  { id: 'race-ring', mode: 'race', name: 'The Wreckline', district: 'glasshouse', level: 28, blurb: 'All four districts. The whole ring.', traffic: 0.8, hour: 0, weather: 'cloudy', later: { at: 75, weather: 'storm' }, rivals: ALL, jobs: true, goals: [90000, 180000, 280000], course: { auto: { laps: 1, length: 6000, seed: 28, via: ['rustwater', 'redrock', 'candy'] } } },
];

/** The diagonal from the centre crossing past the fountain to Halogen Street. */
function PLAZA(): { x: number; z: number }[] { return [{ x: -1, z: 7 }, { x: -7, z: -6 }, { x: -17, z: -17 }, { x: -32, z: -36 }, { x: -44, z: -56 }, { x: -56, z: -78 }, { x: -67, z: -97 }, { x: -80, z: -107 }, { x: -98, z: -108 }]; }

export const eventById = (id: string | undefined): EventDef | undefined => EVENTS.find((e) => e.id === id);
/** How well the others drive tonight. They never cheat; early on they simply have not warmed up. */
export const tierFor = (e: EventDef, level: number): 'easy' | 'normal' | 'hard' => (level < 4 && e.level < 6 ? 'easy' : e.level >= 20 ? 'hard' : 'normal');

/** What a start request means. Unknown ids fall back to the first event of that mode, so a typo never leaves you without a game. */
export function pickEvent(mode: ModeId, id?: string): EventDef {
  if (mode === 'roam') return eventById(id === 'free' ? FREE : id === undefined ? RUSH : id) ?? eventById(RUSH)!;
  const e = eventById(id); return e && e.mode === mode ? e : EVENTS.find((x) => x.mode === mode)!;
}

/** What the three stars ask for, in words, for event cards and the results screen. */
export function starText(e: EventDef): [string, string, string] {
  const n = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1000 ? `${Math.round(x / 100) / 10}K` : String(x)), g = e.goals ?? [0, 0, 0];
  if (e.mode === 'race') return ['FINISH', 'PODIUM', `WIN, OR BANK ${n(g[0])}`];
  if (e.mode === 'pileup') return [`$${n(g[0])} BILL`, `$${n(g[1])} BILL`, `$${n(g[2])} BILL`];
  return [`${n(g[0])} POINTS`, `${n(g[1])} POINTS`, `${n(g[2])} POINTS`];
}
