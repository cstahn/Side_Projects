/** What startRun('pileup', id) means: 'crash' or nothing = the open city, 'crash-four-way' (or just 'four-way') = straight to that site. */
import type { EventDef } from '../events';
import { EVENT, siteById } from './list';

export const OPEN_CITY = 'crash';
const made = new Map<string, EventDef>();
export function crashEvent(id?: string): EventDef {
  const s = siteById(id), key = s ? EVENT + s.id : OPEN_CITY, had = made.get(key); if (had && (!s || had.name === s.name)) return had;
  const e: EventDef = s ? { id: key, mode: 'pileup', name: s.name, blurb: s.blurb, district: s.district === 'ring' ? 'glasshouse' : s.district, level: s.level, goals: s.medals, traffic: 0.9, hour: s.hour ?? 0.5, weather: s.weather ?? 'clear' }
    : { id: OPEN_CITY, mode: 'pileup', name: 'Crash Mode', blurb: 'The whole city, with instructions.', district: 'glasshouse', level: 1, traffic: 0.9, hour: 0.3, weather: 'clear' };
  made.set(key, e); return e;
}
