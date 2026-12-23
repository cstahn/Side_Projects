/**
 * EVENTS: everything you can start, as data. The menu reads id, mode, name, blurb, district and level (the same rows as
 * EVENTS in src/tasks/economy.ts; tests/modes-course.test.ts checks that both lists agree); the modes read the rest.
 * Where a race goes is not in here: checkpoints come from races.ts and from the districts.
 */
import type { DistrictId, ModeId } from '../core/types';
import type { RivalKey } from '../rivals/drivers';
import type { RaceDef } from '../world/districts/data';

export type Weather = 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'fog' | 'storm';
export interface EventDef {
  id: string; mode: ModeId; name: string; blurb: string; district: DistrictId; level: number;
  /** Race: the checkpoints. Filled by racesOf() in races.ts, which also knows the races of every district. */ race?: RaceDef; /** One against one: whose ladder this is. */ duel?: RivalKey; /** Starts rolling from where the cars are, without the opening shot. */ here?: boolean;
  /** Pile-Up and Arena: spawn name to use when the map has it. */ place?: string;
  /** Who turns up. */ rivals?: RivalKey[];
  /**
   * What the three stars ask for.
   *  - race: the points that earn an extra star (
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
  { id: RUSH, mode: 'roam', name: 'Midnight Rush', district: 'glasshouse', level: 1, blurb: 'Two minutes. As much as you can bank.', traffic: 1.15, hour: 23.9, weather: 'drizzle', time: 120, jobs: true, goals: [70000, 180000, 350000] },

  // ---------------------------------------------------------------- Glasshouse, downtown
  {
    id: 'race-glass', mode: 'race', name: 'Glass Half Empty', district: 'glasshouse', level: 1, blurb: 'Three laps of expensive windows.', traffic: 0.55, hour: 23.5, weather: 'drizzle', rivals: ALL,
  },
  { id: 'pile-cross', mode: 'pileup', name: 'Four-Way Stop', district: 'glasshouse', level: 1, blurb: 'Nobody stops.', place: 'pileup_glasshouse', traffic: 0.8, hour: 0.5, weather: 'drizzle', heavies: 0.12, goals: [40000, 180000, 420000] },
  {
    id: 'race-glass2', mode: 'race', name: 'Corner Office', district: 'glasshouse', level: 9, blurb: 'Tight, tall and full of glass.', traffic: 0.7, hour: 2, weather: 'cloudy', later: { at: 35, weather: 'rain' }, rivals: ALL, jobs: true,
  },
  { id: 'pile-mall', mode: 'pileup', name: 'Everything Must Go', district: 'glasshouse', level: 17, blurb: 'Closing-down sale. Very closing. Very down.', place: 'pileup_mall', traffic: 1, hour: 21, weather: 'clear', heavies: 0.2, goals: [90000, 260000, 600000] },

  // ---------------------------------------------------------------- Rustwater, the docks
  { id: 'arena-bowl', mode: 'arena', name: 'The Bowl', district: 'redrock', level: 2, blurb: 'Three minutes, seven cars, most points wins. The wrecked come back.', place: 'arena', traffic: 0, hour: 0, weather: 'clear', time: 180, rivals: ALL, goals: [800, 4000, 9000] },
  { id: 'race-rust', mode: 'race', name: 'Rust Hour', district: 'rustwater', level: 2, blurb: 'Cranes on the left, water on the right.', traffic: 0.5, hour: 1, weather: 'fog', rivals: ALL, jobs: true },
  { id: 'pile-docks', mode: 'pileup', name: 'Container Error', district: 'rustwater', level: 5, blurb: 'Lorries, a crossroads, a full tank.', place: 'pileup_rustwater', traffic: 0.8, hour: 3, weather: 'fog', heavies: 0.35, goals: [80000, 230000, 520000] },
  { id: 'arena-heavy', mode: 'arena', name: 'Heavy Company', district: 'redrock', level: 8, blurb: 'The Bowl again, and big lorries keep driving in. They pay best.', place: 'arena', traffic: 0, hour: 15.5, weather: 'clear', time: 180, heavies: 1, rivals: ALL, goals: [1200, 4500, 9000] },
  { id: 'race-rust2', mode: 'race', name: 'Dock Block', district: 'rustwater', level: 13, blurb: 'The bridge may or may not be there.', traffic: 0.7, hour: 4, weather: 'rain', later: { at: 50, weather: 'storm' }, rivals: ALL, jobs: true },
  { id: 'arena-last', mode: 'arena', name: 'Overkill Invitational', district: 'redrock', level: 24, blurb: 'Three minutes of storm, lorries and everyone who hates you. Most points wins.', place: 'arena', traffic: 0, hour: 0, weather: 'storm', time: 180, heavies: 1, rivals: ALL, goals: [2000, 6000, 12000] },
  { id: 'pile-fuel', mode: 'pileup', name: 'Premium Unleaded', district: 'rustwater', level: 25, blurb: 'The fuel depot was a mistake.', place: 'pileup_fuel', traffic: 1.1, hour: 5, weather: 'cloudy', heavies: 0.4, goals: [140000, 380000, 850000] },

  // ---------------------------------------------------------------- Candy Coast, the boardwalk
  { id: 'race-candy', mode: 'race', name: 'Sugar Rush', district: 'candy', level: 1, blurb: 'Along the beach, round the houses, round again.', traffic: 0.6, hour: 13.5, weather: 'clear', rivals: ALL, jobs: true },
  { id: 'pile-pier', mode: 'pileup', name: 'Boardwalk Tax', district: 'candy', level: 10, blurb: 'Stalls count as damages.', place: 'pileup_candy', traffic: 0.9, hour: 22, weather: 'clear', heavies: 0.15, goals: [80000, 220000, 500000] },
  { id: 'arena-storm', mode: 'arena', name: 'Foul Weather Friends', district: 'redrock', level: 15, blurb: 'The Bowl, wet, with lightning. Most points wins.', place: 'arena', traffic: 0, hour: 1, weather: 'storm', time: 180, rivals: ALL, goals: [1500, 5000, 10000] },
  { id: 'race-candy2', mode: 'race', name: 'Pier Pressure', district: 'candy', level: 18, blurb: 'Fast, narrow, wooden.', traffic: 0.7, hour: 20.5, weather: 'cloudy', later: { at: 60, weather: 'storm' }, rivals: ALL, jobs: true },

  // ---------------------------------------------------------------- Redrock, the canyon
  { id: 'race-red', mode: 'race', name: 'Red Eye', district: 'redrock', level: 6, blurb: 'Canyon run with a great deal of cliff.', traffic: 0.4, hour: 4.8, weather: 'clear', rivals: ALL, jobs: true },
  { id: 'pile-canyon', mode: 'pileup', name: 'Rock Bottom', district: 'redrock', level: 12, blurb: 'A long way down to the junction.', place: 'pileup_redrock', traffic: 0.9, hour: 1.5, weather: 'clear', heavies: 0.25, goals: [90000, 250000, 560000] },
  { id: 'pile-tunnel', mode: 'pileup', name: 'Tunnel Vision', district: 'redrock', level: 20, blurb: 'One way in. Many ways to pay.', place: 'pileup_tunnel', traffic: 1, hour: 3, weather: 'fog', heavies: 0.25, goals: [110000, 300000, 680000] },
  { id: 'race-red2', mode: 'race', name: 'Loose Gravel', district: 'redrock', level: 23, blurb: 'The quarry road, at night, in rain.', traffic: 0.5, hour: 2.5, weather: 'rain', rivals: ALL, jobs: true },

  // ---------------------------------------------------------------- the whole bay
  { id: 'race-ring', mode: 'race', name: 'The Write-Off', district: 'glasshouse', level: 28, blurb: 'All four districts. The whole ring.', traffic: 0.8, hour: 0, weather: 'cloudy', later: { at: 75, weather: 'storm' }, rivals: ALL, jobs: true },
];

/** The big PLAY button drops a new player into the rush. The first two runs of a save (of any kind, as they count in stats.runs) are driven in the last sun of a clear, dry afternoon,
 *  so that everybody has seen the city before it gets dark. The same event with the same stars and the same record; only the light and the name on the screen are others: the rest is read through from the row above. */
const SUNDOWN: EventDef = Object.assign(Object.create(EVENTS.find((e) => e.id === RUSH)!), { name: 'Sundown Rush', hour: 16.8, weather: 'clear' });
export const sunny = (runs: number): boolean => runs < 2;
/** The rush as somebody with so many runs gets to see it. Every other event stays as it is. */
export const rushFor = (e: EventDef, runs: number): EventDef => (e.id === RUSH && sunny(runs) ? SUNDOWN : e);

/** What the clock on the wall means for the eyes. Words for cards and lists; the icons have the same names. */
export type Light = 'morning' | 'day' | 'sunset' | 'night';
export const lightAt = (h: number): Light => (h < 5.4 || h >= 19 ? 'night' : h < 9 ? 'morning' : h < 16.5 ? 'day' : 'sunset');

export const eventById = (id: string | undefined): EventDef | undefined => EVENTS.find((e) => e.id === id);
/** How well the others drive tonight. They never cheat; early on they simply have not warmed up. */
export const tierFor = (e: EventDef, level: number): 'easy' | 'normal' | 'hard' => (level < 4 && e.level < 6 ? 'easy' : e.level >= 20 ? 'hard' : 'normal');

/** How much the field waits for you, 0..1: all of it in your first three races, then less with every level of the event, nothing at the top. */
export function mercyFor(e: EventDef, d: { events: Record<string, { place?: number; stars?: number } | undefined> }): number {
  if (e.duel) return [0.55, 0.3, 0.1][Math.min(2, d.events[`duel-${e.duel}`]?.stars ?? 0)];
  const raced = Object.keys(d.events).filter((k) => !/^(roam|rush|pile|crash|arena)/.test(k) && d.events[k]?.place).length; return e.level <= 6 && raced < 3 ? 1 : 0.9 * Math.pow(Math.max(0, 1 - e.level / 26), 1.4);
}

/** What a start request means. Unknown ids fall back to the first event of that mode, so a typo never leaves you without a game. */
export function pickEvent(mode: ModeId, id?: string): EventDef {
  if (mode === 'roam') return eventById(id === 'free' ? FREE : id === undefined ? RUSH : id) ?? eventById(RUSH)!;
  const e = eventById(id); return e && e.mode === mode ? e : EVENTS.find((x) => x.mode === mode)!;
}

/** What the three stars ask for, in words, for event cards and the results screen. */
export function starText(e: EventDef): [string, string, string] {
  const n = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1000 ? `${Math.round(x / 100) / 10}K` : String(x)), g = e.goals ?? [0, 0, 0];
  if (e.mode === 'race') return ['FINISH', 'PODIUM', 'WIN IT'];
  if (e.mode === 'pileup') return [`$${n(g[0])} BILL`, `$${n(g[1])} BILL`, `$${n(g[2])} BILL`];
  if (e.mode === 'arena') return [`${n(g[0])} POINTS OR TOP 4`, `${n(g[1])} POINTS OR WIN`, `${n(g[2])} POINTS OR WIN UNWRECKED`]; // the same rules as Arena.result()
  return [`${n(g[0])} POINTS`, `${n(g[1])} POINTS`, `${n(g[2])} POINTS`];
}
