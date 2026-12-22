# WRECKLINE: Playtest round 1, v0.1

Four fresh testers who only saw the screen. Two reports are in (first-timer on touch, explorer on keyboard).

| Category | First-timer | Explorer |
|---|---|---|
| Controls | 4 | 6 |
| Crash satisfaction | 8.5 | 8 |
| Clarity | 5 | 5 |
| Variety | 7.5 | 7 |
| Looks | 7 | 7 |
| One more run | 7 | 7 |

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
