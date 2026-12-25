/** After the run: count up, stars, what you earned, and a RETRY that works from the first moment. */
import type { RunResult } from '../../core/contracts';
import { MAX_LEVEL, levelFor } from '../../tasks/economy';
import { Digits, Txt, anim, btn, clock, commas, el, hex, nick, ordinal, punch, sentence, short, title } from '../dom';
import { icon } from '../icons';
import { cameraIcon, canReplay, openPhoto } from './photo';
import { EVENTS } from '../../modes/events';
import { raceEvents, siteCards } from '../places';
import { fleet } from '../fleet';
import type { Step } from '../next';
import { explain } from '../words';
import { GUARD } from '../taps';
import { bestTime, eventOf, keepTime, scoreNow } from '../points';
import { LevelBadge, stars, type Room, type Screen, type Shell } from './common';

export class Results implements Screen {
  readonly root = el('section', 'scr s-results'); private head: Txt; private sub: Txt; private pts = 0; private diff = el('div', 're-diff'); private headE: HTMLElement; private star = el('div', 're-stars'); private score = new Digits('re-num', 11); private rows = el('div', 're-rows'); private order = el('div', 're-order pl'); private recs = el('div', 're-recs'); private lvl = new LevelBadge(); private tip = el('div', 're-tip'); private tipT: Txt; private pay = el('div', 're-pay'); private payT: Txt; private un = el('div', 're-un'); private retry: HTMLElement; private kb = el('kbd'); private drive: HTMLElement; private next: HTMLElement;
  /** Races end where the finish was: the city is still there. */ private on(): (() => void) | null { const m = this.sh.g.modes as unknown as { driveOn?: () => void }; return m.driveOn ? () => m.driveOn!() : null; }
  /** The sum of a free roam that was left: nothing to try again, only MENU and KEEP DRIVING. */ private left = false;
  /** What is nearly reached, how far this run brought it, and the run that gets it (next.ts): the big button. */ private step!: Step; private near = el('div', 're-near'); private word = el('div', 're-word'); private nextT = el('b'); private fitW = 0; private fitH = 0;
  private raced = ''; private r: RunResult | null = null; private t = 0; private done = true; private lines: { e: HTMLElement; b: Txt; v: number; at: number; f: (n: number) => string; on: boolean }[] = []; private from = 0; private lit = 0; private lv = 0; private tick = 0;
  /** The last seconds once more (src/replay). */ private film: HTMLElement;
  constructor(private sh: Shell) {
    const s = el('small', 'eyebrow'); this.headE = el('h1'); this.sub = new Txt(s); this.head = new Txt(this.headE); const p = el('b'); this.payT = new Txt(p); this.pay.append(icon('scrap'), p, el('span', '', 'SCRAP'));
    this.retry = btn({ cls: 'play retry nav first', act: () => sh.retry(), aria: 'Retry' }, el('i', 'play-g'), el('span', 'play-t', 'RETRY'), icon('retry'), this.kb);
    this.drive = btn({ cls: 'btn nav re-drive', icon: icon('roam'), label: 'DRIVE ON', act: () => { sh.sound('go'); this.on()?.(); } });
    this.next = btn({ cls: 'btn nav re-next', act: () => { if (this.step) sh.go(this.step); } }, this.nextT, icon('play'));
    { const t = el('span'); this.tip.append(el('b', '', 'WHAT COST YOU'), t); this.tipT = new Txt(t); }
    this.root.append(el('div', 're-l', s, this.headE, this.tip, el('div', 're-n', el('div', 're-score', this.score.root, this.star), this.recs, this.rows)), el('div', 're-r', el('div', 'pl re-prog', this.lvl.root, this.pay, this.near), this.un, this.order, this.word),
      (this.film = btn({ cls: 'btn nav re-rp', icon: cameraIcon(), label: 'REPLAY', act: () => { sh.sound('tap'); openPhoto(sh.g, 'replay'); } })), el('div', 're-b', btn({ cls: 'btn nav', icon: icon('home'), label: 'MENU', act: () => { sh.sound('back'); sh.quit(); } }), btn({ cls: 'btn nav', icon: icon('car'), label: 'GARAGE', act: () => { sh.sound('tap'); sh.show('garage'); } }), btn({ cls: 'btn nav re-ev', icon: icon('flag'), label: 'EVENTS', act: () => { sh.sound('tap'); this.toEvents(); } }), this.drive, this.diff, this.next, this.retry));
    this.root.addEventListener('pointerdown', () => { if (this.t > 0.25) this.skip(); });
  }
  enter(): void {
    this.film.classList.toggle('off', !canReplay(this.sh.g));
    const g = this.sh.g, r = (this.r = g.modes.result); const d = g.input.device; this.kb.textContent = d === 'keyboard' ? 'Enter' : d === 'gamepad' ? 'A' : ''; this.kb.classList.toggle('off', d === 'touch'); if (!r) { this.done = true; return; }
    if (this.t > 0 && this.lines.length && (this.root as { _r?: unknown })._r === r) return; (this.root as { _r?: unknown })._r = r;   // back from the garage: do not count again
    this.t = 0; this.done = false; this.lit = 0; this.sub.set(r.title); this.head.set(sentence(this.title(r).toUpperCase())); this.headE.classList.toggle('long', r.headline.length > 16); this.score.set('0'); this.star.replaceChildren(stars(0)); this.sh.eventMode = r.mode;
    this.left = (r as { left?: boolean }).left ?? (r.mode === 'roam' && eventOf(g)?.id === 'roam'); this.root.classList.toggle('left-roam', this.left); this.fitW = 0;
    // the arena counts its own points, and everywhere the number is the one that stood in the corner. Then: how far from your best
    this.pts = r.mode === 'arena' ? scoreNow(g) || r.score : r.score; const B = this.sh.before, id = eventOf(g)?.id, same = !!id && B.id === id, old = same && (g.save.d.events[id]?.best ?? 0) >= B.best ? B.best : 0 /* lower than before the run: it was a number from older rules and starts again */, far = this.pts - old, tell = old > 0 && id !== 'roam' && r.mode !== 'pileup';
    const gone = (g.modes as unknown as { raceRules?: { dnf?: boolean } }).raceRules?.dnf === true;
    this.diff.className = 're-diff' + (tell ? (far > 0 ? ' up' : '') : ' off'); if (tell) this.diff.replaceChildren(el('b', '', far === 0 ? commas(old) : commas(Math.abs(far))), el('span', '', far > 0 ? 'OVER YOUR BEST' : far === 0 ? 'LEVEL WITH YOUR BEST' : 'SHORT OF YOUR BEST'));
    if (r.mode === 'race') { const t = same && !gone ? B.used : 0, d = t - B.time, won = B.time > 0 && d < 0; this.diff.className = 're-diff' + (t > 0 && B.time > 0 ? (won ? ' up' : '') : ' off'); this.diff.replaceChildren(el('b', '', won ? 'NEW BEST TIME' : `${Math.max(0, d).toFixed(1)} s`), el('span', '', won ? `${(-d).toFixed(1)} s FASTER` : 'OFF YOUR BEST TIME')); }   // a race is about time, the score only counts for scrap
    this.lines = []; this.rows.replaceChildren(); const n = (x: number) => commas(x), add = (l: string, v: number, f = n) => { const b = el('b'), e = el('div', 'ln', el('span', '', l), b); this.rows.append(e); this.lines.push({ e, b: new Txt(b), v, at: 0.75 + this.lines.length * 0.16, f, on: false }); };
    const raced = (this.raced = r.mode === 'race' && r.place > 0 ? (r.dnf ? 'TOO LATE' : r.place + ordinal(r.place)) : ''); this.root.classList.toggle('raced', !!raced); this.root.classList.toggle('won', r.place === 1); if (raced) this.score.set(raced); /* in a race the place is the big number, never the points: last must not look better than second */ else if (r.place > 0) { add('PLACE', r.place, () => r.place + ordinal(r.place)); /* it is there at once: a place never rolls */ this.lines[0].at = 0; } const home = (g.modes as unknown as { raceRules?: { dnf?: boolean } }).raceRules?.dnf !== true;
    if (r.mode === 'race' && same) { const t = home ? B.used : 0, best = B.time; add('TIME', t, (x) => (home ? clock(x, true) : 'NOT HOME')); if (home && id && !id.startsWith('duel-')) keepTime(id, t); const now = id ? bestTime(id) : 0; if (!id?.startsWith('duel-')) /* every duel is another way */ add(home && best > 0 && t < best ? 'NEW BEST TIME' : 'BEST TIME', now, (x) => (now ? clock(x, true) : 'NONE YET')); }
    if (raced) add('TRICK POINTS', this.pts); if (r.mode !== 'arena') add('BEST CHAIN', r.bestChain); add('WRECKS', r.wrecks); add('SMASHES', r.smashes); { const n = (r as { found?: number }).found; if (n !== undefined) add('PLACES FOUND', n); }
    { const t = r.mode === 'race' ? (r as { tip?: string }).tip ?? '' : ''; this.tipT.set(t); this.tip.classList.toggle('off', !t); this.root.classList.toggle('tipped', !!t); }
    this.rows.classList.toggle('many', this.lines.length > 4);
    // who came where, in the colours everybody had in the run
    const S = r.mode === 'race' || r.mode === 'arena' ? g.modes.view.standings.slice(0, 8) : []; this.order.replaceChildren(...S.map((q) => { const e = el('div', 'ro' + (q.you ? ' you' : ''), el('b', '', String(q.place)), el('i'), el('span', '', q.you ? 'You' : nick(q.name)), el('em', '', r.mode === 'arena' ? short(q.score) : q.out ? 'OUT' : q.gap ? '+' + q.gap.toFixed(1) : q.gap === 0 ? 'FIRST' : '')); e.style.setProperty('--c', q.you ? '#fff' : hex(q.color)); return e; }));
    // one big button, never two: RETRY when it was close, otherwise the next step. The other one stands small beside it
    { const S = (this.step = this.sh.step(true)), again = S.kind === 'retry' && !this.left, n = again ? this.sh.step() : S; this.step = n; this.nextT.textContent = n.label; this.next.setAttribute('aria-label', n.label); this.root.classList.add('more-races'); this.root.classList.toggle('on-podium', !again); this.retry.classList.toggle('first', again); this.next.classList.toggle('first', !again); this.retry.classList.toggle('off', this.left);
      const bar = el('div', 'bar re-bar', el('i', 'now'), el('i', 'was')), f = (e: Element, k: number) => { (e as HTMLElement).style.transform = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`; }; if (S.now !== undefined) { f(bar.children[0], S.now); f(bar.children[1], Math.min(S.now, S.was ?? S.now)); } this.near.replaceChildren(icon(again ? 'retry' : { car: 'car', level: 'star', club: 'trophy', duel: 'flag', find: 'hidden', new: 'flag', line: 'next', retry: 'retry' }[S.kind]), el('div', '', el('span', '', S.line), S.now !== undefined ? bar : null)); }
    { const back = !!(g.modes as unknown as { roamWaiting?: boolean }).roamWaiting, t = this.drive.querySelector('span'); if (t) t.textContent = this.left ? 'Keep driving' : back ? 'Back to roam' : 'Drive on'; this.drive.classList.toggle('off', (r.mode !== 'race' && !back && !this.left) || !this.on()); } const won = r.records.filter((x) => !(tell && far > 0 && /best score/i.test(x))), fit = 2; this.recs.replaceChildren(...won.slice(0, fit).map((x) => el('span', 'tagb rec', icon('trophy'), 'New: ' + title(x))), won.length > fit ? el('span', 'tagb rec', `+${won.length - fit} MORE`) : '');
    // vehicles first and proud (a tap shows them in the garage), then finished goals, then everything else
    const got = this.sh.harvest(), all = fleet(g), cars = new Map<string, HTMLElement>(), paints = new Map<string, HTMLElement>(), rest: HTMLElement[] = [], card = (ic: string, small: string, big: string, cls = '') => el('div', 'un pl ' + cls, icon(ic), el('div', '', el('small', '', small), el('b', '', big)));
    const d1 = g.save.d, car = (name: string) => { const k = name.toUpperCase(), c = all.find((q) => q.name.toUpperCase() === k); if (!cars.has(k)) cars.set(k, c ? btn({ cls: 'un pl car nav', act: () => this.sh.go(this.step, c.id), aria: `Drive it: ${c.name}` }, icon('car'), el('div', '', el('small', '', 'YOURS NOW'), el('b', '', title(c.name)), c.talent ? el('span', '', c.talent.line) : null), el('em', 'un-dr', 'Drive it')) : card('car', 'NEW CAR', title(name))); };
    /** A paint is a prize as well: its two colours on a card of its own. */
    const paint = (name: string, of = '') => { const c = all.find((q) => q.paint && (q.paint.name.toUpperCase() === name.toUpperCase() || (!!of && q.name === of))), k = (c?.paint?.name ?? name).toUpperCase(); if (paints.has(k)) return; const sw = el('i', 'un-sw'); if (c?.paint) sw.style.background = `linear-gradient(115deg, ${c.paint.a} 50%, ${c.paint.b} 50%)`; const kids = [c?.paint ? sw : icon('nitro'), el('div', '', el('small', '', 'NEW PAINT'), el('b', '', title(c?.paint?.name ?? name)), c ? el('span', '', `For the ${title(c.name)}`) : null)]; paints.set(k, c ? btn({ cls: 'un pl car nav', act: () => this.sh.showCar(c.id) }, ...kids, icon('next', 'un-go')) : el('div', 'un pl car', ...kids)); };
    for (const x of r.unlocked) { const [k, ...v] = x.split(': '), what = v.join(': '); if (/^new (car|vehicle)/i.test(k) && what) car(what); else if (/^new paint/i.test(k) && what) paint(what); else if (/^new event/i.test(k) && what && !this.known(what)) continue; /* an event that is in no list any more */ else rest.push(card(/event/i.test(k) ? 'flag' : /stamp/i.test(k) ? 'trophy' : 'star', what ? k : 'YOU ARE NOW', title(what || k))); }
    for (const c of got.won) car(c.name); for (const q of got.goals) if (q.last) paint(`${q.car} PAINT`, q.car); const list = [...cars.values(), ...paints.values(), ...got.goals.map((q) => card('check', q.last ? `${title(q.car)}: all three goals` : `${title(q.car)}: goal done${q.scrap ? ' +' + commas(q.scrap) : ''}`, q.text, 'goalc')), ...rest];
    { const w = explain(g, 'scrap', d1.stats.runs > 1 && 'level', d1.stats.runs > 3 && 'club', d1.stats.runs > 5 && 'goals', d1.stats.runs > 7 && r.stars > 0 && r.stars < 3 && 'stars'); this.word.textContent = w; this.word.classList.toggle('off', !w); }
    const room = S.length ? 1 : cars.size + paints.size ? 2 : 3; /* after a race everybody's place stands below them */ this.un.replaceChildren(...list.slice(0, room)); if (list.length > room) this.un.append(el('small', 'more', `AND ${list.length - room} MORE IN THE GARAGE`));
    this.from = Math.max(0, g.save.d.notoriety - r.notoriety); this.lv = Math.min(MAX_LEVEL, levelFor(this.from)); this.lvl.set(this.from); this.payT.set('+0'); this.fit();
    anim(this.headE, [{ transform: 'translateX(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, undefined, 'backwards');
    for (const e of [this.recs, this.un, this.pay, this.order, this.tip]) anim(e, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], 260, undefined, 'backwards', e === this.recs ? 1500 : e === this.un ? 2300 : e === this.order ? 1700 : e === this.tip ? 1500 : 1300);
    // the row comes up when presses count (see taps.ts), and nothing in it moves: a button that can be seen can be pressed
    anim(this.root.querySelector('.re-b')!, [{ opacity: 0 }, { opacity: 1 }], 110, undefined, 'backwards', GUARD - 20); anim(this.retry.querySelector('.play-t')!, [{ transform: 'scale(1.15)' }, { transform: 'none' }], 200, undefined, 'backwards', GUARD - 20);
  }
  /** To the list with something new in it, on the new card; otherwise on the one that was just played. Midnight Rush has no list of its own: then it is the races. */
  private toEvents(): void {
    const sh = this.sh, g = sh.g, q = this.fresh(), id = eventOf(g)?.id ?? '', m = this.r?.mode; if (q === 'site') { sh.show('crashsites'); return; }
    sh.eventMode = q ? q.mode : m === 'arena' ? 'arena' : 'race'; sh.eventPick = q ? q.id : m === 'race' || m === 'arena' ? id : ''; sh.show('events');
  }
  /** What a "NEW EVENT" line stands for: a race or an arena event, a crash site, or nothing that can be played from a menu. */
  private known(name: string): { mode: 'race' | 'arena'; id: string } | 'site' | null {
    const k = name.toUpperCase(), g = this.sh.g, e = raceEvents(g).find((q) => q.name.toUpperCase() === k) ?? EVENTS.find((q) => q.mode === 'arena' && q.name.toUpperCase() === k); return e ? { mode: e.mode === 'arena' ? 'arena' : 'race', id: e.id } : siteCards(g).some((s) => s.name.toUpperCase() === k) ? 'site' : null;
  }
  private fresh(): { mode: 'race' | 'arena'; id: string } | 'site' | null { for (const x of this.r?.unlocked ?? []) { const m = /^NEW (?:EVENT|RACE|CRASH SITE): (.+)$/i.exec(x), q = m && this.known(m[1]); if (q) return q; } return null; }
  /** Midnight Rush and the arena: the title knows how good it was. Best run ever, a star, or nearly one; otherwise what the voice says. */
  private title(r: RunResult): string {
    const g = this.sh.g, B = this.sh.before, id = eventOf(g)?.id ?? '', pts = r.mode === 'arena' ? scoreNow(g) || r.score : r.score, goals = EVENTS.find((e) => e.id === id)?.goals; if (r.mode !== 'roam' || !goals || B.id !== id) return r.headline;
    const next = goals[r.stars] ?? 0, had = goals.filter((q) => B.best >= q).length, say = (L: string[]) => L[Math.floor(pts) % L.length]; if (r.stars > had) return say([['A STAR IN YOUR POCKET', 'THAT EARNED A STAR'], ['TWO STARS TONIGHT', 'THAT MAKES TWO STARS'], ['ALL THREE STARS', 'THREE STARS, NO NOTES']][Math.min(3, r.stars) - 1]); if (B.best > 0 && pts > B.best) return say(['BEST RUN EVER', 'NEVER BEEN BETTER']); return next && pts > next * 0.8 ? say(['SO CLOSE TO A STAR', 'ONE MORE BUS FOR A STAR']) : r.headline;
  }
  /** The car stands between the column of numbers and the cards, under the title and above the buttons. */
  free(): Room { const B = (q: string) => this.root.querySelector(q)!.getBoundingClientRect(), N = B('.re-n'), R = B('.re-r'), g = (R.left - N.right) * 0.04; return [N.right + g, N.top, R.left - g, B('.re-b').top - 4]; }
  /** Nothing ever runs under the buttons: on a small screen the least important lines stay away, whatever a run has brought. */
  private fit(): void {
    const W = window.innerWidth, H = window.innerHeight; if (W === this.fitW && H === this.fitH) return; this.fitW = W; this.fitH = H; const end = this.root.querySelector('.re-b')!.getBoundingClientRect().top - 6; if (end < 60) return;
    const L = [...this.rows.children] as HTMLElement[], R = [...this.recs.children] as HTMLElement[], U = [...this.un.children] as HTMLElement[], all = [...L, ...R, ...U, ...this.un.querySelectorAll<HTMLElement>('.un.car span'), this.word, this.order]; for (const e of all) e.style.display = ''; const over = (e: HTMLElement) => e.getClientRects().length > 0 && e.getBoundingClientRect().bottom > end, hide = (e: HTMLElement | undefined) => { if (e) e.style.display = 'none'; };
    const last = (q: string) => L.find((e) => e.firstElementChild?.textContent?.toLowerCase().startsWith(q)); for (const e of [last('smash'), last('best chain'), R[1], last('places'), last('wrecks'), last('trick'), R[2], R[0], last('best time')]) { if (!over(this.rows)) break; hide(e); }
    const right = this.root.querySelector<HTMLElement>('.re-r')!; for (const e of [this.un.querySelector<HTMLElement>('.more') ?? undefined, ...U.slice(1).filter((x) => !x.matches('.more')).reverse(), this.word, this.order, this.un.querySelector<HTMLElement>('.un.car span') ?? undefined]) { if (!over(right)) break; hide(e); }
  }
  private skip(): void { if (this.done) return; this.t = 99; for (const e of [this.recs, this.un, this.pay, this.order, this.tip]) for (const a of e.getAnimations?.() ?? []) a.finish(); }
  update(dt: number): void {
    const r = this.r; if (r) this.fit(); if (!r || this.done) return; this.t += dt; const t = this.t, ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - x, 3); };
    const k = ease((t - 0.25) / 1.1); if (!this.raced) this.score.set(commas(this.pts * k)); if (k > 0 && k < 1 && (this.tick -= dt) <= 0) { this.tick = 0.055; this.sh.sound('count'); }
    const want = t > 90 ? r.stars : Math.min(r.stars, Math.floor((t - 1.05) / 0.26) + 1);
    if (want > this.lit && want > 0) { const row = this.star.querySelectorAll('.ic'); for (let i = this.lit; i < want; i++) { row[i]?.classList.add('on'); if (row[i]) punch(row[i], 1.6, 260); } this.lit = want; this.sh.sound('star'); this.sh.g.haptics.pulse(0.6, 30); }
    for (const l of this.lines) { const q = ease((t - l.at) / 0.5); if (!l.on && t > l.at) { l.on = true; l.e.classList.add('on'); } l.b.set(l.f(l.v * q)); }
    const p = ease((t - 1.4) / 1.1); this.payT.set('+' + commas(r.scrap * p)); const lv = this.lvl.set(this.from + r.notoriety * p); if (lv > this.lv) { this.lv = lv; punch(this.lvl.root, 1.25, 340); this.sh.sound('star'); this.lvl.root.classList.add('up'); setTimeout(() => this.lvl.root.classList.remove('up'), 900); }
    if (t > 2.7) { this.done = true; this.fitW = 0; } // the last numbers are in: once more, does it fit?
  }
}
