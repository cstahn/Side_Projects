# Guide for contributors (subagents) v0.1

Project root: `/home/user/Side_Projects/wreckline`. Read these first, in this order:
1. `docs/BRIEF-v0.1.md` (what the owner wants) and `docs/ART-BIBLE-v0.2.md` (**nostalgic early-2000s midnight street racing**: wet neon streets, sodium lamps, glossy tuner cars, underglow, bloom)
2. `docs/GAME-DESIGN-v0.1.md`
3. `docs/ARCHITECTURE-v0.3.1.md`, `src/core/types.ts`, `src/core/contracts.ts` (**the contract; do not edit these two files**, ask for changes in your report)

## Rules
- **Only create or edit files you own** (listed in your task). Others are working at the same time. If you need something from another module, code against its interface and stub it inside your own test page or test file.
- Never run git commands that change anything. The lead commits.
- Do not add npm packages. Do not touch package.json, vite.config.ts, tsconfig.json.
- Everything original. No real brands, car makers, people, landmarks, or names from existing games. Rating 9+: no people get hurt, traffic is driverless, no gore, no alcohol, gambling or drugs.
- Outside assets: only CC0 from polyhaven.com, ambientcg.com, opengameart.org (kenney.nl refuses downloads; Kenney's packs are also on opengameart.org). Check the licence on the page itself. Do not edit CREDITS; give exact rows (asset, author, licence, URL, use) in your report. Unpack downloads in a new empty folder in your scratch area.
- Files with a version in the name for docs and release builds only (`X-v0.1.md`).
- TypeScript strict must pass: `npx tsc --noEmit`. Fix errors in your files only.
- Game code allocates nothing per frame if it can be avoided (reuse vectors), and pools everything that comes and goes. Target is a phone: under 200 draw calls, 300k triangles, 5 ms physics for the whole game.
- Randomness in game logic comes from `g.rng`, never `Math.random()` (visual-only sparkle may use it).

## Machine etiquette (4 cores, no graphics card, many agents at once)
- **Browser, Blender or long CPU jobs go through the lock:** `tools/lock.sh <command...>`. At most 2 run at once. **Vitest counts as heavy too:** run it as `tools/lock.sh npx vitest run <your files> --maxWorkers=1`. The machine ran out of memory once. Never leave a browser or server running when you finish. Stop only processes you started.
- Keep each check under about a minute. No `sleep` loops.
- Scratch files go in `/tmp/claude-0/s/826104784036/scratchpad/<your-name>/`.

## Seeing your work
- `tools/lock.sh node tools/shot.mjs --help` takes screenshots of any page in the project (it starts its own dev server). Look at the PNGs with the Read tool, judge them against the art bible, fix, repeat. **Do not report work you have not looked at.**
- `viewer.html` shows any packed model with the real game shader (see the header of `src/debug/viewer.ts`).

## Your final report
Plain and short: what works (and how you checked), what is weak or missing, contract changes you need, credits rows, how to call your module. Never call a placeholder done.
