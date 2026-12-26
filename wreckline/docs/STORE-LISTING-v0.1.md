# TOTAL LOSS CLUB: App Store listing v0.1

Ready to paste into App Store Connect, once the tags are gone.

**Checked.** Every claim below was tested in the joined-up game on 23 December 2026 (`node tools/check-systems.mjs`, `node tools/check.mjs all`). Tilt and game controllers work in code and in the browser, but nobody has tried them on a real iPhone yet, so try both before release.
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
Midnight street demolition
```

## Promotional text (170 characters, can be changed any time without review)
<!-- field: promo, max 170 -->
```text
One long night, one doomed city. Drift, smash and chain your way through Splinter Bay, then bank it or risk it all. No ads, nothing to buy, no internet needed.
```

## Description (4000 characters)
<!-- field: description, max 4000 -->
```text
The city comes down at dawn. You have one long night, a fast car, and permission.

TOTAL LOSS CLUB is street racing where crashing is the reward. Press Play and you are already moving. Smash the noodle stall, launch the van in front, watch the number climb.

BANK IT OR RISK IT
Near misses, drifts, jumps, smashes and wrecks all feed one chain. Mix your moves and the multiplier grows. Bank it and the points are yours. Get wrecked and the multiplier is gone.
Wrecked? Time slows and you steer what is left of your car. Clip any car on the way down and you keep your multiplier.

BRING THE CITY DOWN
Drive with style to fill the Mayhem meter, then spend it on something enormous. Drop a tower crane. Topple a water tower. Send a ferris wheel rolling down the pier.
Chain reactions keep paying whoever started them.
Fill the whole meter and you can change the route of the race itself.

SIX RIVALS WHO REMEMBER
Nana Torque is patient, precise and merciless in corners. Moose just shoves. The Accountant hunts whoever is holding the biggest unbanked chain. They race, they make mistakes and they hold grudges.

TEN POWER-UPS, NONE OF THEM SENSIBLE
Turn into a giant. Swing a wrecking ball. Stick a ticking parcel on somebody else. Every one has a counter if you can find it.

ONE CITY, FOUR DISTRICTS, NO LOADING SCREENS
Neon towers, oily docks, a red canyon and a boardwalk full of lights, all joined by one ring road. Race under midnight neon, in bright sunshine or into the sunset. Rain slicks the streets and storms roll in mid-race.

FOURTEEN VEHICLES WITH CHARACTER
A muscle coupe, an angry hatchback, a hot rod, a taxi, a buggy, an armoured bank van, even a night bus. Each has a talent of its own, a job it does best and a task that unlocks it. They dent, shed parts and drive differently for it.
Earn vehicles, paint and upgrades by driving.

FOUR WAYS TO PLAY
Race through the open city, any way you like, against rivals who know the shortcuts. Outlast everyone in the Demolition Arena. Drive to one of fourteen crash sites, get the plan, then cause the most expensive accident in town. Or roam free, find a rival, flash your lights and see who is faster.

PLAYS YOUR WAY
Touch, tilt or game controller.
Left-handed layout, colour-blind palettes, and off switches for screen shake, flashes, slow motion and motion blur.

NO CATCH
No ads. No purchases. No account. No tracking. No internet needed.

Every other vehicle in traffic is driverless, and every wrecked rival walks away complaining. The cars get hurt. The people do not.
```

## Keywords (100 bytes, commas, no spaces after commas)
<!-- field: keywords, max 100 bytes -->
```text
car,race,drift,smash,wreck,destruction,arcade,offline,tuner,neon,stunt,traffic,derby,nitro,night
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
Please try three things and tell us how they felt:
1. Your first ten seconds after pressing Play. Did you smash something and see a number climb?
2. Steering with your thumb right at the edge of the screen. Did the phone ever leave the game by accident?
3. Banking a chain, and losing one. Was it clear what happened?
If it stutters, open Settings, turn on the Performance meter and send a screenshot. Low Power Mode slows every game down, so switch it off first.
```

## Category
| Field | Answer |
|---|---|
| Primary category | **Games** |
| Subcategories (up to two) | **Racing**, **Action** |
| Secondary category | leave empty |

## Age rating: target 9+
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
| **Cartoon or fantasy violence** | **Infrequent** | Cars and buildings are wrecked. Harm to a character is rare and comic: a wrecked rival pops out in a padded ball. Gives **9+** |
| Realistic violence, prolonged graphic or sadistic violence | None | No people in traffic, no blood, nobody hurt |
| **Guns or other weapons** | **Infrequent** | No guns. Wrecking ball and ticking parcel used against vehicles. Also 9+, so the honest answer costs nothing |
| Gambling, simulated gambling, loot boxes | No / None | "Bank" means saving your score. Nothing is bet and nothing is bought |
| Contests | None | Apple means users competing with each other. Rivals are computer drivers |
| Made for Kids | **No** | The Kids category has strict extra rules and cannot be undone |

**Be aware:** crashing is constant in this game. If App Review decides that vehicle wrecking counts as *frequent* cartoon violence, the rating becomes **13+**. The review notes below explain why we answered "infrequent". Do not argue twice; 13+ is fine too.

## URLs and legal lines (the owner must fill these in)
| Field | Value |
|---|---|
| Support URL (required) | **TO DO by owner:** a public web page with a real way to contact you, for example `https://YOUR-SITE/total-loss-club/support` |
| Privacy Policy URL (required) | **TO DO by owner:** a public page with the text of `docs/PRIVACY-v0.1.md`, for example `https://YOUR-SITE/total-loss-club/privacy` |
| Marketing URL (optional) | leave empty |
| Copyright | **TO DO by owner:** `2026 YOUR LEGAL NAME` (Apple adds the © sign itself). "Overkill & Sons" is a made-up company in the game, not a legal owner |
| Price | Free, no in-app purchases |
| Content rights | "Yes, it contains third-party content, and I have the rights": CC0 art and sound plus open-source code, all listed in `docs/CREDITS-v0.1.md` |

## Notes for Apple's reviewer (4000 bytes)
<!-- field: reviewnotes, max 4000 bytes -->
```text
Hello, and thank you for reviewing TOTAL LOSS CLUB.

No account, no sign-in, no purchases, no ads and no internet connection are needed. The app makes no network requests and works in Airplane Mode.

HOW TO PLAY
1. Hold the device in landscape. The game is landscape only.
2. Tap PLAY. The car is already moving and accelerates by itself.
3. Slide your left thumb to steer. DRIFT and BOOST are on the right.
4. Hit scenery and traffic to build a chain of points. Tap the points counter to bank them.
Other modes are in the main menu: Race, Crash, Arena, Midnight Rush and Free Roam.

MOTION
Motion data is used only if the player chooses tilt steering in Settings. It is used live to steer the car and is never stored or sent.

VIOLENCE
The game is about wrecking vehicles and scenery in a cartoon style. The city in the story has been evacuated. All traffic is driverless. There are no pedestrians, no blood and no injuries. A wrecked rival driver pops out inside a padded ball, unhurt. We answered "infrequent" for cartoon or fantasy violence because harm to characters is rare and comic, even though vehicle damage is common.

COMFORT
Screen shake, slow motion, flashes and motion blur can each be turned off in Settings. No flash repeats faster than three times a second.

TECHNOLOGY
The game is written in TypeScript and drawn with WebGL inside the app. All code and content is inside the app; nothing is downloaded after installation.
```

## Screenshots
See `tools/store/screenshots.mjs` and `store/scenes.json`. Suggested order (the first three do most of the work, because they show in search results):
1. A big crash with the chain counter high
2. The crane coming down
3. Wet neon street at full boost
4. Rivals and a power-up
5. Four districts or a storm
6. Garage

Captions must also only claim what is in the game: they carry the same tags in `store/scenes.json`.
