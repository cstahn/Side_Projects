/**
 * All 14 crash sites as a list: for the menu, the map, free roam and saves. No running mode needed.
 *   siteCards(g)   everything a card needs, built or not
 *   allSites()     the sites that exist in the city right now, with their full data
 */
import type { Game, SaveData } from '../../core/contracts';
import type { V3 } from '../../core/types';
import type { CrashSite } from '../../world/districts/data';
import { DISTRICTS } from '../../world/districts/index';
import { glasshouseSites } from './sites-glasshouse';

export interface SiteCard {
  /** four-way */ id: string; /** crash-four-way: for startRun('pileup', event) and save.d.events */ event: string;
  name: string; district: CrashSite['district']; star: string; blurb: string;
  medals: [number, number, number]; pos: V3 | null; /** Stands in the city already. */ ready: boolean; open: boolean; visited: boolean; medal: 0 | 1 | 2 | 3; best: number; level: number;
}
type Row = readonly [id: string, name: string, district: CrashSite['district'], star: string, level: number];
/** The master list in play order. Names and districts are fixed (docs/RACE-AND-CRASH-v0.2.md, 2.4). */
export const SITE_LIST: readonly Row[] = [
  ['four-way', 'Four-Way Stop', 'glasshouse', 'The big crossing under the crane', 1], ['window-shopping', 'Window Shopping', 'glasshouse', 'A street of glass fronts, buses', 1], ['level-five', 'Level Five', 'glasshouse', 'Off the car-park roof onto the queue', 1], ['off-ramp', 'Off-Ramp', 'glasshouse', 'Drop from the Skyway', 2],
  ['tanker-tuesday', 'Tanker Tuesday', 'rustwater', 'Fuel depot, tankers', 2], ['mind-the-gap', 'Mind the Gap', 'rustwater', 'The lifting bridge', 3], ['return-to-sender', 'Return to Sender', 'rustwater', 'Container stacks and the gantry', 4],
  ['checkout-time', 'Checkout Time', 'redrock', 'Motel forecourt and water tower', 3], ['off-the-rails', 'Off the Rails', 'redrock', 'Under the trestle', 5], ['gravel-business', 'Gravel Business', 'redrock', 'Quarry slope, rolling pipes', 6],
  ['wheel-of-misfortune', 'Wheel of Misfortune', 'candy', 'The ferris wheel', 4], ['brain-freeze', 'Brain Freeze', 'candy', 'The giant ice-cream cone', 5], ['pier-pressure', 'Pier Pressure', 'candy', 'The pier entrance', 6],
  ['rush-hour', 'Rush Hour', 'ring', 'Eight lanes of motorway', 7],
];
export const EVENT = 'crash-';
/** Medal lines that moved since the site was built. Here and not beside the site, because the files of the districts are part of the fingerprint of the baked map (tools/lib/map-hash.mjs); with the next bake they may go there.
 *  LAST GASP is a house that falls since v0.4: in 30 steered runs it was worth 65 million in the middle. These lines give as many golds, silvers and bronzes as before. */
const MOVED: Record<string, [number, number, number]> = { 'checkout-time': [80_000_000, 200_000_000, 430_000_000], /* wrecks cook off since v0.4: with 300 the gold came in 21 of 40 runs, before in 12 of 36 */ /* measured at the end of v0.4, 30 runs each of a decent and a great driver, before and after: with these lines gold is as rare as it was */ 'rush-hour': [95_000_000, 190_000_000, 320_000_000], 'off-ramp': [150_000_000, 215_000_000, 340_000_000], 'level-five': [130_000_000, 180_000_000, 360_000_000] };
let extra: CrashSite[] = [], seen = -1, joined: CrashSite[] = [];
/** Tests and dev pages: try a site that no district has yet. */
export function tryoutSites(s: CrashSite[]): void { extra = s; seen = -1; }
/** Sites in the city, later ones replace earlier ones with the same id. */
export function allSites(): CrashSite[] {
  let n = extra.length; for (const d of DISTRICTS) n += 100 + (d.data?.sites.length ?? 0); if (n === seen) return joined; seen = n; const m = new Map<string, CrashSite>();
  const home = DISTRICTS.some((d) => d.id === 'glasshouse') ? glasshouseSites : []; for (const s of [...home, ...DISTRICTS.flatMap((d) => d.data?.sites ?? []), ...extra]) m.set(s.id, MOVED[s.id] ? { ...s, medals: MOVED[s.id] } : s);
  const at = (id: string) => { const i = SITE_LIST.findIndex((r) => r[0] === id); return i < 0 ? 99 : i; }; return (joined = [...m.values()].sort((a, b) => at(a.id) - at(b.id)));
}
export const siteById = (id: string | undefined): CrashSite | undefined => { if (!id) return undefined; const k = id.startsWith(EVENT) ? id.slice(EVENT.length) : id; return allSites().find((s) => s.id === k); };
export const saved = (d: SaveData, id: string) => d.events[EVENT + id];
/** The medal that was won here. Medal lines have moved between versions: nothing that was won is ever taken away, and a best bill over a line of today counts as that medal. */
export const medalOf = (d: SaveData, id: string): 0 | 1 | 2 | 3 => { const e = saved(d, id), M = e && siteById(id)?.medals; let n = e?.stars ?? 0; if (M) for (let i = 0; i < 3; i++) if (e.best >= M[i]) n = Math.max(n, i + 1); return n as 0 | 1 | 2 | 3; };
/** Writes such medals into the save, so that everything that counts stars sees the same. True when there was something to write. */
export const keepMedals = (d: SaveData): boolean => { let any = false; for (const [id] of SITE_LIST) { const e = saved(d, id), n = medalOf(d, id); if (e && n > e.stars) { e.stars = n; any = true; } } return any; };
/** 1 for bronze, 2 silver, 3 gold, all sites together. */
export const medalPoints = (d: SaveData): number => { let n = 0; for (const r of SITE_LIST) n += medalOf(d, r[0]); return n; };
/** Every site is open from the beginning (playtest round 2). To close some again: d.level >= level || medalPoints(d) >= 2 * (level - 1). */
export const isOpen = (_d: SaveData, _level: number): boolean => true;
export function siteCards(g: Pick<Game, 'save' | 'world'>): SiteCard[] {
  const d = g.save.d; return SITE_LIST.map(([id, name, district, star, level]) => {
    const s = siteById(id), e = saved(d, id), lv = s?.level ?? level; return { id, event: EVENT + id, name: s?.name ?? name, district, star, blurb: s?.blurb ?? 'The paperwork for this one is still wet.', medals: s?.medals ?? [0, 0, 0], pos: s ? { x: s.ring.x, y: s.ring.y ?? g.world.groundY(s.ring.x, s.ring.z), z: s.ring.z } : null, ready: !!s, open: !!s && isOpen(d, lv), visited: !!e, medal: medalOf(d, id), best: e?.best ?? 0, level: lv };
  });
}
