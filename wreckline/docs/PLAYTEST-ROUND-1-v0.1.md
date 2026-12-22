# WRECKLINE: Playtest round 1, v0.1

Four fresh testers who only saw the screen. All four reports are in (first-timer on touch, explorer and score chaser on keyboard, bug hunter on both).

| Category | First-timer | Explorer | Score chaser | Bug hunter | Average |
|---|---|---|---|---|---|
| Controls | 4 | 6 | 5 | 5 | 5.0 |
| Crash satisfaction | 8.5 | 8 | 8 | 8 | 8.1 |
| Clarity | 5 | 5 | 5 | 5 | 5.0 |
| Variety | 7.5 | 7 | 8 | 8 | 7.6 |
| Looks | 7 | 7 | 7 | 7 | 7.0 |
| One more run | 7 | 7 | 7 | 6 | 6.8 |

## What must change (owner)
**Racing and rules (race-mode)**
1. R1 The arrow lies when the checkpoint is behind you, and nothing says WRONG WAY. Set `race.wrongWay`.
2. R2 One missed corner in the first race = last by 38 s. Rivals must wait for a beginner: strong catch-up in the first three races, softer later.
3. R3 Reset in a race put the car on a road leading AWAY from the checkpoint. It must stand on the way to the next checkpoint, facing it.
4. R4 Scramble: place jumped 5th to 1st with nobody passed, and a wreck was "FIRST PLACE". Rank by places visited first, then by road distance, and only announce a change that lasts 2 s.
5. R5 The race clock ran backwards (1:13, then 0:59). Race time always counts up; the closing countdown goes to `race.finishIn`.
6. R6 H near a rival threw the player out of free roam into Midnight Rush. H near a rival challenges or says TOO FAR. Another mode never starts without a clear press on its own start line or a START button.
7. R7 Free roam loses its score after a crash, duel or race. One roam session: score, place and goal are kept and given back.
8. R8 A chosen destination: `modes.setGoal()` (see contracts.ts). Arrow, route on the map, arrival message.
9. R9 First seconds of a race show wrong names (KID STATIC twice, buggy tagged 1 MOOSE).
10. R10 The Bowl: the player's car starts on top of a crate and barrels.
11. R11 The boost bar is nearly empty at GO and nobody says why.
12. R12 Domino job: after a wreck the count goes back to 0 and the car faces away.

**Crash Mode (crash-mode)**
13. C1 In free roam a site started by itself and wiped the score. Ask with START, always.
14. C2 Step "into the tanker" stays open after the tanker has exploded. Tick it for any cause.
15. C3 The guide arrow changes its target by itself. Keep one target until arrival or the player picks another.
16. C4 The wreck often sits against a wall or truck and the picture shows only a sign. Camera must find a clear view; a wreck must keep moving longer.

**Interface (ui)**
17. U1 No brake on the default touch layout. Visible BRAKE button, and a hint before the first sharp corner.
18. U2 Arrow: turns red and points back, big TURN AROUND, with `race.wrongWay`.
19. U3 Three different scores at once (SCORE 0, list 426, pause 33,839). One number, the same everywhere.
20. U4 QUIT needs two taps (2 of 4 times).
21. U5 Map: DRIVE THERE button on every pin, own arrow on top and larger, zoom centred on the player, card not over roads.
22. U6 Race list: a half-visible card slides away or runs to the last entry. Tap = select and centre, then a visible START button.
23. U7 Standings skip second place. Show all, or dots.
24. U8 Two trick names print over each other; distance text sits on road signs.
25. U9 The red bar beside the chain box is not explained. Icon plus one word.
26. U10 Reset icon has no word. Pink diamonds, green ring and lights button need one short hint each, once.

**Map (map-ring)**
27. M1 Signs for Candy Coast contradict the map at Meridian Avenue and twice on the ring; the exit is behind a barrier.
28. M2 Reservoir Hill and the land behind the blocks are black and empty. A reason to climb: view point, big jump, lit path, finds.

**Lead**
29. L1 Headlight beams from other cars wash out the road at race starts and in fog.
30. L2 White and pink full-screen flash hides the road while the player still drives.
31. L3 Camera inside scenery or under the ground: black pictures.
32. L4 Turning round on a street is slow and clumsy.
33. L5 Ground off the road is nearly black.
34. L6 On touch, corners at 120 mph are impossible: ease the gas at full lock.

## From the score chaser (added later)
**race-mode**
- R13 One wreck costs five places, because the pack sits within a second. Rejoin fast and rolling at the speed of the pack, on the route, ghosted for a moment, and rivals behind hold back a little: a wreck costs one or two places.
- R14 The arrow points through buildings. It must point along the next drivable street: fill `view.aim` (contract), the checkpoint itself stays in `view.next`.
- R15 Last place still pays two stars. In a race the place decides: 3 stars only for a win, 2 for the podium, last place at most 1.
- R16 The crane at the start of Midnight Rush is worth the whole first star. Make it a good opener, not the score.
- R17 Gaps jump and do not match the picture; places differ between the big number, the map marker and the list. One source for all.
- R18 The card says six rivals, there are five.

**ui**
- U11 After banking the old multiplier stays on screen (30 x9.9 with BANK 30). Show the real one.
- U12 SCORE disappears for most of a Midnight Rush run after banking while wrecked, and was 4.3K short in another.
- U13 The star ladder counts unbanked points as if they were safe, and does not show YOUR BEST. Banked solid, chain as a lighter part; add a YOUR BEST row; the result shows the margin over the old best.
- U14 HIT A RIVAL TO SAVE IT appears where there are no rivals. Any car counts: HIT ANY CAR TO SAVE IT, and a clear SAVED.
- U15 The medal stamp covers the bill; the first lines have scrolled away.
- U16 FUMBLED, HALF BANKED is nearly invisible.
- U17 Midnight Rush is hidden under Free Roam. It belongs on the main menu.
- U18 Race time and best time on the result.

**Lead**
- L7 The skyway jump at 150 mph pitches the car nose-down into a wreck. A straight jump must land safely.
- L8 Junction walls wreck the car too easily in races.

## From the bug hunter (added later)
**crash-mode**
- C5 RESTART during a crash throws you back to the open city. It must start the same crash again at once, on the run-up.
- C6 Entering the ring once counts as visited, also after RESTART or QUIT (menu said 0 VISITED after an $83M crash).
- C7 A weak crash is dull: 12 s beside a shop with nothing to do. End early when nothing moves, offer DONE, and keep the wreck alive (see C4).

**race-mode**
- R19 Not finishing a sprint still gives the FINISH star. No star without crossing the line; warn FINISH IN 0:60.
- R20 Messages contradict the place (IN THE LEAD while 5th, FIRST PLACE while 3rd). Same source as the big number.

**ui**
- U19 (extends U4) Every pause button sometimes lights up and ignores the first tap. First tap works as soon as a button can be seen. After a screen change ignore taps for 0.25 s only (QUIT and the main menu's SETTINGS are in the same place).
- U20 ESC again closes the pause menu.
- U21 Pause during a crash shows bill, medals and plan, not chain points.
- U22 The power-up button covers START at a crash ring.
- U23 Settings always open on CONTROLS, never on the erase page.
- U24 Map filters switched off come back with the next mode.
- U25 Map names overlap each other and the buttons.
- U26 LOCKED and NOT ENOUGH SCRAP messages cover the tabs.
- U27 The multiplier sometimes shows only "x" without a number.

**map-ring**
- M3 LOW BRIDGE on the railway and a red neon sign at the beach can be read backwards in huge letters. No text from behind.
- M4 Driving onto the sea looks unfinished: splash, drag at once, quick reset.

**Lead**
- L9 Main menu view after QUIT: camera inside the car, a wreck in the air, or black. Always a clean car on a clean street.
- L10 Camera loses the car in hard turns at 160 mph.
- L11 The play tool cannot press BOOST or DRIFT on touch, so nobody could judge that combination.
