# How to make a crash site v0.3

*For district builders. A site is one `CrashSite` object (src/world/districts/data.ts) in your module's `data.sites`. No code needed. Worked examples: `src/modes/crash/sites-glasshouse.ts`.*

## The run, so you know what each field does
1. Player drives into the **ring** and presses START (nothing starts by itself). 2. **Guide**: camera flies your `shots`, labels stick to your `targets`, your `plan` is read out. 3. **Launch**: car is put on `launch`, rolling at `speed`, boost full, arrows along `line`, `pickups` in the air. 4. First big hit writes the car off; from then on the player steers the **wreck**. 5. Traffic keeps coming through `focus` and does not brake. 6. Every N wrecks the detonator is ready: blast radius 18 m, throws the player about 25 m, sets off set pieces within 36 m and explosive props within 18 m. 7. About five seconds after the hit a fuel lorry sets off into the pile by itself, and a little later (6.8 real seconds after the hit at the latest, `FIRE.late`) the fire runs along the street to the `mark` of the set piece of the plan, if that still stands within 110 m of the focus, and burns round it. **Only the player can bring it down until their part is over** (the last blast, 12.3 s after the hit): not the fire, not traffic that runs into it, and explosives within 6.5 m of the `mark` do not go off for anybody else either. Then the fire takes it, half a second later and at full speed, in a picture of its own from a place written down in `src/modes/crash/stands.ts`; the bill and the medal come 1.1 s after it is down: about 16 s in all. **A new set piece in a plan needs such a place** (the header of that file says how to find one, `tests/crash-stands.test.ts` fails without it). The camera wants room: it stays about 17 m behind the wreck, steps back up to 34 m for a BOOM and up to 54 m for the last look, so leave at least one side of the focus without tall signs. A set piece within 72 m of the wreck falls behind it in the same picture if the line is free, any other gets a cut of two seconds from the same place in `stands.ts`, but only while neither a loaded BOOM nor an open step within 60 m waits for the player; a new kind of set piece needs its fall time in `FALLS` (`src/modes/crash/camera.ts`). What breaks before the player hits something costs nothing and ticks nothing. A first hit up to 90 m short of the site is thrown on along the road into it; when nothing worth hitting can be reached any more, TRY AGAIN is offered at once.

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
| `plan` | 2 or 3 steps, max 30 letters each. **Only the player's own work ticks them** (`src/modes/crash/deeds.ts`): the car, the wreck while somebody steers it, the BOOM, or a thing one of those three threw. The words must be true: `jump`: the car itself is 0.6 s in the air (near `at` if given; by then it is 30 m past the lip, so give `radius` 40). `hit`: a pod of type `ref`, a prop of type `ref`, or any pod, within `radius` of `at` if that is given; add `queue: true` when the step is about cars that wait there (`parked`), `self: true` when only the car or the wreck itself will do ("park in", "jump"), `boom: true` as well when a BOOM of the player's may do it too ("Break the shop windows"), `land: true` for the car or the wreck itself, out of the air or steered into it later; any car of the group counts. `steer`: the steered **wreck** gets within `radius` (default 9) of `at` (and within 4 m of its height, if `y` is given). `setpiece`: `ref` comes down and it was you: a BOOM within 36 m of it (of `at`, if you give one: the big crane has its place where it falls, 29 m from its foot, and a wreck that only flies straight on ends up there) or 18 m of its `mark` (that always works, also when half of the fuse has burnt already), the wreck itself, or a chain you started with a BOOM or by steering into something explosive in the last 4 s. What the first hit alone sets burning does no step. `detonate`: a blast within `radius` of `at` (no `at` = any blast). `bonus` $250,000 to $2,000,000. Texts say first what to do ("Hit the ...", "Steer into the ...", "Blast by the ...") and may be funny after that. They name the landmark, never left or right: the camera turns. `name` = that landmark with its article ("the generator", 22 letters without "the"), for the marker during the crash and the hint on the bill. `mark` = where it stands, if that is not `at` or the target with the same `ref`; if a fuse leads to the set piece, mark the fuse, more than 20 m from where the car lands: tapping BOOM on the spot must not light it. For things that break (shop windows) the marker leaves the `mark` when all of them there are broken and goes to the nearest whole ones. For cars it stands on the nearest whole one, or on a wreck of that kind if that is 30 m nearer: it can still be hit |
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
One price per thing, the same all through the run, and it is what a label must say (`tests/crash-rules.test.ts` compares them): hatch $200,000, sedan $260,000, cab $300,000, van $420,000, box truck $750,000, bus $1,400,000, mixer $2,200,000, tanker $3,000,000, a shop window $28,500, a glass panel $16,500, other street furniture 150 x its point value (more when hit hard), a set piece $4,500,000. That is for the player's own work: hit with the stick held or right after a blast, caught in the BOOM, or run into by something they threw. **Waiting does not pay:** what breaks without the player costs 5.5% of that (a set piece 11%), raises nothing and stands on the bill as "Broke without you". Wrecks that burn at the end add a share of what has been broken before by somebody who steers. Every second direct hit +1 multiplier, every blast the player sets off +1 if they have steered into something since the one before, heavies +1, set pieces +1, tankers explode. A wreck that is hit or blown up once more costs 20% again.

## Medals and the pile-up (v0.3)
The pile-up is the score. Cars are counted under the bill, every fifth car up to 35 raises the multiplier by one, and the bill has a line "Pile-up, N cars" of N x N x $100,000 that is not multiplied. A BOOM raises the multiplier only when it catches three cars that still stand and the wreck was steered into something before.

| Site | Silver | Gold | Site | Silver | Gold |
|---|---|---|---|---|---|
| four-way | $100M | $380M | checkout-time | $190M | $370M |
| window-shopping | $160M | $480M | off-the-rails | $190M | $280M |
| level-five | $160M | $350M | gravel-business | $230M | $360M |
| off-ramp | $180M | $280M | wheel-of-misfortune | $150M | $450M |
| tanker-tuesday | $150M | $280M | brain-freeze | $230M | $420M |
| mind-the-gap | $210M | $330M | pier-pressure | $120M | $280M |
| return-to-sender | $170M | $380M | rush-hour | $150M | $300M |

Bronze asks for a mid-sized pile-up or a step of the plan, it does not come by itself: four-way $75M, window-shopping $130M, level-five $130M, off-ramp $150M, tanker-tuesday $110M, mind-the-gap $165M, return-to-sender $105M, checkout-time $75M, off-the-rails $150M, gravel-business $180M, wheel-of-misfortune $96M, brain-freeze $125M, pier-pressure $95M, rush-hour $120M. Gas and BOOST, then hands off after the first hit misses it (86 of 98 runs; one of the others was silver by luck), the clumsy driver misses it about once in three. Bots, 6 seeds a site: clumsy about 30 % silver, decent about 87 % silver and 10 % gold, great 52 % gold, one that only mashes buttons about 20 % gold. Old medals are kept.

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
- A plan step whose target goes up by itself or by somebody else is **not** done and stays open: a car can still be hit when it is a wreck. What is still open at the end pays a LUCKY BONUS of 10% (only `setpiece`, and `hit` with a `ref`; never `steer`, `jump`, `land`). The call-out comes only when the fire has brought down the set piece in the last look.
- Hands off after the first hit must stay at bronze or below, and under half of what the same hit earns with steering and BOOM: `CRASH_BALANCE=1-3 npx vitest run --maxWorkers=1 tests/crash-balance.test.ts` plays every site that way and fails otherwise. `WHO=boom` is a player who never steers and taps BOOM the moment it lights up: they must stay clearly below the decent driver, who must stay clearly below the great one. The tool also prints `taken` (an open target that went without the player while they could still act: must be empty) and `secs` (hit to bill).
- A blast brings down the set piece of the `plan` from up to 36 m, others named in `targets` from 22 m, all the rest from 13 m. If something big stands within a wreck's reach, put it in the plan, or careless players will get it more often than careful ones.
- `districts` = the modules to build (leave out = the whole game map). Vitest needs the lock: `tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-rustwater.test.ts`.

## See it
In the game: `__wl.play('pileup', 'crash-<id>')`, then `__wl.seconds(n)`. With `crash-dev.html#<id>` you get the same plus `__wl.crash.phase('guide' | 'launch')`, `__wl.crash.auto('great')` and `__wl.crash.film(...)`: see the header of `src/modes/crash/dev.ts`.
