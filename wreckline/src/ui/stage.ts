/**
 * The stage: the box (#stage) that holds the whole game, picture and interface, and is always wider than it is high.
 *   The Claude app keeps a page upright however the phone is held, and so does Safari with the rotation lock on. Then the stage is as wide as the page is high and turned by a quarter, so the game is the right way
 *   up for somebody who holds the phone sideways. Nothing waits for the page to turn; when it does turn, the stage lies straight again in the same moment.
 *   A narrow window on a computer (the side panel of the Claude app) shows the game upright, as a strip as wide as the window.
 * Everything inside works in stage pixels: x to the right and y down as the player sees them. So nobody asks the page where a finger or a box is, they ask here: at(event), rectOf(element), stage.w, stage.h. tests/stage.test.ts looks after that.
 * index.html turns the loading screen with the same rule before any script runs; the CSS side (insets of the notch, container for @container) is at the top of css/base.css.
 */
import { budget } from '../core/tier';

/** Where the top of the phone points when it is held sideways. */ export type Hold = 'left' | 'right';
export interface Plan {
  /** 1 = turned clockwise (top of the phone to the left), -1 = the other way, 0 = straight. */ turn: -1 | 0 | 1;
  /** Only a strip of a narrow window. */ strip: boolean;
  /** Size inside, in stage pixels. */ w: number; h: number; /** Page pixels for one stage pixel. */ k: number;
  /** Where the corner at the top left of the stage lies on the page. */ x: number; y: number;
}
/** A box in stage pixels. */ export interface Box { left: number; top: number; right: number; bottom: number; width: number; height: number }

/** The short side of a phone is not longer. */ const PHONE = 600;
/** The interface is laid out for this width at least; a smaller stage shows it smaller. */ const LEAST = 568;
/** Narrow window with a mouse: up to this width it is a strip, as wide as DESK inside and WIDE times as wide as high. */ const PANEL = 720, DESK = 760, WIDE = 1.6;

/** How the game lies on a page of W x H. `touch` = a phone or tablet. */
export function plan(W: number, H: number, touch: boolean, hold: Hold = 'left'): Plan {
  if (touch && H > W && W <= PHONE) { const k = Math.min(1, H / LEAST), turn = hold === 'right' ? -1 : 1; return { turn, strip: false, w: H / k, h: W / k, k, x: turn > 0 ? W : 0, y: turn > 0 ? 0 : H }; }
  if (!touch && W <= PANEL && W < H * WIDE) return { turn: 0, strip: true, w: DESK, h: DESK / WIDE, k: W / DESK, x: 0, y: Math.round((H - W / WIDE) / 2) };
  const k = Math.min(1, W / LEAST); return { turn: 0, strip: false, w: W / k, h: H / k, k, x: 0, y: 0 };
}
/** Page to stage and back. */
export function inside(P: Plan, px: number, py: number): { x: number; y: number } { const a = px - P.x, b = py - P.y; return P.turn > 0 ? { x: b / P.k, y: -a / P.k } : P.turn < 0 ? { x: -b / P.k, y: a / P.k } : { x: a / P.k, y: b / P.k }; }
export function outside(P: Plan, x: number, y: number): { x: number; y: number } { const a = x * P.k, b = y * P.k; return P.turn > 0 ? { x: P.x - b, y: P.y + a } : P.turn < 0 ? { x: P.x + b, y: P.y - a } : { x: P.x + a, y: P.y + b }; }

const here = typeof document !== 'undefined' && typeof window !== 'undefined' && !!document.body;
const touch = (): boolean => budget.phone || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
/** The device itself has the short side of a phone. A narrow window on an iPad (Split View) turns with the iPad: that one is a strip, like the narrow window of a computer. */ const small = (): boolean => typeof screen === 'undefined' || !screen.width || Math.min(screen.width, screen.height) <= PHONE;
export const stage: Plan & { hold: Hold } = { turn: 0, strip: false, w: 844, h: 390, k: 1, x: 0, y: 0, hold: here && document.documentElement.dataset.hold === 'right' ? 'right' : 'left' };

/** The box itself. Pages without one (the workbenches) get it here, with their picture in it. */
export const box = (): HTMLElement | null => (here ? document.getElementById('stage') ?? make() : null);
function make(): HTMLElement { const s = document.createElement('div'); s.id = 'stage'; document.body.prepend(s); for (const id of ['view', 'bg', 'boot']) { const e = document.getElementById(id); if (e) s.append(e); } return s; }

const subs: (() => void)[] = [];
/** Calls back when the stage has another size or lies another way. */ export function onStage(f: () => void): void { subs.push(f); }
let was = '';
/** Lays the stage on the page as it is now. True when something changed. */
function place(): boolean {
  const r = box(); if (!r) return false; const P = plan(window.innerWidth || 844, window.innerHeight || 390, touch() && small(), stage.hold), key = Object.values(P).join(); if (key === was) return false; was = key; Object.assign(stage, P);
  const s = r.style, full = !P.turn && !P.strip && P.k === 1; s.left = s.top = '0'; s.right = s.bottom = 'auto'; s.width = full ? '100%' : P.w + 'px'; s.height = full ? '100%' : P.h + 'px'; s.transform = full ? 'none' : `translate(${P.x}px,${P.y}px) rotate(${P.turn * 90}deg) scale(${P.k})`; s.setProperty('--zoom', String(P.k));
  r.classList.toggle('cw', P.turn > 0); r.classList.toggle('ccw', P.turn < 0); r.classList.toggle('turned', !!P.turn); r.classList.toggle('strip', P.strip); for (const f of subs) f(); return true;
}
/** Anything but the window's own word that it has a new size: the picture (render/gfx.ts) listens to that word, so it is said for it. */
const again = (): void => { if (place()) window.dispatchEvent(new Event('resize')); };
/** The player turns the phone the other way. */
export function setHold(h: Hold): void { if (h === stage.hold) return; stage.hold = h; again(); }

/** Where a finger or the mouse is. */
export function at(e: { clientX: number; clientY: number }): { x: number; y: number } { return inside(stage, e.clientX, e.clientY); }
/** Where an element is, whichever way the page lies. */
export function rectOf(e: Element): Box {
  const r = e.getBoundingClientRect(), a = inside(stage, r.left, r.top), b = inside(stage, r.right, r.bottom), left = Math.min(a.x, b.x), top = Math.min(a.y, b.y), right = Math.max(a.x, b.x), bottom = Math.max(a.y, b.y);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
/** The game runs inside another page, such as the Claude app: motion sensors are refused there, and nobody can see the address. */
export const framed = ((): boolean => { try { return here && window.top !== window; } catch { return true; } })();

if (here) {
  place(); window.addEventListener('resize', place); window.addEventListener('orientationchange', () => { again(); setTimeout(again, 300); }); /* iOS tells the new size late */ window.visualViewport?.addEventListener('resize', again);
  if (typeof ResizeObserver === 'function') new ResizeObserver(again).observe(document.documentElement);
  (window as unknown as { __stage: unknown }).__stage = { now: stage, inside: (x: number, y: number) => inside(stage, x, y), outside: (x: number, y: number) => outside(stage, x, y), rectOf }; // for tools that play the game (tools/play.mjs)
}
