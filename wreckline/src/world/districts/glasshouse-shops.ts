/**
 * GLASSHOUSE, shop fronts: 137 different ones, and a dealer that never puts the same one twice in a block.
 *
 * No pictures of our own. A front is a window (cut out of the shared shop and window pictures, or built from a few flat shapes), a painted
 * name, a cover and sometimes a hanging sign. The names are set in letters cut out of SLURP STATION, GRIP HAPPENS and TILT CITY, two
 * triangles each; the letters those boards do not have are put together from parts of the others (there is no Q and no Z).
 *
 * Local frame as in Kit.shops(): the front looks along -Z, the viewer's left is +X.
 */
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { glow, mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { blockAt, own } from './glasshouse-ground';
import { darken, GLYPHS, HOT, lighten, mixCol, WARM, type GroundOpts } from './kit';
import { Look, Neon, Pics, Screen, Shops, Skin, Tube, type AtlasRect, type TubeId } from './looks';

// ------------------------------------------------------------------ which windows are cut from the same picture
const KIN: Record<string, readonly string[]> = { car: ['bay', 'garage', 'grip'], pots: ['counter', 'kitchen', 'hatch', 'slurp'], shelf: ['shelves', 'racks', 'twin', 'bars', 'fruit', 'market', 'owl'], games: ['cabinets', 'arcade', 'tilt'], paper: ['notices', 'boards'], grid: ['swatch', 'screens', 'plates', 'balloons', 'lamps'] }, FAMILY = new Map(Object.entries(KIN).flatMap(([k, l]) => l.map((q) => [q, k] as const))), kinOf = (look: string): string => FAMILY.get(look) ?? look;

// ------------------------------------------------------------------ colours
const HUE = { red: 0xff4a30, orange: 0xff7a30, amber: 0xffb020, yellow: 0xffd040, lime: 0xa8e03c, green: 0x3fe08a, teal: 0x2fd0b8, cyan: 0x29c8ff, blue: 0x4a7aff, violet: 0x9a5cff, magenta: 0xff2e9a, pink: 0xff86b8, cream: 0xffd8a0, white: 0xc8d8f0 };
type Hue = keyof typeof HUE;
const lin = (c: number, k: number): number => { const f = (s: number): number => Math.min(255, Math.round(((c >> s) & 255) * k)) << s; return f(16) | f(8) | f(0); };

// ------------------------------------------------------------------ letters cut out of painted boards
/** The three boards: number in Shops, foot and height of the letters in metres, how far they lean, and what makes the paint behind them equally bright. */
const BOARD = [{ i: 0, y: 3.14, h: 0.48, lean: 0.12, k: 1 }, { i: 2, y: 3.12, h: 0.52, lean: 0.14, k: 1.03 }, { i: 1, y: 3.1, h: 0.56, lean: 0.16, k: 1.08 }] as const;
const CUT: Record<string, readonly [board: 0 | 1 | 2, x0: number, x1: number]> = { S: [0, 1.54, 1.775], L: [0, 1.805, 2], U: [0, 2.015, 2.255], T: [0, 3.17, 3.38], O: [0, 3.985, 4.23], R: [1, 1.55, 1.805], P: [1, 1.955, 2.21], A: [1, 2.655, 2.92], I: [1, 1.825, 1.925], N: [1, 3.74, 3.99], G: [1, 1.265, 1.52], H: [1, 2.375, 2.625], E: [1, 3.5, 3.712], C: [2, 2.42, 2.705], Y: [2, 3.125, 3.4] };
/** Part of a letter: which one, left, right, foot, top of the part (0..1; the wrong way round = mirrored), where it goes (x in widths of that letter, y 0..1). */
type Piece = readonly [from: string, a: number, b: number, c: number, d: number, x0: number, x1: number, y0: number, y1: number];
const PARTS: Record<string, readonly Piece[]> = {
  F: [['E', 0, 1, 0.25, 1, 0, 1, 0.25, 1], ['P', 0, 0.8, 0, 0.25, 0, 0.8, 0, 0.25]], B: [['P', 0, 1, 0.4, 1, 0, 1.04, 0, 0.53], ['P', 0, 1, 0.4, 1, 0, 1, 0.47, 1]], D: [['P', 0, 1, 0.4, 1, 0, 1.04, 0, 1]], V: [['Y', 0, 1, 0.36, 1, 0, 0.95, 0, 1]],
  X: [['Y', 1, 0, 1, 0.42, 0, 0.95, 0, 0.5], ['Y', 0, 1, 0.42, 1, 0, 0.95, 0.5, 1]], K: [['I', 0, 1, 0, 1, 0, 1, 0, 1], ['Y', 0.5, 0, 1, 0.42, 0.27, 0.8, 0, 0.5], ['Y', 0.5, 1, 0.42, 1, 0.27, 0.8, 0.5, 1]],
  M: [['N', 0, 0.7, 0, 1, 0, 0.62, 0, 1], ['N', 0.7, 0, 0, 1, 0.62, 1.24, 0, 1]], W: [['Y', 0, 1, 0.36, 1, 0, 0.72, 0, 1], ['Y', 0, 1, 0.36, 1, 0.49, 1.21, 0, 1]], J: [['U', 0.5, 1, 0, 1, 0.5, 1, 0, 1], ['U', 0, 0.5, 0, 0.36, 0, 0.5, 0, 0.36]],
  '.': [['I', 0, 1, 0, 0.17, 0, 1, 0, 0.17]], '!': [['I', 0, 1, 0.27, 1, 0, 1, 0.27, 1], ['I', 0, 1, 0, 0.17, 0, 1, 0, 0.17]],
};
const partsOf = (ch: string): readonly Piece[] => PARTS[ch] ?? (CUT[ch] ? [[ch, 0, 1, 0, 1, 0, 1, 0, 1]] : []);
/** Width of a cut letter per metre of height. */ const wide = (ch: string): number => { const [k, a, b] = CUT[ch]; return (b - a) / BOARD[k].h; };
const widths = new Map<string, number>([[' ', 0.2]]), letterW = (ch: string): number => { let w = widths.get(ch); if (w === undefined) widths.set(ch, (w = partsOf(ch).reduce((m, p) => Math.max(m, p[6] * wide(p[0])), 0) + 0.05)); return w; };
export const textW = (t: string): number => [...t].reduce((s, c) => s + letterW(c), 0) - 0.05;
const paint = new Map<number, Mat>(), LEAN = 0.13;
/** Everything about a part that does not depend on where it goes: board, corners in the picture (lower left, lower right, upper right, upper left), and its place in heights of the letter. */
interface Cut { k: 0 | 1 | 2; uv: number[]; x0: number; x1: number; y0: number; y1: number }
const cuts = new Map<string, Cut[]>();
function cutsOf(ch: string): Cut[] {
  let c = cuts.get(ch); if (c) return c; const grow = 0.012; c = partsOf(ch).map(([from, a, e, lo, hi, x0, x1, y0, y1]) => {
    const [k, u0, u1] = CUT[from], B = BOARD[k], W = u1 - u0, g = grow / B.h, q = W / B.h, s = a < e ? grow : -grow, U = (fx: number, fy: number, d: number): number => (u0 + fx * W + d + B.lean * fy * B.h) / Shops.w, V = (fy: number): number => (B.y + fy * B.h) / Shops.h;
    return { k, uv: [U(a, lo, -s), V(lo), U(e, lo, s), V(lo), U(e, hi, s), V(hi), U(a, hi, -s), V(hi)], x0: x0 * q - g, x1: x1 * q + g, y0, y1 };
  }); cuts.set(ch, c); return c;
}
/** A painted word with the colour of the board around it. x = middle, y = foot. `up`: letters above each other, for signs that stick out. */
export function word(b: WorldBuilder, text: string, x: number, y: number, z: number, h: number, hue: number, up = false): void {
  const s = b['sink']('world'); let px = -(up ? 0 : textW(text) * h) / 2; // px runs to the viewer's right, which is -X
  for (let i = 0; i < text.length; i++) {
    const w = letterW(text[i]) * h, foot = up ? y - i * h * 1.13 : y, left = x - (up ? -(w - 0.05 * h) / 2 : px); px += w;
    for (const c of cutsOf(text[i])) {
      const key = hue * 4 + c.k, l = left - c.x0 * h, q = left - c.x1 * h, lo = c.y0 * h, hi = c.y1 * h, t = c.uv; let m = paint.get(key); if (!m) paint.set(key, (m = Shops.mat(BOARD[c.k].i, 0x4a4660, lin(hue, BOARD[c.k].k))));
      const n = b.vert(s, l - LEAN * lo, foot + lo, z, 0, 0, -1, t[0], t[1], m, 1); b.vert(s, q - LEAN * lo, foot + lo, z, 0, 0, -1, t[2], t[3], m, 1); b.vert(s, q - LEAN * hi, foot + hi, z, 0, 0, -1, t[4], t[5], m, 1); b.vert(s, l - LEAN * hi, foot + hi, z, 0, 0, -1, t[6], t[7], m, 1); b.tri(s, n, n + 1, n + 2); b.tri(s, n, n + 2, n + 3);
    }
  }
}
const adv = (ch: string): number => (ch === ' ' ? 3 : ch === 'I' || ch === '1' ? 2.2 : 5.4);
export const strokeW = (t: string, h: number): number => (([...t].reduce((s, c) => s + adv(c), 0) - 1.4) * h) / 6;
/** Bent-tube letters as flat strips: two triangles a stroke. For neon names and for things sprayed on shutters. */
export function strokes(b: WorldBuilder, text: string, x: number, y: number, z: number, h: number, thick: number, m: Mat, up = false): void {
  const u = h / 6, t = thick / 2; let px = strokeW(text, h) / 2;
  [...text].forEach((ch, i) => {
    const ox = x + (up ? 2 * u : px), oy = y - (up ? i * h * 1.22 : 0); px -= adv(ch) * u;
    for (const g of GLYPHS[ch] ?? []) for (let k = 0; k + 1 < g.length; k++) {
      const ax = ox - g[k][0] * u, ay = oy + g[k][1] * u, cx = ox - g[k + 1][0] * u, cy = oy + g[k + 1][1] * u, l = Math.hypot(cx - ax, cy - ay) || 1, dx = ((cx - ax) / l) * t, dy = ((cy - ay) / l) * t, p = (qx: number, qy: number, e: number, s: number): V3 => ({ x: qx + dx * e + dy * s, y: qy + dy * e - dx * s, z });
      b.quad(p(ax, ay, -0.8, 1), p(ax, ay, -0.8, -1), p(cx, cy, 0.8, -1), p(cx, cy, 0.8, 1), m);
    }
  });
}

// ------------------------------------------------------------------ the shops
type Cover = 'none' | 'slope' | 'stripes' | 'shell' | 'canopy' | 'flags';
type Icon = 'ring' | 'balls' | 'clock' | 'fish' | 'specs' | 'brolly' | 'note' | 'key' | 'hat' | 'cup' | 'tooth' | 'leaf' | 'slice' | 'snip' | 'heart' | 'wheel' | 'bowl' | 'cat' | 'palm' | 'arrow' | 'bolt' | 'star';
type LookId = 'slurp' | 'tilt' | 'grip' | 'owl' | 'counter' | 'kitchen' | 'hatch' | 'bay' | 'garage' | 'shelves' | 'racks' | 'twin' | 'cabinets' | 'office' | 'deco' | 'glass' | 'works' | 'bars' | 'laundry' | 'screens' | 'tank' | 'fruit' | 'lamps' | 'notices' | 'dummies' | 'swatch' | 'plates' | 'rolls' | 'blinds' | 'balloons' | 'carwash' | 'cinema' | 'arcade' | 'market' | 'shut' | 'boards' | 'half';
interface Front { name: string; does: string; look: LookId; hues: Hue[]; cover: Cover; icon?: Icon; /** Needs 10 m or more. */ wide?: boolean; dark?: boolean; /** One of the neon pictures instead of a painted name. */ pic?: AtlasRect; aspect?: number }
/** name | trade | window | colours | cover | icon */
const LIST = `SOUP AGAIN|CANTEEN|kitchen|red amber|slope|bowl
PLAN B|BURGERS|hatch|red teal|stripes
FLAT FOOD|PIES|counter|green red|stripes|slice
RAW DEAL|SUSHI|kitchen|pink white|flags|fish
HOLE TRUTH|DOUGHNUTS|shelves|pink violet|shell|ring
OLD NEWS|CHIPS|hatch|blue cream|canopy|fish
BETWEEN BREAD|LUNCH|kitchen|lime amber|slope
BUN FIGHT|BAKERY|shelves|orange cream|stripes
SAY CHEESE|DAIRY|racks|yellow|slope|slice
LET THEM EAT|CAKE|twin|pink violet|shell|heart
STILL AWAKE|COFFEE|counter|teal orange|canopy|cup
TEA LEAVES|TEA|deco|green|none|cup
TOO HOT|CURRY|counter|red orange|slope
OFF THE SCALE|FISH|tank|cyan teal|stripes|fish
GO BANANAS|FRUIT|fruit|yellow lime|stripes
SEEMS FRESH|GROCER|fruit|green orange|slope|leaf
EAT IT ANYWAY|GRILL|kitchen|orange violet|canopy
THE LAST SLICE|PIE SHOP|hatch|amber green|shell|slice
CRUMBS|BISCUITS|twin|cream red|stripes
OTHER NOODLES|NOODLE BAR|kitchen|magenta cyan|flags|bowl
COLD COMFORT|ICES|hatch|cyan pink|shell|heart
WISHY WASHY|LAUNDRY|laundry|cyan|canopy
SPIN DOCTOR|LAUNDRY|laundry|violet lime|none|ring
SPOTLESS RECORD|DRY CLEANING|office|blue teal|canopy
PRESSING MATTERS|IRONING|deco|magenta|none
SECOND THOUGHTS|PAWN SHOP|bars|amber|none|balls
NO REMORSE|PAWN SHOP|bars|green violet|slope|balls
LOOSE ENDS|TAILOR|dummies|violet|none|snip
HEM AND HAW|TAILOR|deco|blue|slope|snip
JUST A TRIM|BARBER|glass|red cyan|stripes|snip
BAD HAIR DAYS|SALON|glass|magenta lime|none|snip
OPEN WIDE|DENTIST|office|white cyan|none|tooth
SPECTACLE|GLASSES|shelves|blue|canopy|specs
TOO LATE|CLOCKS|racks|amber violet|none|clock
LIGHTS OUT|LAMPS|lamps|yellow|none|star
OUT OF TUNE|PIANOS|deco|violet red|none|note
GOOD BOY|PETS|twin|lime orange|slope|heart
STILL GROWING|PLANTS|fruit|green|none|leaf
LEFT SHOES ONLY|FOOTWEAR|shelves|red teal|canopy
HATS OFF|HATTER|twin|magenta amber|shell|hat
WRONG WEATHER|UMBRELLAS|twin|blue|stripes|brolly
MOSTLY CHAIRS|FURNITURE|glass|cream|none
FIVE MORE MINUTES|BEDS|glass|blue violet|slope|clock
RUG PULL|CARPETS|rolls|red|none
WATCH IT DRY|PAINT|swatch|lime magenta|none
MIND THE PANE|WINDOWS|works|cyan|none
NOPE MUTUAL|INSURANCE|office|blue red|none|brolly
MAYBE TOMORROW|GYM|glass|red lime|none|clock
ELSEWHERE|TRAVEL|notices|cyan orange|slope|palm
SPOILER ALERT|BOOKS|racks|red|canopy
BROKEN RECORDS|MUSIC|swatch|violet|none|note
SOME ASSEMBLY|TOYS|twin|yellow cyan|stripes|star
ONE SCREW LOOSE|TOOLS|bay|orange|slope
SMASHING PLATES|CHINA|plates|white magenta|none
SPARE ME|PARTS|bars|amber|none|wheel
EXHAUSTED|EXHAUSTS|works|red|none
IT WAS LIKE THAT|REPAIRS|bay|green|none|wheel
SCRATCH THAT|BODY SHOP|garage|blue lime|slope
HOLD PLEASE|PHONES|office|teal|flags
NOW YOU SEE IT|MAGIC|deco|violet|flags|star
NOT MY FACE|COSTUMES|dummies|magenta|flags|hat
LOST AGAIN|MAPS|notices|green|none|arrow
REPEATS|TV|screens|blue|none
OBJECTION|LAWYERS|office|cream|none
PROBABLY FINE|INSPECTORS|office|amber|slope
NICE RUBBLE|HOMES|notices|lime|canopy|heart
WE MISSED YOU|PARCELS|hatch|orange|none|arrow
NOT YOURS|LOST THINGS|bars|cyan|none|key
SMALL POND|FISH TANKS|tank|blue|none|fish
KEY ISSUE|LOCKS|hatch|yellow|slope|key
WATTS WRONG|ELECTRICS|lamps|yellow cyan|slope|bolt
DRIP|PLUMBER|works|blue|none
LAST RESORT|HOTEL|deco|magenta cyan|canopy|palm
BURNT OUT|CANDLES|lamps|amber|shell
LOOK AT YOU|MIRRORS|glass|violet|canopy
LET DOWN|BALLOONS|balloons|red|shell|heart
MIND THAT WALL|DRIVING LESSONS|notices|red|none|arrow
KNEW YOU WOULD|FORTUNES|deco|violet green|slope|cat
HOLD STILL|PHOTOS|notices|pink|none
STICKY|SWEETS|swatch|pink lime|stripes
PAPER JAM|PRINTS|office|cyan|none
SECOND SOCK|SOCKS|swatch|lime|slope
NEARLY OLD|JUNK|bars|amber|stripes
FLAT BATTERY|BATTERIES|racks|lime|none|bolt
SOLE SURVIVOR|COBBLER|hatch|green|none
TWO LEFT FEET|DANCE CLASS|glass|magenta|flags|note
NO REFUNDS|GIFTS|shelves|red|stripes|heart
THIS WAY UP|BOXES|works|orange|none|arrow
SHORT CIRCUIT|RADIOS|screens|green|slope|bolt
NINE LIVES|CATS|racks|teal|shell|cat
WILL IT FIT|T SHIRTS|dummies|orange|canopy
TOTAL ECLIPSE|BLINDS|blinds|violet|slope
WASHED UP|CAR WASH|carwash|cyan magenta|none||wide
MUD OFF|CAR WASH|carwash|lime blue|none||wide
THE INTERVAL|PART NINE|cinema|red|none||wide
THE LONG CUT|NO SEATS|cinema|violet|none||wide
ON AND ON|ARCADE|arcade|cyan|none|star|wide
SAME AGAIN|ARCADE|arcade|amber|none|bolt|wide
ONE MORE GO|ARCADE|arcade|magenta|none|star|wide
OUT OF ORDER|ARCADE|arcade|lime|none|bolt|wide
BULK BUY|EVERYTHING TWICE|market|red|stripes||wide
PLENTY MORE|SUPERMARKET|market|green|slope||wide
THE BIG SIT|SOFAS|glass|cream|canopy||wide
BUMPER CROP|USED CARS|garage|lime|flags|wheel|wide
HALF THE CITY|HARDWARE|works|orange|slope||wide
CLEAN BREAK|LAUNDRY|laundry|teal|stripes||wide
TOTAL LOSS CLUB|MEMBERS ONLY|cabinets|violet|flags|star`;
const FRONTS: Front[] = LIST.split('\n').map((l) => { const [name, does, look, hues, cover, icon, w] = l.split('|'); return { name, does, look: look as LookId, hues: hues.split(' ') as Hue[], cover: cover as Cover, icon: (icon || undefined) as Icon | undefined, wide: !!w }; });
// the four painted units as they are, and the neon words, each with a window of its own
for (const [name, look, hue] of [['SLURP STATION', 'slurp', 'red'], ['TILT CITY', 'tilt', 'magenta'], ['GRIP HAPPENS', 'grip', 'amber'], ['NITE OWL', 'owl', 'cyan']] as const) FRONTS.push({ name, does: '', look, hues: [hue], cover: 'none' });
const NEON: [string, LookId, Hue, Cover][] = [['noodles', 'counter', 'orange', 'stripes'], ['arcade', 'cabinets', 'cyan', 'none'], ['midnight', 'racks', 'blue', 'slope'], ['allnight', 'hatch', 'magenta', 'canopy'], ['motel', 'deco', 'red', 'canopy'], ['open', 'kitchen', 'teal', 'none'], ['tyres', 'garage', 'yellow', 'none'], ['diner', 'counter', 'green', 'slope'], ['garage', 'bay', 'orange', 'canopy'], ['nitro', 'works', 'cyan', 'slope']];
NEON.forEach(([n, look, hue, cover], i) => FRONTS.push({ name: `*${n}`, does: '', look, hues: [hue], cover, pic: i < 4 ? Pics.wide[i] : Pics.half[['motel', 'open', 'tyres', 'diner', 'garage', 'nitro'].indexOf(n)], aspect: i < 4 ? 4 : 2 }));
// closed for the night, or for good
for (const [name, look, hue] of [['NOT TODAY', 'shut', 'cyan'], ['GONE', 'shut', 'magenta'], ['OOPS', 'shut', 'amber'], ['LATER', 'shut', 'green'], ['SOLD OUT', 'shut', 'red'], ['MOVED', 'shut', 'violet'], ['WHY', 'shut', 'lime'], ['BACK SOON', 'shut', 'orange'], ['TAG A', 'shut', 'magenta'], ['TAG B', 'shut', 'cyan'], ['POSTERS A', 'boards', 'amber'], ['POSTERS B', 'boards', 'blue'], ['TO LET', 'boards', 'red'], ['WET PAINT', 'boards', 'teal'], ['HALF A', 'half', 'amber'], ['HALF B', 'half', 'pink']] as const) FRONTS.push({ name, does: '', look, hues: [hue], cover: 'none', dark: true });

/** One unit while it is being built: from l (viewer's left) to q, window from 0.16 to Y. */
interface Unit { f: Front; l: number; q: number; w: number; mid: number; Y: number; hue: number; tone: Mat; r: Rng }
/** Without the poster and the advert that carry the working title of the game. */
const POSTERS = Pics.posters.slice(1), ADS = Pics.billboards.filter((_, i) => i !== 1);
const PLAIN: AtlasRect = [1.25 / 6, 3.08 / 4, 1.45 / 6, 3.66 / 4], BULBS: AtlasRect = [0.4 / 6, 3.64 / 4, 5.6 / 6, 3.72 / 4], JAMB = 0.22;

/** What is at the back of the shop once the glass is gone (shopglass.ts): the counter, the arcade, the garage; everybody else has shelves. */
const PICTURE: Record<string, number> = { pots: 0, games: 1, car: 2, works: 2, cinema: 1, tank: 0 };

export class Shopfronts {
  /** Everything handed out so far, for checks. */
  readonly placed: { name: string; look: LookId; x: number; z: number; block: string }[] = []; private byName = new Map<string, { x: number; z: number }[]>(); private taken = new Map<string, Set<string>>(); private blades: { x: number; z: number; id: string }[] = [];
  constructor(private b: WorldBuilder) {}

  // ---------------------------------------------------------------- dealing
  /** Within a shop's length of a crossing. */
  private corner(x: number, z: number): boolean { return own().g.junctions.some((j) => j.kind === 'junction' && Math.hypot(j.pos.x - x, j.pos.z - z) < j.radius + 16); }
  /** The front that is furthest from its last twin. Never one this block already has, and never the same window as its neighbours. */
  private deal(x: number, z: number, block: string, w: number, dark: boolean, r: Rng): Front {
    const near: string[] = [], kin: string[] = []; for (const p of this.placed) { const u = p.x - x, v = p.z - z, e = u * u + v * v; if (e > 2304) continue; if (e < 289) near.push(p.look); const k = kinOf(p.look); if (e < 169 || k === 'car') kin.push(k); }
    const T = this.taken.get(block) ?? new Set<string>(); this.taken.set(block, T); let best = FRONTS[0], score = -1e9; const big = w > 9.4, corner = big && this.corner(x, z);
    for (const f of FRONTS) {
      if (!!f.dark !== dark || !!f.wide !== big) continue; let d = 67600; const l = this.byName.get(f.name); if (l) for (const p of l) { const u = p.x - x, v = p.z - z, e = u * u + v * v; if (e < d) d = e; } d = Math.sqrt(d);
      const s = d + r.next() * 45 - (d < 130 ? 300 : 0) - (T.has(f.name) ? 1e6 : 0) - (near.includes(f.look) ? 400 : 0) - (kin.includes(kinOf(f.look)) ? 130 : 0) + (big && (f.look === 'arcade') === corner ? 170 : 0); if (s > score) { score = s; best = f; }
    }
    T.add(best.name); const l = this.byName.get(best.name); if (l) l.push({ x, z }); else this.byName.set(best.name, [{ x, z }]); this.placed.push({ name: best.name, look: best.look, x, z, block }); return best;
  }
  /** Row of fronts from a (viewer's left) to c. */
  row(a: P2, c: P2, o: GroundOpts, full: boolean): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), h = o.h ?? 4.3, head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), tone = o.tone ?? Look.concrete, A = b.world((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2), r = new Rng(Math.round(A.x * 71) * 7919 + Math.round(A.z * 53));
    // widths first: mostly 6 to 8.5 m, now and then a big one
    const W: number[] = [], ends = [a, c].map(([x, z]) => { const p = b.world(x, 0, z); return this.corner(p.x, p.z); }), big = L > 18 && (ends[0] || ends[1]) && r.chance(0.4) ? r.range(10.4, 11.6) : 0; // arcades belong on corners
    for (let left = L - big; left > 0.01; ) { let w = left < 9 ? left : left > 20 && r.chance(0.16) ? r.range(10.5, 12.5) : left > 10.4 && left < 12.6 && r.chance(0.4) ? left : r.range(6.2, 8.6); if (left - w < 5.4 && left - w > 0.01) w = left > 14 ? left - 6.4 : left / 2; W.push(w); left -= w; }
    if (big) { if (ends[0]) W.unshift(big); else W.push(big); }
    b.at((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, head, () => {
      const inn = b.world(0, 0, 4), B = blockAt(inn.x, inn.z), block = B ? `b${own().blocks.indexOf(B)}` : `o${Math.floor(inn.x / 150)},${Math.floor(inn.z / 150)}`; let l = L / 2, dark = true;
      b.wall(L / 2, 0.1, -L / 2, 0.1, 0, h, withMat(tone, { col: darken(tone.col, 0.12) }), 0, 0.45);
      W.forEach((w, i) => {
        const q = l - w, mid = (l + q) / 2, at = b.world(mid, 0, 0); dark = !dark && w < 9.4 && r.chance(0.17); if (i === 0 && W.length < 3) dark = false;
        const f = this.deal(at.x, at.z, block, w, dark, r), hue = HUE[r.pick(f.hues)];
        const u: Unit = { f, l: l - JAMB, q: q + JAMB, w: w - JAMB * 2, mid, Y: 3, hue, tone, r }; this.unit(u, h); if (!dark && f.look !== 'carwash') b.pane(u.l, u.q, u.Y - 0.05, PICTURE[kinOf(f.look)] ?? 3, hue); if (dark) { if (i % 2) b.lamp({ x: mid, y: 3, z: -1.4, color: Neon.sodium, intensity: 0.5, radius: 7 }); } else if (full || i % 2 === 0 || w > 9) b.lamp({ x: mid, y: 2.4, z: -1.8, color: mixCol(hue, 0xffc890, 0.5), intensity: full ? 0.6 : 0.75, radius: full ? 8 : 9.5 });
        if (full) b.box(l, 0, -0.1, 0.5, h, 0.34, tone, { aoBase: 0.4, skipBack: true, skipTop: true });
        if (o.signs !== false && !dark && r.chance(full ? 0.3 : 0.13)) this.blade(f, l, r); l = q;
      });
      const line = o.neon ? Tube[o.neon] : Tube[r.pick(r.chance(0.5) ? WARM : HOT)]; b.wall(L / 2, -0.26, -L / 2, -0.26, h - 0.1, h + 0.02, line); b.quad({ x: L / 2, y: h - 0.1, z: 0.05 }, { x: -L / 2, y: h - 0.1, z: 0.05 }, { x: -L / 2, y: h - 0.1, z: -0.26 }, { x: L / 2, y: h - 0.1, z: -0.26 }, line);
    });
  }

  // ---------------------------------------------------------------- small parts
  /** Cut-out of a shop picture, in metres of that picture. Swap x0 and x1 to mirror it (only where nothing is written). */
  private pane(l: number, q: number, y0: number, y1: number, shop: number, x0: number, x1: number, v0: number, v1: number, u: Unit, z = 0.03): void { this.b.sign(l, z, q, z, y0, y1, Shops.mat(shop, u.tone.col, u.hue), [x0 / 6, v0 / 4, x1 / 6, v1 / 4]); }
  private flat(l: number, q: number, y0: number, y1: number, m: Mat, z = 0.03): void { this.b.wall(l, z, q, z, y0, y1, m); }
  /** Windows of the big facades at street level: n cells wide, from one storey of the picture. Drawn as a shop, not as a WINDOW: the shader keeps four in ten of those dark. */
  private cells(u: Unit, skin: Mat, y0: number, y1: number, cols: number, rows: number, n: number, lo: number, hi: number): void { const c = u.r.int(0, cols - 1), j = u.r.int(0, rows - 1); this.b.sign(u.l, 0.03, u.q, 0.03, y0, y1, withMat(skin, { kind: 0, glow: 0.8, seed: 0, gloss: 0.4 }), [c / cols, (j + lo) / rows, (c + n) / cols, (j + hi) / rows]); }
  private riser(u: Unit, top: number, wood = true): void { this.flat(u.l, u.q, 0, top, wood ? mat(darken(u.hue, 0.45), { layer: 16, m: 3, col2: darken(u.hue, 0.3), gloss: 0.15 }) : mat(darken(u.hue, 0.5), { layer: 3, m: 4, col2: darken(u.hue, 0.65), gloss: 0.3 })); }
  /** Flat shape facing the street: corners counter-clockwise for the viewer, x to the viewer's right. */
  private shape(x: number, y: number, z: number, p: readonly (readonly [number, number])[], m: Mat): void { const P = (i: number): V3 => ({ x: x - p[i][0], y: y + p[i][1], z }), n = p.length; for (let i = 1; i + 1 < n; i += 2) this.b.quad(P(0), P(i), P(i + 1), P(Math.min(i + 2, n - 1)), m); }
  private disc(x: number, y: number, z: number, r: number, m: Mat, n = 8, a0 = 0): void { this.shape(x, y, z, Array.from({ length: n }, (_, i) => [Math.cos(a0 + (i / n) * Math.PI * 2) * r, Math.sin(a0 + (i / n) * Math.PI * 2) * r] as const), m); }
  private ring(x: number, y: number, z: number, r: number, t: number, m: Mat, n = 8): void { for (let i = 0; i < n; i++) { const P = (k: number, R: number): V3 => ({ x: x - Math.cos((k / n) * Math.PI * 2) * R, y: y + Math.sin((k / n) * Math.PI * 2) * R, z }); this.b.quad(P(i, r - t), P(i, r), P(i + 1, r), P(i + 1, r - t), m); } }
  private cover(u: Unit, kind: Cover, y: number): void {
    const b = this.b, l = u.l - 0.1, q = u.q + 0.1, c = darken(u.hue, 0.2), A = mat(c, { kind: 14, gloss: 0.1 }), B = mat(0xe8e2f0, { kind: 14, gloss: 0.1 }), roll = (x0: number, x1: number, m: Mat, p: readonly (readonly [number, number])[]): void => { for (let i = 0; i + 1 < p.length; i++) b.quad({ x: x0, y: p[i][0], z: p[i][1] }, { x: x1, y: p[i][0], z: p[i][1] }, { x: x1, y: p[i + 1][0], z: p[i + 1][1] }, { x: x0, y: p[i + 1][0], z: p[i + 1][1] }, m); };
    const r2 = u.r.chance(0.5), slope = [[y - 0.82, -1.4], [y - 0.54, -1.4], [y, -0.06]] as const;
    if (kind === 'slope') roll(l, q, A, slope);
    else if (kind === 'stripes') { const n = Math.max(5, Math.round(u.w / 2.6) * 2 + 1), w = (l - q) / n; for (let i = 0; i < n; i++) roll(l - i * w, l - (i + 1) * w, i % 2 ? B : A, slope.slice(1)); roll(l, q, r2 ? B : A, slope.slice(0, 2)); }
    else if (kind === 'shell') roll(l, q, A, [[y - 0.95, -1.15], [y - 0.6, -1.12], [y - 0.2, -0.75], [y, -0.06]]);
    else if (kind === 'canopy') { const m = glow(u.hue, 0.42); b.wall(l, -1.3, q, -1.3, y - 0.24, y, Look.metalDark); b.wall(l, -1.32, q, -1.32, y - 0.17, y - 0.08, m); b.quad({ x: l, y: y - 0.24, z: 0 }, { x: q, y: y - 0.24, z: 0 }, { x: q, y: y - 0.24, z: -1.3 }, { x: l, y: y - 0.24, z: -1.3 }, glow(mixCol(u.hue, 0xffe0b0, 0.6), 0.16)); b.quad({ x: l, y, z: -1.3 }, { x: q, y, z: -1.3 }, { x: q, y, z: 0 }, { x: l, y, z: 0 }, Look.metalDark); }
    else if (kind === 'flags') for (const x of [u.l - 0.35, u.q + 0.35]) b.wall(x + 0.32, -0.3, x - 0.32, -0.3, 1.05, 2.95, withMat(A, { glow: 0.1 }));
  }
  /** Outline of a trade in glass tube, about 1 m across, middle at x, y. */
  private icon(id: Icon, x: number, y: number, z: number, s: number, hue: number): void {
    const b = this.b, m = glow(hue, 0.62), w = glow(0xe8f0ff, 0.5), P = (p: readonly (readonly [number, number])[], k = m): void => this.shape(x, y, z, p.map(([a, c]) => [a * s, c * s] as const), k), bar = (ax: number, ay: number, cx: number, cy: number, t = 0.09, k = m): void => { const l = Math.hypot(cx - ax, cy - ay), nx = (-(cy - ay) / l) * t * 0.5, ny = ((cx - ax) / l) * t * 0.5; P([[ax - nx, ay - ny], [cx - nx, cy - ny], [cx + nx, cy + ny], [ax + nx, ay + ny]], k); }, R = (cx: number, cy: number, r: number, k = m, t = 0.1, n = 8): void => this.ring(x - cx * s, y + cy * s, z, r * s, t * s, k, n);
    const pic = (r: AtlasRect, k = 0.5, c = 0xffffff): void => b.sign(x + s * k, z, x - s * k, z, y - s * 0.5, y + s * 0.5, withMat(Screen.sign, { col: c }), r);
    switch (id) {
      case 'wheel': pic(Pics.icons[1]); break; case 'palm': pic(Pics.icons[0]); break; case 'bowl': pic(Pics.icons[2]); break; case 'cat': pic(Pics.icons[3]); break;
      case 'arrow': pic(Pics.tinted[0], 0.25, hue); break; case 'bolt': pic(Pics.tinted[1], 0.25, hue); break; case 'star': pic(Pics.tinted[2], 0.25, hue); break;
      case 'ring': R(0, 0, 0.46, m, 0.24, 10); break;
      case 'balls': for (const [a, c] of [[-0.28, 0.2], [0.28, 0.2], [0, -0.26]]) this.disc(x - a * s, y + c * s, z, 0.21 * s, m, 6); break;
      case 'clock': R(0, 0, 0.48, m, 0.08, 10); bar(0, -0.04, 0, 0.34, 0.08, w); bar(0, 0, 0.24, -0.1, 0.08, w); break;
      case 'fish': P([[-0.5, 0], [-0.1, -0.26], [0.26, 0], [-0.1, 0.26]]); P([[0.16, 0], [0.5, -0.24], [0.5, 0.24]]); break;
      case 'specs': R(-0.27, 0, 0.24, m, 0.07); R(0.27, 0, 0.24, m, 0.07); bar(-0.06, 0.04, 0.06, 0.04); break;
      case 'brolly': P([[-0.5, 0.02], [0.5, 0.02], [0.36, 0.34], [0, 0.48], [-0.36, 0.34]]); bar(0, 0.05, 0, -0.42, 0.07, w); bar(0, -0.42, 0.16, -0.42, 0.07, w); break;
      case 'note': this.disc(x + 0.2 * s, y - 0.34 * s, z, 0.17 * s, m, 6); this.disc(x - 0.3 * s, y - 0.26 * s, z, 0.17 * s, m, 6); bar(-0.07, -0.34, -0.07, 0.4); bar(0.43, -0.26, 0.43, 0.48); bar(-0.1, 0.38, 0.46, 0.46, 0.16); break;
      case 'key': R(-0.28, 0, 0.22, m, 0.1); bar(-0.08, 0, 0.5, 0); bar(0.3, 0, 0.3, -0.2); bar(0.45, 0, 0.45, -0.24); break;
      case 'hat': P([[-0.5, -0.3], [0.5, -0.3], [0.5, -0.18], [-0.5, -0.18]]); P([[-0.28, -0.18], [0.28, -0.18], [0.32, 0.42], [-0.32, 0.42]]); bar(-0.28, -0.1, 0.28, -0.1, 0.1, w); break;
      case 'cup': P([[-0.34, 0.12], [-0.24, -0.4], [0.16, -0.4], [0.26, 0.12]]); R(0.32, -0.1, 0.17, m, 0.07, 6); bar(-0.16, 0.22, -0.08, 0.46, 0.06, w); bar(0.04, 0.22, 0.12, 0.46, 0.06, w); break;
      case 'tooth': P([[0, 0.3], [-0.3, 0.42], [-0.4, 0.1], [-0.24, -0.44], [-0.1, -0.06], [0.1, -0.06], [0.24, -0.44], [0.4, 0.1], [0.3, 0.42]], w); break;
      case 'leaf': P([[-0.4, -0.36], [0.1, -0.34], [0.4, 0.4], [-0.32, 0.12]]); bar(-0.5, -0.46, 0.2, 0.2, 0.05, w); break;
      case 'slice': P([[0, -0.46], [0.36, 0.26], [-0.36, 0.26]]); bar(-0.42, 0.33, 0.42, 0.33, 0.13, w); break;
      case 'snip': bar(-0.18, -0.2, 0.3, 0.46, 0.09, w); bar(0.18, -0.2, -0.3, 0.46, 0.09, w); R(-0.24, -0.32, 0.17, m, 0.07, 6); R(0.24, -0.32, 0.17, m, 0.07, 6); break;
      case 'heart': P([[0, -0.44], [0.44, 0.08], [0.36, 0.36], [0.14, 0.4], [0, 0.22], [-0.14, 0.4], [-0.36, 0.36], [-0.44, 0.08]]); break;
    }
  }
  /** Sign that sticks out over the pavement, 4.7 m up and higher: what the shop sells, from both ways. The nearest twin is at least a street away. */
  private blade(f: Front, x: number, r: Rng): void {
    const b = this.b, at = b.world(x, 0, 0), free = (id: string): boolean => this.blades.every((q) => q.id !== id || Math.hypot(q.x - at.x, q.z - at.z) > 95), hue = HUE[r.pick(f.hues)], short = f.does && f.does.length <= 7 && !f.does.includes(' ') && free(f.does), ic = f.icon && free(f.icon) ? f.icon : undefined, pics = [0, 1, 2, 3, 4].filter((i) => free('p' + i));
    const kind = ic && (!short || r.chance(0.45)) ? 'icon' : short ? 'word' : pics.length ? 'pic' : ''; if (!kind) return; const pic = pics.length ? r.pick(pics) : 0; this.blades.push({ x: at.x, z: at.z, id: kind === 'icon' ? ic! : kind === 'word' ? f.does : 'p' + pic });
    const lh = 0.62, n = f.does.length, H = kind === 'icon' ? 1.5 : kind === 'word' ? n * lh * 1.13 + 0.3 : r.range(2.8, 4), w = kind === 'icon' ? 1.5 : kind === 'word' ? 0.86 : H * 0.5, y = 4.75, zc = -0.55 - w / 2, tube = glow(hue, 0.7);
    b.box(x, y, zc, 0.22, H, w, Look.metalDark, { bottom: true });
    for (const s of [1, -1]) b.at(x + s * 0.13, 0, zc, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
      if (kind === 'pic') b.sign(w / 2, 0, -w / 2, 0, y + 0.05, y + H - 0.05, Screen.sign, Pics.blades[pic]); else if (kind === 'icon') this.icon(ic!, 0, y + H / 2, -0.02, 1.2, hue); else { b.sign(w / 2, 0, -w / 2, 0, y, y + H, Shops.mat(0, 0x4a4660, hue), PLAIN); word(b, f.does, 0, y + H - lh - 0.13, -0.02, lh, hue, true); }
      b.wall(-w / 2 + 0.09, -0.03, -w / 2, -0.03, y, y + H, tube);
    });
    b.det(() => { for (const k of [0.2, 0.8]) b.beam(x, y + H * k, 0, x, y + H * k, zc + w / 2, 0.08, Look.metal); }); b.lamp({ x, y: y + H / 2, z: zc, color: hue, intensity: 0.45, radius: 9, halo: 1.4 });
  }

  // ---------------------------------------------------------------- a whole unit
  private unit(u: Unit, h: number): void {
    const { f, l, q, w, mid, r } = u, b = this.b; if (f.dark) { this.closed(u, h); return; }
    if (f.look === 'slurp' || f.look === 'tilt' || f.look === 'grip' || f.look === 'owl') { this.b.sign(l + JAMB, 0.03, q - JAMB, 0.03, 0.16, h - 0.1, Shops.mat(['slurp', 'tilt', 'grip', 'owl'].indexOf(f.look), u.tone.col, u.hue)); if (r.chance(0.5)) this.cover(u, r.pick(['slope', 'stripes'] as const), 2.96); return; }
    if (f.look === 'cinema') { this.cinema(u, h); return; }
    // short names get a tall board and a big name, long ones a plain board; every fourth board stands out as a box
    const len = textW(f.name), tall = !f.pic && len < 3.4 && r.chance(0.6), box = !tall && r.chance(0.28), y0 = tall ? 2.62 : 3; u.Y = y0; this.window(u);
    const y1 = Math.min(h - 0.12, y0 + (tall ? 1.42 : 1.08)), z = box ? -0.3 : 0.0; if (box) b.box(mid, y0, z / 2 + 0.03, w + 0.16, y1 - y0, 0.3, Look.metalDark, { bottom: true, skipBack: true });
    const face = z - 0.03, hasIcon = !!f.icon && w > 5.4 && r.chance(0.75), ih = Math.min(0.95, y1 - y0 - 0.1), room = w - 0.5 - (hasIcon ? ih + 0.15 : 0);
    if (f.pic) { this.flat(l, q, y0, y1, Look.metalDark, face + 0.02); const s = Math.min(1.06, (w - 0.4) / f.aspect!), W = s * f.aspect!; b.sign(mid + W / 2, face, mid - W / 2, face, y0 + 0.02, y0 + 0.02 + s, Screen.sign, f.pic); if (W < w - 1.6) for (const e of [1, -1]) b.wall(e > 0 ? l - 0.2 : mid - W / 2 - 0.15, face, e > 0 ? mid + W / 2 + 0.15 : q + 0.2, face, y0 + 0.48, y0 + 0.56, glow(u.hue, 0.5)); }
    else {
      const neon = r.chance(0.09) && f.name.length < 10, x = hasIcon ? mid - (ih + 0.15) / 2 : mid;
      if (neon) { this.flat(l, q, y0, y1, withMat(Look.metalDark, { col: 0x181428 }), face + 0.02); const nh = Math.min(tall ? 0.95 : 0.66, (room * 6) / ([...f.name].reduce((s, c) => s + adv(c), 0) - 1.4)); strokes(b, f.name, x, (y0 + y1) / 2 - nh / 2, face, nh, Math.max(0.075, nh * 0.12), glow(u.hue, 0.72)); }
      else {
        b.sign(l, face + 0.02, q, face + 0.02, y0, y1, Shops.mat(0, 0x4a4660, u.hue), PLAIN); const nh = Math.min(tall ? 0.86 : 0.6, room / len), does = hasIcon ? '' : f.does, dw = textW(does), one = does && nh * len + 0.5 + dw * 0.3 < room && r.chance(0.5), two = does && !one, dh = Math.min(0.24, room / Math.max(1, dw)), top = y1 - y0, gap = Math.max(0.05, (top - nh - (two ? dh + 0.08 : 0)) / 2), foot = y0 + gap + (two ? dh + 0.08 : 0), nx = one ? x + (dw * 0.3 + 0.5) / 2 : x;
        word(b, f.name, nx, foot, face - 0.01, nh, u.hue); if (does) b.det(() => word(b, does, one ? nx - (nh * len) / 2 - 0.5 - (dw * 0.3) / 2 : x, one ? foot + (nh - 0.3) / 2 : y0 + gap * 0.9, face - 0.01, one ? 0.3 : dh, u.hue));
      }
      if (hasIcon) this.icon(f.icon!, l - 0.25 - ih / 2, (y0 + y1) / 2, face - 0.03, ih, neon ? u.hue : lighten(u.hue, 0.55));
    }
    this.cover(u, f.cover, y0 - 0.04);
  }
  private window(u: Unit): void {
    const { f, l, q, w, mid, Y, hue, r } = u, b = this.b, flip = r.chance(0.5), M = (a: number, c: number): [number, number] => (flip ? [c, a] : [a, c]), big = w > 9;
    switch (f.look) {
      case 'counter': this.pane(l, q, 0, Y, 0, 0.36, 5.64, 0.12, 2.98, u); break;
      case 'kitchen': this.riser(u, 0.95, false); this.pane(l, q, 0.95, Y, 0, ...M(0.5, 5.5), 0.93, 2.42, u); break;
      case 'hatch': { this.riser(u, Y); const k = flip ? -1 : 1, x0 = mid + k * w * 0.08, hw = w * 0.36; this.pane(x0 + hw, x0 - hw, 1.12, Y - 0.32, 0, ...M(1.2, 4.7), 1.3, 2.4, u, 0.0); b.quad({ x: x0 + hw + 0.15, y: 1.08, z: -0.5 }, { x: x0 - hw - 0.15, y: 1.08, z: -0.5 }, { x: x0 - hw - 0.15, y: 1.12, z: 0 }, { x: x0 + hw + 0.15, y: 1.12, z: 0 }, Look.chrome); this.flat(x0 + hw + 0.15, x0 - hw - 0.15, 0.98, 1.08, Look.metal, -0.5); break; }
      case 'bay': for (let i = 0, n = big ? 2 : 1; i < n; i++) this.pane(l - (w / n) * i, l - (w / n) * (i + 1), 0, Y, 2, 0.42, 5.66, 0.14, 2.98, u); break;
      case 'garage': if (big) { this.pane(l, mid + 0.2, 0, Y, 2, 0.42, 4.2, 0.14, 2.98, u); this.pane(mid - 0.2, q, 0, Y, 2, 4.2, 0.42, 0.14, 2.98, u); } else this.pane(l, q, 0, Y, 2, ...M(0.42, 4.2), 0.14, 2.98, u); break;
      case 'shelves': this.riser(u, 0.7); this.pane(l, q, 0.7, Y, 3, ...M(1.8, 4.24), 0.55, 2.88, u); break;
      case 'racks': this.pane(l, q, 0, Y, 3, 0.37, 3.04, 0.14, 2.98, u); break;
      case 'twin': { const k = w * 0.37; this.riser(u, Y); this.pane(l - 0.1, l - k, 0.62, Y - 0.12, 3, 1.82, 3.02, 0.55, 2.88, u, 0.0); this.pane(q + k, q + 0.1, 0.62, Y - 0.12, 3, 3.06, 4.24, 0.55, 2.88, u, 0.0); this.pane(mid + w * 0.1, mid - w * 0.1, 0.1, Y - 0.2, 2, 4.6, 5.46, 1.32, 2.76, u, 0.0); break; }
      case 'cabinets': this.pane(l, q, 0, Y, 1, 0.36, 5.64, 0.14, 2.98, u); break;
      case 'office': this.riser(u, 0.55, false); this.cells(u, Skin.ribbon(lighten(u.tone.col, 0.1), hue), 0.55, Y, 2, 4, 1, 0.38, 0.97); break;
      case 'deco': this.cells(u, Skin.deco(darken(hue, 0.55), hue), 0.06, Y, 4, 4, 2, 0.02, 0.98); break;
      case 'glass': this.cells(u, Skin.glass(0x2c4a6a, darken(hue, 0.1)), 0.1, Y, 8, 8, big ? 8 : 4, 0.03, 1); for (let i = 0; i < (big ? 3 : 1); i++) { const x = big ? l - w * (0.2 + i * 0.3) : mid + (flip ? 1 : -1) * w * 0.2; this.flat(x + 0.9, x - 0.9, 0.55, 0.8, glow(hue, 0.3), 0.01); this.flat(x + 0.9, x - 0.9, 0.14, 0.55, Look.black, 0.01); } break;
      case 'works': this.cells(u, Skin.warehouse(darken(hue, 0.6), hue), 0, Y, 4, 1, 2, 0.46, 0.9); break;
      case 'bars': this.riser(u, 0.7, false); this.pane(l, q, 0.7, Y, 3, ...M(1.8, 4.24), 0.55, 2.88, u); for (let i = 1; i < 9; i++) { const x = l - (w * i) / 9; this.flat(x + 0.045, x - 0.045, 0.7, Y, Look.black, -0.02); } this.flat(l, q, 1.75, 1.84, Look.black, -0.03); break;
      case 'laundry': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0xe8f4ff, 0.7), 0.2)); this.flat(l, q, 2.2, 2.32, glow(hue, 0.5), 0.01); const n = Math.round(w / 1.55), s = w / n; for (let i = 0; i < n; i++) { const x = l - s * (i + 0.5); this.flat(x + s * 0.45, x - s * 0.45, 0.2, 1.62, mat(0xc8ccda, { gloss: 0.4 }), 0.01); this.disc(x, 0.85, -0.01, 0.42, Look.metalDark, 8); this.disc(x, 0.85, -0.02, 0.3, glow(i % 3 === 1 ? 0xffd9a0 : hue, i % 3 === 2 ? 0.12 : 0.42), 6, i); } break; }
      case 'screens': { this.flat(l, q, 0, Y, Look.black); const n = Math.round(w / 1.5), s = w / n, p = r.pick(ADS); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) b.sign(l - s * i - 0.08, 0.0, l - s * (i + 1) + 0.08, 0.0, 0.42 + j * 0.82, 1.12 + j * 0.82, withMat(Screen.board, { glow: (i * 3 + j) % 7 === 2 ? 0.08 : 0.42 }), p); break; }
      case 'tank': { this.riser(u, 0.7, false); this.flat(l, q, 0.7, Y, glow(mixCol(hue, 0x1060c0, 0.45), 0.24)); this.flat(l, q, Y - 0.24, Y - 0.12, glow(0xd8f4ff, 0.4), 0.01); for (let i = 0; i < 5; i++) { const x = l - (w * (i + 0.6)) / 5.2, y = 1.05 + ((i * 7) % 5) * 0.3, k = i % 2 ? 1 : -1, s = 0.3 + (i % 3) * 0.1, m = glow([0xff8a30, 0xffd040, 0xff5a7a][i % 3], 0.5); this.shape(x, y, 0.0, k > 0 ? [[-s, 0], [0, -s * 0.5], [s * 0.6, 0], [0, s * 0.5]] : [[-s * 0.6, 0], [0, -s * 0.5], [s, 0], [0, s * 0.5]], m); this.shape(x - k * s * 0.5, y, 0.0, k > 0 ? [[0, 0], [s * 0.5, -s * 0.4], [s * 0.5, s * 0.4]] : [[0, 0], [-s * 0.5, s * 0.4], [-s * 0.5, -s * 0.4]], m); } break; }
      case 'fruit': { this.pane(l, q, 0, Y, 3, ...M(1.8, 4.24), 0.4, 2.88, u); const n = Math.round(w / 1.2), s = (w - 0.4) / n, C = [0xff5a30, 0xffc030, 0x7ad040, 0xd03a6a, 0xff9a40, 0x4ab060]; for (let i = 0; i < n; i++) { const x = l - 0.2 - s * i, e = x - s + 0.08; b.quad({ x, y: 0.62, z: -0.95 }, { x: e, y: 0.62, z: -0.95 }, { x: e, y: 1.02, z: -0.15 }, { x, y: 1.02, z: -0.15 }, mat(C[(i * 5 + (flip ? 2 : 0)) % 6], { layer: 15, m: 1.5, col2: lighten(C[(i * 5 + (flip ? 2 : 0)) % 6], 0.4), gloss: 0.3 })); } this.flat(l - 0.2, q + 0.2, 0, 0.62, withMat(Look.wood, {}), -0.96); break; }
      case 'lamps': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0x8a4a20, 0.6), 0.12)); this.flat(l, q, 0, 0.6, Look.wood, 0.01); const n = Math.round(w / 1.15); for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n, y = 1.3 + ((i * 5) % 4) * 0.33, s = 0.2 + ((i * 3) % 3) * 0.06; this.flat(x + 0.02, x - 0.02, y, Y, Look.black, 0.01); this.disc(x, y, 0.0, s, glow(i % 4 === 1 ? 0xffffff : hue, 0.62), 6, i % 2 ? 0.5 : 0); } break; }
      case 'notices': { this.pane(l, q, 0, Y, 2, ...M(4.6, 5.46), 1.32, 2.24, u); const n = Math.round(w / 1.3), s = w / n, k = r.int(0, 3); for (let i = 0; i < n; i++) { const x = l - s * (i + 0.5), y = 0.75 + (i % 2) * 0.22; b.sign(x + 0.5, 0.0, x - 0.5, 0.0, y, y + 1.4, withMat(Screen.poster, { glow: 0.3 }), POSTERS[(k + i) % 4]); } break; }
      case 'dummies': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0xffd8b0, 0.55), 0.2)); this.flat(l, q, 0, 0.42, mat(darken(hue, 0.5), { gloss: 0.3 }), 0.01); const n = Math.round(w / 1.5), C = [darken(hue, 0.45), 0x2a2440, lighten(hue, 0.25)]; // coats on stands: shoulders, waist, hem
        for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n, k = 1 + ((i * 3) % 4) * 0.05, m = mat(C[(i + (flip ? 1 : 0)) % 3], { gloss: 0.2 }); this.shape(x, 0.42, 0.0, [[-0.04, 0], [0.04, 0], [0.04, 0.6], [-0.04, 0.6]], Look.black); this.shape(x, 0.42, -0.01, [[-0.4 * k, 0.55], [0.4 * k, 0.55], [0.2, 1.1], [0.36, 1.62 * k], [0.12, 1.78 * k], [-0.12, 1.78 * k], [-0.36, 1.62 * k], [-0.2, 1.1]], m); this.disc(x, 0.42 + 1.95 * k, 0.0, 0.13, Look.black, 6); } break; }
      case 'swatch': { const wood = f.does === 'MUSIC', nx = Math.round(w / (wood ? 0.95 : 0.8)), ny = wood ? 3 : 4, s = w / nx, t = (Y - 0.5) / ny, C = [0xff4a4a, 0xffb030, 0xffe060, 0x60d060, 0x30c0d0, 0x4070ff, 0xb060ff, 0xff70b0, 0xf0f0ff]; this.flat(l, q, 0, Y, mat(0x1c1a2c, { gloss: 0.2 })); // tins, jars, sleeves, socks: rows of colours
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = l - s * i, y = 0.42 + t * j, k = (i * 4 + j * 7 + (flip ? 3 : 0)) % 9; if ((i * 5 + j * 3) % 11 !== 4) this.flat(x - s * 0.12, x - s * 0.88, y, y + t * (wood ? 0.86 : 0.7), glow(C[k], 0.2 + (k % 3) * 0.06), 0.01); } break; }
      case 'plates': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0x203058, 0.8), 0.16)); const n = Math.round(w / 0.95); for (let j = 0; j < 3; j++) { this.flat(l, q, 0.5 + j * 0.8, 0.56 + j * 0.8, Look.black, 0.0); for (let i = 0; i < n; i++) if ((i * 3 + j * 5) % 7 !== 2) this.disc(l - (w * (i + 0.5)) / n, 0.88 + j * 0.8, 0.01, 0.31, glow((i + j) % 3 ? 0xf0f4ff : hue, 0.34), 6, j * 0.4); } break; }
      case 'rolls': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0x5a3010, 0.6), 0.14)); const n = Math.round(w / 0.5), C = [hue, 0xd8a040, 0x3a7a8a, 0xb04a7a, 0x6a8a40, 0xe8d8b0, 0x5a4a9a]; for (let i = 0; i < n; i++) { const x = l - 0.1 - ((w - 0.2) * i) / n, m = mat(C[(i * 3 + (flip ? 2 : 0)) % 7], { layer: 3, m: 1.4, col2: darken(C[(i * 3 + (flip ? 2 : 0)) % 7], 0.35) }), t = 1.7 + ((i * 7) % 5) * 0.22; this.flat(x, x - 0.4, 0.05, t, m, 0.0); this.flat(x - 0.06, x - 0.34, t, t + 0.06, Look.black, 0.0); } break; }
      case 'blinds': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0xffd8a0, 0.6), 0.32)); for (let y = 0.3; y < Y - 0.1; y += 0.34) this.flat(l - 0.05, q + 0.05, y, y + 0.22, mat(darken(hue, 0.35), { gloss: 0.3 }), 0.0); break; }
      case 'balloons': { this.flat(l, q, 0, Y, glow(mixCol(hue, 0xfff0e0, 0.6), 0.16)); const n = Math.round(w / 0.8), C = [0xff4060, 0xffc030, 0x40c0ff, 0x70e060, 0xff80d0, 0xa070ff]; for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n, y = 1.35 + ((i * 7) % 5) * 0.27; this.flat(x + 0.015, x - 0.015, 0.2, y, Look.black, 0.01); this.disc(x, y, 0.0, 0.34, glow(C[(i * 5 + (flip ? 2 : 0)) % 6], 0.42), 8); } break; }
      case 'market': this.pane(l, mid, 0, Y, 3, 0.37, 5.63, 0.14, 2.98, u); this.pane(mid, q, 0, Y, 3, ...M(1.8, 4.24), 0.4, 2.88, u); break;
      case 'arcade': { const k = w / 3; this.pane(l, l - k, 0, Y, 1, 0.4, 2.2, 0.14, 2.98, u); this.pane(l - k, q + k, 0, Y, 1, 0.36, 5.64, 0.14, 2.98, u); this.pane(q + k, q, 0, Y, 1, 3.76, 5.6, 0.14, 2.98, u); const m = Shops.mat(1, 0x4a4660, hue); b.sign(l, -0.36, q, -0.36, Y - 0.16, Y + 0.02, m, BULBS); for (const x of [l, l - k, q + k, q]) this.flat(x + 0.09, x - 0.09, 0, Y, glow(hue, 0.6), -0.04); break; }
      case 'carwash': {
        this.flat(l, q, 0, Y, mat(0x101422, { gloss: 0.7 })); this.flat(l - 0.6, q + 0.6, Y - 0.35, Y - 0.22, glow(0xd8f4ff, 0.55), 0.01); const C = [hue, 0xe8f0ff, darken(hue, 0.3)]; // brushes, strips of cloth, stripes on the posts
        for (const [x, i] of [[l - w * 0.2, 0], [l - w * 0.36, 1], [q + w * 0.2, 2]] as const) b.cyl(x, 0.1, -0.12, 0.62, 2.45, mat(C[i], { layer: 11, m: 0.5, col2: lighten(C[i], 0.3), kind: 14 }), { seg: 7, cap: false });
        for (let i = 0; i < 6; i++) { const x = mid - w * 0.02 - i * 0.5; b.wall(x, -0.1, x - 0.42, -0.1, 0.55, Y - 0.2, mat(C[i % 3], { kind: 14, glow: 0.12 })); } for (const x of [l, q + 0.4]) b.wall(x, -0.14, x - 0.4, -0.14, 0, Y, Look.hazard); break;
      }
    }
  }
  /** A lit white board over the doors with black letters on it, running bulbs, and the name standing above. */
  private cinema(u: Unit, h: number): void {
    const { f, l, q, w, mid, hue } = u, b = this.b, out = 1.7, y0 = 2.95, y1 = 3.95, bulbs = Shops.mat(1, 0x4a4660, hue);
    this.cells(u, Skin.deco(darken(hue, 0.6), HUE.amber), 0.06, y0, 4, 4, 4, 0.02, 0.98); for (const k of [0, 1]) b.sign(k ? q + 1.7 : l - 0.3, -0.02, k ? q + 0.3 : l - 1.7, -0.02, 0.7, 2.6, withMat(Screen.poster, { glow: 0.36 }), POSTERS[(k * 3) % 4]);
    b.box(mid, y0, -out / 2, w, y1 - y0, out, Look.metalDark, { bottom: true, skipBack: true }); this.flat(l - 0.12, q + 0.12, y0 + 0.16, y1 - 0.16, glow(0xfff0d0, 0.3), -out - 0.02); b.sign(l, -out - 0.03, q, -out - 0.03, y0, y0 + 0.14, bulbs, BULBS); b.sign(l, -out - 0.03, q, -out - 0.03, y1 - 0.14, y1, bulbs, BULBS);
    b.quad({ x: l, y: y0 - 0.01, z: 0 }, { x: q, y: y0 - 0.01, z: 0 }, { x: q, y: y0 - 0.01, z: -out }, { x: l, y: y0 - 0.01, z: -out }, glow(0xffc070, 0.3)); const th = Math.min(0.46, (w - 0.7) / textW(f.does) / 1.45); strokes(b, f.does, mid, (y0 + y1) / 2 - th / 2, -out - 0.04, Math.min(0.46, ((w - 0.7) * 6) / ([...f.does].reduce((s, c) => s + adv(c), 0) - 1.4)), 0.11, Look.black);
    const nh = Math.min(1.1, (w - 1) / textW(f.name)), y = Math.max(h, y1) + 0.1; b.sign(l - 0.2, -0.75, q + 0.2, -0.75, y, y + nh + 0.36, Shops.mat(0, 0x4a4660, hue), PLAIN); b.wall(q + 0.2, -0.72, l - 0.2, -0.72, y, y + nh + 0.36, Look.metalDark); word(b, f.name, mid, y + 0.18, -0.77, nh, hue);
  }
  private closed(u: Unit, h: number): void {
    const { f, l, q, w, mid, hue, r } = u, b = this.b, top = h - 0.12, spray = mat(hue, { gloss: 0.1 });
    if (f.look === 'shut') {
      const tag = f.name.startsWith('TAG'), base = tag ? Look.shutter.col : [0x70748a, 0x5a6a88, 0x7a5a62, 0x566e6a, 0x7a6a50][r.int(0, 4)]; b.sign(l, 0.0, q, 0.0, 0, 3.1, mat(base, { layer: 18, m: 1, col2: tag ? hue : darken(base, 0.12), gloss: 0.3 }), [0, 0, Math.max(1, Math.round(w / 3)), 1]);
      this.flat(l, q, 3.1, top, withMat(Look.metalDark, { col: darken(hue, 0.78) })); if (!tag) { const s = Math.min(1.05, ((w - 0.8) * 6) / ([...f.name].reduce((k, c) => k + adv(c), 0) - 1.4)); strokes(b, f.name, mid + r.range(-0.2, 0.2), 1.75 - s / 2, -0.02, s, s * 0.14, spray); }
      if (r.chance(0.6)) this.flat(l - 0.4, q + 0.4, 3.32, 3.42, Tube[r.pick(WARM)], -0.08);
    } else if (f.look === 'half') { // somebody is still in there
      this.pane(l, q, 0, 1.2, 3, 1.8, 4.24, 0.55, 1.5, u); b.sign(l, 0.0, q, 0.0, 1.2, 3.1, mat(0x70748a, { layer: 18, m: 1, col2: 0x606478, gloss: 0.3 }), [0, 0.02, Math.max(1, Math.round(w / 3)), 0.62]); this.flat(l, q, 1.14, 1.24, Look.hazard, -0.02); this.flat(l, q, 3.1, top, withMat(Look.metalDark, { col: darken(hue, 0.7) })); const m = f.name === 'HALF A' ? 'NEARLY' : 'CLOSING'; strokes(b, m, mid, 3.35, -0.02, 0.5, 0.085, glow(hue, 0.6));
    } else { // boarded up: planks, posters, one word
      this.flat(l, q, 0, top, mat(0x6a5040, { layer: 16, m: 3, col2: darken(hue, 0.45), gloss: 0.1 }), 0.0); if (f.name.startsWith('POSTERS')) { const n = Math.floor(w / 1.35), k = f.name === 'POSTERS A' ? 0 : 2; for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n; b.sign(x + 0.58, -0.02, x - 0.58, -0.02, 0.85 + (i % 2) * 0.1, 2.5 + (i % 2) * 0.1, Screen.poster, POSTERS[(k + i) % 4]); } } else strokes(b, f.name, mid, 1.3, -0.02, Math.min(1.1, (w - 0.8) / 5.2), 0.15, spray);
      this.flat(l - 0.5, q + 0.5, 3.3, 3.4, Tube[r.pick(WARM)], -0.08);
    }
  }
}

