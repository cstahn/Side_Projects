# TOTAL LOSS CLUB: Vehicles v0.1

*Asked for by the owner: "Lots of vehicles with different attributes, I hope for different tasks and unlocks?"*

Fourteen vehicles. Each one **drives differently**, has **one talent** (a rule only it has), is **best at one thing**, is **unlocked by its own task**, and has **three goals of its own** once you own it.

| id | Name | What it is | Talent (one line in the garage) | Best at | Unlock task (or level) |
|---|---|---|---|---|---|
| rivet | RIVET | Muscle coupe | **SECOND WIND** Chains last a second longer | Anything | Yours from the start |
| pico | PICO | Angry hatchback | **SIDEWAYS** Drifts fill the boost twice as fast | City circuits | Reach level 3 |
| tusk | TUSK | Lifted pickup | **BULLDOZER** Hardly slows down when it rams traffic | Midnight Rush | Wreck 60 cars in traffic (7) |
| dunerat | DUNE RAT | Roll-cage buggy | **MOUNTAIN GOAT** Dirt and sand cost no grip, jumps pay double | Dirt tracks | Land 8 big jumps (11) |
| oldflame | OLD FLAME | Open hot rod, engine out | **HOT START** A perfect start adds a free shot; boost kicks harder, burns faster | Duels and sprints | Win 5 duels (13) |
| meter | FARE ENOUGH | Taxi that has had enough | **RIGHT OF WAY** Side tasks come more often and pay double | Side tasks | Finish 10 side tasks (15) |
| vesper | VESPER | Long, sleek GT | **SLIPSTREAM** Drafting charges twice as fast | Ring road races | Win 5 races (17) |
| towtruck | FINAL NOTICE | Repo tow truck | **REPOSSESSED** A rival you wreck hands over boost and item; pursuit leaves you alone | Rivals and pursuit | Win the Repo Men job 3 times (19) |
| ballast | BALLAST | Armoured bank van | **BANK VAULT** Walls never wreck it | Demolition Arena | 2 stars in 2 arena events (22) |
| highchair | HIGH CHAIR | Monster truck | **UPSTAIRS** Drives over cars and flattens them | Arena, dirt tracks | Take the gate on 6 of the 9 dirt tracks (24) |
| lastsupper | LAST SUPPER | Ice cream truck | **SPRINKLES** Every fifth wreck drops an item | Free Roam | Find 45 hidden things (26) |
| nightbus | NIGHT SERVICE | Night bus, 11 m long | **LONG VEHICLE** Cars you wreck in one sweep pay half as much again | Crash Mode crossings | Silver at 4 crash sites (28) |
| switchblade | SWITCHBLADE | Flat wedge | **SCOOP** Traffic goes over the nose and does not stop you | Three-star hunting | 3 stars in 12 events (30) |
| premium | PREMIUM | Fuel tanker, 10 m long | **DO NOT SMOKE** Its own wreck blows up, twice the size, without waiting | Crash Mode gold | Gold at 5 crash sites (32) |

The number in brackets is the level that also unlocks it, so nobody is ever stuck. Beating a rival three times still wins their car at once.

## Rules
1. **Talents are true everywhere** (race, arena, crash, roam) and small enough that every race can be won with every car up to about its level. The big ones (bus, tanker) may lose sprints. That is the joke.
2. **Goals:** three per vehicle, easy, medium, hard, in the thing it is best at. Counted only while driving it, kept in the save, a short word on screen when progress is made. Reward: scrap for the first two, an exclusive paint job for all three.
3. **The garage** shows for each vehicle: name, one line, four bars, talent, best at. Locked: the task with a progress bar. Owned: the three goals.
4. **No purchase, no chance, no timer.** Everything is earned by playing.
5. Damage works on all: dents, loose parts, glass, lost doors and wheels where the model has them. On the car the player is driving, a loose bonnet or boot lid opens 20 degrees at most (`LID` in `damage.ts`), so it never hides the road; wrecks and other cars show it wide open.
6. The world still counts traffic taxis, buses and tankers as traffic; the player's versions are separate models with their own colours (player paint applies).

## Sizes (metres: half width, half height, half length)
| id | half | wheelbase front / rear axle z | mass |
|---|---|---|---|
| oldflame | 0.92, 0.55, 2.05 | -1.35 / 1.30, fat rear wheels | 1050 |
| meter | 0.92, 0.60, 2.35 | -1.36 / 1.36 | 1500 |
| towtruck | 1.06, 0.95, 2.95 | -1.80 / 1.55, crane and hook behind | 3100 |
| highchair | 1.25, 1.05, 2.45 | -1.55 / 1.55, wheel radius 0.85 | 4200 |
| nightbus | 1.25, 1.35, 5.20 | -3.55 / 2.80 | 8500 |
| premium | 1.22, 1.40, 4.60 | -3.30 / 2.60 | 9000 |

### Block-out numbers for `defs.ts` (final, from cars-art; the table above did not change)
Track is wheel centre to wheel centre. `clear` is the underside of the collision box above the ground. Mesh names are the ids, plus `<id>_lo`.

| id | clear | track | wheel radius | note |
|---|---|---|---|---|
| oldflame | 0.26 | 1.44 | 0.40 | front drawn 0.36, rear 0.44 (rivet does the same) |
| meter | 0.28 | 1.58 | 0.37 | |
| towtruck | 0.40 | 1.76 | 0.46 | |
| highchair | 0.75 | 1.90 | 0.85 | body floor at 1.70 m, so steered tyres clear it |
| nightbus | 0.32 | 2.02 | 0.48 | |
| premium | 0.36 | 2.02 | 0.54 | two axles only, so every wheel turns |
