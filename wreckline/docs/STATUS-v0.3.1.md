# TOTAL LOSS CLUB: Status v0.3.1

*Read this first if you are picking the project up. Updated at every milestone and big merge.*

**Now (26 December 2026):** version 0.3.1, the phone repair: `releases/total-loss-club-v0.3.1.html` (one file, plays in a browser), the iPhone project in `ios/`, the store kit in `store/` and the papers in `docs/`. What only you can do is in `docs/SUBMISSION-CHECKLIST-v0.3.md`: a Mac, a real iPhone, your name and addresses. **Nothing was sent to Apple.**

**Why v0.3.1:** a tester could not play v0.3 on a real iPhone. In the Claude app the "turn your phone" screen never went away, in Safari both buttons on the title crashed the page. Both faults are repaired and tested here, **but nobody has run v0.3.1 on a real iPhone yet.** The whole story, with what could and could not be reproduced: `docs/PHONE-v0.3.1.md`.

**What v0.3 changed:** how it plays. Corners with a perfect drift, races and duels that fit the player, a bill that counts the pile-up, replay and photo mode, 60 levels and a club list, a hunt for 135 finds, a NEXT button that always knows what is worth doing. The look was finished where a strict eye still saw an old phone game: bent metal, night light, trees, sea. The list is in `docs/RELEASE-NOTES-v0.3.md`, the plan in `docs/PLAN-v0.3.md`.

**What two times four new players said** (computer players who only see the running game; out of 10; `docs/PLAYTEST-ROUND-9-v0.3.md`)

| | v0.2 | v0.3, first look | v0.3, second look |
|---|---|---|---|
| Crash satisfaction | 7.9 | 8.4 | **8.3** |
| Variety | 7.6 | 8.0 | **8.0** |
| Looks | 7.4 | 7.9 | **8.0** |
| One more run | 7.1 | 7.6 | **7.8** |
| Controls | 6.0 | 6.8 | **7.0** |
| Clarity | 5.8 | 6.8 | **6.6** |
| Art director, against the best console racing game | 5.5 | 6.5 | not asked again |

Between the two looks eight helpers repaired what the first players had listed. Four other players then gave about the same marks: most old complaints were gone, and they found new ones. Six helpers and two readers repaired those as well. **That last round was checked with pictures, robots and tests, but not marked again.**

| Milestone | What | State |
|---|---|---|
| M0 | Plan: game design, art bible, architecture | Done |
| M1 | One gorgeous block, one car, traffic, crane, scoring, sound | Done |
| M2 | Full race loop: rivals, power-ups, chains, results | Done |
| M3 | Open world: four districts, weather, side jobs, all modes | Done |
| M4 | Content and polish: 14 vehicles, daylight, Crash Mode show, seven playtest rounds | Done |
| M5 | Release candidate: performance, bugs, iPhone project, store kit | Done (v0.1) |
| G1 to G4 | The modern look: light and surfaces, 22 vehicles, city and land, effects, menus, two rounds of critics | Done (v0.2) |
| P1 to P5 | How it plays: nine building jobs, a round with seven judges, eight repair jobs, a second look by four fresh players, six repair jobs, all tests again | Done (v0.3) |
| Phone | A page that stays upright, memory more than halved, Safari's hidden copies avoided, a safety net after a crash | Done (v0.3.1), waiting for the test on a real iPhone |

| Area | State | Proof |
|---|---|---|
| Driving, damage, 14 vehicles with talents, unlock tasks and goals | Works | `tools/check-systems.mjs`, car and physics tests |
| Corner help: yellow sign = hold, green = the car has it, ring shut = perfect drift; full lock leaves the road in free roam | Works: 98 to 100 % of the corners of four races with the thumb held or let go at green, 97 % with BOOST held; a perfect drift wins about 0.6 s a corner | `tests/corner-robots.test.ts`, `corner-pairs`, `off-road`, `sign-bends` |
| Daylight levels, handling per mode, crash show with $ counter | Works (built in the owner's other chat, joined 23 December) | same, plus `check.mjs modes` |
| Chain, bank, fumble, payback, mayhem | Works | same |
| 10 power-ups, each with a counter | Works | same, plus pictures of each |
| 15 set pieces, 4 change the route | Works, all fall and pay | same |
| Traffic, 6 rivals with grudges | Works | same |
| Weather, day and night, storms | Works, turns in mid-race | same |
| One city: 4 districts, ring road, hill, 53 roads, 26 km | Works, no loading screens | same, plus map tests |
| 8 side tasks | Work | same |
| Race (20 races, and duels against the rivals), Arena, Crash Mode (14 sites), Free Roam, Midnight Rush | Playable start to finish | `tools/check.mjs modes` |
| Rivals that fit the player; close duels | Works with robots: middle gap in 60 duels 2.3 s, one in ten over 7 s; ordinary races 1.1 s | `tests/race-duel.test.ts` |
| Upright page: the game turns itself | Works in Chrome's phone mode and in Safari's engine on Linux, also in a frame like the Claude app's; the app itself was never tried | `tests/stage.test.ts`, `tests/ui-turned.test.ts` |
| Memory on a phone; lighter after a crash | Safari's engine keeps it alive with 1,300 MB for the whole browser (v0.3: killed with 1,700) | `tools/phone.mjs`, `tools/reload.py`, `tests/guard.test.ts` |
| Replay and photo mode | Works on the computer; saving to Photos never tried on an iPhone | `tests/replay*.test.ts` |
| 60 levels, club list with 40 orders, NEXT button | Works | `tests/club-next.test.ts` |
| Garage, paint, upgrades, levels, finds (135) | Works | `check-systems` |
| Menus, map, touch, tilt, keyboard, gamepad, colour-blind, left-handed | Works; tilt and gamepad never tried on real hardware | `check-systems` |
| Sound, music | Plays and mixes; nobody has listened to it by ear yet | `check-systems` measures it |
| iOS project, icon, privacy, store kit | Made; Swift build never run (needs a Mac) | `ios/`, `docs/IOS-GUIDE-v0.3.md` |

**What holds the marks down, honestly**
- **Controls and clarity (about 7):** the players are computer players. They steer from still pictures, one or two decisions a second, without feeling, hearing or seeing the car move. What they found was repaired each time. Whether it is an 8 can only be judged with a thumb on a real iPhone.
- **Looks:** houses, traffic cars and trees are plainly simpler than in a big console game.
- Older rounds: `docs/PLAYTEST-ROUND-1-v0.1.md` to `docs/PLAYTEST-ROUND-8-v0.2.md`.

**Next (v0.4), if wanted:** race nights with points and a final duel, quick travel to places already found, a slow close camera for the first hit, a wall of your biggest pile-ups, more different crash plans.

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
| `node tools/phone.mjs live --limit 1300` | Does it live on a phone? Safari's engine with a memory limit |

Models are rebuilt with Python 3.13 and `bpy`, scripts in `tools/blender/`.

## Decisions
- **Name:** TOTAL LOSS CLUB since 23 December 2026. The working name WRECKLINE turned out to be taken by two other games (an arcade racer by ShiftOrbit Games on playgama.com and a driving game on cinevva.com; seen in a web search, the pages themselves could not be opened from here). Searched for the new name: "Total Loss Club" (normal and thorough search) and "Total Loss Club game": no game, app or club with that name. Nearest: "Beyond a Total Loss", a 2D adventure. **Not checked, please do by hand:** the App Store itself and the trademark registers. The project folder, the code's internal ids and the branch keep the old working name on purpose, so that nobody loses a save or a link.
- **Look, since v0.2:** modern and realistic (art bible v0.3), at the owner's request of 24 December. Before: nostalgic early-2000s midnight street racing (art bible v0.2). What stays from it: wet nights, city lights, classic street racing.
- **Readability beats glow:** the road, its edges and oncoming cars win against every other light.
- **Pile-Up became Crash Mode:** an open city with 14 marked crash sites, a guided fly-over, a bill and medals.
- **Races** are open-city checkpoint races: any route is allowed.
- **Map** is one 26 km network, baked into a file so the game starts fast.

## Known limits
- **Budget of 200 drawing orders and 300,000 triangles:** big crashes and most places stay below it with shadows and reflections counted. A race downtown goes over it about once in ten pictures (most: 248 and 355,000, in the rain). The game then ends fine detail sooner. Numbers: `docs/PROOF-v0.3.md`.
- The arena bank can catch a car that boosts straight into it. RESET helps.
- Speed was only measured on a slow computer without a graphics card, never on a real iPhone.
- **Long evenings on a phone:** in Safari's engine on Linux the page still grows for ten minutes and was closed after four to nine with a limit of 1,600 MB. Nearly all of that growth was the software graphics of this computer, which no iPhone has; what the game itself holds levels off after the first round. Whether an iPhone keeps up for a whole evening only an iPhone can tell. If not, the game comes back lighter.
- `npm audit` reports 5 issues in a tool used only while building (Capacitor CLI). Nothing of it is shipped.
