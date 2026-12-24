/**
 * Progress: levels, what they unlock, scrap, paint and upgrades. Plain data and plain functions; the only state is the save.
 *
 * Yardstick (tests/score-economy.test.ts plays it through): a newcomer gets the first car within 10 minutes,
 * a typical player owns all fourteen after about 6 hours including menus, by levels alone; whoever goes for the tasks is a good deal faster.
 *
 *  - Notoriety never goes down and is never spent. Levels unlock events, and vehicles for those who have not done the vehicle's own task yet, for free.
 *  - Scrap is spent on paint and three upgrade lines per car. The first upgrade is affordable after the first run.
 */
import type { DistrictId, ModeId } from '../core/types';
import type { ISave, RunResult, SaveData } from '../core/contracts';

// ------------------------------------------------------------------ levels
export const MAX_LEVEL = 40;
const FIRST_STEP = 1000, STEP_GROWTH = 680;
/** Total notoriety needed to be at `level` (level 1 needs nothing). */
export const levelAt = (level: number): number => {
  const n = Math.max(0, Math.min(MAX_LEVEL, level) - 1);
  return FIRST_STEP * n + (STEP_GROWTH * n * (n - 1)) / 2;
};
export function levelFor(notoriety: number): number {
  let l = 1;
  while (l < MAX_LEVEL && notoriety >= levelAt(l + 1)) l++;
  return l;
}
/** For the bar in menus: how far into the current level. */
export function levelProgress(notoriety: number): { level: number; into: number; need: number; share: number } {
  const level = levelFor(notoriety), a = levelAt(level), need = level >= MAX_LEVEL ? 0 : levelAt(level + 1) - a, into = Math.max(0, notoriety - a);
  return { level, into, need, share: need ? Math.min(1, into / need) : 1 };
}
export const levelGift = (level: number) => 100 + 20 * level;

// ------------------------------------------------------------------ cars
/** What wins a vehicle. `have` reads it from the save; reaching `level` always works too, so nobody is ever stuck. */
export interface CarTask { text: string; need: number; have(d: SaveData): number }
export interface CarUnlock { id: string; name: string; level: number; task?: CarTask }
/** The gates of the dirt tracks (src/world/districts/wilds-data.ts). Any six of them will do: when the plan was made there were six. */
export const DIRT_GATES = ['gate-scarecrow', 'gate-smugglers', 'gate-drain', 'gate-derby', 'gate-goat', 'gate-back', 'gate-owl', 'gate-firefly', 'gate-keeper'] as const;
export type Tally = 'traffic' | 'duels' | 'tasks' | 'wins' | 'repo';
const tally = (k: Tally) => (d: SaveData): number => d.tally?.[k] ?? 0;
/** Events (by the start of their id) in which at least this many stars or medals were won. */
const starred = (stars: number, id = '') => (d: SaveData): number => { let n = 0; for (const k in d.events) if (k.startsWith(id) && d.events[k].stars >= stars) n++; return n; };
/** All fourteen, in the order of docs/VEHICLES-v0.1.md. Beating a rival three times also wins the one they drive (src/modes/duel.ts). */
export const CARS: readonly CarUnlock[] = [
  { id: 'rivet', name: 'RIVET', level: 1 },
  { id: 'pico', name: 'PICO', level: 3 },
  { id: 'tusk', name: 'TUSK', level: 7, task: { text: 'Wreck 60 cars in traffic', need: 60, have: tally('traffic') } },
  { id: 'dunerat', name: 'DUNE RAT', level: 11, task: { text: 'Land 8 big jumps', need: 8, have: (d) => d.found.reduce((n, f) => n + (/(^|-)jump-/.test(f) ? 1 : 0), 0) } },
  { id: 'oldflame', name: 'OLD FLAME', level: 13, task: { text: 'Win 5 duels', need: 5, have: tally('duels') } },
  { id: 'meter', name: 'FARE ENOUGH', level: 15, task: { text: 'Finish 10 side tasks', need: 10, have: tally('tasks') } },
  { id: 'vesper', name: 'VESPER', level: 17, task: { text: 'Win 5 races', need: 5, have: tally('wins') } },
  { id: 'towtruck', name: 'FINAL NOTICE', level: 19, task: { text: 'Win the Repo Men job 3 times', need: 3, have: tally('repo') } },
  { id: 'ballast', name: 'BALLAST', level: 22, task: { text: '2 stars in 2 arena events', need: 2, have: starred(2, 'arena-') } },
  { id: 'highchair', name: 'HIGH CHAIR', level: 24, task: { text: 'Take the gate on 6 dirt tracks', need: 6, have: (d) => DIRT_GATES.reduce((n, g) => n + (d.found.includes(g) ? 1 : 0), 0) } },
  { id: 'lastsupper', name: 'LAST SUPPER', level: 26, task: { text: 'Find 45 hidden things', need: 45, have: (d) => d.found.length } },
  { id: 'nightbus', name: 'NIGHT SERVICE', level: 28, task: { text: 'Silver at 4 crash sites', need: 4, have: starred(2, 'crash-') } },
  { id: 'switchblade', name: 'SWITCHBLADE', level: 30, task: { text: '3 stars in 12 events', need: 12, have: starred(3) } },
  { id: 'premium', name: 'PREMIUM', level: 32, task: { text: 'Gold at 5 crash sites', need: 5, have: starred(3, 'crash-') } },
];
export const STARTER = CARS[0].id;
export const carEarned = (d: SaveData, c: CarUnlock): boolean => d.level >= c.level || (!!c.task && c.task.have(d) >= c.task.need);
/** One line for a locked car in the garage. Empty when it is owned. */
export function carHint(d: SaveData, id: string): string {
  const c = CARS.find((x) => x.id === id);
  if (!c || d.owned.includes(id)) return '';
  return c.task ? `${c.task.text} (${c.task.have(d)} so far) or reach level ${c.level}` : `Reach level ${c.level}`;
}

// ------------------------------------------------------------------ events
export interface EventUnlock { id: string; mode: ModeId; name: string; district: DistrictId; level: number; blurb: string }
export const EVENTS: readonly EventUnlock[] = [
  { id: 'roam', mode: 'roam', name: 'Splinter Bay', district: 'glasshouse', level: 1, blurb: 'The whole city. No plan.' },
  { id: 'race-glass', mode: 'race', name: 'Glass Half Empty', district: 'glasshouse', level: 1, blurb: 'Three laps of expensive windows.' },
  { id: 'pile-cross', mode: 'pileup', name: 'Four-Way Stop', district: 'glasshouse', level: 1, blurb: 'Nobody stops.' },
  { id: 'arena-bowl', mode: 'arena', name: 'The Bowl', district: 'redrock', level: 2, blurb: 'Three minutes, seven cars, most points wins. The wrecked come back.' },
  { id: 'race-rust', mode: 'race', name: 'Rust Hour', district: 'rustwater', level: 2, blurb: 'Cranes on the left, water on the right.' },
  { id: 'race-candy', mode: 'race', name: 'Sugar Rush', district: 'candy', level: 1, blurb: 'Along the beach, round the houses, round again.' },
  { id: 'pile-docks', mode: 'pileup', name: 'Container Error', district: 'rustwater', level: 5, blurb: 'Lorries, a crossroads, a full tank.' },
  { id: 'race-red', mode: 'race', name: 'Red Eye', district: 'redrock', level: 6, blurb: 'Canyon run with a great deal of cliff.' },
  { id: 'arena-heavy', mode: 'arena', name: 'Heavy Company', district: 'redrock', level: 8, blurb: 'The Bowl again, and big lorries keep driving in. They pay best.' },
  { id: 'race-glass2', mode: 'race', name: 'Corner Office', district: 'glasshouse', level: 9, blurb: 'Tight, tall and full of glass.' },
  { id: 'pile-pier', mode: 'pileup', name: 'Boardwalk Tax', district: 'candy', level: 10, blurb: 'Stalls count as damages.' },
  { id: 'pile-canyon', mode: 'pileup', name: 'Rock Bottom', district: 'redrock', level: 12, blurb: 'A long way down to the junction.' },
  { id: 'race-rust2', mode: 'race', name: 'Dock Block', district: 'rustwater', level: 13, blurb: 'The bridge may or may not be there.' },
  { id: 'arena-storm', mode: 'arena', name: 'Foul Weather Friends', district: 'redrock', level: 15, blurb: 'The Bowl, wet, with lightning. Most points wins.' },
  { id: 'pile-mall', mode: 'pileup', name: 'Everything Must Go', district: 'glasshouse', level: 17, blurb: 'Closing-down sale. Very closing. Very down.' },
  { id: 'race-candy2', mode: 'race', name: 'Pier Pressure', district: 'candy', level: 18, blurb: 'Fast, narrow, wooden.' },
  { id: 'pile-tunnel', mode: 'pileup', name: 'Tunnel Vision', district: 'redrock', level: 20, blurb: 'One way in. Many ways to pay.' },
  { id: 'race-red2', mode: 'race', name: 'Loose Gravel', district: 'redrock', level: 23, blurb: 'The quarry road, at night, in rain.' },
  { id: 'arena-last', mode: 'arena', name: 'Overkill Invitational', district: 'redrock', level: 24, blurb: 'Three minutes of storm, lorries and everyone who hates you. Most points wins.' },
  { id: 'pile-fuel', mode: 'pileup', name: 'Premium Unleaded', district: 'rustwater', level: 25, blurb: 'The fuel depot was a mistake.' },
  { id: 'race-ring', mode: 'race', name: 'The Write-Off', district: 'glasshouse', level: 28, blurb: 'All four districts. The whole ring.' },
];
export const eventOpen = (d: SaveData, id: string) => { const e = EVENTS.find((x) => x.id === id); return !e || d.level >= e.level; };

// ------------------------------------------------------------------ paint
/** Colours of real car paint (v0.2): deep, never neon. The save keeps colours as '#rrggbb'. Underglow '#000000' means none. Paying resprays one slot of one car. */
export interface Paint { id: string; name: string; hex: string; price: number; level: number }
const P = (id: string, name: string, hex: string, price = 0, level = 1): Paint => ({ id, name, hex, price, level });
export const PAINTS: readonly Paint[] = [
  P('exit', 'Fire Exit', '#a8200f'), P('sodium', 'Street Lamp', '#c9560f'), P('ink', 'Wet Tarmac', '#16181c'), P('bone', 'Bone', '#d9d5cb'), P('steel', 'Bare Steel', '#83888c'),
  P('stop', 'Stop Light', '#9e0e18', 60), P('pool', 'Night Pool', '#13688f', 60), P('volt', 'High Voltage', '#dcb511', 60), P('moss', 'Dock Moss', '#46553f', 60),
  P('plum', 'Bruised Plum', '#41244f', 120, 4), P('flamingo', 'Lawn Flamingo', '#b64a72', 120, 5), P('mint', 'Mint Condition', '#86b8a6', 120, 8),
  P('petrol', 'Petrol', '#0e3a44', 180, 10), P('blued', 'Blued Steel', '#40587a', 180, 11), P('rust', 'Honest Rust', '#7d3c1f', 180, 12), P('toxic', 'Toxic Asset', '#93b41e', 240, 14),
  P('deep', 'Deep End', '#14307f', 240, 16), P('copper', 'Stolen Copper', '#a9663f', 320, 19), P('ghost', 'Ghost Lilac', '#a29fb0', 320, 21),
  P('void', 'Void', '#08080a', 400, 27), P('trophy', 'Trophy Gold', '#b88c30', 600, 29),
];
export const GLOWS: readonly Paint[] = [
  P('none', 'No underglow', '#000000'), P('cyan', 'Cyan', '#29e0ff', 50), P('magenta', 'Magenta', '#ff2e9a', 50), P('amber', 'Amber', '#ffb52e', 50),
  P('green', 'Lime', '#7dff6a', 100, 6), P('violet', 'Violet', '#9a5cff', 100, 9), P('red', 'Hot Coil', '#ff3b2f', 150, 13), P('white', 'Showroom', '#f4f7ff', 150, 18),
];
export type PaintSlot = 'a' | 'b' | 'glow';
export const STOCK: Record<string, { a: string; b: string; glow: string }> = {
  rivet: { a: '#a8200f', b: '#d9d5cb', glow: '#000000' }, pico: { a: '#dcb511', b: '#16181c', glow: '#000000' },
  tusk: { a: '#46553f', b: '#16181c', glow: '#000000' }, vesper: { a: '#41244f', b: '#a29fb0', glow: '#000000' },
  dunerat: { a: '#d9d5cb', b: '#16181c', glow: '#000000' }, ballast: { a: '#83888c', b: '#b88c30', glow: '#000000' },
  switchblade: { a: '#40587a', b: '#9e0e18', glow: '#000000' }, lastsupper: { a: '#d9d5cb', b: '#b64a72', glow: '#000000' },
  oldflame: { a: '#0e3a44', b: '#a9663f', glow: '#000000' }, meter: { a: '#dcb511', b: '#16181c', glow: '#000000' },
  towtruck: { a: '#14307f', b: '#dcb511', glow: '#000000' }, highchair: { a: '#13688f', b: '#93b41e', glow: '#000000' },
  nightbus: { a: '#14307f', b: '#d9d5cb', glow: '#000000' }, premium: { a: '#9e0e18', b: '#d9d5cb', glow: '#000000' },
};
/** The same paints in v0.1, when they still shone like neon. A car sprayed then gets today's colour of the same name. */
const BEFORE: Record<string, string> = { '#ff5a3c': '#a8200f', '#ff7a1a': '#c9560f', '#14142a': '#16181c', '#e9e6f2': '#d9d5cb', '#8b90a8': '#83888c', '#e3182f': '#9e0e18', '#0fb4d8': '#13688f', '#f5e11c': '#dcb511', '#2f7d4f': '#46553f', '#5a2a9c': '#41244f', '#ff4f9e': '#b64a72', '#5fe8bd': '#86b8a6', '#0b5563': '#0e3a44', '#9c4722': '#7d3c1f', '#a6ff1f': '#93b41e', '#1b2fd0': '#14307f', '#d98352': '#a9663f', '#b7a6ff': '#a29fb0', '#07070d': '#08080a', '#ffb719': '#b88c30',
  /* prizes and the rivals' colours */ '#c8102a': '#8a0c1c', '#f2d7a0': '#cdb98c', '#ff6fd8': '#c0607f', '#2a1fd6': '#1f2a5e', '#3d4a2a': '#3b4530', '#ff9a1f': '#c87a22', '#efe3bd': '#d8ccaa', '#7a3b1c': '#6d381d', '#1a0606': '#1c0a08', '#ff4a12': '#b8401a', '#14263f': '#16263a', '#ffd23a': '#d3a62c', '#0c0a1e': '#0f1016', '#d9c48a': '#b7a474', '#f2f0e8': '#e2dfd6', '#d0141f': '#a5131c', '#0f3b2c': '#12372b', '#e0c063': '#b89a50', '#6a0fd6': '#4a2a78', '#ff2f4f': '#b52a3c', '#ffc7d9': '#dcb0b8', '#5a3426': '#573628', '#101a3a': '#141c33', '#ff7ad1': '#b06a8c', '#dfe6ee': '#ccd2d6', '#0a8f8a': '#16706c', '#101214': '#121416', '#c9ff2e': '#a3bd34', '#6a3fb0': '#3b2a5c', '#f4e9ff': '#cfcad2', '#e8c21a': '#d9b012', '#15131f': '#16171a', '#a8401a': '#8a3a1c', '#e8dcc2': '#d4c8ae', '#1fa386': '#1d6f60', '#f4f7ff': '#dcdedf', '#5fc21f': '#6f9a1f', '#1a1030': '#17181b', '#4b5666': '#474f58', '#d9b13b': '#b08a34' };
/** The neon under each car as it left the factory in v0.1. Today they leave it without. */
const GLOWED: Record<string, string> = { rivet: '#29e0ff', pico: '#ff2e9a', tusk: '#ffb52e', vesper: '#9a5cff', dunerat: '#7dff6a', ballast: '#ffb52e', switchblade: '#ff3b2f', lastsupper: '#ff2e9a', oldflame: '#ff3b2f', meter: '#ffb52e', towtruck: '#ffb52e', highchair: '#7dff6a', nightbus: '#29e0ff', premium: '#ff3b2f' };
export const paintOf = (d: SaveData, car: string): { a: string; b: string; glow: string } => { const p = d.paint[car]; return p ? { a: BEFORE[p.a] ?? p.a, b: BEFORE[p.b] ?? p.b, glow: p.a in BEFORE && p.glow === GLOWED[car] ? '#000000' : p.glow } : STOCK[car] ?? STOCK.rivet; };
/** Ready for SpawnOpts. */
export function paintNumbers(d: SaveData, car: string): { paint: number; paint2: number; glow: number } {
  const p = paintOf(d, car), n = (h: string) => (/^#[0-9a-f]{6}$/i.test(h) ? parseInt(h.slice(1), 16) : 0);
  return { paint: n(p.a), paint2: n(p.b), glow: n(p.glow) };
}
/** Free when the colour is stock for this car or already on it. */
export function paintPrice(d: SaveData, car: string, slot: PaintSlot, id: string): number {
  const p = (slot === 'glow' ? GLOWS : PAINTS).find((x) => x.id === id);
  if (!p) return Infinity;
  return STOCK[car]?.[slot] === p.hex || paintOf(d, car)[slot] === p.hex ? 0 : p.price;
}
export function buyPaint(save: ISave, car: string, slot: PaintSlot, id: string): boolean {
  const d = save.d, p = (slot === 'glow' ? GLOWS : PAINTS).find((x) => x.id === id), price = paintPrice(d, car, slot, id);
  if (!p || !d.owned.includes(car) || d.scrap < price || (price > 0 && d.level < p.level)) return false;
  d.scrap -= price; d.paint[car] = { ...paintOf(d, car), [slot]: p.hex }; save.touch();
  return true;
}

// ------------------------------------------------------------------ upgrades
export type UpgradeLine = 'engine' | 'armour' | 'nitro';
export type Upgrades = Record<UpgradeLine, number>;
export const UPGRADE_LINES: readonly { id: UpgradeLine; name: string; blurb: string }[] = [
  { id: 'engine', name: 'Engine', blurb: 'More speed, quicker off the line.' },
  { id: 'armour', name: 'Armour', blurb: 'Takes harder hits and gives harder ones.' },
  { id: 'nitro', name: 'Nitro', blurb: 'Boost burns slower, so it lasts longer.' },
];
export const UPGRADE_PRICES: readonly number[] = [150, 400, 900, 1800];
export const MAX_UPGRADE = UPGRADE_PRICES.length;
/** Price of the next step, or null when the line is finished. */
export const upgradePrice = (level: number): number | null => UPGRADE_PRICES[level] ?? null;
/** Multipliers, 1 = stock. They match Car.up_engine, up_armour and up_nitro in src/vehicle/sim.ts. Never more than 10% speed. */
export function upgradeEffect(u?: Partial<Upgrades>): Upgrades {
  return { engine: 1 + 0.025 * (u?.engine ?? 0), armour: 1 + 0.15 * (u?.armour ?? 0), nitro: 1 + 0.12 * (u?.nitro ?? 0) };
}
export function buyUpgrade(save: ISave, car: string, line: UpgradeLine): boolean {
  const d = save.d, u = d.upgrades[car] ?? { engine: 0, armour: 0, nitro: 0 }, price = upgradePrice(u[line]);
  if (price === null || !d.owned.includes(car) || d.scrap < price) return false;
  d.scrap -= price; d.upgrades[car] = { ...u, [line]: u[line] + 1 }; save.touch();
  return true;
}
export function selectCar(save: ISave, car: string): boolean {
  if (!save.d.owned.includes(car)) return false;
  save.d.car = car; save.touch(); return true;
}

// ------------------------------------------------------------------ rewards
/** What a race pays for places 1 to 6 (and everybody behind). Who does not come home gets the bus fare. */
export const RACE_SCRAP = [360, 240, 175, 105, 85, 70], /** Per minute. */ RACE_FAME = [1280, 1060, 860, 440, 380, 320];
type Earned = Pick<RunResult, 'mode' | 'score' | 'bestChain' | 'wrecks' | 'smashes' | 'place' | 'stars'>;
/** RunResult.score is banked chain points, except in Pile-Up, where it is the bill in dollars, and in the Bowl, where it is arena points. This turns them into chain points, so a two-star result is worth about the same everywhere. */
export const SCORE_SCALE: Record<ModeId, number> = { race: 1, roam: 1, arena: 25, pileup: 0.12 };
const TYPICAL: Record<ModeId, number> = { race: 2.5, arena: 3, pileup: 0.8, roam: 0 };
/**
 * What a run pays. `seconds` is how long it lasted (without it a typical length is assumed).
 * Notoriety follows the square root of points per minute: four times the score pays twice as much,
 * so beginners move and experts do not finish the game in an hour.
 */
export function rewardFor(run: Earned, seconds?: number): { scrap: number; notoriety: number } {
  const num = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
  const k = SCORE_SCALE[run.mode] ?? 1, r = { mode: run.mode, score: num(run.score) * k, bestChain: num(run.bestChain), wrecks: num(run.wrecks), smashes: num(run.smashes), place: num(run.place), stars: Math.min(3, num(run.stars)) };
  const min = Math.min(60, Math.max(0.4, seconds !== undefined && seconds > 0 ? seconds / 60 : TYPICAL[r.mode] || Math.max(2, r.score / 40000)));
  const score = r.score, racing = r.mode === 'race' || r.mode === 'arena';
  const place = racing && r.place > 0 ? r.place : 99;
  const pace = Math.sqrt(score / min);
  if (r.mode === 'race') { // the place is what counts, a win about three times a fourth place. Wrecks and tricks are pocket money on top
    const home = r.stars > 0 && place < 99, i = Math.min(place, 6) - 1, tricks = Math.min(1, score / min / 60000), bits = Math.min(20, r.smashes * 0.4) + Math.min(20, r.wrecks * 4);
    return { scrap: Math.round(((home ? RACE_SCRAP[i] * Math.min(2, Math.max(0.8, min / 1.5)) : 40) + bits) / 5) * 5, notoriety: Math.round((home ? RACE_FAME[i] * Math.min(6, Math.max(0.8, min)) : 250) + 220 * Math.min(6, min) * tricks + Math.min(150, Math.sqrt(r.bestChain) * 0.5)) };
  }
  const notoriety = 5 * pace * min + Math.sqrt(r.bestChain) + 150 * r.stars + (place === 1 ? 500 : place === 2 ? 300 : place === 3 ? 200 : 0) + (score > 0 ? 100 : 0);
  const scrap = (score > 0 ? 50 : 0) + 20 * Math.min(8, min) + Math.min(60 * Math.max(1, min), r.smashes) + Math.min(80 * Math.max(1, min), 8 * r.wrecks) + 40 * r.stars + (place === 1 ? 150 : place === 2 ? 90 : place === 3 ? 60 : 0);
  return { scrap: Math.round(scrap / 5) * 5, notoriety: Math.round(notoriety) };
}

export interface Unlock { kind: 'level' | 'car' | 'event' | 'paint'; id: string; name: string; text: string }
/** Brings level and garage up to date with the save. Call it after anything that could unlock something (a found billboard, a finished task). */
export function checkUnlocks(save: ISave): Unlock[] {
  const d = save.d, out: Unlock[] = [], from = d.level, to = Math.max(from, levelFor(d.notoriety));
  d.level = to;
  if (to > from) {
    for (let l = from + 1; l <= to; l++) d.scrap += levelGift(l);
    out.push({ kind: 'level', id: String(to), name: `Level ${to}`, text: `LEVEL ${to}` });
  }
  for (const c of CARS) if (!d.owned.includes(c.id) && carEarned(d, c)) {
    d.owned.push(c.id); out.push({ kind: 'car', id: c.id, name: c.name, text: `NEW CAR: ${c.name}` });
  }
  for (const e of EVENTS) if (e.mode !== 'pileup' && e.level > from && e.level <= to) out.push({ kind: 'event', id: e.id, name: e.name, text: `NEW EVENT: ${e.name.toUpperCase()}` });
  for (const p of [...PAINTS, ...GLOWS]) if (p.level > from && p.level <= to) out.push({ kind: 'paint', id: p.id, name: p.name, text: `NEW PAINT: ${p.name.toUpperCase()}` });
  if (out.length) save.touch();
  return out;
}
/** Outside runs: tasks, records and collectibles. */
export function reward(save: ISave, scrap: number, notoriety: number): Unlock[] {
  save.d.scrap += Math.max(0, Math.round(scrap)); save.d.notoriety += Math.max(0, Math.round(notoriety)); save.touch();
  return checkUnlocks(save);
}

/**
 * Books a finished run. Fills result.scrap and result.notoriety when the mode left them at 0, adds first-time bonuses,
 * updates bests and lifetime counters, and returns what was unlocked (also as text in result.unlocked).
 */
export function applyRun(save: ISave, result: RunResult, opts: { eventId?: string; seconds?: number; /** Paid, but what it unlocks is told with the next results. */ later?: boolean } = {}): Unlock[] {
  const d = save.d, pay = rewardFor(result, opts.seconds);
  if (!(result.scrap > 0)) result.scrap = pay.scrap;
  if (!(result.notoriety > 0)) result.notoriety = pay.notoriety;
  if (opts.eventId) {
    const old = d.events[opts.eventId], stars = Math.max(0, Math.min(3, Math.floor(result.stars || 0)));
    const newStars = Math.max(0, stars - (old?.stars ?? 0));
    result.scrap += 60 * newStars; result.notoriety += 250 * newStars;
    if (result.mode !== 'race' && old && old.best > 0 && result.score > old.best && !result.records.some((r) => /best score/i.test(r))) result.records.push('BEST SCORE');
    const place = result.place > 0 && !(result as { dnf?: boolean }).dnf ? Math.min(result.place, old?.place ?? 99) : old?.place;
    d.events[opts.eventId] = { stars: Math.max(stars, old?.stars ?? 0), best: Math.max(Math.round(result.score) || 0, old?.best ?? 0), ...(place ? { place } : {}) };
    if (result.mode === 'race') { // a race has a best time, not a best score
      const was = old?.time ?? 0, t = stars > 0 && opts.seconds ? opts.seconds : 0; if (was) result.bestTime = was; if (t) { result.time = t; result.newBest = was > 0 && t < was; } const best = t && (!was || t < was) ? t : was; if (best) d.events[opts.eventId].time = best;
    }
  }
  const s = d.stats;
  if (s.bestChain > 0 && result.bestChain > s.bestChain && !result.records.some((r) => /chain/i.test(r))) result.records.push('BEST CHAIN');
  s.bestChain = Math.max(s.bestChain, Math.round(result.bestChain) || 0);
  s.wrecks += Math.max(0, result.wrecks || 0); s.smashes += Math.max(0, result.smashes || 0); s.runs++;
  d.scrap += result.scrap; d.notoriety += result.notoriety;
  const got = opts.later ? [] : checkUnlocks(save);
  for (const u of got) if (!result.unlocked.includes(u.text)) result.unlocked.push(u.text);
  save.touch();
  return got;
}
