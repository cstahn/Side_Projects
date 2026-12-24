# TOTAL LOSS CLUB: Race Mode and Crash Mode v0.2

*Written after the owner played the first preview. This replaces the Race and Pile-Up parts of GAME-DESIGN-v0.1.md. Mechanics only: names, art, sound, cars and places are ours.*

## 0. Readability rule (applies to everything)
At 200 km/h the player must always see, in this order: **the road and its edges, oncoming cars, the next checkpoint, rivals.** Neon is decoration. If a light, puff of smoke, label or button hides one of those four, it is a bug.

---

## 1. RACE MODE: open-city street racing
The feeling: midnight, the whole city is the track, nobody tells you which way to go. (Midnight is home. About a third of the events run in daylight or at sunset, at the owner's wish: each event has its own `hour`, `src/modes/light.ts` holds it.)

### 1.1 Checkpoints, not walls
- A race is a list of **checkpoints** spread over the open city. Between them **any route is allowed**: main roads, alleys, plazas, car parks, stairs, rooftops, the wrong side of the road.
- Each checkpoint is a **tall column of light** seen from far away over the rooftops, with a ring on the ground (radius 13 m, generous). Next = bright cyan, the one after = thin white, finish = chequered magenta/white. Colour and shape both differ.
- A **big arrow** at the top of the screen points at the next checkpoint, with the distance. It turns in 3D like a compass needle.
- No invisible walls, no "wrong way" nagging. If you get further from the checkpoint for 6 s the arrow pulses, that is all.
- **Route help** (Settings, on for the first three races): a faint line of arrows on the road along a good route.

### 1.2 Race types
| Type | Rule |
|---|---|
| **CIRCUIT** | Checkpoints in order, 2 to 4 laps |
| **SPRINT** | Checkpoints in order, one way across the city |
| **SCRAMBLE** | Checkpoints in **any order**, then the finish. The map shows which ones you still need. Choosing the order is the game |
| **DUEL** | One rival you met while cruising. Three duels won against the same rival wins their car or a unique paint |

### 1.3 Cruising and challenging
- In free roam, rivals **cruise the city** in their own cars. They have a coloured marker on the map and a small name tag when near.
- Get behind one and **flash your lights** (the HORN / LIGHTS button). They answer with a line and either say "Follow me" and drive to a start line (keep up: it is already half a race), or "From here", and the countdown starts where you are.
- Fixed **start lines** (a glowing garage ring) sit around the city for events. Drive in slowly to start. The menu can start any event too, for people in a hurry.

### 1.4 How a race drives
- **Burnout start:** hold DRIFT during the countdown to spin the wheels, let go on GO. Good timing = a launch.
- **Nitro shots:** in races the boost bar is cut into **3 shots**. A tap fires one whole shot: 2.4 s, very strong, blue flames, cannot be stopped. Stylish and dangerous driving refills it. (Outside races boost stays hold-to-burn.)
- **Slipstream turbo:** sit in someone's wake for about 2 s, a ring fills round the boost button, then a free burst is ready for 4 s.
- **Air and weight:** steer and lean the car in the air, land flat.
- **Traffic and cross traffic** at every junction. Traffic moves aside a little for the horn.
- **Pursuit:** the City Recovery trucks take an interest when you wreck things near them (3 heat levels). They chase and block racers, all racers. Lose them with distance, jumps and alleys.
- Wrecks, set pieces and Route Breakers still work. The score chain still runs, smaller on screen than the race information.

### 1.5 The race map (corner of the screen)
- In races the corner map shows the **whole course area**, north up, with every checkpoint (numbered, or ticked off) and **every racer** as a coloured arrow with their place number. You are the big white one.
- Racers who are wrecked blink. Pursuit trucks are flashing amber dots.
- Tap it to switch to the close street map (turns with you, still shows racers near you) and back.
- In free roam it is the street map with rivals, start lines, crash sites, collectibles you have seen and the current side task.

### 1.6 Rivals in an open city
Each picks **their own route**: Nana takes the shortest clean one, Dex every shortcut, Kid Static anything with a ramp, Moose the widest roads, Prudence the emptiest. In SCRAMBLE they choose different orders. They can get it wrong. No rubber-banding.

---

## 2. CRASH MODE: guided chaos in the open city
The feeling: a demolition playground. You drive to a spot, someone shows you all the lovely breakable things, and then you do it.

### 2.1 Finding crash sites
- Choose CRASH in the menu: you are in the open city straight away, with **14 crash sites** marked on the map and by an orange-striped light column. The nearest one is suggested with the arrow.
- Drive into the ring at a site. The world does not load or change place. (Sites also show in free roam. The menu can jump to any site.)

### 2.2 The guide (6 seconds, skippable with any button)
- The camera flies through the site while the announcer (Overkill & Sons' cheerful safety officer) points things out with labels stuck on the real objects: "TANKER: goes boom", "BUS QUEUE x3", "GLASS FRONT $40,000", "CRANE: one good knock".
- A **plan** of 2 or 3 steps appears: 1. Take the ramp. 2. Land on the tanker. 3. Steer the wreck into the petrol station. Doing the steps pays a bonus and teaches the site. You may ignore it. Only the player's own work ticks a step (car, steered wreck, BOOM, or something one of those threw); a target that goes up by itself is not lost: it can still be done until the player's part is over, and only what is still open then becomes a small LUCKY BONUS. A ramp the car has missed is crossed off (MISSED) and the marker goes on to the next step.
- Medal bills: Bronze, Silver, Gold.

### 2.3 The run
1. **Launch:** your car rolls from the start line at speed, 150 to 300 m of run-up, boost full, arrows on the road, pickups on the way (cash, x2, "heavy traffic", "extra detonation").
2. **Crash:** on the first big hit time slows. **Steer the wreck** with the stick (aftertouch), push off cars, roll into the next lane. **Follow the arrow and you get there** (`Lead` in `src/modes/crash/aim.ts`): the marker stands on the target of the step; out of view, below the picture or behind the lens it waits at the left or right edge. Behind the wreck both ways round are about the same, so the arrow stays at its edge for as long as the thumb is held that way, until the other way is clearly the shorter one. A phone has no thumb for up and down here, so left and right are enough: a held thumb pushes sideways and, by itself, towards the marker as well, away from the lens or towards it, the more the marker lies above or below the wreck. Steering away from the marker gets none of that, and without a thumb nothing pushes. A BOOM with the thumb held throws the wreck the same way.
3. **Traffic keeps coming** and piles in. Every pod shows its price when it is hit.
4. **Detonator:** the number of wrecks needed counts down on screen (for example 8). Then the button lights up: BOOM, everything near flies again and you fly too. It recharges with more wrecks, needing more each time. **Steering makes it pay:** a BOOM raises the multiplier only if the wreck was steered into something since the one before, and it throws the wreck far only where the stick points (without the stick it hops). Tapping BOOM alone earns less than half of what steering earns (median of 154 test runs each: $70M against $164M), at every site but Pier Pressure, where the two are level. High in the air there is nothing to hit: after its jump the wreck is pulled down to the cars.
5. **Big targets** at every site: at least one set piece or explosive that multiplies the bill.
6. **The show lasts about 16 s** from the first hit to the bill (560 test runs over all sites: 16.0 s on average, nine in ten between 15.0 and 16.9 s, the longest 17.4 s, `RUN.end`) and gets dearer all the way (`src/modes/crash/show.ts`): cars pile in, then a fuel lorry arrives with more cars from every side, it goes up, the fire jumps from wreck to wreck, the player's own wreck goes last. **Nothing takes an open step away:** about 7 s after the hit the fire reaches the set piece of the plan and burns round it, HURRY is called with the seconds that are left, the ring on it burns down (`left` in the marker), and a number in the ring counts 5, 4, 3, 2, 1 (`secs`; in every other run the last three are counted, on the marker or beside YOU). From HURRY on marker, ring, arrow and the lit line of the plan belong to that target, unless the wreck is within 12 m of the open step before it: that one is finished first. It holds, whatever runs into it, until the last blast at 12.3 s (`RUN.longest`). A BOOM that is still loaded then goes off as the player's own (KABOOM, "Time is up, your BOOM goes off"), one that is still at work is waited for, stick and buttons leave the screen. **The last fall:** what still stands is taken by the fire half a second later. TIME IS UP and the officer say who won the race to it, its line of the plan stays on the screen, and it breaks, falls and lands (the big wheel rolls off) at full speed in a picture of its own, from a place that was looked for beforehand (`stands.ts`), with nothing in front of it. The bill comes 1.1 s after it is down, over the same picture. One piece at a time: nothing else of the plan falls meanwhile. "That is everything" is said only to somebody who has done the whole plan. Time runs gently slow for as long as money is flowing. **Camera** (`camera.ts`, `frame.ts`): while the player steers, the wreck stays as large as a car, half of the time more than a tenth of the picture wide, with an arrow over it and the next targets behind it. It goes wide for a BOOM (1.5 s), a little for a tanker, and from the last blast to the bill. A set piece falls behind the wreck in the same picture where the place allows it; otherwise there is a cut of about two seconds when it comes down, never longer than two and a half, and a BOOM ends it. There is no such cut while something waits for the player: a loaded BOOM, or the target of an open step within 60 m. Such a cut needs a free view of the place where the thing lands; the big wheel is shown from its broad side against the sky, once it rolls fast enough to see (1.5 s of game time after it lets go), and it goes before anything smaller that falls at the same time. **Thin roofs** (petrol stations; `veil.eaves` finds them by itself): the camera comes down to the eaves in time when the wreck is on its way below one, and for as long as it is higher than the roof, the roof dissolves round the wreck, so that wreck, pumps and way in stay in the picture without a cut. Whatever comes nearer than 8 m to the lens dissolves too, and the camera never steps closer than 9 m to the wreck: a third of the picture is the most it may fill. When a sign, a gate or a house has half of the picture for a quarter of a second, although the wreck still shows in a gap, the camera swings to a clearly better place. **A held stick holds the picture:** for as long as the thumb stays where it is, the picture turns by 60 degrees at most from where it was when the thumb went down; only when the wreck cannot be seen from any such place it cuts farther round, and the push goes on the way it went. The stick works all the time and keeps its meaning through every cut for as long as the thumb stays where it was; in the middle, on the other side or more than 60 degrees away it is read fresh, however fast the thumb moved; only after the last blast are stick and buttons taken off the screen. Smoke between the lens and the wreck steps back until the last blast. **Call-outs** under the counter come with their bang or not at all: the newer one takes the place of the older one, nothing is queued (`CallGate` in `src/ui/hud/crash.ts`), only STEP n DONE stands long enough to be read. They name a multiplier only when it rose. The middle of the picture down to 17 rem belongs to the bill and the call-outs; the ring, its label, the arrow and the price tags stay below, prices that would sit on each other become one sum, and none comes up on the stick, on BOOM or on SLOW (`markers.ts`). What the player breaks pays the full price, what breaks by itself next to nothing, so waiting is bronze at best. FINISH is the one button that ends a crash (ENTER on a keyboard, Y on a pad): a loaded detonator goes off, the rest runs by three times as fast, and all of it is counted. When a run is lost (stopped short of the site, nothing left to hit, no step done, next to nothing on the bill and not on the way to the marker) a big TRY AGAIN takes its place. After a first hit streets away from the site it comes at once, whatever drives past there, until the wreck is within 40 m of the site or has been steered into something; nobody taps it: the bill follows a few seconds later. The safety officer says "straight on" only where the road goes straight on. Then one wide look at the whole mess and the bill. The bill adds up line by line like a till, then the medal, then the scrap and the way to the next level that it paid, then RETRY (instant) or DRIVE ON (you are back on the road at the site, no loading, with exactly the points you had before the crash and no chain running). Both work while the bill still prints.

### 2.4 The 14 sites
| District | Site | Star attraction |
|---|---|---|
| Glasshouse | Four-Way Stop | The big crossing under the crane |
| Glasshouse | Window Shopping | A street of glass fronts, buses |
| Glasshouse | Level Five | Off the car-park roof onto the queue |
| Glasshouse | Off-Ramp | Drop from the Skyway |
| Rustwater | Tanker Tuesday | Fuel depot, tankers |
| Rustwater | Mind the Gap | The lifting bridge |
| Rustwater | Return to Sender | Container stacks and the gantry |
| Redrock | Checkout Time | Motel forecourt and water tower |
| Redrock | Off the Rails | Under the trestle |
| Redrock | Gravel Business | Quarry slope, rolling pipes |
| Candy Coast | Wheel of Misfortune | The ferris wheel |
| Candy Coast | Brain Freeze | The giant ice-cream cone |
| Candy Coast | Pier Pressure | The pier entrance |
| The Write-Off | Rush Hour | Eight lanes of motorway |

Medals unlock events and pay scrap. Gold on all sites unlocks a secret car.

---

## 3. What stays the same
Demolition Arena, Free Roam (with side tasks, collectibles, Midnight Rush), the chain, mayhem cells, power-ups and progression as in GAME-DESIGN-v0.1.md.
