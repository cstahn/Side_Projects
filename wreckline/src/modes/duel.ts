/**
 * DUELS: one rival, one night, three wins. Every rival has a ladder of three duels: longer and harder each time, and every win takes something of theirs:
 * first their colours, for any car of yours, then their petrol money, and the third win hands over their car, or, if you already own that model, their paint. Wins are kept in the save as event `duel-<key>` (stars = wins, 0..3).
 */
import type { Game, IWorld, RunResult, SaveData } from '../core/contracts';
import type { V3 } from '../core/types';
import type { RaceDef } from '../world/districts/data';
import { DRIVERS, RIVAL_KEYS, type RivalKey, type Tier } from '../rivals/drivers';
import { navOf } from '../rivals/nav';
import { guided } from '../rivals/open';
import { tasteOf } from '../rivals/taste';
import { Rng } from '../core/rng';
import { wrapPi } from '../core/math';
import { CARS } from '../tasks/economy';
import { asEvent, table, turnsBack } from './races';
import type { EventDef } from './events';

export const duelId = (k: RivalKey) => `duel-${k}`;
export const winsOf = (d: SaveData, k: RivalKey): number => Math.min(3, d.events[duelId(k)]?.stars ?? 0);
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
export interface Rung { key: RivalKey; name: string; color: number; wins: number; car: string; /** What the third win pays. */ prize: string; /** What the next win brings, for signs and cards: 'their colours'. */ next: string }
/** For the menu: everybody's ladder. */
export const ladder = (d: SaveData): Rung[] => RIVAL_KEYS.map((key) => { const r = DRIVERS[key], own = d.owned.includes(r.car) && winsOf(d, key) < 3; return { key, name: r.name, color: r.color, wins: winsOf(d, key), car: r.car, prize: own ? `${r.tag}'S PAINT` : CARS.find((c) => c.id === r.car)?.name ?? r.car.toUpperCase(), next: stake(d, key) }; });
/** Scrap for the second win. */ const POT = 400;
/** What is at stake tonight, to be said after "You win:". */
export function stake(d: SaveData, k: RivalKey): string { const n = winsOf(d, k); return n === 0 ? 'their colours' : n === 1 ? `${POT} scrap` : n >= 3 ? 'honour' : d.owned.includes(DRIVERS[k].car) ? 'their paint' : 'their car'; }
/** Paint jobs won so far, ready to go into save.d.paint[car]. They fit every car; `car` = the one they are wanted for, their own when left out. */
export const liveries = (d: SaveData, car?: string): { id: string; name: string; car: string; a: string; b: string; glow: string }[] => RIVAL_KEYS.filter((k) => winsOf(d, k) >= 1).map((k) => { const r = DRIVERS[k]; return { id: k, name: `${r.name}'s colours`, car: car ?? r.car, a: hex(r.paint), b: hex(r.paint2), glow: hex(r.glow) }; });
export const tierOfDuel = (d: SaveData, k: RivalKey): Tier => (winsOf(d, k) === 0 ? 'easy' : winsOf(d, k) === 1 ? 'normal' : 'hard');

export function ladderResult(g: Game, k: RivalKey, won: boolean, r: RunResult): void {
  const d = g.save.d, was = winsOf(d, k), now = won ? Math.min(3, was + 1) : was, D = DRIVERS[k]; r.stars = now; r.title = `DUEL: ${D.name.toUpperCase()}`; r.headline = won ? (now >= 3 && was < 3 ? 'THE KEYS, PLEASE' : `WON. ${now} OF 3`) : 'ONLY SECOND'; if (!won || was >= 3) return;
  if (now === 1) { r.unlocked.push(`NEW PAINT: ${D.name}'s colours`); r.tip = 'In the garage, for every car you own'; g.save.touch(); return; } if (now === 2) { d.scrap += POT; r.tip = `${D.name} pays up: ${POT} scrap`; g.save.touch(); return; }
  if (!d.owned.includes(D.car)) { d.owned.push(D.car); r.unlocked.push(`NEW CAR: ${CARS.find((c) => c.id === D.car)?.name ?? D.car.toUpperCase()}`); } else { d.paint[D.car] = { a: hex(D.paint), b: hex(D.paint2), glow: hex(D.glow) }; r.unlocked.push(`NEW PAINT: ${D.tag}`); } g.save.touch();
}

/** Metres of the first, second and third duel: a good minute, so that there is time to fall back and catch up again. */ const WANT = [2100, 2700, 3300];
/** Midnight, afternoon, late evening: every rival's ladder has one duel in daylight. One that starts on the spot keeps the light it starts in (light.ts). */ const HOUR = [0, 15.5, 22.5];
/** A sprint from a place on the road, through places the driver is not already standing in. Longer with every win. */
export function duelEvent(world: IWorld, k: RivalKey, start: { x: number; y: number; z: number; heading: number }, wins: number, seed: number, here: boolean): EventDef | null {
  const nav = navOf(world as never), D = DRIVERS[k]; if (!nav) return null; const from = nav.snap(start, start.heading, 60); if (!from) return null; const T = table(world, nav, true), P = T.P, D2 = T.D, rng = new Rng(seed * 31 + 7), want = WANT[Math.min(2, wins)]; rng.next(); if (P.length < 3) return null;
  const goals = T.goals, ahead = P.map((p, i) => { const x = p.pos.x - start.x, z = p.pos.z - start.z, l = Math.hypot(x, z) || 1, r = l < 700 ? nav.find(from, goals[i], {}, Infinity) : null; const soon = r && r.edges.length > 1 && nav.edges[from.edge].len - from.s < 130 && Math.abs(wrapPi(nav.edges[r.edges[1]].h0 - nav.edges[from.edge].h1)) > 0.6 ? 4 : 1; /* no corner while the tyres still smoke from the start */ return r && r.len > 90 && r.len < 900 && ![r, guided(nav, from, goals[i], GUIDE, Infinity)].some((w) => w?.edges.some((q, k) => k > 0 && turnsBack(nav, w.edges[k - 1], q))) /* neither for the rival nor on the sign */ ? soon * r.len * (1.6 - (-Math.sin(start.heading) * x - Math.cos(start.heading) * z) / l) : 1e9; });
  const firsts = P.map((_, i) => i).filter((i) => ahead[i] < 1e9).sort((a, b) => ahead[a] - ahead[b]).slice(0, 4); if (!firsts.length) return null; let best: number[] = [], bs = -1e9;
  for (let t = 0; t < 120; t++) { const path = [firsts[Math.floor(rng.next() * firsts.length)]]; let len = Math.min(700, ahead[path[0]]), turn = 0; while (len < want && path.length < 11) { const a = path[path.length - 1], o = P.map((_, i) => i).filter((i) => !path.includes(i) && D2[a][i] > 90 && D2[a][i] < 900); if (!o.length) break; const b = o[Math.floor(rng.next() * o.length)]; if (path.length > 1 && back(P[path[path.length - 2]].pos, P[a].pos, P[b].pos)) turn++; len += D2[a][b]; path.push(b); } const s = -Math.abs(len - want) / want * 4 - turn + (path.length > 2 ? 1 : 0); if (s > bs) { bs = s; best = path; } }
  const def: RaceDef = { id: duelId(k), name: `Duel: ${D.name}`, blurb: D.says.challenge?.[0] ?? '', type: 'sprint', district: world.districtAt(start.x, start.z), laps: 1, start: { ...start }, checkpoints: best.map((i) => ({ ...P[i].pos, name: P[i].name })), rivals: 1, traffic: 0.8, pursuit: wins >= 2 ? 1 : 0, hour: HOUR[(RIVAL_KEYS.indexOf(k) + wins) % 3], weather: 'clear', level: 1 };
  return asEvent(def, { duel: k, here, rivals: [k] });
}
const GUIDE = tasteOf('guide', 1);
const back = (z: V3, a: V3, b: V3) => { const x1 = a.x - z.x, z1 = a.z - z.z, x2 = b.x - a.x, z2 = b.z - a.z; return (x1 * x2 + z1 * z2) / (Math.hypot(x1, z1) * Math.hypot(x2, z2) || 1) < -0.7; };
