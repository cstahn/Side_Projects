/**
 * The TOTAL LOSS CLUB wordmark. Drawn from scratch as polygons on a 100 unit grid, then slanted.
 * Idea: heavy tuner lettering that has been sheared along one line. Upper half slid forward, a tail-light streak burns through the cut.
 * CLUB is a number plate that is about to fall off.
 */
import { svg } from './dom';

const L: Record<string, [string, number]> = {
  T: ['M0 0H76L70 22H50V100H25V22H0Z', 72],
  O: ['M15 0H61L76 15V85L61 100H15L0 85V15ZM25 26V74L29 78H47L51 74V26L47 22H29Z', 76],
  A: ['M25 0H57L82 100H55L50 80H31L26 100H0ZM36 60H46L41 32Z', 80],
  L: ['M0 0H25V79H65L59 100H0Z', 60],
  S: ['M14 0H70L64 21H29L25 25V36L29 40H56L70 54V86L56 100H0L6 79H41L45 75V64L41 60H14L0 46V14Z', 70],
  C: ['M15 0H71L65 21H34L25 30V70L34 79H67L61 100H15L0 85V15Z', 68],
  U: ['M0 0H25V74L30 79H46L51 74V0H76V85L61 100H15L0 85Z', 76],
  B: ['M0 0H58L72 14V40L63 49 74 60V86L60 100H0ZM25 20V40H43L47 36V24L43 20ZM25 60V80H45L49 76V64L45 60Z', 74],
  ' ': ['', 26],
};
let uid = 0;
function word(w: string, gap = 8): { d: string; width: number } {
  let x = 0, d = '';
  for (const ch of w) {
    const [p, wd] = L[ch]; if (!p) { x += wd; continue; }
    // absolute path commands only (M H V L Z and bare pairs), so shifting x is a plain rewrite
    d += p.replace(/([MLHV])([^MLHVZ]*)/g, (_, c: string, a: string) => {
      const n = a.trim().split(/[ ,]+/).map(Number);
      if (c === 'H') return 'H' + (n[0] + x) + pairs(n.slice(1), x);
      if (c === 'V') return 'V' + n[0] + pairs(n.slice(1), x);
      return c + pairs(n, x);
    });
    x += wd + gap;
  }
  return { d, width: x - gap };
}
const pairs = (n: number[], x: number): string => { let s = ''; for (let i = 0; i + 1 < n.length; i += 2) s += (i ? ' ' : '') + (n[i] + x) + ' ' + n[i + 1]; return s; };

/** wide = one line for menus and the title, stack = two lines for the launch screen and small squares. */
export function logoSvg(kind: 'wide' | 'stack' = 'wide', animated = false): string {
  const id = 'wl' + uid++;
  const body = (d: string, w: number, ox: number, oy: number, tail: number, slip: number) => {
    // the cut runs slightly uphill from left to right
    const y0 = 66, y1 = 52, far = w + 400;
    const cut = (x: number) => y0 + (y1 - y0) * (x / w);
    return `
    <g transform="translate(${ox} ${oy}) skewX(-14)">
      <clipPath id="${id}u${oy}"><path d="M-400 -60H${far}V${cut(far) - 2.500}L-400 ${cut(-400) - 2.500}Z"/></clipPath>
      <clipPath id="${id}d${oy}"><path d="M-400 ${cut(-400) + 2.500}L${far} ${cut(far) + 2.500}V170H-400Z"/></clipPath>
      <g clip-path="url(#${id}d${oy})"><g transform="translate(-3 3)">
        <path d="${d}" fill="#0a0a1c" stroke="#0a0a1c" stroke-width="9" stroke-linejoin="round"/>
        <path d="${d}" fill="url(#${id}lo)" fill-rule="evenodd"/></g></g>
      <g clip-path="url(#${id}u${oy})"><g transform="translate(${slip} -3)">
        <path d="${d}" fill="#0a0a1c" stroke="#0a0a1c" stroke-width="9" stroke-linejoin="round"/>
        <path d="${d}" fill="url(#${id}hi)" fill-rule="evenodd"/></g></g>
      <g class="wl-streak">
        <path d="M-120 ${cut(-120) + 1}L${w * 0.45} ${cut(w * 0.45) - 4}L${w + tail} ${cut(w + tail)}L${w * 0.45} ${cut(w * 0.45) + 4}Z" fill="#ff2e9a" opacity=".45"/>
        <path d="M-120 ${cut(-120) + 1}L${w * 0.45} ${cut(w * 0.45) - 2}L${w + tail} ${cut(w + tail)}L${w * 0.45} ${cut(w * 0.45) + 2}Z" fill="url(#${id}st)"/>
      </g>
      <g fill="#dfe6ff"><path d="M${w * 0.405} ${cut(w * 0.405) - 9}l10 -5 -3 8z"/><path d="M${w * 0.47} ${cut(w * 0.47) + 7}l8 1 -5 5z" fill="#ffb65c"/><path d="M${w * 0.435} ${cut(w * 0.435) + 12}l5 -2 0 5z" fill="#ff9a3c"/><path d="M${w * 0.52} ${cut(w * 0.52) - 13}l6 2 -6 3z"/></g>
    </g>`;
  };
  const defs = `<defs>
      <linearGradient id="${id}hi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".34" stop-color="#e6ecff"/><stop offset=".62" stop-color="#8fa4e8"/></linearGradient>
      <linearGradient id="${id}lo" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#d63a12"/><stop offset=".72" stop-color="#ff8a2a"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient>
      <linearGradient id="${id}st" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9a3c" stop-opacity="0"/><stop offset=".18" stop-color="#ffd9a0"/><stop offset=".5" stop-color="#ffffff"/><stop offset=".8" stop-color="#ff7ac0"/><stop offset="1" stop-color="#ff2e9a" stop-opacity="0"/></linearGradient>
    </defs>`;
  /** CLUB, a plate held by one screw. */
  const plate = (x: number, y: number, k: number) => { const c = word('CLUB', 9); return `
    <g class="wl-plate" transform="translate(${x} ${y}) rotate(7) scale(${k})"><rect x="-22" y="-20" width="${c.width + 44}" height="140" rx="16" fill="#0a0a1c"/><rect x="-14" y="-12" width="${c.width + 28}" height="124" rx="10" fill="#ff2e9a"/><path d="M-14 58H${c.width + 14}V102a10 10 0 0 1 -10 10H-4a10 10 0 0 1 -10 -10Z" fill="#c4126c" opacity=".55"/><path d="${c.d}" fill="#fff" fill-rule="evenodd"/><circle cx="-3" cy="-2" r="5" fill="#0a0a1c"/></g>`; };
  const cls = `logo logo-${kind}${animated ? ' logo-live' : ''}`, say = 'role="img" aria-label="TOTAL LOSS CLUB"';
  if (kind === 'wide') {
    const t = word('TOTAL LOSS');
    return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="-60 -22 ${t.width + 262} 172" ${say}>${defs}${body(t.d, t.width, 24, 0, 60, 9)}${plate(t.width - 26, 66, 0.52)}</svg>`;
  }
  const a = word('TOTAL'), b = word('LOSS'), W = a.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="-40 -20 ${W + 150} 276" ${say}>${defs}${body(a.d, a.width, 50, 0, 70, 9)}${body(b.d, b.width, 26, 116, 60, 9)}${plate(b.width + 22, 172, 0.5)}</svg>`;
}
export const logo = (kind: 'wide' | 'stack' = 'wide', animated = false): SVGSVGElement => {
  const s = svg(logoSvg(kind, animated));
  s.removeAttribute('aria-hidden');
  return s;
};
/** Long tapered vinyl shards, the kind that ran down the side of every car in 2003. Decoration behind menus. */
export const vinyl = (cls = ''): SVGSVGElement => svg(`<svg viewBox="0 0 600 390" preserveAspectRatio="none" fill="currentColor">
  <path d="M-20 390C120 330 210 250 330 40L345 0 336 60C260 260 170 340 60 390Z" opacity=".5"/>
  <path d="M90 390C230 330 330 210 402 20L410 0 405 40C350 240 270 330 170 390Z" opacity=".28"/>
  <path d="M-20 300C80 270 170 190 236 70L300 -10 250 90C190 220 90 300 -20 330Z" opacity=".2"/>
  <path d="M210 390C330 330 420 220 470 60L474 40C450 230 360 340 262 390Z" opacity=".14"/>
  <path d="M-20 210C60 190 130 140 190 60L150 150C100 210 40 232 -20 240Z" opacity=".12"/></svg>`, 'vinyl ' + cls);
