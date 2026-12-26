import { describe, expect, it, vi } from 'vitest';
import { browserEnv, Guard, BEAT, BOOK, FRESH, GOOD, MARK, QUICK, ROW, SESSION, type Light } from '../src/core/guard';
import { keepNote, noteOf, payNote, RUN, type RunNote } from '../src/core/lastrun';
import { createSave, SAVE_KEY, type Store } from '../src/core/save';
import { payHalfway } from '../src/tasks/economy';
import type { Game, RunResult } from '../src/core/contracts';

class Mem implements Store { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }
class Bad implements Store { getItem(): string | null { throw new Error('SecurityError'); } setItem(): void { throw new Error('QuotaExceededError'); } removeItem(): void { throw new Error('SecurityError'); } }

/** A phone with one browser: pages come and go, the storage and the clock stay. */
class Phone {
  store: Store = new Mem(); tab: Store | null = new Mem(); t = 1e12; v = '0.3.1';
  open(force?: Light): Guard { const g = new Guard(); g.begin({ store: this.store, tab: this.tab, now: () => this.t, version: this.v }, force); return g; }
  /** Loads as far as the title. */ load(): Guard { const g = this.open(); if (g.stuck) return g; for (const s of ['Cars', 'Paint', 'City', 'shaders']) { this.t += 3000; g.doing('loading: ' + s); } g.doing('on title'); return g; }
  play(g: Guard, ms: number, what = 'playing rush'): void { g.tapped('PLAY'); g.doing(what); for (let t = 0; t < ms; t += BEAT) { this.t += BEAT; g.beat(true); } }
  /** Closed the way a page should be. */ close(g: Guard): void { g.leave(); this.t += 1000; }
  /** iOS: gone without a word, and opened again a moment later. */ kill(): void { this.t += 1500; }
  /** Killed in the middle of a run that went well for a while. */ late(g: Guard): void { this.play(g, QUICK + BEAT); this.kill(); }
}

describe('a page that was killed', () => {
  it('while loading: the next one is lighter and says so once', () => {
    const p = new Phone(), a = p.open(); expect(a.light).toBe(0); expect(a.news()).toBe(''); a.doing('loading: City'); p.kill();
    const b = p.open(); expect(b.killed).toMatchObject({ doing: 'loading: City', light: 0, why: 'room', v: '0.3.1' }); expect(b.light, 'two steps: it happens at every start').toBe(2); expect(b.stuck).toBe(false);
    b.doing('on title'); expect(b.news()).toBe('Your phone ran out of room, so the game now runs a little lighter.'); expect(b.news()).toBe(''); p.close(b);
    const c = p.load(); expect(c.killed).toBeNull(); expect(c.light).toBe(2); expect(c.news()).toBe('');
  });
  it('two seconds after PLAY, as on the tester\'s phone: it knows the button and the mode', () => {
    const p = new Phone(), a = p.load(); a.tapped('PLAY'); a.doing('playing race-lumen'); p.kill(); const b = p.load(); expect(b.killed?.doing).toBe('playing race-lumen, tapped PLAY'); expect(b.light).toBe(2);
    b.tapped('PLAY'); p.kill(); const c = p.load(); expect(c.killed?.doing).toBe('on title, tapped PLAY'); expect(c.light, 'the third start is the plainest there is').toBe(3); expect(c.news()).toBe('Your phone ran out of room again. The game now runs plain and without sound.'); expect(c.stuck).toBe(false);
    p.play(c, 6000); p.kill(); const d = p.load(); expect(d.light).toBe(3); expect(d.stuck, 'somebody taps every time: no loop').toBe(false); expect(d.news()).toMatch(/ran out of room again/); expect(d.kills).toHaveLength(3);
  });
  it('in a run that went well for a while: one step', () => { const p = new Phone(); for (const n of [1, 2, 3, 3]) { p.late(p.load()); const g = p.open(); expect(g.light).toBe(n); p.close(g); } });
  it('three times before anybody could tap: a plain page, no fourth start by itself', () => {
    const p = new Phone(); for (let i = 0; i < ROW; i++) { const g = p.open(); expect(g.stuck).toBe(false); expect(g.light).toBe([0, 2, 3][i]); g.doing('loading: Paint'); p.kill(); }
    const g = p.open(); expect(g.stuck).toBe(true); expect(p.store.getItem(MARK), 'the plain page cannot be killed for the game').toBeNull();
    p.kill(); expect(p.open().stuck, 'loaded again by the phone').toBe(true); p.close(g); const h = p.open(); expect(h.stuck).toBe(true);
    h.retry(); expect(h.stuck).toBe(false); h.doing('loading: Cars'); p.kill(); expect(p.open().stuck, 'one try, and back to the plain page').toBe(true);
    const k = p.open(); k.retry(); k.doing('on title'); k.tapped('PLAY'); p.close(k); expect(p.open().stuck, 'it came up: forgotten').toBe(false);
  });
  it('on the title without a tap counts as the same loop; an hour later one try is free', () => {
    const p = new Phone(); for (let i = 0; i < ROW; i++) { p.load(); p.kill(); } expect(p.open().stuck).toBe(true); p.t += 3_700_000; expect(p.open().stuck).toBe(false); p.kill(); expect(p.open().stuck).toBe(true);
  });
  it('can only be told while the mark is fresh', () => { const p = new Phone(); p.load(); p.t += FRESH + 1; const b = p.open(); expect(b.killed).toBeNull(); expect(b.light).toBe(0); });
});

describe('a page that ended properly', () => {
  it('closed, or hidden and thrown away: no kill', () => {
    const p = new Phone(), a = p.load(); p.play(a, 9000); a.leave(); a.doing('on pause'); a.beat(false); a.tapped('x'); /* timers may still fire behind the curtain */ p.kill(); const b = p.load(); expect(b.killed).toBeNull(); expect(b.light).toBe(0);
  });
  it('back in front the mark is there again', () => { const p = new Phone(), a = p.load(); a.leave(); expect(p.store.getItem(MARK)).toBeNull(); p.t += 60_000; a.back(); expect(p.store.getItem(MARK)).not.toBeNull(); p.kill(); expect(p.open().light).toBe(2); });
  it('a game in a second window is not a dead one: taken back as soon as it stirs', () => {
    const p = new Phone(), a = p.load(); p.play(a, 9000); p.tab = new Mem(); const b = p.open(); expect(b.light).toBe(2); for (let i = 0; i < 3; i++) { p.t += BEAT; a.beat(true); b.beat(false); } expect(b.killed).toBeNull(); expect(b.news()).toBe(''); expect(b.kills).toHaveLength(0); p.close(b); p.close(a); expect(p.load().light).toBe(0);
  });
  it('a browser that forgets the name of the tab with the page that died is no way out', () => { const p = new Phone(); p.play(p.load(), 9000); p.kill(); p.tab = new Mem(); const b = p.load(); for (let i = 0; i < 9; i++) { p.t += BEAT; b.beat(false); } expect(b.killed).not.toBeNull(); expect(b.light).toBe(2); });
  it('closed by an app without a word: only the second time counts, but while loading the first', () => {
    const p = new Phone(); p.play(p.load(), 9000); p.t += 20_000; p.tab = new Mem(); const b = p.load(); expect(b.killed).toBeNull(); p.play(b, 9000); p.t += 20_000; p.tab = new Mem(); expect(p.load().light).toBe(2);
    const q = new Phone(); q.open().doing('loading: City'); q.t += 20_000; q.tab = new Mem(); expect(q.open().light).toBe(2);
  });
});

describe('the way back', () => {
  const session = (p: Phone): Guard => { const g = p.load(); p.play(g, SESSION + BEAT); p.close(g); return g; };
  it('after some good sessions one step is tried; every new try waits four times as long, so it cannot loop', () => {
    const p = new Phone(); p.late(p.load()); let n = 0; const until = (l: Light): number => { let i = 0; for (; i < 500; i++) { const g = p.load(); if (g.light === l) { p.late(g); return i; } p.play(g, SESSION + BEAT); p.close(g); } return -1; };
    n = until(0); expect(n).toBe(GOOD); expect(until(0)).toBe(GOOD * 4); expect(until(0)).toBe(GOOD * 16); expect(p.load().light).toBe(1);
  });
  it('short looks are no good sessions', () => { const p = new Phone(); p.open(); p.kill(); for (let i = 0; i < 20; i++) { const g = p.load(); p.play(g, 9000); p.close(g); } expect(p.load().light).toBe(2); });
  it('a new version gets one step at once, and forgets the plain page', () => {
    const p = new Phone(); for (let i = 0; i < ROW; i++) { p.open(); p.kill(); } expect(p.open().stuck).toBe(true); p.v = '0.3.2'; const g = p.open(); expect(g.stuck).toBe(false); expect(g.light).toBe(2); p.close(g); session(p); expect(p.load().light, 'only once').toBe(2);
  });
  it('the player decides, until the phone does', () => {
    const p = new Phone(), a = p.load(); a.setMode('on'); expect(a.light, 'from the next start').toBe(0); p.close(a); const b = p.load(); expect(b.light).toBe(1); expect(b.mode).toBe('on'); b.setMode('off'); p.close(b); const c = p.load(); expect(c.light).toBe(0); p.late(c); const d = p.load(); expect(d.light).toBe(1); expect(d.mode).toBe('auto');
  });
  it('?light=2 is for this page only', () => { const p = new Phone(), a = p.open(2); expect(a.light).toBe(2); p.close(a); expect(p.open().light).toBe(0); });
});

describe('graphics taken away', () => {
  it('in front of the player: like a kill, and at most two starts by itself in ten minutes', () => {
    const p = new Phone(), a = p.load(); p.play(a, QUICK + BEAT); a.lost(false); expect(a.mayReload).toBe(true); a.reloads(); p.close(a); const b = p.load(); expect(b.killed, 'not counted twice').toBeNull(); expect(b.light).toBe(1); expect(b.kills[0]).toMatchObject({ why: 'picture', doing: 'playing rush, tapped PLAY' }); expect(b.news()).toMatch(/a little lighter/);
    b.lost(false); expect(b.mayReload).toBe(true); b.reloads(); p.close(b); const c = p.load(); expect(c.light, 'at once, before any tap: two steps').toBe(3); c.lost(false); expect(c.mayReload, 'now somebody has to ask').toBe(false); p.t += 600_000; expect(c.mayReload).toBe(true);
  });
  it('taken while the page slept, heard of when it wakes: not the game either', () => { const p = new Phone(), a = p.load(); p.play(a, 9000); a.leave(); p.t += 300_000; a.back(); p.t += 50; a.lost(false); a.reloads(); p.close(a); expect(p.load().light).toBe(0); });
  it('in the background: says nothing about the game, but counts for the limit', () => { const p = new Phone(); let g = p.load(); for (let i = 0; i < 2; i++) { g.lost(true); g.reloads(); p.close(g); g = p.load(); } expect(g.light).toBe(0); expect(g.mayReload).toBe(false); });
});

describe('storage', () => {
  it('that throws, or none at all: the game plays and remembers nothing', () => {
    for (const s of [new Bad(), null]) { const p = new Phone(); p.store = s as Store; p.tab = s; const g = p.load(); p.play(g, SESSION * 2); g.lost(false); g.reloads(); g.setMode('on'); g.leave(); g.back(); g.retry(); expect(g.light).toBe(0); expect(p.open().stuck).toBe(false); }
  });
  it('with rubbish in it', () => { for (const x of ['', '{', '7', '[]', 'null', '{"kills":[1,null,{"at":"x"}],"light":99,"row":"a","again":5,"mode":3}']) { const p = new Phone(); p.store.setItem(BOOK, x); p.store.setItem(MARK, x); const g = p.load(); expect(g.light).toBeLessThanOrEqual(3); expect(g.words).toContain('step'); expect(Array.isArray(g.kills)).toBe(true); p.close(g); } });
  it('in a frame without rights the question itself throws', () => {
    const was = [Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')] as const, no = { configurable: true, get() { throw new Error('SecurityError'); } };
    try { Object.defineProperty(globalThis, 'localStorage', no); Object.defineProperty(globalThis, 'sessionStorage', no); expect(browserEnv('1')).toMatchObject({ store: null, tab: null }); /* the name of the window outlives a page that loads itself again */ vi.stubGlobal('window', { name: '' }); { const a = new Guard(); a.begin(browserEnv('1')); a.lost(false); a.reloads(); a.leave(); const b = new Guard(); b.begin(browserEnv('1')); expect(b.light).toBe(2); expect(b.mayReload).toBe(true); b.reloads(); b.leave(); const c = new Guard(); c.begin(browserEnv('1')); expect(c.mayReload, 'no loop there either').toBe(false); vi.stubGlobal('window', { name: 'not ours' }); expect(browserEnv('1').tab).toBeNull(); vi.unstubAllGlobals(); } const s = new Mem(); Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: s }); expect(browserEnv('1').store).toBe(s); }
    finally { (['localStorage', 'sessionStorage'] as const).forEach((k, i) => { if (was[i]) Object.defineProperty(globalThis, k, was[i]!); else delete (globalThis as Record<string, unknown>)[k]; }); }
  });
});

describe('the run a kill has cut off', () => {
  const note = (o: Partial<RunNote> = {}): RunNote => ({ at: 1000, mode: 'race', title: 'Lumen', score: 42000, had: 0, best: 9000, wrecks: 6, smashes: 40, sec: 80, way: [2100, 4.5, 80], runs: 3, ...o });
  const saved = (): { st: Mem; s: ReturnType<typeof createSave> } => { const st = new Mem(), s = createSave(st); s.d.stats.runs = 3; s.flush(); return { st, s }; };
  it('is paid like QUIT, once, and is in the storage before the note goes', () => {
    const { st, s } = saved(), twin = createSave(null), r: RunResult = { mode: 'race', title: 'Lumen', place: 0, score: 42000, bestChain: 9000, wrecks: 6, smashes: 40, scrap: 0, notoriety: 0, stars: 0, records: [], unlocked: [], headline: '' }; twin.d.stats.runs = 3; expect(payHalfway(twin, r, 80)).toBe(true);
    keepNote(st, note()); const got = payNote(st, s, 2000); expect(got?.scrap).toBe(r.scrap); expect(got!.scrap).toBeGreaterThan(20); expect(s.d.scrap).toBe(twin.d.scrap); expect(s.d.notoriety).toBe(twin.d.notoriety); expect(s.d.level).toBe(twin.d.level); expect(s.d.stats).toMatchObject({ runs: 4, wrecks: 6, smashes: 40, bestChain: 9000, distance: 2100, seconds: 80 });
    expect(st.getItem(RUN)).toBeNull(); expect(JSON.parse(st.getItem(SAVE_KEY)!).scrap).toBe(s.d.scrap); expect(payNote(st, s, 3000)).toBeNull();
  });
  it('is not paid when it was already, when it was too short, or when another window writes it', () => {
    const a = saved(), was = a.s.d.scrap; keepNote(a.st, note({ runs: 2 })); expect(payNote(a.st, a.s, 2000)).toBeNull(); keepNote(a.st, note({ sec: 12 })); expect(payNote(a.st, a.s, 2000)).toBeNull(); expect(a.st.getItem(RUN)).toBeNull();
    keepNote(a.st, note({ at: 5000 })); expect(payNote(a.st, a.s, 2000)).toBeNull(); expect(a.st.getItem(RUN)).not.toBeNull(); a.st.setItem(RUN, '{"mode":"x"'); expect(payNote(a.st, a.s, 2000)).toBeNull(); expect(payNote(null, a.s, 2000)).toBeNull(); expect(a.s.d.scrap).toBe(was);
  });
  it('a drive pays only what is new since it was paid last', () => { const a = saved(), b = saved(); keepNote(a.st, note({ mode: 'roam', event: 'roam', score: 50000, had: 45000 })); keepNote(b.st, note({ mode: 'roam', event: 'roam', score: 50000 })); payNote(a.st, a.s, 2000); payNote(b.st, b.s, 2000); expect(a.s.d.notoriety).toBeLessThan(b.s.d.notoriety); expect(a.s.d.events.roam).toBeTruthy(); });
  it('is a small note of what the game knows', () => {
    const g = { playing: true, save: { d: { stats: { runs: 7 } } }, score: { total: 1000, chain: { active: true, pot: 200, mult: 3, atRisk: false }, run: { distance: 512.4, airTime: 1.23, seconds: 31.4 } }, modes: { live: true, carried: 400, event: { id: 'roam', mode: 'roam' }, tally: { wrecks: 2, smashes: 9, bestChain: 800 }, view: { mode: 'roam', title: 'Free roam', phase: 'play', timeUsed: 31.44 } } }, n = noteOf(g as unknown as Game, 5)!;
    expect(n).toMatchObject({ at: 5, mode: 'roam', event: 'roam', score: 1600, had: 400, wrecks: 2, sec: 31.4, way: [512, 1.2, 31], runs: 7 }); expect(JSON.stringify(n).length).toBeLessThan(300); g.modes.view.phase = 'intro'; expect(noteOf(g as unknown as Game)).toBeNull(); g.modes.view.phase = 'play'; g.playing = false; expect(noteOf(g as unknown as Game)).toBeNull();
  });
});
