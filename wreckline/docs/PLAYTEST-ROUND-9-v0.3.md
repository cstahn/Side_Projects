# Playtest round 9, v0.3 (25 December 2026)

Four new players on the joined version 0.3 (commit b5cccac), all on touch, about 690 commands in all. They only saw the running game. Rosa = newcomer who does what the screen says, Niko = grew up with midnight street racing, Gwen = fan of the big crash games, Ben = explores, collects and breaks things. Beside them an art director, a rules reader and an engine reader.

| | Rosa | Niko | Gwen | Ben | Average | Round 8 (v0.2) |
|---|---|---|---|---|---|---|
| Controls | 7 | 6.5 | 6.5 | 7 | **6.8** | 6.0 |
| Crash satisfaction | 8.5 | 8 | 8 | 9 | **8.4** | 7.9 |
| Clarity | 6.5 | 6.5 | 7 | 7 | **6.8** | 5.8 |
| Variety | 8 | 8 | 7 | 9 | **8.0** | 7.6 |
| Looks | 8 | 8 | 7.5 | 8 | **7.9** | 7.4 |
| One more run | 7.5 | 7 | 8 | 8 | **7.6** | 7.1 |

**Better in all six marks. No crash of the game, nobody stuck.** The art director measures against the best console racing game of today:

| | v0.2 | v0.3 |
|---|---|---|
| Cars outside | 5.5 | 6.5 |
| Cars bent | 4.5 | 6.5 |
| Streets by day | 5 | 6 |
| Streets by night | 5.5 | 6 |
| Land and sky | 6 | 6.5 |
| Effects | 5.5 | 7 |
| Screens | 7 | 7.5 |
| **Overall** | **5.5** | **6.5** |

In the art director's words: "It looks like a good phone game of today. It does not look like Forza: houses, traffic cars and trees are still plainly simple models."

**How far to trust this.** The players steer from still pictures, much slower than a hand on a phone, and in long stretches the built-in driver drove for them (between 22 and 68 % of the time). So their marks for feel are weaker than those for clarity. Nobody judged sound or smoothness, and nobody played on a real iPhone.



## What they loved
- **Rosa:** the yellow and green corner sign "taught me corners without a manual"; one timed drift took them from 6th to 2nd.
- **Niko:** the wet neon street with drift smoke; losing a duel by 0.4 s after several lead changes.
- **Gwen:** eight crashes, eight different chains, and the line on the bill that names what was missed ("too late for the crane, about +$45M").
- **Ben:** in five minutes a find, a side job, a crash job, a falling set piece, a drive-in car park and a sunken bus; bonnets and doors that bend, hang and fly off.

## What they found, and what was done
Eight helpers repaired this list the same day. Numbers in the last column were measured by robots or tests on the repaired game, not by the four players: **the marks above are from before the repairs.**

| Found by | What was wrong | What was done | Measured |
|---|---|---|---|
| Rosa | "Back to the race" came up while leading and cost the lead | It comes only when the car gets no nearer to the next checkpoint, puts the car on the road beside it, and the multiplier stays | 0 false offers in 14 drives on the pavement; median 4 m lost in 141 tries; 4 of 200 still not right |
| Rosa | After five runs nobody said what to do next | A big NEXT button on title, menu and every result, with its reason | seen in the running game |
| Rosa | BANK, scrap, the pink sign and the aim of Free Roam were not explained | First run: steer, smash, BANK, then the pink sign. First free roam: one near task with a reward | tests |
| Rosa, Ben | White text on sand, sky and signs was hard to read | Soft shade in the upper corners, dark ground behind the round buttons | contrast of BRAKE on sand 1.3, now 4.0 |
| Niko | Duels were no contest | Both cars are equal now, and the rival keeps close and saves boost for the last third | middle gap 4.3 s, now 2.3 s; one duel in ten still ends more than 7 s apart |
| Niko | Place and lead were wrong off the route | Only metres that bring the car nearer count; the gap turns grey while it is a guess | tests |
| Niko | The second corner of a close pair was not booked | Rebuilt | 3 %, now 100 % |
| Niko | The sign flipped near a blocked finish | It holds its way in the last 150 m | tests |
| Niko, rules reader | Duels paid and rewarded wrongly | Win 1 paint, win 2 scrap, win 3 the car and the plate. A close loss pays like second place | tests |
| Gwen | The replay camera watched an empty bridge | It looks at the cars that are wrecked at that moment | 39 %, now 91 % of the wrecks in the picture on three sites (counted without roofs in the way; all sites and roofs: see the last table) |
| Gwen, Ben | The crash camera lost the wreck, or cut away while steering | It stays with the wreck; the crane shot only when nobody steers | out of sight 4.5 %, now 0.8 % of the time |
| Gwen | RETRY was small, "First race" was big | RETRY is the big button until gold, at most twice in a row | seen in the running game |
| Gwen | Bronze came by itself | Every site has its own bronze | clumsy runs that miss it: 28 % (wanted: a third to a half) |
| Ben | Steering help would not let go of the road | A full thumb wins in free roam | 7 of 8 places left on purpose, nothing hit |
| Ben | RESET dropped the multiplier without a word | RESET of a standing car banks the chain | tests |
| Ben | "Yours now: drive it" started a race | It takes you to free roam in the new car, points kept | seen in the running game |
| Ben | Tank wagons and the beach did not react | Wagons go over, spray and pay; something to break at most 62 m apart along the shore | tests |
| Art director | Wires and letters vanished, headlights painted a white patch, black parts turned grey, brake lights swallowed the car, a tyre came through the panel, parked cars floated | All repaired at the cause | tyre through the panel: 271 of 300 cases, now 1 |
| Rules reader | Crash Mode did not say what it had won; a level was named without its prize | One card for both on every bill and result | seen in the running game |
| Engine reader | Broken lamps stayed invisible but solid after a replay; the player's car was missing after 5.5 minutes; no permission text for saving photos | All repaired | tests; the permission was never tried on a real iPhone |

## Two fresh readers after the repairs
Two readers who had not seen the repairs being made read all of them line by line and found 14 new mistakes, 3 of them bad. All are repaired, the ones about rules and driving have a test (`tests/second-read.test.ts`):
- The task of the first free roam stayed on when the player left: no DROP IT button and no side jobs in any race after that, and a find made in a race locked free roam.
- The DRIFT button turned black instead of orange in the very moment it had to be pressed.
- "Full lock leaves the road" broke off TURN ROUND (15 of 19, now 0 of 20) and switched the help off in the dry river race (9.7 s for a stretch that takes 4.7 s, now 4.7 s).
- Smaller: RESET in the run-up of a crash, RESET while tumbling through the air, TRY AGAIN in the middle of a corner, a find chosen on the map, KEEP DRIVING after the first drive, shade under cars, left-handed shade, a photo framed by hand.

## The second look: four other fresh players on the repaired game
Ada = newcomer, Leo = racer, Mia = crash fan, Max = explorer. They gave their marks first and read the earlier report afterwards (commit 28e176b, about 810 commands).

| | Ada | Leo | Mia | Max | Average | First look |
|---|---|---|---|---|---|---|
| Controls | 7 | 7.5 | 7 | 6.5 | **7.0** | 6.8 |
| Crash satisfaction | 8 | 8 | 8.5 | 8.5 | **8.3** | 8.4 |
| Clarity | 6 | 6.5 | 7 | 7 | **6.6** | 6.8 |
| Variety | 8 | 7.5 | 8 | 8.5 | **8.0** | 8.0 |
| Looks | 8 | 8 | 8 | 8 | **8.0** | 7.9 |
| One more run | 7.5 | 7.5 | 8 | 8 | **7.8** | 7.6 |

**Honestly: the same marks as before.** The differences are smaller than the differences between two players. Of the 54 complaints of the first four players, 23 are gone, 20 are better, 6 are the same and 5 could not be tried. In their place they found others, and twelve of those are annoying ones:

| Found by | What was wrong |
|---|---|
| Ada | A wreck in the lead put the car back hundreds of yards |
| Ada, Leo | After a return the sign named the corner when the car was already in it |
| Ada | Two hints about BOOM said the opposite of each other |
| Ada | The first goal in Free Roam ended on empty ground |
| Leo | BACK TO THE RACE put the car on another road, far from the course |
| Leo | Place and gap jumped in duels |
| Leo | The sign flashed "Left now" in the middle of the countdown to another corner |
| Mia | From the second crash on, the replay began with a car that was already smashed |
| Mia | The replay camera stood behind a roof during the best explosion |
| Max | A full thumb did not leave the road towards a find; TRY AGAIN faced a house; the camera looked straight down at a wall |

## What was done about these twelve
Six helpers repaired all of them on 25 December 2026, then two readers who had not taken part read every changed line and found 13 smaller mistakes. Those are repaired too (`tests/third-read.test.ts`). **This last round was checked with robots, tests and pictures. No player has marked it.**

| What | Before | Now |
|---|---|---|
| Metres lost by a wreck in a race, 160 robot wrecks | middle 65, one in twenty over 670 | middle 17, one in twenty over 78, never over 99 |
| BACK TO THE RACE from far away, 32 tries | often a road beside the race | on the course, about 100 m before the furthest place |
| Next corner sooner than 2.6 s after a wreck | 67 of 160 | 10 of 160 |
| Jumps of the gap in duels, one duel per rival | 3, and 34 of 1,196 lists in the wrong order | none, and none of 995 |
| A countdown broken off by another corner | seen in the first race | 0 of 165 corners |
| Full thumb towards a find leaves the road | 15 of 23 | 51 of 51 |
| Replay: more than a third of the picture covered | 3.2 % of the time | 0.1 % |
| Replay after the second crash | began with a smashed car | begins with a clean one, in a race and in Crash Mode |
| Silver medal | sometimes just above bronze | at least a third more than bronze everywhere |
| TRY AGAIN in Free Roam | sometimes faced a house | a clear run-up: a robot makes 98 % of the gates and jumps from there |

**What is still open, honestly:**
- The replay shows about 75 % of the wrecks. The aim was 90 %. While something huge comes down the camera watches that, and cars are wrecked elsewhere.
- Seven seconds lost in the first race usually still mean last place (8 of 10 robot races), about 10 s behind the winner and 3 to 4 s behind the next car.
- Very rarely a return is long: 1 of 32 far returns went back 370 m.
- The target arrow in the arena still changes about ten times in half a minute, mostly because the target is out.

## What they want next (ideas for v0.4)
1. **Race night:** three to five races in a row with points, a rival who hunts you, and a duel at the end.
2. **Quick travel** to places you have already found.
3. **A slow, close camera** for the very first hit of a crash.
4. **A wall of your biggest pile-ups,** and a friend's bill to beat.
5. **More different crash plans:** today every plan is "hit, steer, blast".
