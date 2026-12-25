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
import { canvas, darken, lighten, mixCol, type, typeW, type GroundOpts } from './kit';
import { Led, Look, Pics, Screen, Shops, Skin, type AtlasRect } from './looks';
import { boxW, boxWord, canBend, GAS, gasOf, mastSign, pipe, placeRng, shine, tallWord, tubes, tubeW, type Gas } from './neon';

// ------------------------------------------------------------------ which windows are cut from the same picture
const KIN: Record<string, readonly string[]> = { car: ['bay', 'garage', 'grip'], pots: ['counter', 'kitchen', 'hatch', 'slurp'], shelf: ['shelves', 'racks', 'twin', 'bars', 'fruit', 'market', 'owl'], games: ['cabinets', 'arcade', 'tilt'], paper: ['notices', 'boards'], grid: ['screens', 'lamps'] }, FAMILY = new Map(Object.entries(KIN).flatMap(([k, l]) => l.map((q) => [q, k] as const))), kinOf = (look: string): string => FAMILY.get(look) ?? look;

// ------------------------------------------------------------------ colours
/** Paint of shop fronts, in the names of the list below: brick red, rust, ochre, olive, bottle green, petrol, navy, burgundy... */
const HUE = { red: 0x9c2f24, orange: 0xb4531e, amber: 0xb07a1e, yellow: 0xc0942a, lime: 0x626c2c, green: 0x27563a, teal: 0x1c5654, cyan: 0x235a72, blue: 0x213a66, violet: 0x3c3a40, magenta: 0x742238, pink: 0xa8685c, cream: 0x7d6244, white: 0x4c5860 };
/** Four in ten boards are black or slate, whatever the shop would have liked: that is what streets look like now. */
const DARK = [0x1e2022, 0x26292b, 0x2c2a28, 0x23303a];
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
  // the arms of a T hang over the feet of its neighbours in the picture: two pieces
  T: [['T', 0, 1, 0.76, 1, 0, 1, 0.76, 1], ['T', 0.26, 0.76, 0, 0.78, 0.26, 0.76, 0, 0.78]],
  X: [['Y', 1, 0, 1, 0.42, 0, 0.95, 0, 0.5], ['Y', 0, 1, 0.42, 1, 0, 0.95, 0.5, 1]], K: [['I', 0, 1, 0, 1, 0, 1, 0, 1], ['Y', 0.5, 0, 1, 0.42, 0.27, 0.8, 0, 0.5], ['Y', 0.5, 1, 0.42, 1, 0.27, 0.8, 0.5, 1]],
  M: [['N', 0, 0.7, 0, 1, 0, 0.62, 0, 1], ['N', 0.7, 0, 0, 1, 0.62, 1.24, 0, 1]], W: [['Y', 0, 1, 0.36, 1, 0, 0.72, 0, 1], ['Y', 0, 1, 0.36, 1, 0.49, 1.21, 0, 1]], J: [['U', 0.5, 1, 0, 1, 0.5, 1, 0, 1], ['U', 0, 0.5, 0, 0.36, 0, 0.5, 0, 0.36]],
  '.': [['I', 0, 1, 0, 0.17, 0, 1, 0, 0.17]], '!': [['I', 0, 1, 0.27, 1, 0, 1, 0.27, 1], ['I', 0, 1, 0, 0.17, 0, 1, 0, 0.17]],
};
const partsOf = (ch: string): readonly Piece[] => PARTS[ch] ?? (CUT[ch] ? [[ch, 0, 1, 0, 1, 0, 1, 0, 1]] : []);
/** Width of a cut letter per metre of height. */ const wide = (ch: string): number => { const [k, a, b] = CUT[ch]; return (b - a) / BOARD[k].h; };
const widths = new Map<string, number>([[' ', 0.2]]), letterW = (ch: string): number => { let w = widths.get(ch); if (w === undefined) widths.set(ch, (w = partsOf(ch).reduce((m, p) => Math.max(m, p[6] * wide(p[0])), 0) + 0.05)); return w; };
export const textW = (t: string): number => [...t].reduce((s, c) => s + letterW(c), 0) - 0.05;
const paint = new Map<number, Mat>(), LEAN = 0;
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
  b.whole(() => { for (let i = 0; i < text.length; i++) {
    const w = letterW(text[i]) * h, foot = up ? y - i * h * 1.13 : y, left = x - (up ? -(w - 0.05 * h) / 2 : px); px += w;
    for (const c of cutsOf(text[i])) {
      const key = hue * 4 + c.k, l = left - c.x0 * h, q = left - c.x1 * h, lo = c.y0 * h, hi = c.y1 * h, t = c.uv; let m = paint.get(key); if (!m) paint.set(key, (m = Shops.mat(BOARD[c.k].i, 0x8a8a88, lin(hue, BOARD[c.k].k))));
      const n = b.vert(s, l - LEAN * lo, foot + lo, z, 0, 0, -1, t[0], t[1], m, 1); b.vert(s, q - LEAN * lo, foot + lo, z, 0, 0, -1, t[2], t[3], m, 1); b.vert(s, q - LEAN * hi, foot + hi, z, 0, 0, -1, t[4], t[5], m, 1); b.vert(s, l - LEAN * hi, foot + hi, z, 0, 0, -1, t[6], t[7], m, 1); b.tri(s, n, n + 1, n + 2); b.tri(s, n, n + 2, n + 3);
    }
  } });
}
export const strokeW = typeW;
/** Letters without a board: names over doors, words on walls and shutters. `thick` belongs to older days, the typeface has its own weight. */
export function strokes(b: WorldBuilder, text: string, x: number, y: number, z: number, h: number, _thick: number, m: Mat, up = false): void { type(b, text, x, y, z, h, m, up, true); }

// ------------------------------------------------------------------ the shops
type Cover = 'none' | 'slope' | 'stripes' | 'shell' | 'canopy' | 'flags';
type Icon = 'ring' | 'balls' | 'clock' | 'fish' | 'specs' | 'brolly' | 'note' | 'key' | 'hat' | 'cup' | 'tooth' | 'leaf' | 'slice' | 'snip' | 'heart' | 'wheel' | 'bowl' | 'cat' | 'palm' | 'arrow' | 'bolt' | 'star';
type LookId = 'slurp' | 'tilt' | 'grip' | 'owl' | 'counter' | 'kitchen' | 'hatch' | 'bay' | 'garage' | 'shelves' | 'racks' | 'twin' | 'cabinets' | 'office' | 'deco' | 'glass' | 'works' | 'bars' | 'laundry' | 'screens' | 'fruit' | 'lamps' | 'notices' | 'dummies' | 'carwash' | 'cinema' | 'arcade' | 'market' | 'shut' | 'boards' | 'half';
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
OFF THE SCALE|FISH|shelves|cyan teal|stripes|fish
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
RUG PULL|CARPETS|glass|red|none
WATCH IT DRY|PAINT|racks|lime magenta|none
MIND THE PANE|WINDOWS|works|cyan|none
NOPE MUTUAL|INSURANCE|office|blue red|none|brolly
MAYBE TOMORROW|GYM|glass|red lime|none|clock
ELSEWHERE|TRAVEL|notices|cyan orange|slope|palm
SPOILER ALERT|BOOKS|racks|red|canopy
BROKEN RECORDS|MUSIC|racks|violet|none|note
SOME ASSEMBLY|TOYS|twin|yellow cyan|stripes|star
ONE SCREW LOOSE|TOOLS|bay|orange|slope
SMASHING PLATES|CHINA|shelves|white magenta|none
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
SMALL POND|FISH TANKS|shelves|blue|none|fish
KEY ISSUE|LOCKS|hatch|yellow|slope|key
WATTS WRONG|ELECTRICS|lamps|yellow cyan|slope|bolt
DRIP|PLUMBER|works|blue|none
LAST RESORT|HOTEL|deco|magenta cyan|canopy|palm
BURNT OUT|CANDLES|lamps|amber|shell
LOOK AT YOU|MIRRORS|glass|violet|canopy
LET DOWN|BALLOONS|twin|red|shell|heart
MIND THAT WALL|DRIVING LESSONS|notices|red|none|arrow
KNEW YOU WOULD|FORTUNES|deco|violet green|slope|cat
HOLD STILL|PHOTOS|notices|pink|none
STICKY|SWEETS|racks|pink lime|stripes
PAPER JAM|PRINTS|office|cyan|none
SECOND SOCK|SOCKS|racks|lime|slope
NEARLY OLD|JUNK|bars|amber|stripes
FLAT BATTERY|BATTERIES|racks|lime|none|bolt
SOLE SURVIVOR|COBBLER|hatch|green|none
TWO LEFT FEET|DANCE CLASS|glass|magenta|flags|note
NO REFUNDS|GIFTS|shelves|red|stripes|heart
THIS WAY UP|BOXES|works|orange|none|arrow
SHORT CIRCUIT|RADIOS|screens|green|slope|bolt
NINE LIVES|CATS|racks|teal|shell|cat
WILL IT FIT|T SHIRTS|dummies|orange|canopy
TOTAL ECLIPSE|BLINDS|office|violet|slope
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

/** One unit while it is being built: from l (viewer's left) to q, window from 0.16 to Y. hue = its paint, board = colour of the board with the name. */
/** How a shop gives its name at night: tubes of glass, letters lit from inside, or paint with a lamp on it. */
type Way = 'tube' | 'box' | 'paint';
interface Unit { f: Front; l: number; q: number; w: number; mid: number; Y: number; hue: number; board: number; tone: Mat; r: Rng; /** Colour of its light, and what carries it. */ gas: Gas; way: Way; /** Dice for the night only: r keeps its row. */ n: Rng }
/** The glass stands this far behind the building line. */
/** Letters of milk glass with a lamp inside. */
const LIT = Object.fromEntries((Object.keys(GAS) as Gas[]).map((g) => [g, mat(lighten(GAS[g].tube, 0.06), { kind: 7, glow: 0.5, gloss: 0.5 })])) as Record<Gas, Mat>;
const BACK = 0.2, INK = glow(0xefe9dc, 0.42), SPRAY = [0x3b4a56, 0x6a3a34, 0x46503c, 0xb8b2a4, 0x2f3338], TRIM = Look.frame;
/** Without the poster and the advert that carry the working title of the game. */
const POSTERS = Pics.posters.slice(1), ADS = Pics.billboards.filter((_, i) => i !== 1);
const PLAIN: AtlasRect = [1.25 / 6, 3.08 / 4, 1.45 / 6, 3.66 / 4], BULBS: AtlasRect = [0.4 / 6, 3.64 / 4, 5.6 / 6, 3.72 / 4], JAMB = 0.22;

/** What is at the back of the shop once the glass is gone (shopglass.ts): the counter, the arcade, the garage; everybody else has shelves. */
const PICTURE: Record<string, number> = { pots: 0, games: 1, car: 2, works: 2, cinema: 1 };

export class Shopfronts {
  /** Everything handed out so far, for checks. */
  readonly placed: { name: string; look: LookId; x: number; z: number; block: string }[] = []; private byName = new Map<string, { x: number; z: number }[]>(); private taken = new Map<string, Set<string>>(); private blades: { x: number; z: number; id: string }[] = []; /** Tall signs over the street, and the street this row looks at. */ private masts: { x: number; z: number; word: string }[] = []; private road: string | undefined;
  /** The row that is being built is one people stop at: everything on it. */ private full = true;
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
    this.full = full; const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), h = o.h ?? 4.3, head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), tone = o.tone ?? Look.concrete, A = b.world((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2), r = new Rng(Math.round(A.x * 71) * 7919 + Math.round(A.z * 53));
    // widths first: mostly 6 to 8.5 m, now and then a big one
    const W: number[] = [], ends = [a, c].map(([x, z]) => { const p = b.world(x, 0, z); return this.corner(p.x, p.z); }), big = L > 18 && (ends[0] || ends[1]) && r.chance(0.4) ? r.range(10.4, 11.6) : 0; // arcades belong on corners
    for (let left = L - big; left > 0.01; ) { let w = left < 9 ? left : left > 20 && r.chance(0.16) ? r.range(10.5, 12.5) : left > 10.4 && left < 12.6 && r.chance(0.4) ? left : r.range(6.2, 8.6); if (left - w < 5.4 && left - w > 0.01) w = left > 14 ? left - 6.4 : left / 2; W.push(w); left -= w; }
    if (big) { if (ends[0]) W.unshift(big); else W.push(big); }
    b.at((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, head, () => {
      const inn = b.world(0, 0, 4), B = blockAt(inn.x, inn.z), block = B ? `b${own().blocks.indexOf(B)}` : `o${Math.floor(inn.x / 150)},${Math.floor(inn.z / 150)}`; let l = L / 2, dark = true;
      { const e = b.world(0, 0, -9); this.road = own().g.nearestLane({ x: e.x, y: e.y, z: e.z }, 34, undefined, true)?.lane.road; } let gas: Gas | undefined;
      const wide = r.range(0.42, 0.66), out = r.range(0.1, 0.24) , pier = (x: number): void => { this.rib(x, wide, 0.32 + out, 0, h, tone, 0.32); if (full) this.rib(x, wide + 0.06, 0.36 + out, 0, 0.6, Look.granite, 0.32); };
      b.until(120, () => b.wall(L / 2, 0.32, -L / 2, 0.32, 0, h, Look.gloom, 0, 0.45)); pier(L / 2 - wide / 2); pier(-L / 2 + wide / 2);
      // one step along the whole front, from the pavement to the glass
      b.until(120, () => { b.wall(L / 2, -0.03, -L / 2, -0.03, 0, 0.17, Look.granite, 0, 0.5); b.quad({ x: L / 2, y: 0.17, z: -0.03 }, { x: -L / 2, y: 0.17, z: -0.03 }, { x: -L / 2, y: 0.17, z: 0.32 }, { x: L / 2, y: 0.17, z: 0.32 }, Look.granite, 0, 0, L / 3, 0.1, 0.9, 0.35); });
      W.forEach((w, i) => {
        const q = l - w, mid = (l + q) / 2, at = b.world(mid, 0, 0); dark = !dark && w < 9.4 && r.chance(0.17); if (i === 0 && W.length < 3) dark = false;
        const f = this.deal(at.x, at.z, block, w, dark, r), hue = HUE[r.pick(f.hues)];
        const u: Unit = { f, l: l - JAMB, q: q + JAMB, w: w - JAMB * 2, mid, Y: 3, hue, board: r.chance(0.4) ? r.pick(DARK) : hue, tone, r, n: placeRng(at.x, at.z), gas: 'amber', way: 'paint' }; { const n = u.n, k = n.next(); gas = u.gas = gasOf(this.road, n, gas); u.way = k < (full ? 0.4 : 0.12) ? 'tube' : k < (full ? 0.8 : 0.62) ? 'box' : 'paint'; } this.unit(u, h); if (!dark && f.look !== 'carwash') b.pane(u.l, u.q, u.Y - 0.05, PICTURE[kinOf(f.look)] ?? 3, hue); if (dark) { /* closed: no light, which makes its neighbours shine */ } else if (full || i % 2 === 0 || w > 9) { const own_ = u.way !== 'paint' || !!f.pic; b.lamp({ x: mid, y: 2.4, z: own_ ? -3.4 : -1.8, color: own_ ? GAS[u.gas].lamp : mixCol(hue, Led.warm, 0.8), intensity: own_ ? (u.gas === 'red' || u.gas === 'magenta' ? 1.1 : 1.4) : full ? 0.6 : 0.75, radius: own_ ? 11.5 : full ? 8 : 9.5 }); }
        if (i) pier(l);
        if (o.signs !== false && !dark && r.chance(full ? 0.22 : 0.085)) this.blade(f, l, r); l = q;
      });
      b.wall(L / 2, -0.06, -L / 2, -0.06, h - 0.31, h, tone, 0, 0.75); if (o.signs !== false && (o.top ?? 0) > 15 && L > 11) this.mast(L, o.top!);
    });
  }
  /** Now and then a tall upright sign at the end of a house, so that every street has a few colours over the heads of the cars. */
  private mast(L: number, top: number): void {
    const b = this.b, c = b.world(0, 0, 0), n = placeRng(c.x, c.z, 3), side = n.chance(0.5) ? 1 : -1; if (!n.chance(this.full ? 0.7 : 0.34)) return;
    for (const s of [side, -side]) { const x = s * (L / 2 - 0.25), p = b.world(x, 0, -1), far = (l: readonly { x: number; z: number }[], d: number): boolean => l.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > d); if (!far(this.masts, 36) || !far(this.blades, 3)) continue; const gas = gasOf(this.road, n), word = tallWord(n, this.masts.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 260).map((q) => q.word)), h = Math.min(0.92, (top - 9) / (word.length * 1.32 + 1)); if (h < 0.5) return; mastSign(b, x, 5.9, 0, word, h, gas, gasOf(this.road, n, gas)); this.masts.push({ x: p.x, z: p.z, word }); return; }
  }

  // ---------------------------------------------------------------- small parts
  /** Upright pier: left, front and right face, from z outwards. */
  private rib(x: number, w: number, d: number, y0: number, y1: number, m: Mat, z: number): void { const b = this.b, h = w / 2; b.wall(x + h, z - d, x - h, z - d, y0, y1, m, d, 0.7); b.until(60, () => { b.wall(x + h, z, x + h, z - d, y0, y1, m, 0, 0.6); b.wall(x - h, z - d, x - h, z, y0, y1, m, d + w, 0.6); }); }
  /** Board over the window with the plain part of a painted one on its face: it stands out from the wall, with a dark underside. */
  private board(u: Unit, y0: number, y1: number, z: number): void { const b = this.b, l = u.l + JAMB - 0.02, q = u.q - JAMB + 0.02; b.sign(l, z, q, z, y0, y1, Shops.mat(0, 0x8a8a88, u.board), PLAIN); const m = mat(darken(u.board, 0.2), { gloss: 0.3 }); b.until(60, () => { b.quad({ x: q, y: y0, z }, { x: l, y: y0, z }, { x: l, y: y0, z: 0.3 }, { x: q, y: y0, z: 0.3 }, m, 0, 0, 1, 1, 0.5, 0.25); if (z < -0.2) { b.wall(l, 0, l, z, y0, y1, m); b.wall(q, z, q, 0, y0, y1, m); } }); }
  /** Cut-out of a shop picture, in metres of that picture. Swap x0 and x1 to mirror it (only where nothing is written). */
  private pane(l: number, q: number, y0: number, y1: number, shop: number, x0: number, x1: number, v0: number, v1: number, u: Unit, z = 0.03): void { this.b.sign(l, z, q, z, y0, y1, Shops.mat(shop, u.tone.col, u.hue), [x0 / 6, v0 / 4, x1 / 6, v1 / 4]); }
  private flat(l: number, q: number, y0: number, y1: number, m: Mat, z = 0.03): void { this.b.wall(l, z, q, z, y0, y1, m); }
  /** Windows of the big facades at street level: n cells wide, from one storey of the picture. Drawn as a shop, not as a WINDOW: the shader keeps four in ten of those dark. */
  private cells(u: Unit, skin: Mat, y0: number, y1: number, cols: number, rows: number, n: number, lo: number, hi: number): void { const c = u.r.int(0, cols - 1), j = u.r.int(0, rows - 1); this.b.sign(u.l, 0.03, u.q, 0.03, y0, y1, withMat(skin, { kind: 0, glow: 0.8, seed: 0, gloss: 0.4 }), [c / cols, (j + lo) / rows, (c + n) / cols, (j + hi) / rows]); }
  /** Slim frames of dark metal in front of what has no window of its own. */
  private glazing(u: Unit, y0: number, y1: number): void { const n = Math.max(2, Math.round(u.w / 1.9)); this.b.whole(() => { for (let i = 0; i <= n; i++) { const x = u.l - 0.04 - ((u.w - 0.08) * i) / n; this.flat(x + 0.04, x - 0.04, y0, y1, TRIM, -0.06); } this.flat(u.l, u.q, y1 - 0.08, y1, TRIM, -0.06); this.flat(u.l, u.q, y0, y0 + 0.1, TRIM, -0.06); }); }
  private riser(u: Unit, top: number, wood = true): void { this.flat(u.l, u.q, 0, top, wood ? mat(darken(u.hue, 0.25), { layer: 16, m: 3, col2: darken(u.hue, 0.45), gloss: 0.15 }) : Look.granite); if (top < 1.5 && this.full) this.flat(u.l, u.q, top - 0.07, top, TRIM, 0.0); }
  /** Flat shape facing the street: corners counter-clockwise for the viewer, x to the viewer's right. */
  private shape(x: number, y: number, z: number, p: readonly (readonly [number, number])[], m: Mat): void { const P = (i: number): V3 => ({ x: x - p[i][0], y: y + p[i][1], z }), n = p.length; for (let i = 1; i + 1 < n; i += 2) this.b.quad(P(0), P(i), P(i + 1), P(Math.min(i + 2, n - 1)), m); }
  private disc(x: number, y: number, z: number, r: number, m: Mat, n = 8, a0 = 0): void { this.shape(x, y, z, Array.from({ length: n }, (_, i) => [Math.cos(a0 + (i / n) * Math.PI * 2) * r, Math.sin(a0 + (i / n) * Math.PI * 2) * r] as const), m); }
  private ring(x: number, y: number, z: number, r: number, t: number, m: Mat, n = 8): void { for (let i = 0; i < n; i++) { const P = (k: number, R: number): V3 => ({ x: x - Math.cos((k / n) * Math.PI * 2) * R, y: y + Math.sin((k / n) * Math.PI * 2) * R, z }); this.b.quad(P(i, r - t), P(i, r), P(i + 1, r), P(i + 1, r - t), m); } }
  private cover(u: Unit, kind: Cover, y: number): void {
    const b = this.b, l = u.l - 0.02, q = u.q + 0.02, A = canvas(darken(u.hue, 0.08)), under = canvas(darken(u.hue, 0.35)), B = canvas(0xd2ccbc), z0 = -0.14;
    const roll = (x0: number, x1: number, m: Mat, p: readonly (readonly [number, number])[]): void => { for (let i = 0; i + 1 < p.length; i++) b.quad({ x: x0, y: p[i][0], z: p[i][1] }, { x: x1, y: p[i][0], z: p[i][1] }, { x: x1, y: p[i + 1][0], z: p[i + 1][1] }, { x: x0, y: p[i + 1][0], z: p[i + 1][1] }, m, 0, 0, x0 - x1, 1.4); };
    const slope = [[y - 0.8, -1.4], [y - 0.62, -1.4], [y, z0]] as const, ends = (p: readonly (readonly [number, number])[]): void => { const [lo, hi] = [p[1], p[p.length - 1]]; { const k = b['sink']('world'); for (const x of [l, q]) { const s = x === l ? 1 : -1, n = b.vert(k, x, lo[0], lo[1], s, 0, 0, 0, 0, A, 0.9); b.vert(k, x, lo[0], hi[1], s, 0, 0, 1, 0, A, 0.7); b.vert(k, x, hi[0], hi[1], s, 0, 0, 1, 1, A, 1); s > 0 ? b.tri(k, n + 1, n, n + 2) : b.tri(k, n, n + 1, n + 2); } } b.until(60, () => b.quad({ x: q, y: lo[0] - 0.02, z: lo[1] }, { x: l, y: lo[0] - 0.02, z: lo[1] }, { x: l, y: hi[0] - 0.02, z: hi[1] }, { x: q, y: hi[0] - 0.02, z: hi[1] }, under, 0, 0, 3, 1, 0.7, 0.35)); };
    if (kind === 'slope') { roll(l, q, A, slope); ends(slope); }
    else if (kind === 'stripes') { const n = Math.max(7, Math.round(u.w / 1.3) * 2 + 1), w = (l - q) / n; b.det(() => { for (let i = 1; i < n; i += 2) b.quad({ x: l - i * w, y: slope[1][0] + 0.01, z: slope[1][1] - 0.01 }, { x: l - (i + 1) * w, y: slope[1][0] + 0.01, z: slope[1][1] - 0.01 }, { x: l - (i + 1) * w, y: slope[2][0] + 0.01, z: slope[2][1] - 0.01 }, { x: l - i * w, y: slope[2][0] + 0.01, z: slope[2][1] - 0.01 }, B); }); roll(l, q, A, slope); ends(slope); }
    else if (kind === 'shell') { const p = [[y - 0.9, -1.15], [y - 0.68, -1.14], [y - 0.2, -0.8], [y, z0]] as const; roll(l, q, A, p); ends(p); }
    else if (kind === 'canopy') { b.box((l + q) / 2, y - 0.16, -0.72, l - q, 0.16, 1.3, TRIM, { bottom: true, skipBack: true }); b.wall(l, -1.38, q, -1.38, y - 0.13, y - 0.09, u.way === 'paint' ? INK : LIT[u.gas]); b.det(() => { for (const x of [l - 0.3, q + 0.3]) b.beam(x, y, -1.2, x, y + 0.95, -0.1, 0.04, Look.metal); }); }
  }
  /** Outline of a trade in glass tube, about 1 m across, middle at x, y. */
  private icon(id: Icon, x: number, y: number, z: number, s: number, hue: number): void {
    const b = this.b, m = glow(hue, 0.5), w = glow(lighten(hue, 0.3), 0.55), P = (p: readonly (readonly [number, number])[], k = m): void => this.shape(x, y, z, p.map(([a, c]) => [a * s, c * s] as const), k), bar = (ax: number, ay: number, cx: number, cy: number, t = 0.09, k = m): void => { const l = Math.hypot(cx - ax, cy - ay), nx = (-(cy - ay) / l) * t * 0.5, ny = ((cx - ax) / l) * t * 0.5; P([[ax - nx, ay - ny], [cx - nx, cy - ny], [cx + nx, cy + ny], [ax + nx, ay + ny]], k); }, R = (cx: number, cy: number, r: number, k = m, t = 0.1, n = 12): void => this.ring(x - cx * s, y + cy * s, z, r * s, t * s, k, n);
    const pic = (r: AtlasRect, k = 0.5, c = 0xffffff): void => b.sign(x + s * k, z, x - s * k, z, y - s * 0.5, y + s * 0.5, withMat(Screen.sign, { col: c, glow: 0.6 }), r);
    switch (id) {
      case 'wheel': pic(Pics.icons[1]); break; case 'palm': pic(Pics.icons[0]); break; case 'bowl': pic(Pics.icons[2]); break; case 'cat': pic(Pics.icons[3]); break;
      case 'arrow': pic(Pics.tinted[0], 0.25, 0xf4ead8); break; case 'bolt': pic(Pics.tinted[1], 0.25, 0xf4ead8); break; case 'star': pic(Pics.tinted[2], 0.25, 0xf4ead8); break;
      case 'ring': R(0, 0, 0.46, m, 0.24, 14); break;
      case 'balls': for (const [a, c] of [[-0.28, 0.2], [0.28, 0.2], [0, -0.26]]) this.disc(x - a * s, y + c * s, z, 0.21 * s, m, 9); break;
      case 'clock': R(0, 0, 0.48, m, 0.08, 14); bar(0, -0.04, 0, 0.34, 0.08, w); bar(0, 0, 0.24, -0.1, 0.08, w); break;
      case 'fish': P([[-0.5, 0], [-0.1, -0.26], [0.26, 0], [-0.1, 0.26]]); P([[0.16, 0], [0.5, -0.24], [0.5, 0.24]]); break;
      case 'specs': R(-0.27, 0, 0.24, m, 0.07); R(0.27, 0, 0.24, m, 0.07); bar(-0.06, 0.04, 0.06, 0.04); break;
      case 'brolly': P([[-0.5, 0.02], [0.5, 0.02], [0.36, 0.34], [0, 0.48], [-0.36, 0.34]]); bar(0, 0.05, 0, -0.42, 0.07, w); bar(0, -0.42, 0.16, -0.42, 0.07, w); break;
      case 'note': this.disc(x + 0.2 * s, y - 0.34 * s, z, 0.17 * s, m, 8); this.disc(x - 0.3 * s, y - 0.26 * s, z, 0.17 * s, m, 8); bar(-0.07, -0.34, -0.07, 0.4); bar(0.43, -0.26, 0.43, 0.48); bar(-0.1, 0.38, 0.46, 0.46, 0.16); break;
      case 'key': R(-0.28, 0, 0.22, m, 0.1); bar(-0.08, 0, 0.5, 0); bar(0.3, 0, 0.3, -0.2); bar(0.45, 0, 0.45, -0.24); break;
      case 'hat': P([[-0.5, -0.3], [0.5, -0.3], [0.5, -0.18], [-0.5, -0.18]]); P([[-0.28, -0.18], [0.28, -0.18], [0.32, 0.42], [-0.32, 0.42]]); bar(-0.28, -0.1, 0.28, -0.1, 0.1, w); break;
      case 'cup': P([[-0.34, 0.12], [-0.24, -0.4], [0.16, -0.4], [0.26, 0.12]]); R(0.32, -0.1, 0.17, m, 0.07, 9); bar(-0.16, 0.22, -0.08, 0.46, 0.06, w); bar(0.04, 0.22, 0.12, 0.46, 0.06, w); break;
      case 'tooth': P([[0, 0.3], [-0.3, 0.42], [-0.4, 0.1], [-0.24, -0.44], [-0.1, -0.06], [0.1, -0.06], [0.24, -0.44], [0.4, 0.1], [0.3, 0.42]], w); break;
      case 'leaf': P([[-0.4, -0.36], [0.1, -0.34], [0.4, 0.4], [-0.32, 0.12]]); bar(-0.5, -0.46, 0.2, 0.2, 0.05, w); break;
      case 'slice': P([[0, -0.46], [0.36, 0.26], [-0.36, 0.26]]); bar(-0.42, 0.33, 0.42, 0.33, 0.13, w); break;
      case 'snip': bar(-0.18, -0.2, 0.3, 0.46, 0.09, w); bar(0.18, -0.2, -0.3, 0.46, 0.09, w); R(-0.24, -0.32, 0.17, m, 0.07, 9); R(0.24, -0.32, 0.17, m, 0.07, 9); break;
      case 'heart': P([[0, -0.44], [0.44, 0.08], [0.36, 0.36], [0.14, 0.4], [0, 0.22], [-0.14, 0.4], [-0.36, 0.36], [-0.44, 0.08]]); break;
    }
  }
  /** Sign that sticks out over the pavement, 4.7 m up and higher: what the shop sells, from both ways. The nearest twin is at least a street away. */
  private blade(f: Front, x: number, r: Rng): void {
    const gas = gasOf(this.road, placeRng(this.b.world(x, 0, 0).x, this.b.world(x, 0, 0).z, 1)), c = GAS[gas].tube;
    const b = this.b, at = b.world(x, 0, 0), free = (id: string): boolean => this.blades.every((q) => q.id !== id || Math.hypot(q.x - at.x, q.z - at.z) > 95), hue = HUE[r.pick(f.hues)], short = f.does && f.does.length <= 7 && !f.does.includes(' ') && free(f.does), ic = f.icon && free(f.icon) ? f.icon : undefined, pics = [0, 1, 2, 3, 4].filter((i) => free('p' + i));
    const kind = ic && (!short || r.chance(0.45)) ? 'icon' : short ? 'word' : pics.length ? 'pic' : ''; if (!kind) return; const pic = pics.length ? r.pick(pics) : 0; this.blades.push({ x: at.x, z: at.z, id: kind === 'icon' ? ic! : kind === 'word' ? f.does : 'p' + pic });
    const lh = 0.5, n = f.does.length, H = kind === 'icon' ? 1.2 : kind === 'word' ? n * lh * 1.13 + 0.3 : r.range(2.6, 3.4), w = kind === 'icon' ? 1.2 : kind === 'word' ? 0.74 : H * 0.5, y = 4.95, zc = -0.55 - w / 2, col = kind === 'pic' ? (r.chance(0.5) ? r.pick(DARK) : hue) : (r.chance(0.5), darken(DARK[1], 0.2)), frame = mat(col, { gloss: 0.35 });
    b.at(x, 0, zc, -Math.PI / 2, () => { const W = w / 2, d = 0.07; b.wall(W, d, W, -d, y, y + H, frame); b.wall(-W, -d, -W, d, y, y + H, frame); for (const [Y, k] of [[y + H, 1], [y, -1]] as const) b.quad({ x: k * W, y: Y, z: -d }, { x: -k * W, y: Y, z: -d }, { x: -k * W, y: Y, z: d }, { x: k * W, y: Y, z: d }, frame); }); // only the edges: the pictures ARE the two sides, or they would flicker far down the street
    for (const s of [1, -1]) b.at(x + s * 0.07, 0, zc, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
      if (kind === 'icon') b.wall(w / 2, 0, -w / 2, 0, y, y + H, frame); if (kind === 'pic') b.sign(w / 2, 0, -w / 2, 0, y, y + H, withMat(Screen.sign, { glow: 0.6 }), Pics.blades[pic]); else if (kind === 'icon') { shine(b, w / 2, -w / 2, y, y + H, -0.012, c, col, 0.7, 0.4); this.icon(ic!, 0, y + H / 2, -0.04, 0.86, c); } else { shine(b, w / 2, -w / 2, y, y + H, 0, c, col, 0.75, 0.3); if (canBend(f.does)) b.until(120, () => tubes(b, f.does, 0, y + H - lh - 0.13, -0.01, lh * 0.86, c, { up: true })); }
    });
    b.until(60, () => b.whole(() => { for (const k of [0.15, 0.85]) b.beam(x, y + H * k, 0, x, y + H * k, zc + w / 2, 0.05, Look.metal); })); b.lamp({ x, y: y + H / 2, z: zc, color: GAS[gas].lamp, intensity: 1.2, radius: 10.5, halo: 0 });
  }

  // ---------------------------------------------------------------- a whole unit
  private unit(u: Unit, h: number): void {
    const { f, l, q, w, mid, r } = u, b = this.b; if (f.dark) { this.closed(u, h); return; } const recess = (draw: () => void): void => b.at(0, 0, BACK, 0, draw);
    if (f.look === 'slurp' || f.look === 'tilt' || f.look === 'grip' || f.look === 'owl') { this.b.sign(l + JAMB, 0.02, q - JAMB, 0.02, 0.16, h - 0.1, Shops.mat(['slurp', 'tilt', 'grip', 'owl'].indexOf(f.look), u.tone.col, u.hue)); if (r.chance(0.5)) this.cover(u, r.pick(['slope', 'stripes'] as const), 2.96); return; }
    if (f.look === 'cinema') { this.cinema(u, h); return; }
    // short names get a tall board and a big name, long ones a plain board; every fourth board stands out as a box
    const len = textW(f.name), tall = !f.pic && len < 3.4 && r.chance(0.6), box = !tall && r.chance(0.28), y0 = tall ? 2.72 : 3; u.Y = y0; if (u.way === 'tube' && !f.pic) u.board = darken(u.board, 0.6); recess(() => this.window(u));
    const y1 = h - 0.3, z = box ? -0.3 : -0.12, face = z - 0.03, hasIcon = !!f.icon && w > 5.4 && r.chance(0.6), ih = Math.min(0.78, y1 - y0 - 0.2), room = w - 0.7 - (hasIcon ? ih + 0.2 : 0);
    if (f.pic) { u.board = DARK[0]; this.board(u, y0, y1, z); const s = Math.min(y1 - y0 - 0.06, (w - 0.4) / f.aspect!), W = s * f.aspect!; b.sign(mid + W / 2, face, mid - W / 2, face, y0 + 0.03, y0 + 0.03 + s, Screen.sign, f.pic); }
    else {
      const left = !hasIcon && r.chance(0.22), x0 = hasIcon ? mid - (ih + 0.2) / 2 : mid; this.board(u, y0, y1, z);
      const nh = Math.min(tall ? 0.68 : 0.46, room / len), does = hasIcon || !this.full ? '' : f.does, dw = textW(does), one = does && nh * len + 0.6 + dw * 0.22 < room && r.chance(0.6), two = does && !one, dh = Math.min(0.17, room / Math.max(1, dw)), top = y1 - y0, gap = Math.max(0.05, (top - nh - (two ? dh + 0.11 : 0)) / 2), foot = y0 + gap + (two ? dh + 0.11 : 0), x = left && !one ? l - 0.4 - (nh * len) / 2 : x0, nx = one ? x + (dw * 0.22 + 0.6) / 2 : x;
      this.name(u, nx, foot, y0, y1, face, nh, room - (one ? dw * 0.22 + 0.6 : 0)); if (does) b.det(() => word(b, does, one ? nx - (nh * len) / 2 - 0.6 - (dw * 0.22) / 2 : left ? l - 0.4 - (dw * dh) / 2 : x, one ? foot : y0 + gap * 0.92, face, one ? 0.22 : dh, u.board));
      if (hasIcon) b.until(60, () => this.icon(f.icon!, l - 0.35 - ih / 2, (y0 + y1) / 2, face - 0.01, ih, u.way === 'paint' ? 0xefe9dc : GAS[u.gas].tube));
    }
    b.until(120, () => this.cover(u, f.cover, y0 - 0.04));
  }
  /** The name over the window. `room` = how wide it may be. */
  private name(u: Unit, x: number, foot: number, y0: number, y1: number, z: number, h: number, room: number): void {
    const b = this.b, t = u.f.name, way = u.way === 'tube' && !canBend(t) ? 'box' : u.way; if (way === 'paint') { word(b, t, x, foot, z, h, u.board); return; }
    const c = GAS[u.gas].tube, each = way === 'tube' ? tubeW(t) : boxW(t), k = Math.min(h * (way === 'tube' ? 0.92 : 1.06), room / each), y = foot + (h - k) / 2, W = each * k, l = u.l + JAMB - 0.02, q = u.q - JAMB + 0.02; shine(b, l, q, y0, y1, z + 0.012, c, u.board, way === 'tube' ? 0.95 : 0.75, Math.max(0.1, l - x - W / 2 + 0.12), Math.max(0.1, x - W / 2 - q + 0.12));
    b.until(120, () => { /* further away the lit board alone gives the colour */ if (way === 'tube') tubes(b, t, x, y, z, k, c); else boxWord(b, t, x, y, z - 0.03, k, LIT[u.gas]); });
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
      case 'twin': { const k = w * 0.36; this.riser(u, Y); this.pane(l - 0.12, l - k, 0.62, Y - 0.14, 3, 1.82, 3.02, 0.55, 2.88, u, -0.04); this.pane(q + k, q + 0.12, 0.62, Y - 0.14, 3, 3.02, 1.82, 0.55, 2.88, u, -0.04); this.pane(mid + w * 0.1, mid - w * 0.1, 0.17, Y - 0.14, 3, 3.02, 4.24, 0.14, 2.9, u, 0.02); break; }
      case 'cabinets': this.pane(l, q, 0, Y, 1, 0.36, 5.64, 0.14, 2.98, u); break;
      case 'office': this.riser(u, 0.55, false); this.cells(u, Skin.ribbon(lighten(u.tone.col, 0.1), 0x24282a), 0.55, Y, 2, 4, 1, 0.38, 0.97); break;
      case 'deco': this.riser(u, 0.62); this.cells(u, Skin.deco(0xa39c8e, darken(hue, 0.2)), 0.62, Y, 4, 4, 2, 0.27, 0.96); break;
      case 'glass': this.cells(u, Skin.fins(0x59646a, 0x1f2224), 0.17, Y, 4, 4, big ? 4 : 2, 0.03, 1); this.flat(l, q, 0.17, 0.34, TRIM, 0.01); break;
      case 'works': this.cells(u, Skin.warehouse(darken(hue, 0.3), 0x23282a), 0, Y, 4, 1, 2, 0.46, 0.9); break;
      case 'bars': this.riser(u, 0.7, false); this.pane(l, q, 0.7, Y, 3, ...M(1.8, 4.24), 0.55, 2.88, u); for (let i = 1; i < 9; i++) { const x = l - (w * i) / 9; this.flat(x + 0.02, x - 0.02, 0.7, Y, Look.metalDark, -0.05); } this.flat(l, q, 1.78, 1.83, Look.metalDark, -0.06); break;
      case 'laundry': { // white wall, a row of steel machines with round doors, a bench
        this.flat(l, q, 0, Y, mat(0xb9bab4, { layer: 23, m: 2, col2: 0x9aa19e, gloss: 0.5, kind: 0, glow: 0 })); this.flat(l, q, Y - 0.34, Y - 0.22, glow(Led.neutral, 0.4), 0.02); const n = Math.round(w / 0.95), s = w / n;
        for (let j = 0; j < 2; j++) { const y = 0.2 + j * 1.02; this.flat(l, q, y, y + 0.98, mat(0x9a9ea0, { gloss: 0.55 }), 0.01); for (let i = 0; i < n; i++) { const x = l - s * (i + 0.5); if (i) this.flat(x + s / 2 + 0.012, x + s / 2 - 0.012, y, y + 0.98, Look.metalDark, 0.005); this.disc(x, y + 0.44, 0.0, 0.29, mat((i * 3 + j) % 4 ? 0x15181a : 0x4a4038, { gloss: 0.9 }), 8); } }
        this.flat(l, q, 2.24, 2.27, Look.metalDark, -0.01); this.glazing(u, 0.17, Y); break; }
      case 'screens': { this.flat(l, q, 0, Y, Look.gloom); const n = Math.max(2, Math.round(w / 2.1)), s = w / n; for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) if ((i * 3 + j * 2) % 5 !== 3) { const x = l - s * i, k = 0.1 + ((i + j) % 3) * 0.06, y = 0.62 + j * 1.12; b.wall(x - k, 0.0, x - s + k, 0.0, y, y + (s - 2 * k) * 0.5 + 0.06, Look.black); b.sign(x - k - 0.03, -0.01, x - s + k + 0.03, -0.01, y + 0.03, y + (s - 2 * k) * 0.5 + 0.03, withMat(Screen.board, { glow: 0.42 }), ADS[(i + j * 3) % ADS.length]); } this.glazing(u, 0.17, Y); break; }
      case 'fruit': { this.pane(l, q, 0, Y, 3, ...M(1.8, 4.24), 0.4, 2.88, u); const n = Math.round(w / 0.8), s = (w - 0.3) / n, C = [0xb5421f, 0xc98a1c, 0x6f8a2a, 0x8a2432, 0xc06a24, 0x3f6a2c]; for (let i = 0; i < n; i++) { const x = l - 0.15 - s * i, e = x - s + 0.05; b.quad({ x, y: 0.72, z: -0.42 }, { x: e, y: 0.72, z: -0.42 }, { x: e, y: 1.3, z: -0.03 }, { x, y: 1.3, z: -0.03 }, mat(C[(i * 5 + (flip ? 2 : 0)) % 6], { layer: 37, m: 4.6, col2: darken(C[(i * 5 + (flip ? 2 : 0)) % 6], 0.6), gloss: 0.35 }), i * 0.3, 0, i * 0.3 + 0.17, 0.19); } b.wall(l - 0.12, -0.43, q + 0.12, -0.43, 0.17, 0.75, Look.wood); break; }
      case 'lamps': { this.pane(l, q, 0, Y, 0, ...M(0.5, 5.5), 0.93, 2.42, u); const n = Math.round(w / 1.1); for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n, y = 1.5 + ((i * 5) % 4) * 0.27, s = 0.1 + ((i * 3) % 3) * 0.045; this.flat(x + 0.008, x - 0.008, y, Y, Look.black, 0.01); this.disc(x, y, 0.0, s, glow(i % 3 ? Led.warm : Led.neutral, 0.62), 8); } break; }
      case 'notices': { this.pane(l, q, 0, Y, 2, ...M(4.6, 5.46), 1.32, 2.24, u); const n = Math.round(w / 1.15), s = w / n, k = r.int(0, 3); for (let i = 0; i < n; i++) { const x = l - s * (i + 0.5), y = 0.95 + (i % 2) * 0.06; b.sign(x + 0.36, 0.0, x - 0.36, 0.0, y, y + 0.95, withMat(Screen.poster, { glow: 0.2 }), POSTERS[(k + i) % 4]); } break; }
      case 'dummies': { this.cells(u, Skin.fins(0x55605f, 0x1f2224), 0.17, Y, 4, 4, 2, 0.03, 1); this.flat(l, q, 0.17, 0.42, mat(0xb8b2a6, { gloss: 0.3 }), 0.02); const n = Math.round(w / 1.7), C = [0x2c2f33, 0x7a6a58, 0x4a2f30, 0x8f8c84, 0x33402f]; // coats on stands: shoulders, waist, hem
        for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n, k = 1 + ((i * 3) % 4) * 0.03, m = mat(C[(i * 2 + (flip ? 1 : 0)) % 5], { layer: 32, m: 1, gloss: 0.1 }); this.shape(x, 0.42, 0.0, [[-0.02, 0], [0.02, 0], [0.02, 0.5], [-0.02, 0.5]], Look.metal); this.shape(x, 0.42, -0.01, [[0, 0.42], [0.3, 0.42], [0.18, 1.02], [0.27, 1.42 * k], [0.1, 1.56 * k], [-0.1, 1.56 * k], [-0.27, 1.42 * k], [-0.18, 1.02], [-0.3, 0.42]], m); this.disc(x, 0.42 + 1.72 * k, 0.0, 0.095, mat(0xc9c2b4, { gloss: 0.4 }), 8); } break; }
      case 'market': this.pane(l, mid, 0, Y, 3, 0.37, 5.63, 0.14, 2.98, u); this.pane(mid, q, 0, Y, 3, ...M(1.8, 4.24), 0.4, 2.88, u); break;
      case 'arcade': { const k = w / 3; this.pane(l, l - k, 0, Y, 1, 0.4, 2.2, 0.14, 2.98, u); this.pane(l - k, q + k, 0, Y, 1, 0.36, 5.64, 0.14, 2.98, u); this.pane(q + k, q, 0, Y, 1, 3.76, 5.6, 0.14, 2.98, u); for (const x of [l - k, q + k]) this.flat(x + 0.12, x - 0.12, 0, Y, TRIM, -0.06); this.flat(l, q, Y - 0.1, Y, glow(GAS[u.gas].tube, 0.5), -0.02); break; }
      case 'carwash': {
        this.flat(l, q, 0, Y, mat(0x23292c, { layer: 23, m: 3, col2: 0x1a1e20, gloss: 0.6 })); this.flat(l - 0.6, q + 0.6, Y - 0.3, Y - 0.22, glow(GAS[u.gas].tube, 0.55), 0.01); const C = [darken(hue, 0.1), 0x8e9294, 0x2c3032]; // brushes, strips of cloth, steel posts
        for (const [x, i] of [[l - w * 0.2, 0], [l - w * 0.36, 2], [q + w * 0.2, 0]] as const) b.cyl(x, 0.1, -0.12, 0.55, 2.45, mat(C[i], { layer: 11, m: 0.5, col2: darken(C[i], 0.4), kind: 14 }), { seg: 10, cap: false });
        for (let i = 0; i < 8; i++) { const x = mid - w * 0.02 - i * 0.36; b.wall(x, -0.1, x - 0.3, -0.1, 0.5 + (i % 3) * 0.05, Y - 0.2, mat(C[i % 3], { kind: 14 })); } for (const x of [l, q + 0.24]) b.wall(x, -0.14, x - 0.24, -0.14, 0, Y, Look.cassette); break;
      }
    }
  }
  /** A lit white board over the doors with black letters on it, running bulbs, and the name standing above. */
  private cinema(u: Unit, h: number): void {
    const { f, l, q, w, mid, hue } = u, b = this.b, out = 1.7, y0 = 3.1, y1 = 4.0, bulbs = Shops.mat(1, 0x8a8a88, 0x3a2c22);
    b.at(0, 0, BACK, 0, () => { this.cells(u, Skin.deco(0x5a4a3c, 0x7a5a30), 0.17, y0, 4, 4, 4, 0.27, 0.96); }); for (const k of [0, 1]) { b.box(k ? q + 0.75 : l - 0.75, 0.75, -0.02, 1.16, 1.5, 0.1, Look.frame, { skipBack: true }); b.sign(k ? q + 1.26 : l - 0.24, -0.08, k ? q + 0.24 : l - 1.26, -0.08, 0.82, 2.18, withMat(Screen.poster, { glow: 0.36 }), POSTERS[(k * 3) % 4]); }
    b.box(mid, y0, -out / 2, w, y1 - y0, out, Look.frame, { bottom: true, skipBack: true }); this.flat(l - 0.12, q + 0.12, y0 + 0.14, y1 - 0.14, glow(0xfff0d8, 0.3), -out - 0.02); b.sign(l, -out - 0.03, q, -out - 0.03, y0, y0 + 0.12, bulbs, BULBS); b.sign(l, -out - 0.03, q, -out - 0.03, y1 - 0.12, y1, bulbs, BULBS);
    b.quad({ x: q + 0.2, y: y0 - 0.01, z: -out + 0.2 }, { x: l - 0.2, y: y0 - 0.01, z: -out + 0.2 }, { x: l - 0.2, y: y0 - 0.01, z: 0 }, { x: q + 0.2, y: y0 - 0.01, z: 0 }, glow(Led.warm, 0.16)); const th = Math.min(0.42, (w - 0.9) / strokeW(f.does, 1)); strokes(b, f.does, mid, (y0 + y1) / 2 - th / 2, -out - 0.04, th, 0, Look.black);
    const nh = Math.min(1.0, (w - 1.2) / textW(f.name)), y = Math.max(h + 0.5, y1) + 0.12; b.box(mid, y, -0.55, w - 0.4, nh + 0.4, 0.3, Look.frame, { skipBack: true, bottom: true }); { const dark = darken(hue, 0.55), c = GAS[u.gas].tube, k = Math.min(nh * 0.96, (w - 1.3) / tubeW(f.name)), W = tubeW(f.name) * k; b.sign(l - 0.2, -0.71, q + 0.2, -0.71, y, y + nh + 0.4, Shops.mat(0, 0x8a8a88, dark), PLAIN); shine(b, Math.min(l - 0.22, mid + W / 2 + 0.6), Math.max(q + 0.22, mid - W / 2 - 0.6), y + 0.02, y + nh + 0.38, -0.715, c, dark, 0.8); b.until(220, () => tubes(b, f.name, mid, y + 0.2 + (nh - k) / 2, -0.72, k, c)); }
  }
  private closed(u: Unit, h: number): void {
    const { f, l, q, w, mid, r } = u, b = this.b, top = h - 0.3, spray = mat(r.pick(SPRAY), { gloss: 0.05 }), z = 0.1; this.board(u, 3.1, top, -0.06);
    if (f.look === 'shut') {
      const tag = f.name.startsWith('TAG'), base = tag ? Look.shutter.col : [0x7b8083, 0x5a6064, 0x8f8a7e, 0x4c5650, 0x6e6a64][r.int(0, 4)]; b.sign(l, z, q, z, 0.17, 3.1, mat(base, { layer: 18, m: 1, col2: tag ? r.pick(SPRAY) : darken(base, 0.12), gloss: 0.3 }), [0, 0, Math.max(1, Math.round(w / 3)), 1]);
      if (!tag && (this.full || r.chance(0.45))) { const s = Math.min(0.7, (w - 1.2) / strokeW(f.name, 1)); strokes(b, f.name, mid + r.range(-0.2, 0.2), 1.75 - s / 2, z - 0.01, s, 0, spray); }
    } else if (f.look === 'half') { // somebody is still in there
      this.pane(l, q, 0.17, 1.2, 3, 1.8, 4.24, 0.55, 1.5, u, 0.2); b.sign(l, z, q, z, 1.2, 3.1, mat(0x7b8083, { layer: 18, m: 1, col2: 0x6a6f72, gloss: 0.3 }), [0, 0.02, Math.max(1, Math.round(w / 3)), 0.62]); this.flat(l, q, 1.12, 1.22, Look.metalDark, z - 0.02); const m = f.name === 'HALF A' ? 'NEARLY' : 'CLOSING'; word(b, m, mid, 3.42, -0.075, 0.4, u.board);
    } else { // boarded up: planks, posters, one word
      this.flat(l, q, 0.17, 3.1, mat(0x8a765c, { layer: 16, m: 3, col2: 0x6e5c46, gloss: 0.08 }), z); if (f.name.startsWith('POSTERS')) { const n = Math.floor(w / 1.05), k = f.name === 'POSTERS A' ? 0 : 2; for (let i = 0; i < n; i++) { const x = l - (w * (i + 0.5)) / n; b.sign(x + 0.48, z - 0.01, x - 0.48, z - 0.01, 1.0 + (i % 2) * 0.05, 2.28 + (i % 2) * 0.05, withMat(Screen.poster, { glow: 0.03 }), POSTERS[(k + (i >> 1)) % 4]); } } else { const s = Math.min(0.75, (w - 1.2) / strokeW(f.name, 1)); strokes(b, f.name, mid, 1.45, z - 0.01, s, 0, spray); }
    }
  }
}
