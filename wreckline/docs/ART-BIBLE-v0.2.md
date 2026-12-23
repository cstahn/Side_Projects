# TOTAL LOSS CLUB: Art Bible v0.2

*Changed in v0.2: the owner asked for nostalgic midnight street-racing graphics. This replaces the sunny "Sunprint" poster look of v0.1. Later addition, also from the owner: some events in real daylight, see Time of day.*

## The look in one sentence
**"Midnight '03": the street-racing game you remember from a CRT in 2003, as good as you remember it, not as it really was.**

Wet black roads full of reflected neon. Orange street lamps. Glossy tuner cars with coloured light under them. Everything glows a bit too much, and speed smears it all into streaks.

## Why this works
- Darkness hides low polygon counts. Light, gloss and reflection do the work.
- One shader for everything keeps it fast and makes it feel like one game.
- Everything is **our own**: no real car makers, brands, shops, city landmarks, or lookalikes of any existing game's logo, cars, menus or map.

## The eight rules
1. **The road is the hero.** Dark, wet-looking asphalt with long vertical smears of every light above it. Even on "dry" nights it has a sheen. By day it is dry, light and easy to read.
2. **Black is never black.** Darkest tones are indigo or teal. Every scene has haze lit by the city.
3. **Two lights fight.** Warm sodium orange (#ff9a3c) against cool neon (cyan #29e0ff, magenta #ff2e9a). Every view shows both.
4. **Light sources are shapes.** Tubes, bulbs, window grids, signs, lamps, tail lights. Bright core, coloured halo. They bloom.
5. **Cars are jewellery.** Deep gloss paint, sharp reflections of lamps sliding over the body, chrome, clear lamps, underglow, vinyl stripes. Wide arches, big rims, low stance, spoilers.
6. **Speed smears.** Tail lights and lamps leave trails on boost. Edges of the screen stretch.
7. **Big, medium, small.** Towers and glow at the back, signs and lamps in the middle, busy glowing detail at road level where the speed is.
8. **Damage is sparks and light.** Showers of orange sparks, flickering lamps, shattered glass catching neon, bare bright metal, fire light on wet road. Never gory.

## District light
| | Key light | Neon | Haze / shadow | Feeling |
|---|---|---|---|---|
| **Glasshouse** (downtown) | sodium #ff9a3c | cyan #29e0ff, magenta #ff2e9a | indigo #1a1840 | Towers, screens, steam, wet avenues |
| **Rustwater** (docks) | sodium #ff8424, white floodlight | green #4dffa6 | teal #0b2a33 | Cranes with red beacons, flare stacks, oily water |
| **Redrock** (canyon) | moon #a9c4ff | motel red #ff4438, amber #ffb52e | maroon-violet #2a1230 | Starry sky, lonely neon, headlights on rock |
| **Candy Coast** (boardwalk) | fairground bulbs #ffd27a | pink #ff5fa8, mint #4de8c2 | purple-blue #1c1a4a | Art-deco neon, palms, ferris wheel lights in the sea |

UI inks: white #f4f7ff, midnight #0a0a1c, sodium #ff9a3c, boost cyan #29e0ff, mayhem magenta #ff2e9a, bank green #7dff6a.
**Magenta with a pulsing outline belongs to things you can trigger.**

## Time of day
Home is **midnight**. Daylight is the second look, asked for by the owner so that fast driving is easier on the eyes: about a third of the events run in clear morning, day or golden hour. It must be recognisable as the same game: saturated, strong shapes, coloured shade, gloss, long view. Never brown smog, never flat grey.

**What changes with the sun up** (all of it follows `uNight`, so every hour in between works)
- **Sky**: real colour with round, heaped clouds standing on the horizon, lit on the sun's side and blue in their shade. Haze is thin: you see the far shore and the mountains.
- **Light**: one hard sun with crisp shadows. Shade is coloured (violet in town, teal at the docks, warm from the rock), never black: lanes and kerbs can be read in the shade too.
- **Road**: dry warm-grey tarmac with white and yellow paint. No mirror when it is dry. Rain brings the mirror back at any hour.
- **Walls**: painted colours open up, window panes carry the sky.
- **Cars**: clear coat that catches sky, clouds and one hot glint of the sun.
- **Lamps and neon**: off or pale. Tubes show their own paint. They come on by themselves at sunset and under storm clouds.
- **Glow**: only the sun, its glints and fire bloom. A sunlit wall does not.

| | Morning | Midday | Golden hour and sunset |
|---|---|---|---|
| **Glasshouse** | peach haze, fresh blue | clean city blue, white-gold sun, violet shade between the towers | amber fronts, blue-violet sky |
| **Rustwater** | cream sea mist, teal sky | teal sky, pale green haze, copper steel | amber haze, dark teal above |
| **Redrock** | apricot dust, rose rock | cobalt sky, the hardest sun, rock glowing into the shade | rose sky, violet shade, burning cliffs |
| **Candy Coast** | strawberry haze | postcard turquoise sky and sea, whipped clouds with a breath of pink | pink and lilac, peach walls |

Rain, fog and storm by day: slate sky, wet mirror, lamps on, the road still brighter than at midnight.

**Fog by day is never a white wall.** It is cool, no brighter than the middle of the scale (luminance .165 under a low sun, .25 at noon), a little lighter above than at road height, and it lies low: roofs, hills and the blue sky stand out of it. So white lamps, white lines and dark cars all show up against it. Everybody has the lights on: headlamps, tail lights, reflectors, studs in the road and street lamps count almost as at night (`uLit`), and a low sun glows through (`uMist`). Rule for changes: an oncoming car 60 to 200 m ahead differs from the picture without it by at least 100 of 255, as in our clear daylight. Night fog glows with the city as before.

Dusk (violet and orange), night and the blue hour before dawn stay as they were.

## Shapes
- **Cars**: early-2000s tuner energy. Chunky but low, wide arches, big wheels, body kits, vents, wings, stripes. Real panel gaps. No badge or silhouette that copies a real car.
- **Buildings**: simple big volumes with lit window grids, busy glowing ground floors, neon outlines, rooftop signs, beacons, tanks and vents.
- **Props**: 110 to 120% size so they read at speed. Reflective strips, bulbs or bright paint so they are visible at night from 60 m.
- Bevels catch light. No bare cubes at street level.

## Surfaces
Textures are **masks**, not photos: R = tone, G = second colour, B = glows, A = glossy/wet. CC0 photo textures are simplified and tinted before use. Slightly crunchy detail is welcome, blur is not.

## Effects
- **Light trails** behind lamps on boost and drift. They sink to the road within a car's length and lie on it, unbroken, a hand's breadth above the asphalt, on hills, bends and bridges too: never under it, never across the sky, never beyond the lamp they come from, none in the air. **Lens streaks** on the brightest lamps.
- **Sparks**: many, orange, bouncing, lighting the road.
- **Smoke, steam, tyre smoke**: soft-edged, lit by the nearest neon colour.
- **Explosions**: white core, orange body, black smoke lit from inside, ring on the wet road.
- **Rain**: streaks in lamp cones, ripples in reflections, spray behind wheels.
- **Impact frame**: on the biggest hits, 2 to 3 frames of contrast pop with radial streaks. Off switch: Settings > Flashes.

## Type and interface
- **Display**: Anton, slanted, white with a thin neon glow. Numbers are huge.
- **Text**: Barlow Condensed 600/700, often slanted.
- HUD speaks fluent 2003 street racing: a glowing rev counter with a big digital speed, a boost arc, a neon street map. Cleaner than the originals: thin lines, dark translucent slanted plates, one accent at a time.
- Menus: your car on wet concrete under tube lights, camera drifting, big slanted words.
- HUD stays at the edges. The centre 50% is for the road.

## Do not
Flat grey ground. Plain boxes. Empty horizons. System fonts. Pitch-black areas where the road cannot be read. Brown smog or flat, washed-out daylight. Raw photo textures. Real brands. Clean cyberpunk purple with nothing warm in it.
