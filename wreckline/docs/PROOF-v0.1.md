# TOTAL LOSS CLUB: Proof v0.1

What the machines say about the release candidate. All runs on 23 December 2026, on commit 578c31d, on a computer without a graphics card. **A real iPhone was never used.**

| Check | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | no errors |
| Release builds | `npm run build`, `build:single`, `build:web` | all three build; the game loads nothing from the internet |
| Unit and simulation tests | `npx vitest run` | 83 files, 1225 passed, 0 failed (94 left out here: 92 need a browser, see the next line; 2 only print tables) |
| Buttons and layout in a browser | `WL_BROWSER=1 npx vitest run tests/ui-buttons.test.ts tests/ui-layout.test.ts` | 92 passed, 0 failed |
| Every system in the running game | `node tools/check-systems.mjs` | 110 work, 0 do not |
| Soak, score, memory, modes, crash sites, chaos | `node tools/check.mjs all` | 46 passed, 0 failed |
| Store and iPhone project files | `node tools/store/check.mjs` | 0 problems, 2 left to do (your name and addresses) |

## Every system

| | Area | What | Measured |
|---|---|---|---|
| works | Driving | 14 hero cars drive | rivet 0-100 in 2.3 s, pico 0-100 in 2 s, tusk 0-100 in 2.6 s, vesper 0-100 in 2.2 s, dunerat 0-100 in 2 s, ballast 0-100 in 3.1 s, switchblade 0-100 in 1.8 s, l... |
| works | Driving | every car feels different | rivet 204 km/h, turns 58 deg/s, 1400 kg; pico 204 km/h, turns 80 deg/s, 940 kg; tusk 192 km/h, turns 53 deg/s, 2350 kg; vesper 224 km/h, turns 55 deg/s, 1260 kg... |
| works | Driving | boost is clearly faster | 231 234 219 249 235 204 252 213 264 228 223 218 200 205 |
| works | Driving | drift: the tail steps out | 41 degrees |
| works | Driving | jumps, air control and landing | nose moved 50 degrees |
| works | Driving | suspension moves | 19 positions in 1 s |
| works | Corner help | full lock at a crossing takes the car into the side street | 10 of 12, without help 0 of 12 |
| works | Damage | a crash dents both cars | 1 and 3 dents |
| works | Damage | parts come loose and fall off | 1 loose, 10 gone |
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
| works | Breakables | 80 kinds of street things break | of 80 kinds standing in the city |
| works | Breakables | and all stand again after a restart | 8609 standing |
| works | Breakables | driving through them breaks them | 37 in 25 s |
| works | Set pieces | 15 set pieces in the city | 4 change the route |
| works | Set pieces | Tower Crane: falls and pays | 1 landings, 99 smashed, 0 wrecked, 4473 points |
| works | Set pieces | The Atrium: falls and pays | 1 landings, 37 smashed, 0 wrecked, 2400 points |
| works | Set pieces | Overkill & Sons: falls and pays | 1 landings, 4 smashed, 6 wrecked, 14280 points, route breaker |
| works | Set pieces | Dam Gate: falls and pays | 1 landings, 15 smashed, 2 wrecked, 2772 points |
| works | Set pieces | The Last Scoop: falls and pays | 1 landings, 3 smashed, 0 wrecked, 2153 points |
| works | Set pieces | Wheel Meet Again: falls and pays | 1 landings, 62 smashed, 0 wrecked, 7995 points, route breaker |
| works | Set pieces | Forecourt West: falls and pays | 1 landings, 0 smashed, 0 wrecked, 1190 points |
| works | Set pieces | Forecourt East: falls and pays | 1 landings, 0 smashed, 0 wrecked, 1190 points |
| works | Set pieces | The Long Plank: falls and pays | 1 landings, 4 smashed, 0 wrecked, 3770 points |
| works | Set pieces | Lifting Bridge: falls and pays | 1 landings, 0 smashed, 0 wrecked, 4025 points, route breaker |
| works | Set pieces | Gantry Crane: falls and pays | 1 landings, 0 smashed, 2 wrecked, 2510 points |
| works | Set pieces | Fuel Depot: falls and pays | 1 landings, 33 smashed, 0 wrecked, 4378 points |
| works | Set pieces | Water Tower: falls and pays | 1 landings, 48 smashed, 0 wrecked, 3851 points |
| works | Set pieces | Quarry Chimney: falls and pays | 1 landings, 23 smashed, 0 wrecked, 3808 points |
| works | Set pieces | Redrock & Back Railway: falls and pays | 1 landings, 28 smashed, 2 wrecked, 7946 points, route breaker |
| works | Power-ups | 10 power-ups, each with a counter | Be in the air / Hit the sides or rear / Pin its owner against a wall / Touch anyone to pass it on / Boost away / Stay in front, or brake-check it / Stay fast an... |
| works | Power-ups | SLAMMER: works and ends | lasts 0.3 s, pushed others by 19 m/s |
| works | Power-ups | SNOWPLOW: works and ends | lasts 8.8 s, pushed others by 14 m/s |
| works | Power-ups | PINBALL: works and ends | lasts 8.8 s, pushed others by 72 m/s |
| works | Power-ups | HOT POTATO: works and ends | lasts 9.0 s, pushed others by 25 m/s |
| works | Power-ups | LOVE TRAP: works and ends | lasts 4.8 s, pushed others by 79 m/s |
| works | Power-ups | BALL & PAIN: works and ends | lasts 13.8 s, pushed others by 26 m/s |
| works | Power-ups | MOON BOOTS: works and ends | lasts 7.8 s, pushed others by 13 m/s |
| works | Power-ups | RUSH HOUR: works and ends | lasts 9.8 s, pushed others by 26 m/s |
| works | Power-ups | BIG DEAL: works and ends | lasts 7.8 s, pushed others by 45 m/s |
| works | Power-ups | SPIN CYCLE: works and ends | lasts 12.8 s, pushed others by 47 m/s |
| works | Power-ups | pick-ups lie on the road, everybody grabs them | 4 by the player, 14 in all |
| works | Traffic | streets are busy | 26 cars near you |
| works | Traffic | many kinds of car | sedan taxi boxtruck van hatch mixer |
| works | Traffic | they stop at red lights | 313 times waiting, 0 times running it |
| works | Traffic | brake lights and indicators | 872 and 535 sightings |
| works | Traffic | they brake and honk at a blocked road | 3 honks |
| works | Traffic | a bang makes them panic | 8 changed speed at once |
| works | Traffic | crashes grow into pile-ups with your name on them | 8 wrecks in 60 s, 0 of them without touching |
| works | Rivals | 5 rivals race you | Nana Torque, Dex Overdraft, Moose, Prudence Vale, Kid Static |
| works | Rivals | the lead changes | Nana Torque, You, Prudence Vale |
| works | Rivals | rivals crash too | 1 rival wrecks in 90 s |
| works | Rivals | they remember who wrecked them | Moose 1.00, Dex Overdraft 0.67, Kid Static 0.10, Nana Torque 1.00 |
| works | Sky | six kinds of weather | clear 0.2/0.0/0.0/0.0, cloudy 0.7/0.0/0.1/0.0, drizzle 0.7/0.3/0.1/0.0, rain 0.9/0.8/0.2/0.1, fog 0.6/0.0/1.0/0.0, storm 1.0/1.0/0.2/1.0 |
| works | Sky | thunder and lightning | 10 strikes a minute |
| works | Sky | rain wets the road and takes grip | grip 0.65, wet 1.00, dries to 0.00 |
| works | Sky | day and night | noon 0.00, midnight 1.00 |
| works | Sky | the clock runs while you drive | 1.50 game hours a minute |
| works | Sky | weather turns in the middle of a race | Corner Office: cloudy to rain |
| works | World | four districts in one map | candy, glasshouse, redrock, rustwater |
| works | World | 53 named roads | 26 km |
| works | World | no loading screens between them | slowest step 2 ms on this machine |
| works | World | shortcut gates, big jumps and billboards | {"billboard":53,"gate":59,"jump":23} |
| works | World | hidden places | Please Take the Lift, The Arcade, Lost Property Station, The Roofs, Staff Only, Arch 13, Under Review, Penthouse, Hillcut Tunnel, Pumpkin Corner, Shipwreck Camp... |
| works | World | 14 crash sites and 20 races on the map |  |
| works | World | driving through a gate counts it | gate-glass-01 |
| works | Vehicles | fourteen vehicles in the garage | RIVET, PICO, TUSK, DUNE RAT, OLD FLAME, FARE ENOUGH, VESPER, FINAL NOTICE, BALLAST, HIGH CHAIR, LAST SUPPER, NIGHT SERVICE, SWITCHBLADE, PREMIUM |
| works | Vehicles | each has a talent of its own and something it is best at |  |
| works | Vehicles | locked ones say how to get them |  |
| works | Vehicles | three goals each | Bank 100,000 points / Finish 5 races on the podium / Bank one chain of 150,000 |
| works | Vehicles | the game knows which of yours suits an event | pico, pico, ballast, premium, tusk |
| works | Side tasks | runaway: starts, runs and ends | Runaway, 41 s, ended after 37 s, lost by the bot, winning pays 45 scrap |
| works | Side tasks | cargo: starts, runs and ends | Hot Cargo, 23 s, ended after 14 s, lost by the bot, winning pays 45 scrap |
| works | Side tasks | repo: starts, runs and ends | Repo Men, 44 s, ended after 6 s, won by the bot |
| works | Side tasks | roadboss: starts, runs and ends | Road Boss, 22 s, ended after 16 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | domino: starts, runs and ends | Domino, 37 s, ended after 41 s, lost by the bot, winning pays 45 scrap |
| works | Side tasks | showtime: starts, runs and ends | Showtime, 33 s, ended after 36 s, lost by the bot, winning pays 185 scrap |
| works | Side tasks | bowling: starts, runs and ends | Overkill Lanes, 31 s, ended after 17 s, lost by the bot, winning pays 50 scrap |
| works | Side tasks | lightsout: starts, runs and ends | Lights Out, 29 s, ended after 6 s, won by the bot |
| works | Progress | a new player starts with one car |  |
| works | Progress | engine upgrade makes it faster | 204 to 223 km/h |
| works | Progress | paint can be bought | Stop Light |
| works | Progress | notoriety gives levels, cars and events | LEVEL 4, NEW CAR: PICO, NEW EVENT: THE BOWL, NEW EVENT: RUST HOUR, NEW PAINT: BRUISED PLUM |
| works | Progress | every car can be earned | rivet pico tusk dunerat oldflame meter vesper towtruck ballast highchair lastsupper nightbus switchblade premium |
| works | Sound | engine, crashes and music come out of the mixer | loudest 0.17, silent samples 0 of 24 |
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
| works | Tutorial | lessons appear while you play, once | A DSTEER/A DSTEER / A DSTEER / SLAMMERWith compliments of Overkill & SonsENTERCRASH: FOUR-WAY STOP/ENTERCRASH: FOUR-WAY STOP / SLAMMERWith compliments of Overki... |
| works | Touch | left-handed swaps the sides | boost button at 747 and 7 |
| works | Touch | left thumb steers, gas is automatic | steer 1.00 held, 0.00 let go |
| works | Touch | the boost button boosts |  |
| works | Errors | nothing broke on the way |  |

## Soak, full bot playthrough and the rest

"scrap" is the money of the game, "bill" the damage in Crash Mode.

- no broken numbers (0)
- player never fell through the world (0)
- vehicles below the world: 0 samples
- player stuck for 10 s or more: 0 times
- memory after minute 2: 344 MB, at the end 347 MB
- banked 737838 points
- physics step: middle 0.7 ms, 9 of 10 under 1.5 ms on this machine
- casual driver, middle of 5 runs: 68859
- aggressive driver, middle of 5 runs: 115674
- no lucky minute is worth more than 250k
- first points after 2.3 s
- restart takes 1 ms at worst
- heap is flat over 5 runs
- geometries are pooled
- colliders are cleaned up
- roam Midnight Rush finished after 132 s, place 0, score 243893, stars 2, wrecks 26, scrap 570
- race Glass Half Empty finished after 58 s, place 1, score 17934, stars 3, wrecks 3, scrap 490
- race Corner Office finished after 76 s, place 1, score 86727, stars 3, wrecks 11, scrap 500
- arena The Bowl finished after 196 s, place 1, score 8705, stars 2, wrecks 8, scrap 550
- race Rust Hour finished after 86 s, place 1, score 179876, stars 3, wrecks 21, scrap 525
- arena Heavy Company finished after 196 s, place 1, score 12834, stars 3, wrecks 12, scrap 680
- race Dock Block finished after 44 s, place 1, score 46536, stars 3, wrecks 3, scrap 485
- arena Overkill Invitational finished after 196 s, place 1, score 14174, stars 3, wrecks 13, scrap 690
- race Sugar Rush finished after 114 s, place 1, score 104478, stars 3, wrecks 12, scrap 610
- arena Foul Weather Friends finished after 194 s, place 1, score 13844, stars 3, wrecks 12, scrap 685
- race Pier Pressure finished after 110 s, place 2, score 114286, stars 2, wrecks 3, scrap 415
- race Red Eye finished after 218 s, place 6, score 308026, stars 0, wrecks 28, scrap 95
- race Loose Gravel finished after 44 s, place 1, score 39152, stars 3, wrecks 4, scrap 490
- race The Write-Off finished after 176 s, place 1, score 194405, stars 3, wrecks 14, scrap 905
- 14 of 14 crash sites are in the city
- crash Four-Way Stop bill $16,459,340, medal bronze, 2 blasts, 2 plan steps, 21 s
- crash Window Shopping bill $84,861,708, medal silver, 2 blasts, 1 plan steps, 20 s
- crash Level Five bill $95,461,680, medal silver, 2 blasts, 3 plan steps, 21 s
- crash Off-Ramp bill $45,131,016, medal bronze, 2 blasts, 2 plan steps, 24 s
- crash Tanker Tuesday bill $132,636,112, medal silver, 2 blasts, 3 plan steps, 20 s
- crash Mind the Gap bill $137,821,500, medal silver, 2 blasts, 2 plan steps, 21 s
- crash Return to Sender bill $64,913,798, medal bronze, 2 blasts, 2 plan steps, 20 s
- crash Checkout Time bill $154,950,097, medal silver, 2 blasts, 3 plan steps, 20 s
- crash Off the Rails bill $317,509,960, medal gold, 2 blasts, 3 plan steps, 20 s
- crash Gravel Business bill $200,300,404, medal silver, 2 blasts, 3 plan steps, 21 s
- crash Wheel of Misfortune bill $104,960,831, medal silver, 2 blasts, 2 plan steps, 23 s
- crash Brain Freeze bill $273,310,408, medal gold, 3 blasts, 3 plan steps, 20 s
- crash Pier Pressure bill $131,862,843, medal silver, 2 blasts, 2 plan steps, 21 s
- crash Rush Hour bill $185,383,460, medal gold, 2 blasts, 3 plan steps, 21 s
- three minutes of random buttons, no broken numbers
- page errors: 0
