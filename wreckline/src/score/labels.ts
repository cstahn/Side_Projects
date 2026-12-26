import type { WreckEvent } from '../core/types';

/** What things are called when you hit them: [one, many]. Ids that are missing get a readable name made from the id itself. */
const both = (s: string): readonly [string, string] => [s, s];
const NAMES: Record<string, readonly [string, string]> = {
  // every type in src/world/propdefs.ts
  cone: ['CONE', 'CONES'], barrier: ['BARRIER', 'BARRIERS'], barrel: ['BARREL', 'BARRELS'], bin: both('BIN DAY'), dumpster: both('TRASH TALK'),
  hydrant: both('FREE CAR WASH'), bench: ['SEAT TAKEN', 'SEATS TAKEN'], lamp: both('LIGHTS OUT'), trafficlight: ['RAN THE LIGHT', 'RAN THE LIGHTS'],
  signstop: both('ROLLING STOP'), signarrow: both('WRONG TURN'), parkingmeter: both('PARKING VALIDATED'), mailbox: both('SPECIAL DELIVERY'),
  newsbox: both('BREAKING NEWS'), phonebox: ['CALL ENDED', 'CALLS ENDED'], noodlestall: both('NOODLES TO GO'), fruitstall: both('FRUIT SALAD'),
  bonfire: both('CAMP FIRED'), sandcastle: ['PROPERTY SLUMP', 'PROPERTY SLUMPS'], windbreak: both('BREAKING WIND'),
  tableumbrella: ['TABLE FOR NONE', 'TABLES FOR NONE'], planter: both('GARDENING'), tree: both('TIMBER'), treeoak: both('TIMBER'), treecypress: both('TIMBER'), palm: both('PALM READING'), bush: both('HEDGE FUND'),
  fencewood: ['FENCE', 'FENCES'], fencechain: ['FENCE', 'FENCES'], fencemetal: ['RAILING', 'RAILINGS'], glasspanel: both('OPEN CONCEPT'),
  shopwindow: both('WINDOW SHOPPING'), bollard: ['BOLLARD', 'BOLLARDS'], crate: both('UNBOXING'), pallet: ['PALLET', 'PALLETS'], pipestack: both('PIPE DOWN'),
  tyrestack: both('TYRE KICKER'), scaffold: both('SCAFFOLD OFF'), billboardsmall: both('AD BLOCKER'), vendingmachine: both('EXACT CHANGE'), cafechair: both('MUSICAL CHAIRS'),
  busshelter: ['BUS CANCELLED', 'BUSES CANCELLED'], portabletoilet: both('OCCUPIED'), generator: ['POWER CUT', 'POWER CUTS'], floodlight: both('LIGHTS OUT'),
  neonsignpost: both('CLOSED FOR GOOD'), kiosk: both('CLOSING TIME'), statue: both('MODERN ART'), containersmall: both('SHIPPED'), gaspump: both('PREMIUM UNLEADED'), transformer: both('SPARK OF GENIUS'), gascage: both('BOTTLE SERVICE'), gasmain: both('GAS LEAK'), fireworks: both('EARLY NEW YEAR'),
  balcony: ['BALCONY DOWN', 'BALCONIES DOWN'], balconyg: ['BALCONY DOWN', 'BALCONIES DOWN'], awning: both('NO MORE SHADE'), awnings: both('NO MORE SHADE'), awningr: both('NO MORE SHADE'),
  bikes: both('SPOKE TOO SOON'), bike: both('SPOKE TOO SOON'), scooter: ['SCOOTED OFF', 'SCOOTED OFF'], parkedsedan: both('PARKING FINE'), parkedhatch: both('PARKING FINE'), parkedvan: both('PARKING FINE'), parkedtaxi: both('PARKING FINE'), parkedcar: both('PARKING FINE'),
  // words that future types may contain
  billboard: both('AD BLOCKER'), gate: both('OPEN SESAME'), sign: ['SIGN OFF', 'SIGNS OFF'], fence: ['FENCE', 'FENCES'], glass: both('OPEN CONCEPT'), window: both('WINDOW SHOPPING'),
  stall: both('STREET FOOD'), light: both('LIGHTS OUT'), pole: both('POLE POSITION'), wall: ['NEW DOORWAY', 'NEW DOORWAYS'], cactus: both('PRICKLY'), container: both('SHIPPED'),
  chair: both('MUSICAL CHAIRS'), tank: both('PRESSURE DROP'), trash: both('BIN DAY'),
};
const words = (id: string) => id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').replace(/\s*\d+$/, '').trim();
const cache = new Map<string, readonly [string, string]>();

/** Name for a prop type: the whole id, then the last word in it that is known, then the id itself in capitals. */
export function propName(id: string): readonly [string, string] {
  let n = cache.get(id);
  if (n) return n;
  const w = words(id).toLowerCase().split(' ');
  n = NAMES[id.toLowerCase()] ?? NAMES[w.join('')];
  if (!n) for (let i = w.length - 1; i >= 0 && !n; i--) n = NAMES[w[i]] ?? NAMES[w[i].replace(/s$/, '')];
  if (!n) { const up = words(id).toUpperCase() || 'SCRAP'; n = [up, /(S|X|CH|SH)$/.test(up) ? up + 'ES' : up + 'S']; }
  cache.set(id, n);
  return n;
}
/** Has somebody written a proper name for this type? New props work without one, they are just less funny. */
export const hasName = (id: string) => id.replace(/_/g, '').toLowerCase() in NAMES;
export const counted = (one: string, many: string, n: number) => (n > 1 ? `${many} x${n}` : one);

/** A burst of different things. */
export const mixedSmash = (n: number) => `${n >= 30 ? 'ZONING VIOLATION' : n >= 15 ? 'URBAN RENEWAL' : 'REDECORATING'} x${n}`;
export const chainName = (n: number) => (n >= 25 ? `BUTTERFLY EFFECT x${n}` : n >= 10 ? `DOMINO EFFECT x${n}` : n > 1 ? `CHAIN REACTION x${n}` : 'CHAIN REACTION');

/** Walls of houses: one is a door, three are a floor plan. */
export const wallName = (n: number) => (n >= 3 ? `OPEN PLAN x${n}` : counted(...propName('house_wall'), n));
/** Cars wrecked by a weapon, all of one salvo, one ball or one barrage together. */
export const shotName = (tool: string, n: number) => (tool === 'ball' ? (n >= 6 ? 'STRIKE' : n >= 3 ? 'SPARE' : counted('GUTTER BALL', 'GUTTER BALL', n)) : tool === 'finale' ? counted('GRAND FINALE', 'GRAND FINALE', n) : counted('NOISE COMPLAINT', 'NOISE COMPLAINT', n));

export const STREAKS = ['WRECK', 'DOUBLE WRECK', 'TRIPLE WRECK', 'RAMPAGE', 'WRECKING CREW', 'ACT OF GOD'] as const;
export const streakLabel = (n: number) => STREAKS[Math.min(Math.max(1, n), STREAKS.length) - 1];

const WRECKS: Record<WreckEvent['cause'], string> = {
  ram: 'SPARE PARTS', wall: 'WALL ART', pileup: 'PILE-UP', setpiece: 'SITE ACCIDENT', powerup: 'OVERKILL', payback: 'PAYBACK', fall: 'GRAVITY WINS', weapon: 'RETURNED TO SENDER', blast: 'KABOOM',
};
export const wreckName = (cause: WreckEvent['cause']) => WRECKS[cause] ?? 'WRECK';

export const nearName = (gap: number, oncoming: boolean, heavy: boolean, over: boolean, threaded: boolean) =>
  threaded ? 'THREADED IT' : over ? 'HURDLE' : heavy ? 'BIG SQUEEZE' : gap < 0.4 ? 'WHISKER' : oncoming ? 'CLOSE CALL' : 'NEAR MISS';
export const driftName = (t: number) => (t >= 6 ? 'SIDEWAYS LEGEND' : t >= 3.5 ? 'BURNING RUBBER' : t >= 1.8 ? 'LONG DRIFT' : 'DRIFT');
export const airName = (t: number) => (t >= 3 ? 'CABIN PRESSURE' : t >= 2 ? 'FLIGHT RISK' : t >= 1.1 ? 'BIG AIR' : 'AIR');
export const spinName = (yaw: number, pitch: number, roll: number) => {
  const y = Math.abs(yaw), p = Math.abs(pitch), r = Math.abs(roll);
  if (r >= y && r >= p) return r >= 9 ? 'DOUBLE BARREL ROLL' : 'BARREL ROLL';
  if (p >= y) return `${p >= 9 ? 'DOUBLE ' : ''}${pitch > 0 ? 'BACKFLIP' : 'FRONT FLIP'}`;
  return `SPIN ${Math.max(1, Math.round(y / Math.PI)) * 180}`;
};
export const onName = (t: number) => (t >= 6 ? 'ONE-WAY TICKET' : t >= 3 ? 'WRONG WAY HERO' : 'ONCOMING');
export const draftName = (t: number) => (t >= 4 ? 'TAILGATE PARTY' : 'SLIPSTREAM');
