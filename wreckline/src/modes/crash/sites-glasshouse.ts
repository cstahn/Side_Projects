/**
 * The four crash sites of Glasshouse, on the existing 3 x 3 downtown. Worked examples for docs/CRASH-SITES-v0.1.md.
 * `DRESSING` is what the wreckers left on site beforehand: extra props, put down once when the city is built.
 */
import type { CrashSite } from '../../world/districts/data';

const PI = Math.PI, up = (x: number, y: number, z: number) => ({ x, y, z });

export const glasshouseSites: CrashSite[] = [
  {
    id: 'four-way', name: 'Four-Way Stop', district: 'glasshouse', level: 1,
    blurb: 'The busiest crossing in the bay. We asked everyone to stop. Nobody did.',
    ring: { x: 5, z: 172 }, launch: { x: 2, z: 176, heading: 0, speed: 32 },
    line: [{ x: 2, z: 176 }, { x: 0.5, z: 150 }, { x: -1.5, z: 118 }, { x: -2.2, z: 88 }, { x: -2, z: 58 }, { x: -1, z: 30 }, { x: 0, z: 10 }],
    focus: { x: 0, z: -3 }, radius: 30,
    targets: [
      { label: 'RUSH HOUR', note: 'all of it, sideways', at: { x: 0, z: 0, y: 3 }, kind: 'pods' },
      { label: 'QUEUE x3', note: 'waiting very politely', at: { x: 6, z: 27, y: 2.6 }, kind: 'pods' },
      { label: 'TANKER', note: 'goes boom', at: { x: 30, z: -3.6, y: 4 }, kind: 'explosive', ref: 'tanker' },
      { label: 'NIGHT BUS', note: 'not in service. Ever', at: { x: -3, z: -21, y: 4 }, kind: 'heavy', ref: 'bus' },
      { label: 'CRANE', note: 'one good knock', at: { x: 29, z: -58, y: 14 }, kind: 'setpiece', ref: 'crane' },
      { label: 'GIANT DOUGHNUT', note: 'not to scale. It is.', at: { x: 2, z: -76, y: 13 }, kind: 'setpiece', ref: 'crane' },
    ],
    plan: [
      { text: 'Boost into the crossing', kind: 'hit', at: { x: 0, z: 0 }, radius: 24, bonus: 250_000 },
      { text: 'Steer right, into the tanker', kind: 'hit', ref: 'tanker', bonus: 750_000 },
      { text: 'Blast near the crane', kind: 'setpiece', ref: 'crane', bonus: 1_500_000 },
    ],
    shots: [
      { from: up(13, 19, 44), to: up(-12, 15, 34), look: up(0, 1, 0), seconds: 1.9 },
      { from: up(9, 2.4, 6), to: up(14, 2.8, 7.4), look: up(30, 2, -4), seconds: 1.4 },
      { from: up(-9, 3, -12), to: up(-9, 6, -30), look: up(26, 24, -58), lookTo: up(8, 12, -72), seconds: 1.6 },
      { from: up(8, 4.5, 150), to: up(4, 1.7, 170), look: up(2, 1, 176), seconds: 1.3 },
    ],
    parked: [
      { def: 'taxi', x: 6, z: 25, heading: 0, count: 3 }, { def: 'tanker', x: 30, z: -3.6, heading: PI / 2 },
      { def: 'bus', x: -3, z: -21, heading: 1.15 }, { def: 'van', x: -6.4, z: -33, heading: PI, count: 2 }, { def: 'boxtruck', x: 10, z: -34, heading: 0.1 },
    ],
    pickups: [{ kind: 'cash', at: { x: 0.5, z: 146 } }, { kind: 'x2', at: { x: -5.5, z: 104 } }, { kind: 'cash', at: { x: -2.2, z: 82 } }, { kind: 'traffic', at: { x: 3.4, z: 62 } }],
    feed: 1.1, heavies: 0.12, medals: [4_000_000, 15_000_000, 40_000_000], hour: 0.4, weather: 'clear',
  },
  {
    id: 'window-shopping', name: 'Window Shopping', district: 'glasshouse', level: 1,
    blurb: 'Fresh glass, both sides, delivered this evening. Please look with your eyes.',
    ring: { x: 134, z: -111 }, launch: { x: 137, z: -113.5, heading: PI / 2 - 0.04, speed: 36 },
    line: [{ x: 137, z: -113.5 }, { x: 112, z: -113 }, { x: 84, z: -112 }, { x: 56, z: -111.2 }, { x: 34, z: -110.8 }, { x: 16, z: -110.6 }],
    focus: { x: 0, z: -108 }, radius: 32,
    targets: [
      { label: 'NIGHT BUS x2', note: 'back to back', at: { x: -3, z: -107, y: 4.4 }, kind: 'heavy', ref: 'bus' },
      { label: 'GLASS FRONTS', note: '$19,000 a pane', at: { x: -32, z: -124.6, y: 3.2 }, kind: 'glass', ref: 'shop_window' },
      { label: 'WINDOW DELIVERY', note: 'sign here, please', at: { x: -26, z: -101, y: 3 }, kind: 'glass', ref: 'glass_panel' },
      { label: 'GENERATORS', note: 'keep away. Or do not', at: { x: 15, z: -99, y: 2.2 }, kind: 'explosive', ref: 'generator' },
      { label: 'GIANT DOUGHNUT', note: 'rolls. Trust us', at: { x: 2, z: -76, y: 13 }, kind: 'setpiece', ref: 'crane' },
    ],
    plan: [
      { text: 'Hit the buses', kind: 'hit', ref: 'bus', bonus: 300_000 },
      { text: 'Steer into the shop windows', kind: 'hit', ref: 'shop_window', bonus: 500_000 },
      { text: 'Blast near the crane', kind: 'setpiece', ref: 'crane', bonus: 1_500_000 },
    ],
    shots: [
      { from: up(34, 16, -101), to: up(27, 12, -110), look: up(-6, 1, -110), seconds: 1.8 },
      { from: up(-8, 2, -114), to: up(-42, 2.2, -114), look: up(-28, 2, -125), lookTo: up(-58, 2, -125), seconds: 1.6 },
      { from: up(-9, 3.2, -103), to: up(-8, 5, -96), look: up(4, 13, -74), seconds: 1.4 },
      { from: up(116, 3.4, -108), to: up(131, 1.7, -109), look: up(137, 1, -113.5), seconds: 1.2 },
    ],
    parked: [
      { def: 'bus', x: -2.2, z: -106, heading: PI + 0.5 }, { def: 'bus', x: -11, z: -115, heading: PI / 2 + 0.3 },
      { def: 'boxtruck', x: -22, z: -104, heading: PI / 2 }, { def: 'taxi', x: 5.8, z: -91, heading: 0, count: 2 }, { def: 'van', x: -45, z: -117, heading: PI / 2, count: 2 },
    ],
    pickups: [{ kind: 'cash', at: { x: 104, z: -112.6 } }, { kind: 'x2', at: { x: 72, z: -115 } }, { kind: 'cash', at: { x: 50, z: -108.6 } }, { kind: 'boom', at: { x: 30, z: -114.6 } }],
    feed: 1, heavies: 0.08, medals: [4_000_000, 15_000_000, 40_000_000], hour: 22.8, weather: 'drizzle',
  },
  {
    id: 'level-five', name: 'Level Five', district: 'glasshouse', level: 1,
    blurb: 'The car park has five levels. Two are finished. You will be using the edge.',
    ring: { x: 94, z: 106.5 }, launch: { x: 94, z: 101, heading: 0, speed: 27 },
    line: [{ x: 94, z: 101, y: 0.2 }, { x: 94, z: 90, y: 0.4 }, { x: 94, z: 66, y: 3.1 }, { x: 94, z: 42, y: 5.8 }, { x: 94, z: 19, y: 8.4 }, { x: 94, z: 2, y: 9.8 }, { x: 94, z: -14, y: 8.6 }, { x: 94, z: -30, y: 4.4 }],
    focus: { x: 94, z: -34 }, radius: 34,
    targets: [
      { label: 'CONCRETE QUEUE', note: 'mixers x2, still wet', at: { x: 94, z: -37, y: 4.4 }, kind: 'heavy', ref: 'mixer' },
      { label: 'SITE ENTRANCE', note: 'deliveries all night', at: { x: 134, z: -41, y: 3 }, kind: 'pods' },
      { label: 'FUEL BARRELS', note: 'stored creatively', at: { x: 86, z: -42, y: 2 }, kind: 'explosive', ref: 'barrel' },
      { label: 'WINDOWS, NEW', note: 'three rows of them', at: { x: 94, z: -62, y: 2.6 }, kind: 'glass', ref: 'glass_panel' },
      { label: 'CRANE', note: 'load-bearing, sort of', at: { x: 31, z: -58, y: 14 }, kind: 'setpiece', ref: 'crane' },
      { label: 'THE EDGE', note: 'mind it', at: { x: 94, z: 17, y: 10 }, kind: 'props' },
    ],
    plan: [
      { text: 'Off the roof, full boost', kind: 'jump', bonus: 250_000 },
      { text: 'Land on the cement mixers', kind: 'hit', ref: 'mixer', bonus: 600_000 },
      { text: 'Blast your way to the crane', kind: 'setpiece', ref: 'crane', bonus: 2_000_000 },
    ],
    shots: [
      { from: up(112, 17, 4), to: up(104, 14, -4), look: up(94, 1, -36), seconds: 1.7 },
      { from: up(100, 2.4, -26), to: up(101, 3, -40), look: up(93, 3, -38), lookTo: up(92, 3, -54), seconds: 1.5 },
      { from: up(84, 4, -44), to: up(80, 6, -40), look: up(34, 20, -56), seconds: 1.3 },
      { from: up(98, 13, 10), to: up(96, 11, 30), look: up(94, 8, 20), lookTo: up(94, 2, 90), seconds: 1.5 },
    ],
    parked: [
      { def: 'mixer', x: 94, z: -36, heading: PI + 0.06, count: 2, gap: 2 }, { def: 'boxtruck', x: 104, z: -34, heading: 2.6 },
      { def: 'van', x: 84.5, z: -34, heading: 0.5, count: 2 }, { def: 'hatch', x: 101, z: -54, heading: 0.2, count: 2 }, { def: 'tanker', x: 70, z: -41, heading: PI / 2 + 0.06 },
    ],
    pickups: [{ kind: 'cash', at: { x: 94, z: 80 } }, { kind: 'cash', at: { x: 94, z: 48 } }, { kind: 'x2', at: { x: 94, z: 0, y: 8.6 } }, { kind: 'boom', at: { x: 97, z: 26 } }],
    feeders: [
      [{ x: 146, z: -84 }, { x: 146, z: -58 }, { x: 141, z: -44 }, { x: 130, z: -41 }, { x: 112, z: -41.5 }, { x: 94, z: -44 }, { x: 74, z: -49 }, { x: 50, z: -50 }, { x: 26, z: -40 }, { x: 8, z: -34 }],
      [{ x: 60, z: -112 }, { x: 80, z: -111 }, { x: 90, z: -106 }, { x: 94, z: -96 }, { x: 94, z: -70 }, { x: 94, z: -40 }, { x: 94, z: -14 }, { x: 94, z: 2 }],
      [{ x: 14, z: -3 }, { x: 62, z: -4 }, { x: 80, z: -5 }, { x: 90, z: -11 }, { x: 95, z: -24 }, { x: 95, z: -44 }, { x: 95, z: -80 }, { x: 94, z: -100 }],
    ],
    feed: 0.9, heavies: 0.2, medals: [4_000_000, 15_000_000, 40_000_000], hour: 1.5, weather: 'clear',
  },
  {
    id: 'off-ramp', name: 'Off-Ramp', district: 'glasshouse', level: 2,
    blurb: 'The Skyway is closed because it stops. We put a queue underneath, for contrast.',
    ring: { x: -142, z: 122 }, launch: { x: -103, z: 224.4, y: 8.5, heading: -PI / 2 - 0.16, speed: 25 },
    line: [{ x: -103, z: 224.4, y: 8.5 }, { x: -88, z: 219, y: 8.5 }, { x: -72, z: 212.5, y: 8.5 }, { x: -56, z: 210.5, y: 8.5 }, { x: -37, z: 206, y: 8.5 }, { x: -19, z: 194.5, y: 8.5 }, { x: -6.5, z: 177, y: 8.5 }, { x: -1, z: 159, y: 8.5 }, { x: 0, z: 142, y: 8.5 }, { x: 0, z: 128, y: 9.6 }, { x: 0.5, z: 108, y: 11.6 }, { x: 1, z: 88, y: 7.6 }, { x: 1.4, z: 72, y: 2.6 }],
    focus: { x: 0, z: 58 }, radius: 34,
    targets: [
      { label: 'THE QUEUE', note: 'here since Tuesday', at: { x: 4, z: 62, y: 3 }, kind: 'pods' },
      { label: 'NIGHT BUS', note: 'soft landing (it is not)', at: { x: 2.2, z: 72, y: 4 }, kind: 'heavy', ref: 'bus' },
      { label: 'TANKER', note: 'do not tailgate', at: { x: -5.6, z: 42, y: 4 }, kind: 'explosive', ref: 'tanker' },
      { label: 'ALLEY', note: 'things come out of it', at: { x: -14, z: 54, y: 3.4 }, kind: 'pods' },
      { label: 'END OF ROAD', note: 'budget ran out here', at: { x: 0, z: 127, y: 10.6 }, kind: 'props' },
    ],
    plan: [
      { text: 'Drop off the broken Skyway', kind: 'jump', at: { x: 0, z: 100 }, radius: 40, bonus: 300_000 },
      { text: 'Land on the bus queue', kind: 'hit', ref: 'bus', bonus: 700_000 },
      { text: 'Steer the wreck to the tanker', kind: 'hit', ref: 'tanker', bonus: 1_000_000 },
    ],
    shots: [
      { from: up(-10, 13, 104), to: up(9, 11, 96), look: up(1, 1, 60), seconds: 1.8 },
      { from: up(-9.5, 2.2, 82), to: up(-10, 2.6, 60), look: up(3, 2, 66), lookTo: up(-5.6, 2.4, 42), seconds: 1.6 },
      { from: up(3, 10.8, 140), to: up(2.5, 10.4, 150), look: up(0, 9.6, 120), seconds: 1.2 },
      { from: up(-84, 11.8, 225), to: up(-94, 10, 226), look: up(-103, 9.4, 224.4), seconds: 1.3 },
    ],
    parked: [
      { def: 'bus', x: 2.2, z: 64, heading: 0, count: 2 }, { def: 'taxi', x: 6.2, z: 52, heading: 0, count: 5 }, { def: 'tanker', x: -5.6, z: 42, heading: PI + 0.12 }, { def: 'sedan', x: 2, z: 46, heading: 0, count: 2 },
    ],
    pickups: [{ kind: 'cash', at: { x: -56, z: 210.5, y: 8.5 } }, { kind: 'x2', at: { x: -7, z: 178, y: 8.5 } }, { kind: 'cash', at: { x: 0, z: 146, y: 8.5 } }, { kind: 'x2', at: { x: 0.5, z: 106, y: 10.2 } }],
    feeders: [
      [{ x: -128, z: 64 }, { x: -100, z: 64 }, { x: -80, z: 62 }, { x: -62, z: 55 }, { x: -40, z: 54 }, { x: -14, z: 54 }, { x: 4, z: 54 }, { x: 24, z: 54 }, { x: 52, z: 54 }],
      [{ x: 132, z: 54 }, { x: 110, z: 54 }, { x: 80, z: 54 }, { x: 58, z: 54 }, { x: 34, z: 53.6 }, { x: 14, z: 54 }, { x: -4, z: 55 }, { x: -24, z: 54 }, { x: -46, z: 54 }],
    ],
    feed: 1, heavies: 0.12, medals: [4_000_000, 15_000_000, 40_000_000], hour: 2.5, weather: 'cloudy',
  },
];

/** [prop, x, z, heading, count, step x, step z] */
export const DRESSING: readonly (readonly [string, number, number, number, number?, number?, number?])[] = [
  // Window Shopping: glass in front of the shops on both sides of Halogen Street, and a delivery at the kerb
  ['shop_window', -56, -125.2, PI, 10, 3.7, 0.02], ['shop_window', 23, -126, PI, 9, 3.7, 0.02], ['glass_panel', -31, -101.6, 0, 4, 2.9, 0], ['glass_panel', -31, -100.4, 0, 4, 2.9, 0],
  ['generator', 15, -98.6, 0.3], ['barrel', 17.6, -99.4, 0, 3, 0.9, 0.2], ['generator', -14.6, -123.4, 1.2], ['barrel', -17.6, -123.6, 0, 3, 0.9, 0],
  // Four-Way Stop: what the crane crew left at the kerb
  ['barrel', 13.4, -36, 0, 4, 0.1, -1.1], ['generator', 14.2, -44, 1.5], ['barrel', 14.6, -49, 0, 3, 0.2, -1.1],
  // Level Five: a trail of bad storage from the mixers to the crane
  ['barrel', 85.4, -41, 0, 4, 0.9, -0.5], ['generator', 80, -50, 0.4], ['barrel', 62, -46.6, 0, 3, -1, 0.1], ['generator', 41, -50.5, 1.4], ['barrel', 37, -53, 0, 3, -1, -0.6],
];
