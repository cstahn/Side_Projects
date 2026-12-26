/** Words that lose their thin letters and lamps without wires: what the level of detail may never do (see also tools/thin.mjs). */
import { describe, expect, test } from 'vitest';
import { Rng } from '../src/core/rng';
import { glow, mat, WorldBuilder } from '../src/world/builder';
import { Kit, type } from '../src/world/districts/kit';
import { say } from '../src/world/districts/candy-build';
import { words } from '../src/world/districts/rustwater-text';
import { boxWord, tubes } from '../src/world/districts/neon';
import { word } from '../src/world/districts/glasshouse-shops';

/** How many corners of the one piece built here are still drawn from 25, 60, 120 and 220 m on. */
const left = (f: (b: WorldBuilder) => void): number[] => { const b = new WorldBuilder(); f(b); const c = [...b.finish()].filter((q) => q.variant === 'world' && !q.far)[0], I = c.geometry.index!.array; return [c.massCount, ...c.lods].map((n) => new Set(I.slice(0, n)).size).concat(c.geometry.attributes.position.count); };

describe('nothing hangs in the air, no word loses a letter', () => {
  const T = 'I TILT IT'; // thin letters only
  const ways: [string, (b: WorldBuilder, h: number) => void][] = [
    ['kit', (b, h) => type(b, T, 0, 5, 0, h, mat(0xffffff))], ['candy', (b, h) => void say(b, T, 0, 5, 0, 0, h, mat(0xffffff))], ['candy, narrow', (b, h) => void say(b, T, 0, 5, 0, 0, h, mat(0xffffff), { narrow: true })],
    ['docks', (b, h) => void words(b, T, 0, 5, 0, 0, h, mat(0xffffff))], ['tubes', (b, h) => void tubes(b, T, 0, 5, 0, h, 0xff3020)], ['light box', (b, h) => boxWord(b, T, 0, 5, 0, h, glow(0xffffff))], ['shops', (b, h) => word(b, T, 0, 5, 0, h, 0xffffff)],
  ];
  test.each(ways)('%s: a word is there or it is not', (_n, f) => { for (const h of [0.3, 0.5, 0.8, 1.2, 2, 3]) { const q = left((b) => f(b, h)), all = q.pop()!; for (const n of q) expect([0, all], `${h} m high: ${q.join(' ')} of ${all}`).toContain(n); } });
  test('a wire is drawn as far as the lamps on it', () => { const q = left((b) => new Kit(b, new Rng(1)).cable({ x: -12, y: 7, z: 0 }, { x: 12, y: 7, z: 0 }, 1)); expect(q[0]).toBe(q[4]); expect(q[2]).toBe(q[4]); });
});
