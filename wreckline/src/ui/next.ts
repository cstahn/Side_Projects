/**
 * WHAT NOW? After every run, on the title and in the garage there is ONE clear next step: what is nearly reached, how far this run brought it, and the run that gets it.
 *   nextStep()  what brings the player further, whichever mode that is. The big button on the title and in the menu, the small one on every result.
 *     1. The first session, as one line: Sundown Rush, first race, first crash site, first duel or arena, and then "the city is yours".
 *     2. Something that has just opened, otherwise whatever needs the fewest runs: a vehicle, a level, an order of the club, a duel ladder.
 *     It stays the same on the result, the title and the menu (`kept`) until it is done, no longer possible, or something new has opened.
 *   after()     the two buttons of a result. The big one stays in the mode the player is in: RETRY until it is won, then the next one of its kind.
 *     While the first session runs, a good result leads on along the line instead, and RETRY is the small one.
 *   crashAgain()  the same for the bill of a crash: RETRY while the gold is open, twice in a row at most, then the next site. As often as they like when it was close (crashNear).
 * It reads the save and the result and changes nothing in them.
 */
import type { Game, Goal, RunResult, SaveData } from '../core/contracts';
import type { ModeId } from '../core/types';
import { DIRT_GATES, eventOpen, levelProgress, MAX_LEVEL, nextRung, PAINTS, paintOpen, paintOf, UPGRADE_LINES, upgradePrice, type Rung } from '../tasks/economy';
import { orders, type Order } from '../tasks/club';
import { ladder } from '../modes/duel';
import { EVENTS, starText, sunny, type EventDef } from '../modes/events';
import { built, fleet, qty, type CarCard } from './fleet';
import { hidden, raceEvents, siteCards } from './places';
import { atRoad } from '../modes/firstfind';
import { commas, nick, sentence, title } from './dom';
import { distanceText } from './hud/arrow';

export interface Step {
  kind: 'retry' | 'next' | 'keep' | 'line' | 'new' | 'car' | 'level' | 'club' | 'duel' | 'find';
  /** On the button, at most about 18 letters: what it starts. */ label: string;
  /** Above it: "16 more wrecks: Tusk is yours". */ line: string;
  /** The bar, 0..1: before this run and now. No bar when `now` is missing. */ was?: number; now?: number;
  mode: ModeId; event?: string; /** A place in the open city to be shown the way to. */ goal?: Goal;
  /** What it is about, whatever the numbers say by now: 'car tusk', 'level 11'. */ about?: string;
}

/** Seconds an ordinary driver took, middle of 40 recorded races of v0.3. A race that is not in here is judged by its length. */
const TOOK: Record<string, number> = { 'race-glass': 55, 'race-candy': 110, 'race-post': 60, 'wreckline-lap': 105, 'race-rust': 90, 'glass-humps': 95, 'candy-lost-property': 80, 'city-1': 105, 'race-lumen': 80, 'glass-curtain': 85, 'hairpin-happiness': 80, 'rw-inventory': 70, 'glass-errands': 85, 'lost-property': 105, 'flash-flood': 125, 'candy-needlework': 155, 'city-2': 245, 'race-red': 165, 'race-tow': 95, 'glass-crosstown': 80 };
/** Minutes a race takes, for its card: your own best time, else what it took others, else its length (metres between the checkpoints, at 36 m/s). In halves. */
export function raceMinutes(g: Game, e: EventDef): string {
  let s = g.save.d.events[e.id]?.time ?? 0; const R = e.race; s ||= TOOK[e.id] ?? 0;
  if (!s && R) { const P = R.type === 'circuit' ? R.checkpoints : [R.start, ...R.checkpoints]; let m = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (i + 1 < P.length || R.type === 'circuit') m += Math.hypot(a.x - b.x, a.z - b.z); } s = (m * Math.max(1, R.type === 'circuit' ? R.laps : 1)) / 36; }
  return s < 75 ? '1' : (Math.round(s / 30) / 2).toString().replace('.5', '½');
}
// ------------------------------------------------------------------ what this run has brought
/** How things stood when the run began. */
export class Mark {
  private fame = 0; private cars: Record<string, number> = {}; private club: Record<string, number> = {}; event = '';
  take(g: Game): void { const d = g.save.d; this.fame = d.notoriety; this.club = { ...d.club?.have }; this.cars = {}; for (const c of fleet(g)) if (c.unlock) this.cars[c.id] = c.unlock.have; const id = (g.modes as { event?: { id: string } }).event?.id ?? ''; this.event = id; }
  level(d: SaveData): [number, number] { const p = levelProgress(d.notoriety), into = p.into - (d.notoriety - this.fame); return [p.need ? Math.max(0, into / p.need) : 1, p.share]; }
  car(c: CarCard): number { return this.cars[c.id] ?? c.unlock?.have ?? 0; }
  order(id: string): number { return this.club[id] ?? 0; }
}

// ------------------------------------------------------------------ which run
const GOOD = (d: SaveData, id: string): number => d.events[id]?.stars ?? 0;
const first = <T>(L: readonly T[], ...f: ((x: T) => boolean)[]): T | undefined => { for (const q of f) { const x = L.find(q); if (x) return x; } return L[0]; };
/**
 * What was recommended and is not done yet: the step, and the race. For this session and this save only. `was` = the entry of its event in the save when it was named: every
 * finished run writes a new one, so another object there means it was driven.
 */
interface Kept { step?: Step; stepWas?: unknown; race?: string; raceWas?: unknown }
const kept = new WeakMap<SaveData, Kept>(), keptOf = (d: SaveData): Kept => { let k = kept.get(d); if (!k) kept.set(d, (k = {})); return k; };
/** After erasing: the save is still the same object, but nobody has been told anything. */ export const forgetNext = (d: SaveData): void => { kept.delete(d); };
const place = (g: Game, id: string): EventDef | undefined => raceEvents(g).find((e) => e.id === id);
/** The next race: the one that was named already and not driven since, what the modes suggest, else the easiest open one that was never driven, else one that still has stars. */
function race(g: Game, ok: (e: EventDef) => boolean = () => true): { event: string; name: string } {
  const d = g.save.d, id = g.modes.nextRace, L = raceEvents(g).filter((e) => eventOpen(d, e.id)), K = keptOf(d), old = K.race && d.events[K.race] === K.raceWas ? L.find((q) => q.id === K.race) : undefined, e = (old && ok(old) ? old : undefined) ?? (id && place(g, id) && ok(place(g, id)!) ? place(g, id) : undefined) ?? first(L.filter(ok), (q) => !d.events[q.id] && q.race?.type !== 'scramble', (q) => !d.events[q.id], (q) => GOOD(d, q.id) < 3) ?? L[0]; if (!old && e) { K.race = e.id; K.raceWas = d.events[e.id]; } return { event: e?.id ?? 'race-glass', name: title(e?.name ?? 'Next race') };
}
function arena(g: Game, stars = 3): { event: string; name: string } { const d = g.save.d, L = EVENTS.filter((e) => e.mode === 'arena' && eventOpen(d, e.id)), e = first(L, (q) => !d.events[q.id], (q) => GOOD(d, q.id) < stars) ?? EVENTS.find((q) => q.mode === 'arena')!; return { event: e.id, name: title(e.name) }; }
function site(g: Game, medal = 3): { event: string; name: string } { const S = siteCards(g).filter((s) => s.open && s.ready), s = first(S, (q) => !q.visited, (q) => q.medal < medal); return { event: s?.event ?? 'crash', name: s ? title(s.name) : 'Crash site' }; }
/** The rival with the most wins against them who is not beaten yet. */
function rival(g: Game): { event: string; name: string; wins: number; next: string } { const L = ladder(g.save.d).filter((r) => r.wins < 3).sort((a, b) => b.wins - a.wins), r = L[0] ?? ladder(g.save.d)[0]; return { event: 'duel-' + r.key, name: nick(r.name), wins: r.wins, next: title(r.next) }; }
/** The nearest hidden thing that is still open. */
function find(g: Game, ok: (id: string) => boolean = () => true): { goal: Goal; dist: number } | null {
  const p = g.vehicles.player.pos, had = new Set(g.save.d.found); let b: ReturnType<typeof hidden>[number] | null = null, bd = 1e9, bk = 1e9; /* a billboard beside a road, at its height, is seen from the wheel: anything else has to be 250 m nearer */ for (const h of hidden(g)) { if (had.has(h.id) || !ok(h.id) || (h as { secret?: boolean }).secret) continue; const d = Math.hypot(h.pos.x - p.x, h.pos.z - p.z); if (d >= bk) continue; const k = h.kind === 'billboard' && atRoad(g, h.pos) ? d : d + 250; if (k < bk) { bk = k; bd = d; b = h; } }
  return b ? { goal: { kind: 'find', id: b.id, name: b.name ?? { billboard: 'A billboard', gate: 'A gate', jump: 'A big jump' }[b.kind], pos: { ...b.pos } }, dist: bd } : null;
}
type Run = Pick<Step, 'mode' | 'event' | 'goal' | 'label'>;
const RUSH = (g: Game): Run => ({ mode: 'roam', event: 'rush', label: sunny(g.save.d.stats.runs) ? 'Sundown Rush' : 'Midnight Rush' }), ROAM = (goal?: Goal): Run => ({ mode: 'roam', event: 'roam', goal, label: 'Free Roam' });
const as = (mode: ModeId, e: { event: string; name: string }, pre = ''): Run => ({ mode, event: e.event, label: (pre + e.name).length > 19 ? e.name : pre + e.name });
/** The run that brings a vehicle closest, and how much of its task one run usually brings. */
const WAY: Record<string, [per: number, run: (g: Game) => Run]> = {
  tusk: [16, RUSH], dunerat: [2, (g) => ROAM(find(g, (id) => /(^|-)jump-/.test(id))?.goal)], oldflame: [0.7, (g) => as('race', rival(g), 'Duel: ')], meter: [2, () => ROAM()], vesper: [0.6, (g) => as('race', race(g, (e) => GOOD(g.save.d, e.id) < 3))], towtruck: [0.5, () => ROAM()],
  ballast: [0.8, (g) => as('arena', arena(g, 2))], highchair: [1, (g) => ROAM(find(g, (id) => (DIRT_GATES as readonly string[]).includes(id))?.goal)], lastsupper: [5, (g) => ROAM(find(g)?.goal)], nightbus: [0.6, (g) => as('pileup', site(g, 2), 'Crash: ')], switchblade: [0.5, (g) => as('race', race(g, (e) => GOOD(g.save.d, e.id) < 3))], premium: [0.4, (g) => as('pileup', site(g, 3), 'Crash: ')],
};
const MORE: Record<string, [string, string]> = {
  tusk: ['more wreck', 'more wrecks'], dunerat: ['more big jump', 'more big jumps'], oldflame: ['more duel won', 'more duels won'], meter: ['more side job', 'more side jobs'], vesper: ['more race won', 'more races won'], towtruck: ['more Repo Men job', 'more Repo Men jobs'], ballast: ['more arena with 2 stars', 'more arenas with 2 stars'], highchair: ['more dirt track gate', 'more dirt track gates'], lastsupper: ['more find', 'more finds'], nightbus: ['more silver', 'more silvers'], switchblade: ['more 3-star event', 'more 3-star events'], premium: ['more gold', 'more golds'],
};
/** Fame of an ordinary run (src/tasks/economy.ts, tried on recorded careers). */ const USUAL = 2600;
const brings = (r: Rung | undefined): string => (!r ? 'a big envelope of scrap' : r.kind === 'car' ? `${title(r.name)} is yours` : r.kind === 'paint' ? `paint "${title(r.name)}"` : r.kind === 'glow' ? `underglow "${title(r.name)}"` : `opens ${title(r.name)}`);
function way(g: Game, o: Order): Run {
  const d = g.save.d; if (o.go.event === 'rush') return RUSH(g); if (o.go.event === 'duel') return as('race', rival(g), 'Duel: '); if (o.go.mode === 'arena') return as('arena', arena(g)); if (o.go.mode === 'pileup') return as('pileup', site(g), 'Crash: '); if (o.go.mode === 'roam') return ROAM(o.on === 'find' ? find(g)?.goal : undefined);
  const wet = (e: EventDef): boolean => /rain|drizzle|storm/.test(e.weather), night = (e: EventDef): boolean => e.hour < 5.4 || e.hour >= 19; return as('race', race(g, (e) => eventOpen(d, e.id) && (!o.wet || wet(e)) && (!o.light || (o.light === 'night') === night(e))));
}
/** For the club screen. */ export const orderStep = (g: Game, o: Order): Step => ({ kind: 'club', line: o.text, ...((w) => ({ ...w, label: w.label.replace(/^Crash: /, '') }))(way(g, o)) }); /* the stamp beside it says that it is a crash */

// ------------------------------------------------------------------ nearly
/** "0.8 s from the win". '' = it was not close. */
export function nearMiss(g: Game, r: RunResult): string {
  if (r.dnf) return ''; const S = g.modes.view.standings, me = S.find((s) => s.you) as { gap?: number; score: number } | undefined, id = (g.modes as { event?: { id: string } }).event?.id ?? '';
  if (r.mode === 'race' && r.place > 1 && me?.gap !== undefined) {
    if (id.startsWith('duel-')) return me.gap > 0 && me.gap < 8 ? `${me.gap.toFixed(1)} s behind. Once more?` : ''; if (me.gap > 0 && me.gap <= 2.5) return `${me.gap.toFixed(1)} s from the win`;
    const third = S.find((s) => s.place === 3) as { gap?: number } | undefined, d = r.place > 3 && third?.gap !== undefined ? me.gap - third.gap : 9; if (d > 0 && d <= 2) return `${d.toFixed(1)} s from the podium`;
  }
  if (r.mode === 'race' && r.place === 1 && r.time && r.bestTime && r.time > r.bestTime && r.time - r.bestTime < 0.7) return `${(r.time - r.bestTime).toFixed(1)} s off your best time`;
  const G = EVENTS.find((e) => e.id === id)?.goals; if (G && (r.mode === 'roam' || r.mode === 'arena') && r.stars < 3) { const pts = r.mode === 'arena' ? me?.score ?? r.score : r.score, q = G[r.stars]; if (q && pts < q && pts > q * 0.8 && r.stars >= GOOD(g.save.d, id)) return `${Math.ceil((q - pts) / 100) * 100} points from ${['a star', 'two stars', 'three stars'][r.stars]}`.replace(/(\d)(?=(\d{3})+ )/g, '$1,'); }
  return '';
}

// ------------------------------------------------------------------ the first session
export const LINE = 5;
/** Which station of the first session comes next, 2 to 5; 0 = the line is behind them (or they came from an older version). */
export function station(d: SaveData): number {
  if (d.was || d.words?.includes('city') || d.stats.runs >= 8 /* whoever has found their own way needs no line */) return 0; const E = Object.keys(d.events), any = (re: RegExp): boolean => E.some((k) => re.test(k)); if (!d.stats.runs) return 1; if (!E.some((k) => !/^(roam|rush|pile|crash|arena|duel)/.test(k))) return 2; if (!any(/^crash-/)) return 3; if (!any(/^(arena|duel)-/)) return 4; return d.events.roam ? 0 : 5;
}
const line = (g: Game, n: number): Step => {
  const of = (what: string) => `Step ${n} of ${LINE}. ${what}`, bar = { was: (n - 2) / LINE, now: (n - 1) / LINE }; if (n <= 1) return { kind: 'line', ...RUSH(g), line: 'Two minutes. Everything must go.' }; if (n === 2) return { kind: 'line', ...bar, ...as('race', race(g)), label: 'First Race', line: of('Race the club') };
  if (n === 3) return { kind: 'line', ...bar, ...as('pileup', site(g)), label: 'First Crash', line: of('One crossing, one big bill') }; if (n === 4) { const a = eventOpen(g.save.d, 'arena-bowl'); return { kind: 'line', ...bar, ...(a ? as('arena', arena(g)) : as('race', rival(g))), label: a ? 'First Arena' : 'First Duel', line: of(a ? 'Three minutes in the Bowl' : 'One rival, one on one') }; }
  return { kind: 'line', ...bar, ...ROAM(find(g)?.goal), label: 'Free Roam', line: 'The city is yours. All of it' };
};

// ------------------------------------------------------------------ the answer
/** The races and arenas this run has opened and nobody has driven yet. */
const opened = (g: Game, r: RunResult): EventDef[] => r.unlocked.flatMap((t) => { const m = /^NEW EVENT: (.+)$/i.exec(t), e = m && [...raceEvents(g), ...EVENTS.filter((q) => q.mode === 'arena')].find((q) => q.name.toUpperCase() === m[1].toUpperCase()); return e && !g.save.d.events[e.id] ? [e] : []; });
export const nextStep = (g: Game, r: RunResult | null, mark: Mark): Step => steps(g, r, mark)[0];
/** All of them, the kept one first, then the nearest. */
function steps(g: Game, r: RunResult | null, mark: Mark): Step[] {
  const d = g.save.d, L = all(g, r, mark), here = L[0].kind === 'find' ? L.shift()! : null /* a sign for whoever drives on right now, no goal */, K = keptOf(d), old = K.step; if (L[0].kind === 'line') return L;
  let S = L[0]; if (old && !(S.kind === 'new' && S.about !== old.about)) {
    const fits = !old.goal || !d.found.includes(old.goal.id ?? ''), same = L.find((s) => s.about === old.about), driven = d.events[old.event ?? ''] !== K.stepWas;
    if (old.kind === 'new') { if (!driven && (!old.event || eventOpen(g.save.d, old.event))) S = old; } /* it stands in no list once its result is closed */ else if (same && !(driven && old.kind === 'level')) S = driven || !fits ? same : { ...same, mode: old.mode, event: old.event, goal: old.goal, label: old.label }; // the same goal with today's numbers; after its run the next run for it
  }
  if (S !== old) { if (!old || S.about !== old.about || S.event !== old.event || d.events[S.event ?? ''] !== K.stepWas) K.stepWas = d.events[S.event ?? '']; K.step = S; }
  return [...(here ? [here] : []), S, ...L.filter((s) => s.about !== S.about)];
}
function all(g: Game, r: RunResult | null, mark: Mark): Step[] {
  const d = g.save.d, n = station(d), ev = (g.modes as { event?: { id: string } }).event?.id;
  if (n) return [line(g, n)]; const top: Step[] = [];
  // what this run has opened is there to be tried
  if (r) for (const e of opened(g, r)) top.push({ kind: 'new', about: 'new ' + e.id, mode: e.mode, event: e.id, label: title(e.name), line: `Just opened: ${title(e.name)}` });
  const C: { runs: number; s: Step }[] = [], p = levelProgress(d.notoriety);
  for (const c of fleet(g)) {
    const u = c.unlock, w = WAY[c.id]; if (c.owned || !u || !w || !built(g, c.id) || /^reach level/i.test(u.text)) continue; const miss = Math.max(0, u.need - u.have), was = mark.car(c), per = Math.max(w[0], r ? u.have - was : 0), k = Math.max(1, Math.ceil(miss));
    C.push({ runs: miss / per - 0.4 /* a vehicle is worth more than a paint */ + (u.have > was ? 0 : 0.6), s: { kind: 'car', about: 'car ' + c.id, ...w[1](g), line: `${qty(k, u.need)} ${MORE[c.id]?.[k === 1 ? 0 : 1] ?? 'to go'}: ${title(c.name)} is yours`, was: was / u.need, now: u.have / u.need } });
  }
  for (const o of orders(d)) { const was = mark.order(o.order.id), now = o.have; if (o.order.run && now < o.order.need && now < o.order.need * 0.6) continue; /* counted anew in every run: only when it was close */ if (!now && was === now && C.length) continue; C.push({ runs: 0.2 + ((o.order.need - now) / o.order.need) * 3, s: { kind: 'club', about: 'club ' + o.order.id, ...way(g, o.order), line: `Club: ${o.order.text}`, was: was / o.order.need, now: now / o.order.need } }); }
  if (d.level < MAX_LEVEL) { // the level needs any run: something different from the last one, and what was never tried first
    const m = r?.mode, turn = d.stats.runs % 4, u = race(g), S = siteCards(g).some((s) => s.open && s.ready && !s.visited), run: Run = m === 'race' && turn === 1 && S ? as('pileup', site(g), 'Crash: ') : m === 'race' && turn === 3 ? as('arena', arena(g)) : as('race', u), [was, now] = mark.level(d), next = nextRung(d);
    C.push({ runs: p.need ? (p.need - p.into) / USUAL : 9, s: { kind: 'level', about: `level ${d.level + 1}`, ...run, line: next?.kind === 'car' ? `Level ${d.level + 1}: ${brings(next)}` : `Level ${d.level + 1} ${next && (next.kind === 'race' || next.kind === 'arena') ? brings(next) : 'brings ' + brings(next)}`, was, now } });
  }
  { const q = rival(g); if (q.wins) C.push({ runs: (3 - q.wins) / 0.6, s: { kind: 'duel', about: `duel ${q.event} ${q.wins}`, ...as('race', q, 'Duel: '), line: `Win ${q.wins + 1} of 3 against ${q.name}: ${q.next}`, was: q.wins / 3, now: q.wins / 3 } }); }
  if (r?.mode === 'roam' && ev === 'roam') { const f = find(g); if (f && f.dist < 260) C.push({ runs: 0.5, s: { kind: 'find', ...ROAM(f.goal), label: 'Keep driving', line: `Something is hidden ${distanceText(f.dist, g.settings.v.units === 'mph').toLowerCase()} from here` } }); }
  C.sort((a, b) => a.runs - b.runs); return [...top, ...C.map((c) => c.s), { kind: 'level', about: 'stars', ...as('race', race(g)), line: 'Everything is yours. Races still have stars' }];
}

// ------------------------------------------------------------------ the two buttons of a result
const now = (g: Game): string => (g.modes as { event?: { id: string } }).event?.id ?? '';
export interface After { /** Stays in the mode. `line` = why, in small letters on the button. */ big: Step; /** The line with the bar: what is nearly reached. */ near: Step; /** Another run, never the same as the big one. */ small: Step }
export function after(g: Game, r: RunResult, mark: Mark): After {
  const L = steps(g, r, mark), led = station(g.save.d) > 0, again = (line = ''): Step => ({ kind: 'retry', label: 'Retry', line, mode: r.mode, event: now(g) || undefined }), same = (a: Step, b: Step): boolean => a.mode === b.mode && a.event === b.event;
  if (led && g.save.d.stats.runs <= 1) return { big: L[0], near: L[0], small: r.left ? { kind: 'keep', ...ROAM(), label: 'Keep driving', line: '' } : again() }; /* the very first run leads straight on */
  if (led && good(g, r)) return { big: L[0], near: L[0], small: again() }; const big = stay(g, r, again), miss = big.kind === 'next' ? nearMiss(g, r) : ''; // won, but not in the best time
  if (miss && !led) return { big, near: again(miss), small: again(miss) }; const small = L.find((s) => !same(s, big)); return { big, near: L[0], small: small ?? { kind: 'level', line: '', ...(now(g) === 'rush' ? as('race', race(g)) : RUSH(g)) } };
}
/** Good enough to go on: two stars or silver, the podium, a duel won. A free roam is neither good nor bad, one keeps driving. */
export const good = (g: Game, r: RunResult): boolean => !r.dnf && !r.left && now(g) !== 'roam' && (now(g).startsWith('duel-') ? r.place === 1 : r.stars >= 2 || (r.mode === 'race' && r.place > 0 && r.place <= 3));
/** The next run of the same kind. */
function stay(g: Game, r: RunResult, again: (line?: string) => Step): Step {
  const d = g.save.d, id = now(g), won = r.place === 1 && !r.dnf, near = nearMiss(g, r), have = d.events[id]?.stars ?? 0;
  if (r.mode === 'roam') { if (r.left || id === 'roam') return { kind: 'keep', ...ROAM(), label: 'Keep driving', line: '' }; const G = EVENTS.find((e) => e.id === id)?.goals, q = G?.[r.stars]; return again(near || (q ? `${['One star', 'Two stars', 'Three stars'][r.stars]} at ${commas(q)}` : d.events[id]?.best ? `Your best: ${commas(d.events[id].best)}` : '')); }
  const next = (label: string, e: { event: string }, line: string): Step => ({ kind: 'next', label, line, mode: r.mode, event: e.event });
  if (r.mode === 'arena') { const o = arena(g); if (won && o.event !== id && GOOD(d, o.event) < 3) return next('Next Arena', o, o.name); const e = EVENTS.find((q) => q.id === id); return again(near || (e && have < 3 ? sentence(starText(e)[have]) : '')); }
  if (id.startsWith('duel-')) {
    const q = ladder(d).find((x) => 'duel-' + x.key === id), name = nick(q?.name ?? ''); if (!won) return again(near || (q && q.wins < 3 ? `Win ${q.wins + 1} of 3: ${title(q.next)}` : '')); if (q && q.wins < 3) return next('Next Duel', { event: id }, `${name}, ${q.wins} of 3 wins`); const o = rival(g); if (o.wins < 3 && o.event !== id) return next('Next Duel', o, `Now ${o.name}`);
  } else if (r.mode === 'race' && !won) return again(near || (have < 2 ? 'Third or better: two stars' : have < 3 ? 'Win it: three stars' : 'You have won it before'));
  if (r.mode !== 'race') return again(near); const fresh = opened(g, r).find((e) => e.mode === 'race'); if (fresh) { const K = keptOf(d); K.race = fresh.id; K.raceWas = d.events[fresh.id]; } const o = fresh ? { event: fresh.id, name: title(fresh.name) } : race(g, (e) => e.id !== id); return next('Next Race', o, fresh ? `Just opened: ${o.name}` : o.name);
}
type Bill = { medal: number; won?: number; bill?: number; medals?: readonly number[] };
/** Seven tenths of the way to a medal that was never won here, and one run can be worth twice the other: $178M, and silver is $180M. Then nobody is sent anywhere else first. */
export const crashNear = (C: Bill): boolean => { const n = Math.max(C.medal, C.won ?? 0), to = C.medals?.[n]; return n < 3 && !!to && (C.bill ?? 0) >= to * 0.7; };
/** RETRY big on the bill of a crash? `tries` = how often in a row it was at this site. */
export const crashAgain = (C: Bill, tries: number): boolean => Math.max(C.medal, C.won ?? 0) < 3 && (tries < 2 || crashNear(C));

// ------------------------------------------------------------------ what the scrap is good for
export interface Shop { line: string; button: string; tab: 'tune' | 'a' }
const BETTER: Record<string, [string, string]> = { engine: ['makes your car faster', 'Engine'], armour: ['makes your car tougher', 'Armour'], nitro: ['makes your turbo last longer', 'Turbo'] };
/** What this purse buys for the vehicle in use: the cheapest step of the tuning, engine first, or else a paint. Null = nothing yet. */
export function shop(d: SaveData): Shop | null {
  const u = d.upgrades[d.car] ?? { engine: 0, armour: 0, nitro: 0 }; let b: { id: string; p: number } | null = null; for (const l of UPGRADE_LINES) { const p = upgradePrice(u[l.id]); if (p !== null && p <= d.scrap && (!b || p < b.p)) b = { id: l.id, p }; } if (b) return { line: `${b.p} scrap ${BETTER[b.id][0]}`, button: BETTER[b.id][1], tab: 'tune' };
  const now = paintOf(d, d.car).a, q = PAINTS.find((p) => p.price > 0 && p.price <= d.scrap && p.hex !== now && paintOpen(d, p)); return q ? { line: `${q.price} scrap buys the paint ${q.name}`, button: 'Paint', tab: 'a' } : null;
}
