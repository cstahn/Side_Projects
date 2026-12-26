# TOTAL LOSS CLUB: the phone round v0.3.1

*Work paper. The two faults a tester found on a real iPhone on 25 December 2026, how they were reproduced, and what was done.*

## What the tester said, word for word
> I tested the new version of the racing and destruction game. In Claude the system can't tell when I rotate my iPhone so the loading screen to rotate never disappears. I opened the native browser safari, the game loads and I see all models and play. Both buttons cause the game to crash and reload. Current version is unplayable

## Fault 1: "Turn your phone" never goes away in the Claude app
The Claude app keeps a page upright, however the phone is held. The game waited for a wide page (`@media (orientation: portrait) and (max-width: 560px)`), so it waited for ever. A phone with its rotation lock on has the same problem in Safari.

**What was done:** the game lies on a stage of its own (`src/ui/stage.ts`). On an upright phone the stage is turned by a quarter, picture, menus, thumb controls and loading screen together. Hold the phone sideways and everything is the right way up. When the page does turn, the stage straightens at once, also in the middle of a run. The "turn your phone" screen no longer exists. A small button on the title turns the picture round for people who hold the phone the other way.

## Fault 2: any button crashes the page in Safari
So the two buttons are the two on the title, PLAY and ALL MODES. Neither is broken itself. An iPhone throws a page out that takes too much memory and loads it again, and v0.3 took far too much. Two reasons, and they add up:

**Reason 1: the game itself was too big.** Reproduced on 26 December 2026 with Safari's engine (WebKit 2.52) on Linux and a memory limit like the one an iPhone sets for a page (`tools/phone.mjs`; the whole browser is counted, an empty one takes about 200 MB):

| Limit for the whole browser | v0.3 | v0.3.1 |
|---|---|---|
| 1,700 MB | loads, shows the title and the car, **is killed 2 seconds after PLAY** | lives |
| 1,600 MB | killed on the title; with ALL MODES as well | lives with PLAY and with ALL MODES |
| 1,300 MB | killed while loading | lives |
| 1,200 MB | killed while loading | killed 4 seconds after PLAY; lives on the two lightest steps |
| Highest point in the first half minute, no limit | 1,946 MB | 1,263 MB |

These are single runs, and two runs of one build differ by up to 170 MB. Over a long evening (every mode, one page, nine minutes and more) the browser went on growing to about 2,000 MB, and with a limit of 1,600 MB it was closed after four to nine minutes. Nearly all of that growth was the software graphics of this computer, which an iPhone does not have; what the game itself holds levels off after the first round (scripts 250 to 300 MB, graphics 185 to 200, sound at most 25). So a long evening is the one thing that is **not proven**.

**Reason 2: Safari on Apple devices copied our triangle lists.** This one cannot be shown on any machine here. It was found by reading Safari's own source code. Apple's graphics take certain values from the first corner of a triangle, the web standard from the last. So Safari turned the whole triangle list round for nearly every draw call, about 750 in a picture, each time into a fresh piece of memory. By our count that asked for 230 to 310 MB **per picture** in v0.3 as soon as the driving began, with two or three pictures on their way at once. On an iPhone this memory counts against the page.

### What was done against reason 1
What the game holds on the title, counted in Chrome with the measures of an iPhone (`tools/phone.mjs count`):

| MB | v0.3 | v0.3.1 | How |
|---|---|---|---|
| Program and objects | 76 | 39 | Packed files are no longer part of the program: small files, read one after the other, each forgotten when used |
| Lists of numbers | 300 | 75 | City and props go straight to the graphics chip, cars nobody drives lie zipped |
| Sound | 61 | 1, at most 25 in play | One file unpacked at a time, nothing before the first tap, one tune at a time |
| Pictures and shapes on the chip | 371 | 153 | The phone's chip packs the pictures itself while loading (ASTC); 11,000 props share their shapes |

### What was done against reason 2
`src/render/apple.ts`. One setting tells WebGL to use the first corner too. In this game all corners of a triangle carry the same value, so the picture does not change (compared, and `tests/first-corner.test.ts` keeps it so). Two smaller traps of the same kind are out of the way as well: a dent copied a car up to 30 times in one picture, and Safari stood still in every second picture to read a list back. In our model of Safari's rules there are no such waits any more.

### And if a phone still throws the page out
`src/core/guard.ts` notices at the next start. Then the game comes back lighter, step by step: smaller pictures and less sound, then the smallest of everything, then plain and without sound. It says so on the title, pays the run that was cut off, and never reloads for ever: after three deaths in a row before any tap there is a page with a TRY AGAIN button.

Tapping the version number on the title five times opens a panel that says what the phone did (or put `?info` behind the address).

## What could and could not be reproduced without a real iPhone

| | |
|---|---|
| The crash after PLAY and after ALL MODES | **Reproduced**, in Safari's engine on Linux with a memory limit. The real limit of the tester's iPhone is not known |
| The copies of the triangle lists | **Not reproduced.** Read in Safari's source (Safari 16.4 to 26) and counted with our own draw calls. That it is switched off on a real iPhone shows in the panel: "first corner yes" |
| The upright page of the Claude app | **Imitated** with an upright page in a frame like the app's, in Chrome's phone mode and in Safari's engine. The app itself was not tried |
| Swipes of the app (sheet down, back from the edge), tilt steering, packing pictures on Apple's chip | **Not tried on a real device** |
| How smooth it runs, how warm the phone gets, how it sounds | **Unknown** |

## What the machines say about v0.3.1
| Check | Result |
|---|---|
| Unit and simulation tests | 1,657 passed, 0 failed |
| Buttons, layout and the turned page in a browser | 274 passed, 0 failed |
| Every system in the running game (`tools/check-systems.mjs`) | 110 work, 0 do not |
| Long run, score, memory, modes, crash sites, chaos (`tools/check.mjs all`) | 46 passed, 0 failed |
| Store and iPhone project files (`tools/store/check.mjs`) | 0 problems, 2 left to do (your name and addresses) |
| Fresh eyes | Four readers and three testers looked for what only fails on a phone, two more read Safari's source. What they found is repaired, apart from three trifles that harm nobody |

## For the next test on a real iPhone
1. The link in the Claude app, phone held sideways: is the picture the right way up, does steering work, does the app take a swipe for itself?
2. The link in Safari: PLAY, then ALL MODES, then a race.
3. If anything goes wrong: open it again, tap the version number five times and send a photo of the panel.
