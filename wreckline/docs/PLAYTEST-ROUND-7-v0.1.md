# Playtest round 7, v0.1 (23 December 2026)

**Part A:** four new players on commit 7c1ecce, with Crash Mode in it again. Organised in the owner's other chat. They only saw the running game: a newcomer on touch, a fan of crash games, a street racer, and one who tries to break things.

| | Newcomer | Crash fan | Racer | Breaker | Average | Round 6a |
|---|---|---|---|---|---|---|
| Controls | 7 | 6.5 | 8 | 7.5 | **7.3** | 6.8 |
| Crash satisfaction | 8 | 8.5 | 9 | 8.5 | **8.5** | 7.8 |
| Clarity | 6 | 6.5 | 7 | 7.5 | **6.8** | 5.3 |
| Variety | 8 | 8.5 | 8 | 8.5 | **8.3** | 8.0 |
| Looks | 8 | 8 | 8.5 | 8 | **8.1** | 8.0 |
| One more run | 7 | 8 | 8 | 8 | **7.8** | 7.0 |

No blocker. 3,200 random actions without an error. "At day it looks like a finished commercial game." "Close to the crash mode of the big ones, and funny on top."

What they found, and what was done the same evening:

| # | Finding | Fix | By |
|---|---|---|---|
| 1 | First race: miss a corner, drive on, and BACK TO THE RACE hardly helps (751 m to go became 690) | A missed corner now counts from any distance: the button leads right behind it. 39 missed corners, then 6 to 22 s the wrong way: on average 33 m *less* to go than at the corner. The button also appears when driving on costs more than 130 m | lead |
| 2 | A side job ends with TOO FAR AWAY while you follow its own sign | Measured by road: whoever gets nearer by road is on the way | lead |
| 3 | Four tall cars hide their own lane and the oncoming traffic | The camera rides higher for every car according to its roof; the ice cream on the roof of LAST SUPPER is see-through while driving. A test looks over the roof of all fourteen | lead |
| 4 | Duels last 17 to 30 seconds, always at midnight | 60 to 100 seconds, one of the three against every rival in the afternoon. Found on the way: after a win the menu offered the old duel again. Now the next one is new and longer | lead |
| 5 | The car drives on when Control Centre or a call covers the game | The game pauses when it loses the focus, also from the iPhone side | lead |
| 6 | FIRST PLACE while the counter says 2ND, a bomb warning after the bang | News older than 1.3 seconds is not said any more | lead |
| 7 | Last place shows a bigger number than second place | In a race the place is the big number, points are a row below; the event card shows place and best time | lead |
| 8 | After the first run nothing points to the first race | Big button FIRST RACE | lead |
| 9 | Needle into the houses for 1.7 s before TURN ROUND | A needle always points at the place itself | lead |
| 10 | RESET tapped with a healthy car says nothing | The button says HOLD | lead |
| 11 | Wrong hints in the arena and during jobs, wrong button at a start line, BACK TO THE RACE over the trick points | Corrected one by one | lead |
| 12 | Crash Mode: the target arrow jumps while you follow it, HURRY and the marker name different targets, two cut-aways are covered, prices over the BOOM button, screens of 951x669 and 568x320 | Pull request from the owner's other chat | other chat |
| 13 | 11 of 48 drawing programs were refused behind the loading bar and built during play | Warm-up repaired | other chat |

**Part B:** two more first-timers on touch, on the lead's repairs of part A (commit 548d5e2). Ida = races and a duel, Tom = free roam, jobs, garage, arena.

| | Ida | Tom | Average |
|---|---|---|---|
| Controls | 6 | 6 | **6.0** |
| Crash satisfaction | 8 | 8 | **8.0** |
| Clarity | 5 | 5 | **5.0** |
| Variety | 7 | 8 | **7.5** |
| Looks | 8 | 8 | **8.0** |
| One more run | 7 | 7 | **7.0** |

No blocker, but the most useful reports so far: "A full hold at the right moment feels great, too early or too soft punishes you. Nothing shows when holding is safe." Tom's game was restarted in the middle and already had the new sign: "Holding through yellow into green worked."

| # | Finding | Fix |
|---|---|---|
| 1 | Nobody knows from when on holding the thumb counts | **The sign says it.** Dark = news. **Yellow = hold that way now, it counts.** Green = understood, the thumb may go, the car takes the corner. It turns yellow much earlier than orders used to count: 200 yards at 140 mph. Early full hold, 80 to 150 m before the corner: 93 of 96 corners; let go at green: 80 of 96 |
| 2 | Half a thumb does nothing at the sign | Less than half of the thumb's way is enough |
| 3 | Holding early where the road still bends leads into the shops | While it waits the car follows the road and only moves one lane over |
| 4 | RESET near the place of a job throws you onto the motorway | One more try from three seconds back on your own way in |
| 5 | Chasing a rival, the sign spins | Somebody who drives away is no address: a needle and the distance, no turn orders. The goal stays until you race them |
| 6 | "Hit nothing" and still JOB DONE; "Bank it or lose it" and still banked; 6TH for a race never finished; NEXT RACE is the one just driven; 4TH NOW while 5TH | All say what is true. A race not finished says TOO LATE and saves no place |
| 7 | Offers for things far behind you, four different duels in 24 seconds | Offers go when you have driven past; twelve quiet seconds after a duel nobody took |
| 8 | Camera turns to a falling crane at 150 mph; looks straight down at walls and slopes; own burning engine hides the road | At speed the road ahead comes first; never steeper than 40 degrees while driving; small flames on your own car |
| 9 | Seven seconds pinned at a fallen crane without a button | BACK TO THE RACE after 2.6 seconds on the same few metres |
| 10 | BACK TO THE RACE from 5th to 1st | Nobody overtakes by pressing a button: then it is a slow start |
| 11 | Power-ups never say what they do; sharp-turn arrow is a blob; moon covers a checkpoint; a landmark gives nothing; first corner of a duel too soon; RETRY hidden after a lost duel | Corrected one by one |

**Part C:** one more first-timer on touch with the new sign (commit 348ec05). Lena drove about 80 % by thumb: three races (1st, 3rd, 2nd), a duel won, a job, a rival race won.

| Controls | Crash satisfaction | Clarity | Variety | Looks | One more run |
|---|---|---|---|---|---|
| 6 | 8 | 6 | 8 | 8 | 7 |

"The yellow and green sign, the map and the job card are excellent. One more run if green always held, U-turns said so, and LIGHTS challenged the rival I picked."

| # | Finding | Fix |
|---|---|---|
| 1 | Green breaks its promise when DRIFT is held as well | A robot that holds the thumb and DRIFT from yellow on: 55 % of the corners before, 87 % now. The drift comes when the corner does. While it waits the car keeps to the planned way and its own side of the road, whatever crosses it |
| 2 | (found while measuring) holding from yellow on ran into the corner house in 1 of 10 corners | Four races, three drivers each: 100 % with the thumb held, 100 % when let go at green (without corners in which somebody was rammed) |
| 3 | NOW while the car still drives straight on | LEFT IN 40 YD until it turns, NOW when it turns |
| 4 | A U-turn called LEFT | SHARP LEFT, with a clearer arrow |
| 5 | Green for a corner that is not the one on the sign | Only for that very corner |
| 6 | The rival chosen on the map stands 20 yards away and LIGHTS is gone, or somebody else accepts | Beside the one you are after, LIGHTS means that one, before any ring or other racer |
| 7 | BACK TO THE RACE still wins places | You come back right behind the one ahead of you |
| 8 | The button shows while the car follows a green sign, and right before the finish | Not any more |
| 9 | ROUTE CHANGED: what does that mean? | ROAD BLOCKED, the sign knows another way |

**Part D, the final testers:** three fresh players on commit 70d1c31, everything joined together. Rosa = newcomer, Marek = grew up with midnight street racing, June = crash fan who likes to explore. All on touch.

| | Rosa | Marek | June | Average | First round |
|---|---|---|---|---|---|
| Controls | 6 | 6 | 7 | **6.3** | 5.0 |
| Crash satisfaction | 9 | 9 | 8 | **8.7** | 8.1 |
| Clarity | 6 | 6 | 6 | **6.0** | 5.0 |
| Variety | 8 | 9 | 8 | **8.3** | 7.6 |
| Looks | 8 | 8 | 8 | **8.0** | 7.0 |
| One more run | 8 | 8 | 7 | **7.7** | 6.8 |

No blocker. "Crash mode is the reason I'd keep this on my phone." "Wet neon night is the fantasy." "Rivals are worth beating: Dex and I swapped the lead a tenth apart."

| # | Finding | Fix |
|---|---|---|
| 1 | BOOST does nothing for a second after a drift (three testers, four times) | It was switched off for the whole slide. Now BOOST fires the car out of the slide at once, even while DRIFT is still held |
| 2 | DROP IT: pressed five times, seen once; "it happens behind you" | The pink sign only offers what is far enough ahead to fall before you get there (two seconds of driving at least) |
| 3 | Waiting for a corner, the car swings over to the other pavement; brakes for ages | It moves over gently, six metres a second at most, and brakes later |
| 4 | With steering help off, NOW comes a second early | Whoever steers alone gets NOW at the moment to turn |
| 5 | Put back against the race | Inside the ring of a checkpoint the car now faces the way to the next one |
| 6 | Chasing a rival: the arrow points through buildings | Along the streets as long as the rival is out of sight, straight at them when you can see them |
| 7 | A job taken right on top of a crossing says RIGHT NOW | Too late for an order: none is given |
| 8 | Ten yards from the crash site and not there yet | The site you are driving to counts from 22 m on |
| 9 | Garage: looked at PICO, pressed back, still in RIVET; no word that three duels win a car | The car you leave with is the one you looked at; the duels are on the card |
| 10 | "46.7 s off your best time" compares two different duels | No best time for duels |

**Still open, said by these testers and not changed:** the arena bank catches the car of somebody who boosts into it; starts are easy to win with one boost; no cue how close is close enough for BOOM; circuits have many left turns.
