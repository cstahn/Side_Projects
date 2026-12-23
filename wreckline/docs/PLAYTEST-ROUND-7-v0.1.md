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
