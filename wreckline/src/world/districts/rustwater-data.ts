/** RUSTWATER as data: three crash sites, four races, ten billboards, ten gates, three big jumps, the places with names. */
import { secretPlaces, SECRETS } from './secrets-data';
import type { Collectible, CrashSite, DistrictData, Landmark, RaceDef } from './data';
import { BRIDGE, DOCK, LEAF_TIP, QX, rampY, SHEDS, SX, Y } from './rustwater-layout';
import { SALT } from './rustwater-south';

const N = 0, S = Math.PI, E = -Math.PI / 2, W = Math.PI / 2, CXL = -548;

// ------------------------------------------------------------------ crash sites (docs/CRASH-SITES-v0.3.md)
const tankerTuesday: CrashSite = {
  id: 'tanker-tuesday', name: 'Tanker Tuesday', district: 'rustwater', level: 1,
  blurb: 'Fuel is delivered on Tuesdays. Please do not make a thing of it.',
  ring: { x: -800, z: 446 }, launch: { x: -858, z: 444, heading: E, speed: 34 },
  line: [{ x: -858, z: 444 }, { x: -830, z: 444 }, { x: -800, z: 444 }, { x: -770, z: 444 }, { x: -740, z: 444 }, { x: -712, z: 444 }, { x: -690, z: 445 }],
  focus: { x: -684, z: 448 }, radius: 36,
  targets: [
    { label: 'TANKER QUEUE x3', note: '$3,000,000 each, cross', at: { x: -644, z: 437, y: 5 }, kind: 'explosive', ref: 'tanker' }, { label: 'BUS, NOT IN SERVICE', note: 'like most of them', at: { x: -689, z: 444, y: 4.4 }, kind: 'heavy', ref: 'bus' },
    { label: 'PUMPS 1 TO 6', note: 'self service', at: { x: -676, z: 466, y: 4 }, kind: 'explosive', ref: 'gas_pump' }, { label: 'TANK 5', note: 'loosely attached', at: { x: -650, z: 465, y: 7 }, kind: 'setpiece', ref: 'rwdepot' },
    { label: 'FUEL DEPOT', note: 'no naked flames, please', at: { x: -622, z: 512, y: 14 }, kind: 'setpiece', ref: 'rwdepot' }, { label: 'THE PATIENT ONES x3', note: 'light has been red since 9', at: { x: -662, z: 445, y: 3 }, kind: 'pods', ref: 'sedan' },
  ],
  plan: [{ text: 'Hit the bus. It is insured', kind: 'hit', ref: 'bus', queue: true, bonus: 400000, name: 'the bus' }, { text: 'Steer the wreck to the pumps', kind: 'steer', at: { x: -676, z: 465.6 }, radius: 11, bonus: 600000, name: 'the pumps' }, { text: 'Blast by tank 5, the loose one', kind: 'setpiece', ref: 'rwdepot', bonus: 1500000, name: 'tank 5', mark: { x: -650, z: 465, y: 7 } }],
  shots: [
    { from: { x: -742, y: 26, z: 402 }, to: { x: -716, y: 20, z: 410 }, look: { x: -676, y: 2, z: 450 }, seconds: 1.8 }, { from: { x: -652, y: 5, z: 429 }, to: { x: -682, y: 4, z: 431 }, look: { x: -666, y: 2.5, z: 446 }, lookTo: { x: -690, y: 2.5, z: 446 }, seconds: 1.5 },
    { from: { x: -662, y: 9, z: 482 }, to: { x: -655, y: 13, z: 486 }, look: { x: -622, y: 7, z: 522 }, seconds: 1.5 }, { from: { x: -830, y: 5, z: 441 }, to: { x: -868, y: 3.4, z: 443 }, look: { x: -690, y: 2, z: 446 }, seconds: 1.2 },
  ],
  parked: [{ def: 'bus', x: -688.6, z: 444, heading: N, count: 1 }, { def: 'tanker', x: -652, z: 437, heading: W, count: 3, gap: 2 }, { def: 'sedan', x: -654, z: 445, heading: E, count: 3 }, { def: 'van', x: -686, z: 459, heading: N, count: 1 }, { def: 'hatch', x: -673, z: 465.5, heading: W, count: 1 }],
  pickups: [{ kind: 'cash', at: { x: -800, z: 444 } }, { kind: 'cash', at: { x: -770, z: 441.5 } }, { kind: 'x2', at: { x: -738, z: 446 } }, { kind: 'traffic', at: { x: -752, z: 440.5 } }, { kind: 'boom', at: { x: -676, z: 466, up: 1.4 } }],
  feed: 1.1, heavies: 0.1, medals: [110_000_000, 150_000_000, 280_000_000], hour: 9, weather: 'clear',
};
const b = BRIDGE, ramp = (z: number): number => rampY(z - b.foot0);
const mindTheGap: CrashSite = {
  id: 'mind-the-gap', name: 'Mind the Gap', district: 'rustwater', level: 2,
  blurb: 'The bridge opens on request. It was requested in March.',
  // from the foot of the ramp: whoever drives, everybody comes down on the same thirty metres of road
  ring: { x: QX + 5, z: 60 }, launch: { x: QX, z: 112, heading: S, speed: 30 },
  line: [{ x: QX, z: 112 }, { x: QX, z: 142, y: ramp(142) }, { x: QX, z: b.hinge0, y: b.deckY }, { x: QX + 1, z: b.hinge0 + LEAF_TIP.d, y: LEAF_TIP.y }, { x: QX + 1.8, z: 208, y: 16.5 }, { x: QX + 2.6, z: 232, y: 16.5 }, { x: QX + 3.4, z: 258, y: 12 }, { x: QX + 4, z: 284, y: 3.5 }],
  focus: { x: QX + 4, z: 304 }, radius: 40,
  targets: [
    { label: 'THE GAP', note: 'mind it', at: { x: QX, z: 200, y: 13 }, kind: 'setpiece', ref: 'rwbridge' }, { label: 'MIDDLE BIT, 90 TONNES', note: 'temporarily up there', at: { x: QX, z: 200, y: 31 }, kind: 'setpiece', ref: 'rwbridge' }, { label: 'WAITING SINCE MARCH x8', note: 'engines running', at: { x: QX + 4, z: 306, y: 4 }, kind: 'pods', ref: 'sedan' },
    { label: 'REPLACEMENT BUS', note: 'replaces the bridge', at: { x: -858, z: 312, y: 5 }, kind: 'heavy', ref: 'bus' }, { label: 'DRUMS UP THE RAMP', note: 'nobody signed for them', at: { x: -878, z: 281, y: 3.4 }, kind: 'explosive', ref: 'barrel' }, { label: 'TANKER, LOST', note: '$3,000,000', at: { x: -851, z: 324, y: 5 }, kind: 'explosive', ref: 'tanker' },
  ],
  plan: [{ text: 'Jump the gap', kind: 'jump', at: { x: QX, z: 230 }, radius: 50, bonus: 500000, name: 'the gap', mark: { x: QX, z: 200, y: 13 } }, { text: 'Land on the queue', kind: 'hit', ref: 'sedan', queue: true, land: true, bonus: 500000, name: 'the queue' }, { text: 'Light the drums on the ramp', kind: 'setpiece', ref: 'rwbridge', bonus: 1500000, name: 'the ramp drums', mark: { x: -878, z: 281, y: 3.4 } }],
  shots: [
    { from: { x: -820, y: 34, z: 150 }, to: { x: -832, y: 26, z: 172 }, look: { x: QX, y: 14, z: 205 }, seconds: 1.8 }, { from: { x: -832, y: 9, z: 244 }, to: { x: -845, y: 17, z: 258 }, look: { x: QX, y: 21, z: 200 }, lookTo: { x: QX + 3, y: 3, z: 304 }, seconds: 1.6 },
    { from: { x: -886, y: 6, z: 318 }, to: { x: -884, y: 8, z: 290 }, look: { x: -866, y: 2.5, z: 302 }, seconds: 1.4 }, { from: { x: -862, y: 7, z: 82 }, to: { x: QX, y: 3.4, z: 97 }, look: { x: QX, y: 11, z: 185 }, seconds: 1.2 },
  ],
  parked: [{ def: 'sedan', x: QX + 4, z: 292, heading: N, count: 8 }, { def: 'bus', x: -858.5, z: 312, heading: N, count: 1 }, { def: 'boxtruck', x: QX - 13, z: 296, heading: N, count: 2, gap: 2 }, { def: 'tanker', x: -851, z: 324, heading: 0.5, count: 1 }],
  pickups: [{ kind: 'cash', at: { x: QX + 3, z: 136 } }, { kind: 'x2', at: { x: QX + 1.8, z: 206, y: 16.5, up: 1 } }, { kind: 'cash', at: { x: QX + 3, z: 234, y: 16, up: 1 } }, { kind: 'traffic', at: { x: QX - 3, z: 150 } }, { kind: 'boom', at: { x: -861, z: 326, up: 1.3 } }],
  feed: 0.9, heavies: 0.12, medals: [165_000_000, 210_000_000, 330_000_000],
};
const returnToSender: CrashSite = {
  id: 'return-to-sender', name: 'Return to Sender', district: 'rustwater', level: 3,
  blurb: 'All goods must leave the quay in one piece. We will settle for several.',
  ring: { x: QX + 5, z: 78 }, launch: { x: QX + 3, z: 162, heading: N, speed: 27 },
  // off the north half of the stuck bridge, downhill all the way to the counter
  line: [{ x: QX + 3, z: 162, y: ramp(162) }, { x: QX + 3, z: 140, y: ramp(140) }, { x: QX + 4, z: 114 }, { x: QX + 4, z: 85 }, { x: QX + 4, z: 60 }, { x: QX + 4.6, z: 34 }],
  focus: { x: QX + 3, z: 0 }, radius: 38,
  targets: [
    { label: 'LORRY QUEUE x3', note: 'paperwork pending', at: { x: QX + 4, z: 20, y: 4.4 }, kind: 'heavy', ref: 'boxtruck' }, { label: 'CONCRETE, STILL WET', note: '$2,200,000', at: { x: QX - 6, z: -10, y: 4.4 }, kind: 'heavy', ref: 'mixer' }, { label: 'DRUMS IN A NICE ROW', note: 'who does that', at: { x: -856.5, z: -19, y: 3 }, kind: 'explosive', ref: 'barrel' },
    { label: 'THREE BOXES', note: 'held up by optimism', at: { x: QX + 1, z: -40, y: 20 }, kind: 'setpiece', ref: 'rwgantry' }, { label: 'GANTRY CRANE', note: 'one good knock', at: { x: QX - 10, z: -40, y: 32 }, kind: 'setpiece', ref: 'rwgantry' }, { label: 'FRAGILE', note: 'says so on the box', at: { x: -845, z: -40, y: 9 }, kind: 'props' },
  ],
  plan: [{ text: 'Hit the lorries. Sign here', kind: 'hit', ref: 'boxtruck', queue: true, bonus: 400000, name: 'the lorry queue' }, { text: 'Steer into the wet concrete', kind: 'hit', ref: 'mixer', queue: true, bonus: 600000, name: 'the wet concrete' }, { text: 'Blast by the gantry crane', kind: 'setpiece', ref: 'rwgantry', bonus: 1500000, name: 'the gantry crane', mark: { x: QX - 10, z: -40, y: 22 } }],
  shots: [
    { from: { x: -806, y: 40, z: 44 }, to: { x: -820, y: 32, z: 28 }, look: { x: QX, y: 12, z: -20 }, seconds: 1.8 }, { from: { x: -860, y: 4.4, z: 40 }, to: { x: -861, y: 5, z: 14 }, look: { x: QX + 4, y: 2.4, z: 14 }, lookTo: { x: QX, y: 16, z: -40 }, seconds: 1.6 },
    { from: { x: -846, y: 5.4, z: 5 }, to: { x: -850, y: 6.6, z: -1 }, look: { x: -857, y: 1.5, z: -14 }, lookTo: { x: -853, y: 9, z: -34 }, seconds: 1.4 }, { from: { x: QX, y: 6, z: 104 }, to: { x: QX + 3, y: ramp(172) + 2.4, z: 172 }, look: { x: QX + 3, y: 6, z: 0 }, seconds: 1.2 },
  ],
  parked: [{ def: 'boxtruck', x: QX + 5, z: 12, heading: N, count: 3, gap: 2 }, { def: 'mixer', x: QX - 6.2, z: -6, heading: S, count: 2, gap: 2 }, { def: 'van', x: QX - 13, z: 8, heading: N, count: 1 }, { def: 'tanker', x: -846.5, z: -20, heading: 0.35, count: 1 }],
  pickups: [{ kind: 'cash', at: { x: QX + 3, z: 136 } }, { kind: 'x2', at: { x: QX + 6, z: 76 } }, { kind: 'cash', at: { x: QX + 2, z: 46 } }, { kind: 'traffic', at: { x: QX - 1, z: 66 } }, { kind: 'boom', at: { x: -859, z: -4, up: 1.3 } }],
  feed: 1.2, heavies: 0.13, medals: [105_000_000, 170_000_000, 380_000_000],
};
/** Drums that somebody left standing in a row: a fuse from each crash site to its star attraction. x, z of a pair. */
export const FUSES: [number, number][] = [
  [-675, 452.6], [-665, 460], // the pumps; tank 5 is one drum too far, somebody has to help
  ...[284, 278.5, 273, 267.4, 261.5, 256, 250.5, 245, 239.8].map((z): [number, number] => [QX - 5.7, z]), // from the junction up the south ramp to the bridge
  [-857.4, -18.6], [-855.6, -18.2], /* clear of the lane at z -14.5: the traffic drove through them before anybody arrived */ [-855.8, -21.5], [-855, -26.6], // the junction to the crane leg
];

// ------------------------------------------------------------------ races
const races: RaceDef[] = [
  { id: 'rw-night-shift', name: 'Night Shift', type: 'circuit', district: 'rustwater', laps: 3, level: 1, blurb: 'Round the quay until somebody clocks off.', start: { x: QX + 4, z: 56, heading: N },
    checkpoints: [{ x: QX, z: -110, name: 'Long Quay' }, { x: -786, z: -206 }, { x: -640, z: -211, name: 'Cold Storage Road' }, { x: -552, z: -60, name: 'Customs' }, { x: -556, z: 100 }, { x: -760, z: 100, name: 'Bilge Street' }, { x: QX, z: 60, name: 'Clocking-off line' }], rivals: 5, traffic: 0.6, hour: 0, weather: 'clear' },
  { id: 'rw-express', name: 'Express Delivery', type: 'sprint', district: 'rustwater', laps: 1, level: 2, blurb: 'Three to five working days, compressed.', start: { x: -640, z: 646, heading: W },
    checkpoints: [{ x: -760, z: 650, name: 'Haddock Way' }, { x: QX, z: 540, name: 'Long Quay South' }, { x: -780, z: 440, name: 'Flashpoint Road' }, { x: SX, z: 340 }, { x: SX, z: 200, y: 2.6, name: 'MV Roughly Seaworthy', radius: 14 }, { x: SX, z: 40, name: 'Spreader Street' }, { x: -610, z: -108, name: 'Coldish Storage', radius: 15 }, { x: -552, z: -150 }, { x: -470, z: -314, name: 'Returns desk' }], rivals: 5, traffic: 0.7, hour: 10.5, weather: 'drizzle' },
  { id: 'rw-inventory', name: 'Inventory', type: 'scramble', district: 'rustwater', laps: 1, level: 3, blurb: 'Seven things are missing. Find them in any order.', start: { x: SX - 4, z: 400, heading: N },
    checkpoints: [{ x: QX, z: -150, name: 'Under the cranes' }, { x: -803, z: -105, name: 'The maze', radius: 14 }, { x: -620, z: 50, name: 'Midnight Market', radius: 14 }, { x: -790, z: 348.5, y: DOCK.floor, name: 'Dry dock', radius: 14 }, { x: -626, z: 396, name: 'Half a ship', radius: 14 }, { x: -526, z: 652, name: 'Harbour' }, { x: QX, z: 600, name: 'Salt works' }, { x: SX, z: 440, name: 'Flashpoint crossing' }], rivals: 5, traffic: 0.6, hour: 7.4, weather: 'fog' },
  { id: 'rw-bridge-too-short', name: 'A Bridge Too Short', type: 'circuit', district: 'rustwater', laps: 3, level: 4, blurb: 'Two halves of a bridge. One of you is optimistic.', start: { x: QX - 4, z: -60, heading: S }, pursuit: 1,
    checkpoints: [{ x: QX, z: 60, name: 'Last chance' }, { x: QX, z: 340, name: 'The far side' }, { x: -780, z: 440 }, { x: -600, z: 441, name: 'Flashpoint Road' }, { x: CXL, z: 200, name: 'The lock' }, { x: -610, z: 2, name: 'Demurrage Drive' }, { x: -790, z: -8 }, { x: QX, z: -40, name: 'Gantry line' }], rivals: 6, traffic: 0.6, hour: 2, weather: 'rain', later: { at: 70, weather: 'storm' }, breaker: { setPiece: 'rwbridge', name: 'CLOSE THE BRIDGE' } },
];

// ------------------------------------------------------------------ finds. The builder puts a billboard_small on every billboard here.
const bb = (i: number, x: number, z: number, heading: number, name: string, y = Y): Collectible => ({ id: `bb-rust-${String(i).padStart(2, '0')}`, kind: 'billboard', pos: { x, y, z }, heading, name, district: 'rustwater' });
const gate = (i: number, x: number, z: number, heading: number, width: number, name: string, y = Y): Collectible => ({ id: `gate-rust-${String(i).padStart(2, '0')}`, kind: 'gate', pos: { x, y, z }, heading, width, name, district: 'rustwater' });
export const BILLBOARDS: Collectible[] = [
  bb(1, -735, -148, W, 'End of aisle A'), bb(2, -852, -205, S, 'North quay'), bb(3, -745, 75, W, 'Track 4'), bb(4, -688, 28, W, 'Market, tradesmen'), bb(5, -594, 140, W, 'Canal head'),
  bb(6, -740, 200, E, 'In the hold', 2.6), bb(7, -748, 372, W, 'Under the keel', DOCK.floor), bb(8, -572, 350, W, 'Breakers, far end'), bb(9, -628, 558, N, 'Behind the tanks'), bb(10, -526, 742, N, 'End of the pier'),
];
const gates: Collectible[] = [
  ...SHEDS.map((s, i) => gate(i + 1, s.x0, s.z, E, 13, ['Lost Property', 'Coldish Storage', 'Misc and Other'][i])), gate(4, -712.5, -128, E, 9, 'Maze, fire exit'), gate(5, -855, 348.5, E, 15, 'Dry dock'), gate(6, -687, 348.5, E, 15, 'Breakers Yard'),
  gate(7, -757, 453, S, 13, 'Salt works'), gate(8, -846, 410, E, 13, 'Spare Boat'), gate(9, -668, 323.5, E, 9, 'Bolts Only'), gate(10, -592, 638.4, N, 14, 'Depot, back way'),
];
const jumps: Collectible[] = [
  { id: 'jump-rust-01', kind: 'jump', pos: { x: QX, y: LEAF_TIP.y, z: 200 }, radius: 21, air: 1, name: 'Mind the Gap', district: 'rustwater' }, { id: 'jump-rust-02', kind: 'jump', pos: { x: DOCK.x1, y: DOCK.lip, z: 348.5 }, heading: E, radius: 14, air: 0.8, name: 'Dry Run', district: 'rustwater' },
  { id: 'jump-rust-03', kind: 'jump', pos: { x: SALT.x, y: Y + SALT.h, z: SALT.z1 }, heading: S, radius: 14, air: 0.9, name: 'Season to Taste', district: 'rustwater' },
];
const landmarks: Landmark[] = [
  { id: 'lm-rust-bridge', name: 'The Lifting Bridge', at: { x: QX, z: 100 } }, { id: 'lm-rust-cranes', name: 'Crane Row', at: { x: QX, z: -97 } }, { id: 'lm-rust-ship', name: 'MV Roughly Seaworthy', at: { x: SX, z: 102 } }, { id: 'lm-rust-market', name: 'Midnight Market', at: { x: SX, z: 50 } },
  { id: 'lm-rust-dock', name: 'The Dry Dock', at: { x: QX, z: 348 } }, { id: 'lm-rust-depot', name: 'Flashpoint Fuels', at: { x: SX, z: 462 } }, { id: 'lm-rust-salt', name: 'The Salt Works', at: { x: QX, z: 560 } }, { id: 'lm-rust-harbour', name: 'Haddock Harbour', at: { x: -520, z: 652 } }, { id: 'lm-rust-lock', name: 'The Lock', at: { x: CXL, z: 200 } }, { id: 'lm-rust-customs', name: 'Customs House', at: { x: -590, z: -214 } },
  { id: 'lm-rust-maze', name: 'Lost in Transit', at: { x: -803, z: -105 }, secret: true }, { id: 'lm-rust-half', name: 'Half a Ship', at: { x: -626, z: 396 }, secret: true },
];
export const rustwaterData: DistrictData = { sites: [tankerTuesday, mindTheGap, returnToSender], races, collectibles: [...BILLBOARDS, ...gates, ...jumps, ...SECRETS.rustwater], landmarks: [...landmarks, ...secretPlaces('rustwater')] };
