# Round 5: what changed, v0.1 (23 December 2026)

Crash Mode, arena, daylight fog, looks and speed on a phone. Written for the owner first, details for the builders below each point.
Everything was measured by computer players and looked at in pictures. **Not tried: a real iPhone, sound by ear, a gamepad.**

## What you notice when you play

### Crash Mode
- **The big target waits for you.** Before, the game's own fire blew up the dearest target in two of three crashes while you could still have reached it. Now the fire burns round it, the game calls HURRY, and only you can bring it down until the last blast.
- **Steering pays.** Just tapping BOOM used to earn more than decent steering. Now it earns about half.
- **You see it.** After the first hit the car is clear again at once (the white flash used to last four times too long, because slow motion slowed it down as well). The camera stays wide, about 17 m behind your wreck. Petrol station roofs dissolve instead of filling the picture.
- **You know what paid.** STEP 1 DONE is shown, call-outs and prices no longer print over each other, plan texts say first what to do, the bill shows the scrap and level you earned.
- **One end button** (FINISH), TRY AGAIN only when you really missed, and your old medals stay.

### Arena
- Ramming nose first works when you take a run-up. Walls wreck you less. A decent player can win with every car: with the small PICO about 10,000 to 12,000 points against 5,000 to 6,500 for the best rival (before: 4,500 against 15,000 to 17,000).
- In reverse, right is always right. The arrow stays on one rival for at least six seconds.

### Every mode drives differently
- Duel is a hot rod, Midnight Rush a pinball, the arena heavy and sideways, races glued down, the open world soft with long jumps.

### Daylight and night
- Fog by day is a light haze: road, bends, signs and oncoming lights can be read.
- A new player's first two runs are in the afternoon sun.
- Light trails lie on the road as one long line. No more red beams in the sky on steep hills.

### Smoother on a phone
- A third fewer triangles in the busiest crashes, about half the arithmetic per pixel, nothing built during play that could make the picture stop.

## Numbers

| | before | now |
|---|---|---|
| Open target taken away while the player could still act (84 runs, decent player) | 63 | 0 |
| Median bill: hands off / BOOM only (42 runs before, 84 now) | $13M / $135M | $12M / $75M |
| Median bill: decent / great (84 runs each) | $82M / $155M | $159M / $207M |
| First hit to bill | 15.9 s | 16.0 s (14.4 to 17.2) |
| Wreck between 8 and 30% of the picture width while steered | | 86% of the time |
| Roof over a third of the picture, Tanker Tuesday | 1.31 s | 0.00 s |
| Triangles at Four-Way Stop, middle / highest | 367k / 421k | about 240k / 285k |
| Crash pictures over 300k triangles (counted before the last look repairs) | 3,189 of 16,787 | 1 of 50,472 |
| Shaders built during play | 11 | 0 |
| Samples with more than 6 see-through layers of smoke and fire per pixel | 126 of 957 with the closer camera | 12 of 947 |
| Light trail of the RIVET under the asphalt, 9 roads | 98 to 100% on 8 of them | 0% |
| Lamp area kept on cars at 16 to 37 m | 0 to 67% | 100% |

## For the builders
- Rules and numbers: `docs/RACE-AND-CRASH-v0.2.md`, `docs/CRASH-SITES-v0.1.md`, section "Every mode drives differently" in `docs/GAME-DESIGN-v0.1.md`, `docs/ARCHITECTURE-v0.1.md`.
- `race.ts` `spot()`: an older missed corner counts within 120 m, and only while no way that is 40 m shorter is in front of the car.
- `tests/race-playtest3.test.ts`: the test on gaps asks for more than 0.7 in each of its two runs and more than 0.75 on average. Twelve seeds on both versions gave 0.76 to 0.92.

## Still open
- Off-Ramp, step 3 is very hard: 1 of 12 runs.
- Level Five and Pier Pressure: the wreck can be partly hidden for up to 1.7 s in some runs.
- The first race reaches 293k of 300k triangles: little room for more there.
- About one RESET in 120 on a very short piece of road leaves the car across the way.
