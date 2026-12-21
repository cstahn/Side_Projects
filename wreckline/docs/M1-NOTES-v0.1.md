# M1 integration notes v0.1 (lead's eyes, real game)

Good: city, wet road, neon, HUD, chain, crane prompt and debris already look like a finished game.

| # | Owner | Problem | Wanted |
|---|---|---|---|
| 1 | effects | Drift and boost smoke lit by underglow becomes a white-blue fog that hides the car | A third of the brightness, capped cover, faded near the camera and in front of the player's car |
| 2 | sky | Haze lifts the blacks | Clear midnight = deep contrast. Haze only for the fog preset |
| 3 | sky | Runs start in drizzle | Start clear with damp roads, weather arrives later |
| 4 | effects | Explosions near the camera fill the screen | No more than 0.3 s |
| 5 | props | 155k prop triangles in the first view | '_lo' meshes, tighter cull, shadows only near. Under 60k |
| 6 | props | Lamps stay lit after their post falls | `g.gfx.lampsOff(prop)` and `lampsRestore()` |
| 7 | UI | Horn button covers row 2 of the standings | Move it |
| 8 | UI | Action labels and +points overlap each other | Queue or merge |
| 9 | UI | "STEER" hint sits on the car for the whole run | Low, once, gone when done |
| 10 | UI | Set-piece button covers the car | Right thumb side on touch |
| 11 | UI | "Tower Crane" call-out too big and mixed case | Caps, upper third, smaller |
