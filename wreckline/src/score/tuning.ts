import type { ActionKind } from '../core/types';

/**
 * Every number that decides how scoring feels, in one place.
 * Points are "raw": they go into the pot, and the pot is multiplied once, when it is banked.
 * Yardstick (tests/score-balance.test.ts plays these out, tools/check.mjs score measures the test driver): a casual minute banks 40k to 90k with the
 * first crane in it (the crane itself about 15k of that), a careful one a few thousand, a great one 100k to 250k. Star targets in src/modes/events.ts follow from that.
 * The hard numbers around these: a full boost bar lasts 3.4 s, cars do 58 m/s (80 on boost), traffic about 15, and most hits at
 * speed reach the full force of 3.
 */
export const CHAIN = {
  time: 5.0,             // seconds on a fresh chain
  timePerStep: 0.12,     // lost per multiplier step above x1
  timeMin: 2.4,
  repeat: [1, 0.4, 0.15, 0.05] as readonly number[], // multiplier gained by the 1st, 2nd, 3rd, then every further action of one kind
  luckStep: 0.5,         // chain reactions count this much of that: nobody did them on purpose
  luck: 300,             // points of chain reaction in one chain after which the next ones pay a quarter. Even a whole street falling down stays near 1000
  fumble: 0.5,           // share that is kept when the timer runs out
  heavyMult: 3,
  late: 1.1, lateMult: 2, lateBonus: 0.25,           // banked by hand in the last moments of the clock: +25%. A little later and half of it is gone
  warm: 0.2, warmMax: 2, warmFor: 4,                 // a chain begun soon after a bank keeps a fifth of the old multiplier, at most x2 more
  resetGrace: 1.2,       // the timer waits this long after a saved wreck puts you back on the road
  setPieceHold: 5,       // the timer waits this long (or until it lands) while your set piece is still falling
} as const;

export const STREAK = { window: 10, pay: [1, 1.2, 1.4, 1.6, 1.8, 2] as readonly number[] } as const;

/** Small events of the same sort inside `gap` seconds are one action. After `span` seconds a new one starts. */
export const MERGE = {
  smash: { gap: 0.7, span: 3 },
  chain: { gap: 0.9, span: 3.5 },
  boom: { gap: 0.6, span: 2.5 },
  hit: { gap: 0.45, span: 1.5 },
  scrap: { gap: 1.2, span: 5 },
  wall: { gap: 1.2, span: 5 },     // the walls of a house, one line for all of them
  shot: { gap: 1.8, span: 6 },     // cars that one rocket after the other, one bowling ball or one barrage has wrecked
  emitEvery: 0.18,       // the HUD hears about a growing group at most this often (the pot itself is always up to date)
  heldEvery: 0.5,        // and about a held action (drift, air, slipstream) at most this often
} as const;

export const PAY = {
  forceMin: 0.5, forceMax: 3,
  smash: 0.21, wreck: 0.17,                                 // shares of the object's value, before force
  hit: 0.06, hitRival: 0.12, hitHeavy: 0.03, knockOn: 0.05, hitWreck: 0.02,
  wreckKnockOn: 1.25,                                       // wrecks you caused without touching them pay extra
  payback: 1.5, paybackTouch: 0.2, paybackMultBig: 2, paybackMultSmall: 1,
  nearMiss: 35, nearMissClose: 45, nearMissSpeed: 0.6, nearMissOncoming: 1.5, nearMissHeavy: 1.5, threaded: 120,
  drift: 40, driftEnd: 30,                                  // per second at a good angle and 30 m/s
  air: 50, airEnd: 60, airHeight: 8, cleanLanding: 1.5, roughLanding: 0.5, halfTurn: 150,
  draft: 40, oncoming: 40, grind: 25,                       // per second
  setPieceFire: 1500, setPieceLand: 500, routeBreaker: 2.5, // a charge spent on something as big as a house: 3000 when it is down, and then what it hits
  boom: 60, boomPerMetre: 4, boomMax: 160, donut: 120,
  heavyRam: 2.6,                                            // least force that counts when the player rams a lorry: it hardly moves, but nothing on the road is braver. At least twice what a rocket gets for it
  weapon: 0.5,                                              // whatever a weapon does pays this share of what the same thing pays with the bumper: points, steps, turbo. Ramming always pays best
  weaponForce: 2.5,                                         // ... of an ordinary ram (3 is the middle of 600 of them): how hard a rocket hits says nothing about the driver. Any higher, and a gentle ram would pay less
  tagMin: 12,                                               // smaller gains do not fly a number across the screen
} as const;
/**
 * A CHAIN OF BANGS (world/chain.ts counts it): the first one pays by its size, like any bang that comes alone; from the second on every one pays `step` more than the one before, up to the `top`th, and those after that a flat `rest`: a whole building site is luck.
 * What a shot has lit pays half, like everything a weapon does. `mult` = steps for the multiplier at these numbers. When nothing has gone off for `over` seconds the sum is called out once.
 */
export const LADDER = { from: 125, step: 30, top: 12, rest: 150, mult: { 3: 0.3, 6: 0.5, 10: 0.7 } as Record<number, number>, over: 1.3, say: 3 } as const;
/** What the nth bang of a chain pays, n from 2 on. */ export const rung = (n: number): number => (n > LADDER.top ? LADDER.rest : LADDER.from + LADDER.step * (n - 2));
/** The weapons by the names they have in an event (HarmKind). */ export const TOOLS: ReadonlySet<string | undefined> = new Set(['rocket', 'ball', 'finale']);
/** What harm pays in this very moment: PAY.weapon while a weapon does it (world/harm.ts says so), else all of it. */
export const share = (g: { harm?: unknown }): number => (TOOLS.has((g.harm as { tool?: string } | undefined)?.tool) ? PAY.weapon : 1);

/** A HOUSE COMES DOWN (world/houses.ts), by size; XL = a petrol station. Points before the multiplier, share of a turbo bar, and what everybody hears. It is one new trick in the chain, its walls are another. */
export const HOUSE = {
  S: { pay: 150, boost: 0.15, say: 'PERMIT GRANTED' }, M: { pay: 350, boost: 0.25, say: 'UNDER NEW MANAGEMENT' }, L: { pay: 700, boost: 0.35, say: 'CLOSED FOR GOOD' }, XL: { pay: 1000, boost: 0.35, say: 'GRAND CLOSING' },
} as const; /** Seconds after which it is called out: when the roof is down, and never on top of it. The line under the pot with its name and its points comes at once. */ export const HOUSE_SAID = 0.95;

/** Boost gifts, as a share of ONE full standard bar (boostMax 1). */
export const BOOST = {
  whileBoosting: 0.6,    // gifts are worth this much while the boost is burning, so nobody boosts forever
  start: 0.5,            // in the bar when a run begins
  maxStretch: 2,         // wrecks lengthen the bar up to this many times its starting length
  nearMiss: 0.14, nearMissOncoming: 0.2, whisker: 0.05,
  drift: 0.09, air: 0.13, draft: 0.12, oncoming: 0.1, grind: 0.02, // per second, x how well it is done
  cleanLanding: 0.1, driftKick: 0.05,           // driftKick: per second of drift, on straightening
  smash: 1.5, smashKnockOn: 0.4, smashMax: 0.35,  // x the gift of the prop (src/world/propdefs.ts)
  smashFallback: 1 / 4500,                      // x value, for things without a gift of their own
  hit: 0.06,                                    // x force
  wreck: 0.42, wreckRival: 0.8, wreckHeavy: 2, wreckKnockOn: 0.2, payback: 0.5,
  stretchTraffic: 0.04, stretchRival: 0.2, stretchHeavy: 0.3,
  setPiece: 0.3,
  bank: 0.08, bankPerMult: 0.012, bankMax: 0.25,
  // rivals: simple, honest, and never more than the player's rules would give
  rivalCruise: 0.045, rivalStyle: 0.09, rivalDraft: 0.1, rivalTraffic: 0.07, rivalWreck: 0.5,
} as const;

/** Mayhem cells (0..3). Only stylish driving fills them. */
export const MAYHEM = {
  start: 1, max: 3,
  drift: 0.055, draft: 0.07, air: 0.12,         // per second, x how well it is done
  nearMiss: 0.09, nearMissOncoming: 0.13, whisker: 0.04, cleanLanding: 0.08, halfTurn: 0.1, threaded: 0.1,
} as const;

export const WATCH = {
  // near miss
  range: 1.35, rangePico: 1.95, relSpeed: 12, ownSpeed: 8, settle: 0.4, again: 2, whisker: 0.4, touch: 0.015,
  // drift
  driftSpeed: 9, driftGrace: 0.25, driftMin: 0.4, driftAngle: 0.45,
  // air
  airMin: 0.22, airPay: 0.45, cleanUp: 0.9, cleanSlip: 0.82,
  // draft
  draftRange: 14, draftSide: 1.7, draftAlign: 0.94, draftSpeed: 20, draftOther: 15, draftMin: 0.5, draftGrace: 0.35,
  // oncoming lane
  onSpeed: 18, onDot: -0.6, onDist: 3, onMin: 0.5, onGrace: 0.35, onEvery: 6,
  // grinding along walls
  grindSpeed: 14, grindMin: 0.35, grindGrace: 0.2,
  /** Held actions stop refilling the chain timer after this many seconds, so nobody can park in one. */
  stale: { drift: 7, air: 9, draft: 8, oncoming: 8, grind: 2.5 } as Partial<Record<ActionKind, number>>,
  staleShare: 0.4,
  tick: 0.2,             // held actions report this often
} as const;

export const WRECKED = {
  crash: 0.12,           // everything in this moment still belongs to the crash that wrecked you
  aftertouch: 6,         // game seconds in which payback counts (slow motion makes this long in real time)
  sameCar: 0.6,          // the car that wrecked you only counts as payback after this long
  touchMemory: 1.5,      // a wreck this soon after you touched the car is yours directly, later it is a knock-on
} as const;
