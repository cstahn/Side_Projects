# TOTAL LOSS CLUB: Status v0.2

*Read this first if you are picking the project up. Updated at every milestone and big merge.*

**Now (24 December 2026):** version 0.2, the modern look, is done: `releases/total-loss-club-v0.2.html` (one file, plays in a browser), the iPhone project in `ios/`, the store kit in `store/` and the papers in `docs/`. The owner's words behind it: "make the graphics look less 90's and more modern, like the car needs lots of work especially". What only you can do is in `docs/SUBMISSION-CHECKLIST-v0.2.md`: a Mac, a real iPhone, your name and addresses. **Nothing was sent to Apple.**

**What v0.2 changed:** only what you see. All 22 vehicles, light, sky, reflections, surfaces, the whole city and land, trees, effects, menus, icon and store pictures. Rules, handling, races and crash sites are those of v0.1.

**What strict critics said** (fresh computer critics each time, pictures of the running game only, v0.1 and v0.2 side by side; out of 10, where 10 is the best racing game with a big studio behind it)

| | v0.1 | v0.2 at the second look |
|---|---|---|
| Cars | 2.5 | **7.8** |
| City, land, light | 3.0 | **7.4** |
| Movement, crashes, screens | 3.5 | **7.5** |
| Speed on a phone (estimated, never measured) | 7.0 | **7.0** |
| "Would the owner be happy?" | 4.0 | **7.0** |

After these marks nine more helpers repaired what the critics had listed: garage light, beige nights, explosions that looked like clay, toy-like power-ups, crumpled metal, cars in the traffic, trees and mountains, signs and windows at night, speed. **That last round was checked with pictures and tests but not marked again.** Fresh marks are the first step of v0.3.

| Milestone | What | State |
|---|---|---|
| M0 | Plan: game design, art bible, architecture | Done |
| M1 | One gorgeous block, one car, traffic, crane, scoring, sound | Done |
| M2 | Full race loop: rivals, power-ups, chains, results | Done |
| M3 | Open world: four districts, weather, side jobs, all modes | Done |
| M4 | Content and polish: 14 vehicles, daylight, Crash Mode show, seven playtest rounds | Done |
| M5 | Release candidate: performance, bugs, iPhone project, store kit | Done (v0.1) |
| G1 to G4 | The modern look: light and surfaces, 22 vehicles, city and land, effects, menus, two rounds of critics | Done (v0.2) |

| Area | State | Proof |
|---|---|---|
| Driving, damage, 14 vehicles with talents, unlock tasks and goals | Works | `tools/check-systems.mjs`, car and physics tests |
| Corner help: yellow sign = hold, green = the car has it; turn-round help | Works: 98 % of the corners of four races with the thumb held, 95 % when let go at green, 86 % with DRIFT held as well | `check-systems`, `tests/vehicle-corner.test.ts`, `tests/playtest7.test.ts` |
| Daylight levels, handling per mode, crash show with $ counter | Works (built in the owner's other chat, joined 23 December) | same, plus `check.mjs modes` |
| Chain, bank, fumble, payback, mayhem | Works | same |
| 10 power-ups, each with a counter | Works | same, plus pictures of each |
| 15 set pieces, 4 change the route | Works, all fall and pay | same |
| Traffic, 6 rivals with grudges | Works | same |
| Weather, day and night, storms | Works, turns in mid-race | same |
| One city: 4 districts, ring road, hill, 53 roads, 26 km | Works, no loading screens | same, plus map tests |
| 8 side tasks | Work | same |
| Race (31 events), Arena, Crash Mode (14 sites), Free Roam, Midnight Rush | Playable start to finish | `tools/check.mjs modes` |
| Garage, paint, upgrades, levels, finds (135) | Works | `check-systems` |
| Menus, map, touch, tilt, keyboard, gamepad, colour-blind, left-handed | Works; tilt and gamepad never tried on real hardware | `check-systems` |
| Sound, music | Plays and mixes; nobody has listened to it by ear yet | `check-systems` measures it |
| iOS project, icon, privacy, store kit | Made; Swift build never run (needs a Mac) | `ios/`, `docs/IOS-GUIDE-v0.2.md` |

**Playtests of v0.1** (the rules did not change since; fresh testers each time who only see the running game; reports in `docs/PLAYTEST-ROUND-*-v0.1.md`)

| Average of 10 | R1 | R2 | R3 | R4 | R5* | R6* | R7, four players | **Last three players** |
|---|---|---|---|---|---|---|---|---|
| Crash satisfaction | 8.1 | 8.0 | 8.4 | 8.1 | 7.7 | 7.8 | 8.5 | **8.7** |
| Variety | 7.6 | 7.8 | 8.0 | 7.8 | 8.0 | 8.0 | 8.3 | **8.3** |
| Looks | 7.0 | 7.5 | 7.8 | 8.1 | 7.8 | 8.0 | 8.1 | **8.0** |
| One more run | 6.8 | 6.8 | 7.4 | 7.4 | 7.7 | 7.0 | 7.8 | **7.7** |
| Controls | 5.0 | 5.8 | 5.9 | 6.3 | 6.7 | 6.8 | 7.3 | **6.3** |
| Clarity | 5.0 | 5.3 | 5.8 | 5.9 | 6.3 | 5.3 | 6.8 | **6.0** |

\* without Crash Mode

**Why three are below 8, honestly**
- **Controls (6.3):** the testers are computer players. They steer from still pictures, one or two decisions a second, without feeling the car, hearing it or seeing it move. They miss corners a person would make. What they found was repaired each time, also after the last scores: BOOST out of a slide, holding DRIFT at the sign, braking later. Whether it is an 8 can only be judged with a thumb on a real iPhone.
- **Clarity (6.0):** the same reason, plus a game with a lot going on. The sign is now called "excellent" by itself; what costs points are single moments (a job taken right on a crossing, a chase through a town). The ten findings of the last round are repaired but were not scored again.
- **One more run (7.7):** close. They want the next car sooner and harder rivals at the start.

## How to run
```
cd wreckline && npm install && npm run dev
```
| Command | What it does |
|---|---|
| `node tools/check-systems.mjs` | Tests every feature on the checklist in the running game |
| `node tools/check.mjs all` | Soak, score, restart, memory, every mode, every crash site, chaos |
| `tools/lock.sh npx vitest run --maxWorkers=1` | Unit and simulation tests |
| `node tools/bake-map.mjs` | Bakes the city. **Do this before every release build** |
| `npm run build:single` | One playable HTML file |
| `npm run build` then `npx cap sync ios` | Files for the iPhone app (needs Node 24 for `cap`) |
| `node tools/play.mjs --help` | Play it from the command line, for playtesters |

Models are rebuilt with Python 3.13 and `bpy`, scripts in `tools/blender/`.

## Decisions
- **Name:** TOTAL LOSS CLUB since 23 December 2026. The working name WRECKLINE turned out to be taken by two other games (an arcade racer by ShiftOrbit Games on playgama.com and a driving game on cinevva.com; seen in a web search, the pages themselves could not be opened from here). Searched for the new name: "Total Loss Club" (normal and thorough search) and "Total Loss Club game": no game, app or club with that name. Nearest: "Beyond a Total Loss", a 2D adventure. **Not checked, please do by hand:** the App Store itself and the trademark registers. The project folder, the code's internal ids and the branch keep the old working name on purpose, so that nobody loses a save or a link.
- **Look, since v0.2:** modern and realistic (art bible v0.3), at the owner's request of 24 December. Before: nostalgic early-2000s midnight street racing (art bible v0.2). What stays from it: wet nights, city lights, classic street racing.
- **Readability beats glow:** the road, its edges and oncoming cars win against every other light.
- **Pile-Up became Crash Mode:** an open city with 14 marked crash sites, a guided fly-over, a bill and medals.
- **Races** are open-city checkpoint races: any route is allowed.
- **Map** is one 26 km network, baked into a file so the game starts fast.

## Known limits
- **Budget of 300,000 triangles:** most places stay below it with shadows and reflections counted. Big crashes (369,000), full speed downtown (315,000) and races downtown in the rain go over it. The game then ends fine detail sooner. Numbers: `docs/PROOF-v0.2.md`.
- The arena bank can catch a car that boosts straight into it. RESET helps.
- Speed was only measured on a slow computer without a graphics card, never on a real iPhone.
- `npm audit` reports 5 issues in a tool used only while building (Capacitor CLI). Nothing of it is shipped.
