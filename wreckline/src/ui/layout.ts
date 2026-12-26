/** Screen measurements shared by the HUD, the thumb controls and the menus. Everything is sized in `u`: 1 u = 1 px on an 844x390 iPhone. */
import { stage } from './stage';
export interface Layout {
  /** The stage in CSS pixels. */ w: number; h: number;
  /** Safe-area insets. */ l: number; r: number; t: number; b: number; /** No thumb control this near to an edge: in a page that stays upright the app's own swipes begin there. */ rim: number; /** How far the middle of what is free lies beside the middle of the picture: the app's bar covers only one end. */ off: number;
  u: number; touch: boolean; lefty: boolean; short: boolean;
}
export const layout: Layout = { w: 844, h: 390, l: 0, r: 0, t: 0, b: 0, rim: 0, off: 0, u: 1, touch: true, lefty: false, short: false };

/** Reads the insets from CSS (env() only exists there) and sets 1rem = 10u on the root element. Only called on resize. */
export function measure(probe: HTMLElement, touch: boolean, lefty: boolean): Layout {
  const L = layout, s = getComputedStyle(probe), n = (x: string) => parseFloat(x) || 0;
  L.w = stage.w; L.h = stage.h; L.rim = stage.turn ? 20 / stage.k : 0;
  L.l = n(s.paddingLeft); L.r = n(s.paddingRight); L.t = n(s.paddingTop); L.b = n(s.paddingBottom);
  L.touch = touch; L.lefty = lefty; L.off = (L.l - L.r) / 2;
  // usable width of the reference phone is 844 - 2 x 47 = 750
  const k = Math.min((L.w - L.l - L.r) / 750, L.h / 390);
  L.u = Math.round(Math.min(2.1, Math.max(k, Math.min(0.82, (L.w - L.l - L.r) / 690))) * 1000) / 1000;   // the smallest phones: letters stay readable as long as 690 units fit between the insets
  L.short = L.h / L.u < 400 && touch;
  document.documentElement.style.fontSize = L.u * 10 + 'px';
  return L;
}
