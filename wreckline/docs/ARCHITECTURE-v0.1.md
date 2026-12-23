# TOTAL LOSS CLUB: Architecture v0.1

## Big picture
```
            input ──► Vehicles (sim) ──► Physics (Rapier, 60 Hz)
                         ▲   │                 │ contacts
   Traffic / Rivals ─────┘   ▼                 ▼
                       Props + Set pieces ◄── Impacts
                                │ events (typed bus)
      ┌──────────┬──────────────┼────────────┬──────────┐
    Score      Effects        Audio        HUD       Tasks/Modes
```
- `src/core/types.ts` holds **every shared type**. It is the contract. Change it only through the lead.
- `src/game.ts` builds all systems, owns the loop and exposes them as typed fields.
- Systems never import each other's internals. They use the `Game` fields and the event bus (`game.events`).

## The loop
1. Read input.
2. While enough game time has built up: `fixedUpdate(1/60)` on every system → Rapier step → read poses and contacts → `postPhysics`.
3. `update(dt)` once per frame, then draw. Poses are blended between the last two physics steps, so 120 Hz screens and slow motion stay smooth.

Slow motion scales game time, never the physics step, so physics stays stable.

## Folders
| Folder | Owns |
|---|---|
| `core/` | types, events, maths, random, input, settings, saves |
| `render/` | renderer, one shared "Midnight" shader, shadows, post effects, sky |
| `physics/` | Rapier wrapper, collision groups, contact reading |
| `vehicle/` | car data, driving model, damage, car drawing |
| `world/` | geometry builder, roads and lanes, props, set pieces, `districts/*` |
| `traffic/`, `rivals/` | drivers that are not you |
| `score/`, `powerups/`, `tasks/`, `modes/` | the rules of the game |
| `fx/`, `audio/`, `ui/` | what you see, hear and touch |
| `debug/` | debug API, bot, FPS meter |
| `tools/` | Blender asset scripts, screenshot and test runners |

## Rendering rules
- **One shader** (`render/midnight.ts`) with small variants: world, instanced props, car.
- Colour lives in vertices. Detail comes from one shared texture array of masks (tone, second colour, glow, gloss).
- Buildings and roads are merged per 160 m chunk: about one draw call per chunk.
- Shop windows (`world/shopglass.ts`) are not props and have no collider: the house behind them is always solid. What hits the wall there (`impact`, `scrape`, heavy debris, `props.smashInRadius`) breaks them and sends a `smash` of a `shop_window`. All broken ones together are one draw call; whole ones cost nothing.
- Props are instanced per type. Undamaged traffic is instanced per model.
- A damaged car is **one draw call**: the vertex shader moves parts using a small list of matrices, so doors can flap and wheels spin without extra meshes. Dents edit that car's own vertices.
- In the shadow map, in the wet road and beyond 45 m (measured along the ground) damaged cars join the instanced simple bodies. All lost parts share one mesh. A pile-up costs about one call per wreck.
- Smoke and fire are paid for in screen area, not in pieces: `sprites.fill` says how often they cover the screen, and `fx/emitters.ts` holds back above 8. Nothing soft is drawn right at the lens.
- A burning or blasted car gets its soot from `uChar` (bonnet, all over, still hot), set in `vehicle/view.ts`.
- Shadows: one detailed map near the camera, one cheap map for far buildings that refreshes rarely.
- **Order:** everything solid, then the sky (`renderOrder` 10), then see-through things. Something solid that must lie behind the sky does not exist; something see-through always comes after it.
- **Only what the hour needs.** `uNight` is exactly 1 at night and exactly 0 by day (`gfx.render`), and the shaders leave out the other half behind `if(uNight>0.)` and `if(day>0.)`. New light terms go inside such a guard. `uHeadK` is the strength of the headlight beam on the world: 0 by day and in the mirror pass, and nothing is worked out outside the beam.
- A variant holds only the kinds named at the top of `midnight.ts`: a WINDOW in a road mesh or WATER on a car would be drawn as plain paint.
- **Fineness follows real distance**, also for a camera high above the street. Where the picture is more than 21 m high at the place of a car, that car gets the middle version of its body: fewer triangles between the same corners, so dents, doors and soot stay (`cars_mid.bin`, also for the crane; after a change to `cars.bin` or `props.bin` run `node tools/car-mids.mjs`). The mirror and the shadow map never get more than the simple or the middle version, and no small debris. When a picture comes near 300k triangles (`gfx.load` 0..1), fine detail ends up to a quarter sooner.
- Street-lamp halos and far lights: only those the camera could see are handed to the graphics chip (`Pick` in `render/glow.ts`).
- In slow motion, and when a crash seen by a camera that hardly moves would cost more than 270k triangles, the near shadows, the far shadows and the mirror take turns, one per picture (`gfx.share`). While driving and right after a cut all are made.
- **No shader is built during play.** What is created at first use has to be created in `game.prime()` too, hidden, and must not throw its material away when it is done. `gfx.warm()` builds everything in the scene and draws one triangle with each, because a phone completes a shader only when it is first drawn.

## Physics rules
- Fixed 60 Hz. Heavy gravity (about 2 g) for weight.
- Cars: one dynamic body, four suspension rays, tyre behaviour done as controlled velocity changes. This is easier to tune than real tyre curves and never explodes.
- Traffic follows lanes cheaply and only becomes fully physical when something hits it.
- Props are solid at low speed. If a car is about to hit one faster than its break speed, it breaks *before* contact, so the car ploughs through.
- Debris bodies come from a fixed pool.
- Each mode has a profile in `vehicle/feel.ts` (grip, speed, weight, gravity in the air, how things fly when hit). `v.def.handling` is the car's data sheet **under the profile of the moment**; `g.vehicles.defs` keeps the original. Code that needs to know how a car drives reads `v.def.handling` and is right in every mode.

## Credit for chain reactions
Every vehicle and debris body carries `instigator` and `instigatorUntil`. Impacts copy it to whatever they hit.

## Debug API (`window.__wl`)
`seed(n)`, `teleport(x,z,heading)`, `weather({...})`, `spawn(kind,...)`, `state()`, `step(frames)`, `bot(on, style)`, `fire(setPieceId)`, `perf()`. The bot uses the same input path as a player.

## Budgets (phone)
Under 200 draw calls, 300k visible triangles, 5 ms physics, 350 MB memory. `__wl.perf()` reports them.

## Saves
One JSON object in local storage with a version number. Unknown or broken saves fall back to defaults, never crash.
