# Resume note, v0.4 (paused on 26 December 2026)

**Paused by the owner** at a clean stopping point. **No build work on this game until the owner says resume.**

## Where it stands
| | |
|---|---|
| Branch | `claude/wreckline`, draft pull request 4 (its text still describes v0.3.1; not merged) |
| Code | v0.4.0: everything is built, both rounds of repairs are in. Not delivered |
| Playable link | https://claude.ai/artifact/UBpkQtW96rmRsX4NZrANC9 shows **v0.3.9**, the preview with only the new controls and the turning map (`docs/PREVIEW-v0.3.9.md`). The owner has not tried it yet |
| Last finished release | `releases/total-loss-club-v0.3.1.html` |
| Tests | TESTS_LINE |

## What v0.4 has that v0.3.1 has not
1. **Controls:** nothing drives by itself. GAS held = gas, let go = the car rolls, double tap and hold = TURBO until it is empty or let go. A brake that comes on gently. The old way is a setting ("Automatic driving").
2. **Map** that turns with the car like a GPS.
3. **More to blow up:** cars, tankers and drums in chains, 123 houses that fall, holes in ordinary walls, balconies, three weapons (rockets, bowling ball, GRAND FINALE).
4. **Turn banner** kept, and made honest: green = go on, yellow = let go of gas, red = brake.

Plan and decisions: `docs/PLAN-v0.4.md`. How it works: `docs/ARCHITECTURE-v0.4.md`. What the testers found and what was repaired: `docs/PLAYTEST-ROUND-10-v0.4.md`.

## First step on resume
1. Ask the owner how v0.3.9 felt (questions below). The answer may change the controls.
2. `git checkout claude/wreckline`, `npm ci`, `npx tsc --noEmit`, `node tools/bake-map.mjs --check`.
3. Start with the memory question (next chapter, number 1). Nothing else stands between v0.4 and the link except the final checks (number 2).

## Unfinished, in this order
OPEN_LIST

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
