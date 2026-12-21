/** Screen measurements shared by the HUD, the thumb controls and the menus. Everything is sized in `u`: 1 u = 1 px on an 844x390 iPhone. */
export interface Layout {
  /** Window in CSS pixels. */ w: number; h: number;
  /** Safe-area insets. */ l: number; r: number; t: number; b: number;
  u: number; touch: boolean; lefty: boolean; short: boolean;
}
export const layout: Layout = { w: 844, h: 390, l: 0, r: 0, t: 0, b: 0, u: 1, touch: true, lefty: false, short: false };

/** Reads the insets from CSS (env() only exists there) and sets 1rem = 10u on the root element. Only called on resize. */
export function measure(probe: HTMLElement, touch: boolean, lefty: boolean): Layout {
  const L = layout, s = getComputedStyle(probe), n = (x: string) => parseFloat(x) || 0;
  L.w = window.innerWidth || 844; L.h = window.innerHeight || 390;
  L.l = n(s.paddingLeft); L.r = n(s.paddingRight); L.t = n(s.paddingTop); L.b = n(s.paddingBottom);
  L.touch = touch; L.lefty = lefty;
  // usable width of the reference phone is 844 - 2 x 47 = 750
  const k = Math.min((L.w - L.l - L.r) / 750, L.h / 390);
  L.u = Math.round(Math.min(2.1, Math.max(0.885, k)) * 1000) / 1000;
  L.short = L.h / L.u < 400 && touch;
  document.documentElement.style.fontSize = L.u * 10 + 'px';
  return L;
}
