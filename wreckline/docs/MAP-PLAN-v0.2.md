# TOTAL LOSS CLUB: Map plan v0.2

*v0.2 fixes the coordinates. The numbers live in `src/world/districts/plan.ts`; that file wins if they differ.*

Splinter Bay. 2 km x 2 km, x = east, z = south, centre crossing at (0, 0). North is up on the map.

```
 z=-1000 ┌───────────── rim mountains, stars ───────────────────┐
         │  REDROCK canyon: mesas, motel, trestle, quarry bowl   │
         │                                              bRockHill│
  -400   ├─rNW───────── rN (Write-Off ring) ─────rNE──┐          │
         │  │                                          │  HILL   │
 bDocks  │  │            GLASSHOUSE                    rE reservoir,
  Rock   │ rW              downtown                    │ hairpins,│
         │  │                                          │ mega jump│
  +400   │ rSW ──────────── rS ──────────────────rSE───┤          │
         │RUSTWATER  docks, canal │ CANDY COAST        bHillCoast │
         │        bDocksCoast     │ boulevard, old town, pier     │
  +850   └────────── sea, ships, bridge lights, horizon ──────────┘
```

## The Write-Off (ring)
Closed loop of about 3.6 km around downtown, 2+2 wide lanes with a central barrier that has gaps, sodium lamps, long bends taken flat out. Partly on viaducts, partly in cuttings, with one tunnel. Eight nodes (rW rNW rN rNE rE rSE rS rSW) join it to the districts. It has its own billboard gantries and the "Rush Hour" crash site.

## Region briefs
| Region | Character | Roads | Set pieces | Shortcuts and secrets |
|---|---|---|---|---|
| **Glasshouse** (inside the ring) | Exists: 3x3 core. Grow it to the ring: a diagonal avenue (Fountain Avenue, rNE to rSW through the core's edge), a theatre strip, an office district with a glass atrium, a low brick quarter, a rail yard edge | 6 links to the ring | Tower crane (exists), glass atrium, rooftop sign "OVERKILL & SONS" (Route Breaker) | Subway tunnel you can drive, plaza cut, roof-to-roof jump, stairs |
| **Rustwater** (west) | Container port, canal, flare stacks, oily teal water, sodium and green light | Wide quays, container alleys, canal road, lifting bridge | Gantry crane with container stacks, fuel depot, lifting bridge (Route Breaker) | Dry dock ramp, through the ship's hold, warehouse drive-through |
| **Redrock** (north) | Moonlit canyon, motel neon, mesas, stars | Sweeping canyon road, cliff road, dirt cuts, canyon floor | Water tower, rail trestle (Route Breaker), quarry chimney | Mine tunnel, arroyo jump, **the Bowl** (arena) in the quarry |
| **Candy Coast** (south) | Art-deco pastels in neon, palms, pier fairground, beach | Beach boulevard, tight old-town lanes, pier deck | Ferris wheel that rolls away (Route Breaker), giant ice-cream cone, pier collapse | Under the pier, storm drain, beach run |
| **Reservoir hill** (east) | Dark forest road, dam, look-out with the whole city lit below | Hairpins, dam crest, long straight down | Dam gate (water rushes down the spillway) | Mega jump from the look-out over the ring into downtown |

## Must-haves per region
- Every road wide enough for two cars to pass at speed (12 m minimum, main roads 20 to 24 m). No dead ends on main roads. Several ways between any two points.
- Real smashables on every racing line. At least one big jump, one alley or off-road cut per 400 m of main road.
- 10 billboards, 10 gates, 3 big jumps registered as collectibles (hill: 2 of each).
- The crash sites listed in RACE-AND-CRASH-v0.2.md, with run-up, target placement and guide shots as data.
- At least 6 named race checkpoint spots at memorable places.

## Budgets per region
Under 160k static triangles, under 25 visible chunks from any point, build under 400 ms on a laptop, props 400 to 900.
