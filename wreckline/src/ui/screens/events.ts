/** Event select: one card per event, with its real course (or its corner of the real street map), stars, best score and what the next star asks for. */
import type { IWorld } from '../../core/contracts';
import { EVENTS, starText, type EventDef } from '../../modes/events';
import { buildCourse } from '../../modes/courses';
import type { V3 } from '../../core/types';
import { anim, btn, commas, el, ordinal } from '../dom';
import { icon } from '../icons';
import { DISTRICT, rgba } from '../palette';
import { raceEvents } from '../places';
import { Purse, header, stars, type Screen, type Shell } from './common';

const NAMES = { race: 'RACE', arena: 'ARENA', pileup: 'PILE-UP', roam: 'FREE ROAM' } as const;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

const courses = new Map<string, { lanes: unknown; pts: V3[]; closed: boolean } | null>();
/** The way a race goes. Worked out once per map; a race that cannot be worked out simply shows its streets. */
function courseOf(w: IWorld, ev: EventDef): { pts: V3[]; closed: boolean; gates?: boolean; loose?: boolean } | null {
  if (ev.race && ev.race.checkpoints.length > 1) { const R = ev.race, C = R.checkpoints.map((c) => ({ x: c.x, y: 0, z: c.z })); return { pts: R.type === 'circuit' ? C : [{ x: R.start.x, y: 0, z: R.start.z }, ...C], closed: R.type === 'circuit', gates: true, loose: R.type === 'scramble' }; }
  if (!ev.course) return null; const had = courses.get(ev.id); if (had && had.lanes === w.lanes) return had;
  try { const c = buildCourse(w, ev.id, ev.name, ev.district, ev.course), r = c && c.points.length > 2 ? { lanes: w.lanes, pts: c.points.map((p) => ({ x: p.x, y: 0, z: p.z })), closed: c.closed } : null; courses.set(ev.id, r); return r; } catch { courses.set(ev.id, null); return null; }
}
/** Streets of the district in neon, seen at a slant like a table map. Races show their line on top. */
export function thumb(c: HTMLCanvasElement, w: IWorld, ev: EventDef, locked: boolean): void {
  const W = c.width, H = c.height, x = c.getContext('2d')!, neon = locked ? '#7a84b8' : DISTRICT[ev.district].neon, seed = hash(ev.id), course = courseOf(w, ev), TILT = 0.74;
  const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, rgba(neon, locked ? 0.05 : 0.2)); sky.addColorStop(1, 'rgba(8,9,28,.2)'); x.clearRect(0, 0, W, H); x.fillStyle = sky; x.fillRect(0, 0, W, H); if (!w.lanes.length) return;
  let mx = 0, mz = 0, k = 1, a = 0;
  if (course) {                                                       // turn the long side of the course sideways and fit it
    const P = course.pts; let best = 0; for (let t = 0; t < 12; t++) { const q = (t * Math.PI) / 12, cs = Math.cos(q), sn = Math.sin(q); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { const u = p.x * cs - p.z * sn, v = p.x * sn + p.z * cs; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); } const f = Math.min((W * 0.8) / Math.max(20, x1 - x0), (H * 0.74) / Math.max(20, (y1 - y0) * TILT)); if (f > best) { best = f; a = q; const u = (x0 + x1) / 2, v = (y0 + y1) / 2; mx = u * cs + v * sn; mz = -u * sn + v * cs; } } k = best;
  } else {
    const ids = new Set(w.roads.filter((r) => r.district === ev.district).map((r) => r.id)); let lanes = w.lanes.filter((l) => ids.has(l.road)); if (!lanes.length) lanes = w.lanes; const L = lanes[seed % lanes.length], m = L.pts[ev.mode === 'pileup' ? L.pts.length - 1 : L.pts.length >> 1]; mx = m.x; mz = m.z; k = W / (ev.mode === 'pileup' ? 170 : ev.mode === 'roam' ? 900 : 260); a = ((seed >> 8) % 628) / 100;
  }
  const span = W / k; x.save(); x.translate(W / 2, H * (course ? 0.5 : 0.56)); x.scale(k, k * TILT); x.rotate(a); x.translate(-mx, -mz); x.lineCap = x.lineJoin = 'round';
  const path = () => { x.beginPath(); for (const l of w.lanes) { const p = l.pts; if (Math.abs(p[0].x - mx) > span * 1.6 || Math.abs(p[0].z - mz) > span * 1.6) continue; x.moveTo(p[0].x, p[0].z); for (let i = 1; i < p.length; i++) x.lineTo(p[i].x, p[i].z); } };
  if (course) x.globalAlpha = 0.42; path(); x.strokeStyle = rgba(neon, 0.16); x.lineWidth = 11 + 14 / k; x.stroke(); x.strokeStyle = rgba(neon, 0.22); x.lineWidth = 11 + 7 / k; x.stroke(); x.strokeStyle = neon; x.lineWidth = 11 + 3 / k; x.stroke(); path(); x.strokeStyle = '#0d0f2c'; x.lineWidth = 11; x.stroke(); x.globalAlpha = 1;
  if (course?.gates) gates(x, course.pts, course.closed, !!course.loose, k, a, TILT, locked);
  else if (course) {
    const P = course.pts, line = () => { x.beginPath(); x.moveTo(P[0].x, P[0].z); for (let i = 1; i < P.length; i++) x.lineTo(P[i].x, P[i].z); if (course.closed) x.closePath(); };
    line(); x.strokeStyle = rgba(neon, 0.35); x.lineWidth = 20 / k; x.stroke(); x.strokeStyle = '#0a0a1c'; x.lineWidth = 11 / k; x.stroke(); x.strokeStyle = locked ? '#a5aed8' : '#fff'; x.lineWidth = 6 / k; x.stroke();
    const d = Math.hypot(P[1].x - P[0].x, P[1].z - P[0].z) || 1, nx = -(P[1].z - P[0].z) / d, nz = (P[1].x - P[0].x) / d; x.lineCap = 'butt'; x.strokeStyle = '#ff9a3c'; x.lineWidth = 8 / k; x.beginPath(); x.moveTo(P[0].x - (nx * 15) / k, P[0].z - (nz * 15) / k); x.lineTo(P[0].x + (nx * 15) / k, P[0].z + (nz * 15) / k); x.stroke();
  } else if (ev.mode !== 'roam') { x.strokeStyle = '#fff'; x.lineWidth = 3 / k; const R = (ev.mode === 'arena' ? 62 : 34) / k; x.setLineDash(ev.mode === 'arena' ? [] : [9 / k, 7 / k]); x.beginPath(); x.arc(mx, mz, R, 0, 7); x.stroke(); x.setLineDash([]); }
  x.restore();
}

/** Open-city races: numbered checkpoints instead of a line, because the way between them is up to you. */
function gates(x: CanvasRenderingContext2D, P: V3[], closed: boolean, loose: boolean, k: number, a: number, tilt: number, locked: boolean): void {
  if (!loose) { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z))); if (closed) x.closePath(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 4 / k; x.setLineDash([3 / k, 10 / k]); x.stroke(); x.setLineDash([]); }
  P.forEach((p, i) => {
    const start = !closed && i === 0, n = closed ? i + 1 : i, end = i === P.length - 1; x.save(); x.translate(p.x, p.z); x.rotate(-a); x.scale(1 / k, 1 / (k * tilt)); const r = 15;
    if (end || start) { const q = (r * 2) / 3; x.fillStyle = '#05050f'; x.fillRect(-r - 3, -r - 3, r * 2 + 6, r * 2 + 6); for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) { x.fillStyle = (u + v) & 1 ? (locked ? '#7a84b8' : start ? '#29e0ff' : '#ff2e9a') : '#fff'; x.fillRect(-r + u * q, -r + v * q, q, q); } }
    else { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = '#0a0b26'; x.fill(); x.lineWidth = 4; x.strokeStyle = locked ? '#a5aed8' : '#fff'; x.stroke(); if (!loose) { x.fillStyle = '#fff'; x.font = '700 21px "Barlow Condensed"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 1); } } x.restore();
  });
}
const KIND = { circuit: 'CIRCUIT', sprint: 'SPRINT', scramble: 'SCRAMBLE' } as const;
/** "CIRCUIT, 3 LAPS" */
const raceKind = (e: EventDef): string => (e.race ? (e.duel ? 'DUEL' : KIND[e.race.type]) + (e.race.type === 'circuit' ? `, ${e.race.laps} LAP${e.race.laps === 1 ? '' : 'S'}` : e.race.type === 'scramble' ? ', ANY ORDER' : '') : '');

export class Events implements Screen {
  readonly root = el('section', 'scr s-events'); private track = el('div', 'cards'); private purse: Purse; private h: HTMLElement; private built = ''; private todo: (() => void)[] = [];
  constructor(private sh: Shell) { this.purse = new Purse(sh); this.h = header(sh, 'RACE', this.purse.root); this.root.append(this.h, this.track); }
  enter(): void {
    const { sh } = this, g = sh.g, d = g.save.d, m = sh.eventMode, L = (m === 'race' ? [...raceEvents(g)] : EVENTS.filter((e) => e.mode === m)).sort((a, b) => a.level - b.level); this.purse.sync(); this.h.querySelector('h1')!.textContent = NAMES[m];
    const next = L.findIndex((e) => d.level >= e.level && !d.events[e.id]);
    this.todo.length = 0; this.track.replaceChildren(...L.map((e, i) => {
      const open = d.level >= e.level, s = d.events[e.id], D = DISTRICT[e.district], kind = raceKind(e), cv = el('canvas', 'card-c'), have = s?.stars ?? 0, goal = open && e.goals && have < 3 ? starText(e)[have] : ''; cv.width = 420; cv.height = 240; this.todo.push(() => thumb(cv, g.world, e, !open));
      const c = btn({ cls: `card nav${open ? '' : ' locked'}${i === Math.max(0, next) ? ' first' : ''}`, act: () => { if (open) sh.play(e.mode, e.id); else { sh.sound('no'); sh.note('LOCKED', `OPENS AT LEVEL ${e.level}`, 'bad'); anim(c, SHAKE, 260); } } },
        cv, el('div', 'card-t', el('small', '', kind || D.name.toUpperCase()), el('b', '', e.name.toUpperCase()), el('span', '', e.blurb), goal ? el('em', '', icon('star'), goal) : null),
        open ? el('div', 'card-f', stars(s?.stars ?? 0), s ? el('span', 'best', s.place ? `${s.place}${ordinal(s.place)}  ` : '', commas(s.best)) : el('span', 'best new', 'NEW')) : el('div', 'card-f lk', icon('lock'), el('span', 'best', `LEVEL ${e.level}`)));
      c.style.setProperty('--c', open ? D.neon : '#7a84b8'); return c;
    }));
    if (this.built !== m) { this.built = m; this.track.scrollLeft = 0; }
    [...this.track.children].slice(0, 5).forEach((e, i) => anim(e, [{ transform: 'translateX(80px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280, undefined, 'backwards', i * 45));
  }
  /** The maps are drawn one per frame, so opening the screen never stutters. */
  update(dt: number): void { this.purse.update(dt); this.todo.shift()?.(); }
}
export const SHAKE: Keyframe[] = [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }];
