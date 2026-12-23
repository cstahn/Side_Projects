/** What everything costs, and how Crash Mode is tuned. Dollars, metres, seconds. The how-to for sites (docs/CRASH-SITES) quotes these. */
export const PRICE: Record<string, number> = { hatch: 42_000, sedan: 55_000, taxi: 64_000, van: 88_000, boxtruck: 160_000, bus: 290_000, mixer: 450_000, tanker: 600_000 };
export const BILL = {
  /** Every further wreck costs this much more: the fifth hatchback of the night is somehow dearer. */ inflation: 0.04,
  prop: 100, /** per m/s of any bump */ paint: 900, blast: 60_000, piece: 2_500_000, cash: 100_000, /** Share for a set piece that came down by itself, in the fire at the end. */ luck: 0.4, /** Every blast you set off yourself raises the multiplier by this (the last one, that goes off by itself, does not). */ boomMult: 1, /** ... and for the first bang of a burning wreck; every further one in the run pays `chain` more, so the last ones are the dearest. */ ember: 0.4, chain: 0.4,
  heavyMult: 1, pieceMult: 1, multMax: 20,
  /** Pods that ran into the mess by themselves cost this share; the ones you hit yourself cost far more. */ stray: 0.2, /** ... or this, when they ran into your wreck while nobody was steering it. */ bumped: 0.5, direct: 3.5, /** Rolling into something that was a wreck already. */ again: 0.5, /** This many direct hits raise the multiplier by one. */ perMult: 2,
} as const;
export const RUN = {
  /** Seconds to reach the crash before the tow truck wins. */ launch: 14,
  /** Good things put the end off by this many seconds of game time. */ perHit: 0.2, perBlast: 0.7, perPiece: 0.8, perStep: 0.5,
  /** Nothing broke for this long, after the big one = over. */ quiet: 0.6, /** The end in any case, seconds of real time; a falling set piece may land first. */ longest: 12.3, latest: 15.5, /** ... and a set piece that is still falling then gets this much longer to land. */ grace: 2.2, /** From the last blast to the last look, at most, real. */ fade: 1.5, /** From here on there is a button for people in a hurry. */ finish: 4,
  /** Slow motion by holding DRIFT, seconds of it per run. */ slow: 6,
  cars: 31, parked: 14, /** START still works this long after leaving a ring. */ offer: 4,
} as const;
/** How a crash builds up (show.ts). Seconds of game time unless it says real. */
export const SHOW = { /** The lorry sets off, and at the latest. */ big: 2.7, bigMax: 4.3, /** ... or after so many real seconds, plus what good driving earned. */ wait: 3.9, /** Time runs this much slower while money is flowing. */ slow: 0.36, /** Real seconds in which the flow is forgotten. */ cool: 0.9, /** Real seconds of the last look. */ curtain: 1.6 } as const;
/** Wrecks that catch fire and bang. early and most = how many in a run before and with the big one. jump = metres beyond the fireball; gap = seconds between two bangs. */
export const FIRE = { radius: 6.5, power: 12, jump: 4.5, early: 4, most: 16, gap: 0.1, /** The fire runs to the star attraction: seconds until it sets off, metres and seconds between two bangs. */ fuse: 0.4, stride: 11, beat: 0.12, /** Farther from the middle of the site than this it does not get. */ reach: 70 } as const;
/** The wreck belongs in the pile-up: how fast it may still be after the first hit, and how far from the middle of the site it gets without being held back (the brake grows with every metre more). */
export const HOLD = { least: 10, most: 15, perMetre: 0.42, /** Share of the site's radius: everything in the plan stands inside it. */ leash: 0.9, brake: 9, perOver: 1.9 } as const;
export const BOOM = {
  first: 6, step: 2, /** The fireball is drawn as big as this; everything within `reach` is written off anyway. */ radius: 14, power: 31, reach: 18, props: 18, pieces: 36, /** Share of that reach for set pieces that are not in the plan. */ offPlan: 0.62, /** ... and of those the site does not mention at all. */ offSite: 0.36, hop: 11.5, throw: 17, tanker: 14.5, tankerPower: 24, tankerPieces: 28,
} as const;
/** Wrecks needed for blast number n (0 = the first). */
export const need = (n: number): number => BOOM.first + BOOM.step * n + (n * (n - 1)) / 2;
/** Steering the wreck. m/s and m/s^2. */
export const HAND = { push: 36, crawl: 13, help: 16, range: 34, /** Wedged and leaning on the stick: after this long the wreck hops. */ wait: 0.45, hop: 6.5, leap: 9, /** Walls up to this high (containers, not houses) are hopped over in one go. */ over: 9, rest: 1.3, /** Lying still for this long: it backfires and jumps by itself, not as far. */ nap: 1.5, nudge: 6.5, jolt: 5.8, /** After letting go of the stick, hits still count as your own for this long. */ led: 1.2 } as const;
/**
 * What bronze, silver and gold cost at each site, in millions. They depend on the prices above and on how long the show lasts, so they are
 * tuned together, here, and win over the numbers in the site data (which also saves baking the map again). Measured with the three test
 * drivers, five seeds each: silver is a good run of the middling one, gold a good run of the great one.
 */
export const MEDALS: Record<string, [number, number, number]> = {
  'four-way': [28, 60, 105], 'window-shopping': [45, 75, 125], 'level-five': [24, 48, 95], 'off-ramp': [35, 75, 105], 'tanker-tuesday': [32, 58, 90], 'mind-the-gap': [32, 56, 90], 'return-to-sender': [32, 58, 110],
  'checkout-time': [27.777777, 60, 95], 'off-the-rails': [38, 68, 88], 'gravel-business': [40, 62, 80], 'wheel-of-misfortune': [28, 72, 112], 'brain-freeze': [32, 80, 112], 'pier-pressure': [42, 60, 88], 'rush-hour': [32, 68, 92],
};
export const RING = 7;
export const money = (n: number): string => '$' + Math.round(n).toLocaleString('en-US');
/** Short form for call-outs: $1.2 MILLION. */
export const big = (n: number): string => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)} BILLION` : n >= 1e6 ? `$${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MILLION` : money(n));
