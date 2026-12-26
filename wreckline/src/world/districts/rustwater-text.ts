/**
 * Lettering and sign boards of the port, in a real typeface: outlines from rustwater-glyphs.ts, cut into about 14 triangles a letter, readable from the front only.
 *   words()   letters alone: painted on a hull, standing on a roof
 *   board()   a printed panel with a name on it, lit from above by small lamps
 */
import { triangulate, withMat, glow, mat, type Mat, type P2, type WorldBuilder } from '../builder';
import { Look } from './looks';
import { OUTLINES } from './rustwater-glyphs';

interface Glyph { w: number; p: P2[]; t: number[][] }
const cut = new Map<string, Glyph | null>();
/** One letter, capital height 1, reading from left to right along +x. */
function glyph(ch: string): Glyph | null {
  let g = cut.get(ch); if (g !== undefined) return g; const s = OUTLINES[ch]; if (!s) { cut.set(ch, null); return null; }
  const [w, lines] = s.split('|'), C = lines.split(';').map((l) => l.split(' ').map((q): P2 => { const [x, y] = q.split(',').map(Number); return [x / 100, y / 100]; })), p = C.flat();
  // a hole belongs to the outline before it: "!" and "%" have two outlines and no hole
  const area = (c: P2[]) => c.reduce((a, q, i) => { const r = c[(i + 1) % c.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0), sg = Math.sign(area(C[0])), t: number[][] = []; let base = 0;
  for (let i = 0; i < C.length;) { let j = i + 1; while (j < C.length && Math.sign(area(C[j])) !== sg) j++; const holes = C.slice(i + 1, j); for (const f of triangulate(C[i], holes.length ? holes : undefined)) t.push(f.map((k) => k + base)); base += C.slice(i, j).reduce((n, c) => n + c.length, 0); i = j; }
  g = { w: +w / 100, p, t: t.map(([a, b, c]) => ((p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]) > 0 ? [a, b, c] : [a, c, b])) }; cut.set(ch, g); return g;
}
/** How wide a text is at height h. */
export const wide = (text: string, h: number, wideness = 1): number => [...text].reduce((s, c) => s + (c === ' ' ? 0.3 : (glyph(c)?.w ?? 0.5)), 0) * h * wideness;

/** x is the middle, y the foot of the letters, heading the way they look. Returns the width. stretch = wider than drawn. */
export function words(b: WorldBuilder, text: string, x: number, y: number, z: number, heading: number, h: number, m: Mat, o: { frame?: boolean; align?: 'c' | 'v'; stretch?: number } = {}): number {
  const k = o.stretch ?? 1.12, W = o.align === 'v' ? 0.7 * h * k : wide(text, h, k);
  b.at(x, y, z, heading, () => {
    let px = W / 2; const s = b['sink'](m.variant); // seen from the front +X is on the left
    const letters = (): void => [...text].forEach((ch, i) => {
      const g = glyph(ch), oy = o.align === 'v' ? -i * h * 1.16 : 0; if (!g) { px -= 0.3 * h * k; return; } const ox = o.align === 'v' ? (g.w * h * k) / 2 : px, base = s.n;
      for (const [u, v] of g.p) b.vert(s, ox - u * h * k, oy + v * h, 0, 0, 0, -1, u, v, m, 1); for (const [a, c, e] of g.t) b.tri(s, base + a, base + c, base + e); px -= g.w * h * k;
    });
    if (h >= 2) b.whole(letters, m.variant); else b.until(h < 0.9 ? 120 : 220, () => b.whole(letters, m.variant)); // three pixels high from there on
    if (o.frame) scaffold(b, W, o.align === 'v' ? 0 : h);
  });
  return W;
}
/** The steelwork behind letters that stand on a roof. */
function scaffold(b: WorldBuilder, W: number, h: number): void {
  for (const y of [0.18, 0.82]) b.beam(W / 2 + 0.2, h * y, 0.12, -W / 2 - 0.2, h * y, 0.12, 0.1, Look.metalDark); const n = Math.max(1, Math.round(W / 3.4));
  for (let i = 0; i <= n; i++) { const q = W / 2 - (W * i) / n; b.beam(q, -1.2, 0.2, q, h * 0.95, 0.2, 0.1, Look.metalDark); b.beam(q, -1.2, 1.7, q, h * 0.8, 0.22, 0.08, Look.metalDark); }
}

/** Colours a sign maker has on the shelf: [panel, letters]. The letters shine a little, as reflecting film does under a lamp. */
export const SIGN = {
  navy: [mat(0x1d3146, { layer: 35, m: 4, col2: 0x101b27, gloss: 0.45 }), glow(0xe6e8e6, 0.17)],
  slate: [mat(0x34393d, { layer: 35, m: 4, col2: 0x1b1d1f, gloss: 0.4 }), glow(0xe8e4d8, 0.17)],
  white: [mat(0xc9ccc8, { layer: 35, m: 4, col2: 0x6d7072, gloss: 0.45 }), mat(0x1b1f24, { gloss: 0.4 })],
  green: [mat(0x24463a, { layer: 35, m: 4, col2: 0x12251e, gloss: 0.4 }), glow(0xe6ebe2, 0.17)],
  red: [mat(0x6e2620, { layer: 35, m: 4, col2: 0x35120f, gloss: 0.4 }), glow(0xf0e6dc, 0.17)],
  /** A black board with amber diodes. */ led: [mat(0x0c0d0e, { gloss: 0.35 }), glow(0xffae3a, 0.42)],
} as const satisfies Record<string, readonly [Mat, Mat]>;
export type SignStyle = keyof typeof SIGN;
/** Paint straight on steel or plaster: nearly white, dull. */
export const PAINTED = mat(0xc6c4ba, { gloss: 0.12 }), PAINTED_LIT = glow(0xd8d6cc, 0.1);
const LENS = glow(0xfff0d8, 0.55);
/** A sign on a panel. Local place as words(); y = foot of the panel. Returns width and height. both = the same on the back. lamps = small swan-neck lamps over it. */
export function board(b: WorldBuilder, text: string, x: number, y: number, z: number, heading: number, h: number, style: SignStyle, o: { both?: boolean; lamps?: number; min?: number; deep?: number; stretch?: number } = {}): [number, number] {
  const [panel, ink] = SIGN[style], w = Math.max(o.min ?? 0, wide(text, h, o.stretch ?? 1.12) + h * 0.9), H = h * 1.62, d = o.deep ?? 0.16;
  b.at(x, y, z, heading, () => {
    b.box(0, 0, 0, w, H, d, panel, { bottom: true, skipBack: !o.both }); for (const s of o.both ? [0, Math.PI] : [0]) b.at(0, 0, 0, s, () => { words(b, text, 0, H * 0.19, -d / 2 - 0.02, 0, h, ink, { stretch: o.stretch }); if (style !== 'led') b.det(() => { const X = w / 2 - h * 0.12, e = -d / 2 - 0.012, t = h * 0.045; for (const q of [h * 0.12, H - h * 0.12 - t]) b.wall(X, e, -X, e, q, q + t, ink); }); });
    const n = o.lamps ?? 0; for (const s of o.both ? [-1, 1] : [-1]) for (let i = 0; i < n; i++) { const X = ((i + 0.5) / n - 0.5) * w, Z = s * (d / 2 + 0.75); b.det(() => { const y = H + 0.34, z0 = s * (d / 2); b.quad({ x: X - 0.025, y: H, z: z0 }, { x: X + 0.025, y: H, z: z0 }, { x: X + 0.025, y, z: Z }, { x: X - 0.025, y, z: Z }, Look.metalDark); b.quad({ x: X + 0.025, y: H, z: z0 }, { x: X - 0.025, y: H, z: z0 }, { x: X - 0.025, y, z: Z }, { x: X + 0.025, y, z: Z }, Look.metalDark); b.box(X, H + 0.22, Z, 0.34, 0.12, 0.2, Look.metalDark, { skipTop: true }); b.quad({ x: X - 0.15, y: H + 0.215, z: Z - 0.08 }, { x: X + 0.15, y: H + 0.215, z: Z - 0.08 }, { x: X + 0.15, y: H + 0.215, z: Z + 0.08 }, { x: X - 0.15, y: H + 0.215, z: Z + 0.08 }, LENS); }); }
  });
  return [w, H];
}
/** The panel colours again for steel that carries letters without a board of its own. */
export const onSteel = (m: Mat): Mat => withMat(m, { gloss: 0.3 });
