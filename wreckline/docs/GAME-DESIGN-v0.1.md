# TOTAL LOSS CLUB: Game Design v0.1

**One line:** The city comes down at dawn. You have one long night, a car, and permission.

## 1. The premise (and why it is safe for a 9+ rating)
Splinter Bay has been evacuated for demolition. Every vehicle in traffic is a **driverless pod**: no people anywhere, ever.
The demolition firm, **Overkill & Sons**, found it cheaper to televise the wrecking than to pay for it. Six rival drivers turned up.
A wrecked rival pops out in a padded ejector ball, complaining. Nobody is hurt.

**The Write-Off** is the ring road that ties the four districts together.

## 2. The first ten seconds
| Second | What happens |
|---|---|
| 0 | Press PLAY. No menus in between. The car is already rolling at 90 km/h. |
| 2 | A noodle stall and a row of cones sit on the obvious line. Smash. The number starts climbing. |
| 5 | Slow traffic ahead. Rear-end it: it launches. "SHUNT x2". Boost bar jumps. |
| 8 | Boost prompt. Screen stretches. A crane is glowing. Tap to drop it. |

## 3. The core loop
**Drive risky → earn BOOST → hit things faster → build the CHAIN → bank it or push it → spend MAYHEM on something huge → again.**

### 3.1 The chain (Score)
- Every action adds to the **POT** and refills the chain timer.
- Points = `impact (0.5 to 3) x object value`. Everything in the pot is multiplied once, when banked.
- **Multiplier**: a *new kind* of action in this chain adds **+1.0**. The same kind again adds +0.5, +0.25, then +0.1. Variety wins.
- **Timer**: starts at 5.0 s and shrinks 0.12 s per multiplier step, never below 2.4 s. Bigger chains are harder to hold.
- **BANK** (tap the pot): pot x multiplier, safe forever. Also gives a small boost gift.
- **Timer runs out**: "FUMBLED". Half is banked, half is gone.
- **You get wrecked**: your multiplier is at risk, never your points (owner's rule, 23 December). Time slows, you steer your own wreck ("PAYBACK"). Touch any car and the whole chain is saved; a rival or a heavy also makes it grow. Miss, and the multiplier is gone, but every point in the pot is banked as it is.

### 3.2 Boost (blue bar)
Filled by near misses, oncoming lane, drifting, air, drafting, smashing scenery (FlatOut), wrecks (biggest). Wrecks also extend the bar for the race (up to 2x).

### 3.3 Mayhem (3 pink cells)
Filled by *stylish* driving only: drift, draft, jump, near miss. Smashing does not fill it.
- **1 cell**: fire a nearby set piece (it glows and shows a trigger prompt).
- **3 cells**: fire a **Route Breaker**. The race route changes for the rest of that race.

### 3.4 Wreck streaks
Wrecks within 10 s of each other count up: WRECK, DOUBLE, TRIPLE, RAMPAGE, WRECKING CREW, ACT OF GOD. Each step pays more.

### 3.5 Heavies
Rare gold-striped vehicles (cement mixer, tanker, road train). Wrecking one adds **+3 multiplier**. Hitting one badly wrecks you.

### 3.6 Who gets the credit
Every moving thing remembers **who set it moving** (`instigator`) for 8 seconds, and passes it on when it hits something. Chain reactions therefore keep paying whoever started them.

## 4. Driving feel
- Arcade: the car goes where you point it, but the body leans, squats, dives and lands with weight.
- Wide roads (18 to 24 m), fast cars (210 km/h, 290 on boost).
- **Drift**: tap BRAKE while steering. Hold the angle with the stick. Drifting keeps speed and pays boost. Straightening gives a kick.
- **Air**: steer to yaw/roll, brake/gas to pitch. Clean landings pay.
- **Shunting** small traffic from behind barely slows you. Head-on hurts. Solid buildings hurt a lot at a square angle, and only scrape at a shallow one.
- Damage nibbles at top speed and pulls the steering a little (never more than 12%). Boosting always feels good.
- **Reset**: 0.6 s, anywhere, any time.

### Every mode drives differently
One table in `src/vehicle/feel.ts` holds a profile per mode. It works on the player and the rivals alike (`rival` takes a little back from the others in races, because they plan every corner with the data sheet and a thumb does not); the rules for cars that were hit also hold for traffic. Power-ups and garage upgrades multiply on top. The vehicles ask which profile holds before every physics step, so nothing can be left behind by a restart, a quit, or a crash site entered from the open city.

- **Open world**: the car as it is, a little softer on its springs and soft on mistakes. Every hill is a big, floaty jump: the stick moves the landing by several metres, and the nose comes back to the flight path when you let go.
- **Midnight Rush**: a pinball. The boost kicks, the tail comes at a touch, traffic hardly slows you down and flies half as high again as in the open world. The first two runs of a save are called **Sundown Rush**: the same event with the same stars and record, but clear, dry and in the late afternoon sun, because this is where the big PLAY button drops a new player.
- **Race**: most grip, planted at top speed. The helped street corner is taken about a tenth faster than in the open world. A drift bites at once, turns tighter than grip ever will, and shoots you out. A knock costs a moment, not the race.
- **Duel**: a hot rod with the grip of a race car. Off the line and out of a drift like nothing else, a longer tail, a softer body, and door to door hardly hurts.
- **Arena**: a third heavier, slow but strong, sideways all the time. Damage adds up, a broken nose costs engine power, loose wheels cost grip. **Speed is armour**: nose first with a run-up (72 km/h of your own and more) costs you half of what a slow shove costs, and a whole car survives ramming any racer. **Tail first** hits hardest and costs least. Among racers weight and armour count only by half (a bank van is a big car, not a wall), and you take a little more than a rival when you are hit.
- **Reversing in the arena**: hold BRAKE. Right turns the car to the right, on the brakes, through standstill and in reverse, and since the picture swings round to look back, right is also right on the screen. Nothing turns round while the thumb stays down. Thumb in the middle: the tail finds whoever is right behind by itself. In the first fights a line says so when somebody sits behind you.
- **The bank of the Bowl** is a wall for heavy cars, not a ramp: flat out into it takes you 7 m up and back down on your wheels.
- **Crash site**: the run-up is the plain car. Whatever gets hit flies nearly twice as high, tumbles half as long again and is thrown much further. Between sites it is the open world.

| Rivet, same test in each mode | Open world | Midnight Rush | Race | Duel | Arena | Crash site |
|---|---|---|---|---|---|---|
| 0 to 100 km/h | 2.3 s | 2.0 s | 1.9 s | 1.6 s | 1.9 s | 2.3 s |
| Top speed, with boost | 229, 314 km/h | 230, 316 | 241, 327 | 241, 333 | 170, 222 | 229, 314 |
| Corner radius at 150 km/h | 67 m | 67 m | 55 m | 55 m | 79 m | 67 m |
| Changing lanes at 216 km/h (4 m) | 1.3 s | 1.3 s | 0.8 s | 0.8 s | 2.0 s | 1.4 s |
| Street corner, fastest entry by grip, in a drift | 124, 151 km/h | 124, 162 | 140, 173 | 140, 173 | 113, 140 | 124, 151 |
| Drift angle, speed after 2.5 s and straightening (from 144 km/h) | 40 deg, 196 km/h | 39 deg, 217 | 40 deg, 220 | 42 deg, 234 | 45 deg, 172 | 40 deg, 196 |
| Ramp at 162 km/h: air time, distance | 2.1 s, 103 m | 2.3 s, 114 m | 1.8 s, 95 m | 1.9 s, 100 m | 1.1 s, 50 m | 1.8 s, 89 m |
| Sedan hit from behind at 144 km/h: height, tumbling | 6 m, 4.4 s | 8 m, 5.3 s | 6 m, 4.7 s | 6 m, 4.4 s | 5 m, 4.2 s | 11 m, 6.9 s |
| Side rams at 58 km/h to wreck the same car | never | never | never | never | 5 (tail first: 3) | never |

New numbers: `node tools/telemetry/run.mjs modes [car]`. `tests/feel.test.ts` fails when two modes become the same.

### Controls
| | Touch (default) | Keyboard | Gamepad |
|---|---|---|---|
| Steer | Left thumb slide, or tilt | A D / arrows | Left stick |
| Gas | Automatic (can be manual) | W / up | RT |
| Brake + drift | DRIFT button | S / down, Space = drift | LT, A |
| Boost | BOOST button | Shift | X / B |
| Bank | Tap the pot | Q / Enter | Y |
| Mayhem | Tap the glowing prompt | E | RB |
| Power-up | Tap the item | F | LB |
| Reset | Small button | R | Select |

## 5. The cars (6 at launch, plus 2 secret)
| Car | Idea | Speed | Accel | Grip | Weight | Trick |
|---|---|---|---|---|---|---|
| **RIVET** | Honest muscle coupe | 6 | 7 | 6 | 6 | Balanced. The starter. |
| **PICO** | Angry little hatchback | 5 | 8 | 9 | 3 | Threads gaps, near-miss range is wider |
| **TUSK** | Lifted pickup | 5 | 6 | 6 | 9 | Shunts anything, slow to turn |
| **VESPER** | Long sleek GT | 9 | 7 | 6 | 5 | Fastest, fragile |
| **DUNE RAT** | Open-frame buggy | 6 | 8 | 7 | 4 | Best air control, soft suspension |
| **BALLAST** | Armoured bank van | 4 | 4 | 5 | 10 | Barely notices buildings |
| *SWITCHBLADE* (secret) | Flat wedge | 9 | 9 | 7 | 4 | Scoops traffic up and over |
| *LAST SUPPER* (secret) | Ice-cream truck | 5 | 5 | 4 | 8 | Plays its jingle in tune with the music |

## 6. Power-ups
| Name | What happens | Counter |
|---|---|---|
| SLAMMER | Shockwave flings everything around you | Be in the air |
| LOVE TRAP | Magnet drags cars and scrap onto you, then you spit it out | Boost away |
| SNOWPLOW | Ram plate: the front is unstoppable | Hit the sides or rear |
| BIG DEAL | You become giant for 8 s | Too slow to turn; dodge |
| BALL & PAIN | Wrecking ball on a chain behind you | Stay in front, or brake-check so it hits its owner |
| HOT POTATO | Ticking parcel glued to a rival | Touch anyone to pass it on |
| MOON BOOTS | Low gravity bubble: traffic floats | Stay fast and low, exit the bubble |
| PINBALL | Everything you touch bounces off at silly speed | Pin its owner against a wall |
| SPIN CYCLE | A small tornado chases the leader | Turn sharply, it corners badly |
| RUSH HOUR | Traffic turns and aims for your target | Use pavements and shortcuts |

## 7. Rivals
| Driver | Car | Personality | Mistakes | Grudge |
|---|---|---|---|---|
| **Nana Torque** | Rivet | Precise, patient, deadly side taps at corners | Almost none | Polite, then merciless |
| **Dex Overdraft** | Vesper | Drafts then slingshots; takes every shortcut | Botches 1 in 4 shortcuts | Short |
| **Moose** | Tusk | Bully. Blocks and shoves | Overshoots corners | Remembers for the whole event |
| **Prudence Vale** | Pico | Clean racer, avoids contact | Panics when hit | Only if hit 3 times |
| **Kid Static** | Dune Rat | Show-off: jumps and drifts everything | Lands badly | Forgets at once |
| **The Accountant** | Ballast | Hunts whoever has the biggest unbanked chain | Ignores the race | Proportional to money lost |

Rivals race at a fixed skill with visible mistakes. **No speed cheating.** Races stay close through course design, drafting (works for everyone) and rivals fighting each other.

## 8. The map: Splinter Bay (about 2 km x 2 km)
| District | Mood | Landmarks and set pieces |
|---|---|---|
| **Glasshouse** (downtown) | Neon towers, wet avenues, glass | Tower crane, glass atrium, rooftop billboard, car-park ramp |
| **Rustwater** (docks) | Sodium light, teal water, flare stacks | Gantry crane, fuel depot, lifting bridge, container stacks |
| **Redrock** (canyon) | Moonlit mesas, lonely motel neon | Water tower, rail trestle, quarry chimney, rockslide |
| **Candy Coast** (boardwalk) | Art-deco neon, palms, pier lights | Ferris wheel that rolls away, giant ice-cream cone, pier |

## 9. Side tasks
Pop up while driving, 15 to 60 s, ignore them freely: **Runaway** (chase and wreck), **Hot Cargo** (deliver something explosive, smooth driving helps), **Repo Men** (escape tow trucks), **Road Boss** (beat a road's time or damage record), **Domino** (wreck N vehicles in one chain), **Big Air / Showtime** (hit a marked stunt), **Lights Out** (knock out street lamps; only while they are lit).

## 10. Modes
- **Race**: 6 rivals, laps or point to point, one Route Breaker per track.
- **Demolition Arena**: 3 minutes in the Bowl. Points for damage. Last one running gets a bonus.
- **Pile-Up**: one launch into a busy junction, then steer the wreck and detonate it. Maximum damage bill. Star targets.
- **Free Roam**: everything, everywhere, with weather. It opens in the late afternoon: two minutes of sun, a sunset, then the night. Who then banks a chain in the dark is told once that the pause menu has a TIME OF DAY switch (day, sunset, night, cycle). A choice made there stays.

## 11. Progression
- Banked points earn **Notoriety** (levels). Levels unlock cars and events.
- Smashing and winning earn **Scrap**, spent on paint and three upgrade lines per car (Engine, Armour, Nitro).
- Collectibles: 40 billboards, 40 gates, 12 big jumps.
- Nothing is sold. No ads, no accounts, no tracking.

## 12. Safety, comfort, access
Shake, slow motion, flashes and motion blur each have an off switch. Colour-blind palettes change HUD and prompts, and every colour cue also has a shape. Left-handed layout mirrors the touch controls. No flash repeats faster than 3 times a second.
