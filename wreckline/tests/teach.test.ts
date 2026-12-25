/** The words of the corner lesson fit the hands: steering help on or off, thumb, arrows, tilt, keys, pad. */
import { expect, test } from 'vitest';
import { wordsOf } from '../src/ui/teach';

test('T1 nobody is told to let go of something they do not hold, or to order a corner without steering help', () => {
  for (const dev of ['touch', 'keyboard', 'gamepad']) for (const st of ['thumb', 'tilt', 'buttons']) for (const side of [-1, 1]) {
    for (const step of ['hold', 'go', 'round'] as const) expect(wordsOf(step, side, dev, st, false)).toBe(''); const way = side < 0 ? 'LEFT' : 'RIGHT', other = side < 0 ? 'RIGHT' : 'LEFT';
    expect(wordsOf('hold', side, dev, st, true)).toContain(way); expect(wordsOf('hold', side, dev, st, true)).not.toContain(other); expect(wordsOf('ring', side, dev, st, true)).toMatch(/DRIFT/); expect(wordsOf('ring', side, dev, st, false)).toContain(way);
    if (dev === 'touch' && st === 'tilt') { expect(wordsOf('hold', side, dev, st, true)).toMatch(/^TILT/); expect(wordsOf('go', side, dev, st, true)).not.toMatch(/LET GO/); } else expect(wordsOf('go', side, dev, st, true)).toMatch(/LET GO/); expect(/STICK/.test(wordsOf('hold', side, dev, st, true))).toBe(dev === 'gamepad');
  }
});
