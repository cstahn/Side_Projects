/**
 * THE BANNER KEEPS ITS PROMISES, by hand. The driver of plate-kit.ts knows nothing but the plate and is 0.3 or 0.5 s late. Yellow says "letting go is enough": then it has to be enough. Red says "brake": then it must not end in a car that stands in the
 * crossing. LEFT NOW comes at its place in every race, also while the ring for the drift closes. And nobody gets slower by listening.
 * PLATE=all npx vitest run --silent=false tests/race-plate.test.ts drives every course and takes ten minutes; without it six races and three ways through town. On all of them the numbers are a little softer: into an alley or a hairpin from full speed five seconds of
 * rolling would not do, there the plate goes from dark to red, and on the mountain a thumb that is simply held over misses a few hairpins, as it did before.
 */
import { expect, test } from 'vitest';
import { rig } from './modes-kit';
import { plateRace, plateTown, sum, type Turn } from './plate-kit';

const all = process.env.PLATE === 'all', SLOW = all ? 5_400_000 : 600_000, GOOD = all ? 0.8 : 0.85, RED = all ? 0.16 : 0.05, OFF = all ? 0.12 : 0.05;
/** Seconds the same driver (0.3 s, obeys everything) took with the plate and the brake before the repair, commit de208f8. */
const BEFORE: Record<string, number> = { 'race-glass': 71, 'race-candy': 128, 'race-post': 88, 'wreckline-lap': 132, 'race-rust': 138, 'glass-humps': 126, 'candy-lost-property': 101, 'city-1': 126, 'race-lumen': 137, 'glass-curtain': 143, 'hairpin-happiness': 154, 'rw-inventory': 108, 'glass-errands': 138, 'rw-bridge-too-short': 243, 'lost-property': 85, 'flash-flood': 143, 'candy-needlework': 185, 'race-red': 167, 'race-tow': 157, 'glass-crosstown': 113, 'wreckline-widdershins': 133, 'flood-warning': 242, 'race-glass2': 143, 'city-3': 196, 'race-rust2': 134, 'city-4': 235, 'race-candy2': 121, 'city-5': 208, 'race-red2': 72, 'race-ring': 191 };
const FEW = ['race-glass', 'race-rust', 'race-lumen', 'race-tow', 'race-glass2', 'glass-errands'], TOWN = [1, 2, 3], share = (L: Turn[], f: (t: Turn) => boolean): number => L.filter(f).length / Math.max(1, L.length);
test('yellow is enough: whoever only lets go of the gas has no red plate at NOW, and NOW stands there in time', async () => {
  const r = await rig(4), ids = all ? r.modes.races.map((e) => e.id) : FEW;
  for (const react of [0.3, 0.5]) {
    const L: Turn[] = []; let flick = 0; for (const id of ids) { const d = await plateRace(r, id, { react, red: false, ring: true, max: 260 }); L.push(...d.turns); flick += d.flick; } for (const k of TOWN) { const d = await plateTown(r, k, { react, red: false }); L.push(...d.turns); flick += d.flick; }
    console.log(`only yellow, ${react} s late: ${sum(L)}, colours taken back ${flick}`); expect(L.length).toBeGreaterThan(80); expect(share(L, (t) => t.fit === 'brake')).toBeLessThan(RED); expect(share(L, (t) => t.fit === 'fits' || t.fit === 'ease')).toBeGreaterThan(GOOD); expect(share(L, (t) => t.late > 0.1), 'DRIFT took the place of LEFT NOW').toBeLessThan(0.05); expect(flick / L.length).toBeLessThan(0.1);
  }
}, SLOW);
test('whoever obeys all of it stays on the road, never stops in a crossing, is never shouted at when slow, and is no slower than before', async () => {
  const r = await rig(4), ids = all ? r.modes.races.map((e) => e.id) : FEW, both: Turn[] = [];
  for (const react of [0.3, 0.5]) {
    const L: Turn[] = [], slow: string[] = []; let now = 0, was = 0; for (const id of ids) { const d = await plateRace(r, id, { react, ring: true, max: 260 }); L.push(...d.turns); if (BEFORE[id] && d.done) { now += d.time; was += BEFORE[id]; if (d.time > BEFORE[id] * 1.04) slow.push(`${id} ${d.time.toFixed(0)} s, before ${BEFORE[id]}`); } } for (const k of TOWN) L.push(...(await plateTown(r, k, { react })).turns);
    console.log(`obeys everything, ${react} s late: ${sum(L)}; ${now.toFixed(0)} s on the road, before ${was.toFixed(0)}`, slow.join(', ')); both.push(...L); expect(share(L, (t) => t.out > 1), 'off the road').toBeLessThan(react === 0.3 ? OFF : OFF * 1.6 /* half a second late is late */); expect(L.filter((t) => t.v > 5 /* not still picking itself up from the wall before */ && t.low < 3 && t.hit < 6 && !t.lost).map((t) => t.at), 'stood in the crossing, and not for a wall').toEqual([]); expect(L.filter((t) => t.nag).length, 'red below 20 mph').toBe(0); if (!all) expect(slow).toEqual([]); expect(now).toBeLessThan(was * 0.95);
  }
  expect(share(both, (t) => t.out > 1), 'off the road').toBeLessThan(OFF);
}, SLOW);
