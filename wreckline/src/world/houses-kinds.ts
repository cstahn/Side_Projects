/**
 * RECIPES FOR HOUSES THAT FALL: which parts (houseparts.ts) stand where. All in the frame of the house: its front looks along -Z, y 0 is its floor, panels are 3 m wide. `k` makes a whole house smaller or bigger.
 * plan(kind, name, look) gives the list of parts; who carries whom is worked out from where they lie (houses.ts, carry()).
 */
import type { BlastSize } from '../core/types';
import type { LampDef } from '../core/contracts';
import { typeW } from './districts/kit';
import { ABC, FOOT, SHAPES } from './houseparts';

export type HouseKind = 'noodle' | 'ticket' | 'cabin' | 'greenhouse' | 'billboard' | 'tank' | 'diner' | 'garage' | 'warehouse' | 'carwash' | 'petrol' | 'scaffold';
/** One part: shape, place, heading, scale, which of the three colours it takes (0 wall, 1 trim, 2 sign). */
export interface Spot { s: string; x: number; y: number; z: number; h: number; k: number; c: 0 | 1 | 2 }
export type Look = readonly [wall: number, trim: number, sign: number];
export interface Recipe {
  title: string; size: BlastSize; /** Panels along the front and the side. */ w: number; d: number; k: number; /** Closing speed the whole house is measured by, m/s: from twice that on one hit may be enough. */ tough: number; foot: string; floor: string; ruin: string;
  /** One looks right into it: the furniture is drawn from the start. */ open?: true; /** What it sounds and smells like when it goes. */ stuff: 'brick' | 'wood' | 'metal' | 'glass'; names: readonly string[]; looks: readonly Look[]; /** Solid while it is whole, in metres: middle x, z, half x, half z, height. Left out: the whole footprint, 3 m high. */ solid?: readonly (readonly [number, number, number, number, number])[];
  /** Another kind of prop that belongs to it. */ things?: readonly (readonly [type: string, x: number, z: number, h: number])[]; lamps?: readonly Omit<LampDef, 'mode'>[]; build(p: Pen): void;
}
const PI = Math.PI, SIDE = [0, -PI / 2, PI, PI / 2] as const;
/** Puts parts down. Sides: 0 front, 1 right (+X), 2 back, 3 left; a row is read from left to right by somebody who looks at that side from outside. */
export class Pen {
  readonly out: Spot[] = [];
  constructor(readonly w: number, readonly d: number, readonly k: number, readonly name: string) {}
  at(s: string, x: number, y: number, z: number, h = 0, c: 0 | 1 | 2 = 0, size = 1): void { if (!SHAPES[s]) throw new Error(`houses: no part "${s}"`); const k = this.k; this.out.push({ s, x: x * k, y: y * k, z: z * k, h, k: k * size, c }); }
  row(side: 0 | 1 | 2 | 3, list: string, y = 0, c: 0 | 1 | 2 = 0, back = .1): void {
    const h = SIDE[side], L = (side % 2 ? this.d : this.w) * 1.5, D = (side % 2 ? this.w : this.d) * 1.5 - back, nx = -Math.sin(h), nz = -Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h);
    list.split(' ').forEach((s, i) => { if (s === '-') return; const a = L - (i + .5) * 3; this.at(s, nx * D + lx * a, y, nz * D + lz * a, h, c); });
  }
  /** The same part all round. */ round(s: string, y: number, c: 0 | 1 | 2 = 1): void { for (const i of [0, 1, 2, 3] as const) this.row(i, Array(i % 2 ? this.d : this.w).fill(s).join(' '), y, c); }
  corners(s: string, y = 0, c: 0 | 1 | 2 = 0, e = .1): void { const X = this.w * 1.5 - e, Z = this.d * 1.5 - e; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) this.at(s, a * X, y, b * Z, 0, c); }
  /** Flat roof out of slabs: two rows, so that each lies on an outside wall and on the middle. */ roof(y = 3): void { const deep = this.d * 1.5; for (let i = 0; i < this.w; i++) { const x = (i + .5 - this.w / 2) * 3; this.at(deep > 3.5 ? 'roof' : 'roofs', x, y, -deep / 2, 0); this.at(deep > 3.5 ? 'roof' : 'roofs', x, y, deep / 2, PI); } }
  /** Pitched roof with its ridge along the front, for houses two panels deep. */ pitched(s: string, y = 3, c: 0 | 1 | 2 = 1, gables = true): void { for (let i = 0; i < this.w; i++) { const x = (i + .5 - this.w / 2) * 3; this.at(s, x, y, -1.5, 0, c); this.at(s, x, y, 1.5, PI, c); } if (gables) { this.row(1, 'gabler gablel', y); this.row(3, 'gabler gablel', y); } }
  /** The name in letters of light, z = just in front of what they hang on. */ sign(x: number, y: number, z: number, room: number, high = .62, h = 0): void {
    const t = [...this.name].filter((q) => q === ' ' || ABC.includes(q)).join(''), H = Math.min(high, room / Math.max(1, typeW(t, 1))); let px = typeW(t, H) / 2; for (const ch of t) { const w = typeW(ch, H); if (ch !== ' ') this.at('=' + ch, x + (px - w / 2) * Math.cos(h), y + (high - H) / 2, z - (px - w / 2) * Math.sin(h), h, 2, H); px -= w; }
  }
}
for (const c of ABC) SHAPES['=' + c] ??= { name: '=' + c, role: 'hang', h: [.35, .5, .04], m: 3, brk: 3, mat: 'metal', bits: '', cull: 130, make: () => {} };

/** Colours a house can have here: painted brick, render, sheet and enamel as they fade in the sun. First downtown, then the port, the desert, the coast. */
const BRICK: Look[] = [[0x7d4433, 0x2b2f31, 0x1f2224], [0x6a3c30, 0x39423f, 0x23343c], [0x92694a, 0x4a3b2e, 0x5a2a22], [0xb7ab97, 0x2f4a48, 0x7d3a22]], ENAMEL: Look[] = [[0xb9d0c8, 0xa8392c, 0x7c231b], [0xd9cdb6, 0x2d6a72, 0x17454c], [0x9fb4bc, 0xc08a2a, 0x23282b], [0xd8b3a4, 0x2f5a5e, 0x8c2f2a]],
  SHEET: Look[] = [[0x6f8086, 0x3b4346, 0x1f2a30], [0x7b4a36, 0x3a3532, 0x2a2422], [0x55706a, 0x33413e, 0x1f2c2a], [0xa08a5c, 0x4d4436, 0x3a2a1c]], WOOD: Look[] = [[0x8f7c66, 0x4f5f4c, 0x2b2622], [0x7b6f62, 0x7a3a2e, 0x241f1c], [0x9d8f79, 0x3b4b52, 0x2a2420], [0xa39c8e, 0x4b656c, 0x23282c]], RENDER: Look[] = [[0xc9b491, 0x5a4632, 0x7c2f22], [0xb8b6ac, 0x33444a, 0x1f2c33], [0xc58f6c, 0x6b4a36, 0x2a2220], [0xd6c6a8, 0x3f6a68, 0x8c3a2a]];
const glowAt = (x: number, y: number, z: number, intensity = .8, radius = 9, color = 0xffd3a0): Omit<LampDef, 'mode'> => ({ x, y, z, color, intensity, radius, halo: 0 });

export const RECIPES: Record<HouseKind, Recipe> = {
  diner: { title: 'Diner', size: 'L', w: 4, d: 3, k: 1, tough: 11, foot: 'L', floor: 'L', ruin: 'diner', stuff: 'brick', looks: ENAMEL, lamps: [glowAt(3, 2, -6, .9), glowAt(-3, 2, -6, .9), glowAt(0, 5, -6, .7, 10)],
    names: ['BOTTOMLESS PIT', 'COLD COFFEE', 'FLIP & SONS', 'THE LAST FRY', 'SECOND LUNCH', 'EGG ON FACE', 'GREASE & DESIST', 'TOAST HOUSE'],
    build: (p) => { p.row(0, 'dinera dinerb dinera dinerb'); p.row(1, 'metalwin metalwin metal'); p.row(2, 'metal metalwin sheetdoor metal'); p.row(3, 'metal metalwin metalwin'); p.corners('post'); p.at('leg', -1.6, 0, 0); p.at('leg', 1.6, 0, 0); p.roof(); p.round('fascia', 3); p.corners('knob', 3, 1); p.row(0, '- board board -', 3.86, 2, .5); p.sign(0, 4.3, -4.12, 5.6); p.at('vent', 3.4, 3.24, 1.6); p.at('vent', -2.8, 3.24, 2.2, .3); p.at('iconbowl', 4.55, 4, -4.1);
      p.at('counter', 1.5, .05, 1.9); p.at('counter', -1.5, .05, 1.9); p.at('booth', 4.2, .05, -2.4); p.at('booth', -4.2, .05, -2.4); p.at('booth', 0, .05, -2.4); p.at('shelf', 0, .05, 4); p.at('notice', -6.9, 0, -4.2, .25); } },
  garage: { title: 'Garage', size: 'L', w: 4, d: 3, k: 1, tough: 11, foot: 'L', floor: 'Lc', ruin: 'brick', stuff: 'brick', looks: BRICK, lamps: [glowAt(3, 2, -6, .9), glowAt(-3, 2.6, -6, .8, 9, 0xffc080)],
    names: ['BRAKES LATER', 'BENT & SONS', 'IT WAS LIKE THAT', 'LEFTOVER BOLTS', 'NO WARRANTY', 'DUCT TAPE BROS', 'SOUNDS FINE', 'CHEAPER BY FAR'],
    build: (p) => { p.row(0, 'garagea garageb gate brickwin'); p.row(1, 'brickwin brick brickwin'); p.row(2, 'brick brickwin plain brick'); p.row(3, 'brick brickwin brick'); p.corners('post'); p.at('leg', -1.6, 0, 0); p.at('leg', 1.6, 0, 0); p.roof(); p.round('parapet', 3, 0); p.corners('knob', 3, 1); p.row(0, 'board board - -', 3.86, 2, .5); p.sign(3, 4.3, -4.12, 5.6); p.at('vent', -3, 3.24, 1.5);
      p.at('tyres', 4.6, .05, 3.2); p.at('tyres', -4.8, .05, 3.3, 1); p.at('shelf', 1, .05, 4); p.at('crates', -2.5, .05, 3.2, .3); p.at('crates', -4.4, .05, -1.5, 1.2); p.at('notice', -6.9, 0, -4.2, .25); } },
  warehouse: { title: 'Warehouse', size: 'L', w: 3, d: 2, k: 4 / 3, tough: 10, foot: 'W', floor: 'W', ruin: 'sheet', stuff: 'metal', looks: SHEET, lamps: [glowAt(4, 3, -5.4, .8, 9, 0xffb060), glowAt(-4, 3, -5.4, .8, 9, 0xffb060)],
    names: ['HEAVY STUFF', 'MISLAID & CO', 'FRAGILE THINGS', 'LOST IN POST', 'RETURNS DEPT', 'BIG BOXES INC', 'SPARE SPARES'],
    build: (p) => { p.row(0, 'gates sheetdoor gates'); p.row(1, 'sheetwin sheetwin'); p.row(2, 'sheetwin sheet sheetwin'); p.row(3, 'sheetwin sheetwin'); p.corners('leg', 0, 0, .25); p.at('leg', -1.5, 0, 0); p.at('leg', 1.5, 0, 0); p.pitched('slope'); p.row(0, '- board -', 2.8, 2, -.35); p.sign(0, 3.22, -3.46, 2.8, .5); p.at('vent', 3, 3.5, 1.4, 0, 0, .8);
      p.at('crates', 2.6, .04, 1.2, .2); p.at('crates', -2.4, .04, 1.3, 1.4); p.at('shelf', 0, .04, 2.4); p.at('crates', 3.4, .04, -.6, 1); p.at('notice', -5.2, 0, -2.8, .25, 0, .75); } },
  carwash: { title: 'Car wash', size: 'L', w: 4, d: 2, k: 1, tough: 9, foot: 'T', floor: 'T', ruin: 'tile', stuff: 'glass', looks: ENAMEL, solid: [[0, -2.9, 6, .15, 3], [0, 2.9, 6, .15, 3]], lamps: [glowAt(-7, 3, 0, .8, 9, 0xeaf1ff), glowAt(7, 3, 0, .8, 9, 0xeaf1ff), glowAt(0, 4, -5, .7, 10)],
    names: ['WASH & RISK IT', 'SUDDEN SHINE', 'DRIVE THROUGH', 'SOAP OPERA', 'SCRUB CLUB', 'WET PAINT'],
    build: (p) => { p.row(0, 'tile tilewin tilewin tile'); p.row(2, 'tile tilewin tilewin tile'); p.corners('post'); p.roof(); p.round('fascia', 3); p.corners('knob', 3, 1); p.row(0, '- board board -', 3.86, 2, .5); p.sign(0, 4.3, -2.62, 5.6); p.at('iconwheel', 4.55, 4, -2.6);
      for (const x of [-3.6, 0, 3.6]) for (const s of [-1, 1]) p.at('brush', x, .1, s * 2.1, 0, 1); p.at('notice', -6.9, 0, -3.1, .25); } },
  cabin: { title: 'Timber cabin', size: 'M', w: 3, d: 2, k: 1, tough: 7, foot: 'M', floor: 'M', ruin: 'wood', stuff: 'wood', looks: WOOD, lamps: [glowAt(0, 2.2, -4.2, .8, 8)],
    names: ['BAIT & WAIT', 'NO VACANCY', 'KNOT MY PROBLEM', 'OLD PLANK', 'CABIN FEVER', 'QUIET PLEASE'],
    build: (p) => { p.row(0, 'plankwin plankdoor plankwin'); p.row(1, 'planks plankwin'); p.row(2, 'planks plankwin planks'); p.row(3, 'plankwin planks'); p.pitched('shingle'); p.at('chimney', 3, 3.6, .9); p.at('awning', 0, 2.42, -3.05, 0, 1); p.row(0, '- board -', 3.0, 2, -.35); p.sign(0, 3.42, -3.46, 2.8, .5);
      p.at('shelf', -1.5, .05, 2.6); p.at('booth', 2.6, .05, .6); p.at('crates', -3.3, .05, 1.8, .4); p.at('notice', -5.3, 0, -2.8, .25); } },
  greenhouse: { title: 'Greenhouse', size: 'M', w: 3, d: 2, k: 1, tough: 5, foot: 'M', floor: 'Mc', ruin: 'glass', stuff: 'glass', open: true, looks: RENDER, lamps: [glowAt(0, 2.4, -4, .5, 8, 0xeaf1ff)],
    names: ['GLASS HALF FULL', 'NO STONES PLEASE', 'WILTED', 'TOMATO TROUBLE', 'POT LUCK'],
    build: (p) => { p.row(0, 'glass glass glass'); p.row(1, 'glass glass'); p.row(2, 'glass glass glass'); p.row(3, 'glass glass'); p.pitched('slopeglass', 3, 0); for (const x of [-3, 0, 3]) for (const z of [-1.3, 1.3]) p.at('plants', x, .05, z, z > 0 ? PI : 0); p.row(0, '- board -', 3.0, 2, -.35); p.sign(0, 3.42, -3.46, 2.8, .5); p.at('notice', -5.3, 0, -2.8, .25); } },
  billboard: { title: 'Billboard house', size: 'M', w: 3, d: 2, k: 1, tough: 10, foot: 'M', floor: 'Mc', ruin: 'plain', stuff: 'brick', looks: RENDER, lamps: [glowAt(1.5, 2, -4.4, .8, 8), glowAt(0, 6, -4, .6, 12, 0xffecd2)],
    names: ['24 HOURS OR LESS', 'CORNER STORE', 'JUST LOOKING', 'EXACT CHANGE', 'ALMOST OPEN', 'BACK IN 5 MIN'],
    build: (p) => { const n = [...p.name].reduce((s, c) => s + c.charCodeAt(0), 0) % 4; p.row(0, 'storea storeb plainwin'); p.row(1, 'plainwin plain'); p.row(2, 'plain plainwin plain'); p.row(3, 'plain plainwin'); p.corners('post'); p.at('leg', 0, 0, 0); p.roof(); p.round('cornice', 3, 1); p.row(0, `bill${n}a bill${n}b -`, 4.3, 1, 1.4); for (const x of [2.6, .4]) p.at('leg', x, 2.9, -1.4, 0, 0, .5); p.sign(1.5, 3.08, -3.16, 5.4, .42); p.at('awning', 3, 2.3, -3.05, 0, 1); p.at('awning', 0, 2.3, -3.05, 0, 1); p.at('vent', -2.6, 3.24, 1);
      p.at('shelf', 2.4, .05, 1.4); p.at('shelf', -.8, .05, 1.4); p.at('shelf', -3.2, .05, 0, 1.57); p.at('notice', -5.3, 0, -2.8, .25); } },
  tank: { title: 'Tank house', size: 'M', w: 3, d: 2, k: 1, tough: 10, foot: 'M', floor: 'Mc', ruin: 'plain', stuff: 'metal', looks: SHEET, lamps: [glowAt(0, 2.6, -4.4, .8, 9, 0xffb060)],
    names: ['STILL WATER', 'DRIP & SON', 'HIGH PRESSURE', 'ONE BIG TANK', 'SLOW LEAK'],
    build: (p) => { p.row(0, 'sheetwin sheetdoor gates'); p.row(1, 'sheet sheetwin'); p.row(2, 'sheet sheetwin sheet'); p.row(3, 'sheetwin sheet'); for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) p.at('mast', x, 0, z); p.roof(); p.round('cornice', 3, 1); p.at('tank', 0, 5, 0, .2, 0); p.sign(0, 3.1, -3.16, 5.4, .42); p.at('vent', 3.4, 3.24, .6); p.at('crates', 3.2, .05, 1.6, .3); p.at('crates', -3.2, .05, -.8, 1.2); p.at('notice', -5.3, 0, -2.8, .25); } },
  noodle: { title: 'Noodle box', size: 'S', w: 2, d: 2, k: .75, tough: 7, foot: 'S', floor: 'S', ruin: 'small', stuff: 'wood', looks: ENAMEL, lamps: [glowAt(0, 2, -3.4, .8, 7, 0xffb071)],
    names: ['SLURP', 'LONG STORY', 'KNOTTED', 'SOUP DU HIER', 'TANGLED', 'EXTRA LONG'],
    build: (p) => { p.row(0, 'dinera dinerb'); p.row(1, 'planks planks'); p.row(2, 'planks plankdoor'); p.row(3, 'planks planks'); p.corners('post'); p.roof(); p.round('cornice', 3, 1); p.at('bowl', 0, 3.24, .3, .4, 2, 1.25); p.at('awning', 1.5, 2.3, -3.05, 0, 1); p.at('awning', -1.5, 2.3, -3.05, 0, 1); p.sign(0, 3.1, -3.16, 5, .46); p.at('counter', 0, .05, .4); p.at('shelf', 0, .05, 2.5); p.at('notice', -3.9, 0, -2.6, .25, 0, 1.25); } },
  ticket: { title: 'Ticket booth', size: 'S', w: 2, d: 2, k: .75, tough: 7, foot: 'S', floor: 'S', ruin: 'small', stuff: 'wood', looks: RENDER, lamps: [glowAt(0, 2, -3.4, .8, 7)],
    names: ['SOLD OUT', 'ROW Z', 'NO REFUNDS', 'WRONG QUEUE', 'ONE ADULT'],
    build: (p) => { p.row(0, 'storea storeb'); p.row(1, 'plankwin planks'); p.row(2, 'planks plankdoor'); p.row(3, 'planks plankwin'); p.corners('post'); p.roof(); p.at('cap', 0, 3.98, 0, 0, 1, 1.4); p.round('cornice', 3, 1); p.sign(0, 3.1, -3.16, 5, .46); p.at('awning', 1.5, 2.3, -3.05, 0, 1); p.at('awning', -1.5, 2.3, -3.05, 0, 1); p.at('counter', 0, .05, .4); p.at('notice', -3.9, 0, -2.6, .25, 0, 1.25); } },
  petrol: { title: 'Petrol station', size: 'XL', w: 3, d: 2, k: 1, tough: 11, foot: 'P', floor: 'P', ruin: 'canopy', stuff: 'metal', looks: ENAMEL, solid: [[2.5, -2, .2, .2, 5], [2.5, 2, .2, .2, 5], [-2.5, -2, .2, .2, 5], [-2.5, 2, .2, .2, 5]], lamps: [glowAt(2.5, 4.4, 0, .85, 12, 0xfff0dc), glowAt(-2.5, 4.4, 0, .85, 12, 0xfff0dc)],
    names: ['LAST GASP', 'LAST GAS'], things: [['gas_pump', 2.5, -.95, PI / 2], ['gas_pump', 2.5, .95, PI / 2], ['gas_pump', -2.5, -.95, PI / 2], ['gas_pump', -2.5, .95, PI / 2]],
    build: (p) => { for (const x of [-2.5, 2.5]) for (const z of [-2, 2]) p.at('mast', x, 0, z); for (const x of [-2.5, 2.5]) for (const z of [-2.25, 2.25]) p.at('canopy', x, 5, z, 0, 0); for (const x of [-1.5, 1.5]) p.at('board', x, 5.8, -4.2, 0, 2); p.sign(0, 6.24, -4.32, 5.6); p.at('notice', -4.4, 0, -4.2, .25); } },
  scaffold: { title: 'Scaffold front', size: 'M', w: 4, d: .5, k: 1, tough: 6, foot: 'F', floor: '', ruin: '', stuff: 'metal', looks: SHEET, solid: [[0, 0, 6, .7, 5]], names: ['MIND THE GAP'], build: (p) => { for (let i = 0; i < 4; i++) { p.at('scaffold', 4.5 - i * 3, 0, 0); p.at('cloth', 4.5 - i * 3, i % 2 ? 2.6 : .4, -.68, 0, (i % 2) as 0 | 1); } p.at('notice', -6.9, 0, -.2, .25); } },
};
export const HOUSE_KINDS = Object.keys(RECIPES) as HouseKind[];
/** Half of the footprint in metres, along the front and to the back. */
export const footOf = (kind: HouseKind): readonly [number, number] => { const f = FOOT[RECIPES[kind].foot]; return f ? [f[0] / 2, f[1] / 2] : [6, .8]; };
/** All parts of a house. */
export function plan(kind: HouseKind, name: string): Spot[] { const r = RECIPES[kind], p = new Pen(r.w, r.d, r.k, name); if (r.floor) p.out.push({ s: 'floor' + r.floor, x: 0, y: 0, z: 0, h: 0, k: 1, c: 0 }); r.build(p); if (r.ruin) p.out.push({ s: 'ruin' + r.ruin, x: 0, y: 0, z: 0, h: 0, k: 1, c: 0 }); return p.out; }
