/**
 * The four crash sites of Glasshouse, on the existing 3 x 3 downtown. Worked examples for docs/CRASH-SITES-v0.3.md.
 * `DRESSING` is what the wreckers left on site beforehand: extra props, put down once when the city is built.
 */
import type { CrashSite } from '../../world/districts/data';

const PI = Math.PI, up = (x: number, y: number, z: number) => ({ x, y, z });

export const glasshouseSites: CrashSite[] = [
  {
    id: 'four-way', name: 'Four-Way Stop', district: 'glasshouse', level: 1,
    blurb: 'The busiest crossing in the bay. We asked everyone to stop. Nobody did.',
    ring: { x: 5, z: 86 }, launch: { x: 2, z: 176, heading: 0, speed: 32 },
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
      { text: 'Turbo into the crossing', kind: 'hit', self: true, at: { x: 0, z: 0 }, radius: 24, bonus: 250_000, name: 'the crossing', mark: { x: 0, z: 0, y: 3 } },
      { text: 'Steer into the tanker', kind: 'hit', ref: 'tanker', bonus: 750_000, name: 'the tanker' },
      { text: 'Blast by the crane', kind: 'setpiece', ref: 'crane', at: { x: 29, z: -58 }, bonus: 1_500_000, name: 'the crane', mark: { x: 29, z: -58, y: 14 } },
    ],
    shots: [
      { from: up(13, 16, 29), to: up(-11, 13, 25), look: up(1, 1, -4), seconds: 1.7 },
      { from: up(-7, 4.4, 14), to: up(-11, 3.6, 9), look: up(-40, 4, -4), seconds: 1.1 }, // NEARLY FRESH, the house at the corner that can fall
      { from: up(9, 2.4, 6), to: up(14, 2.8, 7.4), look: up(30, 2, -4), seconds: 1.3 },
      { from: up(-9, 3, -12), to: up(-9, 6, -30), look: up(26, 24, -58), lookTo: up(8, 12, -72), seconds: 1.6 },
      { from: up(8, 4.5, 150), to: up(4, 1.7, 170), look: up(2, 1, 176), seconds: 1.3 },
    ],
    parked: [
      { def: 'taxi', x: 6, z: 25, heading: 0, count: 3 }, { def: 'tanker', x: 30, z: -3.6, heading: PI / 2 },
      { def: 'bus', x: -1.2, z: -21, heading: 1.15 }, { def: 'van', x: -6.4, z: -33, heading: PI, count: 2 }, { def: 'boxtruck', x: 10, z: -34, heading: 0.1 },
    ],
    pickups: [{ kind: 'cash', at: { x: 0.5, z: 146 } }, { kind: 'x2', at: { x: -5.5, z: 104 } }, { kind: 'cash', at: { x: -2.2, z: 82 } }, { kind: 'traffic', at: { x: 3.4, z: 62 } }],
    feed: 1.1, heavies: 0.12, medals: [75_000_000, 180_000_000, 380_000_000], hour: 0.4, weather: 'clear',
  },
  {
    id: 'window-shopping', name: 'Window Shopping', district: 'glasshouse', level: 1,
    blurb: 'Fresh glass, both sides, delivered this morning. Please look with your eyes.',
    ring: { x: 134, z: -111 }, launch: { x: 137, z: -113.5, heading: PI / 2 - 0.04, speed: 36 },
    line: [{ x: 137, z: -113.5 }, { x: 112, z: -113 }, { x: 84, z: -112 }, { x: 56, z: -111.2 }, { x: 34, z: -110.8 }, { x: 16, z: -110.6 }],
    focus: { x: 0, z: -108 }, radius: 32,
    targets: [
      { label: 'TWO CITY BUSES', note: 'back to back', at: { x: -3, z: -107, y: 4.4 }, kind: 'heavy', ref: 'bus' },
      { label: 'GLASS FRONTS', note: '$28,500 a pane', at: { x: -32, z: -124.6, y: 3.2 }, kind: 'glass', ref: 'shop_window' },
      { label: 'WINDOW DELIVERY', note: 'sign here, please', at: { x: -26, z: -101, y: 3 }, kind: 'glass', ref: 'glass_panel' },
      { label: 'GENERATOR', note: 'sets off the crane', at: { x: 14.4, z: -87.6, y: 2.2 }, kind: 'explosive', ref: 'generator' },
      { label: 'GIANT DOUGHNUT', note: 'rolls. Trust us', at: { x: 2, z: -76, y: 13 }, kind: 'setpiece', ref: 'crane' },
    ],
    plan: [
      { text: 'Hit the two buses', kind: 'hit', ref: 'bus', queue: true, bonus: 300_000, name: 'the two buses' },
      { text: 'Break the shop windows', kind: 'hit', ref: 'shop_window', self: true, boom: true, bonus: 500_000, name: 'the shop windows', mark: { x: -32, z: -124.6, y: 3.2 } },
      { text: 'Blast by the generator', kind: 'setpiece', ref: 'crane', bonus: 1_500_000, name: 'the generator', mark: { x: 14.4, z: -87.6, y: 2.2 } },
    ],
    shots: [
      { from: up(34, 16, -101), to: up(27, 12, -110), look: up(-6, 1, -110), seconds: 1.8 },
      { from: up(-19, 2.2, -113), to: up(-42, 2.2, -114), look: up(-32, 2, -125), lookTo: up(-46, 2, -125), seconds: 1.6 },
      { from: up(1, 3.2, -103), to: up(3.5, 2.6, -94), look: up(14.6, 1.2, -88), lookTo: up(17, 4.5, -66), seconds: 1.5 },
      { from: up(116, 3.4, -108), to: up(131, 1.7, -109), look: up(137, 1, -113.5), seconds: 1.2 },
    ],
    parked: [
      { def: 'bus', x: -2.2, z: -106, heading: PI + 0.5 }, { def: 'bus', x: -11, z: -115, heading: PI / 2 + 0.3 },
      { def: 'boxtruck', x: -22, z: -104, heading: PI / 2 }, { def: 'taxi', x: 5.8, z: -91, heading: 0, count: 2 }, { def: 'van', x: -45, z: -117, heading: PI / 2, count: 2 },
    ],
    pickups: [{ kind: 'cash', at: { x: 104, z: -112.6 } }, { kind: 'x2', at: { x: 72, z: -115 } }, { kind: 'cash', at: { x: 50, z: -108.6 } }, { kind: 'boom', at: { x: 30, z: -114.6 } }],
    feed: 1, heavies: 0.08, medals: [130_000_000, 230_000_000, 480_000_000], hour: 13, weather: 'clear',
  },
  {
    id: 'level-five', name: 'Level Five', district: 'glasshouse', level: 1,
    blurb: 'The car park has five levels. Two are finished. You will be using the edge.',
    ring: { x: 94, z: 106.5 }, launch: { x: 94, z: 101, heading: 0, speed: 15 },
    line: [{ x: 94, z: 101, y: 0.2 }, { x: 94, z: 90, y: 0.4 }, { x: 94, z: 66, y: 3.1 }, { x: 94, z: 42, y: 5.8 }, { x: 94, z: 19, y: 8.4 }, { x: 94, z: 2, y: 10 }, { x: 94, z: -18, y: 9.8 }, { x: 94, z: -38, y: 7.4 }, { x: 94, z: -54, y: 3.6 }],
    focus: { x: 94, z: -48 }, radius: 34,
    targets: [
      { label: 'CONCRETE QUEUE', note: 'two mixers, still wet', at: { x: 94, z: -56, y: 4.4 }, kind: 'heavy', ref: 'mixer' },
      { label: 'BARREL FUSE', note: 'who stacks them like that', at: { x: 72.4, z: -46.8, y: 2 }, kind: 'explosive', ref: 'barrel' },
      { label: 'CRANE', note: 'at the end of the fuse', at: { x: 31, z: -58, y: 14 }, kind: 'setpiece', ref: 'crane' },
      { label: 'SITE ENTRANCE', note: 'deliveries all night', at: { x: 134, z: -41, y: 3 }, kind: 'pods' },
      { label: 'WINDOWS, NEW', note: 'three rows of them', at: { x: 97, z: -46, y: 2.8 }, kind: 'glass', ref: 'glass_panel' },
      { label: 'THE EDGE', note: 'mind it', at: { x: 94, z: 17, y: 10 }, kind: 'props' },
    ],
    plan: [
      { text: 'Off the roof, full turbo', kind: 'jump', at: { x: 94, z: -10 }, radius: 40, bonus: 250_000, name: 'the edge of the roof', mark: { x: 94, z: 17, y: 10 } },
      { text: 'Land on the cement mixers', kind: 'hit', ref: 'mixer', queue: true, land: true, bonus: 600_000, name: 'the cement mixers' },
      { text: 'Light the barrels by the crane', kind: 'setpiece', ref: 'crane', bonus: 2_000_000, name: 'the barrels', mark: { x: 72.4, z: -46.8, y: 2 } },
    ],
    shots: [
      { from: up(113, 17, -8), to: up(106, 14, -18), look: up(94, 1, -52), seconds: 1.7 },
      { from: up(89, 2.6, -40), to: up(78, 2.8, -42), look: up(70, 1.4, -48), lookTo: up(38, 8, -54), seconds: 1.6 },
      { from: up(104, 3.2, -44), to: up(103, 4, -51), look: up(94, 2.4, -58), seconds: 1.2 },
      { from: up(98, 13, 10), to: up(96, 11, 30), look: up(94, 8, 20), lookTo: up(94, 2, 90), seconds: 1.5 },
    ],
    parked: [
      { def: 'mixer', x: 94, z: -55.4, heading: PI, count: 2, gap: 2.8 }, { def: 'boxtruck', x: 106, z: -34, heading: 2.6 },
      { def: 'van', x: 85, z: -30, heading: 0.5, count: 2 }, { def: 'hatch', x: 101.4, z: -54.5, heading: 0.2, count: 2 }, { def: 'bus', x: 104, z: -8.6, heading: PI / 2 + 0.04 },
    ],
    pickups: [{ kind: 'cash', at: { x: 94, z: 80 } }, { kind: 'cash', at: { x: 94, z: 48 } }, { kind: 'x2', at: { x: 94, z: -4, y: 9.4 } }, { kind: 'boom', at: { x: 97, z: 26 } }],
    feeders: [
      [{ x: 146, z: -84 }, { x: 146, z: -58 }, { x: 141, z: -44 }, { x: 130, z: -41 }, { x: 112, z: -40 }, { x: 97, z: -40 }, { x: 89, z: -34 }, { x: 90, z: -22 }, { x: 94, z: -10 }, { x: 108, z: -4 }, { x: 132, z: -4 }],
      [{ x: 60, z: -112 }, { x: 80, z: -111 }, { x: 90, z: -106 }, { x: 94, z: -96 }, { x: 95, z: -76 }, { x: 98, z: -56 }, { x: 95, z: -36 }, { x: 94, z: -14 }, { x: 94, z: 2 }],
      [{ x: 14, z: -3 }, { x: 62, z: -4 }, { x: 80, z: -5 }, { x: 90, z: -11 }, { x: 95, z: -24 }, { x: 95, z: -44 }, { x: 95, z: -80 }, { x: 94, z: -100 }],
    ],
    feed: 0.9, heavies: 0.2, medals: [130_000_000, 180_000_000, 350_000_000], hour: 1.5, weather: 'clear',
  },
  {
    id: 'off-ramp', name: 'Off-Ramp', district: 'glasshouse', level: 2,
    blurb: 'The Skyway is closed because it stops. We put a queue underneath, for contrast.',
    ring: { x: -142, z: 119 }, launch: { x: -103, z: 224.4, y: 8.5, heading: -PI / 2 + 0.346, speed: 25 },
    line: [{ x: -103, z: 224.4, y: 8.5 }, { x: -88, z: 219, y: 8.5 }, { x: -72, z: 212.5, y: 8.5 }, { x: -56, z: 210.5, y: 8.5 }, { x: -37, z: 206, y: 8.5 }, { x: -19, z: 194.5, y: 8.5 }, { x: -6.5, z: 177, y: 8.5 }, { x: -1, z: 159, y: 8.5 }, { x: 0, z: 142, y: 8.5 }, { x: 0, z: 128, y: 9.6 }, { x: 0.5, z: 108, y: 11.6 }, { x: 1.4, z: 88, y: 10 }, { x: 2, z: 68, y: 7 }, { x: 2.2, z: 50, y: 3 }],
    focus: { x: 0, z: 48 }, radius: 34,
    targets: [
      { label: 'THE QUEUE', note: 'here since Tuesday', at: { x: 4, z: 68, y: 3 }, kind: 'pods' },
      { label: 'NIGHT BUS x4', note: 'soft landing (it is not)', at: { x: 2.4, z: 44, y: 4.2 }, kind: 'heavy', ref: 'bus' },
      { label: 'TANKER', note: 'do not tailgate', at: { x: -5.8, z: 13, y: 4.4 }, kind: 'explosive', ref: 'tanker' },
      { label: 'CRANE', note: 'it is downhill from here', at: { x: 29, z: -58, y: 14 }, kind: 'setpiece', ref: 'crane' },
      { label: 'ALLEY', note: 'things come out of it', at: { x: -14, z: 54, y: 3.4 }, kind: 'pods' },
      { label: 'END OF ROAD', note: 'budget ran out here', at: { x: 0, z: 127, y: 10.6 }, kind: 'props' },
    ],
    plan: [
      { text: 'Drop off the broken Skyway', kind: 'jump', at: { x: 0, z: 100 }, radius: 40, bonus: 300_000, name: 'the end of the road', mark: { x: 0, z: 127, y: 10.6 } },
      { text: 'Land on the bus queue', kind: 'hit', ref: 'bus', queue: true, land: true, bonus: 700_000, name: 'the bus queue' },
      { text: 'Roll down to the crane, blast', kind: 'setpiece', ref: 'crane', bonus: 1_500_000, name: 'the crane', mark: { x: 29, z: -58, y: 14 } },
    ],
    shots: [
      { from: up(-10, 13, 104), to: up(9, 11, 96), look: up(1, 1, 50), seconds: 1.8 },
      { from: up(-4.4, 2.3, 76), to: up(-9, 2.8, 53), look: up(3, 2, 56), lookTo: up(-5.6, 2.4, 16), seconds: 1.6 },
      { from: up(3, 10.8, 140), to: up(2.5, 10.4, 150), look: up(0, 9.6, 120), seconds: 1.2 },
      { from: up(-84, 11.8, 225), to: up(-94, 10, 226), look: up(-103, 9.4, 224.4), seconds: 1.3 },
    ],
    parked: [
      { def: 'bus', x: 2.4, z: 31, heading: 0, count: 3 }, { def: 'taxi', x: 6.4, z: 38, heading: 0, count: 5 }, { def: 'bus', x: -3.4, z: 44, heading: PI - 0.06 }, { def: 'tanker', x: -5.8, z: 13, heading: PI + 0.1 }, { def: 'sedan', x: 2.2, z: 67, heading: 0, count: 2 },
    ],
    pickups: [{ kind: 'cash', at: { x: -56, z: 210.5, y: 8.5 } }, { kind: 'x2', at: { x: -7, z: 178, y: 8.5 } }, { kind: 'cash', at: { x: 0, z: 146, y: 8.5 } }, { kind: 'x2', at: { x: 0.5, z: 106, y: 10.2 } }],
    feeders: [
      [{ x: -128, z: 64 }, { x: -100, z: 64 }, { x: -80, z: 62 }, { x: -62, z: 55 }, { x: -40, z: 54 }, { x: -14, z: 54 }, { x: 4, z: 54 }, { x: 24, z: 54 }, { x: 52, z: 54 }],
      [{ x: 132, z: 54 }, { x: 110, z: 54 }, { x: 80, z: 54 }, { x: 58, z: 54 }, { x: 34, z: 53.6 }, { x: 14, z: 54 }, { x: -4, z: 55 }, { x: -24, z: 54 }, { x: -46, z: 54 }],
    ],
    feed: 1, heavies: 0.12, medals: [150_000_000, 215_000_000, 280_000_000], hour: 2.5, weather: 'cloudy',
  },
];

/** [prop, x, z, heading, count, step x, step z] */
export const DRESSING: readonly (readonly [string, number, number, number, number?, number?, number?])[] = [
  // Window Shopping: glass in front of the shops on both sides of Halogen Street, and a delivery at the kerb
  ['shop_window', -56, -125.2, PI, 10, 3.7, 0.02], ['shop_window', 23, -126, PI, 9, 3.7, 0.02], ['glass_panel', -31, -101.6, 0, 4, 2.9, 0], ['glass_panel', -31, -100.4, 0, 4, 2.9, 0],
  // (no second generator here: there is one yellow box to blow up at this site, and it leads to the crane)
  ['fruit_stall', -14.6, -123.2, PI], ['newsbox', -17.6, -123.6, PI, 3, 0.9, 0],
  // ... and from the generator a trail of barrels along the kerb, to the foot of the crane
  ['generator', 14.4, -87.6, 1.5], ['barrel', 14.4, -83.4, 0, 2, 0.3, 1], ['barrel', 14.4, -78.4, 0, 2, 0.3, 1], ['barrel', 14.6, -73.4, 0, 2, 0.3, 1], ['barrel', 14.8, -68.6, 0, 2, 0.4, 1], ['barrel', 19.6, -65.6, 0, 2, 0.8, 0.6], ['barrel', 23.8, -63.2, 0, 2, 0.8, 0.6], ['generator', 27.2, -61, 0.6],
  // Four-Way Stop: what the crane crew left at the kerb
  ['generator', 14.2, -44, 1.5], ['barrel', 14.6, -49, 0, 3, 0.2, -1.1],
  // Level Five: somebody stored the fuel in a straight line, to the foot of the crane. It begins at the barrels and the generator of the building site, a good push away from the mixers: whoever only taps BOOM where they have landed does not light it
  ['barrel', 63.4, -49.4, 0, 2, 0.3, 1], ['barrel', 58.6, -50.4, 0, 2, 0.3, 1], ['barrel', 54, -51, 0, 2, 0.3, 0.9], ['barrel', 49.4, -51.2, 0, 2, 0.2, 0.9], ['barrel', 44.8, -51.4, 0, 2, 0.2, 0.9], ['barrel', 40.4, -52.2, 0, 2, 0.2, 0.9], ['generator', 35.8, -54.2, 1.2],
];
