/** REDROCK, plain data: three crash sites, four races, thirteen things to find on wheels, ten billboards, places with names. */
import { secretPlaces, SECRETS } from './secrets-data';
import { at, arc } from './redrock-land';
import type { Collectible, CrashSite, DistrictData, Landmark, RaceDef } from './data';
import { ARROYO, BOWL, HAUL, MINE } from './redrock-roads';

const district = 'redrock' as const, PI = Math.PI;
/** Point in the frame of the petrol station: a = to its right, c = towards the road (see petrol() in redrock-build.ts). */
const G = (a: number, c: number) => ({ x: Math.round((82 + 0.9359 * a - 0.3523 * c) * 10) / 10, z: Math.round((-641 + 0.3523 * a + 0.9359 * c) * 10) / 10 }), GH = -0.36;

export const checkoutTime: CrashSite = {
  id: 'checkout-time', name: 'Checkout Time', district, level: 1, hour: 14, weather: 'clear',
  blurb: 'Guests are kindly asked to leave by eleven. It is now considerably later than eleven.',
  ring: { x: 24.5, z: -490 }, launch: { x: 8, z: -452, heading: -0.355, speed: 34 },
  line: [{ x: 8, z: -452 }, { x: 21, z: -486 }, { x: 35, z: -524 }, { x: 49.5, z: -561 }, { x: 62, z: -592 }, { x: 70, z: -613 }],
  focus: { x: 75, z: -611 }, radius: 38,
  targets: [
    { label: 'TAXI QUEUE x3', note: 'The meters are running', at: { ...G(0, 20), y: 26.6 }, kind: 'pods' },
    { label: 'GAS PUMPS', note: 'Please do not. Please.', at: { ...G(-2.5, 0), y: 27.6 }, kind: 'explosive', ref: 'gas_pump' },
    { label: 'FUEL DELIVERY', note: '30,000 litres, on time', at: { ...G(17, 5), y: 28 }, kind: 'heavy' },
    { label: 'COACH PARTY', note: 'Seats 52. Contains 0', at: { ...G(-15, 9), y: 28 }, kind: 'heavy' },
    { label: 'WATER TOWER', note: '80 tonnes, two good legs', at: { x: 126, z: -652, y: 44 }, kind: 'setpiece', ref: 'watertower' },
    { label: 'EGGS & REGRETS', note: 'Kitchen closes any moment', at: { x: 150, z: -611, y: 30.5 }, kind: 'glass', ref: 'shop_window' },
  ],
  plan: [
    { text: 'Ram the taxi queue', kind: 'hit', ref: 'taxi', queue: true, bonus: 250_000, name: 'the taxi queue' },
    { text: 'Roll into the gas pumps', kind: 'steer', at: G(0, 0), radius: 10, bonus: 500_000, name: 'the gas pumps' },
    { text: 'Bring down the water tower', kind: 'setpiece', ref: 'watertower', bonus: 1_000_000, name: 'the water tower', mark: { x: 126, z: -652, y: 40 } },
  ],
  shots: [
    { from: { x: 20, y: 62, z: -570 }, to: { x: 52, y: 52, z: -588 }, look: { x: 88, y: 27, z: -634 }, lookTo: { x: 100, y: 30, z: -640 }, seconds: 1.7 },
    { from: { x: 62, y: 26.4, z: -606 }, to: { x: 70, y: 27, z: -622 }, look: { ...G(0, 14), y: 25.5 }, lookTo: { ...G(-2.5, 0), y: 26 }, seconds: 1.5 },
    { from: { x: 98, y: 27.5, z: -614 }, to: { x: 103, y: 30, z: -622 }, look: { x: 120, y: 32, z: -648 }, lookTo: { x: 126, y: 41, z: -652 }, seconds: 1.5 },
    { from: { x: 40, y: 30, z: -520 }, to: { x: 14, y: 21.5, z: -452 }, look: { x: 70, y: 25, z: -611 }, lookTo: { x: 60, y: 24, z: -590 }, seconds: 1.3 },
  ],
  parked: [
    { ...G(0, 15), heading: GH, def: 'taxi', count: 3, gap: 1.3 }, { ...G(-4.6, 1), heading: GH, def: 'sedan', count: 1, gap: 2 }, { ...G(4.6, -1), heading: GH, def: 'hatch', count: 1, gap: 2 },
    { ...G(17.5, 6), heading: GH + 0.25, def: 'tanker' }, { ...G(-15.5, 9), heading: GH + 1.2, def: 'bus' }, { x: 122, z: -632, heading: 1.2, def: 'van' }, { x: 116, z: -640, heading: 1.05, def: 'sedan' },
  ],
  pickups: [{ kind: 'cash', at: { x: 21, z: -486 } }, { kind: 'x2', at: { x: 38, z: -524 } }, { kind: 'cash', at: { x: 49, z: -561 } }, { kind: 'traffic', at: { x: 55.5, z: -580 } }, { kind: 'boom', at: { ...G(9, 13), up: 1.2 } }],
  feed: 1.1, heavies: 0.14, medals: [75_000_000, 190_000_000, 370_000_000],
};

export const offTheRails: CrashSite = {
  id: 'off-the-rails', name: 'Off the Rails', district, level: 2, hour: 1.5, weather: 'clear',
  blurb: 'The bridge was inspected this morning. The inspector used the word "bridge" twice, so that is a pass.',
  ring: { x: -335, z: -566.5 }, launch: { x: -318, z: -567, heading: -1.6, speed: 34 },
  line: [{ x: -318, z: -567 }, { x: -278, z: -571 }, { x: -240, z: -581.5 }, { x: -204, z: -595.5 }, { x: -168, z: -609.5 }, { x: -146, z: -617 }],
  focus: { x: -124, z: -625 }, radius: 36,
  targets: [
    { label: 'STUCK LORRY', note: 'Height limit: optimistic', at: { x: -136, z: -620, y: 23.5 }, kind: 'heavy' },
    { label: 'TANKER', note: 'Goes boom. Do share', at: { x: -84, z: -622, y: 23.6 }, kind: 'heavy' },
    { label: 'BRIDGE LEG', note: 'Load-bearing. Was', at: { x: -120, z: -610, y: 30 }, kind: 'setpiece', ref: 'trestle' },
    { label: 'ORE TRAIN', note: '160 tonnes, waiting', at: { x: -120, z: -626, y: 53 }, kind: 'setpiece', ref: 'trestle' },
    { label: 'ROAD WORKS', note: 'Barrels, by the dozen', at: { x: -133, z: -634, y: 22 }, kind: 'explosive', ref: 'barrel' },
  ],
  plan: [
    { text: 'Hit the stuck lorry', kind: 'hit', ref: 'boxtruck', queue: true, bonus: 250_000, name: 'the stuck lorry' },
    { text: 'Blast by the bridge leg', kind: 'detonate', at: { x: -120, z: -614 }, radius: 24, bonus: 750_000, name: 'the bridge leg' },
    { text: 'Bring the ore train down', kind: 'setpiece', ref: 'trestle', bonus: 1_500_000, name: 'the ore train', mark: { x: -120, z: -626, y: 46 } },
  ],
  shots: [
    { from: { x: -196, y: 40, z: -582 }, to: { x: -172, y: 36, z: -594 }, look: { x: -120, y: 40, z: -626 }, lookTo: { x: -122, y: 30, z: -624 }, seconds: 1.8 },
    { from: { x: -158, y: 22.6, z: -626 }, to: { x: -148, y: 24.2, z: -630 }, look: { x: -130, y: 21, z: -620 }, lookTo: { x: -116, y: 24, z: -616 }, seconds: 1.5 },
    { from: { x: -96, y: 23, z: -622 }, to: { x: -98, y: 28, z: -626 }, look: { x: -120, y: 29, z: -616 }, lookTo: { x: -120, y: 41, z: -622 }, seconds: 1.5 },
    { from: { x: -262, y: 27, z: -570 }, to: { x: -308, y: 20.5, z: -563 }, look: { x: -180, y: 21, z: -602 }, lookTo: { x: -250, y: 18, z: -576 }, seconds: 1.2 },
  ],
  parked: [
    { x: -141, z: -617.4, heading: -1.36, def: 'boxtruck' }, { x: -146, z: -612.4, heading: -1.36, def: 'van' }, { x: -84, z: -622.6, heading: -1.62, def: 'tanker' }, { x: -121, z: -620.5, heading: -0.9, def: 'bus' },
    { x: -128, z: -631, heading: 1.75, def: 'mixer' }, { x: -112, z: -632.5, heading: 1.55, def: 'sedan', count: 1, gap: 1.4 },
  ],
  pickups: [{ kind: 'cash', at: { x: -278, z: -571 } }, { kind: 'x2', at: { x: -240, z: -581.5 } }, { kind: 'cash', at: { x: -204, z: -595.5 } }, { kind: 'traffic', at: { x: -180, z: -606 } }, { kind: 'boom', at: { x: -152, z: -626, up: 1.2 } }],
  feed: 0.95, heavies: 0.05, medals: [150_000_000, 215_000_000, 280_000_000],
};

const H = (s: number, o = 0) => { const p = at(HAUL, s); return { x: Math.round((p.x - p.dz * o) * 10) / 10, z: Math.round((p.z + p.dx * o) * 10) / 10 }; };
export const gravelBusiness: CrashSite = {
  id: 'gravel-business', name: 'Gravel Business', district, level: 3, hour: 23, weather: 'clear',
  blurb: 'All staff have been told to keep clear of the slope. All staff are fictional, so that went well.',
  ring: { x: 380, z: -741 }, launch: { ...H(12), heading: -2.31, speed: 32 },
  line: [H(12), H(45), H(80), H(115), H(150), H(182), { x: 560, z: -587 }],
  focus: { x: 566, z: -577 }, radius: 38,
  targets: [
    { label: 'WEIGHBRIDGE QUEUE', note: 'Everything is overweight', at: { x: 563, z: -584, y: 39.5 }, kind: 'pods' },
    { label: 'CEMENT x2', note: 'Sets in 40 minutes', at: { x: 585, z: -586, y: 40 }, kind: 'heavy' },
    { label: 'LOOSE PIPES', note: 'They were stacked once', at: { ...H(150, 6.4), y: 44 }, kind: 'props', ref: 'pipe_stack' },
    { label: 'CHIMNEY', note: '42 m, retired', at: { x: 528, z: -579, y: 70 }, kind: 'setpiece', ref: 'chimney' },
    { label: 'GENERATORS', note: 'Do not tap. Or do', at: { x: 552, z: -598, y: 38.5 }, kind: 'explosive', ref: 'generator' },
  ],
  plan: [
    { text: 'Hit the lorry queue in person', kind: 'hit', self: true, queue: true, at: { x: 562, z: -585 }, radius: 18, bonus: 250_000, name: 'the lorry queue' },
    { text: 'Steer into the cement mixers', kind: 'hit', ref: 'mixer', queue: true, self: true, bonus: 500_000, name: 'the cement mixers' },
    { text: 'Blast by the chimney', kind: 'setpiece', ref: 'chimney', bonus: 1_000_000, name: 'the chimney', mark: { x: 528, z: -579, y: 52 } },
  ],
  shots: [
    { from: { x: 604, y: 74, z: -540 }, to: { x: 590, y: 62, z: -548 }, look: { x: 552, y: 42, z: -588 }, lookTo: { x: 562, y: 38, z: -582 }, seconds: 1.7 },
    { from: { x: 553, y: 38.6, z: -567 }, to: { x: 566, y: 38.8, z: -566 }, look: { x: 566, y: 37, z: -584 }, lookTo: { x: 584, y: 37.5, z: -586 }, seconds: 1.5 },
    { from: { x: 560, y: 40, z: -556 }, to: { x: 556, y: 44, z: -552 }, look: { x: 530, y: 48, z: -578 }, lookTo: { x: 528, y: 68, z: -579 }, seconds: 1.5 },
    { from: { x: 500, y: 58, z: -642 }, to: { x: 420, y: 69, z: -724 }, look: { x: 552, y: 38, z: -594 }, lookTo: { x: 500, y: 48, z: -645 }, seconds: 1.3 },
  ],
  parked: [
    { x: 561, z: -586, heading: -1.42, def: 'boxtruck' }, { x: 584, z: -584.6, heading: 1.75, def: 'mixer' }, { x: 592, z: -591, heading: 1.5, def: 'mixer' }, { x: 573, z: -582.5, heading: 0.1, def: 'van' },
    { x: 552, z: -576.5, heading: -0.4, def: 'sedan' }, { x: 598, z: -583, heading: 1.6, def: 'sedan', count: 1, gap: 1.4 },
  ],
  pickups: [{ kind: 'cash', at: H(45) }, { kind: 'x2', at: H(80) }, { kind: 'cash', at: H(115) }, { kind: 'traffic', at: H(150) }, { kind: 'boom', at: { x: 566, z: -574, up: 1.2 } }],
  feed: 1, heavies: 0.12, medals: [180_000_000, 245_000_000, 360_000_000],
};

// ------------------------------------------------------------------ races
const cp = (name: string, x: number, z: number, radius?: number) => ({ name, x, z, ...(radius ? { radius } : {}) });
const races: RaceDef[] = [
  { id: 'red-ring', name: 'Red Dust Ring', blurb: 'Down the canyon, up the quarry, home along the cliff. The bridge is fine. Mostly.', type: 'circuit', district, laps: 2, level: 1, rivals: 5, traffic: 0.6, hour: 16.9, weather: 'clear', start: { x: -338, z: -571.6, heading: -1.6 },
    checkpoints: [cp('Low Bridge', -120, -626), cp('Last Gasp', 75, -588), cp('Quarry Gate', 434, -527), cp('Top of the Quarry', 700, -590), cp('Scenic Drop', 232, -744.8), cp('Very Short Cut', -350, -687.3), cp('West Gate', -690, -495, 16), cp('The Croquet Hoop', -388, -580)], breaker: { setPiece: 'trestle', name: 'Redrock & Back Railway' } },
  { id: 'gravity-assisted', name: 'Gravity Assisted', blurb: 'From the highest road in Splinter Bay to the lowest. Brakes are a personal decision.', type: 'sprint', district, laps: 1, level: 2, rivals: 5, traffic: 0.5, hour: 23.5, weather: 'clear', start: { x: 247, z: -744.8, heading: PI / 2 },
    checkpoints: [cp('No Refunds', -20, -721), cp('Very Short Cut', -350, -687.3), cp('The Bend', -692, -743), cp('West Gate', -690, -495, 16), cp('The Lizard', -590, -606), cp('Arroyo Road', -452, -450), cp('Back Way Out', -434, -335)] },
  { id: 'lost-property', name: 'Unattended Baggage', blurb: 'Six things were left lying around the canyon. Bring the car, forget the order.', type: 'scramble', district, laps: 1, level: 3, rivals: 4, traffic: 0.7, hour: 10, weather: 'clear', start: { x: 28, z: -505, heading: -0.365 },
    checkpoints: [cp('The Lizard', -578, -547), cp('The Bowl', 577, -487, 18), cp('Scenic Drop', 232, -744.8), { ...cp('Nobody\'s Business', at(MINE, 180).x, at(MINE, 180).z), y: at(MINE, 180).y }, cp('Low Bridge', -120, -626), cp('The Giant Spanner', 409, -564), cp('Last Gasp', 75, -588)] },
  { id: 'flash-flood', name: 'Flash Flood', blurb: 'The river is dry. The forecast disagrees. Dirt, mud and one short flight.', type: 'circuit', district, laps: 2, level: 4, rivals: 5, traffic: 0.35, pursuit: 1, hour: 15, weather: 'cloudy', later: { at: 60, weather: 'storm' }, start: { x: 230, z: -578.6, heading: 1.78 },
    checkpoints: [cp('Under the Bridge', -125, -590), cp('River Bend', -315, -532), cp('Arroyo Leap', ARROYO.a.x - 26, ARROYO.a.z - 26), cp('The Lizard', -597, -570), cp('The Croquet Hoop', -388, -580), { ...cp('Nobody\'s Business', at(MINE, 180).x, at(MINE, 180).z), y: at(MINE, 180).y }, cp('Scenic Drop', 232, -744.8), cp('Haul Ramp', at(HAUL, 100).x, at(HAUL, 100).z), cp('Quarry Gate', 434, -527), cp('Canyon Road', 262, -587.5)] },
];

// ------------------------------------------------------------------ things to find. Heights are filled in when the district is built.
export interface Spot { x: number; z: number; h: number; y?: number }
const M = (s: number): Spot => { const p = at(MINE, s); return { x: p.x, z: p.z, y: p.y, h: Math.atan2(-p.dx, -p.dz) }; };
export const BILLBOARDS: Spot[] = [{ x: -470, z: -692, h: 0.6 }, { x: -118, z: -586, h: -1.6 }, { x: 122, z: -676, h: 2.6 }, { x: 600, z: -639, h: 3.1 }, { x: -582, z: -553, h: 0.6 }, { x: -531, z: -482, h: 2.3 }, { x: 252, z: -724, h: 0.2 }, M(205), { x: -350, z: -620, h: 0 }, { x: BOWL.x, z: BOWL.z, y: BOWL.floor + 1.72, h: -1.0 }];
export const GATES: (Spot & { t: 'fence_wood' | 'fence_chain' | 'fence_metal' })[] = [{ x: -690, z: -375, h: 1.84, t: 'fence_wood' }, { x: -472, z: -527, h: 2.05, t: 'fence_wood' }, { x: 6, z: -569, h: 1.3, t: 'fence_metal' }, { x: 366, z: -566, h: 1.6, t: 'fence_chain' }, { x: 412, z: -729, h: -2.3, t: 'fence_chain' }, { x: -461, z: -413, h: 0.79, t: 'fence_wood' }, { ...M(16), t: 'fence_wood' }, { ...M(376), t: 'fence_wood' }, { x: 596, z: -537, h: PI, t: 'fence_metal' }, { x: 650, z: -611, h: 1.5, t: 'fence_chain' }];
const pos = (s: Spot) => ({ x: s.x, y: s.y ?? NaN, z: s.z });
const collectibles: Collectible[] = [
  ...BILLBOARDS.map((s, i): Collectible => ({ id: `bb-redrock-${String(i + 1).padStart(2, '0')}`, kind: 'billboard', district, pos: pos(s) })),
  ...GATES.map((s, i): Collectible => ({ id: `gate-redrock-${String(i + 1).padStart(2, '0')}`, kind: 'gate', district, pos: pos(s), heading: s.h, width: 9 })),
  { id: 'jump-redrock-01', kind: 'jump', district, name: 'Bridge Is a Strong Word', pos: { x: ARROYO.lipA.x, y: NaN, z: ARROYO.lipA.z }, heading: Math.atan2(32, 32), radius: 17, air: 0.9 },
  { id: 'jump-redrock-02', kind: 'jump', district, name: 'No Refunds', pos: { x: -6, y: NaN, z: -711 }, heading: PI, radius: 26, air: 1.2 },
  { id: 'jump-redrock-03', kind: 'jump', district, name: 'Hard Landing Quarry', pos: { x: 586, y: NaN, z: -690 }, heading: PI, radius: 26, air: 1 },
];
const landmarks: Landmark[] = [
  { id: 'rr-motel', name: 'Tumbledown Motel', at: { x: 107, z: -579 } }, { id: 'rr-gasp', name: 'Last Gasp', at: { x: 75, z: -588 } }, { id: 'rr-bridge', name: 'Low Bridge', at: { x: -120, z: -626 } }, { id: 'rr-hoop', name: 'The Croquet Hoop', at: { x: -388, z: -580 } }, { id: 'rr-lizard', name: 'The Lizard', at: { x: -590, z: -606 } },
  { id: 'rr-drop', name: 'Scenic Drop', at: { x: 232, z: -744.8 } }, { id: 'rr-quarry', name: 'Quarry Gate', at: { x: 434, z: -527 } }, { id: 'rr-top', name: 'Top of the Quarry', at: { x: 700, z: -590 } }, { id: 'rr-west', name: 'West Gate', at: { x: -690, z: -495 } }, { id: 'rr-spanner', name: 'The Giant Spanner', at: { x: 409, z: -564 } },
  { id: 'rr-bowl', name: 'The Bowl', at: { x: BOWL.x, z: BOWL.z }, secret: true }, { id: 'rr-mine', name: 'Nobody\'s Business Mine', at: { x: at(MINE, 180).x, z: at(MINE, 180).z, y: at(MINE, 180).y }, secret: true }, { id: 'rr-river', name: 'The Dry River', at: { x: -201, z: -568 }, secret: true },
];
export const redrockData: DistrictData = { sites: [checkoutTime, offTheRails, gravelBusiness], races, collectibles: [...collectibles, ...SECRETS.redrock], landmarks: [...landmarks, ...secretPlaces('redrock')] };
/** Called at the end of the build: puts every found-thing on the ground it stands on. */
export function settleData(groundY: (x: number, z: number) => number): void { for (const c of collectibles) if (!Number.isFinite(c.pos.y)) c.pos.y = groundY(c.pos.x, c.pos.z); void arc; }
