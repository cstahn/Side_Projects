/** The words of the corner lesson fit the hands: steering help on or off, thumb, arrows, tilt, keys, pad. */
import { expect, test } from 'vitest';
import { wordsOf } from '../src/ui/teach';
import { proper, sentence } from '../src/ui/dom';
import { roundHow, turboHow } from '../src/ui/words';

test('T1 nobody is told to let go of something they do not hold, or to order a corner without steering help', () => {
  for (const dev of ['touch', 'keyboard', 'gamepad']) for (const st of ['thumb', 'tilt', 'buttons']) for (const side of [-1, 1]) {
    for (const step of ['hold', 'go', 'round'] as const) expect(wordsOf(step, side, dev, st, false)).toBe(''); const way = side < 0 ? 'LEFT' : 'RIGHT', other = side < 0 ? 'RIGHT' : 'LEFT';
    expect(wordsOf('hold', side, dev, st, true)).toContain(way); expect(wordsOf('hold', side, dev, st, true)).not.toContain(other); expect(wordsOf('ring', side, dev, st, true)).toMatch(/DRIFT/); expect(wordsOf('ring', side, dev, st, false)).toContain(way);
    if (dev === 'touch' && st === 'tilt') { expect(wordsOf('hold', side, dev, st, true)).toMatch(/^TILT/); expect(wordsOf('go', side, dev, st, true)).not.toMatch(/LET GO/); } else expect(wordsOf('go', side, dev, st, true)).toMatch(/LET GO/); expect(/STICK/.test(wordsOf('hold', side, dev, st, true))).toBe(dev === 'gamepad');
  }
});

test('T2 by hand: let go of the gas, brake, steer, in the words of these hands; nobody is told that the car does it', () => {
  for (const dev of ['touch', 'keyboard', 'gamepad']) for (const st of ['thumb', 'tilt', 'buttons']) for (const side of [-1, 1]) {
    const w = (s: 'lift' | 'brake' | 'turn') => wordsOf(s, side, dev, st, false); expect(w('lift'), 'with keys and a pad the cap beside it says of what').toBe(dev === 'touch' ? 'LET GO OF GAS' : 'LET GO'); expect(w('brake')).toBe('HOLD BRAKE');
    expect(w('turn')).toContain(side < 0 ? 'LEFT' : 'RIGHT'); expect(w('turn')).toMatch(dev === 'touch' && st === 'tilt' ? /^TILT/ : dev === 'gamepad' ? /STICK/ : /^HOLD/); for (const s of ['lift', 'brake', 'turn'] as const) expect(w(s)).not.toMatch(/GREEN|THE CAR/);
  }
});
test('T3 one helper says how the turbo is used on this device, and one how the car turns round', () => {
  const g = (device: string, autoDrive = false) => ({ input: { device }, settings: { v: { autoDrive } } }) as never; expect([turboHow(g('touch')), turboHow(g('touch', true)), turboHow(g('keyboard')), turboHow(g('gamepad'))]).toEqual(['TAP GAS TWICE AND HOLD', 'HOLD TURBO', 'HOLD SHIFT', 'HOLD X']);
  expect(['touch', 'keyboard', 'gamepad'].map((d) => roundHow(g(d))), 'by hand the car turns round on BRAKE and full lock, not on the wheel alone').toEqual(['HOLD BRAKE AND STEER', 'HOLD S AND A OR D', 'HOLD LT AND STEER']); expect(['touch', 'keyboard', 'gamepad'].map((d) => roundHow(g(d, true)))).toEqual(['HOLD LEFT OR RIGHT', 'HOLD A OR D', 'HOLD THE STICK']); for (const d of ['touch', 'keyboard', 'gamepad']) for (const a of [true, false]) expect(roundHow(g(d, a)).length, 'the plate has room for this much').toBeLessThanOrEqual(20);
  expect(turboHow(g('touch'), true)).toBe('Tap Gas twice and hold'); expect(sentence('TAP GAS TWICE AND HOLD: TURBO')).toBe('Tap Gas twice and hold: Turbo'); expect(sentence('GAS: NEEDLE IN THE GREEN AT GO')).toBe('Gas: needle in the green at Go'); expect(sentence('TAP FIRE TO USE IT')).toBe('Tap Fire to use it'); expect(sentence('THE FIRE IS OUT')).toBe('The fire is out'); expect(['HOLD BRAKE AND STEER', 'HOLD S AND A OR D', 'HOLD LT AND STEER', 'LET GO OF RT', 'LET GO OF W', 'HOLD X', "NANA'S AND A CRANE", 'HOLD A MOMENT'].map(sentence)).toEqual(['Hold Brake and steer', 'Hold S and A or D', 'Hold LT and steer', 'Let go of RT', 'Let go of W', 'Hold X', "Nana's and a crane", 'Hold a moment']);
});
test('T4 names keep their capitals inside a sentence, buttons too, and the lights of the start are no button', () => {
  proper(['Kid Static', 'The Accountant', 'SWITCHBLADE', 'DUNE RAT', 'BALL & PAIN', 'God']); expect(['KID STATIC WRECKED', 'NEW CAR: SWITCHBLADE', 'ACT OF GOD', 'THE LIGHTS BLINKED FIRST', 'FLASH YOUR LIGHTS', 'BALL & PAIN IS LOADED', 'BEAT THE ACCOUNTANT IN THE DUNE RAT', 'A STATIC CAR'].map(sentence)).toEqual(['Kid Static wrecked', 'New car: Switchblade', 'Act of God', 'The lights blinked first', 'Flash your Lights', 'Ball & Pain is loaded', 'Beat The Accountant in the Dune Rat', 'A static car']);
});
