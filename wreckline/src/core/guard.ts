/**
 * Never again a loop of crash and reload. A phone kills a page that takes too much memory and loads it again by itself, and the game would run into the same wall.
 * So every page leaves a mark behind: what it is doing, and every few seconds that it still lives. A page that is closed or hidden wipes it (iOS throws hidden pages
 * away without a word: that is no crash). Whoever finds a fresh mark at the start knows that the page before was killed.
 *   light    one step up after a kill (tier.ts: 1, 2, then 3 = plain), two steps when it came while loading or within QUICK of the first tap: Safari itself gives up
 *            on a page that dies twice in a row, so there is no time to try every step. Kept for this device. After some good sessions, or with a new version, one step back down is tried; every
 *            such try waits four times as long as the one before, so it cannot become a loop of its own.
 *   stuck    killed three times in a row before anybody could tap: a plain page with a button instead of the game (guard-view.ts).
 *   picture  graphics taken away while somebody was looking count like a kill, and the page loads itself again twice in ten minutes at most.
 * Everything stays in the storage of this device. Rules only, no page: tests/guard.test.ts runs them with a clock and a storage of its own. guard-on.ts starts it.
 */
import type { Store } from './save';

export type Light = 0 | 1 | 2 | 3;
export type LightMode = 'auto' | 'on' | 'off';
/** One death. `why`: room = the page was gone, picture = the graphics were. */
export interface Kill { at: number; doing: string; light: Light; why: 'room' | 'picture'; v: string }
interface Mark { at: number; doing: string; /** Taps on buttons so far. */ taps: number; /** When the first one came. */ first: number; /** The last one. */ last: string; light: Light; /** Which tab. */ tab: string }
interface Book { v: string; light: Light; mode: LightMode; /** Good sessions on this step. */ good: number; /** Steps back down that were tried with this version. */ downs: number; /** Kills in a row before the first tap. */ row: number; /** Marks of another tab that may have been a kill. */ hunch: number; kills: Kill[]; /** When the page loaded itself again. */ again: number[]; /** What the title still has to say. */ tell: '' | 'light' | 'plain' | 'full' }

export const BOOK = 'wreckline.guard', MARK = 'wreckline.mark', TAB = 'wreckline.tab';
/** ms. A mark older than FRESH says nothing. BEAT: how often it is renewed. SILENT: a tab that has not renewed it for so long is not alive any more. */
export const FRESH = 600_000, BEAT = 3000, SILENT = 9000;
/** Good sessions before a lighter step is given up, ms of play that make a session good, and kills in a row that are enough. */
export const GOOD = 5, SESSION = 90_000, ROW = 3;
/** ms after the first tap in which a kill counts as one of the start. */ export const QUICK = 45_000;
/** The page may load itself again so many times within so many ms. */ const AGAIN = 2, WITHIN = 600_000;

export interface Env { /** Lives as long as possible. */ store: Store | null; /** Lives as long as this tab. */ tab: Store | null; now(): number; version: string }
const works = (get: () => Store | undefined): Store | null => { try { const s = get(); if (!s) return null; s.setItem('wreckline.probe', '1'); s.removeItem('wreckline.probe'); return s; } catch { return null; } };
/** The storage of this browser. In a frame without rights the very question throws; then nothing is remembered and the game plays all the same. */
/** The name of the window outlives a page that loads itself again, also in a frame that may store nothing. Enough to stop a loop there. */
const inName = (): Store => { const P = 'tlc:', all = (): Record<string, string> => { try { return window.name.startsWith(P) ? (JSON.parse(window.name.slice(P.length)) as Record<string, string>) : {}; } catch { return {}; } }, keep = (o: Record<string, string>): void => { window.name = P + JSON.stringify(o); }; if (window.name && !window.name.startsWith(P)) throw new Error('that name is somebody else\'s'); return { getItem: (k) => all()[k] ?? null, setItem: (k, v) => keep({ ...all(), [k]: v }), removeItem: (k) => { const o = all(); delete o[k]; keep(o); } }; };
export const browserEnv = (version: string): Env => { const tab = works(() => globalThis.sessionStorage) ?? works(inName); return { store: works(() => globalThis.localStorage) ?? tab, tab, now: () => Date.now(), version }; };

const obj = (s: Store | null, k: string): Record<string, unknown> | null => { try { const x = JSON.parse(s?.getItem(k) ?? 'null'); return typeof x === 'object' && x && !Array.isArray(x) ? x : null; } catch { return null; } };
const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0), str = (x: unknown): string => (typeof x === 'string' ? x.slice(0, 90) : ''), step = (x: unknown): Light => Math.max(0, Math.min(3, Math.floor(num(x)))) as Light;
const put = (s: Store | null, k: string, v: unknown): void => { try { s?.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };

export class Guard {
  /** How light this page has to be. Set by begin(), never changed afterwards. */ light: Light = 0;
  /** The kill this start has found. */ killed: Kill | null = null;
  private env: Env = { store: null, tab: null, now: () => Date.now(), version: '' };
  private book: Book = { v: '', light: 0, mode: 'auto', good: 0, downs: 0, row: 0, hunch: 0, kills: [], again: [], tell: '' };
  private mark: Mark = { at: 0, doing: 'loading', taps: 0, first: 0, last: '', light: 0, tab: '' }; private away = true; private played = 0; private beatAt = 0; private counted = false; /** When the page came back to the front. */ private backAt = -1e12; private doubt: { tab: string; book: string } | null = null;

  /** Before anything big is made: what happened to the page before, and what follows from it. `force` = a step from the address, for tests: this page only. */
  begin(env: Env, force?: Light): void {
    this.env = env; const t = env.now(), B = this.read(), M = obj(env.store, MARK), age = M ? t - num(M.at) : Infinity, theirs = str(M?.tab); let id = '', known = true;
    try { id = env.tab?.getItem(TAB) ?? ''; known = !!env.tab; if (!id) env.tab?.setItem(TAB, (id = Math.floor(Math.random() * 1e9).toString(36))); } catch { known = false; }
    if (M && age > -60_000 && age < FRESH) {
      // The same tab: the page was killed. Another tab: an app may have closed that page without a word, so it counts at once only while loading, otherwise from the second time on.
      // A very fresh mark of another tab is a kill too (a browser may forget the name of a tab when its page dies), unless it goes on in a second window: beat() finds out and takes it back
      const other = known && !!theirs && theirs !== id; if (!other || age <= SILENT || str(M.doing).startsWith('loading') || ++B.hunch > 1) { if (other) this.doubt = { tab: theirs, book: JSON.stringify(B) }; this.killed = this.fell({ at: num(M.at), doing: str(M.doing) + (M.last ? `, tapped ${str(M.last)}` : ''), light: step(M.light), why: 'room', v: B.v }, !num(M.taps), num(M.at) - num(M.first)); }
    }
    if (B.v !== env.version) { if (B.v && B.light) B.light--; B.v = env.version; B.good = B.downs = B.row = 0; }
    else if (!this.killed && B.light && B.good >= GOOD * 4 ** B.downs) { B.light--; B.good = 0; B.downs++; }
    if (B.row >= ROW && t - (B.kills.at(-1)?.at ?? 0) > 6 * WITHIN) B.row = ROW - 1; // an hour later the phone may have room again: one try
    this.light = force ?? (B.mode === 'on' ? (Math.max(1, B.light) as Light) : B.mode === 'off' ? 0 : B.light); this.write(); this.mark = { at: t, doing: 'loading', taps: 0, first: 0, last: '', light: this.light, tab: id }; this.away = false; this.beatAt = t; if (!this.stuck) this.stamp(); else this.wipe();
  }
  private read(): Book {
    const x = obj(this.env.store, BOOK) ?? {}, L = (Array.isArray(x.kills) ? x.kills : []).filter((k) => typeof k === 'object' && k) as Record<string, unknown>[];
    return (this.book = { v: str(x.v), light: step(x.light), mode: x.mode === 'on' || x.mode === 'off' ? x.mode : 'auto', good: num(x.good), downs: Math.min(9, num(x.downs)), row: num(x.row), hunch: num(x.hunch), kills: L.slice(-6).map((k) => ({ at: num(k.at), doing: str(k.doing), light: step(k.light), why: k.why === 'picture' ? 'picture' : 'room', v: str(k.v) })), again: (Array.isArray(x.again) ? x.again : []).map(num).slice(-4), tell: x.tell === 'light' || x.tell === 'plain' || x.tell === 'full' ? x.tell : '' });
  }
  private write(): void { put(this.env.store, BOOK, this.book); }
  private stamp(): void { if (!this.away) put(this.env.store, MARK, this.mark); }
  private wipe(): void { try { this.env.store?.removeItem(MARK); } catch { /* nothing there */ } }
  /** `early`: nobody had tapped anything yet, so it happens again by itself. `after`: ms from the first tap. */
  private fell(k: Kill, early: boolean, after: number): Kill {
    const B = this.book, was = B.light; B.kills = [...B.kills, k].slice(-6); B.light = Math.max(B.light, Math.min(3, k.light + (early || after < QUICK ? 2 : 1))) as Light; B.good = 0; B.row = early ? B.row + 1 : 0; B.tell = k.light === 3 && was === 3 ? 'full' : B.light === 3 ? 'plain' : 'light'; if (B.mode === 'off') B.mode = 'auto'; /* the phone has answered that question */ return k;
  }

  // ------------------------------------------------------------------ while the page lives
  /** What the game is doing now: "loading: City", "on title", "playing race-lumen". */
  doing(what: string): void { if (what === this.mark.doing) return; this.mark.doing = what.slice(0, 60); this.mark.at = this.env.now(); this.stamp(); }
  /** A button was tapped: noted before it does anything, because that may be the last thing this page does. */
  tapped(label: string): void { if (!this.mark.taps++) this.mark.first = this.env.now(); this.mark.last = label.slice(0, 24); this.mark.at = this.env.now(); this.stamp(); if (this.book.row) { this.book.row = 0; this.write(); } }
  /** Every BEAT ms. */
  beat(playing: boolean): void {
    const t = this.env.now(), d = Math.min(t - this.beatAt, 2 * BEAT); this.beatAt = t; if (this.away) return; if (this.doubt) this.alive(); this.mark.at = t; this.stamp(); if (playing) this.played += d;
    if (this.played >= SESSION && !this.counted) { this.counted = true; this.book.good++; this.book.hunch = 0; this.write(); }
  }
  /** The page that was taken for dead still writes its mark: nothing has happened. This page stays as light as it is, the next one starts as before. */
  private alive(): void { const M = obj(this.env.store, MARK), D = this.doubt!; if (!M || M.tab !== D.tab) return; this.doubt = null; this.killed = null; const { light, good, row, hunch, kills, tell, mode } = JSON.parse(D.book) as Book; Object.assign(this.book, { light, good, row, hunch, kills, tell, mode }); this.write(); }
  /** Closed properly, or hidden: from here on it may end without a word. */
  leave(): void { this.away = true; this.wipe(); }
  /** In front again. */
  back(): void { if (!this.away || this.stuck) return; this.away = false; this.backAt = this.beatAt = this.mark.at = this.env.now(); this.stamp(); }

  // ------------------------------------------------------------------ when it goes wrong
  /** The graphics are gone. In the background iOS does that to everybody and it says nothing about this game. */
  lost(hidden: boolean): void { if (!hidden && this.env.now() - this.backAt > 5000 /* a page asleep hears of it only when it wakes */) this.fell({ at: this.env.now(), doing: this.now, light: this.light, why: 'picture', v: this.env.version }, false, this.mark.taps ? this.env.now() - this.mark.first : 0); this.write(); }
  /** May the page load itself again without being asked? */ get mayReload(): boolean { const t = this.env.now(); return this.book.again.filter((x) => t - x < WITHIN).length < AGAIN; }
  /** It does so now. */ reloads(): void { this.book.again = [...this.book.again, this.env.now()].slice(-4); this.write(); }
  /** Killed again and again before anybody could tap: do not start the game by itself. */ get stuck(): boolean { return this.book.row >= ROW; }
  /** TRY AGAIN on the plain page: one more go, and back to that page if it fails. */ retry(): void { this.book.row = ROW - 1; this.write(); this.mark.doing = 'loading'; this.away = false; this.beatAt = this.mark.at = this.env.now(); this.stamp(); }

  // ------------------------------------------------------------------ what the page shows
  get mode(): LightMode { return this.book.mode; }
  /** Settings > Screen. Works from the next start. */ setMode(m: LightMode): void { this.book.mode = m; this.write(); }
  /** What the title has to say, once. */ news(phone = true): string { const k = this.book.tell, who = phone ? 'Your phone' : 'This device'; if (!k) return ''; this.book.tell = ''; this.write(); return k === 'light' ? `${who} ran out of room, so the game now runs a little lighter.` : k === 'plain' ? `${who} ran out of room again. The game now runs plain and without sound.` : `${who} ran out of room again. Closing other tabs and apps helps.`; }
  /** The last deaths, newest first. */ get kills(): readonly Kill[] { return [...this.book.kills].reverse(); }
  /** What the mark says. */ get now(): string { return this.mark.doing + (this.mark.last ? `, tapped ${this.mark.last}` : ''); }
  /** For the panel for testers. */ get words(): string { const B = this.book, E = this.env; return `step ${this.light} (${B.mode}, kept ${B.light}), good ${B.good}, in a row ${B.row}, storage ${!E.store ? 'none' : E.store === E.tab ? 'this tab only' : 'yes'}`; }
}
export const guard = new Guard();
