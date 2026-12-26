/**
 * THE CLUB LIST: forty-four small orders, three open at a time, a new one as soon as one is done. No dates, nothing runs out, one that does not suit can be
 * swapped. Every order leaves a stamp on the wall (src/ui/screens/club.ts) and pays scrap, a club paint for any vehicle, or a silly number plate.
 * Plain data on top; the class counts. It hears about everything through Garage.count() (garage.ts) and keeps its state in save.d.club.
 */
import type { Game, SaveData } from '../core/contracts';
import type { ModeId } from '../core/types';
import { lightAt } from '../modes/events';
import { eventOpen, wetOpen } from './economy';
import type { Count } from './goals';

/** On top of what the goals count: any race won, a find, a set piece dropped, somebody wrecked by one, a near miss, dollars of a crash; a car hit by a rocket, a house brought down, bangs in one chain, cars that one tanker has wrecked. */
export type ClubCount = Count | 'win' | 'find' | 'piece' | 'pieceon' | 'near' | 'bill' | 'rocket' | 'house' | 'bangs' | 'tanker';
export interface Order {
  id: string; text: string; /** In two or three words, where a list says what was won: "Club stamp: Near misses". */ short: string; need: number; on: ClubCount;
  /** All in one run: what is counted starts again with every run. */ run?: true; /** One try has to be that good. */ best?: true;
  /** Only this kind: a traffic model, a rival. */ what?: string; /** Only at the wheel of one of these. */ car?: readonly string[]; /** Only in Midnight Rush, in free roam, in a race. */ in?: 'rush' | 'roam' | 'race'; wet?: true; light?: 'night' | 'day';
  /** What is on the stamp (ui/icons.ts). */ stamp: string; pay: { scrap?: number; paint?: string; plate?: string };
  /** The run that gets it. */ go: { mode: ModeId; event?: string };
}
export interface ClubPaint { id: string; name: string; a: string; b: string; glow: string }
/** Not for sale and good for every vehicle. */
export const CLUB_PAINTS: readonly ClubPaint[] = [
  { id: 'newsprint', name: 'Yesterday\'s News', a: '#cfcabd', b: '#1b1c1e', glow: '#000000' }, { id: 'custard', name: 'Custard Accident', a: '#d9bd62', b: '#7a2430', glow: '#ffd98a' }, { id: 'swimming', name: 'Deep End, No Diving', a: '#0f5a6b', b: '#d8e2e2', glow: '#58d6ff' },
  { id: 'beetroot', name: 'Beetroot', a: '#5a1230', b: '#c9a27a', glow: '#ff6a9a' }, { id: 'library', name: 'Library Silence', a: '#24382c', b: '#b08a4a', glow: '#000000' }, { id: 'afterhours', name: 'After Hours', a: '#15161b', b: '#c4571c', glow: '#ff8a3c' },
];
const RUSH = { mode: 'roam', event: 'rush' } as const, ROAM = { mode: 'roam', event: 'roam' } as const, RACE = { mode: 'race' } as const, ARENA = { mode: 'arena' } as const, CRASH = { mode: 'pileup' } as const, DUEL = { mode: 'race', event: 'duel' } as const;
const VANS = ['lastsupper', 'ballast'], BIG = ['ballast', 'highchair', 'nightbus', 'premium'];
/** Easy ones first; neighbours never ask for the same mode, so the three that are open always give a choice. */
export const ORDERS: readonly Order[] = [
  { id: 'warm-up', text: 'Wreck 12 cars in one Rush', short: '12 wrecks', need: 12, on: 'traffic', run: true, in: 'rush', stamp: 'crash', pay: { scrap: 120 }, go: RUSH },
  { id: 'podium', text: 'Finish a race on the podium', short: 'Podium', need: 1, on: 'podium', stamp: 'trophy', pay: { scrap: 150 }, go: RACE },
  { id: 'crane', text: 'Drop 2 big things on the street', short: 'Big drops', need: 2, on: 'piece', stamp: 'burst', pay: { plate: 'OOPS 1' }, go: RUSH },
  { id: 'bill-60', text: 'Cause a bill of $60 million', short: '$60 million', need: 60_000_000, on: 'bill', best: true, stamp: 'pileup', pay: { scrap: 180 }, go: CRASH },
  { id: 'rockets', text: 'Hit 10 cars with rockets', short: '10 rocket hits', need: 10, on: 'rocket', stamp: 'rocket', pay: { scrap: 150 }, go: RUSH },
  { id: 'three-near', text: 'Miss 15 cars by a whisker', short: 'Near misses', need: 15, on: 'near', stamp: 'eye', pay: { scrap: 120 }, go: ROAM },
  { id: 'taxi', text: 'Wreck 5 taxis', short: '5 taxis', need: 5, on: 'traffic', what: 'taxi', stamp: 'car', pay: { paint: 'newsprint' }, go: RUSH },
  { id: 'start', text: 'Make 2 perfect starts', short: 'Perfect starts', need: 2, on: 'start', stamp: 'clock', pay: { scrap: 150 }, go: RACE },
  { id: 'houses', text: 'Bring down 3 houses in one Rush', short: '3 houses', need: 3, on: 'house', run: true, in: 'rush', stamp: 'home', pay: { plate: 'NO ROOF' }, go: RUSH },
  { id: 'five-finds', text: 'Find 5 hidden things', short: '5 finds', need: 5, on: 'find', stamp: 'hidden', pay: { plate: 'FND U 5' }, go: ROAM },
  { id: 'bowl', text: 'Top three in an arena', short: 'Arena top three', need: 1, on: 'arenatop', stamp: 'arena', pay: { scrap: 200 }, go: ARENA },
  { id: 'sideways', text: 'Drift for 40 seconds in the rain', short: 'Rain drift', need: 40, on: 'drift', wet: true, stamp: 'drift', pay: { plate: 'SLIPPY' }, go: RUSH },
  { id: 'errand', text: 'Finish 3 side jobs', short: 'Side jobs', need: 3, on: 'task', stamp: 'roam', pay: { scrap: 220 }, go: ROAM },
  { id: 'buses', text: 'Wreck 3 buses in one Rush', short: '3 buses', need: 3, on: 'traffic', what: 'bus', run: true, in: 'rush', stamp: 'bus', pay: { paint: 'custard' }, go: RUSH },
  { id: 'duel', text: 'Win a duel', short: 'First duel', need: 1, on: 'duel', stamp: 'flag', pay: { scrap: 200 }, go: DUEL },
  { id: 'silver', text: 'Win silver twice in Crash Mode', short: 'Silver twice', need: 2, on: 'silver', stamp: 'trophy', pay: { scrap: 220 }, go: CRASH },
  { id: 'dex', text: 'Drop something big on Dex', short: 'Drop on Dex', need: 1, on: 'pieceon', what: 'dex', stamp: 'burst', pay: { plate: 'SRY DEX' }, go: RACE },
  { id: 'long-jump', text: 'Land a clean jump of 2 seconds', short: 'Long jump', need: 2, on: 'jump', best: true, stamp: 'nitro', pay: { scrap: 200 }, go: ROAM },
  { id: 'night-win', text: 'Win a race at night', short: 'Night win', need: 1, on: 'win', light: 'night', stamp: 'night', pay: { scrap: 250 }, go: RACE },
  { id: 'parcels', text: 'Wreck 6 parcel vans. Returned to sender', short: 'Parcel vans', need: 6, on: 'traffic', what: 'van', stamp: 'trash', pay: { plate: 'RTN 2 U' }, go: RUSH },
  { id: 'five-row', text: 'Wreck 3 cars in one sweep', short: 'Clean sweep', need: 3, on: 'sweep', best: true, stamp: 'crash', pay: { scrap: 200 }, go: RUSH },
  { id: 'moose', text: 'Wreck Moose twice', short: 'Moose twice', need: 2, on: 'rival', what: 'moose', stamp: 'helmet', pay: { paint: 'beetroot' }, go: ARENA },
  { id: 'clean', text: 'Win a circuit without a wreck', short: 'Clean circuit', need: 1, on: 'cleancircuit', stamp: 'star', pay: { scrap: 300 }, go: RACE },
  { id: 'shop', text: 'Smash 200 things in free roam', short: '200 smashes', need: 200, on: 'roamsmash', stamp: 'glassy', pay: { scrap: 200 }, go: ROAM },
  { id: 'gold', text: 'Win gold at a crash site', short: 'First gold', need: 1, on: 'gold', stamp: 'trophy', pay: { plate: 'BOOM 1' }, go: CRASH },
  { id: 'bangs', text: 'Set off a chain of 5 bangs', short: 'Chain of 5', need: 5, on: 'bangs', best: true, stamp: 'flame', pay: { scrap: 250 }, go: RUSH },
  { id: 'rain-win', text: 'Win a race in the rain', short: 'Rain win', need: 1, on: 'win', wet: true, stamp: 'flag', pay: { paint: 'swimming' }, go: RACE },
  { id: 'quarter', text: 'Bank 250,000 in one Rush', short: 'Rush 250,000', need: 250_000, on: 'rush', best: true, stamp: 'bank', pay: { scrap: 280 }, go: RUSH },
  { id: 'nana', text: 'Wreck Nana. She will understand', short: 'Nana wrecked', need: 1, on: 'rival', what: 'nana', stamp: 'helmet', pay: { plate: 'NO TEA' }, go: ARENA },
  { id: 'ten-finds', text: 'Find 10 more hidden things', short: '10 finds', need: 10, on: 'find', stamp: 'hidden', pay: { scrap: 350 }, go: ROAM },
  { id: 'tankers', text: 'Wreck 2 fuel tankers', short: 'Fuel tankers', need: 2, on: 'traffic', what: 'tanker', stamp: 'siren', pay: { scrap: 260 }, go: RUSH },
  { id: 'arena-win', text: 'Win an arena', short: 'Arena win', need: 1, on: 'arenawin', stamp: 'arena', pay: { scrap: 320 }, go: ARENA },
  { id: 'one-tanker', text: 'Wreck 5 cars with one tanker', short: 'One big tanker', need: 5, on: 'tanker', best: true, stamp: 'burst', pay: { plate: 'WELL DUN' }, go: RUSH },
  { id: 'van-rain', text: 'Win in a van in the rain', short: 'Van in the rain', need: 1, on: 'win', car: VANS, wet: true, stamp: 'flag', pay: { plate: 'VAN GO' }, go: RACE },
  { id: 'hundred-mill', text: 'Cause a bill of $150 million', short: '$150 million', need: 150_000_000, on: 'bill', best: true, stamp: 'pileup', pay: { scrap: 320 }, go: CRASH },
  { id: 'mixer', text: 'Wreck a cement mixer', short: 'Cement mixer', need: 1, on: 'traffic', what: 'mixer', stamp: 'crash', pay: { plate: 'SET SOLID' }, go: RUSH },
  { id: 'three-duels', text: 'Win 3 duels', short: '3 duels', need: 3, on: 'duel', stamp: 'flag', pay: { scrap: 350 }, go: DUEL },
  { id: 'big-podium', text: 'Take the podium in something huge', short: 'Huge podium', need: 1, on: 'podium', car: BIG, stamp: 'bus', pay: { paint: 'library' }, go: RACE },
  { id: 'air', text: 'Spend 30 seconds in the air', short: 'Air time', need: 30, on: 'air', stamp: 'nitro', pay: { plate: 'NO WINGS' }, go: ROAM },
  { id: 'kid', text: 'Drop something big on Kid', short: 'Drop on Kid', need: 1, on: 'pieceon', what: 'kid', stamp: 'burst', pay: { scrap: 300 }, go: RACE },
  { id: 'four-tasks', text: 'Finish 4 side jobs in a row', short: '4 jobs in a row', need: 4, on: 'taskrow', best: true, stamp: 'roam', pay: { scrap: 350 }, go: ROAM },
  { id: 'three-golds', text: 'Win gold 3 times in Crash Mode', short: '3 golds', need: 3, on: 'gold', stamp: 'trophy', pay: { plate: 'RICH ISH' }, go: CRASH },
  { id: 'daylight', text: 'Win 3 races in daylight', short: 'Daylight wins', need: 3, on: 'win', light: 'day', stamp: 'day', pay: { scrap: 400 }, go: RACE },
  { id: 'half', text: 'Bank 450,000 in one Rush', short: 'Rush 450,000', need: 450_000, on: 'rush', best: true, stamp: 'bank', pay: { paint: 'afterhours' }, go: RUSH },
];
const byId = new Map(ORDERS.map((o) => [o.id, o]));
export const orderById = (id: string): Order | undefined => byId.get(id);
export interface OpenOrder { order: Order; have: number; done: false }
type Club1 = NonNullable<SaveData['club']>;
/** The state in the save, made at the first look; three are always open while there are any left. */
export function clubOf(d: SaveData): Club1 { const c = (d.club ??= { open: [], done: [], have: {} }); refill(d, c); return c; }
/** Can this player do it at all? A van has to be in the garage first, the Bowl opens at level 3, and the first race in the rain at level 5. */
const fits = (d: SaveData, o: Order): boolean => (!o.car || o.car.some((id) => d.owned.includes(id))) && (o.go.mode !== 'arena' || eventOpen(d, 'arena-bowl')) && (!o.wet || o.go.mode !== 'race' || wetOpen(d));
function refill(d: SaveData, c: Club1): void {
  c.open = c.open.filter((id) => byId.has(id) && !c.done.includes(id)).slice(0, 3); if (c.open.length === 3) return; const free = ORDERS.filter((o) => !c.done.includes(o.id) && !c.open.includes(o.id));
  // the ones that were swapped away come back when everything else is done
  while (c.open.length < 3) { const rank = (o: Order): number => (c.have['~' + o.id] ?? 0) * 100 + (fits(d, o) ? 0 : 1000) + ORDERS.indexOf(o), o = free.sort((a, b) => rank(a) - rank(b)).shift(); if (!o) return; c.open.push(o.id); }
}
export const orders = (d: SaveData): OpenOrder[] => { const c = clubOf(d); return c.open.map((id) => ({ order: byId.get(id)!, have: Math.min(byId.get(id)!.need, c.have[id] ?? 0), done: false })); };
/** "Not this one": another takes its place. What was counted for it stays. */
export function swapOrder(d: SaveData, id: string): boolean { const c = clubOf(d), i = c.open.indexOf(id); if (i < 0 || c.done.length + 3 >= ORDERS.length) return false; c.have['~' + id] = (c.have['~' + id] ?? 0) + 1; c.open.splice(i, 1); const keep = c.open.slice(); refill(d, c); const fresh = c.open.filter((x) => !keep.includes(x)); keep.splice(i, 0, ...fresh); c.open = keep; return true; }
/** The third duel win against a rival brings their plate (src/modes/duel.ts). */
export const RIVAL_PLATES: Record<string, string> = { nana: 'NAP TIME', dex: 'I O U', moose: 'MOOSE OUT', prudence: 'RISKY', kid: 'BEDTIME', accountant: 'AUDITED' };
/** What the finished orders have brought: paints for every vehicle, plates. */
export const clubPaints = (d: SaveData): ClubPaint[] => CLUB_PAINTS.filter((p) => d.club?.done.some((id) => byId.get(id)?.pay.paint === p.id));
export const clubPlates = (d: SaveData): string[] => [...(d.club?.done ?? []).flatMap((id) => byId.get(id)?.pay.plate ?? []), ...Object.keys(RIVAL_PLATES).filter((k) => (d.events['duel-' + k]?.stars ?? 0) >= 3).map((k) => RIVAL_PLATES[k])];
/** In words, for the card of an order. */ export const payText = (o: Order): string => (o.pay.scrap ? `${o.pay.scrap} scrap` : o.pay.paint ? `Paint: ${CLUB_PAINTS.find((p) => p.id === o.pay.paint)!.name}` : `Plate: ${o.pay.plate}`);

export class Club {
  /** Counted in this run only. */ private run = new Map<string, number>();
  constructor(private g: Game, private tell: (line: string) => void) {}
  /** A new run. */ reset(): void { this.run.clear(); }
  /** n more of something, or one try worth n. `what` = which model or which rival. */
  count(on: ClubCount, n: number, what = ''): void {
    const g = this.g, d = g.save.d; if (!(n > 0)) return; const c = clubOf(d);
    for (const id of c.open.slice()) {
      const o = byId.get(id)!; if (o.on !== on || (o.what && o.what !== what) || (o.car && !o.car.includes(g.vehicles.player.def.id)) || !this.here(o)) continue;
      const was = c.have[id] ?? 0, now = o.run ? this.more(id, n) : o.best ? n : was + n; if (now <= was) continue; c.have[id] = Math.min(o.need, Math.round(now * 100) / 100); g.save.touch(); if (now >= o.need) this.done(o);
    }
  }
  private more(id: string, n: number): number { const v = (this.run.get(id) ?? 0) + n; this.run.set(id, v); return v; }
  /** The right place, weather and time of day? */
  private here(o: Order): boolean {
    const m = this.g.modes as unknown as { view?: { mode: string; timeLeft: number | null }; event?: { id: string; hour: number } } | undefined, e = m?.event, mode = m?.view?.mode; if (o.in === 'rush' && e?.id !== 'rush') return false; if (o.in === 'roam' && (mode !== 'roam' || e?.id === 'rush')) return false; if (o.in === 'race' && mode !== 'race') return false;
    const s = this.g.sky as Game['sky'] | undefined; if (o.wet && !/drizzle|rain|storm/.test(s?.preset ?? '')) return false; if (o.light) { const l = lightAt(s?.w?.hour ?? e?.hour ?? 0); if (o.light === 'night' ? l !== 'night' : l === 'night') return false; } return true;
  }
  private done(o: Order): void {
    const g = this.g, d = g.save.d, c = clubOf(d); if (c.done.includes(o.id)) return; c.done.push(o.id); d.scrap += o.pay.scrap ?? 0; if (o.pay.plate && !c.plate) c.plate = o.pay.plate; refill(d, c); g.save.touch(); this.tell(`NEW STAMP: ${o.text.toUpperCase()}`); g.events.emit('toast', { text: 'CLUB ORDER DONE', sub: `${o.text}. ${payText(o)}`, tone: 'good' });
  }
}
