# WRECKLINE: Map plan v0.1 (for Milestone 3)

Splinter Bay. 2 km x 2 km, x = east, z = south, centre (0, 0). North is up on the map.

```
 z=-1000 ┌───────────────── mountains, stars ─────────────────┐
         │   REDROCK (canyon)      mesas, motel, quarry bowl    │
         │        x -650..1000, z -1000..-380                   │
  -380   ├──── foothills ────┬───────────────────┬──── cliffs ──┤
         │                   │   GLASSHOUSE      │              │
         │  river mouth      │   downtown        │  reservoir   │
         │                   │ x -360..360       │  hill road   │
   +340  │                   │ z -330..330       │              │
         │  RUSTWATER (docks)├───────────────────┴──────────────┤
         │  x -1000..-330    │     CANDY COAST (boardwalk)       │
         │  z -150..900      │     x -300..950, z 380..850       │
  +1000  └──────────────── sea, ships, bridge lights ───────────┘
```

## The Wreckline (ring road)
About 5.4 km, 2+2 lanes, wide, fast, mostly raised or cut into rock, lit in sodium orange. It passes through all four districts and each district meets it at two junctions. It is the backbone for cross-city races.

## Heights
Docks and coast 2 m above the sea (sea level y = -2). Downtown on a flat shelf at y = 0 with its raised expressway at y = 8. Redrock climbs from 5 m to 90 m with banked roads. A reservoir hill in the east links Redrock to the coast with hairpins and one enormous jump.

## District briefs
| District | Roads | Signature run | Set pieces (at least two each) | Hidden or shortcut |
|---|---|---|---|---|
| Glasshouse | Grid plus one diagonal avenue, raised expressway, car-park spirals | Diagonal avenue with ramps | Tower crane; glass atrium; rooftop sign (Route Breaker) | Subway tunnel, plaza cut, roof-to-roof jump |
| Rustwater | Wide quays, container alleys, lifting bridge | Lifting bridge jump over the ship canal | Gantry crane; fuel depot; bridge (Route Breaker) | Dry dock, through the ship's hold |
| Redrock | Sweepers, canyon floor, cliff road, dirt cuts | Cliff descent with the rail trestle | Water tower; rail trestle (Route Breaker); quarry chimney | Mine tunnel, the Bowl arena in the quarry |
| Candy Coast | Beach boulevard, narrow old lanes, pier | Boulevard then onto the pier | Ferris wheel that rolls away (Route Breaker); giant ice-cream cone; pier collapse | Under the pier, storm drain |

Total: 11 set pieces, 4 of them Route Breakers.

## Collectibles
40 billboards (10 per district), 40 gates, 12 big jumps.

## Budgets
Each district: under 160k static triangles in total, under 25 visible chunks from any road, built in under 500 ms on a laptop.
