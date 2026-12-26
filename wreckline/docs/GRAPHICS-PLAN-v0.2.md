# TOTAL LOSS CLUB: Graphics plan v0.2 (the contract for everybody who works on it)

Read `docs/ART-BIBLE-v0.3.md` first, then this, then `docs/ARCHITECTURE-v0.2.md` for how the game is built.

## Budgets
| | Phone (`low`, `medium`, `high`) | Computer (`ultra`) |
|---|---|---|
| Draw calls, whole picture with shadows, mirror, probe | under 200 | under 260 |
| Triangles, whole picture | under 300,000 | under 700,000 |
| Texture memory | under 160 MB | under 350 MB |
| Download, one file | under 60 MB | same |

Nobody has a real phone here. So: count, stay under, say what you counted. No feature may exist only on `ultra` if the owner's first impression on a phone depends on it.

## The reference: what right looks like
`tools/blender/studio.py` photographs any packed car with a path tracer, real light and correct materials. Two uses: judging a body (form, gaps, wheels), and judging the game's shader (it should come close to that picture).
`WL_THREADS=2 /opt/bvenv/bin/python tools/blender/studio.py <pack.bin> <mesh> out.png --views 34f,34r,side,lamp --light studio|day|night|street` (more options in its header: `--zebra`, `--clay`, `--view wheel`).
Light files are in `/tmp/claude-0/s/826104784036/scratchpad/hdri/` (Poly Haven, CC0).

## Mesh format (as before, plus)
`src/render/kinds.ts` is the list; `tools/blender/wl.py` has the same numbers. New kinds, for cars:

| Kind | No. | What the shader draws |
|---|---|---|
| CARBON | 15 | woven carbon fibre (2 mm) under clear coat, by position on the car |
| GRILLE | 16 | black honeycomb with dark depth behind it; aMat.z = cell size in mm (12 = default) |
| LENS | 17 | clear cover over a lamp: nearly invisible, sharp reflection. Drawn in the glass pass |
| DISC | 18 | turned metal (brake disc): fine rings round the wheel axis, stretched highlight |
| CABIN | 19 | inside the car: rough cloth, leather, plastic; gets little light |

- **RUBBER** (tyres): aMat.z = 0 tread, 255 side wall. The shader adds tread blocks and side wall ribs round the wheel axis.
- **GLASS** (cars): one thin sheet, really see-through near the camera. Behind it there is a real cabin. A black border (MATTE, gloss .85) runs round every pane.
- **HEAD / TAIL**: only the shining element itself: a thin LED bar, a projector lens. The housing round it is MATTE black or METAL, with LENS over the lot.
- **PAINT**: aCol white, aCol.a = baked shade. PAINT2 the same for the second colour.
- Car meshes have **16-bit normals**: `finish(..., n16=True)` in wl.py, `n16: true` in the pack header. Eight bits make steps in reflections.
- Parts (0..19), pivots, `meta` and the outer sizes in `src/vehicle/defs.ts` **do not change**: the physics stays as it is.

| Body | Full | `_lo` |
|---|---|---|
| Player's fourteen | 25,000 to 40,000 triangles, under 40,000 corners | 1,500 to 2,500 |
| Traffic (sedan, taxi, hatch, van, boxtruck, bus, mixer, tanker) | 8,000 to 14,000 | 500 to 900 |

Between them the game draws coarser lists of triangles over the same corners (`tools/car-mids.mjs`), so there is one more step at 30 % and one at 12 %.

## Light and surfaces
- One shader, `src/render/midnight.ts`, stays the only one for solid things. Physically based: GGX highlights, energy kept, roughness from `gloss`.
- **Surroundings:** `U.uEnv`, a small cube picture of the real street round the camera's subject, one side per frame, blurred down its mip levels. Every glossy thing reads its reflection there, every matt thing its ambient light from the last levels.
- **Textures**, three arrays with the same layer numbers (`src/render/layers.ts`):
  - `U.uTex` mask as before: R tone, G second colour, B glow, A gloss.
  - `U.uAlb` photo colour relative to its own mean: rgb * 2 multiplies the colour; A = height.
  - `U.uNrm` RG normal, B roughness, A shade in the cracks.
- Post: filmic curve, contact shade from the depth picture, bloom only for real lights, motion blur.

## Rules for working at the same time
- Edit **only the files you own**. No git. No new npm packages. Do not touch `docs/` unless told.
- Heavy work (browser, Blender, vitest) goes through `tools/lock.sh`. Keep a single check under a minute: small pictures while you search, one big one at the end.
- Look at your own pictures with the Read tool, with a hard eye, and compare with the target. Then improve, again and again. **Never report what you have not looked at.** Say plainly what is still weak.
- CC0 only (Poly Haven, ambientCG), licence noted for `docs/CREDITS`. Nothing that shows a real brand.
- `npx tsc --noEmit` must pass for your files.
