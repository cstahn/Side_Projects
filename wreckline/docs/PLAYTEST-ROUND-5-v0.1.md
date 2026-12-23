# Playtest round 5, v0.1 (23 December 2026)

Three new testers on commit d4b56ac: races a beginner can drive, one plan for the signs, breakable shop windows, new sound (testers cannot hear). Crash Mode was left out, because the owner's other chat is rebuilding its show.
Tess = first-timer on touch, Kojo = score chaser on keyboard, Lena = explorer on touch.

| | Tess | Kojo | Lena | Average | Round 4 | Round 3 | Round 2 | Round 1 |
|---|---|---|---|---|---|---|---|---|
| Controls | 6.5 | 6.5 | 7 | **6.7** | 6.3 | 5.9 | 5.8 | 5.0 |
| Crash satisfaction | 7.5 | 7.5 | 8 | **7.7** (without Crash Mode) | 8.1 | 8.4 | 8.0 | 8.1 |
| Clarity | 6 | 7 | 6 | **6.3** | 5.9 | 5.8 | 5.3 | 5.0 |
| Variety | 8 | 7.5 | 8.5 | **8.0** | 7.8 | 8.0 | 7.8 | 7.6 |
| Looks | 8 | 8.5 | 7 | **7.8** | 8.1 | 7.8 | 7.5 | 7.0 |
| One more run | 7.5 | 7.5 | 8 | **7.7** | 7.4 | 7.4 | 6.8 | 6.8 |

No blocker. "The road sign at the top is the best thing on screen." "I was having fun within ten seconds without reading anything." What they still disliked, and the fix:

| # | Finding (testers) | Fix | By |
|---|---|---|---|
| 1 | Off the road the sign gives orders that contradict each other, 1st became 7th (2) | One arrow to one point of the way, no turn orders, BACK TO THE RACE within 1.5 s | race-mode |
| 2 | Turn announced too late, then TURN ROUND (2), corner warning too late at boost speed (1) | Orders reach 330 m, BRAKE and NOW come earlier the faster you go | race-mode, ui |
| 3 | LEFT 100 YD, turned at once, drove into the shop (1) | The wheel may be held over up to 95 m too early: 94 of 96 corners. Quiet sign until it is time | lead done, ui |
| 4 | Turning round is slow (2) | A bootleg turn: 1 second, from any speed, in its own lane (107 of 120 streets, the rest a little later) | lead, done |
| 5 | Pinned against a low wall, a cliff, a lorry (1) | The car backs off and swings to the open side by itself: rolling again after 1.0 s (median). A pushed lorry gives way, with boost it goes up | lead, done |
| 6 | The big drop falls where nobody sees it, or on nobody (3) | The pink sign only shows a piece that stands in plain sight ahead and far enough away. It falls towards the most cars and pays double | lead, done |
| 7 | RESET paid better than a wreck (1), took half the points (1) | RESET costs what a wreck costs: the multiplier, never the points | lead, done |
| 8 | Paper Round, the second race: places jump, rivals too fast (1) | Fewer places, slower rivals, stable ranking, 2 OF 6 in the list | race-mode, ui |
| 9 | Tornado hit in spite of the sharp turn (1); wrecking ball and tow trucks ate 20 s of Midnight Rush (1) | Doing what the warning says works; no holding jobs in Rush; the ball costs no speed | race-mode |
| 10 | Buttons lie on texts at the right side (3) | One clear column, checked by a test | ui |
| 11 | Torn ground on the hill, zigzag road edges, black trees and board backs, empty sea at the docks (2) | Repairs in the ground, fading trees, underwater scene everywhere | city helper |
| 12 | Races do not say what a wreck costs (1), arena does not explain its points (2) | Same words as in Midnight Rush; reasons beside the score | ui |
