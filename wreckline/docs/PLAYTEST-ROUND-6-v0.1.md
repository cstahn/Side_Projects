# Playtest round 6, v0.1 (23 December 2026)

**Part A:** two new testers on commit ec43735 (round 5 repairs in). Crash Mode was still left out, because its show was being rebuilt in the owner's other chat.
Noor = first-timer on touch, Zed = tries to break it, touch and keyboard.

| | Noor | Zed | Average | Round 5 |
|---|---|---|---|---|
| Controls | 7 | 6.5 | **6.8** | 6.7 |
| Crash satisfaction | 8 | 7.5 | **7.8** | 7.7 |
| Clarity | 5 | 5.5 | **5.3** | 6.3 |
| Variety | 8 | 8 | **8.0** | 8.0 |
| Looks | 8 | 8 | **8.0** | 7.8 |
| One more run | 7 | 7 | **7.0** | 7.7 |

Nothing crashed, froze or trapped anybody. "On normal streets the yellow sign is excellent. It fails exactly when a beginner needs it": after a mistake the sign gave orders that fought each other (MISSED with a U-turn while facing the right way, 60 yards that became 180, a goal that changed in the middle of a turn).

| # | Finding | Fix | By |
|---|---|---|---|
| 1 | Contradicting signs after a mistake, near the finish, in any-order races | New last word on the sign (`src/modes/steady.ts`). On the way: turn orders. Off course: one compass needle straight to the goal, nothing else. MISSED is gone. The number under a name is always the straight distance. The goal of an any-order race only changes when it is clearly left behind, never twice in ten seconds | lead |
| 2 | BACK and RESET far away, or facing the same wall again | The car stands just behind the corner it missed, in the new street. 42 missed corners with a reset: TURN ROUND 0 times (before: often) | lead |
| 3 | The car brakes while BOOST is held | BOOST wins. It lets go only when the wheel is turned into the corner as well, or when a sharp corner is so near that hard braking would only just do | lead |
| 4 | Thumb at 60 % towards the corner is not understood | Half a turn of the wheel towards the corner on the sign counts as a whole one | lead |
| 5 | Straight arrow while the road bends | The straight arrow leans the way the road goes | lead |
| 6 | A running job and the old map goal fight over the sign | The job comes first, the goal returns after it | lead |
| 7 | RESTART wipes a free roam with one tap, QUIT shows no summary, new cars as a toast | A question before RESTART, a results page when leaving free roam, a card for new cars | ui, race-mode |
| 8 | Texts that are not true (races open, NOBODY AROUND, Road Boss time, HIT ANY CAR under water), pause panel cut off | Corrected one by one | ui, race-mode |
| 9 | Too much at once in the very first run | The first two runs: no side jobs, only four simple power-ups, fewer panels | race-mode, ui |
| 10 | Second race of a newcomer is an any-order race on the pier | A simple race by day in another part of the city | race-mode |
