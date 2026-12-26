# TOTAL LOSS CLUB: Feature checklist v0.1

Legend: [ ] not started, [~] partly works, [x] works and was tested in the running game.
Proof: **S** = `node tools/check-systems.mjs` (tests it in the running game), **C** = `node tools/check.mjs` (long runs, every mode and crash site), **T** = `npx vitest run` (simulation tests), **P** = playtesters who saw only the screen.

## Core systems
- [x] 1 Driving: suspension, grip, drift, air, boost, steering help for thumbs. S T P
- [x] 1 Corner help: the sign turns yellow when holding counts and green when the car has understood; half a thumb is enough, DRIFT may be held as well (98 % of the corners of four races; 0 of 12 without help). S T P
- [x] 1 Fourteen vehicles that feel different, from a hot rod to an 11 m night bus. S T
- [x] 2 Dents at the hit, glass, loose and lost parts, sparks, smoke, fire. S T P
- [x] 2 Damage changes handling, fast reset. S T
- [x] 3 Chain, multiplier, timer, bank (+25% in the last second), fumble. A wreck costs the multiplier, never the points; hitting a car saves it. S T
- [x] 4 Breakable things, over 25 kinds, all back after a restart. S T
- [x] 4 Fifteen set pieces with chain-reaction credit, four change the route. S T
- [x] 5 Ten power-ups, each with a counter. S T P
- [x] 6 Traffic: lanes, lights, braking, honking, panic, pile-ups. S T
- [x] 7 Six rivals with personalities, mistakes and grudges. S T
- [x] 8 Day and night, clouds, rain, fog, storm, lightning, wet roads, weather change in mid-race. S T
- [x] 9 One map, four districts, ring road, hill, nine dirt tracks, a visible end of the map, life under water, shortcuts, hidden places, no loading screens. S T P
- [x] 10 Eight side tasks. S T
- [x] 11 Race: 31 races (circuit, sprint, scramble, duel) through the open city. C T P
- [x] 11 Demolition Arena. C T P
- [x] 11 Pile-Up, now Crash Mode: 14 guided crash sites in the open city. C T P
- [x] 11 Free Roam, plus Midnight Rush (two minutes against the score). C T P
- [x] 12 Vehicles with a talent, an unlock task and three goals each, exclusive paints, upgrades, levels, 135 things to find, six of them secret places. S T
- [x] 13 Tutorial learned by playing, menus, garage, pause, settings, saves. S T P
- [x] 13 Engine and crash audio (an engine for each of the fourteen vehicles, crashes built from layers), adaptive music with a daytime set, haptic rhythms. S T (measured, **not yet judged by a human ear**)
- [x] 13 Left-handed, colour-blind sets, switches for shake, slow motion, flashes, blur, steering help. S T

## Quality
- [x] Debug API and a bot that plays through the player's own controls
- [x] Automated checks: stability, stuck cars, scoring, saves, memory, 10-minute soak, every mode. All pass, see `docs/PROOF-v0.1.md`
- [x] Playtester agents: seven rounds, 28 players. Last scores: crash 8.7, variety 8.3, looks 8.0, one more run 7.7, controls 6.3, clarity 6.0. The honest reasons for the last three are in `docs/STATUS-v0.1.md`
- [x] FPS meter and automatic quality
- [x] iOS project, icon, launch screen, privacy, store text, submission checklist

## Only possible on real hardware, still open
- [ ] Speed on a real iPhone (measured here only on a computer without a graphics card)
- [ ] Tilt steering, vibration and a game controller in the hand
- [ ] The app built in Xcode (needs a Mac)
- [ ] Sound judged by ear
