/**
 * Everything on the map that has a place and a name: start lines, crash sites, landmarks, hidden things.
 * The one spot where the interface looks at the districts' data and at the modes' extras, so a missing piece only ever means fewer marks.
 */
import type { Game } from '../core/contracts';
import type { DistrictId, V3 } from '../core/types';
import { EVENTS, type EventDef } from '../modes/events';
import { siteCards as list, type SiteCard } from '../modes/crash/list';
export type { SiteCard };

export interface StartLine { id: string; name: string; type: 'circuit' | 'sprint' | 'scramble' | 'duel'; pos: V3; open: boolean }
export interface Hidden { id: string; kind: 'billboard' | 'gate' | 'jump'; pos: V3; name?: string }
export interface Named { id: string; name: string; pos: V3; secret: boolean }
export interface Truck { pos: V3; heading?: number }

type Extra = { races?: readonly EventDef[]; starts?: readonly StartLine[]; siteCards?: () => SiteCard[] };
const extra = (g: Game) => g.modes as unknown as Extra;
const NONE: never[] = [];

/** Races, those of the districts included. */
export const raceEvents = (g: Game): readonly EventDef[] => extra(g).races ?? EVENTS.filter((e) => e.mode === 'race');
export const starts = (g: Game): readonly StartLine[] => extra(g).starts ?? NONE;
export function siteCards(g: Game): SiteCard[] {
  try { return extra(g).siteCards?.() ?? list(g); } catch (e) { console.warn('site list', e); return NONE; }
}
export const trucks = (g: Game): readonly Truck[] => (g.modes.view.race as unknown as { pursuit?: Truck[] } | null | undefined)?.pursuit ?? NONE;
export const hidden = (g: Game): readonly Hidden[] => (g.tasks as unknown as { collect?: { list: Hidden[] } }).collect?.list ?? NONE;

let named: { src: unknown; list: Named[] } = { src: null, list: [] };
export function landmarks(g: Game): Named[] {
  const L = g.world.data?.landmarks; if (!L) return NONE;
  if (named.src !== L || named.list.length !== L.length) named = { src: L, list: L.map((l) => ({ id: l.id, name: l.name, pos: { x: l.at.x, y: l.at.y ?? 0, z: l.at.z }, secret: !!l.secret })) };
  return named.list;
}

/** Hidden things show on the maps once you have driven past them, found or not. Kept on this device only. */
export class Seen {
  private ids = new Set<string>(); private found = new Set<string>(); private n = -1; private at = 0; private dirty = 0; private src: unknown = null;
  constructor(private g: Game) { try { for (const s of JSON.parse(localStorage.getItem('wl.seen') ?? '[]') as string[]) this.ids.add(s); } catch { /* private mode */ } }
  has(id: string): boolean { return this.ids.has(id) || this.found.has(id); }
  got(id: string): boolean { return this.found.has(id); }
  /** The save was erased. */ forget(): void { this.ids.clear(); this.n = -1; try { localStorage.removeItem('wl.seen'); } catch { /* private mode */ } }
  /** A few times a second: look at a slice of the list, never all of it. */
  update(): void {
    const g = this.g, L = hidden(g), f = g.save.d.found, p = g.vehicles.player.pos;
    if (f.length !== this.n || this.src !== f) { this.n = f.length; this.src = f; this.found.clear(); for (const id of f) this.found.add(id); }
    for (let i = 0; i < 24 && i < L.length; i++) { const c = L[(this.at = (this.at + 1) % L.length)]; if (!this.ids.has(c.id) && Math.abs(c.pos.x - p.x) < 55 && Math.abs(c.pos.z - p.z) < 55) { this.ids.add(c.id); this.dirty++; } }
    if (this.dirty && this.at < 24) { this.dirty = 0; try { localStorage.setItem('wl.seen', JSON.stringify([...this.ids])); } catch { /* not stored */ } }
  }
}
