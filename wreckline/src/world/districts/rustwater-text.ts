/** Lettering for the port: strokes as flat strips. Two triangles each instead of the eight of a neon tube, and there are a lot of signs here. Readable from the front only. */
import type { Mat, WorldBuilder } from '../builder';
import { GLYPHS } from './kit';
import { Look } from './looks';

/** Same arguments as Kit.letters. x is the middle, y the foot of the letters, heading the way they look. Returns the width. */
export function words(b: WorldBuilder, text: string, x: number, y: number, z: number, heading: number, h: number, m: Mat, o: { thick?: number; frame?: boolean; align?: 'c' | 'v' } = {}): number {
  const u = h / 6, adv = (ch: string) => (ch === ' ' ? 3 : ch === 'I' || ch === '1' ? 2.2 : 5.4) * u, W = [...text].reduce((s, c) => s + adv(c), 0) - 1.4 * u, t = (o.thick ?? Math.max(0.09, h * 0.045)) / 2;
  b.at(x, y, z, heading, () => {
    let px = W / 2;
    [...text].forEach((ch, i) => {
      const ox = o.align === 'v' ? 2 * u : px, oy = o.align === 'v' ? -i * h * 1.22 : 0;
      for (const g of GLYPHS[ch] ?? []) for (let k = 0; k + 1 < g.length; k++) { // seen from the front +X is on the left
        const ax = ox - g[k][0] * u, ay = oy + g[k][1] * u, cx = ox - g[k + 1][0] * u, cy = oy + g[k + 1][1] * u, l = Math.hypot(cx - ax, cy - ay) || 1, dx = ((cx - ax) / l) * t, dy = ((cy - ay) / l) * t, p = (qx: number, qy: number, e: number, s: number) => ({ x: qx + dx * e + dy * s, y: qy + dy * e - dx * s, z: 0 });
        b.quad(p(ax, ay, -0.8, 1), p(ax, ay, -0.8, -1), p(cx, cy, 0.8, -1), p(cx, cy, 0.8, 1), m);
      }
      px -= adv(ch);
    });
    if (o.frame) { b.beam(W / 2 + 0.3, -0.25, 0.25, -W / 2 - 0.3, -0.25, 0.25, 0.18, Look.metalDark); b.beam(W / 2 + 0.3, h * 0.55, 0.3, -W / 2 - 0.3, h * 0.55, 0.3, 0.14, Look.metalDark); const n = Math.max(2, Math.round(W / 4)); for (let i = 0; i <= n; i++) { const q = W / 2 - (W * i) / n; b.beam(q, -2.4, 0.4, q, h, 0.4, 0.14, Look.metalDark); b.beam(q, -2.4, 2.4, q, h * 0.6, 0.4, 0.1, Look.metalDark); } }
  });
  return W;
}
