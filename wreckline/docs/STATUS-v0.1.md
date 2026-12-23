# TOTAL LOSS CLUB: Status v0.1

*Read this first if you are picking the project up. Updated at every milestone and big merge.*

**Now (23 December 2026):** M0 to M4 are built and joined up in one game. We are in the polish loop: fresh playtesters score it, we fix, they score again. Then M5 (release candidate).

| Area | State | Proof |
|---|---|---|
| Driving, damage, 14 vehicles with talents, unlock tasks and goals | Works | `tools/check-systems.mjs`, car and physics tests |
| Corner help and turn-round help for thumbs | Works: 95 of 96 corners, 75 of 80 streets | `check-systems`, `tests/vehicle-corner.test.ts` |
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
| iOS project, icon, privacy, store kit | Made; Swift build never run (needs a Mac) | `ios/`, `docs/IOS-GUIDE-v0.1.md` |

**Playtests** (four fresh testers each time; reports in `docs/PLAYTEST-ROUND-*-v0.1.md`)

| Average of 10 | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 (without Crash Mode) |
|---|---|---|---|---|---|
| Crash satisfaction | 8.1 | 8.0 | 8.4 | 8.1 | 7.7 |
| Variety | 7.6 | 7.8 | 8.0 | 7.8 | 8.0 |
| Looks | 7.0 | 7.5 | 7.8 | 8.1 | 7.8 |
| One more run | 6.8 | 6.8 | 7.4 | 7.4 | 7.7 |
| Controls | 5.0 | 5.8 | 5.9 | 6.3 | 6.7 |
| Clarity | 5.0 | 5.3 | 5.8 | 5.9 | 6.3 |

Being fixed now: round 5 findings (`docs/PLAYTEST-ROUND-5-v0.1.md`). The crash show is being polished in the owner's other chat and comes as a pull request. Then the final round.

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
- **Look:** nostalgic early-2000s midnight street racing (art bible v0.2), at the owner's request.
- **Readability beats glow:** the road, its edges and oncoming cars win against every other light.
- **Pile-Up became Crash Mode:** an open city with 14 marked crash sites, a guided fly-over, a bill and medals.
- **Races** are open-city checkpoint races: any route is allowed.
- **Map** is one 26 km network, baked into a file so the game starts fast.

## Known limits
- Speed was only measured on a slow computer without a graphics card, never on a real iPhone.
- `npm audit` reports 5 issues in a tool used only while building (Capacitor CLI). Nothing of it is shipped.
