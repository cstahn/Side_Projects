# Resume note, v0.4 (paused on 26 December 2026)

**Paused by the owner** at a clean stopping point. **No build work on this game until the owner says resume.**

## Where it stands
| | |
|---|---|
| Branch | `claude/wreckline`, draft pull request 4 (its text still describes v0.3.1; not merged) |
| Code | v0.4.0: everything is built, both rounds of repairs are in. Not delivered |
| Playable link | https://claude.ai/artifact/UBpkQtW96rmRsX4NZrANC9 shows **v0.3.9**, the preview with only the new controls and the turning map (`docs/PREVIEW-v0.3.9.md`). The owner has not tried it yet |
| Last finished release | `releases/total-loss-club-v0.3.1.html` |
| Tests | Full run on a frozen copy of commit ea099bb (the game itself has not changed since): **2,140 passed, 7 failed**, 320 skipped (browser and scratch tests that need a switch). The five main browser files passed shortly before the last repairs: 328 of 328. Type check clean, map up to date |

## What v0.4 has that v0.3.1 has not
1. **Controls:** nothing drives by itself. GAS held = gas, let go = the car rolls, double tap and hold = TURBO until it is empty or let go. A brake that comes on gently. The old way is a setting ("Automatic driving").
2. **Map** that turns with the car like a GPS.
3. **More to blow up:** cars, tankers and drums in chains, 123 houses that fall, holes in ordinary walls, balconies, three weapons (rockets, bowling ball, GRAND FINALE).
4. **Turn banner** kept, and made honest: green = go on, yellow = let go of gas, red = brake.

Plan and decisions: `docs/PLAN-v0.4.md`. How it works: `docs/ARCHITECTURE-v0.4.md`. What the testers found and what was repaired: `docs/PLAYTEST-ROUND-10-v0.4.md`.

## The seven red tests
None of them is a crash of the game. Not repaired because of the pause.

| Test | What it says |
|---|---|
| ball-seen | The bowling ball stays in the picture in 74 % of the shots on the upright phone and 81 % on the wide one; 80 % wanted. The helper had measured 90 % before the last joining |
| finale-way | GRAND FINALE in races: found a rival in 4 of 7 shots when one was in reach, too few for the test (arena 8 of 8) |
| hands-robots | "Lifting matters": full gas with sliding all the time takes 207 s where the test wants over 223. Look at the limit first: sign and brake have changed since it was set |
| race-playtest, R7 R8 | One free roam after a race: 105 m where at most 95 are allowed |
| race-sign, by hand | One case in which the sign changes its mind in the middle of a corner |
| sign-bends | One corner in the whole races where something breaks into the countdown |
| third-read | A car brought by free roam is announced twice for the Tusk. Older than the last two rounds of repairs |

## First step on resume
1. Ask the owner how v0.3.9 felt (questions below). The answer may change the controls.
2. `git checkout claude/wreckline`, `npm ci`, `npx tsc --noEmit`, `node tools/bake-map.mjs --check`.
3. Start with the memory question (next chapter, number 1). Nothing else stands between v0.4 and the link except the final checks (number 2).

## Unfinished, in this order
1. **Memory in long play (the only thing that could make the iPhone close the page).** In Safari's engine v0.4 took about 150 MB more than v0.3.1 after half a minute of Rush and a race (1,775 to 1,951 MB against 1,584 to 1,842; two runs of one build differ by up to 90 MB). Loading and the first 20 seconds are no heavier than v0.3.9: they need 1,200 MB.
   - Known: what the game itself holds differs by 7 MB. In a first measurement of the engine's inside, lists, objects and graphics of both builds were nearly equal after stepping, so the extra is probably rubbish that waits to be thrown away, or this computer's software graphics. Not proven.
   - Do: `WEB=1 npx vite build --outDir dist-web`, then `node tools/phone.mjs session --dir dist-web --with releases/total-loss-club-v0.3.1.html --runs 3`. This new check has **never been run** from start to end. Goal: v0.4 at or below v0.3.1 within the noise.
   - An idea that is written but not proven, so it is not in the game: `docs/notes-v0.4/physics-lend.diff` (its `lend()` part: vectors for the physics take turns instead of being thrown away). Scripts for looking inside: `docs/notes-v0.4/phone-scripts/`.
2. **Final checks of the joined game**, in this order: the red tests above; `node tools/check-systems.mjs`, `node tools/check.mjs all`, `node tools/store/check.mjs`; `tools/load.mjs`; `tools/phone.mjs count` (285 MB of 295 before the repairs, not measured since), `live --limit 1300 --tap play` and the upright sandboxed page.
3. **Play it once** from the first run to a race, a crash and the arena, upright. Nobody has played the repaired version from start to end. Watch for: the brake (3.2 s from 100 mph), the banner, GRAND FINALE (about one wrecked rival per shot, perhaps too strong: `TUNE.finale.direct`), rammed cars that burst in the lane, the first seconds after PLAY.
4. **Small things left open:** two shaders are still built late (the clock of HOT POTATO, the garage hall); the ram pays more than the shot in the arena for two of three robots only; about one careful try in fifteen misses the last step at the far crash sites; houses at ALL DENTE, EXACT CHANGE, CLOSED SOON and RINSE & HOPE are good from one side only.
5. **Sound:** nobody has listened to the new sounds (bangs, rockets, bowling ball, falling houses). The rules for them are tested, the taste is not.
6. **Papers for the delivery:** STATUS, RELEASE-NOTES and PROOF for v0.4, the text of pull request 4, new store pictures.
7. **Deliver:** `npm run build:single` to `releases/total-loss-club-v0.4.html`, then the same link, then ask the owner to try it in the Claude app.

All notes of the testers and helpers are in `docs/notes-v0.4/` (raw, paths in them to `/dev/shm` and `/tmp` are gone).

## Open questions to the owner
- **v0.3.9, in the Claude app on the iPhone:** does holding GAS feel right? Does the double tap start the turbo when you want it, and never by accident? Is the turning map good?
- **How long did you play, and did the game close by itself?** Not known for v0.3.1 either.
- May races keep the small steering help? (While you steer into a corner in a race, the car follows the street; thumb off = straight on. Free driving has no help at all.)
- Is an age rating of 13+ all right? (The rockets make 9+ unlikely.)
- Nobody has listened to the new sounds, and no real iPhone has run v0.4.

## Good to know
- Nothing is running and nothing was deleted. 14 scratch tests (`tests/zz-*.test.ts`) are in the project on purpose; they skip themselves.
- A test note from the owner that names no app means the Claude app: the page stays upright, the game lies across (`tools/play.mjs start NAME --upright`).
- Do not put a version into the link before it has passed the phone check: v0.3 closed itself on the real iPhone.
- The store texts are drafts for v0.4 (`docs/STORE-LISTING-v0.4.md`), the store pictures still show v0.3.
