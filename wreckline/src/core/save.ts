/**
 * What the game remembers between sessions: one JSON object with a version number.
 *  - A second copy (".bak") holds the save from the start of the session, in case the main one is damaged.
 *  - Broken, missing, blocked or full storage never crashes the game. Worst case: it plays without remembering.
 *  - `save.d` is always the same object, so other modules may keep a reference to it.
 * Settings live in their own entry (settings.ts), so wiping progress keeps them.
 */
import type { ISave, SaveData } from './contracts';

export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const SAVE_KEY = 'wreckline.save';
export const SAVE_VERSION = 4;
const STARTER = 'rivet';

/** localStorage when it really works (private windows and blocked cookies throw), otherwise null. */
export function browserStore(): Store | null {
  try {
    const s = globalThis.localStorage as Storage | undefined;
    if (!s || typeof s.setItem !== 'function') return null;
    s.setItem('wreckline.probe', '1'); s.removeItem('wreckline.probe');
    return s;
  } catch { return null; }
}

/** Runs `write` soon, at most once per burst, and immediately when the page is hidden or closed. */
export class LazyWriter {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private first = 0;
  constructor(private write: () => void, private wait = 700, private maxWait = 4000) {
    const now = () => this.flush();
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') now(); });
      document.addEventListener('pause', now); // Capacitor
    }
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', now);
  }
  get pending(): boolean { return this.timer !== null; }
  touch(): void {
    const t = Date.now();
    if (this.timer === null) this.first = t; else clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), Math.max(0, Math.min(this.wait, this.first + this.maxWait - t)));
  }
  flush(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer); this.timer = null; this.write();
  }
  cancel(): void { if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; } }
}

export const newSave = (): SaveData => ({
  version: SAVE_VERSION, notoriety: 0, level: 1, scrap: 100, car: STARTER, owned: [STARTER],
  paint: {}, upgrades: {}, roads: {}, found: [], events: {},
  stats: { wrecks: 0, smashes: 0, bestChain: 0, distance: 0, airTime: 0, runs: 0, seconds: 0 }, form: 0.12 /* FORM in modes/form.ts */, tutorial: 0, tally: {}, goals: {},
});

// ------------------------------------------------------------------ old saves
export type Migration = (old: any) => any;
/** MIGRATIONS[n] turns a version n save into version n + 1. Never edit an old entry, only add new ones. */
export const MIGRATIONS: Record<number, Migration> = {
  // Version 0: early builds wrote no version number and called the garage "cars".
  0: (o) => ({ ...o, owned: o.owned ?? o.cars }),
  // Version 1: eight cars, no counters for the unlock tasks. What the save can prove is credited, so nobody starts from nothing.
  1: (o) => {
    const e = isObj(o.events) ? Object.entries(o.events).filter((x): x is [string, Record<string, unknown>] => isObj(x[1])) : [], stars = (x: Record<string, unknown>) => int(x.stars, 0, 0, 3);
    const duels = e.reduce((n, [k, x]) => n + (k.startsWith('duel-') ? stars(x) : 0), 0), wins = e.filter(([k, x]) => x.place === 1 && !/^(duel|roam|rush|pile|crash|arena)/.test(k)).length;
    return { ...o, tally: { traffic: isObj(o.stats) ? int(o.stats.wrecks, 0) : 0, duels, wins } };
  },
  // Version 2: forty long levels, and events opened by their difficulty. Now sixty short ones with one thing each (src/tasks/economy.ts). The level of then is kept in
  // `was`: what it had opened stays open. The new level comes from the fame, at least as high as the old one; the card about it is shown once (`rules`).
  2: (o) => { const l = int(o.level, 1, 1, 60); return l < 2 ? o : { ...o, level: l, notoriety: Math.max(int(o.notoriety, 0), 1200 + 2000 * (l - 2) + 30 * (l - 2) * (l - 3)), was: l, rules: 1 }; },
  // Version 3: the car took the corners by itself. Now the driver does, and that is slower: the others start again a good step easier, once.
  // Whoever has played before is told so on the title, once (`drives`, ui/screens/menu.ts); a save without a single run belongs to somebody new.
  3: (o) => ({ ...o, ...(typeof o.form === 'number' && Number.isFinite(o.form) ? { form: Math.min(o.form, Math.max(0.05, o.form - 0.15)) } : {}), ...(isObj(o.stats) && int(o.stats.runs, 0) > 0 ? { drives: 1 } : {}) }),
};
/** Steps an old save up to `to`. Saves from a newer build are kept as they are; sanitize() then takes what it understands. */
export function migrate(raw: any, to = SAVE_VERSION, table: Record<number, Migration> = MIGRATIONS): any {
  let d = raw, v = Number.isInteger(raw?.version) && raw.version >= 0 ? raw.version : 0;
  for (; v < to; v++) { const f = table[v]; if (f) d = f(d); }
  return { ...d, version: v };
}

// ------------------------------------------------------------------ checking
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, or: number, lo = 0, hi = 1e15) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : or);
const int = (x: unknown, or: number, lo = 0, hi = 1e15) => Math.floor(num(x, or, lo, hi));
const opt = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined);
const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length < 80))] : []);
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function record<T>(x: unknown, f: (v: Record<string, unknown>) => T | null): Record<string, T> {
  const out: Record<string, T> = {};
  if (isObj(x)) for (const k of Object.keys(x)) { const v = x[k]; if (BAD_KEYS.has(k) || !isObj(v)) continue; const r = f(v); if (r) out[k] = r; }
  return out;
}
const colour = (x: unknown): string | null => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : null);

/** Any value in, a complete and valid save out. Every field is checked on its own, so one bad field costs only itself. */
export function sanitize(raw: unknown): SaveData {
  const d = newSave();
  if (!isObj(raw)) return d;
  d.notoriety = int(raw.notoriety, 0); d.level = int(raw.level, 1, 1, 999); d.scrap = int(raw.scrap, d.scrap);
  d.owned = strings(raw.owned); if (!d.owned.includes(STARTER)) d.owned.unshift(STARTER);
  d.car = typeof raw.car === 'string' && d.owned.includes(raw.car) ? raw.car : STARTER;
  d.paint = record(raw.paint, (v) => { const a = colour(v.a), b = colour(v.b), glow = colour(v.glow); return a && b ? { a, b, glow: glow ?? '#000000' } : null; });
  d.upgrades = record(raw.upgrades, (v) => ({ engine: int(v.engine, 0, 0, 9), armour: int(v.armour, 0, 0, 9), nitro: int(v.nitro, 0, 0, 9) }));
  d.roads = record(raw.roads, (v) => { const time = opt(v.time), damage = opt(v.damage); return time === undefined && damage === undefined ? null : { ...(time !== undefined ? { time } : {}), ...(damage !== undefined ? { damage } : {}) }; });
  d.found = strings(raw.found);
  d.events = record(raw.events, (v) => { const place = opt(v.place), time = opt(v.time), pile = opt(v.pile); return { stars: int(v.stars, 0, 0, 3), best: num(v.best, 0), ...(place ? { place: Math.floor(place) } : {}), ...(time ? { time } : {}), ...(pile ? { pile: Math.floor(pile) } : {}) }; });
  if (isObj(raw.stats)) for (const k of Object.keys(d.stats) as (keyof SaveData['stats'])[]) d.stats[k] = num(raw.stats[k], 0);
  if (typeof raw.form === 'number' && Number.isFinite(raw.form)) d.form = num(raw.form, 0, 0, 1);
  if (typeof raw.gear === 'string' && /^[a-z]{2,16}$/.test(raw.gear)) d.gear = raw.gear;
  d.tutorial = int(raw.tutorial, 0, 0, 0x7fffffff);
  if (isObj(raw.tally)) for (const k of Object.keys(raw.tally)) if (!BAD_KEYS.has(k) && k.length < 24) d.tally[k] = int(raw.tally[k], 0);
  if (isObj(raw.goals)) for (const k of Object.keys(raw.goals)) { const v = raw.goals[k]; if (!BAD_KEYS.has(k) && Array.isArray(v)) d.goals[k] = [0, 1, 2].map((i) => num(v[i], 0)); }
  const was = int(raw.was, 0, 0, 999); if (was) d.was = was; if (Array.isArray(raw.early)) d.early = strings(raw.early); if (int(raw.rules, 0)) d.rules = 1; if (int(raw.drives, 0)) d.drives = 1; if (Array.isArray(raw.words)) d.words = strings(raw.words);
  if (isObj(raw.club)) { const c = raw.club, have: Record<string, number> = {}; if (isObj(c.have)) for (const k of Object.keys(c.have)) if (!BAD_KEYS.has(k)) have[k] = num(c.have[k], 0); d.club = { open: strings(c.open).slice(0, 3), done: strings(c.done), have, ...(typeof c.plate === 'string' ? { plate: c.plate.slice(0, 12) } : {}) }; }
  return d;
}
/** Text from storage to a save, or null when it is not a save at all. */
export function parseSave(text: string | null | undefined): SaveData | null {
  if (!text) return null;
  try { const raw = JSON.parse(text); return isObj(raw) && ['version', 'notoriety', 'owned', 'stats'].some((k) => k in raw) ? sanitize(migrate(raw)) : null; } catch { return null; }
}

// ------------------------------------------------------------------ the save itself
export interface Save extends ISave {
  /** Where the current data came from. */ readonly origin: 'new' | 'main' | 'backup';
  /** False when the last write failed (storage full or blocked). */ readonly ok: boolean;
}
/** Leave `storage` out for the browser's own; pass null for a save that lives in memory only. */
export function createSave(storage: Store | null | undefined = browserStore()): Save {
  const read = (k: string) => { try { return storage?.getItem(k) ?? null; } catch { return null; } };
  const put = (k: string, v: string) => { try { storage?.setItem(k, v); return !!storage; } catch { return false; } };
  const main = read(SAVE_KEY);
  let origin: Save['origin'] = 'main', d = parseSave(main), ok = !!storage;
  if (d) put(SAVE_KEY + '.bak', main!);
  else {
    if (main) put(SAVE_KEY + '.broken', main); // kept, so a lost save can still be looked at
    d = parseSave(read(SAVE_KEY + '.bak')); origin = d ? 'backup' : 'new';
    d ??= newSave();
  }
  const data = d;
  const writer = new LazyWriter(() => { ok = put(SAVE_KEY, JSON.stringify(data)); });
  return {
    d: data, origin,
    get ok() { return ok; },
    touch: () => writer.touch(),
    flush: () => { writer.touch(); writer.flush(); },
    reset() {
      for (const k of ['was', 'early', 'rules', 'drives', 'words', 'club', 'gear'] as const) delete data[k]; Object.assign(data, newSave());
      writer.cancel(); ok = put(SAVE_KEY, JSON.stringify(data));
      try { storage?.removeItem(SAVE_KEY + '.bak'); } catch { /* nothing to remove */ }
    },
  };
}
