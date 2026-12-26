/**
 * Fingers on the glass belong to the game. The page may lie in an app with swipes of its own (back from the edge, pull the sheet down) and in a browser that zooms, bounces and scrolls:
 * all of that is refused, except where a list scrolls. A turned stage scrolls its lists itself: which way a browser scrolls a box that is turned by a quarter is its own affair, and here it has to be right on every phone.
 */
import { at, stage } from './stage';

/** Things inside a list that follow the finger themselves. */ const OWN = '.sl-t, .ph-track, .ph-slide, .map-b, input';
/** Further than this and it was no tap. */ const TAP = 8;
const scrolls = (e: HTMLElement): 'x' | 'y' | '' => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 ? 'y' : /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 ? 'x' : ''; };
/** The list round this element that can scroll, and which way. */
export function listOf(e: Element | null): { e: HTMLElement; way: 'x' | 'y' } | null { if (!e?.closest || e.closest(OWN)) return null; for (let n = e as HTMLElement | null; n && n.id !== 'ui'; n = n.parentElement) { const way = scrolls(n); if (way) return { e: n, way }; } return null; }

export function guardSwipes(): void {
  const from = new Map<number, { x: number; y: number; far: boolean; list: boolean }>(), stop = (e: Event): void => { if (e.cancelable) e.preventDefault(); };
  // A button needs its touchstart, or there is no click; it gives up the finger as soon as that wanders off
  document.addEventListener('touchstart', (e) => { const t = e.target as Element, b = !!t.closest?.('button, .nav, input, a'), list = !stage.turn && !!listOf(t); for (const f of e.changedTouches) from.set(f.identifier, { x: f.clientX, y: f.clientY, far: !b, list }); if (!b && !list) stop(e); }, { passive: false, capture: true }); // page pixels: only distances
  document.addEventListener('touchmove', (e) => { let far = false; for (const f of e.changedTouches) { const s = from.get(f.identifier); if (!s || s.list) continue; s.far ||= Math.hypot(f.clientX - s.x, f.clientY - s.y) > TAP; far ||= s.far; } if (far) stop(e); }, { passive: false, capture: true });
  for (const n of ['touchend', 'touchcancel'] as const) document.addEventListener(n, (e) => { for (const f of e.changedTouches) from.delete(f.identifier); }, { passive: true, capture: true });
  for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, stop, { passive: false });

  // ---- lists on a turned stage: they follow the finger, run on after it and stop at a touch
  let id = -1, L: { e: HTMLElement; way: 'x' | 'y' } | null = null, x = 0, y = 0, last = 0, v = 0, on = false, hot = 0, run = 0, rest = 0; /* Safari keeps whole pixels only and drops the rest, always downwards: it is carried along here */ const by = (d: number): boolean => { const e = L!.e, k = L!.way === 'y' ? 'scrollTop' : 'scrollLeft', a = e[k], want = a + rest + d; e[k] = Math.round(want); const got = e[k]; rest = Math.abs(want - got) <= 1 ? want - got : 0; return got !== a || Math.abs(d) < 1; };
  const halt = (): boolean => { const r = run; if (r) cancelAnimationFrame(r); run = 0; return !!r; };
  document.addEventListener('pointerdown', (e) => { if (id >= 0 && !e.isPrimary) return; /* one finger scrolls; a first finger always counts, also when the last one never said goodbye */ const ran = halt(); id = -1; hot = 0; L = null; rest = 0; if (!stage.turn) return; L = listOf(e.target as Element); if (!L) return; const p = at(e); id = e.pointerId; x = p.x; y = p.y; last = e.timeStamp; v = 0; on = false; if (ran) hot = 1e15; /* the touch that stops a list presses nothing */ }, true);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id || !L) return; const p = at(e), dx = x - p.x, dy = y - p.y, d = L.way === 'y' ? dy : dx;
    if (!on) { if (Math.hypot(dx, dy) < TAP) return; if (Math.abs(d) < Math.abs(L.way === 'y' ? dx : dy)) { id = -1; return; } on = true; hot = 1e15; (e.target as Element).dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: id, pointerType: e.pointerType })); /* what was pressed is let go, as when a browser scrolls */ }
    const dt = Math.max(1, e.timeStamp - last); x = p.x; y = p.y; last = e.timeStamp; v += (d / dt - v) * Math.min(1, dt / 40); by(d);
  }, true);
  const end = (e: PointerEvent): void => {
    if (e.pointerId !== id || !e.isTrusted) return; id = -1; if (hot) hot = performance.now() + 120; if (!on) return; on = false; if (e.timeStamp - last > 90) v = 0; let t = performance.now(); if (Math.abs(v) < 0.05) return;
    const roll = (n: number): void => { const dt = Math.min(50, Math.max(1, n - t)); t = n; v *= Math.exp(-dt / 325); if (Math.abs(v) < 0.02 || !by(v * dt)) { run = 0; return; } run = requestAnimationFrame(roll); }; run = requestAnimationFrame(roll);
  };
  window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true);
  window.addEventListener('click', (e) => { if (e.isTrusted && e.detail > 0 && performance.now() < hot) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
