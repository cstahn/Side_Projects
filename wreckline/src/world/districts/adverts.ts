/**
 * ADVERTS: what the big boards show. Eight photographs from the picture atlas (Pics.billboards) and the ones below, drawn out of flat shapes and
 * real letters: sharp from any distance, no texture. Every brand and every joke is ours.
 *
 *   const a = advertFor(b, x, z, wish)              // the picture somebody asked for, or another one: never the same twice within 400 m
 *   showAdvert(b, a, w, h, z, power)                // frame: x 0 = middle, y 0 = foot, front = -Z. z = plane of the picture
 *
 * A drawing measures 200 x 100: u runs from the viewer's left to right, v up. What is drawn later lies on top. Where shapes of different colours
 * overlap, the later one is moved 5 cm forward by itself: on one plane, or with less between them, they would flicker in the distance.
 */
import { mat, triangulate, type Mat, type P2, type PropPlacement, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { BOARDS, TRAILS } from '../propdefs-boards';
import { GAP, LETTER, PAINTED } from './glasshouse-letters';
import { Pics, type AtlasRect } from './looks';

/** A white spot of the atlas (the paper of NOPE.): any colour can be printed on it, and it shines like the photographs do. */
const PAPER_U = 488.5 / 512, PAPER_V = 1 - 306.5 / 512, PAPER_C = [236.1, 233.8, 229.6];
const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const onPaper = (c: number): number => { const f = (s: number, i: number): number => Math.round(Math.min(1, srgb(lin(((c >> s) & 255) / 255) / lin(PAPER_C[i] / 255))) * 255) << s; return f(16, 0) | f(8, 1) | f(0, 2); };
const STEP = 0.05, TAU = Math.PI * 2;
/** A piece of an atlas picture, in its own pixels: x to the right, y DOWN, each picture 256 x 128. */
const crop = (i: number, x0: number, y0: number, x1: number, y1: number): AtlasRect => { const r = Pics.billboards[i], X = (x: number): number => r[0] + ((r[2] - r[0]) * x) / 256, Y = (y: number): number => r[3] - ((r[3] - r[1]) * y) / 128; return [X(x0), Y(y1), X(x1), Y(y0)]; };

class Print {
  private inks = new Map<number, Mat>(); private laid: { u0: number; v0: number; u1: number; v1: number; c: number; k: number }[] = [];
  constructor(readonly b: WorldBuilder, readonly w: number, readonly h: number, readonly z: number, readonly power: number) {}
  /** On which layer something in this box has to lie: one above the highest thing of another colour under it. */
  private over(u0: number, v0: number, u1: number, v1: number, c: number): number { let k = 0; for (const q of this.laid) if (q.c !== c && q.u0 < u1 - 0.05 && q.u1 > u0 + 0.05 && q.v0 < v1 - 0.05 && q.v1 > v0 + 0.05) k = Math.max(k, q.k + 1); this.laid.push({ u0, v0, u1, v1, c, k }); return this.z - k * STEP; }
  private ink(c: number): Mat { let m = this.inks.get(c); if (!m) this.inks.set(c, (m = mat(onPaper(c), { layer: 24, m: 1, kind: 10, glow: this.power }))); return m; }
  private put(p: readonly P2[], tris: readonly (readonly number[])[], c: number): void {
    const b = this.b, m = this.ink(c), s = b['sink'](m.variant), n = s.n, X = this.w / 200, Y = this.h / 100, U = p.map((q) => q[0]), V = p.map((q) => q[1]), z = this.over(Math.min(...U), Math.min(...V), Math.max(...U), Math.max(...V), c); for (const [u, v] of p) b.vert(s, this.w / 2 - u * X, v * Y, z, 0, 0, -1, PAPER_U, PAPER_V, m, 1);
    for (const [i, j, k] of tris) { const A = p[i], B = p[j], C = p[k]; (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0 ? b.tri(s, n + i, n + j, n + k) : b.tri(s, n + i, n + k, n + j); }
  }
  /** Any outline without holes. */
  shape(p: readonly P2[], c: number): this { this.put(p, triangulate(p.map(([u, v]) => [u, -v] as P2)), c); return this; }
  rect(u0: number, v0: number, u1: number, v1: number, c: number): this { this.put([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [[0, 1, 2], [0, 2, 3]], c); return this; }
  bar(u0: number, v0: number, u1: number, v1: number, t: number, c: number): this { const l = Math.hypot(u1 - u0, v1 - v0) || 1, x = (-(v1 - v0) / l) * (t / 2), y = ((u1 - u0) / l) * (t / 2); this.put([[u0 - x, v0 - y], [u1 - x, v1 - y], [u1 + x, v1 + y], [u0 + x, v0 + y]], [[0, 1, 2], [0, 2, 3]], c); return this; }
  /** Round slice between two angles (0 = right, counter-clockwise). */
  pie(u: number, v: number, r: number, c: number, a0 = 0, a1 = TAU, ry = r): this { const n = Math.max(3, Math.round((a1 - a0) / (r > 14 ? 0.26 : 0.42))), p: P2[] = [[u, v]], t: number[][] = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; p.push([u + Math.cos(a) * r, v + Math.sin(a) * ry]); if (i) t.push([0, i, i + 1]); } this.put(p, t, c); return this; }
  ring(u: number, v: number, r: number, t: number, c: number, a0 = 0, a1 = TAU): this { const n = Math.max(4, Math.round((a1 - a0) / 0.3)), p: P2[] = [], q: number[][] = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, x = Math.cos(a), y = Math.sin(a); p.push([u + x * r, v + y * r], [u + x * (r - t), v + y * (r - t)]); if (i) q.push([i * 2 - 2, i * 2, i * 2 - 1], [i * 2 - 1, i * 2, i * 2 + 1]); } this.put(p, q, c); return this; }
  round(u0: number, v0: number, u1: number, v1: number, r: number, c: number): this { const p: P2[] = []; for (const [x, y, a] of [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 1], [u0 + r, v0 + r, 2], [u1 - r, v0 + r, 3]] as const) for (let i = 0; i <= 3; i++) { const t = ((a + i / 3) * Math.PI) / 2; p.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } this.put(p, p.slice(2).map((_, i) => [0, i + 1, i + 2]), c); return this; }
  /** Words, foot of the capitals at v, h high, at most `max` wide. at: l, c or r = what u means. */
  say(t: string, u: number, v: number, h: number, c: number, at: 'l' | 'c' | 'r' = 'l', max = 172): this {
    const T = h < 22 ? PAINTED : LETTER, X = 200 / this.w, Y = 100 / this.h, W = [...t].reduce((s, q) => s + (T[q]?.w ?? GAP), 0); let k = (h / Y) * X; if (W * k > max) { h *= max / (W * k); k = max / W; } let x = at === 'l' ? u : at === 'c' ? u - (W * k) / 2 : u - W * k;
    this.b.whole(() => { for (const q of t) { const g = T[q]; if (g) { const p = g.p.map(([a, e]) => [x + a * k, v + e * h] as P2), I: number[][] = []; for (let i = 0; i < g.t.length; i += 3) I.push([g.t[i], g.t[i + 1], g.t[i + 2]]); this.put(p, I, c); } x += (g?.w ?? GAP) * k; } }); return this;
  }
  /** Something that only people nearby can read. */
  small(...a: Parameters<Print['say']>): this { this.b.until(120, () => void this.say(...a)); return this; }
  photo(u0: number, v0: number, u1: number, v1: number, r: AtlasRect): this { const X = this.w / 200, Y = this.h / 100, z = this.over(u0, v0, u1, v1, -1); this.b.sign(this.w / 2 - u0 * X, z, this.w / 2 - u1 * X, z, v0 * Y, v1 * Y, mat(0xffffff, { layer: 24, m: 1, kind: 10, glow: this.power }), r); return this; }
}

// ------------------------------------------------------------------ the campaigns
const INK = 0x16181b, PAPER = 0xefece4, WHITE = 0xffffff;
const DRAWN: readonly ((p: Print) => void)[] = [
  // the optician
  (p) => { p.rect(0, 0, 200, 100, PAPER).rect(134, 0, 200, 100, 0x1f6f66).say('E', 67, 62, 30, INK, 'c').say('F  Y', 67, 45, 12, INK, 'c').say('R E A D', 67, 33, 8, INK, 'c').small('T H I S,  S L O W', 67, 23.5, 5.2, INK, 'c').small('DOWN AND LOOK AT THE ROAD', 67, 16.5, 3, INK, 'c').say('BLINK', 167, 52, 15, WHITE, 'c', 54).small('EYE TESTS', 167, 40, 7, 0xbfe3dc, 'c', 54); },
  // furniture
  (p) => { p.rect(0, 0, 200, 100, 0xd9a441).round(104, 20, 186, 48, 7, 0x7d2f2a).round(112, 34, 178, 68, 7, 0x93403a).rect(111, 13, 115, 20, INK).rect(175, 13, 179, 20, INK).round(98, 20, 114, 54, 6, 0x6b2622).round(176, 20, 192, 54, 6, 0x6b2622).round(115, 31, 144, 44, 5, 0xa84b43).round(146, 31, 175, 44, 5, 0xa84b43).say('SIT.', 13, 59, 25, INK, 'l', 58).say('STAY.', 13, 32, 25, INK, 'l', 80).small('MILDLY SOFAS', 13, 14, 7.5, 0x4a3510); },
  // rubber ducks
  (p) => { p.rect(0, 0, 200, 100, 0x2b86a8).pie(156, 0, 60, 0x246f8c, 0, Math.PI, 26).pie(150, 32, 30, 0xf3c22b, Math.PI, TAU, 20).shape([[120, 32], [180, 32], [190, 50], [176, 42], [150, 44]], 0xf3c22b).pie(140, 58, 17, 0xf6cc3e).shape([[126, 62], [126, 52], [113, 54], [111, 58], [115, 61]], 0xe8662a).pie(135, 63, 2.8, INK).shape([[150, 40], [172, 38], [166, 26], [152, 24], [145, 32]], 0xdda91e).say('SERIOUS', 13, 62, 17, WHITE, 'l', 92).say('DUCKS', 13, 38, 17, WHITE, 'l', 92).small('QUACKSON & DAUGHTER', 13, 14, 6.5, 0xcfeaf2, 'l', 92); },
  // clocks
  (p) => { p.rect(0, 0, 200, 100, 0xe6e3dc).pie(152, 50, 38, INK).pie(152, 50, 34, WHITE); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.bar(152 + Math.cos(a) * 27, 50 + Math.sin(a) * 27, 152 + Math.cos(a) * 32, 50 + Math.sin(a) * 32, i % 3 ? 1.4 : 3, INK); } p.bar(152, 50, 152, 73, 3.4, INK).bar(152, 50, 140, 64, 3.4, INK).bar(152, 40, 160, 76, 1.2, 0xd0342c).say('YOU', 13, 65, 20, INK).say('ARE LATE', 13, 38, 20, INK, 'l', 92).small('PANIC WATCHES', 13, 14, 7.5, 0xb02a24); },
  // airline
  (p) => { p.rect(0, 0, 200, 100, 0x173a63).rect(0, 0, 200, 9, 0xf0a13a).shape([[104, 44], [192, 84], [140, 34], [134, 16], [126, 36]], WHITE).shape([[126, 36], [192, 84], [134, 16]], 0xb9c7d6).say('WINGIT AIR', 13, 68, 16, WHITE, 'l', 104).small('WE ARE FAIRLY SURE', 13, 48, 7.6, 0xf0c27a, 'l', 90).small('NOW WITH BOTH ENGINES', 13, 20, 5.6, 0xa9bdd3, 'l', 90); },
  // glue
  (p) => { p.rect(0, 0, 200, 100, 0xd8432f).shape([[0, 100], [0, 84], [18, 78], [22, 60], [30, 58], [34, 80], [70, 84], [76, 72], [84, 72], [88, 86], [126, 82], [130, 46], [140, 44], [146, 84], [170, 82], [176, 66], [184, 66], [188, 84], [200, 82], [200, 100]], 0xf6f2e8).say('GLOOP', 100, 87.5, 9.5, 0xd8432f, 'c').say('STILL HOLDING', 13, 34, 16, WHITE, 'l', 112).say('THIS SIGN', 13, 13, 16, WHITE, 'l', 112).small('THE STRONG ONE', 188, 13, 6, 0xffd9cf, 'r', 56); },
  // toast
  (p) => { p.rect(0, 0, 200, 100, 0x5a8f7b).round(122, 12, 184, 70, 6, 0x8a5426).round(116, 52, 190, 88, 16, 0x8a5426).round(127, 17, 179, 66, 5, 0xe2b26a).round(121, 56, 185, 83, 13, 0xe2b26a).round(140, 38, 160, 56, 3, 0xf8e27e).say('BREAD,', 13, 64, 20, 0xfff4dd, 'l', 96).say('BUT HOT', 13, 37, 20, 0xfff4dd, 'l', 96).small('CRUMBWELL TOASTERS', 13, 14, 7, 0xd5ecdf, 'l', 96); },
  // telephone
  (p) => { p.rect(0, 0, 200, 100, 0xf4f4f2).round(146, 6, 188, 94, 7, INK).round(149, 9, 185, 91, 5, 0x3f6fd1).pie(167, 30, 18, 0x6f97e6, 0, Math.PI, 26).say('9', 167, 52, 24, WHITE, 'c').say('EVEN FLATTER', 13, 54, 15, INK, 'l', 122).small('SLABPHONE 9', 13, 36, 9, 0x5b6067, 'l', 120).small('BATTERY LASTS UNTIL LUNCH', 13, 13, 5.4, 0x8a9097, 'l', 120); },
  // moving company
  (p) => { p.rect(0, 0, 200, 100, 0xf0b429).rect(112, 24, 164, 66, WHITE).shape([[166, 24], [190, 24], [190, 42], [182, 56], [166, 56]], 0x2b3a4a).rect(108, 20, 192, 24, INK).pie(126, 20, 8, INK).pie(178, 20, 8, INK).shape([[170, 43], [186, 43], [180, 53], [170, 53]], 0xa9c6d8).pie(126, 20, 3.4, 0xc9ccd0).pie(178, 20, 3.4, 0xc9ccd0).say('MAYBE', 138, 41, 11, 0x2b3a4a, 'c', 44).say('WE GET', 13, 65, 19, INK, 'l', 88).say('THERE', 13, 40, 19, INK, 'l', 88).small('MAYBE MOVERS. MOSTLY ON TIME', 13, 13, 5.6, INK, 'l', 88); },
  // lawyers
  (p) => { p.rect(0, 0, 200, 100, 0x3a2430).rect(0, 0, 6, 100, 0xc9a24a).say('SUE, SUE', 18, 60, 19, PAPER, 'l', 112).say('& SUE', 18, 34, 19, PAPER, 'l', 112).small('LAWYERS. ALL CALLED SUE', 18, 14, 7, 0xc9a24a, 'l', 112).ring(168, 34, 22, 3.4, 0xc9a24a, 0.3, Math.PI - 0.3).bar(168, 14, 168, 60, 3, 0xc9a24a).bar(146, 56, 190, 56, 3, 0xc9a24a).pie(147, 38, 9, 0xc9a24a, Math.PI, TAU).pie(189, 38, 9, 0xc9a24a, Math.PI, TAU).bar(147, 38, 147, 56, 1, 0xc9a24a).bar(189, 38, 189, 56, 1, 0xc9a24a); },
  // socks
  (p) => { p.rect(0, 0, 200, 100, 0xe98d74).shape([[134, 92], [160, 92], [160, 46], [184, 28], [186, 14], [176, 8], [160, 12], [134, 34]], 0x22405e).rect(134, 82, 160, 92, WHITE).rect(134, 68, 160, 74, 0xf3c22b).rect(134, 54, 160, 60, 0xf3c22b).shape([[172, 37], [184, 28], [186, 14], [176, 8], [168, 10]], WHITE).say('SOLD', 13, 64, 21, 0x22303f).say('SINGLY', 13, 36, 21, 0x22303f, 'l', 100).small('THE ODD SOCK COMPANY', 13, 14, 6.6, 0x22303f, 'l', 104); },
  // for rent
  (p) => { p.rect(0, 0, 200, 100, WHITE).say('YOUR AD HERE', 100, 50, 24, INK, 'c', 176).say('PLEASE', 100, 25, 13, 0xd0342c, 'c').small('CALL ANY NUMBER', 100, 11, 6, 0x7c8288, 'c').bar(12, 6, 188, 6, 0.8, 0xb9bdc0).bar(12, 94, 188, 94, 0.8, 0xb9bdc0); },
  // road safety, in its way
  (p) => { p.rect(0, 0, 200, 100, 0x0f5c4a).say('STOP READING', 13, 56, 24, WHITE, 'l', 174).say('THIS SIGN', 13, 26, 21, 0xffd84a, 'l', 174).small('SPLINTER BAY ROAD SAFETY', 13, 11, 6, 0xa9d6c8); },
  // pizza
  (p) => { p.rect(0, 0, 200, 100, 0x23272b).pie(150, 50, 43, 0xc98a3c, 0.62, TAU).pie(150, 50, 38, 0xe9b64c, 0.62, TAU); for (const [x, y] of [[140, 68], [128, 50], [146, 34], [166, 30], [122, 34], [156, 76], [134, 20]] as const) p.pie(x, y, 5.6, 0xb93426); p.say('TAKE THE', 13, 67, 13, PAPER, 'l', 86).say('3RD EXIT', 13, 45, 17, 0xe9b64c, 'l', 86).small('ROUNDABOUT PIZZA', 13, 14, 7, PAPER, 'l', 86); },
  // soap
  (p) => { p.rect(0, 0, 200, 100, 0xa7d3e6).round(116, 22, 186, 60, 14, 0xf2efe9).round(122, 27, 180, 55, 10, 0xe3ddd2).pie(126, 74, 8, 0xd6eef8).pie(150, 80, 12, 0xd6eef8).pie(176, 72, 6, 0xd6eef8).pie(108, 60, 5, 0xd6eef8).say('WHIFF', 151, 36, 12, 0x3c7c99, 'c').say('TODAY', 13, 63, 20, 0x17465c, 'l', 84).say('IS THE DAY', 13, 40, 14, 0x17465c, 'l', 84).small('WHIFF SOAP. YOU KNOW WHY', 13, 14, 5.6, 0x17465c, 'l', 84); },
  // bridge for sale
  (p) => { p.rect(0, 0, 200, 100, 0xf2d9b0).rect(0, 0, 200, 22, 0x5a93a8).rect(96, 30, 136, 35, INK).rect(156, 30, 200, 35, INK).rect(108, 12, 113, 78, INK).rect(180, 12, 185, 78, INK).bar(110, 78, 96, 44, 1.4, INK).bar(110, 78, 134, 35, 1.4, INK).bar(182, 78, 158, 35, 1.4, INK).bar(182, 78, 200, 46, 1.4, INK).shape([[136, 35], [136, 30], [139, 31], [138, 33], [141, 35]], INK).say('BRIDGE', 13, 68, 17, INK, 'l', 76).say('FOR SALE', 13, 45, 17, INK, 'l', 76).small('GOOD VIEWS. SMALL GAP.', 13, 28, 6, INK, 'l', 76).small('BUMPLEY ESTATES', 13, 8, 6, WHITE, 'l', 80); },
  // gym
  (p) => { p.rect(0, 0, 200, 100, 0xf0572c).rect(98, 44, 190, 50, INK).round(106, 22, 116, 72, 3, INK).round(118, 30, 126, 64, 3, INK).round(162, 30, 170, 64, 3, INK).round(172, 22, 182, 72, 3, INK).say('START', 13, 64, 20, WHITE, 'l', 80).say('MONDAY', 13, 38, 20, WHITE, 'l', 80).small('LATER GYM. NO RUSH.', 13, 14, 6.6, INK, 'l', 84); },
  // hotel, on the sunset photograph
  (p) => { p.photo(0, 0, 200, 100, crop(7, 10, 40, 246, 101)).say('CLOUD 8', 13, 62, 26, WHITE).say('HOTELS', 13, 7, 9, WHITE).small('NEARLY PERFECT', 187, 7, 7, WHITE, 'r'); },
  // the museum, with the ball
  (p) => { p.rect(0, 0, 200, 100, 0x202427).photo(116, 0, 200, 100, crop(0, 136, 0, 246, 128)).say('MUSEUM', 13, 66, 16, WHITE, 'l', 94).say('OF DENTS', 13, 45, 16, WHITE, 'l', 94).small('PLEASE TOUCH EVERYTHING', 13, 14, 5.8, 0xe8a24a, 'l', 94); },
  // welding, with the sparks
  (p) => { p.rect(0, 0, 200, 100, 0x0b0c0e).photo(104, 0, 200, 88, crop(1, 156, 66, 252, 127)).say('WELD', 13, 60, 25, 0xffb84a, 'l', 92).say('DONE.', 13, 31, 25, 0xffb84a, 'l', 92).small('RIVETING METALWORK', 13, 13, 6, 0xb9bdc3, 'l', 84); },
  // leftovers, with the noodles
  (p) => { p.rect(0, 0, 200, 100, 0xf4e6cf).photo(0, 0, 86, 100, crop(3, 2, 2, 104, 80)).say('FINISH', 98, 63, 18, 0x9a2d18, 'l', 92).say('YOUR BOWL', 98, 40, 16, 0x9a2d18, 'l', 92).small('SLURP STATION. WE ARE WATCHING', 98, 14, 5, 0x5c3a28, 'l', 92); },
  // mattresses
  (p) => { p.rect(0, 0, 200, 100, 0x26305c).pie(168, 72, 17, 0xf4e7b4).pie(176, 77, 15, 0x26305c).round(104, 18, 190, 36, 6, WHITE).round(108, 34, 134, 45, 5, 0xc9d3ee).rect(104, 10, 108, 28, 0xc9d3ee).rect(186, 10, 190, 28, 0xc9d3ee).say('CRASH', 13, 64, 21, WHITE, 'l', 88).say('HERE', 13, 36, 21, WHITE, 'l', 88).small('SNORELY MATTRESSES', 13, 14, 6.6, 0xaebbe6, 'l', 84); },
  // paint
  (p) => { const C = [0xd9ccb4, 0xd3c5ab, 0xcebfa3, 0xc8b89a, 0xc2b192, 0xbcaa8a]; C.forEach((c, i) => p.rect(80 + i * 20, 0, 100 + i * 20, 100, c)); p.rect(0, 0, 80, 100, 0xf3efe6).say('BEIGE', 12, 60, 17, 0x55493a, 'l', 60).say('AGAIN', 12, 38, 17, 0x55493a, 'l', 60).small('BEIGELY PAINTS', 12, 14, 6, 0x7b6d59, 'l', 60).small('SIX NEW COLOURS', 188, 10, 5, 0x55493a, 'r'); },
  // telephone company
  (p) => { p.rect(0, 0, 200, 100, 0x6d3fa0); for (let i = 0; i < 9; i++) { const h = [14, 30, 52, 38, 66, 44, 24, 48, 18][i]; p.round(118 + i * 8, 50 - h / 2, 123 + i * 8, 50 + h / 2, 2.4, i % 2 ? 0xffc24a : 0xf08ac0); } p.say('PLEASE', 13, 63, 19, WHITE, 'l', 92).say('HOLD', 13, 37, 19, WHITE, 'l', 92).small('HOLD MUSIC FESTIVAL. 9 HOURS', 13, 13, 5.6, 0xe5cff5, 'l', 92); },
  // dentist
  (p) => { p.rect(0, 0, 200, 100, 0xf5f8f8).shape([[128, 78], [142, 86], [154, 81], [166, 86], [180, 78], [184, 60], [178, 42], [172, 16], [164, 14], [160, 36], [154, 42], [148, 36], [144, 14], [136, 16], [130, 42], [124, 60]], 0x35b3b0).shape([[134, 72], [142, 78], [146, 74], [138, 66], [136, 54], [131, 60]], 0x9fe0dd).say('OPEN WIDE', 13, 58, 18, 0x18494f, 'l', 102).small('SO DO THE DOORS', 13, 41, 8, 0x18494f, 'l', 102).small('MOLAR & MOLAR, DENTISTS', 13, 14, 6, 0x35807f, 'l', 102); },
  // umbrellas
  (p) => { p.rect(0, 0, 200, 100, 0x5c6b78).pie(152, 46, 38, 0xe7b93a, 0, Math.PI).bar(152, 12, 152, 90, 2.4, INK).ring(146, 14, 7.2, 2.4, INK, Math.PI, TAU).pie(152, 46, 13, 0xc99a24, 0, Math.PI, 38).say('IT WILL', 13, 65, 18, WHITE, 'l', 92).say('RAIN', 13, 40, 18, WHITE, 'l', 92).small('GLOOMSBY UMBRELLAS', 13, 14, 6.6, 0xe7d9a8, 'l', 92); },
];
/** How many different ones there are. */
export const ADVERTS = Pics.billboards.length + DRAWN.length;

// ------------------------------------------------------------------ which one goes where
/** No advert twice within this many metres. */
export const APART = 400;
const hung = new WeakMap<WorldBuilder, { x: number; z: number; ad: number }[]>();
/** All boards of a map, for tests. */
export const advertsOf = (b: WorldBuilder): readonly { x: number; z: number; ad: number }[] => hung.get(b) ?? [];
/** Number of an advert for a board at this place of the map (world metres): the wished photograph if nobody near has it, otherwise the next one that is free here, otherwise the one that is furthest away. */
export function advertFor(b: WorldBuilder, x: number, z: number, wish: AtlasRect | number): number {
  let list = hung.get(b); if (!list) hung.set(b, (list = [])); const w = typeof wish === 'number' ? wish : Math.max(0, Pics.billboards.indexOf(wish)), near = new Float64Array(ADVERTS).fill(1e9); for (const q of list) near[q.ad] = Math.min(near[q.ad], Math.hypot(q.x - x, q.z - z));
  let ad = w; if (near[w] < APART) { // the photographs first (they look best and cost nothing), then the drawn ones, each time beginning somewhere else
    const s = Math.abs(Math.round(x * 3.1 + z * 7.7)), F = Pics.billboards.length, D = DRAWN.length; ad = -1; for (let i = 0; i < ADVERTS && ad < 0; i++) { const k = i < F ? (s + i * 3) % F : F + ((s + i * 5) % D); if (near[k] >= APART) ad = k; }
    if (ad < 0) { ad = 0; for (let k = 1; k < ADVERTS; k++) if (near[k] > near[ad]) ad = k; }
  }
  list.push({ x, z, ad }); return ad;
}
export function showAdvert(b: WorldBuilder, ad: number, w: number, h: number, z: number, power: number): void {
  if (ad < Pics.billboards.length) { b.sign(w / 2, z, -w / 2, z, 0, h, mat(0xffffff, { layer: 24, m: 1, kind: 10, glow: power }), Pics.billboards[ad]); return; }
  const p = new Print(b, w, h, z, power); b.whole(() => DRAWN[ad - Pics.billboards.length](p));
}

// ------------------------------------------------------------------ the small ones that break
/** Beside a paved road and in the port stands steel with a photograph, out on the tracks and on the beach planks with paint. */
const outside = (b: WorldBuilder, g: LaneGraph, p: PropPlacement): boolean => { const T = b.terrain, s = T?.surfaceAt(p.x, p.z); return !!T && (s === 'dirt' || s === 'sand' || s === 'grass') && Math.abs(p.y - T.groundY(p.x, p.z)) < 0.3 && !g.nearestLane({ x: p.x, y: p.y, z: p.z }, 24, undefined, true); };
/** Three adverts in a row along the beach promenade are two too many (candy-beach.ts puts them up; there is nothing to find behind them). */
const SPARE: readonly (readonly [number, number])[] = [[300, 770], [420, 769]];
/**
 * Gives every breakable board of the finished map its own picture: no two of the same within APART metres, and none like the photograph of a big board nearby. Each in turn takes the picture whose next
 * copy is furthest away, until nobody wants to change any more; that from several beginnings, and the best of them counts. Only the type changes: place, size, weight and points stay.
 * Returns the smallest distance between two of a kind.
 */
export function hangBoards(b: WorldBuilder, g: LaneGraph): number {
  for (let i = b.props.length - 1; i >= 0; i--) { const p = b.props[i]; if (p.type !== 'billboard_small' || !SPARE.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 1)) continue; for (const l of p.lights ?? []) { const k = b.lamps.indexOf(l); if (k >= 0) b.lamps.splice(k, 1); } b.props.splice(i, 1); }
  const all = b.props.filter((p) => p.type === 'billboard_small'), big = advertsOf(b).filter((q) => q.ad < Pics.billboards.length); let least = Infinity;
  for (const wood of [false, true]) {
    const list = all.filter((p) => outside(b, g, p) === wood), kinds: readonly (readonly [string, number])[] = wood ? TRAILS.map((t) => [t, -1] as const) : BOARDS, n = list.length, K = kinds.length; if (!n) continue;
    // how far every two are apart, and how far each is from the next big board with each of the pictures
    const D = list.map((p) => list.map((q) => Math.hypot(q.x - p.x, q.z - p.z))), F = list.map((p) => kinds.map(([, ad]) => big.reduce((d, q) => (q.ad === ad ? Math.min(d, Math.hypot(q.x - p.x, q.z - p.z) * 1.5 /* high on a wall and three times as big: less of a twin */) : d), 1e6)));
    let best: number[] = [], score = -Infinity; for (let go = 0; go < 240; go++) {
      const pick = list.map((_, i) => (i * (3 + go * 2) + go + ((i * i * go) >> 2)) % K), room = (i: number, k: number): number => { let d = F[i][k]; for (let j = 0; j < n; j++) if (j !== i && pick[j] === k && D[i][j] < d) d = D[i][j]; return d; };
      for (let turn = 0, moved = true; turn < 30 && moved; turn++) { moved = false; for (let i = 0; i < n; i++) { let at = pick[i], d = room(i, at); for (let k = 0; k < K; k++) { const e = room(i, k); if (e > d + 1) { d = e; at = k; } } if (at !== pick[i]) { pick[i] = at; moved = true; } } }
      let min = 1e6, sum = 0; for (let i = 0; i < n; i++) { const d = room(i, pick[i]); min = Math.min(min, d); sum += Math.min(d, APART); } let twins = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (pick[i] === pick[j] && D[i][j] < APART) twins++; const v = sum / n + Math.min(min, APART) - twins * 1000; if (v > score) { score = v; best = pick; if (min >= APART) break; }
    }
    list.forEach((p, i) => { let d = F[i][best[i]]; list.forEach((_, j) => { if (j !== i && best[j] === best[i]) d = Math.min(d, D[i][j]); }); least = Math.min(least, d); p.type = kinds[best[i]][0]; if (wood) for (const l of p.lights ?? []) { l.color = 0xffcb92; l.intensity *= 0.7; } });
  } return least;
}
