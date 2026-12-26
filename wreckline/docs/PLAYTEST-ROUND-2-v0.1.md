# WRECKLINE: Playtest round 2, v0.1

Four new testers who knew nothing about round 1. All reports are in.

| Category | Round 1 average | First-timer | Bug hunter | Explorer | Score chaser | Round 2 average |
|---|---|---|---|---|---|---|
| Controls | 5.0 | 5 | 6 | 6 | 6 | **5.8** |
| Crash satisfaction | 8.1 | 8 | 8 | 8 | 8 | **8.0** |
| Clarity | 5.0 | 6 | 5 | 5 | 5 | **5.3** |
| Variety | 7.6 | 8 | 8 | 7 | 8 | **7.8** |
| Looks | 7.0 | 8 | 7 | 7 | 8 | **7.5** |
| One more run | 6.8 | 7 | 7 | 6 | 7 | **6.8** |

## What must change (owner)
**Lead: steering, camera, picture**
1. L1 Corners: plain steering turns too little, DRIFT too much. New "steering help" (on by default): more bite at town speed, slows by itself at full lock, the drift settles along the new street, the car straightens along the road when you let go.
2. L2 See through trees, trucks, walls and debris between camera and car.
3. L3 Fireballs show pale square edges.
4. L4 The sea is a flat dark sheet with a hard blue wedge; no fire on water.
5. L5 Garage: the car changes colour when you look at another one; a fire burns behind the showroom car.

**race-mode**
6. RA1 BOOST burns on after letting go (2 s after a 0.15 s tap). Hold = burn, let go = stop, the rest stays in the bar. BRAKE stops it at once.
7. RA2 RESET is faster than driving: it gave places, distance and 70 mph. It must cost a little: back on the road where you left it (never further along), rolling at about 40 mph.
8. RA3 The sea is a free lift: sinking moved the tester from 7th to 1st. Back to where the road was left.
9. RA4 Scramble: the arrow changed target three times in ten seconds. It stays until reached, or until another place has been clearly closer for 3 s; no TURN AROUND in a scramble while another open place lies ahead.
10. RA5 Arena: 0 points after half a minute, enemies out of sight, the car leaves the bowl or hangs on the rim. Keep everybody in (rim guides back), help after 2 s stuck, rivals come to the player early, the marker stays on the nearest enemy.
11. RA6 Midnight Rush goes on after 0:00 without a word. Say LAST CHAIN and end when it is banked or lost (at most 6 s).
12. RA7 Free Roam from the menu starts with the old score. From the menu it starts at 0; only coming back from an event keeps it.

**crash-mode**
13. CR1 BLOCKER: after one crash run, DRIVE THERE starts the old site instead of the chosen one (5 of 5 on touch).
14. CR2 RESET during a crash throws a $33M run away. It must end the run with the bill, like DONE.
15. CR3 DRIVE THERE from the menu starts 660 yards away, facing the wrong way. Start facing the route; JUMP THERE is offered for every site from the beginning.
16. CR4 A wreck in water burns. Splash and hiss instead.

**ui**
17. UI1 The 3D arrow is unreadable when the target is beside or behind. Make it a flat, bold arrow seen from above that turns like a compass, one clear tip, never covered by its label.
18. UI2 First hints: smash, then BANK, then boost. The pink diamond waits until the first DROP IT.
19. UI3 Warnings name the threat and the sender: "NANA: TORNADO. TURN SHARPLY".
20. UI4 "PRESS LIGHTS" but no button says LIGHTS. Touch texts say "TAP CRASH" / "TAP RACE" like the orange button; a word under the lights icon.
21. UI5 "5 MORE" of what? "5 MORE CARS". DONE must not appear where BOOM was a moment ago.
22. UI6 Crash bill: add MENU and NEXT CRASH.
23. UI7 The held steering pad covers the ranking list.
24. UI8 The arrow label prints through the event title at GO; boost bar runs into three-digit speeds; "60 YD" sits on the objective.
25. UI9 Best time slower than the time just driven (rounding). Map filters empty the small map in the crash list. A dark backing behind the top row of the main menu. Long race texts touch the stars. With a mouse the first click only selects.

## From the explorer and the score chaser (added later)
**Lead**
- L6 ENTER is printed on START, RACE and CRASH prompts but banks the chain instead. ENTER = confirm.
- L7 HIT ANY CAR TO SAVE IT did not save the chain although the wreck slid into a car. Any touch counts.
- L8 Set pieces you fired are often not seen (Dam Gate, The Last Scoop). A clear look at them.

**race-mode**
- RA8 Winning has no finish moment. At the line: big 1ST (or your place), slow motion, crowd noise, the beaten rival says something; then the results.
- RA9 Gaps swing too much (17.1 to 10.9 s in one second). Catch-up must stay believable: rivals change pace, gaps never jump, and the shown gap is smoothed.
- RA10 TURN AROUND in free roam: never while a side job runs, and only for a goal the player set. While a job runs the arrow points to the job.
- RA11 The offer H CHALLENGE THEM vanishes too fast and pressing H did nothing. Keep it up at least 3 s, accept with a clear answer.
- RA12 A wreck in free roam puts you back near the same spot, facing the same way, not in a tunnel far off.
- RA13 A race started from free roam needs BACK TO ROAM in pause and result, and the city stays as you left it.
- RA2 (more detail) Manual RESET is a free repair that keeps the chain. It now fumbles the chain (half is banked) and does not repair.
- RA14 Show the distance left along the route, not as the crow flies: it went up while the tester drove correctly. Put it in the view for ui.

**ui**
- UI10 Name every gain: a short word beside each number (NEAR MISS +504), and NEW when it raises the multiplier.
- UI11 Results: how far short of your best (77,847 SHORT OF YOUR BEST) next to RETRY.
- UI12 Crash list: first click selects, for mouse too. JUMP THERE is the big button, DRIVE THERE the small one.
- UI13 PRESS LIGHTS becomes the key or button really shown (ENTER, TAP CRASH).
- UI14 The chosen crash pillar carries its name; others are dimmed. Objective text names the site.
- UI15 Long names fit the DROP IT button (QUARRY CHIMNE).

**crash-mode**
- CR5 Following the plan pays under 4 % of the bill. Each step should raise the multiplier.
- CR6 DONE and DETONATE swap in the same corner; ENTER always ends the run, X always detonates.

**map-ring**
- M5 The ground between districts is dark and empty: cross-country tracks with lamps, ramps, wrecks and finds.
- M6 Backs of ring billboards are plain black boards.
- M7 The sea shows flat, bright blue, hard-edged slabs near the beach (foam strips). Soft edge, moving foam, shallow colour.
- M8 Docks: the car gets stuck among crane legs and containers near Mind the Forks.
