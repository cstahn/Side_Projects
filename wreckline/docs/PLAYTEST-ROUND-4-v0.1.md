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
