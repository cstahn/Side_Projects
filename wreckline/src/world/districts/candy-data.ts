/** CANDY COAST, everything the rules need to know: crash sites, races, things to find, places with names. */
import { secretPlaces, SECRETS } from './secrets-data';
import type { Collectible, CrashSite, DistrictData, Landmark, RaceDef } from './data';
import { BOAT_JUMP } from './candy-beach';
import { beachY, DECK, DODGEMS, SLOPES, slopeY, townY } from './candy-plan';

const PI = Math.PI, up = (x: number, y: number, z: number) => ({ x, y, z });

export const candySites: CrashSite[] = [
  {
    id: 'wheel-of-misfortune', name: 'Wheel of Misfortune', district: 'candy', level: 2,
    blurb: 'Last safety check: 1987. It passed. The inspector did not look up.',
    ring: { x: -120, z: 758 }, launch: { x: -176, z: 749.5, heading: -PI / 2, speed: 34 },
    line: [{ x: -176, z: 749.5 }, { x: -140, z: 754.5 }, { x: -104, z: 757.5 }, { x: -68, z: 758.8 }, { x: -30, z: 760.2 }, { x: 6, z: 761 }, { x: 34, z: 762 }, { x: 52, z: 766 }],
    focus: { x: 62, z: 764 }, radius: 34,
    targets: [
      { label: 'RUSH HOUR', note: 'all going to the seaside', at: { x: 60, z: 756, y: 7 }, kind: 'pods' },
      { label: 'QUEUE x4', note: 'no refunds', at: { x: 56.5, z: 786, y: 7.2 }, kind: 'pods' },
      { label: 'SUNDAY COACH', note: '52 empty seats', at: { x: 76, z: 762, y: 8 }, kind: 'heavy', ref: 'bus' },
      { label: 'FAIRGROUND GAS', note: 'for the balloons', at: { x: 66, z: 820, y: 6.6 }, kind: 'explosive', ref: 'barrel' },
      { label: 'THE WHEEL', note: 'one bolt. We counted', at: { x: 60, z: 850, y: 40 }, kind: 'setpiece', ref: 'wheel-candy' },
      { label: 'BEACH HUTS x40', note: 'in the way, sadly', at: { x: 190, z: 822, y: 4 }, kind: 'props', ref: 'beach_hut' },
    ],
    plan: [
      { text: 'Hit the coach at the gates', kind: 'hit', ref: 'bus', queue: true, bonus: 300_000, name: 'the coach' },
      { text: 'Steer onto the pier', kind: 'steer', at: { x: 60, z: 806, y: DECK }, radius: 14, bonus: 750_000, name: 'the pier', mark: { x: 60, z: 806, y: 7 } },
      { text: 'Blast by the big wheel', kind: 'setpiece', ref: 'wheel-candy', bonus: 2_000_000, name: 'the big wheel', mark: { x: 60, z: 850, y: 14 } },
    ],
    shots: [
      { from: up(20, 17, 740), to: up(52, 14, 770), look: up(60, 22, 850), seconds: 1.9 },
      { from: up(60, 6.4, 800), to: up(60, 7.4, 818), look: up(60, 30, 850), seconds: 1.4 },
      { from: up(122, 12, 880), to: up(138, 9, 868), look: up(60, 24, 850), lookTo: up(180, 2, 824), seconds: 1.5 },
      { from: up(-150, 8, 748), to: up(-168, 5.6, 748), look: up(-176, 5, 749.5), seconds: 1.2 },
    ],
    parked: [
      { def: 'bus', x: 75, z: 763, heading: 0.35 }, { def: 'van', x: 56.2, z: 795, y: DECK, heading: PI, count: 0 }, { def: 'taxi', x: 56.2, z: 788, y: DECK, heading: PI, count: 2 },
      { def: 'boxtruck', x: 88, z: 751, heading: PI / 2 }, { def: 'hatch', x: 38, z: 769, heading: 1.2 },
    ],
    pickups: [{ kind: 'cash', at: { x: -142, z: 754 } }, { kind: 'x2', at: { x: -88, z: 762.4 } }, { kind: 'cash', at: { x: -50, z: 759.6 } }, { kind: 'traffic', at: { x: -8, z: 763.4 } }],
    feed: 1.2, heavies: 0.12, medals: [96_000_000, 150_000_000, 450_000_000], hour: 0.2, weather: 'clear',
  },
  {
    id: 'brain-freeze', name: 'Brain Freeze', district: 'candy', level: 1,
    blurb: 'Forty flavours, sixteen metres, four bolts. Please do not lick the evidence.',
    ring: { x: 440, z: 750.5 }, launch: { x: 494, z: 746.6, heading: PI / 2 - 0.12, speed: 34 },
    line: [{ x: 494, z: 746.6 }, { x: 462, z: 749.6 }, { x: 430, z: 750.8 }, { x: 396, z: 751 }, { x: 362, z: 751.2 }, { x: 336, z: 751 }, { x: 318, z: 750.8 }, { x: 305, z: 750.6 }],
    focus: { x: 288, z: 755 }, radius: 30,
    targets: [
      { label: 'SEASIDE BUS', note: 'sideways since June', at: { x: 301, z: 750.4, y: 8 }, kind: 'heavy', ref: 'bus' },
      { label: 'MILK TANKER', note: 'mostly fuel, sorry', at: { x: 271, z: 740.6, y: 8 }, kind: 'explosive', ref: 'tanker' },
      { label: 'ICE CREAM VANS x3', note: 'jingle sold separately', at: { x: 294, z: 729, y: 7 }, kind: 'pods' },
      { label: 'THE LAST SCOOP', note: '16 m, no sprinkles left', at: { x: 306, z: 737, y: 31 }, kind: 'setpiece', ref: 'cone-brainfreeze' },
      { label: 'DECK CHAIRS', note: 'loss: negligible', at: { x: 262, z: 822, y: 2.4 }, kind: 'props', ref: 'deck_chair' },
    ],
    plan: [
      { text: 'Hit the sideways bus', kind: 'hit', ref: 'bus', queue: true, bonus: 250_000, name: 'the sideways bus' },
      { text: 'Steer into the milk tanker', kind: 'hit', ref: 'tanker', queue: true, bonus: 750_000, name: 'the milk tanker' },
      { text: 'Bring down the giant cone', kind: 'setpiece', ref: 'cone-brainfreeze', bonus: 1_500_000, name: 'the giant cone', mark: { x: 306, z: 737, y: 22 } },
    ],
    shots: [
      { from: up(262, 18, 778), to: up(282, 14, 774), look: up(300, 12, 742), seconds: 1.8 },
      { from: up(290, 6.4, 764), to: up(296, 7.6, 757), look: up(306, 24, 737), seconds: 1.5 },
      { from: up(262, 6.6, 764), to: up(266, 6, 754), look: up(273, 5, 741), seconds: 1.4 },
      { from: up(474, 7.6, 757.6), to: up(487, 5.8, 755.6), look: up(494, 5, 746.6), seconds: 1.3 },
    ],
    parked: [{ def: 'tanker', x: 271, z: 740.6, heading: PI / 2 + 0.06 }, { def: 'van', x: 294, z: 733, heading: PI, count: 2 }, { def: 'boxtruck', x: 275, z: 768.4, heading: PI / 2 }, { def: 'bus', x: 301, z: 750.4, heading: 0.1 }, { def: 'taxi', x: 312, z: 769, heading: -PI / 2, count: 1 }],
    pickups: [{ kind: 'cash', at: { x: 452, z: 750 } }, { kind: 'x2', at: { x: 412, z: 748.8 } }, { kind: 'cash', at: { x: 372, z: 751.2 } }, { kind: 'boom', at: { x: 342, z: 751 } }],
    feed: 1.1, heavies: 0.12, medals: [125_000_000, 230_000_000, 420_000_000], hour: 14.5, weather: 'clear',
  },
  {
    id: 'pier-pressure', name: 'Pier Pressure', district: 'candy', level: 3,
    blurb: 'Everybody else is doing it. The forecourt is rated for four seagulls.',
    ring: { x: 64.6, z: 610 }, launch: { x: 62.6, z: 549, heading: PI, speed: 32 },
    line: [{ x: 62.6, z: 549 }, { x: 62.4, z: 580 }, { x: 62, z: 610 }, { x: 61.4, z: 640 }, { x: 61, z: 670 }, { x: 60.6, z: 700 }, { x: 60.2, z: 728 }, { x: 60, z: 752 }, { x: 59.6, z: 774 }],
    focus: { x: 60, z: 774 }, radius: 36,
    targets: [
      { label: 'PIER QUEUE', note: 'opens at ten. In June', at: { x: 60, z: 788, y: 7 }, kind: 'pods' },
      { label: 'COACH PARTY', note: 'no party', at: { x: 40, z: 792, y: 8 }, kind: 'heavy', ref: 'bus' },
      { label: 'FORECOURT WEST', note: 'max. load: a picnic', at: { x: 27, z: 794, y: 6 }, kind: 'setpiece', ref: 'boardwalk-west' },
      { label: 'BALLOON GAS', note: 'squeaky, then loud', at: { x: 48, z: 782, y: 6.4 }, kind: 'explosive', ref: 'barrel' },
      { label: 'FORECOURT EAST', note: 'max. load: also a picnic', at: { x: 93, z: 794, y: 6 }, kind: 'setpiece', ref: 'boardwalk-east' },
    ],
    plan: [
      { text: 'Hit the queue at the pier', kind: 'hit', queue: true, at: { x: 60, z: 787, y: DECK }, radius: 14, bonus: 250_000, name: 'the pier queue', mark: { x: 60, z: 786, y: 7 } },
      { text: 'Blast by the balloon gas', kind: 'setpiece', ref: 'boardwalk-west', bonus: 1_000_000, name: 'the balloon gas tank', mark: { x: 48, z: 782, y: 6.4 } },
      { text: 'Blast the big wheel as well', kind: 'setpiece', ref: 'wheel-candy', bonus: 1_500_000, name: 'the big wheel', mark: { x: 60, z: 850, y: 14 } },
    ],
    shots: [
      { from: up(18, 20, 760), to: up(40, 15, 758), look: up(56, 4, 794), seconds: 1.9 },
      { from: up(4, 6.6, 776), to: up(8, 6.6, 806), look: up(38, 4.6, 793), seconds: 1.5 },
      { from: up(112, 7, 813), to: up(101, 7.6, 816), look: up(82, 4, 794), seconds: 1.3 },
      { from: up(66, 9.6, 572), to: up(66, 8.4, 558), look: up(62.6, 7.6, 549), seconds: 1.3 },
    ],
    parked: [
      { def: 'sedan', x: 64.2, z: 787, y: DECK, heading: PI, count: 1 }, { def: 'hatch', x: 60.2, z: 786, y: DECK, heading: PI, count: 2 }, { def: 'taxi', x: 56.2, z: 785, y: DECK, heading: PI }, { def: 'bus', x: 60, z: 797, y: DECK, heading: 1.45 }, { def: 'bus', x: 40, z: 794, y: DECK, heading: 1.3 }, { def: 'van', x: 22, z: 788, y: DECK, heading: 0.4 },
      { def: 'taxi', x: 80, z: 788, y: DECK, heading: -0.6 }, { def: 'boxtruck', x: 90, z: 797, y: DECK, heading: 1.8 }, { def: 'sedan', x: 103, z: 789, y: DECK, heading: 0.2 },
    ],
    pickups: [{ kind: 'cash', at: { x: 62.4, z: 588 } }, { kind: 'x2', at: { x: 58, z: 634 } }, { kind: 'cash', at: { x: 61, z: 680 } }, { kind: 'traffic', at: { x: 64.6, z: 716 } }],
    feed: 1, heavies: 0.1, medals: [95_000_000, 120_000_000, 280_000_000], hour: 0.8, weather: 'fog',
  },
];

export const candyRaces: RaceDef[] = [
  { id: 'candy-sugar-rush', name: 'Sugar Coated', blurb: 'Round the pier, round the houses, round again.', type: 'circuit', district: 'candy', laps: 3, start: { x: -90, z: 758.4, heading: -PI / 2 }, rivals: 5, traffic: 0.7, hour: 13.5, weather: 'clear', level: 1,
    checkpoints: [{ x: 100, z: 890, y: DECK, name: 'Pier Loop' }, { x: 20, z: 890, y: DECK, name: 'The Ghost Train Side' }, { x: 174, z: 759, name: 'Dodge This' }, { x: 288, z: 664, name: 'Laundry Corner' }, { x: 170, z: 548, name: 'Marzipan Lane' }, { x: -72, z: 562, name: 'Nougat Row' }, { x: -90, z: 755, name: 'Flamingone' }] },
  { id: 'candy-last-resort', name: 'The Last Resort', blurb: 'From the harbour to the hill. The view is included.', type: 'sprint', district: 'candy', laps: 1, start: { x: -272, z: 706, heading: -PI / 2 - 0.62 }, rivals: 6, traffic: 0.9, hour: 23.2, weather: 'cloudy', later: { at: 0.5, weather: 'rain' }, level: 2, breaker: { setPiece: 'wheel-candy', name: 'Wheel Meet Again' },
    checkpoints: [{ x: -72, z: 562, name: 'Old Town' }, { x: 60, z: 664, name: 'Grand Parade' }, { x: 60, z: 958, y: DECK, name: 'The End of the Pier' }, { x: 288, z: 756, name: 'Brain Freeze' }, { x: 504, z: 558, name: 'Taffy Hill' }, { x: 640, z: 702, name: 'Lighthouse Bend' }, { x: 792, z: 470, name: 'Coast Road' }] },
  { id: 'candy-lost-property', name: 'Lost Property', blurb: 'Six things left on the beach and elsewhere. Any order. Mind the sand.', type: 'scramble', district: 'candy', laps: 1, start: { x: 400, z: 757.6, heading: PI / 2 }, rivals: 6, traffic: 0.6, hour: 8.2, weather: 'clear', level: 2,
    checkpoints: [{ x: 696, z: 793, name: 'Lighthouse' }, { x: 256, z: 788, name: 'Lido Steps' }, { x: -10, z: 622, name: 'Market Square' }, { x: 60, z: 962, y: DECK, name: 'The End' }, { x: -120, z: 760, name: 'Minigolf' }, { x: 400, z: 620, name: 'Clock Tower' }, { x: 60, z: 756, name: 'Pier Gates' }] },
  { id: 'candy-needlework', name: 'Needlework', blurb: 'Eight arches, one lane, no paint left on either side.', type: 'circuit', district: 'candy', laps: 2, start: { x: 60 + 3, z: 706, heading: 0 }, rivals: 4, traffic: 0.35, hour: 22.6, weather: 'drizzle', pursuit: 1, level: 3,
    checkpoints: [{ x: -10, z: 622, name: 'Market Square' }, { x: -140, z: 620, name: 'The Thread, West' }, { x: -130, z: 664, name: 'Linen Lane' }, { x: 131, z: 716, name: 'Dodge This' }, { x: 288, z: 690, name: 'Sherbet Street' }, { x: 400, z: 620, name: 'Clock Tower' }, { x: 240, z: 594, name: 'The Thread, East' }, { x: 62, z: 690, name: 'Grand Parade' }] },
];

const C = (kind: Collectible['kind'], n: number, x: number, y: number, z: number, o: Partial<Collectible>): Collectible => ({ id: `candy-${kind}-${n}`, kind, pos: { x, y, z }, district: 'candy', ...o });
const town = (z: number): number => townY(z) + 0.14, sand = beachY;
/** Nobody draws these but us: candy.ts puts a billboard_small on every billboard and breakable fences across every gate, at exactly this height. */
export const candyFinds: Collectible[] = [
  C('billboard', 1, 139, slopeY(SLOPES[1], 139, 790), 790, { heading: 0, name: 'Out of Office' }), C('billboard', 2, -194, sand(-194, 803.4), 803.4, { heading: -PI / 2 + 0.3, name: 'Hole in One Piece' }), C('billboard', 3, 590, sand(590, 806), 806, { heading: PI / 2, name: 'Boat Show' }), C('billboard', 4, 334, town(716), 717, { heading: 0, name: 'No Diving' }), C('billboard', 5, 214, 0.35, 716, { heading: 0, name: 'Down the Drain' }),
  C('billboard', 6, -118, town(706), 706, { heading: 0, name: 'Tradesmen Only' }), C('billboard', 7, 60, DECK, 942, { heading: 0, name: 'The End is Near' }), C('billboard', 8, 411, town(706), 706, { heading: 0, name: 'Staff Entrance' }), C('billboard', 9, 60, sand(60, 824), 824, { heading: PI / 2, name: 'Under New Management' }), C('billboard', 10, 176, town(596), 596, { heading: PI / 2, name: 'Bless This Mess' }),
  C('gate', 1, -191, town(620), 620, { heading: PI / 2, width: 9, name: 'Thread, West Gate' }), C('gate', 2, 485, town(620), 620.4, { heading: PI / 2, width: 9, name: 'Thread, East Gate' }), C('gate', 3, 139, town(573), 573, { heading: 0, width: 9, name: 'Eye of the Needle' }), C('gate', 4, 125.5, town(682), 682, { heading: 0, width: 9, name: 'Real Cars Welcome' }), C('gate', 5, 214, 0.35, 672, { heading: 0, width: 6, name: 'Storm Drain' }),
  C('gate', 6, -4, DECK, 939.7, { heading: 1.27, width: 10, name: 'The Long Plank' }), C('gate', 7, 262, sand(262, 808), 808, { heading: 0, width: 12, name: 'Lido Steps' }), C('gate', 8, -20, town(690), 690, { heading: 0, width: 9, name: 'Service Entrance' }), C('gate', 9, 669, 3.5, 760, { heading: 2.5, width: 9, name: 'Keeper Gone' }), C('gate', 10, 122, sand(122, 824), 824, { heading: PI / 2, width: 10, name: 'Under the Pier' }),
  C('jump', 1, DODGEMS.cx, DODGEMS.top, DODGEMS.z1 - 1, { heading: PI, radius: 7, air: 1.1, name: 'Over the Boulevard' }), C('jump', 2, -162, 6.8, 793.5, { heading: PI / 2 + 0.3, radius: 6, air: 0.7, name: 'Par for the Coarse' }), C('jump', 3, BOAT_JUMP.x + 7, 2.8, BOAT_JUMP.z, { heading: -PI / 2, radius: 6, air: 0.8, name: 'Show Boating' }),
];
export const candyPlaces: Landmark[] = [
  { id: 'candy-pier-gates', name: 'The Pierless Pier', at: { x: 60, z: 757 } }, { id: 'candy-the-end', name: 'The End', at: { x: 60, z: 962, y: DECK } }, { id: 'candy-brain-freeze', name: 'Brain Freeze', at: { x: 288, z: 757 } }, { id: 'candy-dodge-this', name: 'Dodge This', at: { x: 139, z: 758 } }, { id: 'candy-hotel-last-resort', name: 'The Last Resort', at: { x: 374, z: 755 } },
  { id: 'candy-flamingone', name: 'Flamingone', at: { x: -150, z: 752 } }, { id: 'candy-market', name: 'Market Square', at: { x: -10, z: 622 } }, { id: 'candy-clock', name: 'Five to Midnight', at: { x: 400, z: 620 } }, { id: 'candy-lido', name: 'The Lido', at: { x: 262, z: 764 } }, { id: 'candy-lighthouse', name: 'Keeper Gone', at: { x: 696, z: 793 } },
  { id: 'candy-last-gas', name: 'Last Gas', at: { x: -262, z: 708 } }, { id: 'candy-bend', name: 'Lighthouse Bend', at: { x: 640, z: 702 } }, { id: 'candy-drain', name: 'Storm Drain', at: { x: 214, z: 700, y: 0.35 }, secret: true }, { id: 'candy-under-pier', name: 'Under the Pier', at: { x: 60, z: 824, y: -0.3 }, secret: true }, { id: 'candy-pool', name: 'No Diving', at: { x: 334, z: 696 }, secret: true },
];
export const candyData: DistrictData = { sites: candySites, races: candyRaces, collectibles: [...candyFinds, ...SECRETS.candy], landmarks: [...candyPlaces, ...secretPlaces('candy')] };
