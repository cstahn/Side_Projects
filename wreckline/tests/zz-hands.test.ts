/** A table, not a check: what every crash site pays, and which medal, when nobody steers and nobody presses BOOM. Takes minutes, so it only runs when asked: `HANDS=1 npx vitest run tests/zz-hands.test.ts`. */
import { test } from 'vitest';
import { crashRig } from './crash-kit';
import { DISTRICTS } from '../src/world/districts/index';
import { allSites } from '../src/modes/crash/list';
const GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }, REST = { ...GAS, throttle: 0, boost: false };
test.skipIf(!process.env.HANDS)('hands off: bill and medal of every site', async () => { const r = await crashRig({ districts: [...DISTRICTS] }), C = r.crash.crash; r.bot.stop();
  for (const s of allSites()) { const o: string[] = []; for (let k = 1; k <= 7; k++) { r.start('crash-' + s.id, k, true); r.pad.override = { ...GAS }; r.until(() => C.phase !== 'launch', 20); r.pad.override = { ...REST }; r.until(() => C.phase === 'bill', 30); o.push(`${(C.bill / 1e6).toFixed(0)}${'-bsg'[C.medal]}`); } console.log(s.id.padEnd(20), (s as any).medals?.map((m: number) => m / 1e6).join('/'), ' ', o.join(' ')); }
}, 900000);
