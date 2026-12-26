# Playtest round 10, v0.4 (26 December 2026)

Five fresh testers on a frozen copy of v0.4 (commit 953494e), set up the way the game runs on the iPhone: inside the Claude app, page upright, the game lying across on it. They are computer players: they press with single touches or with small drivers of their own, and they look at still pictures. Nobody of them held a real iPhone and nobody heard the sound.

| Tester | Looked at |
|---|---|
| first | the first ten minutes of a new player, against the owner's four notes |
| racer | five races, a duel, the arena |
| crasher | houses, holes, bangs, weapons, Crash Mode, replay |
| screens | every page, help, old saves, keys and gamepad |
| phone | memory, drawing, long play in the engine of Safari |

## What they said in short
- **first:** "v0.4 answers the four notes in the main, and it is fun at once." No blocker. The brake was still a wall and most bangs happened behind the player's back.
- **racer:** "The race itself is fun, fast and good to look at, and the main wish is met: the car no longer drives by itself." The banner they liked best was also the weakest point: too late, too red.
- **crasher:** "The destruction in v0.4 is a clear step forward, and there is real joy in it." What comes right after the hit was the weak point.
- **screens:** "The screens are in good shape. I found nothing that stops anybody from playing."

## What they loved
- Hold = gas, let go = the car rolls, double tap = turbo until the bar is empty. Nobody started the turbo by accident with slow pumping.
- With the thumb in the middle the car runs straight on, also when the road bends away.
- The map that turns, with the way and all racers on it. "The best answer to the notes."
- Holes in ordinary walls with a dark room behind them; petrol stations and tankers; balconies that land on one's own bonnet.
- Paper Round (0.3 s behind the winner) and Lumen Dash (lead lost and won back).

## What they found, and what was done
The marks and quotes above are from **before** the repairs. Numbers in the last column were measured by robots or tests on the repaired game.

| Found by | What was wrong | What was done | Measured |
|---|---|---|---|
| first | Rammed cars blew up behind the player | They fly up, forward and aside, and blow up in the air ahead | In view in Rush: 52 -> 89 % of the bangs nearby, 17 -> 31 a minute |
| crasher | Houses fell behind the car, where nobody sees it | Time slows, the camera waits until the roof is down, then catches up; never in a race | roof in the picture for over 85 % of the fall, 9 houses, 3 speeds |
| crasher | Something solid right behind many houses | 59 places new or moved; rule: 18 m free behind each | a real car driven into all 123: slowest still 16 m/s |
| crasher | Ramming a tanker did nothing | It catches fire, shoots off ahead and goes up a second later | pays at least twice a rocket |
| crasher | Long chains paid almost nothing | Every bang pays more than the one before, multiplier steps at 3, 6 and 10 | points of a whole Rush: +2 % in the middle |
| crasher | Crash Mode argued with itself about BOOM | Clock, arrow, button and officer point at one target; "Now!" is a promise | last step missed: 11 of 48, now 4 of 60; "Too late" on the bill: 11, now 0 |
| crasher | Fire and smoke hid the wreck and the fallen giant | A clear hole round the wreck, black smoke thins in the last look | wreck found in 16 of 16 pictures, tower in 12 of 12 |
| crasher | Shop insides looked cheap | Four kinds of rooms, soft light, real splinters | looked at from 2 and 10 m, day and night |
| crasher | Sign light coloured everything | Less than half the colour, half the reach, same brightness | test |
| first, screens | 16 lessons in 80 seconds; bubbles under buttons | First run teaches six things, 8 s of quiet between two; bubbles find a free place | 2 to 5 lines in the first run, 0 overlaps |
| first, screens | FIRE showed the running item instead of the rocket | FIRE always shows what the next press does | tests, pictures |
| screens | Old saves were not told what changed | One card "You drive now" with the four buttons | five screen sizes |
| screens | START ran away while braking | It waits within 100 m, below 30 km/h or without gas | still there after 9 s |
| first | No banner on "Drive on" after a crash | The way, the banner and "Crash site: Level Five" | looked at in the game |
| crasher | Midnight Rush started just before a corner | Four starts on straight streets | 200 m on gas alone, 0 walls, from all four |
| first | The brake was still a wall, reverse came by surprise | A pedal that comes on gently; reverse after a second of standing or a new press (at once with the nose against a wall) | 100 mph to zero: 2.0 -> 3.2 s; a tap takes 5 mph |
| first, racer | The banner: yellow too late, red inside the corner, "Drift!" instead of "Left now" | It counts the time a thumb needs, turns green inside the corner, and LEFT NOW is never replaced | a driver who only knows the banner, 31 courses: green or yellow at NOW in 86 % of the sharp corners, off the road in 6 %, 13 % faster than before |
| racer | The second race sent the player round the block | The sign looks one leg ahead like the rivals do; five courses moved a little | 11 of 26 courses had such a detour; a lasting test (`tests/race-ways.test.ts`) |
| racer | Results hopeless or far too easy | The pack waits a little and pushes a little, never in the last 20 s; duels stay honest | nearest rival at the finish, median of the first six races: 2.9 to 4.2 s for all four robots (good driver before: 15.5 s) |
| racer | Rockets without a warning or a name | Every one is announced; a big red plate "Rocket! Swerve" with an arrow | 20 races and 20 bouts: 149 rockets, 46 hits, all announced, all with a name |
| first | The car was moved on its own after 2.4 s against a wall | Never while it stands on its wheels; help only after 8 s, with a message | test |
| crasher, racer | Fire and smoke in the lane | Fire ahead rises off the road, smoke of rivals is thin | bangs right in the lane in 12 minutes of Rush: 14 -> 3 |
| racer | GRAND FINALE buried the crossing, the bowling ball rolled out of sight | The finale lands beyond the way or on rivals; the ball drops in front of the bonnet | ball in the picture until it hits: 70 -> 90 % when it was built, 74 % upright and 81 % wide in the last full run (one red test) |
| phone | Rockets flew through petrol stations | A rocket aimed at an open house goes off there | 83 of 84 stations, car washes and scaffolds fell within two rockets |
| phone | Safari's engine took about 150 MB more than with v0.3.1 after half a minute of play | **Open.** What the game itself holds differs by 7 MB only; the reason is not found yet | see `docs/RESUME-v0.4.md` |

**The project was paused after these repairs.** Nobody has played the repaired version from start to end yet, neither a fresh tester nor a person.
