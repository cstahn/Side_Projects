/** The eleven power-ups: names, colours (of the ring round the button; the things themselves have the colours of real things), how rare they are, and the numbers that decide how each one feels. */
import type { PowerupInfo } from '../core/contracts';

export const IDS = ['slammer', 'lovetrap', 'snowplow', 'bigdeal', 'ballpain', 'hotpotato', 'moonboots', 'pinball', 'spincycle', 'rushhour', 'finale'] as const;
export type PowerId = (typeof IDS)[number];
/** Rarity shows as colour AND shape on the road: 0 pill, 1 gem, 2 star. */
export type Rarity = 0 | 1 | 2;
export interface PowerDef extends PowerupInfo { id: PowerId; rarity: Rarity; weight: number; /** Second line of the call-out when the player uses it. */ line: string; /** What a victim is told to do. It must be possible, and it must work the first time (Obey in powerups.ts). Empty = too quick to do anything about. */ warn: string }

const d = (id: PowerId, name: string, color: number, seconds: number, rarity: Rarity, weight: number, counter: string, warn: string, line: string): PowerDef => ({ id, name, icon: id, color, seconds, rarity, weight, counter, warn, line });

export const POWER: Record<PowerId, PowerDef> = {
  slammer:   d('slammer',   'SLAMMER',     0xe89a52, 0.6, 0, 1.0, 'Be in the air',                    '',                          'Everybody bounce'),
  snowplow:  d('snowplow',  'SNOWPLOW',    0xf0b430, 9,   0, 1.0, 'Hit the sides or rear',            'MOVE OVER!',                'Seasonal work'),
  pinball:   d('pinball',   'PINBALL',     0xffb866, 9,   0, 0.9, 'Pin its owner against a wall',     'KEEP AWAY!',                'Insert coin'),
  hotpotato: d('hotpotato', 'HOT POTATO',  0xff5a3c, 9,   0, 0.9, 'Touch anyone to pass it on',       'TOUCH ANYONE TO PASS IT ON', 'Signed-for delivery'),
  lovetrap:  d('lovetrap',  'LOVE TRAP',   0xdd5a4e, 5,   1, 1.0, 'Turbo away',                       'TURBO AWAY!',               'So attractive'),
  ballpain:  d('ballpain',  'BALL & PAIN', 0xc79472, 14,  1, 1.0, 'Stay in front, or brake-check it', 'KEEP AWAY!',                'Swing wide'),
  moonboots: d('moonboots', 'MOON BOOTS',  0xaec4e6, 8,   1, 0.9, 'Stay fast and low, leave the bubble', 'TURBO OUT!',             'One small step'),
  rushhour:  d('rushhour',  'RUSH HOUR',   0xff7a1e, 10,  1, 0.9, 'Use pavements and shortcuts',      'TAKE THE PAVEMENT!',        'Everybody is late'),
  bigdeal:   d('bigdeal',   'BIG DEAL',    0x9ccf86, 8,   2, 1.0, 'Too slow to turn: dodge it',       'DODGE IT!',                 'You are one'),
  spincycle: d('spincycle', 'SPIN CYCLE',  0xd3bd97, 13,  2, 0.9, 'Turn sharply, it corners badly',   'TURN SHARPLY!',             'Delicates only'),
  finale:    d('finale',    'GRAND FINALE', 0xffc24a, 3.3, 2, 0.5, 'Drive out of the ring',         'OUT OF THE RING!',          'Please stand well back'),
};
/** Items that take the next press of FIRE themselves while they run (Effect.again), and what the button says then. With every other one running the press is a rocket. */
export const TAKES: Readonly<Record<string, string | undefined>> = { ballpain: 'Let go', lovetrap: 'Spit' };
/** What it does, for the one who has just been given it. */
export const DOES: Record<PowerId, string> = {
  slammer: 'A slam on the road: everybody near you flies', snowplow: 'A blade on your nose: drive into them', pinball: 'Whatever you touch leaves at silly speed', hotpotato: 'A bomb for the roof of the car ahead', lovetrap: 'A magnet: pulls them in, then spits them out',
  ballpain: 'An iron ball on a chain: swing it', moonboots: 'A bubble of moon: they float off the road', rushhour: 'All traffic turns on one of them', bigdeal: 'You are a giant: drive over them', spincycle: 'A tornado that hunts the leader', finale: 'Eight fireworks on the road ahead',
};
/** What a new player meets in the first two runs, on the road and in the hands of the others: things that explain themselves. */
export const FIRST: readonly PowerId[] = ['slammer', 'snowplow', 'bigdeal', 'pinball'];
export const NEWCOMER = 2;
export const isPower = (id: string): id is PowerId => Object.prototype.hasOwnProperty.call(POWER, id);
/** Shell colour of a pick-up, by rarity. Not cyan and not magenta: those belong to checkpoints and to things you can trigger. */
export const RARITY_COLOR = [0x4dffa6, 0xffb52e, 0xc07bff] as const;
/** Chance of each rarity for pick-ups on the road and for gifts. */
export const RARITY_CHANCE = [0.58, 0.31, 0.11] as const;

/** Tuning. Speeds are m/s, `dv` is a change of speed, `r` a radius in metres. */
export const TUNE = {
  slammer: { hop: 5.2, drop: 0.26, dive: 17, wave: 62, r: 24, rPerMetre: 1.1, rMax: 36, dv: 17, up: 9, hero: 0.6, airborne: 0.7, wreck: 0.5 },
  lovetrap: { r: 30, near: 14, orbit: 7, w: 3.1, max: 6, heroes: 2, chunks: 14, grabPod: 0.3, grabHero: 1.15, spit: 40, gap: 0.075, heavy: 8000 },
  snowplow: { ram: 5, aside: 9, up: 6, knock: 6, front: 0.5, over: 1.05 },
  bigdeal: { scale: 2.6, grow: 0.75, shrink: 0.45, mass: 3.2, ram: 1.8, stride: 11, thumpR: 14, yawDrag: 2.6 },
  ballpain: { rope: 4.0, r: 0.8, mass: 380, strike: 9, dv: 11, own: 6, snap: 13, pole: 2.4, loose: 3 },
  hotpotato: { range: 75, flight: 0.55, immune: 0.75, r: 9.5, power: 14 },
  moonboots: { r: 23, gravity: 0.05, lift: 6.4, safe: 48, slow: 32, high: 5.2 },
  pinball: { bounce: 3, ram: 2.2, dv: 25, up: 6.5, min: 4, wall: 3.4 },
  spincycle: { r: 9, core: 5, turn: 0.62, min: 24, max: 72, catchPod: 1.3, catchHero: 0.95, again: 2.6 },
  /** ring = its radius; near, far, most = metres ahead; wait and span in seconds. */ finale: { ring: 6, near: 45, far: 70, most: 130, wait: 0.9, span: 2.4, shells: 8, r: 7, power: 14, /** Seconds one is seen falling; metres within which it finds a car; metres it keeps from its owner. */ fall: 0.42, pull: 5.5, clear: 27, /** The player's own: metres it keeps from the way they need in the next so many seconds, metres in which it finds racers, and what a shell does that has found one: so many of the eight at most, blast, and how much of the car it takes. */ keep: 25, need: 3, reach: 150, direct: { most: 5, r: 5, power: 8.5, harm: 0.5 } },
  rushhour: { range: 135, max: 14, speed: 27, truck: 21, turn: 1.5, road: 8 },
} as const;
