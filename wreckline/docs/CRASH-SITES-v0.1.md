# How to make a crash site v0.1

*For district builders. A site is one `CrashSite` object (src/world/districts/data.ts) in your module's `data.sites`. No code needed. Worked examples: `src/modes/crash/sites-glasshouse.ts`.*

## The run, so you know what each field does
1. Player drives into the **ring** and presses START (nothing starts by itself). 2. **Guide**: camera flies your `shots`, labels stick to your `targets`, your `plan` is read out. 3. **Launch**: car is put on `launch`, rolling at `speed`, boost full, arrows along `line`, `pickups` in the air. 4. First big hit writes the car off; from then on the player steers the **wreck**. 5. Traffic keeps coming through `focus` and does not brake. 6. Every N wrecks the detonator is ready: blast radius 18 m, throws the player about 25 m, sets off set pieces within 36 m and explosive props within 18 m. 7. About five seconds after the hit a fuel lorry sets off into the pile by itself, and a little later (6.8 real seconds after the hit at the latest, `FIRE.late`) the fire runs along the street to the set piece of the plan if that still stands within 110 m of the focus (until then only the player can bring it down, traffic that runs into a tanker cannot); when all of it has gone up, there is one wide look at everything, then the bill and the medal: about 16 s in all. The camera wants room: it stays about 17 m behind the wreck, steps back up to 34 m for a BOOM and up to 54 m for the last look, so leave at least one side of the focus without tall signs. A set piece within 72 m of the wreck falls behind it in the same picture if the line is free, any other gets a cut of two seconds; a new kind of set piece needs its fall time in `FALLS` (`src/modes/crash/camera.ts`). What breaks before the player hits something costs nothing and ticks nothing. A first hit up to 90 m short of the site is thrown on along the road into it; when nothing worth hitting can be reached any more, TRY AGAIN is offered at once.

## Fixed ids (saves use `crash-<id>`)
`four-way` `window-shopping` `level-five` `off-ramp` | `tanker-tuesday` `mind-the-gap` `return-to-sender` | `checkout-time` `off-the-rails` `gravel-business` | `wheel-of-misfortune` `brain-freeze` `pier-pressure` | `rush-hour`

## Fields
| Field | Exactly |
|---|---|
| `ring` | On a normal road, 5 m away from kerbs, not on a racing line taken flat out. Driving within 7 m starts the site. After DRIVE ON the player stands here |
| `launch` | `heading` 0 = -Z, positive = left. `speed` 25 to 38 m/s. **150 to 300 m** of road between here and `focus` |
| `line` | Points every 15 to 40 m from the launch to the first thing to hit. Give `y` on ramps, decks and in the air, leave it out on the ground. A car at 55 to 75 m/s must be able to follow it: no walls, no sharp corners. Breakable props on it are welcome |
| `focus`, `radius` | Middle of the chaos, 22 to 40 m. **Feeders find themselves:** every traffic lane that passes within `radius * 0.7` of the focus sends pods, all directions, about 100 m of run-up each. No lane there (a yard, a pier)? Add `feeders: [[{x,z},...],...]`, paths of 80 m or more in driving direction that pass near the focus and go on 40 m behind it |
| `targets` | 4 to 7 labels, max 22 letters, `note` max 26 (a price or a joke). `at.y` = height of the label anchor (roof height, default 2.5 m). Shown when a shot looks at them |
| `plan` | 2 or 3 steps, max 30 letters each. **Only the player's own work ticks them** (`src/modes/crash/deeds.ts`): the car, the wreck while somebody steers it, the BOOM, or a thing one of those three threw. The words must be true: `jump`: the car itself is 0.6 s in the air (near `at` if given; by then it is 30 m past the lip, so give `radius` 40). `hit`: a pod of type `ref`, a prop of type `ref`, or any pod, within `radius` of `at` if that is given; add `queue: true` when the step is about cars that wait there (`parked`), `self: true` when only the car or the wreck itself will do ("park in", "jump"), `land: true` when it has to come down on it out of the air. `steer`: the steered **wreck** gets within `radius` (default 9) of `at` (and within 4 m of its height, if `y` is given). `setpiece`: `ref` comes down and it was you. `detonate`: a blast within `radius` of `at` (no `at` = any blast). `bonus` $250,000 to $2,000,000. Texts name the landmark, never left or right: the camera turns. `name` = that landmark with its article ("the generator", 22 letters without "the"), for the marker during the crash and the hint on the bill. `mark` = where it stands, if that is not `at` or the target with the same `ref`; if a fuse leads to the set piece, mark the fuse |
| `shots` | 3 or 4, **6 s in total**. Each is one smooth move; between shots it cuts. Stay 2 m away from walls. Good set: high and wide over the focus, low past the star attraction, along the queue, back to the car |
| `parked` | Waiting pods, asleep until hit. `count` more stand **behind** the first one (opposite to `heading`), `gap` metres bumper to bumper (default 1.6). At most 14 per site. Leave the launch line free up to the first target |
| `pickups` | 3 to 6, on or 1 to 3 m beside the line, `up` = metres above ground (default 1.1; put some in the jump). `cash` $100,000, `x2`/`x3` add 1/2 to the multiplier, `boom` = detonator ready at once and bigger, `traffic` = heavy traffic for the whole run |
| `feed`, `heavies` | 1 = a pod about every 0.8 s over all lanes. 0.6 for tight places, 1.5 for a motorway. `heavies` 0.05 to 0.3 |
| `medals` | See tuning |
| `level` | 1 to 3, how demanding it is. Locks nothing: every site is open from the beginning |

## What makes a site good
- One **star attraction** that multiplies the bill (set piece or explosives) reachable by a steered wreck or by the second blast, not by the first hit.
- Things that chain: explosive props (`barrel` 9 m, `generator` 11 m, `gas_pump` 14 m, tankers 14 m) one blast radius apart, leading from the focus to the star attraction.
- Three or more lanes crossing the focus, so wrecks are always hit again. Long things (bus, boxtruck, tanker) parked across or along the lanes.
- **Something solid on the line itself.** Park a pod exactly where the arrows end and a bus across the road 10 m behind it. A gap of 5 m between two rows is a gap the player drives through at 270 km/h, and then nothing happens.
- The game helps by itself: a wedged wreck hops, also over walls up to 9 m; one that falls into the sea is thrown back towards the focus; when nothing has broken for 0.8 s, pods start to swerve into whatever is within 8 to 13 m of their lane; a blast far outside throws you back towards the focus.
- A joke in the labels. The voice is a **cheerful, dry safety officer** who has filled in every form. Clean for 9+, all vehicles are driverless.

## Prices (before the multiplier)
One price per thing, the same all through the run, and it is what a label must say (`tests/crash-rules.test.ts` compares them): hatch $200,000, sedan $260,000, cab $300,000, van $420,000, box truck $750,000, bus $1,400,000, mixer $2,200,000, tanker $3,000,000, a shop window $28,500, a glass panel $16,500, other street furniture 150 x its point value (more when hit hard), a set piece $4,500,000. That is for the player's own work: hit with the stick held or right after a blast, caught in the BOOM, or run into by something they threw. **Waiting does not pay:** what breaks without the player costs 5.5% of that (a set piece 11%), raises nothing and stands on the bill as "Broke without you". Wrecks that burn at the end add a share of what steering and BOOM have broken before. Every second direct hit +1 multiplier, every blast the player sets off +1, heavies +1, set pieces +1, tankers explode. A wreck that is hit or blown up once more costs 20% again.

## Test and tune: `tests/crash-kit.ts`
```ts
import { it, expect } from 'vitest';
import { checkSite, tuneSite } from './crash-kit';
import { rustwater } from '../src/world/districts/rustwater';
const site = rustwater.data!.sites[0];
it('site is sound', async () => { expect(await checkSite(site, { districts: [rustwater] })).toEqual([]); }, 60000);
it('medals fit', async () => { const t = await tuneSite(site, { districts: [rustwater] }); console.log(t.table); expect(t.problems).toEqual([]); }, 240000);
```
- A roof over a target (pumps, a market hall) needs nothing special: 3.4 to 8.5 m of air below it, at least 40 m2 and open sides, then the camera looks through it. A lower or closed one is a wall for the camera.
- `checkSite` lists mistakes: ring off the road, walls on the line, cameras inside walls, too few feeders, wrong ids, labels too long.
- `tuneSite` plays it with real physics as a **clumsy**, a **decent** and a **great** driver (3 seeds each), prints the bills and suggests medals: bronze far below the clumsy driver (a person's first try earns less than that), silver near the bill of a clumsy run that finished the plan, gold just below the great driver. Bills differ by a factor of three between seeds. A median of 14 runs can still be off by a third, so use 28 seeds on the **whole map** before you believe one. Copy the suggested numbers, rounded to something funny.
- `playSite(site, 'great', { districts, seed: 2 })` returns one run in detail (bill lines, plan steps done, where the wreck went).
- Every plan step adds 1 to the multiplier, the last one 2, so the plan is worth about a third of a good bill.
- A plan followed to the end is always silver: what is missing is added as "Rounded up to silver". If that line shows often, silver is too high.
- The table for all sites: `CRASH_TABLE=1-10 tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-table.test.ts` (about 2 s a run, 30 runs a site). It fails when a finished plan is not silver or the clumsy driver needs more than about three tries for bronze.
- A plan step whose target goes up by itself or by somebody else is **not** done: it pays a LUCKY BONUS of 10% once. A car can still be hit when it is a wreck; a set piece that is down is gone, and the marker goes on to the next step.
- Hands off after the first hit must stay at bronze or below, and under half of what the same hit earns with steering and BOOM: `CRASH_BALANCE=1-3 npx vitest run --maxWorkers=1 tests/crash-balance.test.ts` plays every site that way and fails otherwise.
- A blast brings down the set piece of the `plan` from up to 36 m, others named in `targets` from 22 m, all the rest from 13 m. If something big stands within a wreck's reach, put it in the plan, or careless players will get it more often than careful ones.
- `districts` = the modules to build (leave out = the whole game map). Vitest needs the lock: `tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-rustwater.test.ts`.

## See it
In the game: `__wl.play('pileup', 'crash-<id>')`, then `__wl.seconds(n)`. With `crash-dev.html#<id>` you get the same plus `__wl.crash.phase('guide' | 'launch')`, `__wl.crash.auto('great')` and `__wl.crash.film(...)`: see the header of `src/modes/crash/dev.ts`.
