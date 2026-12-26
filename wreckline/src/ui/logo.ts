/**
 * The TOTAL LOSS CLUB wordmark. Drawn from scratch: every letter is one line of constant weight on a 100 unit grid, with round corners like a number plate.
 * Idea: the two heavy words have been cut once, cleanly, on a slight incline, and the upper part has slipped. CLUB stands beside them in a thin line, untouched.
 * One colour, taken from the text around it (currentColor), and one accent in the cut.
 */
import { svg } from './dom';

/** Middle lines for a heavy stroke of 21 and a thin one of 8, and how wide the letter is. The box is 100 high. */
const letter = (ch: string, w: number): [string, number] => {
  const h = w / 2, b = 100 - h, r = 32 - h * 0.2, s = 25 - h * 0.5, a = 25 + h * 0.5, z = (b - h) / 4;
  switch (ch) {
    case 'T': return [`M0 ${h}H80M40 ${h}V100`, 80];
    case 'O': return [`M${h + r} ${h}H${88 - h - r}A${r} ${r} 0 0 1 ${88 - h} ${h + r}V${b - r}A${r} ${r} 0 0 1 ${88 - h - r} ${b}H${h + r}A${r} ${r} 0 0 1 ${h} ${b - r}V${h + r}A${r} ${r} 0 0 1 ${h + r} ${h}Z`, 88];
    case 'A': return [`M${h} 100V${h + r}A${r} ${r} 0 0 1 ${h + r} ${h}H${88 - h - r}A${r} ${r} 0 0 1 ${88 - h} ${h + r}V100M${h} 66H${88 - h}`, 88];
    case 'L': return [`M${h} 0V${b}H70`, 70];
    case 'S': return [`M74 ${h}H${h + z}A${z} ${z} 0 0 0 ${h + z} 50H${80 - h - z}A${z} ${z} 0 0 1 ${80 - h - z} ${b}H4`, 80];
    case 'C': return [`M76 ${h}H${h + r}A${r} ${r} 0 0 0 ${h} ${h + r}V${b - r}A${r} ${r} 0 0 0 ${h + r} ${b}H76`, 78];
    case 'U': return [`M${h} 0V${b - r}A${r} ${r} 0 0 0 ${h + r} ${b}H${88 - h - r}A${r} ${r} 0 0 0 ${88 - h} ${b - r}V0`, 88];
    case 'B': return [`M${h} 50V${h}H${82 - h - z - 3}A${z} ${z} 0 0 1 ${82 - h - z - 3} 50H${h}V${b}H${82 - h - z}A${z} ${z} 0 0 0 ${82 - h - z} 50H${50}`, 82];
    default: return ['', a + s - 16];
  }
};
const HEAVY = 21, THIN = 7.500;
let uid = 0;
function word(w: string, weight: number, gap: number): { d: string; width: number } {
  let x = 0, d = '';
  for (const ch of w) { const [p, wd] = letter(ch, weight); if (p) d += `<path transform="translate(${x} 0)" d="${p}"/>`; x += wd + gap; }
  return { d, width: x - gap };
}
/** A word cut once. The cut runs uphill from left to right, `y0` to `y1`; the upper part slips to the right by `slip`. */
function cut(id: string, w: { d: string; width: number }, y0: number, y1: number, slip: number, accent: string): string {
  const y = (x: number) => +(y0 + (y1 - y0) * (x / w.width)).toFixed(2), L = -60, R = w.width + 60, g = 4, e = 2.200, s = `fill="none" stroke="currentColor" stroke-width="${HEAVY}" stroke-linejoin="miter"`;
  return `<clipPath id="${id}a"><path d="M${L} -40H${R}V${y(R) - g}L${L} ${y(L) - g}Z"/></clipPath><clipPath id="${id}b"><path d="M${L} ${y(L) + g}L${R} ${y(R) + g}V140H${L}Z"/></clipPath><clipPath id="${id}c"><path d="M${L} ${y(L) - e}L${R} ${y(R) - e}V${y(R) + e}L${L} ${y(L) + e}Z"/></clipPath>
    <g clip-path="url(#${id}b)" ${s}>${w.d}</g><g clip-path="url(#${id}a)"><g transform="translate(${slip} 0)" ${s}>${w.d}</g></g>
    <g class="wl-streak" clip-path="url(#${id}c)"><g transform="translate(${slip / 2} 0)" fill="none" stroke="${accent}" stroke-width="${HEAVY}">${w.d}</g></g>`;
}
/** wide = one line for menus and the title, stack = three lines for the launch screen and small squares. */
export function logoSvg(kind: 'wide' | 'stack' = 'wide', animated = false, accent = 'rgb(var(--heat, 255,138,46))'): string {
  const id = 'wl' + uid++, cls = `logo logo-${kind}${animated ? ' logo-live' : ''}`, say = 'role="img" aria-label="TOTAL LOSS CLUB"', thin = `fill="none" stroke="currentColor" stroke-width="${THIN}"`;
  if (kind === 'wide') {
    const t = word('TOTAL LOSS', HEAVY, 14), c = word('CLUB', THIN, 20), x = t.width + 50;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="-4 -6 ${x + c.width + 10} 112" ${say}>${cut(id, t, 71, 33, 9, accent)}<g class="wl-plate" transform="translate(${x} 0)" ${thin}>${c.d}</g></svg>`;
  }
  const a = word('TOTAL', HEAVY, 14), b = word('LOSS', HEAVY, 14), k = a.width / b.width, c = word('CLUB', THIN, (a.width - 336) / 3), y2 = 100 * k + 134;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="-4 -6 ${a.width + 20} ${y2 + 112}" ${say}>${cut(id + 'x', a, 66, 40, 9, accent)}<g transform="translate(0 118) scale(${k.toFixed(4)})">${cut(id + 'y', b, 62, 42, 7, accent)}</g><g class="wl-plate" transform="translate(0 ${y2.toFixed(1)})" ${thin}>${c.d}</g></svg>`;
}
export const logo = (kind: 'wide' | 'stack' = 'wide', animated = false): SVGSVGElement => {
  const s = svg(logoSvg(kind, animated));
  s.removeAttribute('aria-hidden');
  return s;
};
