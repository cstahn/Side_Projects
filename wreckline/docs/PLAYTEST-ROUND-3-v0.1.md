# Playtest round 3, v0.1 (22 December 2026)

Four new testers played a frozen copy through the screen only. They did not know the earlier rounds.
Guest = first-timer on touch. Nomad = free roam on keyboard. Gremlin = tries to break things, touch then keyboard. Ace = score hunter on keyboard.

| | Guest | Nomad | Gremlin | Ace | Average | Round 2 | Round 1 |
|---|---|---|---|---|---|---|---|
| Controls | 5 | 6.5 | 6 | 6 | **5.9** | 5.8 | 5.0 |
| Crash satisfaction | 9 | 8 | 8 | 8.5 | **8.4** | 8.0 | 8.1 |
| Clarity | 6 | 5 | 6 | 6 | **5.8** | 5.3 | 5.0 |
| Variety | 8 | 8 | 8 | 8 | **8.0** | 7.8 | 7.6 |
| Looks | 8 | 7 | 8 | 8 | **7.8** | 7.5 | 7.0 |
| One more run | 7.5 | 7.5 | 7 | 7.5 | **7.4** | 6.8 | 6.8 |

Crash and variety are at the goal. Controls and clarity are not. In one sentence: **corners are still too hard, the arrow speaks too late, and texts and cameras get in the way.**
Pictures named below are in /tmp/wl-play on the build machine (not kept in the repo).

## Findings and who fixes them

### Lead (steering, cameras, physics)
- L1 Full lock at 60 mph misses the crossing in the starter car (guest_118). Corner help.
- L2 Set pieces: the view pans to the falling thing, the player's car slides behind the buttons, and the fall is still not seen (guest_6, nomad_122, 33, 55, 105, 74).
- L3 Crash camera stuck inside the wreck while the money counts (gremlin_66).
- L4 Camera shows only wall or pillar when the car is stuck at walking pace (ace_12, ace_34).
- L5 Held against something, the car is put on another road after 1 to 2 seconds, repaired, without a word (gremlin2_33, 31).
- L6 A knee-high kerb takes the car from 67 to 3 mph (gremlin2_31).
- L7 Banking: nothing shows when it is smart, and waiting always looks better (ace_72, 100). Danger must be visible and a well-timed bank must pay. (With ui.)
- L8 A pole passes in front of the car on the main menu (gremlin2_11).

### race-mode (races, roam, side jobs, power-ups)
- R1 Arrow shows the turn that follows a checkpoint early. R2 RESET faces along the route and never takes the corner. R3 any-order race picks near places. R4 card texts. R5 next race. (Already handed out.)
- R6 Side jobs take the arrow from a place the player chose (nomad_95 to 98). The chosen place keeps it.
- R7 A visit to a crash site from free roam sets the roam score to 0 on DRIVE ON; after a duel it is kept (nomad_109, 120).
- R8 The space under the pier: the route leads into a sea wall, RESET faces the sea (nomad_69 to 80).
- R9 Rivals wait for you: 14 s behind becomes 2.5 s in 10 s; six wrecks still finish 2nd by 1.2 s (ace_40 to 47).
- R10 Gaps in the standings are out of order, and the finish banner and the table give two numbers (ace_43, 45, 47, 48).
- R11 Hot Potato: a rival's bomb and your own cannot be told apart, no sign who threw it or how long is left (ace_45, 46).
- R12 Road Boss was won while driving away from the finish (nomad_97, 98).
- R13 After RESET in a race the arrow points back for 1 to 2 seconds, the distance jumps (gremlin_56).

### crash-mode
- C1 Plan steps cannot be found once the crash runs: keep the briefing's marker on the current target, name landmarks, not left and right (ace_129, 131, 137).
- C2 First medal feels far away: 13.5M against a 35M bronze; a complete plan gives only bronze and nothing says what to try next (gremlin2_26, ace_149, 153).
- C3 Dull end: nothing moves for 5 s and the counter still asks for 15 wrecks (ace_138).
- C4 R ends the run on the keyboard, although the help says RESET (gremlin2_23).
- C5 Parked cars crash by themselves and pay 1.6M (gremlin2_25 to 27).
- C6 BACK TO ROAM from the pause screen moves the player downtown, DRIVE ON does not (gremlin2_20).

### ui
- U1 to U6: name list, THEN LEFT/RIGHT, message lane, crash line, tips, NEXT RACE. (Already handed out.)
- U7 MENU, GARAGE and EVENTS dead on a results screen with three unlock cards; a pale strip lay over the bottom row (ace_116 to 119).
- U8 The total score vanishes in free roam for long stretches (nomad_53, 56, 66, 78).
- U9 Two quick taps in one place erase all progress (gremlin2_6). The bought paint stays on the car afterwards (gremlin2_7).
- U10 The chain and BANK panel moves between two places; small white texts are lost on bright signs (ace_95, 100, 24).
- U11 BANK looks the same for 7 points and for 207,977 (ace_72). Show value and danger. A new best during a run needs a cheer (ace_96).
- U12 Popups without a name: "NEW +83", "+15" (gremlin_76, 92). The bill total runs backwards at first (gremlin_101).
- U13 First click on a mode after the garage only highlights it; with a mouse the garage opens on the vehicle under the pointer (gremlin2_12, 1).
- U14 EVENTS opens a page called FREE ROAM without the event just played or unlocked (ace_159).
- U15 Stray pale frame around the speedometer with the pink cell hint (gremlin2_20, 37). Briefing labels cover each other (gremlin2_35).
- U16 "Press lights to challenge" next to a button that says ENTER (nomad_78, 80). R9b A results button tapped while it appears is ignored (gremlin_89).
- U17 A dirt track cannot be picked on the map (nomad_125).

### World
- W1 Car went through the corner where a beach ramp's wall meets the sea wall at 71 mph and drove under the city (nomad_83). candy
- W2 Beyond the hill woods the land is one flat purple colour, then a silent teleport (nomad_101). map-ring
- W3 Hill woods and the land behind the lighthouse are black and empty (nomad_98, 100, 103, 104). candy / map-ring
- W4 The dock floodlights bleach the red car to white (nomad_34 to 37). rustwater
- W5 Eastern beach empty for 350 yards (nomad_92, 93). candy
- W6 Sea: sudden stop, one flat colour under water (nomad_63). map-ring
- W7 Lattice towers float on the coast road (gremlin_95). candy
- W8 Street lamps and a phone box inside the Northgate tunnel (gremlin2_17, 18). glasshouse
- W9 The harbour kerb should be jumped or smashed, not stop the car (gremlin2_31). rustwater
- W10 The same few shops repeat along every downtown street (guest_197). glasshouse
