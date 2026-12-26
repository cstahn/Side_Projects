# TOTAL LOSS CLUB: design notes v0.4, map

*What a scout found in v0.3.1 and proposed, 26 December 2026. The decisions are in `docs/PLAN-v0.4.md`; where the two differ, the plan counts.*

The tester is right about races. In every race and duel the corner shows a course map that lies north up and never turns; only the noses of the car marks turn. In all other modes a small round map does turn with the car, but it is only 94 px wide, and in Midnight Rush and arena it has no route line.

I propose one new corner map for all modes. It is heading-up and slightly tilted, with the car in the lower third, a thick route line, and all racers on it. It is drawn as plain lines on one canvas. The whole city is only 127 street lines with 611 points, so no big city picture is needed and about 6 MB is freed.

In Chromium the streets, route, racers and checkpoints cost about 0.12 ms of script and 0.8 to 0.9 ms with painting per picture. That is about the same as today's map, but it would run 60 times a second instead of 30. Nothing was measured on an iPhone.

The whole course stays for the start of a race, the pause screen, the big map and a short peek by key.

Pictures and prototype are in /tmp/claude-0/s/826104784036/scratchpad/v04/map/:
- A.png: today's race maps while turning.
- B.png: today's round map in the other modes.
- mock_race.png and mock_roam.png: the proposal on real game pictures.
- proto.js: the working maths.

### today
* WHICH MAP WHEN: src/ui/hud/hud.ts:255 decides it. In a race with `whole` = true it draws CourseMap, otherwise MiniMap. `whole` is true by default (hud.ts:68, read from localStorage 'wl.racemap' in hud.ts:86). So every race and duel starts with the course map.
* RACES AND DUELS: CourseMap (src/ui/hud/mapview.ts:90 to 160) is always north up. Circuits and any-order races show the whole course and stand completely still. Sprints and duels zoom up to 2.4 times and glide after the car (look(), mapview.ts:101), but they never turn. Size on touch is 126 x 96 units (hud.ts:178, css/hud.css:20).
* PROOF: I let the built-in driver go round corners in the finished build and took five pictures per mode. In race-glass, race-lumen and race-post the streets lie the same way in all five; only the car marks turn (A.png). In the same runs the round map turned in Rush, free roam, free roam with a goal, arena and Crash Mode cruising (B.png).
* ROUND MAP: MiniMap (mapview.ts:175) turns by the nose of the car, not by the camera or the direction of travel (mapview.ts:199). It follows quickly (rate 14 per second, about 0.07 s behind) but is drawn only 30 times a second (mapview.ts:196). The car stands at 62 % of the height. It shows 150 to 280 m from the middle to the rim, more at speed.
* ROUTE LINE: Rush has none, because there is no destination, and arena has none. Free roam with a goal and Crash Mode cruising have one (src/modes/roam.ts:91 to 100, src/modes/crash/run.ts:195). Races have one only while Route help is on, by default the first three races (src/modes/race.ts:104 and lay() at race.ts:250).
* The race route is only laid again when the way changes, so the part already driven stays blue behind the car. This shows in the last row of B.png.
* HIDDEN CHOICE: a tap on the map in a race swaps to the turning round map (hud.ts:119 and 133; TAB in ui.ts:96, pad right in ui.ts:218). One lesson says 'TAP THE MAP TO CHANGE IT' after 32 s in a race (src/ui/coach.ts:51). The tester probably missed it. Outside races a tap opens the big map and pauses (ui.ts:101).
* WHY SOMEBODY SAYS IT DOES NOT TURN: most likely they mean races, where it is simply true. My guess for the other modes: the round map is small, has no route in Rush, and its streets are only 3.6 : 1 against the ground, so the turning is easy to miss. I do not know which modes the tester played.
* RACERS: CourseMap shows all racers with place numbers and pushes overlapping ones apart (spread(), mapview.ts:129). The round map sticks far racers to the rim. It numbers them in races only (mapview.ts:207 and the rivals loop below it), does not push them apart, and at the start they lie in one heap.
* CHECKPOINTS: the course map numbers them. The round map shows plain dots without numbers, and the finish looks like any other dot.
* ARENA FAULT: the bowl is painted as water, an octagon with a shoreline (fourth row of B.png). openSea() in src/world/horizon.ts:76 takes the cut-out ground of the bowl for open sea. The arena map also gives rivals no place numbers.
* CRASH MODE: the map is there while cruising and hidden during launch and crash (css/crash.css:9).
* MEMORY: on a phone the baked city picture is 1200 x 1200 dots, 5.8 MB (900 x 900, 3.2 MB on the light step; mapview.ts:184). The course map's own baked picture is up to 0.8 MB. A sea picture of about 2 MB is made and freed at loading, and made again and kept when the big map opens.
* TIME PER PICTURE in Chromium on this computer: course map 0.10 ms script, 0.66 ms with painting. Round map 0.10 ms and 0.93 ms. With the processor slowed four times: about 0.5 and 0.24 ms script, about 3 ms with painting. Making the city picture once takes about 60 ms.
* BIG MAP: north up with pan and zoom (mapview.ts:234, src/ui/screens/map.ts). In a race it shows checkpoints as rings without numbers and rivals as arrows without places.

### design
* ONE MAP FOR ALL MODES. A new class GpsMap in a new file src/ui/hud/gps.ts replaces MiniMap, and replaces CourseMap while driving. It is a rounded plate, heading up. CourseMap stays for the overview.
* PLACE AND SIZE ON TOUCH: 126 x 116 units, corner radius 14, top left as today (mirrored for left-handed). The width is the same as today's race map, so nothing beside it moves in races. That is about 101 x 93 px on a 553 x 375 stage, 126 x 116 on 844 x 390 and 137 x 126 on 932 x 430. It ends 124 units from the top, above the horizon. Keyboard and gamepad: bottom left, 156 x 146.
* WHAT MOVES: the list of racers, the find line and the race job card go down by 20 units (11.5rem to 13.5rem, the find line 11.4 to 13.4). In free roam and Rush the texts beside the map move 32 units to the right and take the narrower rule that races use today.
* CAR: a white arrow at 50 % of the width and 70 % of the height, 19 units high, on top of everything. It is turned by the difference between nose and map, so a drift shows as a slanted arrow.
* HEADING: above 8 m/s use the direction of travel, but never more than 35 degrees away from the nose. Below 3 m/s or in reverse use the nose, and blend in between. Follow with turn += diff * (1 - exp(-dt * 9)), at most 240 degrees a second. For differences under 6 degrees use rate 4 instead of 9, so lane changes do not make the map wobble.
* SPIN, WRECK, JUMP: hold the heading while wrecked, in the air for more than 0.5 s, or turning faster than 200 degrees a second for more than 0.25 s. Then ease back with rate 3. After a reset or a jump of more than 40 m set it at once with a 0.2 s fade. For comparison: the driver in race-glass turned at 68 degrees a second at the 90th percentile and 217 at most.
* HOW FAR IT LOOKS: metres from the car to the top edge = 90 + 4.2 x speed in m/s, between 130 and 330. With a bend on the sign (view.turn), not more than its distance + 70, at least 130, so the junction comes closer as you reach it. Ease with 0.9 s, never jump. At 88 mph that is about 255 m.
* TILT: 38 degrees, done with canvas maths. For a point, X and Y are its place relative to the car, turned by the heading and multiplied by k. Then f = p / (p - Y sin t), x = cx + X f, y = cy + Y cos t f, with p = 1.9 x height. k = (Ytop p / (p cos t - Ytop sin t)) / metres ahead, where Ytop = cy - 6. Class Cam in proto.js does exactly this.
* WHY NOT CSS 3D: I tried it. It works on a stage turned by a quarter, also in Safari's engine on Linux. But there the edges were jagged and one street was cut off (wk.png), it needs a baked picture of about 4 MB, and Safari may give other parts of the display layers of their own. The canvas way was sharp and right in both engines, turned or not.
* STREETS: take the middle lines from world.graph once, simplify to 0.8 m, and join their ends at the junction centre; without that there are gaps at crossings, as proto.png shows. Keep x, z, a box and a big-road flag in one Float32Array.
* STREET DRAWING: only lines within 1.9 x the metres ahead. Two depth bands (width 0.95 and 0.74), a dark edge first, then the fill. Width 11 m, big roads 14 m. Dirt tracks dashed. Do not use four bands: that cost three times as much in Safari's engine.
* WATER: turn the sea cells once into outlines (914 short pieces in 9 loops today, fewer after simplifying) and fill the ones in reach. Leave out the loop round the arena bowl and draw the bowl as an oval floor with a light rim (BOWL in redrock-roads.ts:28).
* ROUTE: always shown in races, duels, free roam with a goal, side jobs with a target and Crash Mode cruising. It is a line in the route colour, 5.4 units wide with a dark edge of 1.3 units, along the streets to the next place. The leg after that follows in the same colour at 45 %. The part already driven turns grey. 'Route help' in the settings then means only the arrows on the road.
* NEXT TURN ON THE ROUTE: from 14 m before to 16 m after the bend a thick white arrow lies on the line, as in a phone's navigation. It takes the colour of the banner: white = news, yellow = hold now, green = booked. Hud passes the state on from Arrow. The banner itself stays as it is.
* CHECKPOINTS: the next three and the finish. Next = blue disc with number and a slow ring; the others dark with a white number; finish = chequered square. If the next one is off the map, its disc sits where the route line leaves the plate, not in the straight direction. Any-order races show all open places as diamonds without numbers; only the chosen one sticks to the edge.
* RACERS: all of them, always, as today's coloured discs with place number and nose, upright, radius 5.8 units. Outside the plate they sit on the edge in their direction, radius 5, nose pointing outward. Use today's spread(), and slide edge discs along the edge. The car directly ahead and the one behind lie on top. Wrecked ones blink slowly.
* NORTH: a dark dot of 5 units radius with an N on the edge, drawn first so racers may cover it.
* DAY AND NIGHT: the same dark plate, 86 % by day and 80 % at night. Streets #6a7484, big roads a little lighter. Do not make the streets much lighter: with #8a94a4 the route falls to 1.6 : 1 against them. Colour is never the only sign: the route is also thicker, has a dark edge and carries the arrow. All colours come from pal, so the colour-blind sets work.
* RUSH: no route, because there is no goal. The map shows streets, drops (diamond), finds, rivals and jobs. A job with a target gets a route line. ARENA: the bowl, all rivals with places, heading up, 70 m ahead fixed, no route. CRASH MODE: route to the chosen site while cruising; hidden during launch and crash as today.
* SMALL PICTURE OF THE WHOLE COURSE: yes, in three places. (1) During the intro and the countdown the corner shows today's course map, and at GO it fades into the turning map in 0.4 s. (2) The pause screen of a race gets it at about 200 x 150 units with all racers. (3) The big map opens on the whole course in a race, with numbered checkpoints and racers with places.
* TAP: opens the big map and pauses, in races too, the same everywhere. Keyboard TAB and gamepad right show the whole course in the corner for 4 seconds and then go back. M stays the big map. The lesson in coach.ts:51 becomes 'TAP THE MAP TO SEE THE WHOLE RACE'.
* SETTING under Screen: 'Corner map: TURNS WITH THE CAR / NORTH UP'. The default is turning. North up uses the same code with angle 0 and no tilt. Do not read the old 'wl.racemap', or somebody who once tapped keeps an old choice.
* SOUND AND FEEL: nothing new while driving, the banner already does that. A tap makes the normal tap sound.
* SPEED: draw in every game picture. Fall back to every second picture when budget.light is 1 or more, or gfx.detail is above 1. Draw racer and checkpoint discs once into a small sheet and copy them. Create no new objects per picture.

### work
* A1 (M) New file src/ui/hud/gps-data.ts: middle lines joined at junctions, water outlines, arena oval. Pure functions, tested without a browser. Source: world.graph, as navOf in src/rivals/nav.ts:232 does. Fall back to world.lanes if there is no graph.
* A2 (L) New file src/ui/hud/gps.ts: projection, heading filter, zoom, streets, route, turn arrow, marks, edge pins, sprite sheet. The maths can be taken from proto.js. Needs the shape of the data from A1 and of the route from B1; agree on both first.
* B1 (S) src/modes/race.ts:250 and src/core/contracts.ts:295: a new field ModeView.path = { key, line, next }. It is always filled in races, with the index of the next place and the leg after it. Leave view.route alone, because src/tasks/tasks.ts:94 and the crash driver read it. Contracts go through the lead.
* B2 (S) src/modes/lead.ts:244 and src/modes/crash/run.ts:196: fill the same field for free roam, jobs and Crash Mode.
* C1 (M) src/ui/hud/hud.ts (lines 68, 86, 119, 133, 178, 255, 329): use GpsMap, course picture until GO and for the 4 s peek, new sizes, remove `whole`, pass on the colour of the banner. src/ui/hud/arrow.ts gets one small getter for it.
* C2 (M) src/ui/css/hud.css (lines 19, 20, 35, 96, 97, 114, 142, 192): plate, list, find line, job card and texts moved. In hud.ts the numbers for marks.panel.y and jobY go up by 20.
* D1 (S) src/ui/ui.ts:96 and 218: TAB and pad right = peek. A tap in a race opens the big map.
* D2 (M) src/ui/hud/mapview.ts and src/ui/screens/map.ts: the big map in a race opens on the course bounds, with numbered checkpoints and racers with places. Take MiniMap and its baked picture out; keep mark(), filters, CourseMap and BigMap.
* D3 (S) src/ui/screens/menu.ts (class Pause, line 93): the course picture in a race.
* E1 (S) src/core/types.ts, src/core/settings.ts, src/ui/screens/settings.ts:36: the setting for the corner map, and a new line for Route help ('Arrows on the road').
* E2 (S) src/ui/coach.ts:51: new text and when the lesson counts as done. src/game.ts:129: prime() prepares the new data instead of the city picture.
* F (S) src/world/horizon.ts:76, or only in gps-data.ts: the arena bowl is not water. Doing it only in the map data is safer, because horizon also builds the real water.
* AT THE SAME TIME: A1, B1 with B2, D2 with D3, and E1 can be built by different people. A2 can start with made-up data. C1, C2 and D1 belong to one person and come last, because hud.ts, hud.css and ui.ts are also touched by the controls work.
* ORDER WITH THE CONTROLS JOB: if the touch buttons, the rule for holding a turn or the banner states change there, agree who owns hud.ts, coach.ts and arrow.ts that day.

### tests
* WILL PROBABLY NEED CHANGES: tests/ui-layout.test.ts. It checks that nothing overlaps .h-map, .stand and .race on many sizes, and that the display covers less than 12 % of the picture.
* COVER, measured with a plate of 126 x 124 units. 844 x 390: goal 9.1 to 11.7 %, race 10.4 to 11.4 %, Rush 6.7 to 9.2 %. 667 x 375: goal 9.4 to 12.1 % (over the limit), race 10.7 to 11.6 %, Rush 7.0 to 9.6 %. That is why I propose 116 units of height: by calculation about 11.8 % in the worst case, so there is little room left. I did not measure 116 itself.
* CHECK AGAIN: tests/ui-turned.test.ts (page turned by a quarter), tests/ui-buttons.test.ts (touch sizes, pause and big map), tools/check-systems.mjs (map screen opens), tools/play.mjs (its help text for TAB), and the workbench src/ui/dev/fake.ts (needs view.path).
* SHOULD STAY GREEN: tests that read view.route (crash-all, crash-menu, race-playtest, race-playtest2), because that field stays as it is.
* NEW, WITHOUT A BROWSER, map data: every street end that meets a junction is joined; every road of the city is in the data; no water in the arena bowl; under 1,500 points in all.
* NEW, projection: the car is always at 50 % / 70 %; a point straight ahead at the chosen distance lies at the top edge; no result is infinite or NaN for points behind the car.
* NEW, heading: a 90 degree corner driven in 1.3 s ends within 3 degrees of the road 0.4 s after the corner, never overshoots by more than 5 degrees, and a full spin does not turn the map round.
* NEW, racers: for 7 rivals anywhere in the city all seven marks lie inside the plate. Those outside sit on the edge in the right direction and no number is covered.
* NEW, route: on every race the next checkpoint's disc lies on the route line or where that line leaves the plate. The route is there with Route help switched off.
* NEW, IN THE BROWSER: drive a corner in each mode and compare the angle of the map with that of the car. Also with the page turned by a quarter and left-handed. My script probe.mjs can be the start for this.
* NEW, SPEED: 300 pictures on a full map, script time under 0.3 ms on this computer and nothing left for the garbage collector. Add the map's milliseconds to the panel behind the version number, so the next iPhone test brings a real number.

### cost
* MEMORY SAVED: the baked city picture goes, 5.8 MB (3.2 MB on the light step).
* MEMORY ADDED: one canvas of 252 x 232 dots at double sharpness is 0.23 MB, street and water data about 20 KB, the sheet of discs about 0.05 MB. All together it is about 5.5 MB less than today. The course picture (up to 0.8 MB, a little more on the pause screen) stays.
* LOADING: about 60 ms for the city picture on this computer goes. The new data should take a few milliseconds; not measured.
* HOW MUCH THERE IS TO DRAW: 127 street lines with 611 points for the whole city. Within 380 m of the car in downtown 44 lines with 164 points, 237 after joining the crossings.
* TIME IN CHROMIUM (software painting, one busy computer): new map with streets, route, racers and checkpoints, 0.12 ms script and 0.77 ms with painting; 0.92 ms at triple sharpness with joined crossings. Without water, drops or finds. With the processor slowed four times: 0.41 ms script, 3.2 ms with painting. Today's round map: 0.10 and 0.93 ms, slowed 0.24 and 3.05 ms.
* TIME IN SAFARI'S ENGINE ON LINUX (software painting, not like an iPhone): script 0.17 ms. With painting: streets 2.1 ms with two depth bands (7.0 with four), route 2.2 ms, all marks 3.6 ms, eight ready-made discs only 0.7 ms. So about 5 ms, about the same as a flat map made from a picture (4.9 ms).
* THE BUDGET of 1 ms a picture: the script part should fit easily. Whether the painting fits on an iPhone is not known, because its graphics chip works differently from this computer. That is why there is a step down to 30 pictures a second.
* TWICE AS MANY PICTURES: 60 a second instead of 30, so the total per second is roughly double today's even though one picture costs the same.
* 3D PICTURE: no draw calls, no triangles, no physics. Fill: a plate of about 15,000 points, about 4 % of the screen, laid over the game picture by the browser as today.

### risks
* Nobody has run any of this on an iPhone. The time to paint there is the main unknown.
* A map that turns can make some people dizzy, and some prefer north up. The setting covers that, and the filter keeps small weaving out.
* The owner asked for a race map with all racers. On the turning map far racers are only at the edge, so the overall picture of the race gets weaker. Start picture, pause, big map and the list with gaps have to make up for it.
* The map covers more of the picture than today in free roam and Rush (about 2.5 points of a hundred). The tester did not ask for a bigger map.
* In free roam the texts beside the map get less room, tightest on the smallest stage (553 px). The layout tests will show whether sentences have to go under the map.
* A tap in a race now pauses the game. A slip of the finger costs rhythm. The map is far from both thumbs, so I think it is rare.
* Always showing the route in races takes away a little of 'find your own way'. The banner already tells every turn, so I see little loss.
* When the way is planned again, for example after a missed turn, the line jumps. Fade the new line in over 0.2 s.
* Roads above each other (ring road, bridges) are drawn flat. The route line on top keeps it readable.
* Contrast between route and street is weakest in the blue-yellow set: 1.7 : 1 today. The dark edge and the width have to carry it; look at it with simulated colour blindness.
* The street data uses world.graph. I saw that navOf depends on it in the real game, but I did not check every test world and workbench; the fallback from lanes is for those.

### questions
* Should the turning map be the default in all races and duels? Recommendation: yes, that is what the tester asked for. The whole course stays for the start, the pause, the big map and the 4 second peek.
* Tilted or flat? Recommendation: tilted by 38 degrees. It costs about the same, looks further ahead on the same area and looks like navigation. If the iPhone test shows trouble, the angle is one number.
* Should the route line always be on the map in races, also with Route help off? Recommendation: yes. Route help then means only the arrows on the road.
* What should a tap on the map do in a race? Recommendation: open the big map and pause, as everywhere else. The alternative is a 4 second look at the whole course without pausing.
* Is 126 x 116 units the right size? Recommendation: yes. Bigger breaks the 12 % rule on small phones; smaller loses the numbers of the racers.
* 60 or 30 pictures a second? Recommendation: 60, with 30 on light steps, because at 70 degrees a second 30 looks jerky.
* Should the turn arrow on the route take the banner's yellow and green? Recommendation: yes, if the controls job keeps those states. Otherwise plain white.
* Should there be a goal line in Midnight Rush, for example to the next big drop? Recommendation: not in this step. It changes the mode, not the map.
* Who owns hud.ts, hud.css and coach.ts while controls and map are built? Recommendation: the controls person first, then the map person joins the finished GpsMap in.