# TOTAL LOSS CLUB: App Store listing v0.4

*Changed in v0.4: gas under your own thumb, buildings that fall, weapons (fireworks and a bowling ball). **Age rating: the target is now 13+**, because a weapon is always at hand; the owner decides, see "Age rating". The pictures are still those of v0.3 and show the old buttons: they must be taken again before a release. Privacy is unchanged.*

Ready to paste into App Store Connect, once the blanks marked TO DO are filled. **Nothing here is ever submitted without the owner.** The last button is always the owner's.

**Checked.** The rules behind every claim (modes, rivals, crash sites, vehicles, weather, no internet) were tested in the joined-up game on 26 December 2026 (`node tools/check-systems.mjs`, `node tools/check.mjs all`, results in `docs/PROOF-v0.4.md`). Tilt and game controllers work in code and in the browser, but nobody has tried them on a real iPhone yet, so try both before release.
`node tools/store/check.mjs` counts every field (without the tags) against Apple's limits and lists the tags that are left. `node tools/store/check.mjs --release` fails while any tag or TO DO remains.

Limits are from Apple: [app information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/) and [platform version information](https://developer.apple.com/help/app-store-connect/reference/platform-version-information/).

## Name (30 characters)
<!-- field: name, max 30 -->
```text
Total Loss Club: Crash Racing
```
The name under the icon on the phone is **Total Loss** (longer names are cut off there). Web searches found no game with this name, but the App Store itself and trademark registers still need a check by hand. Spare names if it is taken: `Midnight Write-Off`, `Bent Chrome` (a web search found no game with either).

## Subtitle (30 characters)
<!-- field: subtitle, max 30 -->
```text
Street demolition, day & night
```

## Promotional text (170 characters, can be changed any time without review)
<!-- field: promo, max 170 -->
```text
Fireworks on the roof, a bowling ball in the boot, and whole buildings that fall. Fourteen vehicles, one doomed city. No ads, nothing to buy, no internet needed.
```

## Description (4000 characters)
<!-- field: description, max 4000 -->
```text
The city comes down at dawn. You have one long night, a fast car, and permission.

TOTAL LOSS CLUB is street racing where crashing is the reward. Press Play, hold the gas and steer with your thumb. Smash the noodle stall, launch the van in front, watch the number climb.

SHINY. FOR ABOUT A SECOND
Paint that mirrors the street you are on. Then you hit something, and the metal bends where it was hit, glass cracks and doors go their own way.

WATCH IT AGAIN
Every crash has a replay: slow it down, stop it, fly the camera around it. Photo mode makes your car look good, or at least expensive.

BANK IT OR RISK IT
Near misses, drifts, jumps, smashes and wrecks all feed one chain. Mix your moves and the multiplier grows. Bank it and the points are yours. Get wrecked and the multiplier is gone.
Wrecked? Time slows and you steer what is left of your car. Clip any car on the way down and you keep your multiplier.

DRIVE THROUGH THE HOUSE
More than a hundred buildings with a yellow band round the foot can fall: diners, garages, car washes, a greenhouse or two. Drive in at one side, out at the other, and the roof comes down behind you. Everything with an orange diamond blows up, and one bang sets off the next.

FIREWORKS ARE A LEGAL ANSWER
There is a cardboard box of firework rockets on your roof. Rivals have one too. Drive well and you earn a bowling ball as wide as a car: roll it down the street and count the pins.

BRING THE CITY DOWN
Drive with style to fill the Mayhem meter, then spend it on something enormous. Drop a tower crane. Topple a water tower. Send a ferris wheel rolling down the pier.
Fill the whole meter and you can change the route of the race itself.

SIX RIVALS WHO REMEMBER
Nana Torque is patient, precise and merciless in corners. Moose just shoves. The Accountant hunts whoever is holding the biggest unbanked chain. The better you drive, the better they get. Beat one three times in a duel and win something of theirs.

ELEVEN POWER-UPS, NONE OF THEM SENSIBLE
Turn into a giant. Swing a wrecking ball. Stick a ticking parcel on somebody else. Every one has a counter.

ONE CITY, FOUR DISTRICTS, NO LOADING SCREENS
Glass towers downtown, docks stacked with containers, a red sandstone canyon and a sun-bleached beach town with a ferris wheel on the pier, all joined by one ring road. Race at midnight, in bright sunshine or into the sunset. Rain slicks the streets and storms roll in mid-race.

FOURTEEN VEHICLES WITH CHARACTER
RIVET, a red muscle coupe with a bar of small round lamps. PICO, a yellow hatchback with a temper. VESPER, a long, low GT in dark plum. SWITCHBLADE, a black wedge that traffic drives over. OLD FLAME, an open hot rod with its engine on show. TUSK, a lifted pickup. DUNE RAT, a buggy that is mostly roll cage.
Then it gets silly: a taxi that has had enough, a tow truck, an armoured bank van, a monster truck, an ice cream van with a giant cone, a night bus and a fuel tanker with a mirror-bright tank.
Each has a talent of its own and a task that unlocks it.
Sixty levels, and each one opens something. A club list with forty-four odd jobs. 135 finds hidden all over town, and one at the bottom of the sea.

FOUR WAYS TO PLAY
Race through the open city, any way you like, against rivals who know the shortcuts. Outlast everyone in the Demolition Arena. Drive to one of fourteen crash sites, get the plan, then build the biggest pile-up you can. Every car counts. Or roam free, find a rival, flash your lights and see who is faster.

PLAYS YOUR WAY
Touch, tilt or game controller. The map turns with you, and a sign tells you every corner in time. If you would rather only steer, switch on automatic driving.
Left-handed layout, colour-blind palettes, and off switches for screen shake, flashes, slow motion and motion blur.

NO CATCH
No ads. No purchases. No account. No tracking. No internet needed.

Every other vehicle in traffic is driverless, and every wrecked rival walks away complaining. The cars get hurt. The people do not.
```

## Keywords (100 bytes, commas, no spaces after commas)
<!-- field: keywords, max 100 bytes -->
```text
car,race,drift,smash,wreck,destruction,arcade,offline,realistic,stunt,traffic,derby,nitro,driving
```
Words already in the name and subtitle are left out on purpose, because Apple searches those anyway. Never add names of other games or companies: Apple rejects that.

## What's New
Apple does not show this field for the very first version. It is needed from the second version on.
<!-- field: whatsnew, max 4000 -->
```text
Thanks for wrecking Splinter Bay with us. This update:
- (TO DO: list the real changes, newest first, in plain words)
```
For **TestFlight**, paste this into "What to Test":
<!-- field: whattotest, max 4000 -->
```text
Please try eight things and tell us how they felt:
1. Your first ten seconds after pressing Play. Did you smash something and see a number climb?
2. Steering with your thumb right at the edge of the screen. Did the phone ever leave the game by accident?
3. Banking a chain, and losing one. Was it clear what happened?
4. The gas button: hold it to drive, tap it and hold it again for the turbo. Did the turbo ever start when you did not want it?
5. Corners: the sign is green when your speed fits and red when you should brake. Was it right?
6. The FIRE button, and a building with a yellow band. Did you find both by yourself?
7. A replay after a crash, and one saved photo.
8. Could you always see the road, by day and by night? Did the phone get hot?
If it stutters, open Settings, turn on the Performance meter and send a screenshot. Low Power Mode slows every game down, so switch it off first.
```

## Category
| Field | Answer |
|---|---|
| Primary category | **Games** |
| Subcategories (up to two) | **Racing**, **Action** |
| Secondary category | leave empty |

## Age rating: target 13+ (was 9+)
Apple's scale is now 4+, 9+, 13+, 16+, 18+ ("12+" from the brief no longer exists on current systems). Source for every line: [Apple's definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/).

| Question | Answer | Why |
|---|---|---|
| Parental controls, age assurance | No | None in the game |
| Unrestricted web access | No | The game never opens the web |
| User-generated content, social media, messaging and chat, shared location, advertising | No | Offline, single player |
| Profanity or crude humor | None | |
| Horror or fear themes | None | |
| Alcohol, tobacco, or drug use or references | None | |
| Dating and relationships | No | |
| Medical or treatment information, health or wellness topics | None / No | |
| Mature or suggestive themes, sexual content or nudity, graphic sexual content | None | |
| **Cartoon or fantasy violence** | **Frequent** | Cars and buildings are wrecked all the time, and since v0.4 rockets and a bowling ball fly at cars. It is a comic exaggeration and nobody is hurt, but it happens every few seconds. Gives **13+** |
| Realistic violence, prolonged graphic or sadistic violence | None | Apple means violence against people or animals that looks real. Here: no people in traffic, no blood, nobody hurt. The realistic look is only paint, light and metal |
| **Guns or other weapons** | **Frequent** | No guns. But a box of firework rockets sits on the roof from the first minute, a bowling ball can be earned, and rivals shoot back in races. Aimed at vehicles only. Gives **13+** |
| Gambling, simulated gambling, loot boxes | No / None | "Bank" means saving your score. Nothing is bet and nothing is bought |
| Contests | None | Apple means users competing with each other. Rivals are computer drivers |
| Made for Kids | **No** | The Kids category has strict extra rules and cannot be undone |

**For the owner to decide.** With a weapon that is always at hand, "frequent" is the honest answer, and that means **13+**. The brief asked for 9+ or 12+; Apple has no 12+ any more, and 13+ took its place. If it has to be 9+, the rockets must become rare finds on the road; that is a small change (`src/weapons/defs.ts`, `src/weapons/weapons.ts`). Nothing has been sent to Apple.

## URLs and legal lines (the owner must fill these in)
| Field | Value |
|---|---|
| Support URL (required) | **TO DO by owner:** a public web page with a real way to contact you, for example `https://YOUR-SITE/total-loss-club/support` |
| Privacy Policy URL (required) | **TO DO by owner:** a public page with the text of `docs/PRIVACY-v0.3.1.md`, for example `https://YOUR-SITE/total-loss-club/privacy` |
| Marketing URL (optional) | leave empty |
| Copyright | **TO DO by owner:** `2026 YOUR LEGAL NAME` (Apple adds the © sign itself). "Overkill & Sons" is a made-up company in the game, not a legal owner |
| Price | Free, no in-app purchases |
| Content rights | "Yes, it contains third-party content, and I have the rights": CC0 art and sound plus open-source code, all listed in `docs/CREDITS-v0.2.md` |

## Notes for Apple's reviewer (4000 bytes)
<!-- field: reviewnotes, max 4000 bytes -->
```text
Hello, and thank you for reviewing TOTAL LOSS CLUB.

No account, no sign-in, no purchases, no ads and no internet connection are needed. The app makes no network requests and works in Airplane Mode.

HOW TO PLAY
1. Hold the device in landscape. The game is landscape only.
2. Tap PLAY, then hold GAS on the right. Tap GAS twice and hold it for the turbo. BRAKE and DRIFT are beside it.
3. Slide your left thumb to steer. FIRE, above GAS, shoots firework rockets at the car or thing that is marked.
4. Hit scenery and traffic to build a chain of points. Tap the points counter to bank them.
Other modes are in the main menu: Race, Crash, Arena, Midnight Rush and Free Roam.

MOTION
Motion data is used only if the player chooses tilt steering in Settings. It is used live to steer the car and is never stored or sent.

PHOTOS
Photo mode (pause menu, results, garage) can save a picture of the car through the share sheet. The app only adds pictures and never reads the photo library.

VIOLENCE
The game is about wrecking vehicles and scenery in an exaggerated, comic way. Cars and streets look realistic, what happens to them does not. The city in the story has been evacuated. All traffic is driverless. There are no pedestrians, no blood and no injuries. A wrecked rival driver pops out inside a padded ball, unhurt. There are no guns: the weapons are a cardboard box of firework rockets, a bowling ball and joke items, and they are only ever aimed at vehicles and buildings. We answered "frequent" for cartoon or fantasy violence and for weapons because this happens all the time.

COMFORT
Screen shake, slow motion, flashes and motion blur can each be turned off in Settings. No flash repeats faster than three times a second.

TECHNOLOGY
The game is written in TypeScript and drawn with WebGL inside the app. All code and content is inside the app; nothing is downloaded after installation.
```

## Screenshots
**To do before a release [L]:** the pictures are from v0.3. Take them again with the new buttons, and add one of a falling building and one of the fireworks.

Made by `tools/store/screenshots.mjs` from the list in `store/scenes.json`; all nine together are in `store/preview-v0.3.jpg`, eight of them next to v0.2 in `store/before-after-v0.2-v0.3.jpg` (the replay picture is new). Apple takes up to ten. The first three do most of the work, because they show in search results.

| # | Caption | Second line | Picture |
|---|---|---|---|
| 1 | Crash for points | Every smash feeds the chain | Evening downtown: a saloon goes over the bonnet, fire behind |
| 2 | Own the night | Wet streets, real reflections, no speed limit | Wet street at midnight, boost flames, a rival alongside |
| 3 | Bring the city down | Fill the meter, then drop a crane on the problem | The tower crane comes down across the avenue, with the interface |
| 4 | Or own the day | Evening on the pier, low sun in the canyon | The pier with the ferris wheel in low sun, two rivals |
| 5 | Six rivals. Long memories. | They race, they shove, they hold grudges | A slide through the red canyon, four rivals behind |
| 6 | Fourteen places to crash | One launch, one very large bill | Crash Mode at the railway bridge, the bill counter running |
| 7 | Watch it again | Stop it, turn it, keep the picture | Replay of Four-Way Stop, stopped as the red car goes over, with the buttons of the replay |
| 8 | Storms roll in mid-race | One city, four districts, no loading screens | Race through the docks in a storm, with the interface |
| 9 | Fourteen ways to wreck | Earn them all. No ads, no purchases, no internet needed | All fourteen vehicles on the ring road |

Every picture is drawn by the running game: real cars, real physics, real light. For most of them the cars and the camera are put in place by hand (like a photo mode), and the interface is hidden where the words stand. The captions are the only thing added. They may only claim what is in the game.

## Icon and launch screen
- Icon: `tools/store/icon.py` (Blender). The three looks iOS wants (normal, dark, tinted) are in `ios/App/App/Assets.xcassets/AppIcon.appiconset`, the other compositions that were tried in `store/icon-concepts-v0.2.jpg`.
- Launch screen: `tools/store/launch.mjs` photographs the game's own boot screen. Run it again whenever that changes.
