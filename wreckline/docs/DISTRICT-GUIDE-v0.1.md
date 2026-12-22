# Guide for district builders v0.1

Read after AGENT-GUIDE: `docs/ART-BIBLE-v0.2.md`, `docs/RACE-AND-CRASH-v0.2.md`, `docs/MAP-PLAN-v0.2.md`, `docs/FEEDBACK-v0.1.md`, then the code: `src/world/districts/plan.ts` (fixed coordinates), `data.ts` (what you hand over), `index.ts` (DistrictModule), `glasshouse.ts` (the worked example, copy its quality), `kit.ts`, `looks.ts`, `furniture.ts`, `src/world/roads.ts`, `builder.ts`, `lanes.ts` (header), `src/world/setpieces.ts` (framework and MAKERS), `src/render/kinds.ts`, `src/render/layers.ts`.

## What one district is
- `src/world/districts/<name>.ts` (split into more files `<name>-*.ts` if long) exporting a `DistrictModule`: road graph, build function, `data` (crash sites, races, collectibles, landmarks), optional `skyways`.
- Own models: `tools/blender/map_<name>.py` -> `public/assets/map_<name>.bin` (picked up by the game by itself; mesh names start with `<two letters>_`). Use the kit `tools/blender/wl.py`; see `props.py` and `cars.py`. Give anything over 300 triangles a `_lo` version. Keep the file under 900 KB raw.
- Own set pieces: `src/world/setpieces/<name>.ts`, each a `SetPiece` subclass, registered with `MAKERS['<id prefix>'] = ...` when the file is imported by your district module.
- You may add new prop types in `src/world/propdefs-<name>.ts` only if really needed; tell the lead. Prefer the 41 existing types.

## Rules
- Stay inside your AREA in plan.ts. Join the ring and your neighbours only at your LINKS nodes, using the same node ids, position and height.
- Add your module to `DISTRICTS` in `index.ts` (one line) when it builds without errors. Never leave the game broken: others run it all the time. While working, test with your module alone (see below).
- Main roads 20 to 24 m wide, small ones at least 12 m. Several routes between any two points: races are free-route. No dead ends on main roads. Kerbs are 0.14 m; anything higher than 0.3 m on a driving line needs a ramp or must break.
- **Readability beats decoration** (owner feedback): dark, clean road surfaces, visible edges, lamps that light the road, neon mostly above 4 m or on side walls, never across the driver's view.
- Darkness needs shape: every view has a skyline, lit windows, water, hills or lights far away. No empty horizons, no bare boxes at street level.
- Fun first: put smashables on racing lines, jumps where you naturally arrive fast, shortcuts that reward a brave turn, and something huge to look at from every main road.
- Budgets: map plan. `node tools/check-map.mjs <district>` does not exist yet; measure with `world.stats` and `window.__wl.perf()`.
- Names on signs: original and funny, clean for 9+. No alcohol, gambling, drugs, real brands or places.

## How to look at it
- Make a dev page `<name>-dev.html` + `src/world/districts/<name>-dev.ts` modelled on `world-dev.html` / `src/world/world-dev.ts` that builds only your module (plus neighbours when needed) and has named camera views.
- In the full game: `window.__wl.teleport(x, z, heading, speed)`, `.cam(x,y,z, tx,ty,tz)`, `.ui(false)`, `.hour(h)`, `.weather('clear')`, `.bot(true,'racer')`, `.seconds(n)`.
- Look at at least 10 views at 844x390, including the driver's view at speed on every main road, by night (home), dusk and rain. Compare with the art bible. Iterate until each could be a store screenshot.
- Drive it: use the bot and scripted inputs to prove that every road can be driven both ways, every jump lands somewhere sensible, nobody falls through or gets stuck, and every crash site produces chaos.
- Tests: `tests/district-<name>.test.ts` (graph connected to its LINKS, spawn points on ground, no collider in lanes, budgets, data ids unique, crash-site lines free of walls).

## Report
What is built, 3 best screenshots (file paths), measured budgets, weak spots, anything others must change.
