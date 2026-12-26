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
- Budgets: static world and props together, all passes, in any driving view: at most 130 draw calls and 200k triangles. With cars the whole game must stay under 200 and 300k.
  - `node tools/draws.mjs` measures 22 views without a browser. `--only <view> --chunks <view>` lists every chunk, `--tables` the dearest models and props, `--d <name>` builds one district, `--baked` uses map.bin.
  - Shapes that would be only a few pixels large are left out by themselves from 60, 120 and 220 m (`worth()` in builder.ts). `b.det()` parts show only within 25 m of their 160 m chunk. Beyond 340 m only walls over 14 m, lit windows and high neon remain, as one silhouette per 480 m.
  - Props cost one draw call per pass, whatever their number. Models (`b.model`) cost one per name, so use few names and give them a light `_lo`.
  - The light map has one layer: a lamp under a bridge also lights the road on top of it.
- `node tools/bake-map.mjs` packs the map into `public/assets/map.bin` for the release build (npm run build does it). In development the map is built live; add `?baked` to the address to try the packed one.
- After changes run `tests/city.test.ts`: it builds the whole island and looks for walls in lanes, missing floors, blocked slip roads and props in the way.
- Nothing thin and solid beside a track, on a beach or in a court: poles are props (`oldlamp`, `stringpole`) and snap. Tested in district-wilds.
- No bare backs: whoever leaves the road sees them. `murals.ts` paints a wall for 10 to 60 triangles, `glasshouse-lots.ts` shows how (paint, arrow, lane, ramp, bays), and every court needs a way out that a car can take at speed.
- A shop front of your own gets a window that breaks with one line inside its frame: `b.pane(left, right, top, picture 0..3, colour)`. `kit.shops()` and `kit.lobby()` do it by themselves. Run `node tools/bake-map.mjs` afterwards.
- Names on signs: original and funny, clean for 9+. No alcohol, gambling, drugs, real brands or places.

## Tracks across open land (`wilds*.ts`)
- `wilds-road.ts` has the lines, `wilds.ts` what stands on them (metres along the track, metres to its right), `wilds-data.ts` the gate, billboard and jump of each. `tests/district-wilds.test.ts` drives every track four times with the real car.
- Something to do every 50 m at most and a lamp every 45 m at most (both tested). Mounds and ramps go right across the way and work from both ends: a one-way kicker is a wall for everybody who comes back.
- Keep ramps on stretches that turn less than about 25 degrees in 44 m, with nothing breakable within 14 m of the middle. Explosive barrels stand alone, 1.6 m beside the way and 12 m from anything that throws bits; on the driving line they turn the car over.
- The land is blended where two materials meet (LAND in `src/render/midnight.ts`): the border runs softly along the cells you painted, about 2 m wide. Where open ground starts right at asphalt, lay a kerb stone or a strip of slabs over it (`edging()` in `glasshouse-ground.ts`). `tests/road-edge.test.ts` finds land that stands above a road.
- Backs of boards and signs: `Look.boardBack` or planks, never black. Meshes of your own that stand beside roads: `gfx.material('prop', { see: true })`, or they stay solid in front of the player's car.
- `src/world/meadows.ts` fills open country by itself after all districts are built: nothing to do, but use `b.clearZone()` for a run-up that has to stay empty.
- `b.at(0, y, 0, 0, ...)` files everything inside it under the chunk at 0,0, which is then drawn downtown. Call `b.chunkAt(x, z)` first.

## How to look at it
- Make a dev page `<name>-dev.html` + `src/world/districts/<name>-dev.ts` modelled on `world-dev.html` / `src/world/world-dev.ts` that builds only your module (plus neighbours when needed) and has named camera views.
- In the full game: `window.__wl.teleport(x, z, heading, speed)`, `.cam(x,y,z, tx,ty,tz)`, `.ui(false)`, `.hour(h)`, `.weather('clear')`, `.bot(true,'racer')`, `.seconds(n)`.
- Look at at least 10 views at 844x390, including the driver's view at speed on every main road, by night (home), dusk and rain. Compare with the art bible. Iterate until each could be a store screenshot.
- Drive it: use the bot and scripted inputs to prove that every road can be driven both ways, every jump lands somewhere sensible, nobody falls through or gets stuck, and every crash site produces chaos.
- Tests: `tests/district-<name>.test.ts` (graph connected to its LINKS, spawn points on ground, no collider in lanes, budgets, data ids unique, crash-site lines free of walls).

## Report
What is built, 3 best screenshots (file paths), measured budgets, weak spots, anything others must change.
