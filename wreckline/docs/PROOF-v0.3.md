# TOTAL LOSS CLUB: Proof v0.3

What the machines say about version 0.3. All runs on 25 December 2026, on commit 1eeb78d (the game itself; afterwards only papers, one test limit and store pictures changed), on a computer without a graphics card. **A real iPhone was never used.**

| Check | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | no errors |
| Release builds | `npm run build`, `build:single`, `build:web` | all three build and were started once in a browser; the game loads nothing from the internet |
| Unit and simulation tests | `npx vitest run` | 140 files, 1541 passed, 0 failed (162 left out here: 158 need a browser, see the next line; the others only print tables) |
| Buttons and layout in a browser | `WL_BROWSER=1 npx vitest run` with the three `ui-` files and `crash-screen` | 158 passed, 0 failed |
| Every system in the running game | `node tools/check-systems.mjs` | 110 work, 0 do not |
| Soak (10 minutes), score, memory, modes, crash sites, chaos | `node tools/check.mjs all` | 46 passed, 0 failed |
| Store and iPhone project files | `node tools/store/check.mjs` | 0 problems, 2 left to do (your name and addresses) |

## What a picture costs

High quality, everything counted together: camera, shadows, mirror. The goal is under 200 drawing orders and under 300,000 triangles.

| Place | Drawing orders v0.2 | v0.3 | Triangles v0.2 | v0.3 |
|---|---|---|---|---|
| Downtown at night | 143 | 171 | 273,000 | 240,000 |
| Rain at night | 179 | 160 | 289,000 | 216,000 |
| Downtown by day | 139 | 151 | 272,000 | 231,000 |
| Beach town at dusk | 115 | 108 | 249,000 | 161,000 |
| Night, full speed | 146 | 139 | 315,000 | 170,000 |
| Storm in the docks | 163 | 190 | 253,000 | 238,000 |
| Garage | 30 | 33 | 60,000 | 47,000 |
| Big crash (v0.2: one moment, v0.3: the most in 88 pictures of three crashes) | 161 | 190 | 369,000 | 270,000 |

Measured while driving, too: 40 pictures of each race, driven by a robot. Races downtown go over the goal about once in ten pictures, a race in the beach town never.

| Drive | Drawing orders, middle / most | Triangles, middle / most | Pictures over 300,000 |
|---|---|---|---|
| Race downtown in the rain at night | 180 / 248 | 258,000 / 355,000 | 5 of 40 |
| Race downtown on a dry night | 163 / 221 | 228,000 / 319,000 | 4 of 40 |
| Race in the beach town by day | 132 / 172 | 197,000 / 267,000 | 0 of 40 |
| Crash at Four-Way Stop | 107 / 190 | 196,000 / 270,000 | 0 of 29 |
| Crash at Tanker Tuesday | 94 / 144 | 134,000 / 228,000 | 0 of 30 |
| Crash at Off the Rails | 119 / 168 | 164,000 / 246,000 | 0 of 29 |

**Said openly:** the city needs fewer triangles than in v0.2 everywhere, but downtown, the storm in the docks and the garage need more drawing orders than before. Only a real iPhone can tell how smooth it is.

| Size | v0.1 | v0.2 | v0.3 |
|---|---|---|---|
| The one playable file | 29 MB | 47 MB | 48 MB |
| Files inside the iPhone app | not noted | 36 MB | 38 MB |

## Driving, measured with robots
- Corners taken in four races: thumb held 98 to 100 %, let go at green 98 to 100 %, BOOST held 97 %. The second corner of a close pair: 100 % (3 % before the last repairs).
- A corner takes 3.1 s, with a perfect drift 2.4 s.
- 60 duels: middle gap at the finish 2.3 s, nine in ten under 7.1 s, the robot at the player's wheel won 36.
- A minute of free roam, 20 runs each: 121,000 points for a careful driver (middle), 130,000 for one that rams everything. In v0.2 the second one got about half.
- Automatic replay camera, 28 films on all 14 sites: 75 % of the wrecked cars are really seen when it happens (70 % before the last repairs). Something nearer than 8 m covers more than a third of the picture for 0.1 % of the time (3.2 % before).
- A wreck in a race, 160 tries: the car comes back 17 m behind its best place (middle), 95 % within 78 m, never more than 99 m. Before the last repairs: 65 m, 672 m and 856 m.
- Leaving the road for a find with the thumb held right over: 51 of 51.

## Every system

| | Area | What | Measured |
|---|---|---|---|
| works | Driving | 14 hero cars drive | rivet 0-100 in 2.3 s, pico 0-100 in 2 s, tusk 0-100 in 2.6 s, vesper 0-100 in 2.2 s, dunerat 0-100 in 2 s, ballast 0-100 in 3.1 s, switchblade 0-100 in 1.8 s... |
| works | Driving | every car feels different | rivet 204 km/h, turns 58 deg/s, 1400 kg; pico 204 km/h, turns 80 deg/s, 940 kg; tusk 192 km/h, turns 53 deg/s, 2350 kg; vesper 224 km/h, turns 55 deg/s, 1260... |
| works | Driving | boost is clearly faster | 231 234 219 249 235 204 252 213 264 228 223 218 200 205 |
| works | Driving | drift: the tail steps out | 41 degrees |
| works | Driving | jumps, air control and landing | nose moved 50 degrees |
| works | Driving | suspension moves | 19 positions in 1 s |
| works | Corner help | full lock at a crossing takes the car into the side street | 10 of 12, without help 0 of 12 |
| works | Damage | a crash dents both cars | 1 and 3 dents |
| works | Damage | parts come loose and fall off | 2 loose, 10 gone |
| works | Damage | glass breaks | 9 bursts |
| works | Damage | a broken car drives worse | 191 km/h whole, 182 km/h at 12% health |
| works | Damage | reset puts you back on the road | 0.1 s |
| works | Scoring | different tricks raise the multiplier | 1 2 3 4 5 6 |
| works | Scoring | repeating one trick pays less and less | +0.38 for six |
| works | Scoring | the timer runs |  |
| works | Scoring | BANK keeps it all | 38,280 |
| works | Scoring | letting it run out fumbles half | 19620 became 9810 |
| works | Scoring | a wreck costs the multiplier, every point is kept | x6.0 gone, 3000 kept |
| works | Scoring | banking in the last second pays 25% more |  |
| works | Scoring | hitting someone as a wreck saves it (payback) |  |
| works | Scoring | mayhem cells fill and are spent |  |
| works | Breakables | 107 kinds of street things break | of 109 kinds standing in the city |
| works | Breakables | and all stand again after a restart | 11456 standing |
| works | Breakables | driving through them breaks them | 93 in 25 s |
| works | Set pieces | 15 set pieces in the city | 4 change the route |
| works | Set pieces | Tower Crane: falls and pays | 1 landings, 87 smashed, 0 wrecked, 8395 points |
| works | Set pieces | The Atrium: falls and pays | 1 landings, 38 smashed, 0 wrecked, 5292 points |
| works | Set pieces | Overkill & Sons: falls and pays | 1 landings, 6 smashed, 3 wrecked, 30146 points, route breaker |
| works | Set pieces | Dam Gate: falls and pays | 1 landings, 15 smashed, 2 wrecked, 6212 points |
| works | Set pieces | The Last Scoop: falls and pays | 1 landings, 5 smashed, 2 wrecked, 6602 points |
| works | Set pieces | Wheel Meet Again: falls and pays | 1 landings, 75 smashed, 0 wrecked, 18525 points, route breaker |
| works | Set pieces | Forecourt West: falls and pays | 1 landings, 0 smashed, 0 wrecked, 3360 points |
| works | Set pieces | Forecourt East: falls and pays | 1 landings, 0 smashed, 0 wrecked, 3360 points |
| works | Set pieces | The Long Plank: falls and pays | 1 landings, 4 smashed, 0 wrecked, 8265 points |
| works | Set pieces | Lifting Bridge: falls and pays | 1 landings, 0 smashed, 0 wrecked, 10500 points, route breaker |
| works | Set pieces | Gantry Crane: falls and pays | 1 landings, 0 smashed, 1 wrecked, 6114 points |
| works | Set pieces | Fuel Depot: falls and pays | 1 landings, 33 smashed, 0 wrecked, 8462 points |
| works | Set pieces | Water Tower: falls and pays | 1 landings, 48 smashed, 0 wrecked, 7526 points |
| works | Set pieces | Quarry Chimney: falls and pays | 1 landings, 21 smashed, 0 wrecked, 7547 points |
| works | Set pieces | Redrock & Back Railway: falls and pays | 1 landings, 27 smashed, 2 wrecked, 18119 points, route breaker |
| works | Power-ups | 10 power-ups, each with a counter | Be in the air / Hit the sides or rear / Pin its owner against a wall / Touch anyone to pass it on / Boost away / Stay in front, or brake-check it / Stay fast... |
| works | Power-ups | SLAMMER: works and ends | lasts 0.3 s, pushed others by 23 m/s |
| works | Power-ups | SNOWPLOW: works and ends | lasts 8.8 s, pushed others by 14 m/s |
| works | Power-ups | PINBALL: works and ends | lasts 8.8 s, pushed others by 72 m/s |
| works | Power-ups | HOT POTATO: works and ends | lasts 9.0 s, pushed others by 27 m/s |
| works | Power-ups | LOVE TRAP: works and ends | lasts 4.8 s, pushed others by 79 m/s |
| works | Power-ups | BALL & PAIN: works and ends | lasts 13.8 s, pushed others by 27 m/s |
| works | Power-ups | MOON BOOTS: works and ends | lasts 7.8 s, pushed others by 15 m/s |
| works | Power-ups | RUSH HOUR: works and ends | lasts 9.8 s, pushed others by 25 m/s |
| works | Power-ups | BIG DEAL: works and ends | lasts 7.8 s, pushed others by 49 m/s |
| works | Power-ups | SPIN CYCLE: works and ends | lasts 12.8 s, pushed others by 42 m/s |
| works | Power-ups | pick-ups lie on the road, everybody grabs them | 8 by the player, 16 in all |
| works | Traffic | streets are busy | 26 cars near you |
| works | Traffic | many kinds of car | sedan taxi boxtruck hatch van mixer bus |
| works | Traffic | they stop at red lights | 263 times waiting, 0 times running it |
| works | Traffic | brake lights and indicators | 836 and 464 sightings |
| works | Traffic | they brake and honk at a blocked road | 3 honks |
| works | Traffic | a bang makes them panic | 8 changed speed at once |
| works | Traffic | crashes grow into pile-ups with your name on them | 5 wrecks in 60 s, 0 of them without touching |
| works | Rivals | 5 rivals race you | Moose, Kid Static, Nana Torque, Dex Overdraft, Prudence Vale |
| works | Rivals | the lead changes | Moose, Kid Static, You |
| works | Rivals | rivals crash too | 1 rival wrecks in 90 s |
| works | Rivals | they remember who wrecked them | Moose 1.00, Nana Torque 1.00, Kid Static 0.10, Prudence Vale 0.39, Dex Overdraft 0.67 |
| works | Sky | six kinds of weather | clear 0.2/0.0/0.0/0.0, cloudy 0.7/0.0/0.1/0.0, drizzle 0.7/0.3/0.1/0.0, rain 0.9/0.8/0.2/0.1, fog 0.6/0.0/1.0/0.0, storm 1.0/1.0/0.2/1.0 |
| works | Sky | thunder and lightning | 8 strikes a minute |
| works | Sky | rain wets the road and takes grip | grip 0.65, wet 1.00, dries to 0.00 |
| works | Sky | day and night | noon 0.00, midnight 1.00 |
| works | Sky | the clock runs while you drive | 1.50 game hours a minute |
| works | Sky | weather turns in the middle of a race | Corner Office: cloudy to rain |
| works | World | four districts in one map | candy, glasshouse, redrock, rustwater |
| works | World | 53 named roads | 26 km |
| works | World | no loading screens between them | slowest step 3 ms on this machine |
| works | World | shortcut gates, big jumps and billboards | {"billboard":53,"gate":59,"jump":23} |
| works | World | hidden places | Please Take the Lift, The Arcade, Lost Property Station, The Roofs, Staff Only, Arch 13, Under Review, Penthouse, Hillcut Tunnel, Pumpkin Corner, Shipwreck C... |
| works | World | 14 crash sites and 20 races on the map |  |
| works | World | driving through a gate counts it | gate-glass-01 |
| works | Vehicles | fourteen vehicles in the garage | RIVET, PICO, TUSK, DUNE RAT, OLD FLAME, FARE ENOUGH, VESPER, FINAL NOTICE, BALLAST, HIGH CHAIR, LAST SUPPER, NIGHT SERVICE, SWITCHBLADE, PREMIUM |
| works | Vehicles | each has a talent of its own and something it is best at |  |
| works | Vehicles | locked ones say how to get them |  |
| works | Vehicles | three goals each | Bank 100,000 points / Finish 5 races on the podium / Bank one chain of 150,000 |
| works | Vehicles | the game knows which of yours suits an event | pico, pico, ballast, premium, tusk |
| works | Side tasks | runaway: starts, runs and ends | Runaway, 41 s, ended after 47 s, lost by the bot, winning pays 40 scrap |
| works | Side tasks | cargo: starts, runs and ends | Hot Cargo, 23 s, ended after 10 s, lost by the bot, winning pays 40 scrap |
| works | Side tasks | repo: starts, runs and ends | Repo Men, 44 s, ended after 7 s, won by the bot |
| works | Side tasks | roadboss: starts, runs and ends | Road Boss, 30 s, ended after 14 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | domino: starts, runs and ends | Domino, 37 s, ended after 23 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | showtime: starts, runs and ends | Showtime, 33 s, ended after 9 s, lost by the bot, winning pays 170 scrap |
| works | Side tasks | bowling: starts, runs and ends | Overkill Lanes, 31 s, ended after 20 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | lightsout: starts, runs and ends | Lights Out, 29 s, ended after 9 s, won by the bot |
| works | Progress | a new player starts with one car |  |
| works | Progress | engine upgrade makes it faster | 204 to 223 km/h |
| works | Progress | paint can be bought | Stop Light |
| works | Progress | notoriety gives levels, cars and events | LEVEL 4, NEW EVENT: THE BOWL, NEW EVENT: LUMEN DASH, NEW CAR: PICO |
| works | Progress | every car can be earned | rivet pico tusk dunerat oldflame meter vesper towtruck ballast highchair lastsupper nightbus switchblade premium |
| works | Sound | engine, crashes and music come out of the mixer | loudest 0.23, silent samples 0 of 24 |
| works | Interface | menu screen opens | 11 buttons |
| works | Interface | events screen opens | 11 buttons |
| works | Interface | crashsites screen opens | 17 buttons |
| works | Interface | garage screen opens | 22 buttons |
| works | Interface | settings screen opens | 13 buttons |
| works | Interface | map screen opens | 11 buttons |
| works | Interface | pause really stops the game |  |
| works | Interface | four colour sets for colour-blind players | 4 |
| works | Interface | slow motion can be switched off | 1 / 0.20 |
| works | Interface | progress and settings are still there after closing the game | {"s":4321,"t":5,"l":true,"m":0.33} |
| works | Tutorial | lessons appear while you play, once | A DSteer/A DSteer / A DSteer / W SGas and Brake/W SGas and Brake / W SGas and Brake / SlammerA slam on the road: everybody near you fliesSmash things. Everyt... |
| works | Touch | left-handed swaps the sides | boost button at 747 and 7 |
| works | Touch | left thumb steers, gas is automatic | steer 1.00 held, 0.00 let go |
| works | Touch | the boost button boosts |  |
| works | Errors | nothing broke on the way |  |

## Soak, full bot playthrough and the rest

"scrap" is the money of the game, "bill" the damage in Crash Mode. The soak is 10 minutes of **game time**, run fast-forward; the races and arenas are played by the bot the same way. Nobody has played 10 minutes without a break on a real phone yet.

- no broken numbers (0)
- player never fell through the world (0)
- vehicles below the world: 0 samples
- player stuck for 10 s or more: 0 times
- memory after minute 2: 336 MB, at the end 344 MB
- banked 1289605 points
- physics step: middle 0.6 ms, 9 of 10 under 1.2 ms on this machine
- casual driver, middle of 5 runs: 145571
- aggressive driver, middle of 5 runs: 74800
- no lucky minute brings three stars by itself (400k)
- first points after 1 s
- restart takes 2 ms at worst
- heap is flat over 5 runs
- geometries are pooled
- colliders are cleaned up
- roam Midnight Rush finished after 132 s, place 0, score 264670, stars 2, wrecks 21, scrap 585
- race Glass Half Empty finished after 60 s, place 1, score 29819, stars 3, wrecks 2, scrap 485
- race Corner Office finished after 116 s, place 1, score 71820, stars 3, wrecks 15, scrap 625
- arena The Bowl finished after 196 s, place 1, score 19347, stars 3, wrecks 15, scrap 715
- race Rust Hour finished after 108 s, place 1, score 162563, stars 3, wrecks 16, scrap 595
- arena Heavy Company finished after 202 s, place 1, score 39825, stars 3, wrecks 22, scrap 810
- race Dock Block finished after 108 s, place 5, score 87206, stars 1, wrecks 6, scrap 190
- arena Overkill Invitational finished after 198 s, place 1, score 23165, stars 3, wrecks 14, scrap 705
- race Sugar Coated finished after 122 s, place 3, score 201404, stars 2, wrecks 12, scrap 385
- arena Foul Weather Friends finished after 196 s, place 1, score 21914, stars 3, wrecks 19, scrap 750
- race Pier Pressure finished after 136 s, place 3, score 237671, stars 2, wrecks 8, scrap 395
- race Red Eye finished after 166 s, place 2, score 284651, stars 2, wrecks 21, scrap 570
- race Loose Gravel finished after 68 s, place 1, score 87464, stars 3, wrecks 8, scrap 510
- race The Write-Off finished after 148 s, place 1, score 151981, stars 3, wrecks 11, scrap 770
- 14 of 14 crash sites are in the city
- crash Four-Way Stop bill $96,746,270, medal bronze, 2 blasts, 2 plan steps, 21 s
- crash Window Shopping bill $123,414,350, medal none, 2 blasts, 2 plan steps, 20 s
- crash Level Five bill $129,862,390, medal none, 2 blasts, 2 plan steps, 21 s
- crash Off-Ramp bill $375,682,175, medal gold, 3 blasts, 2 plan steps, 24 s
- crash Tanker Tuesday bill $240,323,053, medal silver, 2 blasts, 3 plan steps, 19 s
- crash Mind the Gap bill $429,686,306, medal gold, 2 blasts, 3 plan steps, 21 s
- crash Return to Sender bill $273,617,500, medal silver, 2 blasts, 3 plan steps, 20 s
- crash Checkout Time bill $265,846,312, medal silver, 2 blasts, 3 plan steps, 20 s
- crash Off the Rails bill $443,585,020, medal gold, 2 blasts, 3 plan steps, 20 s
- crash Gravel Business bill $442,050,694, medal gold, 2 blasts, 3 plan steps, 20 s
- crash Wheel of Misfortune bill $214,223,684, medal silver, 2 blasts, 3 plan steps, 22 s
- crash Brain Freeze bill $442,492,848, medal gold, 3 blasts, 3 plan steps, 20 s
- crash Pier Pressure bill $286,121,640, medal gold, 2 blasts, 2 plan steps, 22 s
- crash Rush Hour bill $154,775,251, medal bronze, 2 blasts, 2 plan steps, 21 s
- three minutes of random buttons, no broken numbers
- page errors: 0
