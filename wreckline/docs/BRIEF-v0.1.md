# BRIEF v0.1

*The owner's original brief, saved word for word.*

Build a polished, original 3D open-world destruction racing game that I can release free on the App Store. Working title: WRECKLINE (suggest a better one if it's taken). It should feel like a finished commercial game, not a tech demo. You are the lead: creative director, architect and integrator. Make the design decisions yourself and keep going between milestones without waiting for me.

THE FEELING
Crashing is the reward, not the punishment. Within 10 seconds of pressing Play I should be driving fast, smashing something, and seeing a number climb. Every choice serves "one more run".

PLATFORM
- Three.js + TypeScript + Vite, Rapier physics, WebGL2. Later wrapped for iOS with Capacitor.
- iPhone landscape first (touch and tilt), plus keyboard and gamepad. Works offline.
- Work in a new folder, wreckline/, in the Side_Projects repo.
- Put version numbers in doc names and release build names (GAME-DESIGN-v0.1.md, wreckline-v0.1.html).

WHAT TO BORROW FROM THE BEST (mechanics only; all names, cars, art and sound must be original)
- Burnout: boost earned by risky driving and wrecking rivals; wreck streaks inside a 10-second window; slow-motion steering of your own wreck into others; rare heavy vehicles that raise the multiplier; time and destruction records on every road; billboards, gates and big jumps to find.
- Split/Second: drifting, drafting, jumping and near misses fill a 3-part meter, spent to trigger huge set pieces. A full meter permanently changes the route for that race.
- Forza Horizon: skill chains you must bank before you lose them.
- Wreckfest: parts bend, hang, fall off, and change how the car drives.
- FlatOut: smashing scenery feeds nitro.
- Carmageddon: combo bonuses and wild power-ups.

CORE SYSTEMS
1. Driving: arcade handling with believable weight, suspension, grip, drift and air control. At least 6 cars that feel clearly different.
2. Damage: dents where the hit happened, breaking glass, detachable parts, sparks, smoke, fire. Damage affects handling but never makes driving boring. Fast reset.
3. Scoring: points = impact force x object value x multiplier. Near misses, drifts, air, smashes and wrecks extend one chain with a visible timer. Varied actions build it faster than repetition. Banking is safe; pushing on is greedy. Being wrecked loses the unbanked chain unless you steer your wreck into a rival to save it.
4. Destructible world: fences, signs, poles, stalls, glass, walls, plus at least 8 large set pieces (crane, water tower, bridge, fuel depot and so on). Chain reactions keep scoring for the player who started them.
5. Power-ups: at least 8, each with a clear counter and a funny or spectacular result (shockwave, magnet, ram plate, giant mode, wrecking ball...).
6. Traffic: cars, vans, buses and trucks that follow lanes and lights, brake, swerve, honk, panic and pile up.
7. Rivals: at least 6 drivers with distinct personalities who race, make mistakes, attack, and hold grudges. No obvious rubber-banding.
8. Sky and weather: full day/night cycle, moving clouds, rain, fog, storms and lightning. Wet roads reflect and reduce grip; storms can knock things over. Weather changes mid-race.
9. Open world: one connected map with 4 distinct districts, shortcuts, hidden areas and no loading screens between them.
10. Side tasks that appear while driving or racing, take 15-60 seconds, and never force a stop: chase a target, deliver something explosive, escape a pursuit, beat a road record, chain a pile-up, hit a stunt.
11. Modes: Race, Demolition Arena, Pile-Up (cause maximum damage), Free Roam.
12. Progression: earn cars, paint and upgrades by playing. No ads, purchases, accounts or tracking.
13. Polish: tutorial learned by playing, menus, garage, pause, settings, saves, camera shake and slow motion with an off switch, layered engine and crash audio, adaptive music, haptics, left-handed and colour-blind options.

Damage happens to vehicles and property. Keep it suitable for a 9+ or 12+ rating: no gore, no hitting pedestrians.

ART
Choose one bold, stylised look that hides low polygon counts, and write it down as an art bible. You can't generate images, so use CC0 assets from kenney.nl, polyhaven.com, ambientcg.com and opengameart.org (check each licence and log it in CREDITS), Blender through the Python bpy package, shaders and procedural generation. Everything must look like it belongs to the same game. Avoid the default Three.js look: flat grey ground, plain boxes, empty horizons, plain system-font menus.

MILESTONES
M0 Plan: short game design doc, art bible, architecture with typed interfaces between systems, and a feature checklist.
M1 Vertical slice: one gorgeous block, one car, traffic, one set piece, real scoring and sound. Don't build wider until driving and crashing here are truly fun and it looks like a store screenshot.
M2 Full race loop: rivals, power-ups, chains, results, instant restart.
M3 Open world: all districts, weather, side tasks, all modes.
M4 Content and polish: all cars, progression, tutorial, audio, menus.
M5 Release candidate: performance, bug fixing, iOS project, store kit.
At each milestone, commit, push, and give me a playable build (a link if you can), 3 screenshots, and a 5-line plain-English summary. Then carry on. Use my feedback whenever it arrives.

SUBAGENTS
Use them for large, independent pieces, at most 4 at once. First lock the interfaces yourself, then give each agent its own files, the design doc, the art bible and a clear finish line. Suggested owners:
- vehicle physics and damage
- destruction and set pieces
- traffic and rival AI
- scoring, power-ups and side tasks
- sky, weather and effects
- one level designer per district
- interface, audio and game feel
You own integration, and you run the combined game after each merge. Build M1 mostly yourself so the game has one voice.

PLAYTESTING
- Build a debug API (seed, teleport, set weather, spawn, read state) and a bot that drives using real player inputs.
- Automated checks: physics stability, stuck or falling cars, scoring maths, saves, memory growth, a 10-minute soak run, and every mode played start to finish.
- Look at the game. Capture screenshots and frame sequences of driving, crashes, each district, each weather type and every menu on iPhone-sized screens. Judge them against the art bible and fix what looks weak.
- At M1, M2, M3 and M5, use fresh playtester agents who see only the running game, not the code: a first-timer, a score chaser, an explorer and someone trying to break it. Each reports every problem found and scores 1-10 for controls, crash satisfaction, clarity, variety, looks and "one more run", with evidence. Fix the worst problems and test again until every score is 8+, or tell me honestly why one is stuck.
- Bots can't truly judge fun, so tell me the 3 things I should try by hand each time.

PERFORMANCE
This cloud machine has no graphics card, so its frame rate means nothing. Track draw calls, triangles, memory and physics time per frame instead. Starting targets on phones: under 200 draw calls, under 300k visible triangles, under 5 ms physics. Pool debris, use instancing and level of detail, and scale quality automatically. Add an on-screen FPS meter so I can test for 60 FPS on my real phone.

APP STORE
Prepare the Capacitor iOS project, icon, launch screen, privacy details, store description, keywords, screenshots and a submission checklist. Building and submitting needs my Mac, Xcode and an Apple Developer account, so give me beginner-friendly steps. Never submit or publish publicly without asking me.

HONESTY
Never call something done if it's a placeholder. Keep STATUS-v0.1.md current with what works, what's weak and what's missing, so a new session could take over.

Start now: save this brief as docs/BRIEF-v0.1.md, do M0, then go straight into M1.
