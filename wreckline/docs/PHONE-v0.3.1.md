# TOTAL LOSS CLUB: the phone round v0.3.1

*Work paper. The two faults a tester found on a real iPhone on 25 December 2026, how they were reproduced, and what was done.*

## What the tester said, word for word
> I tested the new version of the racing and destruction game. In Claude the system can't tell when I rotate my iPhone so the loading screen to rotate never disappears. I opened the native browser safari, the game loads and I see all models and play. Both buttons cause the game to crash and reload. Current version is unplayable

## Fault 1: "Turn your phone" never goes away in the Claude app
The Claude app keeps a page upright, however the phone is held. The game waited for a wide page (`@media (orientation: portrait) and (max-width: 560px)`), so it waited for ever. A phone with its rotation lock on has the same problem in Safari.

## Fault 2: any button crashes the page in Safari
**Reproduced on 26 December 2026** with Safari's engine (WebKit 2.52) on Linux and a memory limit like the one an iPhone sets for a page (`tools/phone.mjs`):

| Limit for the whole browser | v0.3 |
|---|---|
| 2,000 MB | lives |
| 1,700 MB | loads, shows the title and the car, **is killed 2 seconds after PLAY** |
| 1,650 MB and less | is killed while loading or on the title |

So the two buttons are the two on the title, PLAY and ALL MODES. Neither is broken itself: the page was already at the edge, and the first tap (sound unpacked, city drawn) pushed it over. What the memory was made of, on the title: program and packed files 76 MB, arrays 300 MB, sound 61 MB, graphics 371 MB; the rest is what the browser had not given back after loading.
