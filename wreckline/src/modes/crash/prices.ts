/**
 * What everything costs, and how Crash Mode is tuned. Dollars, metres, seconds. The how-to for sites (docs/CRASH-SITES) quotes these.
 * One price per thing: what a label says is what the bill pays when the player breaks it (tests/crash-rules.test.ts compares them). Then comes the multiplier.
 */
export const PRICE: Record<string, number> = { hatch: 200_000, sedan: 260_000, taxi: 300_000, van: 420_000, boxtruck: 750_000, bus: 1_400_000, mixer: 2_200_000, tanker: 3_000_000 };
export const BILL = {
  /** Share of the price for what broke without the player: cars that join in by themselves, the fire at the end. Waiting must not pay. */ luck: 0.055,
  /** A pane or a piece of street furniture costs this many dollars per point it is worth on the road; panes always the same, furniture more when it is hit hard. */ prop: 150,
  /** Per m/s of any bump. */ paint: 1_350, blast: 90_000, piece: 4_500_000, cash: 150_000, /** Share for a set piece that came down by itself, in the fire at the end. */ fluke: 0.11,
  /** Every blast you set off yourself raises the multiplier by this, if you have steered the wreck into something since the one before (the last one, that goes off by itself, does not). */ boomMult: 1,
  /** Every bang of a burning wreck adds this share of what the player has broken with their own hands so far; every further one in the run `chain` more, so the last ones are the dearest. Nothing broken, nothing to burn. */ ember: 0.006, chain: 0.4,
  /** A step of the plan that is still open at the very end, and whose target went up without the player: this share of its bonus, and no tick. */ lucky: 0.1,
  heavyMult: 1, pieceMult: 1, multMax: 20,
  /** Rolling into something that was a wreck already, or throwing it up once more with a blast. */ again: 0.2, /** This many direct hits raise the multiplier by one. */ perMult: 2,
} as const;
export const RUN = {
  /** Seconds to reach the crash before the tow truck wins. */ launch: 14,
  /** Good things put the end off by this many seconds of game time. */ perHit: 0.2, perBlast: 0.7, perPiece: 0.8, perStep: 0.5,
  /** Nothing broke for this long, after the big one = over. */ quiet: 0.6, /** The end in any case, seconds of real time: the last blast, with which the player's part is over, and the last look (which takes another 1.6). */ longest: 12.3, latest: 14.5, /** From the first hit to the bill at least, if a longer last look can fill it. */ least: 15, /** ... but what the plan is about is seen landing, unless that takes longer than this. */ last: 16.6, /** The last blast waits so long at most for a BOOM of the player that is still at work. */ wait: 0.9, /** From the last blast to the last look, at most, real. */ fade: 1.5, /** Real seconds after the first hit from which FINISH is offered (its key works at once), and how much faster everything then runs. */ finish: 1, fast: 3, /** Seconds of game time without anything to hit before a run counts as lost, and until the bill comes when nobody taps TRY AGAIN. */ lost: 0.5, giveUp: 5, /** ... and never with this much on the bill. */ poor: 3_000_000,
  /** Slow motion by holding DRIFT, seconds of it per run. */ slow: 6,
  cars: 31, parked: 14, /** START still works this long after leaving a ring. */ offer: 4,
} as const;
/** How a crash builds up (show.ts). Seconds of game time unless it says real. */
export const SHOW = { /** The lorry sets off, and at the latest. */ big: 2.7, bigMax: 4.3, /** ... or after so many real seconds, plus what good driving earned. */ wait: 3.9, /** Time runs this much slower while money is flowing. */ slow: 0.36, /** Real seconds in which the flow is forgotten. */ cool: 0.9, /** Real seconds of the last look, and at least so many after something big has landed in it. */ curtain: 1.6, after: 0.9, /** ... and from the last blast to the bill at least. */ finale: 2.7 } as const;
/** Wrecks that catch fire and bang. early and most = how many in a run before and with the big one. jump = metres beyond the fireball; gap = seconds between two bangs. */
export const FIRE = { radius: 6.5, power: 12, jump: 4.5, early: 4, most: 16, gap: 0.1, /** The fire runs to the star attraction: seconds after the lorry has set off until it starts (time for the player to bring it down themselves), metres and seconds between two bangs. */ fuse: 1.7, /** ... or as soon as so many real seconds have gone by since the first hit. */ late: 6.8, stride: 11, beat: 0.12, /** Once it is there it burns round it: metres from its foot, and seconds between two small bangs. It takes it only when the player's part is over. */ ring: 8.5, lick: 0.6, /** Farther from the middle of the site than this it does not get: the lifting bridge of Mind the Gap is 104 m away. */ reach: 110 } as const;
/** The wreck belongs in the pile-up: how fast it may still be after the first hit, and how far from the middle of the site it gets without being held back (the brake grows with every metre more). */
export const HOLD = { /** A first hit up to this far short of the site: the wreck is thrown the rest of the way, along the road. m/s it gets at least, and more for every metre. */ short: 90, push: 14, perShort: 0.5, least: 10, most: 15, perMetre: 0.42, /** Share of the site's radius: everything in the plan stands inside it. */ leash: 0.9, brake: 9, perOver: 1.9 } as const;
export const BOOM = {
  first: 6, step: 2, /** The fireball is drawn as big as this; everything within `reach` is written off anyway. */ radius: 14, power: 31, reach: 18, props: 18, pieces: 36, /** Share of that reach for set pieces that are not in the plan. */ offPlan: 0.62, /** ... and of those the site does not mention at all. */ offSite: 0.36, hop: 11.5, throw: 17, /** ... and with nobody at the stick. */ idle: 5, /** Seconds of game time in which a BOOM does its work: what it lights may still go off in the player's name. */ act: 0.45, tanker: 14.5, tankerPower: 24, tankerPieces: 28,
} as const;
/** Wrecks needed for blast number n (0 = the first). */
export const need = (n: number): number => BOOM.first + BOOM.step * n + (n * (n - 1)) / 2;
/** Steering the wreck. m/s and m/s^2. */
export const HAND = { push: 36, crawl: 13, help: 16, range: 34, /** Wedged and leaning on the stick: after this long the wreck hops. */ wait: 0.45, hop: 6.5, leap: 9, /** Walls up to this high (containers, not houses) are hopped over in one go. */ over: 9, rest: 1.3, /** Lying still for this long: it backfires and jumps by itself, not as far. */ nap: 1.5, nudge: 6.5, jolt: 5.8, /** After letting go of the stick, hits still count as your own for this long; after the first hit and after a blast for this long. */ led: 1.2, first: 1.3, boom: 2.6, /** ... after a blast with nobody at the stick. */ idle: 0.7, /** ... and what burns towards the target of the plan is theirs for this long after a BOOM, or after steering into something explosive. */ fuse: 4, /** Seconds after coming down in which what the wreck hits is still what it landed on. */ land: 0.9, /** Higher than this over everything below, and so long after a BOOM, the wreck is pulled down by so much more, m/s^2. */ high: 5, soar: 0.6, sink: 24 } as const;
export const RING = 7;
export const money = (n: number): string => '$' + Math.round(n).toLocaleString('en-US');
/** Short form for call-outs: $1.2 MILLION. */
export const big = (n: number): string => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)} BILLION` : n >= 1e6 ? `$${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MILLION` : money(n));
