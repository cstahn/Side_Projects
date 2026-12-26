/** Event select: one card per event, with its real course (or its corner of the real street map), stars, best score and what the next star asks for. */
import type { IWorld } from '../../core/contracts';
import { EVENTS, lightAt, starText, type EventDef } from '../../modes/events';
import { ladder } from '../../modes/duel';
import { eventOpen, opensAt } from '../../tasks/economy';
import { explain } from '../words';
import { raceMinutes } from '../next';
import type { V3 } from '../../core/types';
import { Txt, anim, btn, clock, commas, el, hex, ordinal, sentence, title } from '../dom';
import { bestTime } from '../points';
import { icon } from '../icons';
import { DISTRICT, GILT, NIGHT, pal, rgba } from '../palette';
import { font } from '../fonts';
import { raceEvents } from '../places';
import { Adviser, Purse, header, lightMark, stars, type Screen, type Shell } from './common';

const NAMES = { race: 'Race', arena: 'Arena', pileup: 'Pile-up', roam: 'Free roam' } as const;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

interface Way { pts: V3[]; closed: boolean; loose: boolean }
/** Open-city races are a list of checkpoints; the streets between them are up to you. */
function courseOf(ev: EventDef): Way | null {
  const R = ev.race; if (!R || R.checkpoints.length < 2) return null; const C = R.checkpoints.map((c) => ({ x: c.x, y: 0, z: c.z })); return { pts: R.type === 'circuit' ? C : [{ x: R.start.x, y: 0, z: R.start.z }, ...C], closed: R.type === 'circuit', loose: R.type === 'scramble' };
}
/** Streets of the district as fine light lines, seen at a slant like a table map, in the light of the event. Races show their line on top. */
export function thumb(c: HTMLCanvasElement, w: IWorld, ev: EventDef, locked: boolean): void {
  const W = c.width, H = c.height, x = c.getContext('2d')!, seed = hash(ev.id), course = courseOf(ev), TILT = 0.74;
  const L = lightAt(ev.hour), sky = x.createLinearGradient(0, 0, 0, H), tint = { morning: '#d8b083', day: '#86aeca', sunset: '#d07a4e', night: '#5b6f8e' }[L]; x.fillStyle = '#1a1e24'; x.fillRect(0, 0, W, H); sky.addColorStop(0, rgba(tint, locked ? 0.12 : L === 'night' ? 0.26 : 0.52)); sky.addColorStop(1, rgba(tint, locked ? 0.02 : 0.08)); x.fillStyle = sky; x.fillRect(0, 0, W, H); if (!w.lanes.length) return;
  let mx = 0, mz = 0, k = 1, a = 0;
  if (course) {                                                       // turn the long side of the course sideways and fit it
    const P = course.pts; let best = 0; for (let t = 0; t < 12; t++) { const q = (t * Math.PI) / 12, cs = Math.cos(q), sn = Math.sin(q); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { const u = p.x * cs - p.z * sn, v = p.x * sn + p.z * cs; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); } const f = Math.min((W * 0.8) / Math.max(20, x1 - x0), (H * 0.74) / Math.max(20, (y1 - y0) * TILT)); if (f > best) { best = f; a = q; const u = (x0 + x1) / 2, v = (y0 + y1) / 2; mx = u * cs + v * sn; mz = -u * sn + v * cs; } } k = best;
  } else {
    const ids = new Set(w.roads.filter((r) => r.district === ev.district).map((r) => r.id)); let lanes = w.lanes.filter((l) => ids.has(l.road)); if (!lanes.length) lanes = w.lanes; const L = lanes[seed % lanes.length], m = L.pts[ev.mode === 'pileup' ? L.pts.length - 1 : L.pts.length >> 1]; mx = m.x; mz = m.z; k = W / (ev.mode === 'pileup' ? 170 : ev.mode === 'roam' ? 900 : 260); a = ((seed >> 8) % 628) / 100;
  }
  const span = W / k; x.save(); x.translate(W / 2, H * (course ? 0.5 : 0.56)); x.scale(k, k * TILT); x.rotate(a); x.translate(-mx, -mz); x.lineCap = x.lineJoin = 'round';
  const path = () => { x.beginPath(); for (const l of w.lanes) { const p = l.pts; if (Math.abs(p[0].x - mx) > span * 1.6 || Math.abs(p[0].z - mz) > span * 1.6) continue; x.moveTo(p[0].x, p[0].z); for (let i = 1; i < p.length; i++) x.lineTo(p[i].x, p[i].z); } };
  path(); x.strokeStyle = locked ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.26)'; x.lineWidth = Math.max(9, 3 / k); x.stroke();
  if (course) gates(x, course.pts, course.closed, course.loose, k, a, TILT, locked);
  else if (ev.mode !== 'roam') { x.strokeStyle = '#fff'; x.lineWidth = 3 / k; const R = (ev.mode === 'arena' ? 62 : 34) / k; x.setLineDash(ev.mode === 'arena' ? [] : [9 / k, 7 / k]); x.beginPath(); x.arc(mx, mz, R, 0, 7); x.stroke(); x.setLineDash([]); }
  x.restore();
}

/** Open-city races: numbered checkpoints instead of a line, because the way between them is up to you. */
function gates(x: CanvasRenderingContext2D, P: V3[], closed: boolean, loose: boolean, k: number, a: number, tilt: number, locked: boolean): void {
  const ink = locked ? '#8b93a0' : '#ffffff'; if (!loose) { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z))); if (closed) x.closePath(); x.strokeStyle = ink; x.lineWidth = 5 / k; x.stroke(); }
  P.forEach((p, i) => {
    const start = !closed && i === 0, n = closed ? i + 1 : i, end = i === P.length - 1; x.save(); x.translate(p.x, p.z); x.rotate(-a); x.scale(1 / k, 1 / (k * tilt)); const r = 14;
    if (end) { const q = (r * 2) / 3; x.fillStyle = NIGHT; x.beginPath(); x.roundRect(-r - 3, -r - 3, r * 2 + 6, r * 2 + 6, 5); x.fill(); for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) if (!((u + v) & 1)) { x.fillStyle = ink; x.fillRect(-r + u * q, -r + v * q, q, q); } }
    else { x.beginPath(); x.arc(0, 0, start ? r - 2 : r, 0, 7); x.fillStyle = start ? (locked ? ink : pal.heat) : NIGHT; x.fill(); x.lineWidth = 3; x.strokeStyle = ink; x.stroke(); if (!loose && !start) { x.fillStyle = ink; x.font = font('n', 700, 18); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 1.5); } } x.restore();
  });
}
/** Rain, fog or the light: what the race will look like. */
const RAIN: Record<string, string> = { drizzle: 'drizzle', rain: 'rain', storm: 'storm', fog: 'fog' }, skyOf = (e: EventDef): string => RAIN[e.weather] ?? (e.later && RAIN[e.later.weather] ? RAIN[e.later.weather] + ' later' : '');
const skyWord = (e: EventDef): string => [lightAt(e.hour), skyOf(e)].filter(Boolean).join(', ');
const skyMark = (e: EventDef): HTMLElement => { const s = lightMark(e.hour, false), w = skyOf(e); if (w) s.append(icon(/fog/.test(w) ? 'fog' : 'rain')); s.setAttribute('aria-label', skyWord(e)); return s; };
const KIND = { circuit: 'CIRCUIT', sprint: 'SPRINT', scramble: 'SCRAMBLE' } as const;
/** "CIRCUIT, 3 LAPS" */
const raceKind = (e: EventDef): string => (e.race ? (e.duel ? 'DUEL' : KIND[e.race.type]) + (e.race.type === 'circuit' ? `, ${e.race.laps} LAP${e.race.laps === 1 ? '' : 'S'}` : e.race.type === 'scramble' ? ', ANY ORDER' : '') : '');

type Kind = 'all' | 'circuit' | 'sprint' | 'scramble' | 'duel';
const KINDS: readonly (readonly [Kind, string])[] = [['all', 'ALL'], ['circuit', 'CIRCUIT'], ['sprint', 'SPRINT'], ['scramble', 'SCRAMBLE'], ['duel', 'DUEL']];
/** A duel card has a face-off instead of a map: the rival's colour, the way it looks on every map and list. */
function faceOff(c: HTMLCanvasElement, color: string, wins: number): void {
  const x = c.getContext('2d')!, W = c.width, H = c.height; x.fillStyle = '#1a1e24'; x.fillRect(0, 0, W, H); const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, rgba(color, 0)); g.addColorStop(1, rgba(color, 0.55)); x.fillStyle = g; x.fillRect(0, 0, W, H); x.lineJoin = 'round';
  x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 3; for (const y of [0.24, 0.8]) { x.beginPath(); x.moveTo(0, H * y); x.lineTo(W, H * y); x.stroke(); } x.setLineDash([26, 20]); x.beginPath(); x.moveTo(0, H * 0.52); x.lineTo(W, H * 0.52); x.stroke(); x.setLineDash([]);   // two lanes, two cars, side by side
  const arrow = (px: number, py: number, r: number, col: string) => { x.save(); x.translate(px, py); x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -r * 1.3); x.lineTo(r, r); x.lineTo(0, r * 0.45); x.lineTo(-r, r); x.closePath(); x.lineWidth = r * 0.34; x.strokeStyle = NIGHT; x.stroke(); x.fillStyle = col; x.fill(); x.restore(); };
  arrow(W * 0.44, H * 0.38, 21, '#ffffff'); arrow(W * 0.6, H * 0.66, 21, color); if (wins >= 3) { x.strokeStyle = GILT; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.moveTo(W * 0.78, H * 0.5); x.lineTo(W * 0.82, H * 0.62); x.lineTo(W * 0.91, H * 0.36); x.stroke(); }
}

interface Card { best?: string; scramble?: boolean; /** What one, two and three stars ask for, and how many you have. */ three?: string[]; have?: number; id: string; e: HTMLElement; kind: string; name: string; goal: string; lock: string; color: string; start: () => void }
/** Tap a card: it is chosen and moves to the middle. START, below, starts it. With keys or a pad the card that has the focus is chosen and Enter starts it. */
export class Events implements Screen {
  readonly root = el('section', 'scr s-events'); private track = el('div', 'cards'); private purse: Purse; private h: HTMLElement; private built = ''; private todo: (() => void)[] = []; private kinds = el('div', 'map-lay'); private kind: Kind = 'all';
  private cards: Card[] = []; private at: Card | null = null; private bar = el('div', 'ev-bar'); private three = el('div', 'ev-3'); private bK: Txt; private bN: Txt; private bG: Txt; private go: HTMLButtonElement; private goT: Txt; private good: Adviser;
  constructor(private sh: Shell) {
    for (const [k, t] of KINDS) { const b = btn({ cls: 'chipb nav', label: t, act: () => { sh.sound('tap'); this.kind = k; this.fill(); } }); b.dataset.id = k; this.kinds.append(b); }
    this.purse = new Purse(sh); this.h = header(sh, 'RACE', this.kinds, this.purse.root); const k = el('small'), n = el('b'), q = el('span'), t = el('span', 'play-t'); this.bK = new Txt(k); this.bN = new Txt(n); this.bG = new Txt(q); this.goT = new Txt(t);
    this.go = btn({ cls: 'play nav ev-go', aria: 'Start', act: () => this.start() }, el('i', 'play-g'), t, icon('play')); this.go.dataset.up = '.card.sel'; this.good = new Adviser(sh); this.bar.append(el('div', 'ev-n', el('div', 'ev-k', k, el('span', 'ev-g', icon('star'), q)), n, this.three), this.good.root, this.go); this.root.append(this.h, this.track, this.bar);
    this.track.addEventListener('foc', (e) => { if ((e.target as HTMLElement).classList.contains('card') && document.getElementById('ui')?.classList.contains('keys')) this.pick(e.target as HTMLElement, false); }, true);
  }
  enter(): void { this.purse.sync(); if (this.sh.eventMode === 'roam' || this.sh.eventMode === 'pileup') this.sh.eventMode = 'race'; if (this.sh.eventPick) this.kind = 'all'; this.fill(); }
  tab(d: -1 | 1): void { if (this.sh.eventMode !== 'race') return; const i = KINDS.findIndex((k) => k[0] === this.kind); this.kind = KINDS[(i + d + KINDS.length) % KINDS.length][0]; this.sh.sound('move'); this.fill(); this.sh.refocus(); }
  private fill(): void {
    const { sh } = this, g = sh.g, d = g.save.d, m = sh.eventMode, race = m === 'race', K = race ? this.kind : 'all'; this.h.querySelector('h1')!.textContent = NAMES[m]; this.kinds.classList.toggle('off', !race); for (const b of this.kinds.children as unknown as HTMLElement[]) b.classList.toggle('on', b.dataset.id === K);
    const L = (race ? [...raceEvents(g)] : EVENTS.filter((e) => e.mode === m)).filter((e) => K === 'all' || e.race?.type === K).sort((a, b) => opensAt(a.id) - opensAt(b.id) || a.level - b.level).sort((a, b) => +eventOpen(d, b.id) - +eventOpen(d, a.id)), next = L.findIndex((e) => eventOpen(d, e.id) && !d.events[e.id]);
    this.todo.length = 0; this.cards = []; const cards = L.map((e, i) => {
      const open = eventOpen(d, e.id), at = opensAt(e.id), s = d.events[e.id], D = DISTRICT[e.district] ?? DISTRICT.glasshouse, kind = raceKind(e), cv = el('canvas', 'card-c'), have = s?.stars ?? 0, goal = open && (e.goals || e.race) && have < 3 ? starText(e)[have] ?? '' : ''; cv.width = 420; cv.height = 200; this.todo.push(() => thumb(cv, g.world, e, !open));
      const c = btn({ cls: `card nav${open ? '' : ' locked'}${i === Math.max(0, next) ? ' first' : ''}`, act: (ev) => this.tap(ev, c) },
        cv, skyMark(e), el('div', 'card-t', el('small', '', race ? `${sentence(kind)}, ${raceMinutes(g, e)} min` : kind || D.name), el('b', '', title(e.name)), el('span', e.name.length > 17 || e.blurb.length > 72 ? 'tight' : '', e.blurb)),
        open ? el('div', 'card-f', stars(s?.stars ?? 0), s ? el('span', 'best', ...(race ? [s.place ? `${s.place}${ordinal(s.place)}  ` : 'NOT HOME YET', s.place && bestTime(e.id) ? clock(bestTime(e.id), true) : ''] : [commas(s.best)])) : el('span', 'best new', 'NEW')) : el('div', 'card-f lk', icon('lock'), el('span', 'best', `LEVEL ${at}`)));
      c.style.setProperty('--c', open ? D.neon : '#8b93a0'); this.cards.push({ three: open ? starText(e) : undefined, have, id: e.id, e: c, kind: `${sentence(kind) || D.name}, ${skyWord(e)}`, name: title(e.name), best: race && bestTime(e.id) ? `Your best ${clock(bestTime(e.id), true)}` : '', scramble: e.race?.type === 'scramble', goal: goal ? `NEXT STAR: ${goal}` : (open && have >= 3 ? 'ALL THREE STARS' : ''), lock: open ? '' : `LEVEL ${at}`, color: open ? D.neon : '#8b93a0', start: () => sh.play(e.mode, e.id) }); return c;
    });
    if (race && (K === 'all' || K === 'duel')) for (const r of ladder(d)) {
      const col = hex(r.color), cv = el('canvas', 'card-c'); cv.width = 420; cv.height = 200; this.todo.push(() => faceOff(cv, col, r.wins)); const c = btn({ cls: 'card nav', act: (ev) => this.tap(ev, c) }, cv, el('div', 'card-t', el('small', '', 'DUEL, ONE ON ONE'), el('b', '', title(r.name)), el('span', '', r.wins >= 3 ? 'Beaten three times. Still wants another.' : r.wins === 2 ? 'One more win, and this is yours:' : `Three wins: ${title(r.prize)}. The next one brings:`), r.wins >= 3 ? null : el('em', '', icon('trophy'), title(r.next))), el('div', 'card-f', stars(r.wins), el('span', 'best new', r.wins >= 3 ? '' : `${r.wins} OF 3`))); c.style.setProperty('--c', col); this.cards.push({ id: 'duel-' + r.key, e: c, kind: 'DUEL, ONE ON ONE', name: title(r.name), goal: r.wins >= 3 ? 'BEATEN THREE TIMES' : `${r.wins} OF 3 WINS`, lock: '', color: col, start: () => sh.play('race', 'duel-' + r.key) }); cards.push(c);
    }
    this.track.replaceChildren(...cards); if (!this.track.querySelector('.first')) cards[0]?.classList.add('first'); const pick = sh.eventPick, keep = pick ? this.cards.findIndex((q) => q.id === pick) : this.at && this.built === m + K ? this.cards.findIndex((q) => q.name === this.at!.name) : -1, key = m + K; if (this.built !== key) { this.built = key; this.track.scrollLeft = 0; } sh.eventPick = ''; if (pick && keep >= 0) { this.track.querySelector('.first')?.classList.remove('first'); this.cards[keep].e.classList.add('first'); } this.pick(this.cards[keep]?.e ?? this.track.querySelector<HTMLElement>('.first') ?? cards[0] ?? null, false); if (pick && keep >= 0) { const e = this.cards[keep].e, t = this.track; t.scrollLeft = Math.max(0, e.offsetLeft + e.offsetWidth / 2 - t.clientWidth / 2); this.sh.refocus(); }
    cards.slice(0, 5).forEach((e, i) => anim(e, [{ transform: 'translateX(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, undefined, 'backwards', i * 30));
  }
  private tap(ev: Event, c: HTMLElement): void { if ((ev as MouseEvent).detail === 0) { this.pick(c, false); this.start(); } else { this.pick(c, true); this.sh.sound('move'); } }
  private pick(c: HTMLElement | null, glide: boolean): void {
    const q = this.cards.find((x) => x.e === c) ?? null; if (this.at?.e !== c) this.at?.e.classList.remove('sel'); this.at = q; this.bar.classList.toggle('off', !q); if (!q) return; q.e.classList.add('sel');
    { const w = q.scramble && !q.lock ? explain(this.sh.g, 'scramble') : q.id.startsWith('duel-') ? explain(this.sh.g, 'duel') : ''; if (w) this.sh.note(w); } this.bK.set(q.lock ? 'LOCKED' : q.best ? `${q.kind}. ${q.best}` : q.kind); this.bN.set(q.name); const tip = q.lock ? `OPENS AT ${q.lock}` : q.goal; const three = !q.lock && q.three?.length === 3 ? q.three : null; this.bG.set(three ? '' : tip); this.three.replaceChildren(...(three ?? []).map((t, i) => el('span', i < (q.have ?? 0) ? 'got' : '', ...Array.from({ length: i + 1 }, () => icon('star')), t.replace(/ POINTS\b/, '')))); this.bar.classList.toggle('three', !!three); this.bar.classList.toggle('plain', !tip); this.goT.set(q.lock || 'START'); this.go.classList.toggle('shut', !!q.lock); this.bar.style.setProperty('--c', q.color); this.good.set(q.lock ? null : q.id);
    if (glide) { const t = this.track, left = Math.max(0, Math.min(t.scrollWidth - t.clientWidth, q.e.offsetLeft + q.e.offsetWidth / 2 - t.clientWidth / 2)); if (t.scrollTo) t.scrollTo({ left, behavior: 'smooth' }); else t.scrollLeft = left; }
  }
  private start(): void { const q = this.at, sh = this.sh; if (!q) return; if (!q.lock) q.start(); else { sh.sound('no'); sh.note('LOCKED', `OPENS AT ${q.lock}`, 'bad'); anim(q.e, SHAKE, 260); } }
  /** The maps are drawn one per frame, so opening the screen never stutters. */
  update(dt: number): void { this.purse.update(dt); this.todo.shift()?.(); }
}
export const SHAKE: Keyframe[] = [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }];
