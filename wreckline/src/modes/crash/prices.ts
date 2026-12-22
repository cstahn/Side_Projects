/** What everything costs, and how Crash Mode is tuned. Dollars, metres, seconds. The how-to for sites (docs/CRASH-SITES) quotes these. */
export const PRICE: Record<string, number> = { hatch: 42_000, sedan: 55_000, taxi: 64_000, van: 88_000, boxtruck: 160_000, bus: 290_000, mixer: 450_000, tanker: 600_000 };
export const BILL = {
  /** Every further wreck costs this much more: the fifth hatchback of the night is somehow dearer. */ inflation: 0.04,
  prop: 100, /** per m/s of any bump */ paint: 900, blast: 60_000, piece: 2_500_000, cash: 100_000,
  heavyMult: 1, pieceMult: 1, multMax: 20,
  /** Pods that ran into the mess by themselves cost this share; the ones you hit yourself cost far more. */ stray: 0.25, /** ... or this, when they ran into your wreck while nobody was steering it. */ bumped: 0.5, direct: 2.6, /** Rolling into something that was a wreck already. */ again: 0.5, /** This many direct hits raise the multiplier by one. */ perMult: 2,
} as const;
export const RUN = {
  /** Seconds to reach the crash before the tow truck wins. */ launch: 14,
  /** Traffic keeps coming for this long after the crash; good things add to it. */ feed: 6, feedMax: 19, perHit: 0.5, perBlast: 2, perPiece: 2, perStep: 1.5,
  /** Nothing broke for this long = over. */ quiet: 4, longest: 36, /** Nothing moves any more and no blast is left: after `lull` the run closes, with a last look round of `close`. */ lull: 1.5, close: 1,
  /** Slow motion by holding DRIFT, seconds of it per run. */ slow: 6,
  cars: 31, parked: 14, /** START still works this long after leaving a ring. */ offer: 4,
} as const;
export const BOOM = {
  first: 6, step: 2, /** The fireball is drawn as big as this; everything within `reach` is written off anyway. */ radius: 14, power: 31, reach: 18, props: 18, pieces: 36, /** Share of that reach for set pieces that are not in the plan. */ offPlan: 0.62, /** ... and of those the site does not mention at all. */ offSite: 0.36, hop: 11.5, throw: 17, tanker: 14.5, tankerPower: 24, tankerPieces: 28,
} as const;
/** Wrecks needed for blast number n (0 = the first). */
export const need = (n: number): number => BOOM.first + BOOM.step * n + (n * (n - 1)) / 2;
/** Steering the wreck. m/s and m/s^2. */
export const HAND = { push: 30, crawl: 12, help: 16, range: 34, /** Wedged and leaning on the stick: after this long the wreck hops. */ wait: 0.45, hop: 6.5, leap: 9, /** Walls up to this high (containers, not houses) are hopped over in one go. */ over: 9, rest: 1.3, /** Lying still for this long: it backfires and jumps by itself, not as far. */ nap: 1.5, /** Slows a wreck that is leaving the scene, m/s^2. */ drag: 15, nudge: 6.5, jolt: 5.8, /** After letting go of the stick, hits still count as your own for this long. */ led: 1.2 } as const;
export const RING = 7;
export const money = (n: number): string => '$' + Math.round(n).toLocaleString('en-US');
/** Short form for call-outs: $1.2 MILLION. */
export const big = (n: number): string => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)} BILLION` : n >= 1e6 ? `$${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MILLION` : money(n));
