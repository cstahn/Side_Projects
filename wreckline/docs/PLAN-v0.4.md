# TOTAL LOSS CLUB: plan for v0.4

*26 December 2026. The direction comes from a tester with a real iPhone (`docs/FEEDBACK-v0.4.md`). The details of each part are in `docs/DESIGN-controls-v0.4.md`, `-map-`, `-houses-`, `-explosions-` and `-weapons-`. This page holds the decisions. Where they differ, this page counts.*

> "The gameplay is fun. Could have more explosions and more destroyable buildings and weapons. The auto drive is a problem. The only way to govern the speed is by applying the break which stops the car very quickly. The turbo/nos button needs to be the gas while a double tap initiates the turbo till it is depleted or the button is released. The map needs to rotate when the car goes around corners like a real gps map on an iPhone works. The banner for turning is helpful."

## In order
1. **Hands on.** Nothing gives gas, brakes or takes a corner by itself any more.
2. **The map turns** with the car, like the navigation of a phone.
3. **More explosions, buildings that fall, weapons.**
4. **The turn banner stays.** Its colour now says whether the speed fits the corner.
5. **Memory stays where it is.** v0.3.1 runs on the tester's iPhone; v0.4 has to as well.

## Decisions
**Controls**
- Big button = GAS. Held = gas, let go = the car rolls and slows down gently (engine brake). Tap, then press again and hold = TURBO until it is empty or let go. First press at most 0.25 s, second one at most 0.28 s after it. The numbers live in one place, `core/pedals.ts`.
- When the bar is empty a held button is gas again; a new turbo needs a new double tap. Races keep their three shots; what is not used stays.
- BRAKE is a pedal and no wall: soft for the first fifth of a second, firmer until 1.1 s, 100 mph to zero in a good three seconds. (Changed on 26 December: at 35 % and then 85 % after 0.8 s it still stood after two seconds.) Held, it means reverse only after the car has stood for a second.
- **The thumb alone is the wheel.** Thumb in the middle = the car runs straight on, also on a bent street: nothing lines it up with the road, keeps it in a lane or pulls it towards anything. A steady thumb gives a steady turn. In free roam, Rush, Crash Mode and arena there is no steering help at all. In races "Steering help" may still bend a turn the thumb is already holding into the arc of the street, never with the thumb off. (Changed on 26 December after a remark passed on from the review chat: "I don't like the car auto steering when crush g around the map.") Catching a slide and staying on the wheels stay.
- Booked corners, "let go at green" and brakes that work by themselves exist only in the setting **Automatic driving** (default off), which is v0.3.1 unchanged.
- Banner: dark = far away, green with a tick = your speed fits, yellow EASE OFF, red BRAKE. Always shape and word as well as colour.
- A race starts with GAS: needle in the green at GO.
- Rivals start easier (form 0.12, old saves minus 0.15 once), because a hand is slower than the autopilot.
- The word is TURBO everywhere, not BOOST or NITRO.

**Map**
- One map in the corner for every mode: the car in the lower third, heading up, tilted by 38 degrees, the way as a thick line that is always there when there is a goal, the next turn as an arrow on it, all racers on it (those outside sit at the edge with their place). A setting turns it north up.
- The whole course shows at the start, in the pause and on the big map. A tap opens the big map everywhere.

**Explosions**
- One conductor (`world/chain.ts`) for every bang: one every 0.34 s, walking down the street. Crash Mode keeps its own faster fire, its prices and its medals.
- Wrecked cars, parked cars and tankers cook off after a fuse one can see, at most 14 a minute, never the player's own car.
- Four sizes with stages: flash, fireball, burning pieces, second bangs, light on the houses, smoke, soot.
- A blast never wrecks a car somebody drives and pushes it by 3 m/s at most. The road ahead stays free of smoke. At most three white flashes a second.
- One sign for everything that goes boom: an orange diamond, at night a small blinking amber lamp.

**Houses**
- One system for buildings that fall, put together from shared parts, in stages: whole, wounded, coming down, ruin one can drive over. First 48 places and the two petrol stations, then up to about 100 if they look right.
- One sign for "this falls": a yellow and black band round the foot. Nothing else has it.
- Ordinary houses get holes with a dark room behind them; balconies and awnings come off.
- No new houses inside the 14 crash sites.

**Weapons**
- One FIRE button above GAS, always there. It fires the rockets on the roof (NOISE COMPLAINT, from the first run) or the bowling ball (GUTTER BALL), chosen in the garage; an item from the road is loaded on top. New rare item: GRAND FINALE, a barrage of fireworks.
- They aim by themselves at what is ahead, with four corners round it, load by themselves, and faster when one rams cars. Ramming always pays better than shooting.
- The shooter's own car feels nothing. What is hit is thrown out of the lane.
- Races: two rockets for everybody, rivals too, with today's protection for the player; a switch turns the rivals' rockets off. Duels: none.
- Cartoon all through: cardboard, fireworks, bowling. No guns, nobody hurt.
- The hook and the jack-in-the-box wait for a later version.
- **For the owner to decide:** weapons that are always at hand mean "frequent" in Apple's questions, and that gives **13+**. Apple has no 12+ any more; 13+ took its place. With weapons only as rare finds 9+ stays arguable. Built as described; nothing is sent to Apple.

## Budgets, for all together
| | Today | v0.4 at most | Tool |
|---|---|---|---|
| Memory six seconds after PLAY, counted | 284 MB | 295 MB (houses 6, weapons 2, explosions 1.5, spare 1.5) | `tools/phone.mjs count` |
| Safari's engine, whole browser | lives with 1,300 MB | lives with 1,300 MB | `tools/phone.mjs live --limit 1300 --ask halfpics` |
| Shader programs | 65 | 66 | same, step "shaders" |
| Drawing orders, middle downtown / most | 182 / 227 | 194 / 227 | `tools/load.mjs` (new) |
| Triangles, middle / most | 257,000 / 319,000 | 285,000 / 330,000 | `tools/load.mjs` |
| Loose bodies | 60 | 84 (things and blasts 54, houses 22, weapons 8) | tests |
| Soft sprites, chips | 1,180, 320 | 1,400, 420 | tests |
| Sound, unpacked, files | 25 MB, 4.93 MB | 25 MB, 5.0 MB | `tests/audio-memory.test.ts` |

## Order of work
1. The contract (done): `IHarm`, `IHouses`, `path`, `autoDrive`, `touchGas`, new events in `core/contracts.ts` and `core/types.ts`.
2. First wave: the car, the thumb and the banner, the map, the bangs (conductor and cook-offs), the look of blasts, the houses.
3. Second wave: weapons, places and the new bake of the map, holes and fronts, points, replay and sound, a round of playing and tuning.
4. Fresh testers in the phone setup of v0.3.1 (upright page, Safari's engine with a memory limit, Apple's rules counted), readers, repairs, all tests, measuring, the same preview link.
