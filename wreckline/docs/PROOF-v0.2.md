# TOTAL LOSS CLUB: Proof v0.2

What the machines say about version 0.2. All runs on 24 December 2026, on commit 1a0532b, on a computer without a graphics card. **A real iPhone was never used.**

| Check | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | no errors |
| Release builds | `npm run build`, `build:single`, `build:web` | all three build and were started once in a browser; the game loads nothing from the internet |
| Unit and simulation tests | `npx vitest run` | 95 files, 1345 passed, 0 failed (120 left out here: 118 need a browser, see the next line; 2 only print tables) |
| Buttons and layout in a browser | `WL_BROWSER=1 npx vitest run` with the two `ui-` files and `crash-screen` | 118 passed, 0 failed |
| Every system in the running game | `node tools/check-systems.mjs` | 110 work, 0 do not |
| Soak (10 minutes), score, memory, modes, crash sites, chaos | `node tools/check.mjs all` | 46 passed, 0 failed |
| Store and iPhone project files | `node tools/store/check.mjs` | 0 problems, 2 left to do (your name and addresses) |

## What a picture costs

Measured at eight places (high quality, everything counted together: camera, shadows, mirror). The goal is under 200 drawing orders and under 300,000 triangles.

| Place | Drawing orders | Triangles |
|---|---|---|
| Downtown at night | 143 | 273,000 |
| Rain at night | 179 | 289,000 |
| Downtown by day | 139 | 272,000 |
| Beach town at dusk | 115 | 249,000 |
| Night, full speed | 146 | 315,000 |
| Storm in the docks | 163 | 253,000 |
| Garage | 30 | 60,000 |
| Middle of a big crash | 161 | 369,000 |

**Said openly:** the two busiest pictures go over 300,000 when shadows are counted (280,000 and 323,000 without them). A race downtown in the rain does the same for much of the time. What that means on an iPhone, only a real one can tell. The game measures its own speed and lowers sharpness and detail when it gets slow.

| Size | v0.1 | v0.2 |
|---|---|---|
| The one playable file | 29 MB | 47 MB |
| Files inside the iPhone app | not noted | 36 MB |

## Every system

| | Area | What | Measured |
|---|---|---|---|
| works | Driving | 14 hero cars drive | rivet 0-100 in 2.3 s, pico 0-100 in 2 s, tusk 0-100 in 2.6 s, vesper 0-100 in 2.2 s, dunerat 0-100 in 2 s, ballast 0-100 in 3.1 s, switchblade 0-100 in 1.8 s... |
| works | Driving | every car feels different | rivet 204 km/h, turns 58 deg/s, 1400 kg; pico 204 km/h, turns 80 deg/s, 940 kg; tusk 192 km/h, turns 53 deg/s, 2350 kg; vesper 224 km/h, turns 55 deg/s, 1260... |
| works | Driving | boost is clearly faster | 231 234 219 249 235 204 252 213 264 228 223 218 200 205 |
| works | Driving | drift: the tail steps out | 41 degrees |
| works | Driving | jumps, air control and landing | nose moved 50 degrees |
| works | Driving | suspension moves | 19 positions in 1 s |
| works | Corner help | full lock at a crossing takes the car into the side street | 11 of 12, without help 0 of 12 |
| works | Damage | a crash dents both cars | 1 and 3 dents |
| works | Damage | parts come loose and fall off | 2 loose, 10 gone |
| works | Damage | glass breaks | 9 bursts |
| works | Damage | a broken car drives worse | 191 km/h whole, 152 km/h at 12% health |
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
| works | Breakables | 104 kinds of street things break | of 104 kinds standing in the city |
| works | Breakables | and all stand again after a restart | 10227 standing |
| works | Breakables | driving through them breaks them | 77 in 25 s |
| works | Set pieces | 15 set pieces in the city | 4 change the route |
| works | Set pieces | Tower Crane: falls and pays | 1 landings, 90 smashed, 0 wrecked, 4375 points |
| works | Set pieces | The Atrium: falls and pays | 1 landings, 39 smashed, 0 wrecked, 2665 points |
| works | Set pieces | Overkill & Sons: falls and pays | 1 landings, 13 smashed, 3 wrecked, 12606 points, route breaker |
| works | Set pieces | Dam Gate: falls and pays | 1 landings, 15 smashed, 1 wrecked, 2631 points |
| works | Set pieces | The Last Scoop: falls and pays | 1 landings, 3 smashed, 2 wrecked, 2970 points |
| works | Set pieces | Wheel Meet Again: falls and pays | 1 landings, 63 smashed, 0 wrecked, 7997 points, route breaker |
| works | Set pieces | Forecourt West: falls and pays | 1 landings, 0 smashed, 0 wrecked, 1190 points |
| works | Set pieces | Forecourt East: falls and pays | 1 landings, 0 smashed, 0 wrecked, 1190 points |
| works | Set pieces | The Long Plank: falls and pays | 1 landings, 4 smashed, 0 wrecked, 3770 points |
| works | Set pieces | Lifting Bridge: falls and pays | 1 landings, 0 smashed, 0 wrecked, 4025 points, route breaker |
| works | Set pieces | Gantry Crane: falls and pays | 1 landings, 0 smashed, 1 wrecked, 2563 points |
| works | Set pieces | Fuel Depot: falls and pays | 1 landings, 31 smashed, 0 wrecked, 4304 points |
| works | Set pieces | Water Tower: falls and pays | 1 landings, 49 smashed, 0 wrecked, 3996 points |
| works | Set pieces | Quarry Chimney: falls and pays | 1 landings, 21 smashed, 0 wrecked, 3660 points |
| works | Set pieces | Redrock & Back Railway: falls and pays | 1 landings, 28 smashed, 2 wrecked, 8021 points, route breaker |
| works | Power-ups | 10 power-ups, each with a counter | Be in the air / Hit the sides or rear / Pin its owner against a wall / Touch anyone to pass it on / Boost away / Stay in front, or brake-check it / Stay fast... |
| works | Power-ups | SLAMMER: works and ends | lasts 0.3 s, pushed others by 27 m/s |
| works | Power-ups | SNOWPLOW: works and ends | lasts 8.8 s, pushed others by 14 m/s |
| works | Power-ups | PINBALL: works and ends | lasts 8.8 s, pushed others by 72 m/s |
| works | Power-ups | HOT POTATO: works and ends | lasts 9.0 s, pushed others by 27 m/s |
| works | Power-ups | LOVE TRAP: works and ends | lasts 4.8 s, pushed others by 79 m/s |
| works | Power-ups | BALL & PAIN: works and ends | lasts 13.8 s, pushed others by 29 m/s |
| works | Power-ups | MOON BOOTS: works and ends | lasts 7.8 s, pushed others by 14 m/s |
| works | Power-ups | RUSH HOUR: works and ends | lasts 9.8 s, pushed others by 24 m/s |
| works | Power-ups | BIG DEAL: works and ends | lasts 7.8 s, pushed others by 48 m/s |
| works | Power-ups | SPIN CYCLE: works and ends | lasts 12.8 s, pushed others by 46 m/s |
| works | Power-ups | pick-ups lie on the road, everybody grabs them | 5 by the player, 14 in all |
| works | Traffic | streets are busy | 26 cars near you |
| works | Traffic | many kinds of car | sedan taxi boxtruck hatch van mixer |
| works | Traffic | they stop at red lights | 203 times waiting, 0 times running it |
| works | Traffic | brake lights and indicators | 713 and 523 sightings |
| works | Traffic | they brake and honk at a blocked road | 2 honks |
| works | Traffic | a bang makes them panic | 8 changed speed at once |
| works | Traffic | crashes grow into pile-ups with your name on them | 12 wrecks in 60 s, 2 of them without touching |
| works | Rivals | 5 rivals race you | Nana Torque, Dex Overdraft, Moose, Prudence Vale, Kid Static |
| works | Rivals | the lead changes | Nana Torque, You, Prudence Vale |
| works | Rivals | rivals crash too | 2 rival wrecks in 90 s |
| works | Rivals | they remember who wrecked them | Prudence Vale 0.39, Moose 1.00, Dex Overdraft 0.67, Nana Torque 1.00 |
| works | Sky | six kinds of weather | clear 0.2/0.0/0.0/0.0, cloudy 0.7/0.0/0.1/0.0, drizzle 0.7/0.3/0.1/0.0, rain 0.9/0.8/0.2/0.1, fog 0.6/0.0/1.0/0.0, storm 1.0/1.0/0.2/1.0 |
| works | Sky | thunder and lightning | 8 strikes a minute |
| works | Sky | rain wets the road and takes grip | grip 0.65, wet 1.00, dries to 0.00 |
| works | Sky | day and night | noon 0.00, midnight 1.00 |
| works | Sky | the clock runs while you drive | 1.50 game hours a minute |
| works | Sky | weather turns in the middle of a race | Corner Office: cloudy to rain |
| works | World | four districts in one map | candy, glasshouse, redrock, rustwater |
| works | World | 53 named roads | 26 km |
| works | World | no loading screens between them | slowest step 2 ms on this machine |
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
| works | Side tasks | cargo: starts, runs and ends | Hot Cargo, 23 s, ended after 17 s, lost by the bot, winning pays 40 scrap |
| works | Side tasks | repo: starts, runs and ends | Repo Men, 44 s, ended after 8 s, won by the bot |
| works | Side tasks | roadboss: starts, runs and ends | Road Boss, 29 s, ended after 15 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | domino: starts, runs and ends | Domino, 37 s, ended after 41 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | showtime: starts, runs and ends | Showtime, 24 s, ended after 28 s, lost by the bot, winning pays 45 scrap |
| works | Side tasks | bowling: starts, runs and ends | Overkill Lanes, 31 s, ended after 29 s, won by the bot |
| works | Side tasks | lightsout: starts, runs and ends | Lights Out, 29 s, ended after 5 s, won by the bot |
| works | Progress | a new player starts with one car |  |
| works | Progress | engine upgrade makes it faster | 204 to 223 km/h |
| works | Progress | paint can be bought | Stop Light |
| works | Progress | notoriety gives levels, cars and events | LEVEL 4, NEW CAR: PICO, NEW EVENT: THE BOWL, NEW EVENT: RUST HOUR, NEW PAINT: BRUISED PLUM |
| works | Progress | every car can be earned | rivet pico tusk dunerat oldflame meter vesper towtruck ballast highchair lastsupper nightbus switchblade premium |
| works | Sound | engine, crashes and music come out of the mixer | loudest 0.20, silent samples 0 of 24 |
| works | Interface | menu screen opens | 8 buttons |
| works | Interface | events screen opens | 11 buttons |
| works | Interface | crashsites screen opens | 17 buttons |
| works | Interface | garage screen opens | 21 buttons |
| works | Interface | settings screen opens | 13 buttons |
| works | Interface | map screen opens | 9 buttons |
| works | Interface | pause really stops the game |  |
| works | Interface | four colour sets for colour-blind players | 4 |
| works | Interface | slow motion can be switched off | 1 / 0.20 |
| works | Interface | progress and settings are still there after closing the game | {"s":4321,"t":5,"l":true,"m":0.33} |
| works | Tutorial | lessons appear while you play, once | A DSteer/A DSteer / A DSteer / EnterCrash: Four-Way Stop/EnterCrash: Four-Way Stop / EnterRace: Glass Half Empty/EnterRace: Glass Half Empty / EnterRace: Gla... |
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
- memory after minute 2: 318 MB, at the end 330 MB
- banked 793399 points
- physics step: middle 0.7 ms, 9 of 10 under 1.3 ms on this machine
- casual driver, middle of 5 runs: 98575
- aggressive driver, middle of 5 runs: 49132
- no lucky minute is worth more than 300k
- first points after 1.8 s
- restart takes 2 ms at worst
- heap is flat over 5 runs
- geometries are pooled
- colliders are cleaned up
- roam Midnight Rush finished after 134 s, place 0, score 155238, stars 1, wrecks 29, scrap 515
- race Glass Half Empty finished after 60 s, place 1, score 73144, stars 3, wrecks 8, scrap 525
- race Corner Office finished after 74 s, place 1, score 52103, stars 3, wrecks 2, scrap 485
- arena The Bowl finished after 194 s, place 1, score 9104, stars 3, wrecks 9, scrap 670
- race Rust Hour finished after 92 s, place 1, score 228993, stars 3, wrecks 22, scrap 530
- arena Heavy Company finished after 196 s, place 1, score 13821, stars 3, wrecks 11, scrap 680
- race Dock Block finished after 44 s, place 1, score 29896, stars 3, wrecks 2, scrap 480
- arena Overkill Invitational finished after 198 s, place 1, score 12110, stars 3, wrecks 13, scrap 695
- race Sugar Rush finished after 108 s, place 1, score 201527, stars 3, wrecks 18, scrap 600
- arena Foul Weather Friends finished after 194 s, place 1, score 5689, stars 2, wrecks 5, scrap 535
- race Pier Pressure finished after 104 s, place 2, score 131506, stars 2, wrecks 5, scrap 415
- race Red Eye finished after 160 s, place 2, score 326960, stars 2, wrecks 20, scrap 540
- race Loose Gravel finished after 70 s, place 5, score 72168, stars 1, wrecks 5, scrap 160
- race The Write-Off finished after 184 s, place 2, score 212611, stars 2, wrecks 18, scrap 650
- 14 of 14 crash sites are in the city
- crash Four-Way Stop bill $20,959,015, medal bronze, 2 blasts, 2 plan steps, 21 s
- crash Window Shopping bill $303,859,284, medal gold, 2 blasts, 3 plan steps, 20 s
- crash Level Five bill $80,000,000, medal silver, 2 blasts, 3 plan steps, 20 s
- crash Off-Ramp bill $65,577,112, medal bronze, 2 blasts, 2 plan steps, 24 s
- crash Tanker Tuesday bill $39,396,385, medal bronze, 2 blasts, 2 plan steps, 20 s
- crash Mind the Gap bill $91,034,143, medal silver, 2 blasts, 2 plan steps, 21 s
- crash Return to Sender bill $193,512,978, medal gold, 2 blasts, 3 plan steps, 20 s
- crash Checkout Time bill $176,150,800, medal silver, 2 blasts, 3 plan steps, 20 s
- crash Off the Rails bill $159,845,326, medal silver, 2 blasts, 3 plan steps, 21 s
- crash Gravel Business bill $285,485,309, medal gold, 2 blasts, 3 plan steps, 21 s
- crash Wheel of Misfortune bill $117,703,841, medal silver, 2 blasts, 2 plan steps, 23 s
- crash Brain Freeze bill $211,617,909, medal silver, 3 blasts, 3 plan steps, 20 s
- crash Pier Pressure bill $75,752,144, medal bronze, 2 blasts, 2 plan steps, 22 s
- crash Rush Hour bill $223,564,570, medal gold, 2 blasts, 3 plan steps, 21 s
- three minutes of random buttons, no broken numbers
- page errors: 0
