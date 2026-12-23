# Playtest round 4, v0.1 (23 December 2026)

**Part A:** two new testers on the version with all round 3 fixes, before the daylight merge. Guest4 = first-timer on touch, Ace4 = score chaser on keyboard.

| | Guest4 | Ace4 | Round 3, same kind of tester |
|---|---|---|---|
| Controls | 6 | 7 | 5 / 6 |
| Crash satisfaction | 8 | 9 | 9 / 8.5 |
| Clarity | 5 | 7 | 6 / 6 |
| Variety | 8 | 8 | 8 / 8 |
| Looks | 8 | 8 | 8 / 8 |
| One more run | 7 | 8 | 7.5 / 7.5 |

The score modes and Crash Mode are there. **Races for a first-timer are what is left:** the sign did not say when to turn, turning too early hit the building on the inside, and the race screen shows too much.

| # | Finding | Fix | By |
|---|---|---|---|
| 1 | Full lock as soon as the sign says LEFT drives into the inside building | The car waits on its street and turns in when the arc fits: 92 of 96 corners when the thumb comes 20 to 60 m too early, 95 of 96 on time | lead, done |
| 2 | "150 YD THEN LEFT" stood still through two crossings | The sign becomes a satnav: distance to the turn, then TURN NOW | race-mode, ui |
| 3 | A corner cut by 20 yards missed the checkpoint | Wider gates, MISSED at once | race-mode |
| 4 | More than 20 readouts in a race | Simple race display as standard | ui |
| 5 | Winning paid less than 4th | Place rules scrap, best is the time | race-mode, ui |
| 6 | No visible 3, 2, 1, GO | Big countdown | ui, race-mode |
| 7 | HIT ANY CAR did not work when leaning on the truck, wreck too weak to reach a car | Leaning counts after 0.6 s, a steered wreck slides to a car close by, the nearest one is marked | lead done, marker ui |
| 8 | Car lay on its side against rock for 22 s | Lifted off after 1.4 s, with a word | lead, done |
| 9 | Bonnet upright in front of the road; finish picture full of car door | Bonnet stays low and flies off; finish shows the car from its best side | lead, done |
| 10 | Unnamed hits, warnings after the flag, hint order, garage click, labels over rewards, wording, upgrade numbers | see the two helpers' lists | race-mode, ui |

**Part B:** four new testers on the joined game (daylight, crash show, new race sign, fourteen vehicles), commit 7c79bd1. Mia = first-timer on touch, Rex = score chaser on keyboard, Ivy = explorer on keyboard, Bash = tries to break it, touch and keyboard.

| | Mia | Rex | Ivy | Bash | Average | Round 3 | Round 2 | Round 1 |
|---|---|---|---|---|---|---|---|---|
| Controls | 6.5 | 6 | 6 | 6.5 | **6.3** | 5.9 | 5.8 | 5.0 |
| Crash satisfaction | 8.5 | 8 | 8 | 8 | **8.1** | 8.4 | 8.0 | 8.1 |
| Clarity | 6.5 | 6 | 5 | 6 | **5.9** | 5.8 | 5.3 | 5.0 |
| Variety | 8 | 7 | 8 | 8 | **7.8** | 8.0 | 7.8 | 7.6 |
| Looks | 8.5 | 8 | 8 | 8 | **8.1** | 7.8 | 7.5 | 7.0 |
| One more run | 8 | 7 | 7 | 7.5 | **7.4** | 7.4 | 6.8 | 6.8 |

The first-timer won a race. No blocker, no freeze. What holds controls and clarity down, and what is done about it:

| Finding (testers) | Fix | By |
|---|---|---|
| LEFT NOW is lit for a whole straight (all 4) | Three steps: distance, BRAKE, NOW only at the corner | ui |
| Turning round is slow and clumsy (3) | Hold the wheel over while the arrow points back: brakes and spins in 2 s, 75 of 80 streets | lead, done |
| Sign says TURN ROUND while map and pin point ahead (1) | One plan for sign, map line and pin | race-mode |
| RESET faces the wrong way or stays in a dead alley (2) | Nose instead of speed, always onto the route | race-mode |
| Drifting at 150 mph runs into the wall (1) | Corner help up to 190 mph: 63 of 64 corners at 100 to 150 mph | lead, done |
| Slides on its roof for up to 13 s (2) | Back on its wheels after 1.1 s, no reset | lead, done |
| Pavement after a corner (1) | Hands off now also steers back into the lane | lead, done |
| Side jobs start unasked and end as JOB MISSED (1) | Jobs by offer in free roam | race-mode, ui |
| Crash plan ticks by itself, the bill grows while waiting, a missed target is a dead run (3) | Sent to the owner's other chat, which builds the crash show | other chat |
| Sea missing on the maps, labels over each other, garage changes the car by browsing, small things | lists of the two helpers | ui, race-mode |
| Pier railing, black slab on the hill, bare paving downtown | city touch-ups | city helper |
