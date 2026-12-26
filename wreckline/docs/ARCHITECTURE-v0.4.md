# TOTAL LOSS CLUB: Architecture v0.4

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

Slow motion scales game time, never the physics step, so physics stays stable. Flashes of light and the white start of a fireball are the exception: they run on the player's clock (`QUICK` in `src/fx/sprites.ts`), so a crash is never hidden behind white for more than about 60 ms.

## Folders
| Folder | Owns |
|---|---|
| `core/` | types, events, maths, random, input, settings, saves |
| `render/` | renderer, one shared "Midnight" shader, shadows, post effects, sky |
| `physics/` | Rapier wrapper, collision groups, contact reading |
| `vehicle/` | car data, driving model, damage, car drawing |
| `world/` | geometry builder, roads and lanes, props, set pieces, `districts/*` |
| `traffic/`, `rivals/` | drivers that are not you |
| `weapons/` | the launcher on the roof, aiming, rockets, bowling ball, rivals who shoot |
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
- Smoke and fire are paid for in screen area, not in pieces: `sprites.fill` says how often they cover the screen (before clipping, so too high a number close to the lens), and `fx/emitters.ts` holds back above 8. Nothing soft is drawn right at the lens.
- **Smoke is rationed in every mode** (since v0.4; before only in Crash Mode; `RATION` in `fx/sprites.ts`), because a camera can stand 17 m from a burning wreck for ten seconds. `Sprites.share` goes from near to far and leaves out the puffs that others already hide, then adds up how many layers the rest would paint. What is still over the ration is thinned out, and the puffs that stay get denser (`denser`): four thick layers hide what ten thin ones hide. Fire keeps most of its puffs. Big puffs nearer than the wreck step aside. A blast must look as big as before: compare the same frozen moment with `ration` on and off. Flashes and the white start of a fireball are not part of it. Measure it in layers per pixel, not in sprites.
- **Light trails lie on the road** (`Emitters.below`): their height comes from what the back wheels stand on, not from the model. At speed a body sits up to 20 cm lower than the model says, and a line that is 10 cm too low is under the asphalt.
- The corners of all props (60 MB) are shared by the views of `world/props.ts`. When a view needs a longer list, only its index is replaced; `geometry.dispose()` there would send everything again.
- A burning or blasted car gets its soot from `uChar` (bonnet, all over, still hot), set in `vehicle/view.ts`.
- Shadows: one detailed map near the camera, one cheap map for far buildings that refreshes rarely.
- **Order:** everything solid, then the sky (`renderOrder` 10), then see-through things. Something solid that must lie behind the sky does not exist; something see-through always comes after it.
- **Only what the hour needs.** `uNight` is exactly 1 at night and exactly 0 by day (`gfx.render`), and the shaders leave out the other half behind `if(uNight>0.)` and `if(day>0.)`. New light terms go inside such a guard. `uHeadK` is the strength of the headlight beam on the world: 0 by day and in the mirror pass, and nothing is worked out outside the beam.
- A variant holds only the kinds named at the top of `midnight.ts`: a WINDOW in a road mesh or WATER on a car would be drawn as plain paint.
- **Fineness follows real distance**, also for a camera high above the street. Where the picture is more than 21 m high at the place of a car, that car gets the middle version of its body: fewer triangles between the same corners, so dents, doors and soot stay (`cars_mid.bin`, also for the crane; after a change to `cars.bin` or `props.bin` run `node tools/car-mids.mjs`). It may not be told from the full one there: every triangle of lamps, neon, glass and wheels stays, a corner moves 3 cm at most, and the tool lays both bodies over each other from sixteen sides (`tools/lib/body-view.mjs`). A body that does not look the same, or saves less than a fifth, gets an empty list and is always drawn in full (box truck, mixer, tanker). Never judge such a list by its number of triangles alone. The mirror and the shadow map never get more than the simple or the middle version, and no small debris. When a picture comes near 300k triangles (`gfx.load` 0..1), fine detail ends up to a quarter sooner.
- Street-lamp halos and far lights: only those the camera could see are handed to the graphics chip (`Pick` in `render/glow.ts`).
- In slow motion, and when a crash seen by a camera that hardly moves would cost more than 270k triangles, the near shadows, the far shadows and the mirror take turns, one per picture (`gfx.share`). While driving and right after a cut all are made. Only the far shadow map needs two pictures after a jump to another place: all of it at once made that picture the heaviest of the run.
- **No shader is built during play.** What is created at first use has to be created in `game.prime()` too, hidden, and must not throw its material away when it is done. `gfx.warm()` builds everything in the scene and draws one triangle with each, because a phone completes a shader only when it is first drawn.

## What v0.2 added to the picture
- **Real light.** The picture is worked out in high dynamic range, then an automatic exposure and a film curve bring it to the screen (`render/post.ts`). `render/sky.ts` and `skydome.ts` hold a sky whose colours come from the physics of air (`tools/sky/`), with photographed cloud shapes.
- **What shines mirrors its surroundings.** `render/probe.ts` takes a small all-round picture of the street round the car, one side per picture; lacquer, glass and wet roads read from it. After a cut three pictures share the work. The panes of towers mirror the sky itself.
- **Openness** (`world/openness.ts`, part of `map.bin`): for every place on the map, how much sky it sees. Under bridges and in tunnels it is dark, and lamps burn there by day.
- **Surfaces are photographs** (CC0) in three texture arrays: colour, relief and shade (`tools/textures/`, `render/layers.ts` is made by the tool). At most one extra look per dot on phones.
- **Cars** are built by one Blender script each (`tools/blender/car_*.py`, kits `kit_b.py`, `kit_c.py`, `carkit.py`), checked in a path tracer (`studio.py`) and joined by `join_cars.py`. Every body has three lists of triangles in one buffer: full (40,000), middle, far (`tools/car-mids.mjs`). Only you and the nearest rival are drawn in full. After every change to `cars.bin`: `node tools/car-mids.mjs`.
- **Bent metal** has sharp folds with flat faces between them (`vehicle/metal.ts`): it looks at every body once, keeps stiff parts whole, never lets sheet metal stand out more than 2 cm, and works the light out from the bent surface.
- **The hall** (`render/hall.ts`): the garage's own room, on a layer of its own (HALL, HALL_MIRROR), so the city is not drawn there. Its exposure is fixed.
- **Smoke and fire** are films of simulated gas (`public/assets/fx/books.bin`, made by `tools/fx/`).
- **The pace** (`render/pace.ts`) measures real frames, lowers the sharpness first and the quality second, notices a phone that caps itself at 30 pictures a second, and remembers what ran well (`wreckline-picture` in local storage).
- **Detail follows the load.** `gfx.detail` (1, 1.25 or 1.6, times a guard when a picture gets close to 300,000 triangles) is asked by city, props and cars alike: detail ends sooner on slower phones.
- **Packs are written small.** At build time `tools/lib/shrink.mjs` reorders each pack so that it zips far better; `render/unpack.ts` puts it back at start. In the one-file version the packs sit at the end of the page as text (`render/inlined.ts`). On disk in `public/assets` they stay as they are.
- **Packs come in a piece at a time** (since v0.3.1, `render/packs.ts`; the plugin `packs` in `vite.config.ts` writes them). No pack is ever in the program or whole in memory: models are read mesh by mesh, the map square by square, one pack after the other. Hosted builds have files of 2 MB of base64 that can also be imported if fetching is forbidden, the app has the zipped files, the one-file version has pieces of 1 MB beside the program. `node tools/phone.mjs steps` shows what each step of loading costs.
- **Night signs** (`world/districts/neon.ts`) and advert boards (`world/propdefs-boards.ts`) are the city's own light at night. Traffic lights colour the road (`props.ts`, `signalGlow`).
- **Things that must fit each other:** `cars.bin` and `cars_mid.bin`; `map.bin` and everything in `src/world` (`node tools/bake-map.mjs`); `map_street.bin` is cut out of the car packs (`tools/blender/map_street.py`); `map_canyon.bin` is carved from `redrock-walls.ts` (`tools/canyon-walls.mjs`, then `map_canyon.py`). The mountains on the horizon and the two carved banks sit on the land (`tools/land-heights.mjs`, then `map_range.py` and `map_carved.py`). After `map_redrock.py` always `map_rocks.py`. Tests fail when they do not.

## What v0.3 added
- **The city is drawn in small squares** (`render/cut.ts`). Pieces of 160 m are sorted into 40 m squares when they are added, for the live and the baked map alike. Every pass (picture, both shadow maps, mirror, surroundings) sends only the squares it sees, as one call per piece (`WEBGL_multi_draw`, or a loop of at most 24 ranges without it). Whoever reads `geometry.index` of a world mesh must not expect the big shapes first. Car bodies send only triangles that can face the camera; after a dent everything, until ten quiet pictures have passed. Never judge a coarse car list by its mean difference: look at badge, stripe and exhaust at 2x.
- **Bends take turns.** What a blast bends arrives over a few pictures (`view.ts`: `waiting`, `bendNext`, at most 6 dents and 2 new wreck bodies per picture). Your own car never waits.
- **Replay and photo mode** (`src/replay/`). `tape.ts` keeps the last 18 s in fixed rings, 30 notes a second, under 4 MB. While a replay is open the simulation stands still: `game.frame()` hands over to `replay.frame()`, ghosts stand in for `g.vehicles` for one picture at a time, and `close()` puts everything back (a test compares a hash of the whole game before and after). It reaches some private fields by name: `SetPieces.stages`; `Props.rigid, light, gone, glass, kinds, type, pos, size`; `Modes.rules.pileup.director.veil` and `.site`; `ShopGlass.mesh, shown, gone, dark()`; `Decals.a`; `Emitters.src`; `Gfx.pipe, autoScale, scale, lights, mirrorY, highUp, keepDepth`; the final uniform `uExp`. Rename one, change the other. The automatic camera (`director.ts`) first cuts the film round the player and the biggest moments, then `cover()` adds a camera wherever cars are wrecked out of the picture, `fall()` gives the dearest set piece that comes down a shot of its own, and `clear()` moves every shot that something near stands in front of (`sight.ts` knows roofs, signs, buses and falling things at any note); `tests/replay-camera.test.ts` films six real crashes and counts, `tests/replay-look.test.ts` measures how much is covered (`LOOK=all` for 28 runs). `rig.whole` = `dentCount` when a car was last repaired: a new tape never takes older dents. Whoever calls `props.restore()` outside a run also calls `replay.tape.clear()`. New effect events in `Fx.listen()` go through the local `e.on` there, then the replay can fire them again.
- **The corner sign has one source of truth.** `signOf()` in `vehicle/corner.ts` asks the car's own order record about the very turn on the plate. Yellow: hold for 0.4 s until the plate is green. Green: let go. Ring shut: DRIFT; the ring is on the DRIFT button, on the plate only where there is no button. The first race teaches the corner, the second the drift (`ui/teach.ts`). A thumb held for the second of two close corners counts while the car is still in the first (`next()` in `vehicles.ts`). In the arc the thumb moves the line. No new way is planned while the car goes round a corner, nor in the last 150 m of a race (`rivals/open.ts`). In free roam full lock held on beside open ground switches the help off until the car is back on a road (`leaves()`). `tests/sign-bends.test.ts` drives along every course and lists bends without a sign.
- **Form, and a soft rubber band** (`modes/form.ts`, `BAND` in `rivals/rivals.ts`). One number in the save says how well the rivals drive; it changes between races. Inside a race they look at the player only when the gap is large: from 5.5 s behind the middle of them they take it easier (lower level of driving: wider corners, less turbo, a joke on the radio, never a brake light on a straight), from 4.5 s in front of the first they push, up to what the car can do. All of it in the first three races of a new player, half later (`bandOf`), nothing in the last 20 seconds, in the first six, from level 18 on, and in duels. A duel has its own way (`Rivals.duel`): the rival watches the gap, lifts when far ahead, tries harder and keeps the turbo for the last third when not. Same car, no metre for nothing.
- **The sign looks one place ahead** (`Way.aimed` in `rivals/open.ts`), like the rivals do: into a checkpoint from the side the next leg goes on from. `tests/race-ways.test.ts` drives every course on paper: the sign at most a third longer than the others on every leg, and nobody turns round. A short cut everybody needs goes into `SHOWN` (`modes/races.ts`).
- **Levels.** `opensAt(id)` and `eventOpen(save, id)` in `tasks/economy.ts` say when an event opens. `level` in an event means how hard it is. Never compare the two.
- **The two buttons of a result** come from `after()` in `ui/next.ts`: the big one stays in the mode, the small one is `nextStep()`. The bill of a crash asks `crashAgain()`. Menu and title show the same next step.
- **Back on the road in a race** (`modes/race.ts`, `land()`): the road where it happened, facing the way the race goes, with never fewer metres to go than the car had at best on this leg (`peak`), outside the ring of the checkpoint, and with about three seconds to the next corner. Only roads count from which the way does not lead round first; whoever drives in the river bed comes back in it. More than 120 m off the course the car goes back onto the course.
- **A find as the goal in Free Roam:** `Goal.task` is the line that says what to do there. `roam.ts` alone writes and ends it; in the open city of Crash Mode a find is only an address, and `crash/run.ts` ends it when it is found. TRY AGAIN (`tasks/again.ts`) looks for an open run-up of 60 to 150 m instead of the way the car came.
- **What BOOM is for** (`crash/run.ts`): one state for the officer, the button, the marker, the clock and the plan. `giveUp()` drops a target nobody can reach any more, everywhere at once; `can()` keeps "Now!" true for two seconds. `use()` names one step, `does()` keeps five per cent in hand and is for "now", `hits()` goes to the last metre and is for saying afterwards that it was too far.
- **What holds something up is never detail.** In the world builder `det()` is only for things nobody misses from 25 m on. Wires, legs and words go into `b.whole()`. Check with `node tools/thin.mjs`.
- **Lessons.** `save.d.tutorial` has no free bit left. New lessons are words in `save.d.words` (`ui/words.ts`).
- **Trees** come from `tools/textures/sprays.py`: run it again after any full rebuild of the leaf atlas. `world/headroom.ts` takes out every tree whose crown would grow into a bridge. `join_cars.py` adds the rings that stand in for fast spokes (`wheel_blur.py`); `map_street.py` leaves them out for parked cars.

## What v0.3.1 added: rules for phones
A real iPhone threw v0.3 out. The whole story is in `docs/PHONE-v0.3.1.md`. Everything big asks `budget` in `core/tier.ts` first: `phone`, `light` (0, 1, 2) and `plain`. `?phone`, `?desk` and `?light=2` behind the address force them.
- **Measure before a release:** `node tools/phone.mjs live --limit 1300 --ask halfpics` (Safari's engine, taps PLAY; exit code 1 = killed), `count` (what the memory is made of), `steps` (what each step of loading costs). Every new big thing shows up there.
- **Everything stands on the stage** (`ui/stage.ts`), which may lie turned by a quarter. Never read `clientX`, `getBoundingClientRect` or `innerWidth` yourself: use `at()`, `rectOf()`, `stage.w`, `stage.h`. New elements go into `#stage`, size rules are `@container stage`, `vw` is `cqw`. `tests/stage.test.ts` looks after it. The stage's own CSS names (`--sl`, `--zoom` and so on) belong to nobody else.
- **Safari on Apple devices has rules of its own** (`render/apple.ts`): all three corners of a triangle carry the same `flat` value (`tests/first-corner.test.ts`); a list that changes is sent as one stretch or whole, never in thirty pieces; strides are multiples of 4 bytes. What Safari makes for us counts as memory of the page.
- **Shapes are let go** once the graphics chip has them (`render/free.ts`, `render/press.ts`). Whoever wants to read them later has to say so (`keep`). Props share their corners through a table (`world/stock.ts`), cars nobody drives lie zipped (`render/fold.ts`).
- **Pictures are packed by the phone's chip** while loading (`render/squeeze.ts`, ASTC), with plain smaller ones where that fails.
- **Sound:** unpacked it is 30 to 50 times its file. `audio/plan.ts` says what is in memory when; a new sound needs a place in `GROUPS` in `tools/audio/build.py`, and a phone stays under 25 MB (`tests/audio-memory.test.ts`, `tools/audio/held.mjs`).
- **The guard** (`core/guard.ts`) finds out whether the last page was killed and makes the next one lighter. `python3.12 tools/reload.py <build> --kill 30` plays the phone.
- Picture sizes change only when the page's size really did and rests: all of them together are 40 MB.

## What v0.4 added
**Driving by hand**
- `Car.hand` is 1 when the player drives: "Automatic driving" is off, nothing steers through `override`, the run is not in its outro. Then nothing but the thumb steers, and nothing but the buttons gives gas or brakes, in no mode. Robots and tests that go through `override` keep the rules of v0.3.1. Whoever adds a force that turns or pulls a car has to ask `hand` first (`tests/hands-on.test.ts`, and "by hand nothing steers but the thumb" in `tools/check-systems.mjs`).
- The only help left is in races: a turn that the thumb already holds bends into the arc of the street (`HAND.races` in `vehicle/corner.ts`), behind the setting "Steering help".
- `core/pedals.ts` turns taps into pedals and has no game in it: hold = gas, tap and hold = turbo, brake soft and then firm. Its times are those of the touch events, never game time. BRAKE by hand (`slows()` in `vehicle/corner.ts`, used by the car and by the banner alike): the pedal works squared and the engine brake fades into it, so 100 mph to zero takes 3.0 to 3.3 s in a RIVET, a tap of a fifth of a second 5 mph, and pressing is more than letting go in every car. Held on to a standstill it means reverse after a full second, at once with something in front of the nose. A gamepad's trigger goes all the way.
- `turnSpeed()` in `vehicle/corner.ts` is the speed the banner shows; `handSpeed()` is only its base. The banner's colour comes from the same number: `fitOf()` drives the metres that are left (`arrives()`) with half a second of reaction, 0.9 of the engine brake or 0.85 of the real pedal (`TRUST`). Yellow = letting go is needed and enough, and never for more than five seconds of rolling (`long`): from full speed into an alley the plate goes from dark to red. Red only when it is not enough any more; green only when GAS all the way to the turn is all right; in the corner the plate only gets better. Whoever changes the brakes, the engine brake or the tyres runs `tests/race-plate.test.ts`: a driver who knows nothing but the plate, through the real `Arrow` (`tests/plate-kit.ts`).
- LEFT NOW has one place, `nowAt()` (a little earlier in free roam, where no steering help makes the arc tighter), and nothing takes it: DRIFT shows as the ring on its button and as two small words. Beside the road or in front of a wall there is neither NOW nor a tick (`closed()` in `ui/hud/arrow.ts`).
- By hand a car on its wheels is never put anywhere before eight seconds without getting on (`respawn.ts`, `bank()` in `arena.ts`), and then slowly and with a word (`tests/hands-walls.test.ts`). A wall turns a car that nobody steers only half way along itself (`bent()` in `sim.ts`).
- The four springs are worked out one after the other. Left always first made the car creep 1 to 5 m to the right on 240 m: by hand the sides take turns (`stepCar()`).
- `TRACK` in `modes/form.ts` holds one number per race: how much easier the others are there, because a hand is slower than the old autopilot.
- Going back onto the road (`race.ts`, `course()`): near the missed corner, not at the best place by road. The furthest place (`high()`) is only believed where its metres were measured. A car that falls through the ground in one piece raises `Car.fallen`, and `respawn.ts` asks the mode where to: `rescue()` in `vehicles.ts` knows only the nearest road. `rivals/open.ts` believes a jump in the distance only when it lasts.
- The sign does not change its mind in the middle of a corner (`rounding()` in `vehicle/corner.ts`). By hand nothing books a corner, so that means: thumb over, car coming round, and no more than 12 m beside the way.
- A turbo ends with the car: what is held is gas when it is back on the road (`dry()` in `core/pedals.ts` for a wreck, `respawn.ts` for a car that is lifted back).

**The map**
- One map for all modes: `ui/hud/gps.ts` draws, `ui/hud/gps-data.ts` holds the outlines of streets, tracks and water as plain lines. There is no baked picture of the city any more.
- `ModeView.path` is the way for the maps, always there when there is a goal. `ModeView.route` is only the arrows on the road and has its own switch.

**Things that blow up and fall**
- One door for harm: `g.harm` (`world/harm.ts`). `blast()` is now, `later()` waits for its turn, `hit()` is one solid blow at one point. `harm.tool` names the weapon at work, so that the score knows; `harm.shot` stays true for whatever a shot has lit, however many bangs lie between: in a race nothing of that closes the course. Nobody sends `explosion` by hand.
- The conductor (`world/chain.ts`) lets one bang follow the other, every 0.34 s near the camera. Crash Mode keeps its own beat.
- **Seen, not only counted.** What the player rams or shoots at speed is thrown up, forward and out of the lane (`hurl()` in `vehicle/cookoff.ts`) and goes off a third of a second later, ahead of them. A rammed tanker drives off on its own jet. The conductor lets go first what has just been rammed, then what is in the picture (`Host.sees`); behind the player's back things within 12 m go up as one. `tests/bangs-seen.test.ts` drives through a Rush with the real camera and counts bangs in view, not bangs; `VIEW=rush,roam,race` prints tables.
- **The camera waits for a falling house** (`hang()` in `render/camera.ts`, called by `watch()` in `world/houses.ts`): in free roam and Rush, once in 12 seconds, for M and L or when several fall. It stays before the front, rises and widens until the roof lies there. Camera only; it goes with the switch for slow motion (`tests/house-seen.test.ts`).
- A blast never wrecks a car that somebody drives, and pushes it by 3 m/s at most.
- **Nothing burns between the driver and a corner.** `Sprites.hurry` (set in `fx.ts`, `needs()`: a corner nearer than 100 m, or somebody coming the other way) lets fire rise off the lane and clears a longer, higher and wider way through it, after 0.45 s instead of 0.65 s. Tyre smoke of others is thin and out of the lane from its first moment (`yield()`); the player's own is untouched. A rammed car that is due right in the lane waits up to a third of a second until it is beside it (`wait()` in `vehicle/cookoff.ts`).
- A house that falls is one line in `world/houses-list.ts`; then `node tools/lots.mjs check` and a bake. The first rule for a place is the way out: 18 m of free road or land behind the house (`RULE.out` in `tools/lib/lots.ts`, `room()`), so that nobody breaks through at 60 mph and is stopped dead a moment later. Only scaffolds lean on a wall. Its parts (`houses-kinds.ts`, `houseparts.ts`) stand in the table of props: standing or in ruins it costs no draw call. Lots are taken after the districts have built, so that nobody's dice move.
- Holes in ordinary walls are further entries of the mesh of the broken shop windows (`world/shopglass.ts`), in the order in which they came. Whoever changes that order has to change the tape as well (`Tape.unglass`). `ColliderRef.look` says what a wall is made of.
- Balconies and awnings are props that hang (`hung` in `propdefs-fronts.ts`): no collider of their own, they never touch a car.
- `tools/lib/map-hash.mjs` lists the files in `src/world` that do not change the baked map. After any other change there: `node tools/bake-map.mjs`.

**Looks** (repairs after the testers)
- A lamp's light is taken apart before it goes into the map of lamps (`tint()` in `render/gfx.ts`): as much plain light as it is bright, all the way, and its colour on top. Signs keep 45 % of their colour over half of the reach (`TINT`), so the street is as light as before and no longer pink. The full colour is in the sign itself and in the wet road.
- A part of a house between the lens and the player's car is not drawn at all (`vHide` in `midnight.ts`, worked out per part from the box that `Stock.stand()` writes above the blue of its colour; loose pieces: `Props.inWay()`). No dots over the car. Its shadow stays.
- Corners with 2 as their part byte turn about the upright axis and swing away from the car (`spin()` in `houseparts.ts`: the brushes of the car washes). It costs nothing on the processor.
- The rooms behind broken shop windows are worked out in the shader, one of four by the number of the window, without any picture. `goods()` and `shard()` soften every edge by the size of a dot, so nothing flickers at 30 m.
- One's own wreck in Crash Mode has half the soot of the others and a thin bright edge (`uRim` in `midnight.ts`, `RIM` in `vehicle/view.ts`), so that one finds it in the dark. No program more.
- While a wreck is steered (`fx.clear` above 1) there is a clear hole in fire and smoke round it (`uCarS.z`, `veil()` in `sprites.ts`). In the last look black smoke is thinner and rises faster (`Sprites.airy`).
- Glass over a picture that blurs what lies behind it (`backdrop-filter`) is plain on a turned page: Chromium cuts the blur to the pane as if it stood upright.
- The first two runs are driven in the light of the title picture (hour 18.4), so nothing jumps after PLAY.

**Weapons**
- GRAND FINALE of the player: the ring lies beyond the next corner or further on than they get in three seconds (`stage()` in `effects/finale.ts`), up to five of the eight shells find racers ahead (`prey()`, `meet()`). `tests/finale-way.test.ts` fires twenty of them in real races and the arena.
- An item that has just been picked up is not ready for 0.35 s: the button is grey, its ring fills (`fresh()` in `powerups.ts`), and a tap in that time is kept, unless rockets were being fired just before.
- The bowling ball stays in the picture (`stay()` in `ball.ts`): in front of the bonnet for the first metres, then it bends, but it goes along when the car turns. `tests/ball-seen.test.ts` counts it on both shapes of phone, buttons included.
- `ui/hud/alarm.ts` is the warning before a rocket: low, between the thumbs, with an arrow to where it comes from (`foes.from`). `ui.relief()` says in the same place, small, that it is over. The other warnings stay lines under the map.
- `weapons/weapons.ts` counts shots, aims (`aim.ts`) and says `shot`. What flies belongs to a `Shooter` (`rockets.ts`, `ball.ts`); a new weapon is a line in `defs.ts` and one more Shooter. FIRE is read by `powerups.ts`: an item from the road goes first.
- The shooter's own car feels nothing. What is hit leaves the lane and cannot be run into until it has. `foes.ts` holds the rules for rivals who shoot. No launcher in duels, in a crash run and in menus: `look()` is null there.

**Points, replay, sound**
- What a weapon wrecks pays about half of what a ram pays. Names for that come from `shotName()` in `score/labels.ts`.
- A chain of bangs climbs a ladder (`LADDER` in `score/tuning.ts`): from the second on each pays 30 more than the one before, 3, 6 and 10 move the multiplier, and one call-out sums it up when it is quiet. No call-out stands on the explosion or the house it praises: the line under the pot comes at once, the words when the roof is down.
- The tape has two rings of notes, one for the big things (wrecks, blasts, houses, giants). Read both through `tape.heard`. `Shot.on` names the fall a shot is about. The bowling balls are on the tape 30 times a second; a size below 0 is the age of a crack, and `tumble()` in `weapons/ball.ts` knows from that where the halves lie.
- Blasts choose their sound in `blast()` in `audio/wiring.ts`, by size, distance, look and kind. Loops (`gasjet`, `ball_roll`, `alarm_a`, `alarm_b`) sound for as long as somebody asks for them, plus 0.9 s. The new recordings are made of noise and sines alone (`tools/audio/boom.py`). About 28 KB are left of the 5 MB for sound files.

**Words on the screen**
- `ui/coach.ts` is one list of lessons. Without a `theme` a lesson belongs to the first run (gas, steer, turbo, fire, bank, the pink sign); every later run shows what is left of those and one theme, the first that comes up. `QUIET` (8 s) lies between two; only `urgent` ones do not wait. `gone` takes a line away the moment it is no longer true. Lines under the map: two lines, 34 letters at most (`LINES` in the layout test).
- A lesson about a button stands over it (`ui/teach.ts`, `place()`): it keeps to its half of the picture, lies on nothing in `SOLID`, and looks for its place again when `Hud.plates` changes. A new button or plate goes into both, and into `BOXES` in `tests/crowd.ts`. The pink sign waits while a bubble is up.
- FIRE shows what the next press does: `onTop()` in `ui/hud/fire.ts` has the order of `use()` in `powerups.ts`. An item with `again()` has to be in `TAKES` (`powerups/defs.ts`); a test compares them.
- Orange diamond = blows up. The pink ones in the dash are called charges.
- Names of people, cars and weapons keep their capitals because `ui.ts` hands them to `proper()` in `ui/dom.ts`.

**Saves** are version 4: `gear` (the weapon), `words`, `drives` (1 = the card "You drive now" is still to be shown; set once for every older save that has driven), `form` lowered once by 0.15 for saves from before.

**Measure:** `node tools/load.mjs` drives six times through the city and compares draw calls and triangles with the budgets of `docs/PLAN-v0.4.md`. `node tools/phone.mjs count` after PLAY may be 295 MB at most.

## Physics rules
- Fixed 60 Hz. Heavy gravity (about 2 g) for weight.
- Cars: one dynamic body, four suspension rays, tyre behaviour done as controlled velocity changes. This is easier to tune than real tyre curves and never explodes.
- Traffic follows lanes cheaply and only becomes fully physical when something hits it.
- Props are solid at low speed. If a car is about to hit one faster than its break speed, it breaks *before* contact, so the car ploughs through.
- Debris bodies come from a fixed pool.
- Each mode has a profile in `vehicle/feel.ts` (grip, speed, weight, gravity in the air, how things fly when hit). `v.def.handling` is the car's data sheet **under the profile of the moment**; `g.vehicles.defs` keeps the original. Code that needs to know how a car drives reads `v.def.handling` and is right in every mode.

## Sound rules
- Recordings are all equally loud. What a sound means decides its level (`audio/sounds.ts`), and how hard the blow was decides the rest: a tap is up to 20 dB under the worst crash.
- Nobody plays a crash. Game events report blows to `audio/hits.ts`; at the end of the frame it builds one crash per place out of thud, body, crumple, glass, second slam and debris, never twice the same.
- The loudest thing sets the roof (`Roof` in `audio/voices.ts`): engine, wind, music and small sounds step aside for as long as it lasts. Do not turn a big sound up, let it push the rest down. A new bang also pushes the tails of older ones aside, and a busy scene builds its crashes from fewer parts: the valley between two bangs is what makes them big.
- What the player himself steers into something is always heard as a crash, however busy it is. Noise further than 140 m from the camera does not count as busy. Rivals' engines together are as loud as one car, so the player hears his own gears.
- A phone plays nothing under about 250 Hz. Every low sound needs overtones.
- `audio/wiring.ts` plays one sound when time slows down and one when it runs again, however much a crash show changes its mind in between. The music goes down once with the first blow and climbs back within three seconds (`Sag` in `audio/music.ts`); the rest of the show it keeps its speed.
- In slow motion only the crash stays readable. The bed sinks to a hum and a heartbeat; the way back ends in a punch.
- Music energy: races follow speed and place, free roam the chain, crash runs the money. By day free roam swaps its chords and keeps drums and bass, everything else opens up. The loops are half a minute long: `arrange()` in `audio/music.ts` lets the band take turns so that they last two, and GO starts them at bar one.
- A new vehicle needs a voice in `CAR_VOICE` and `BOX` (`audio/gearbox.ts`), `V` (`audio/engine.ts`) and `tools/audio/engines.py`; a test says so.
- Vibration is a rhythm from `BUZZ` in `core/haptics.ts`, never a rattle.
- Nobody can hear in a test: `node tools/audio/record.mjs OUT crash:four-way race ...` records the real game, `python tools/audio/listen.py OUT` measures and draws it. Sound files come from `tools/audio/build.py` and stay under 5 MB together.

## Credit for chain reactions
Every vehicle and debris body carries `instigator` and `instigatorUntil`. Impacts copy it to whatever they hit.

## Debug API (`window.__wl`)
`seed(n)`, `teleport(x,z,heading)`, `weather({...})`, `spawn(kind,...)`, `state()`, `step(frames)`, `bot(on, style)`, `fire(setPieceId)`, `perf()`. The bot uses the same input path as a player.

## Budgets (phone)
Under 200 draw calls, 300k visible triangles, 5 ms physics. Memory, by `tools/phone.mjs count` on the title: program and objects 45 MB, lists 100, sound 25, graphics 180. `__wl.perf()` reports them.

## Saves
One JSON object in local storage with a version number. Unknown or broken saves fall back to defaults, never crash.
