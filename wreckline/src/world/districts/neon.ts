/**
 * NEON: everything that gives the night its colour. Real things only: bent glass tubes on a dark board, letters lit from inside, and two families of street lamps.
 * Houses, billboards and roofs get no outlines. Every street has three or four colours of its own, so one can tell them apart at midnight.
 *
 * A big tube is a flat ribbon with three rows of corners: deep colour at both edges, nearly white in the middle. The graphics chip blends between them, which looks like
 * gas in a glass pipe, and by day like a dead tube. Behind it lies a patch that fades out to the colour of the board: the light the tube throws on the sheet it hangs on.
 * Nothing here takes a number from the dice of a builder: colours hang on the place alone.
 */
import { Rng } from '../../core/rng';
import { mat, type Mat, type WorldBuilder } from '../builder';
import { GAP, PAINTED } from './glasshouse-letters';

const toward = (c: number, to: number, k: number): number => { const f = (s: number): number => { const v = (c >> s) & 255; return Math.round(v + (((to >> s) & 255) - v) * k) << s; }; return f(16) | f(8) | f(0); }, lighten = (c: number, k: number): number => toward(c, 0xffffff, k), darken = (c: number, k: number): number => toward(c, 0, k);

/** The gases and glasses in use. tube = the pipe, lamp = the light it throws on the street (paler: air, dust and wet stone take some of the colour away). */
export const GAS = {
  teal: { tube: 0x00d8cc, lamp: 0x30e6e0 }, magenta: { tube: 0xff1478, lamp: 0xff4596 }, amber: { tube: 0xff8606, lamp: 0xff9a34 }, red: { tube: 0xff1a0c, lamp: 0xff4030 },
  violet: { tube: 0x7238ff, lamp: 0x9a78ff }, blue: { tube: 0x2a78ff, lamp: 0x5c98ff }, green: { tube: 0x2ee07c, lamp: 0x5cf0a0 },
} as const;
export type Gas = keyof typeof GAS;
/** Three or four colours per street, the first one more often than the others. */
const STREETS: Record<string, readonly Gas[]> = {
  meridian: ['teal', 'magenta', 'amber', 'red'], lumen: ['violet', 'teal', 'magenta'], tanner: ['amber', 'red', 'teal'], halogen: ['magenta', 'violet', 'teal'], beacon: ['red', 'amber', 'magenta'], canal: ['teal', 'red', 'amber'],
  gh_encore: ['magenta', 'amber', 'violet'], gh_paperclip: ['violet', 'teal', 'amber'], gh_chimney: ['amber', 'red', 'green'], gh_fountain: ['teal', 'violet', 'magenta'], gh_buffer: ['red', 'amber'],
  cblvd: ['magenta', 'teal', 'amber'], cparade: ['teal', 'magenta', 'red'], csherbet: ['amber', 'magenta', 'teal'], ctaffy: ['magenta', 'amber', 'teal'], cmarz: ['amber', 'red', 'teal'], csalt: ['teal', 'amber', 'red'], cnougat: ['red', 'amber', 'magenta'], clinen: ['amber', 'teal', 'magenta'],
};
const ANY: readonly Gas[] = ['teal', 'amber', 'magenta'];
/** Dice that hang on a place in the world and on nothing else. */
export const placeRng = (x: number, z: number, salt = 0): Rng => { const r = new Rng(Math.round(x * 29) * 6571 + Math.round(z * 31) * 92821 + salt * 7919 + 17); r.next(); return r; };
/** The colour a sign gets in this street. */
export function gasOf(road: string | undefined, r: Rng, not?: Gas): Gas { const P = (road && STREETS[road]) || ANY, k = r.next(), n = P.length, i = k < 0.36 ? 0 : Math.min(n - 1, 1 + Math.floor(((k - 0.36) / 0.64) * (n - 1))); return P[i] === not ? P[(i + 1) % n] : P[i]; }

// ------------------------------------------------------------------ street lamps
/** White LED, about 5000 K as a camera sees it that is set for warm light. Sodium: the old orange lamps. */
export const LED = 0x94c6ff, SODIUM = 0xff983a;
/** A lamp of the old kind gives less for the eye, so it burns a little stronger: the road is as bright under both. k is on top of what propdefs.ts has. */
export const lampLook = (sodium: boolean): { color: number; k: number } => (sodium ? { color: SODIUM, k: 1.15 } : { color: LED, k: 1.02 });
/** Show streets: every other tree stands over a floor lamp in one of the colours of the street. */
const FLOOR = new Set(['meridian', 'lumen', 'gh_encore']);
/** Everything a district has lit from prop number `props` and lamp number `lamps` on. Street lamps join the family of their street (`where` = its name, and whether it still has sodium lamps);
 *  all other lamps keep their idea, but neither a bulb nor an LED is white in a night picture: warm ones turn amber, neutral ones a little blue. */
export function lampFamilies(b: WorldBuilder, props: number, lamps: number, where: (x: number, z: number, y: number) => { old: boolean; road?: string }): void {
  const done = new Set<unknown>(); for (let i = props; i < b.props.length; i++) {
    const p = b.props[i], tree = p.type === 'tree'; if (!tree && !(p.lights && /^(lamp|lamp_double|oldlamp)$/.test(p.type))) continue; const w = where(p.x, p.z, p.y);
    if (tree) { if (p.lights || w.old || !w.road || !FLOOR.has(w.road)) continue; const n = placeRng(p.x, p.z, 9); if (n.chance(0.5)) continue; const l = { x: p.x, y: p.y + 0.6, z: p.z, color: GAS[gasOf(w.road, n)].lamp as number, intensity: 0.95, radius: 8.5, halo: 0 }; p.lights = [l]; b.lamps.push(l); done.add(l); continue; }
    const f = lampLook(w.old); for (const l of p.lights!) { l.color = f.color; l.intensity *= f.k; done.add(l); }
  }
  for (let i = lamps; i < b.lamps.length; i++) { const l = b.lamps[i]; if (!done.has(l)) l.color = atNight(l.color); }
}
/** White light as a night picture shows it. Colours that are strong already stay. */
export function atNight(c: number): number {
  const r = c >> 16, g = (c >> 8) & 255, u = c & 255, m = Math.max(r, g, u), s = (m - Math.min(r, g, u)) / (m || 1); if (s > 0.6) return c; if (s < 0.2) return r > u ? 0xd2e2ff : 0x9cc4ff; if (r < u) return c;
  const k = Math.min(1.75, 0.66 / s), f = (v: number): number => Math.round(m - (m - v) * k); return (f(r) << 16) | (f(g) << 8) | f(u);
}

// ------------------------------------------------------------------ glass tubes
/** One line of letters, as a glass blower bends them: middle lines on a grid of 10 (height of a capital). width | line; line */
const BENT: Record<string, string> = {
  A: '8|0 0,4 10,8 0;1.7 3.4,6.3 3.4', B: '7|0 5.2,5 5.2,6.8 6.5,6.8 8.7,5 10,0 10,0 0,5.2 0,7 1.4,7 3.8,5 5.2', C: '7.4|7.4 7.9,5.6 10,2 10,0 7.6,0 2.4,2 0,5.6 0,7.4 2.1', D: '7.4|0 0,0 10,4.6 10,7.4 7.2,7.4 2.8,4.6 0,0 0', E: '6.4|6.4 10,0 10,0 0,6.4 0;0 5.1,5.4 5.1', F: '6.2|0 0,0 10,6.2 10;0 5.1,5 5.1',
  G: '7.8|7.4 8,5.6 10,2 10,0 7.6,0 2.4,2 0,5.8 0,7.6 2,7.6 4.6,4.6 4.6', H: '7.4|0 0,0 10;7.4 0,7.4 10;0 5.1,7.4 5.1', I: '0.6|.3 0,.3 10', J: '5.8|5.8 10,5.8 2.4,4 0,1.8 0,0 2.2', K: '7|0 0,0 10;7 10,0 4.2;2.4 6.2,7 0', L: '6|0 10,0 0,6 0', M: '9|0 0,0 10,4.5 3.4,9 10,9 0', N: '7.6|0 0,0 10,7.6 0,7.6 10',
  O: '8|2.2 0,0 2.4,0 7.6,2.2 10,5.8 10,8 7.6,8 2.4,5.8 0,2.2 0', P: '6.8|0 0,0 10,4.8 10,6.8 8.6,6.8 6,4.8 4.5,0 4.5', Q: '8|2.2 0,0 2.4,0 7.6,2.2 10,5.8 10,8 7.6,8 2.4,5.8 0,2.2 0;5.2 2.6,8.4 -.8', R: '7|0 0,0 10,4.9 10,6.8 8.6,6.8 6.2,4.9 4.8,0 4.8;3.6 4.8,7 0', S: '7|6.8 8.4,5 10,2 10,.2 8,.8 6,6.2 4.2,6.8 1.8,5 0,1.8 0,0 1.8',
  T: '7.2|0 10,7.2 10;3.6 10,3.6 0', U: '7.6|0 10,0 2.4,2.2 0,5.4 0,7.6 2.4,7.6 10', V: '7.8|0 10,3.9 0,7.8 10', W: '11|0 10,2.8 0,5.5 7.4,8.2 0,11 10', X: '7.4|0 0,7.4 10;0 10,7.4 0', Y: '7.4|0 10,3.7 4.8,7.4 10;3.7 4.8,3.7 0', Z: '7|0 10,7 10,0 0,7 0',
  '0': '7|2.2 0,0 2.4,0 7.6,2.2 10,4.8 10,7 7.6,7 2.4,4.8 0,2.2 0', '1': '2.6|0 8.2,2.6 10,2.6 0', '2': '6.6|0 8,1.8 10,4.8 10,6.6 8.2,6.2 6,0 0,6.6 0', '4': '7|5.2 0,5.2 10,0 3,7 3', '7': '6.4|0 10,6.4 10,2.2 0', '9': '6.8|1.6 0,4.8 .8,6.8 4.4,6.8 7.8,4.8 10,2 10,0 8.4,0 6.2,2 4.8,6.6 5.4',
  '&': '8|7.8 0,1.2 7.2,1.4 9.2,3.2 10,4.8 9,4.4 7,.4 4,.2 1.6,2 0,4.6 0,7.6 3.8', '!': '.6|.3 10,.3 3.2;.3 .8,.3 0', '.': '.6|.3 .8,.3 0', '-': '4|0 5,4 5', "'": '.6|.3 10,.3 7.6',
};
/** Width of a letter for each tenth of its height. */ const SLIM = 0.084;
interface Bend { w: number; lines: (readonly [number, number])[][] }
const BENDS = new Map<string, Bend>();
function bend(ch: string): Bend | null { let g = BENDS.get(ch); if (g) return g; const s = BENT[ch]; if (!s) return null; const [w, l] = s.split('|'); g = { w: +w * SLIM, lines: l.split(';').map((q) => q.split(',').map((p) => { const [x, y] = p.trim().split(' '); return [+x * SLIM, +y / 10] as const; })) }; BENDS.set(ch, g); return g; }
const SPACE = 0.42, GAPW = 0.24;
/** Width of a word of tubes per metre of height. */
export const tubeW = (t: string): number => [...t].reduce((s, c) => s + (bend(c)?.w ?? SPACE) + GAPW, 0) - GAPW;
export const canBend = (t: string): boolean => [...t].every((c) => c === ' ' || !!BENT[c]);

const looks = new Map<number, readonly [Mat, Mat]>();
/** Edge and middle of a tube. */
const glass = (c: number): readonly [Mat, Mat] => { let m = looks.get(c); if (!m) looks.set(c, (m = [mat(c, { kind: 7, glow: 0.42, gloss: 0.6 }), mat(lighten(c, 0.5), { kind: 7, glow: 0.8, gloss: 0.6 })])); return m; };
const plain = new Map<number, Mat>();
/** A bent pipe along points of the plane that faces -Z of the frame: x to the LEFT of the viewer, as everywhere in the kit. r = half its thickness. slim = without the bright middle, for pipes that are never more than a few dots wide. */
export function pipe(b: WorldBuilder, p: readonly (readonly [number, number])[], z: number, r: number, c: number, slim = false): void {
  const n = p.length, s = b['sink']('world'), [E, M] = glass(c), from = s.n, closed = n > 2 && Math.hypot(p[0][0] - p[n - 1][0], p[0][1] - p[n - 1][1]) < 1e-3, rows = slim ? 2 : 3; let S = E;
  if (slim) { let m = plain.get(c); if (!m) plain.set(c, (m = mat(lighten(c, 0.16), { kind: 7, glow: 0.62, gloss: 0.6 }))); S = m; }
  const dir = (i: number): [number, number] => { const a = p[i], d = p[i + 1], l = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1; return [(d[0] - a[0]) / l, (d[1] - a[1]) / l]; };
  for (let i = 0; i < n; i++) {
    const a = i ? dir(i - 1) : closed ? dir(n - 2) : dir(0), d = i < n - 1 ? dir(i) : closed ? dir(0) : dir(n - 2); let mx = -(a[1] + d[1]), my = a[0] + d[0]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const w = r / Math.max(0.5, mx * -a[1] + my * a[0]);
    b.vert(s, p[i][0] + mx * w, p[i][1] + my * w, z, 0, 0, -1, 0, 0, S, 1); if (!slim) b.vert(s, p[i][0], p[i][1], z, 0, 0, -1, 0, 0, M, 1); b.vert(s, p[i][0] - mx * w, p[i][1] - my * w, z, 0, 0, -1, 0, 0, S, 1);
  }
  for (let i = 0; i + 1 < n; i++) for (let e = 0; e + 1 < rows; e++) { const q = from + i * rows + e; b.tri(s, q, q + rows, q + rows + 1); b.tri(s, q, q + rows + 1, q + 1); }
}
/** The face of a board with the light a sign throws on it: strong behind the word, gone at the edges. x0 > x1. back = colour of the board; soft = how far from both ends the word begins. */
export function shine(b: WorldBuilder, x0: number, x1: number, y0: number, y1: number, z: number, c: number, back: number, k = 1, soft = Math.min(0.55, (y1 - y0) * 0.7, (x0 - x1) * 0.3), soft1 = soft): void {
  const s = b['sink']('world'), n = s.n, O = mat(back, { kind: 7, glow: 0 }), I = mat(darken(c, 0.68), { kind: 7, glow: 0.56 * k }), e = (y1 - y0) * 0.36, xs = [x0, x0 - soft, x1 + soft1, x1], ys = [y0, y0 + e, y1 - e, y1];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) b.vert(s, xs[i], ys[j], z, 0, 0, -1, 0, 0, i % 3 && j % 3 ? I : O, 1);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const q = n + j * 4 + i; if ((i === 2) === (j === 2) || (i === 1 && j === 1)) { b.tri(s, q, q + 1, q + 5); b.tri(s, q, q + 5, q + 4); } else { b.tri(s, q, q + 1, q + 4); b.tri(s, q + 1, q + 5, q + 4); } }
}
/** A word of glass tubes, h high. x = middle, y = foot, z = the plane of the board it hangs on. up = one letter below the other, y = foot of the first. Returns its width. */
export function tubes(b: WorldBuilder, text: string, x: number, y: number, z: number, h: number, c: number, o: { up?: boolean; r?: number } = {}): number {
  const W = o.up ? 0 : tubeW(text) * h, r = o.r ?? Math.max(0.018, h * 0.062); let px = x + W / 2;
  b.whole(() => [...text].forEach((ch, i) => { const g = bend(ch); if (!g) { px -= (SPACE + GAPW) * h; return; } const l = o.up ? x + (g.w * h) / 2 : px, y0 = o.up ? y - i * h * 1.32 : y; px -= (g.w + GAPW) * h; for (const q of g.lines) pipe(b, q.map(([a, v]) => [l - a * h, y0 + v * h] as const), z - 0.03, r, c, h < 0.6); }));
  return W;
}

// ------------------------------------------------------------------ signs over the street
/** Words for the tall signs, all short: whoever drives has half a second. */
const TALL = ['NOODLES', 'BOWLING', 'LAUNDRY', 'KARAOKE', 'CINEMA', 'HOTEL', 'SAUNA', 'DISCO', 'ROOMS', 'SUSHI', 'PIANOS', 'DARTS', 'LATE', 'DINER', 'BINGO', 'TYRES', 'CHESS', 'WIGS'];
const PLATE = mat(0x17191b, { gloss: 0.45 }), ARM = mat(0x303335, { gloss: 0.45 });
/** An upright sign on two arms, read from both ways along the street: dark sheet, one word of tubes, a short bar of another colour at the foot. Local frame of a wall (front = -Z), x = where, y = its foot. Returns its height. */
export function mastSign(b: WorldBuilder, x: number, y: number, z: number, word: string, h: number, gas: Gas, foot: Gas): number {
  const n = word.length, w = h * 1.36, H = (n - 1) * h * 1.32 + h + h * 1.05, zc = z - 0.5 - w / 2, d = 0.09, c = GAS[gas].tube, W = w / 2;
  b.at(x, 0, zc, -Math.PI / 2, () => { b.wall(W, d, W, -d, y, y + H, PLATE); b.wall(-W, -d, -W, d, y, y + H, PLATE); for (const [Y, k] of [[y + H, 1], [y, -1]] as const) b.quad({ x: k * W, y: Y, z: -d }, { x: -k * W, y: Y, z: -d }, { x: -k * W, y: Y, z: d }, { x: k * W, y: Y, z: d }, PLATE); });
  for (const s of [1, -1]) b.at(x + s * d, 0, zc, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
    shine(b, W, -W, y, y + H, 0, c, 0x17191b, 0.8, W * 0.7); const top = y + H - h * 1.32; b.until(220, () => tubes(b, word, 0, top, 0, h, c, { up: true, r: h * 0.066 })); b.until(120, () => pipe(b, [[W * 0.62, y + h * 0.36], [-W * 0.62, y + h * 0.36]], -0.03, h * 0.06, GAS[foot].tube));
  });
  b.until(120, () => b.whole(() => { for (const k of [0.14, 0.86]) b.beam(x, y + H * k, z, x, y + H * k, zc + W, 0.08, ARM); }));
  b.lamp({ x, y: y + H * 0.4, z: zc, color: GAS[gas].lamp, intensity: 1.7, radius: 14.5, halo: 0 }); return H;
}
/** The word for a sign at this place: not one that hangs nearby. */
export const tallWord = (r: Rng, taken: readonly string[]): string => { const l = TALL.filter((w) => !taken.includes(w)); return (l.length ? l : TALL)[Math.floor(r.next() * (l.length || TALL.length))]; };

/** A word of letters lit from inside: the painted alphabet (nine triangles a letter), drawn narrower. x = middle, y = foot, z = its plane. */
const NARROW = 0.68;
export const boxW = (t: string): number => [...t].reduce((q, c) => q + (PAINTED[c]?.w ?? GAP), 0) * NARROW;
export function boxWord(b: WorldBuilder, text: string, x: number, y: number, z: number, h: number, m: Mat): void {
  const s = b['sink']('world'); let px = x + (boxW(text) * h) / 2; b.whole(() => { for (const ch of text) { const g = PAINTED[ch]; if (!g) { px -= GAP * NARROW * h; continue; } const n = s.n; for (const [u, v] of g.p) b.vert(s, px - u * h * NARROW, y + v * h, z, 0, 0, -1, 0, 0, m, 1); for (let k = 0; k < g.t.length; k += 3) b.tri(s, n + g.t[k], n + g.t[k + 1], n + g.t[k + 2]); px -= g.w * h * NARROW; } });
}

/** Outlines of flat letters from their triangles: every edge that only one triangle has, joined to rings. */
const rings = new WeakMap<object, (readonly [number, number])[][]>();
export function rimOf(g: { p: readonly (readonly [number, number])[]; t: readonly number[] }): (readonly [number, number])[][] {
  let o = rings.get(g); if (o) return o; const next = new Map<number, number>(), seen = new Set<string>(); for (let k = 0; k < g.t.length; k += 3) for (let e = 0; e < 3; e++) seen.add(`${g.t[k + e]},${g.t[k + ((e + 1) % 3)]}`);
  for (const s of seen) { const [a, c] = s.split(',').map(Number); if (!seen.has(`${c},${a}`)) next.set(a, c); } o = [];
  while (next.size) { const first = next.keys().next().value as number, l: (readonly [number, number])[] = [g.p[first]]; let a = first; for (;;) { const c = next.get(a); next.delete(a); if (c === undefined) break; l.push(g.p[c]); a = c; if (c === first) break; } if (l.length > 2) o.push(l); }
  rings.set(g, o); return o;
}
/** Moves a ring inwards (it runs with the letter on its left), so that a pipe lies on the face of the letter and not over its edge. */
export const inside = (l: readonly (readonly [number, number])[], d: number): (readonly [number, number])[] => {
  const p = l.slice(0, -1), n = p.length, o = p.map((q, i) => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], la = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, lc = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1, n1 = [-(q[1] - a[1]) / la, (q[0] - a[0]) / la], n2 = [-(c[1] - q[1]) / lc, (c[0] - q[0]) / lc]; let x = n1[0] + n2[0], y = n1[1] + n2[1]; const m = Math.hypot(x, y) || 1; x /= m; y /= m; const k = d / Math.max(0.45, x * n1[0] + y * n1[1]); return [q[0] + x * k, q[1] + y * k] as const; });
  return [...o, o[0]];
};
