# WRECKLINE: Status v0.1

*Read this first if you are picking the project up. Updated at every milestone and big merge.*

**Now:** M0 (plan) done. M1 (vertical slice) in progress: modules are being built in parallel, not yet joined up.

| Area | State |
|---|---|
| Plan, art bible, contracts | Done |
| Night shader, bloom, wet reflections, model viewer | Works in the viewer |
| Physics wrapper | Works, tested |
| Everything else | Being built |

## How to run
```
cd wreckline && npm install && npm run dev
```
`viewer.html?pack=cars#rivet` shows a model. `node tools/shot.mjs --help` takes screenshots.
Models are rebuilt with Python 3.13 and the `bpy` package: `python tools/blender/cars.py public/assets/cars.bin`.

## Decisions made so far
- **Name:** WRECKLINE. No game with that name turned up in web searches. The App Store itself could not be searched from here, so check it by hand.
- **Look:** changed from a sunny poster style to nostalgic midnight street racing at the owner's request (art bible v0.2).
- **kenney.nl** refuses automated downloads, so CC0 packs come from opengameart.org, ambientcg.com and polyhaven.com.
