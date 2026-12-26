/** A tool, not a check: how long the others need for a race at a given form, with the player parked beside the road. FIELD=0.3,0.18,0.05 R=race-glass,race-lumen npx vitest run tests/zz-car-field.test.ts --silent=false */
import { test } from 'vitest';
import { rig } from './modes-kit';
test.skipIf(!process.env.FIELD)('times of the field', async () => {
  const r = await rig(4), v = r.modes.view; for (const id of (process.env.R ?? 'race-glass,race-candy,race-lumen,race-rust').split(',')) for (const form of process.env.FIELD!.split(',').map(Number)) {
    r.g.save.d.form = form; r.drive(() => { r.input.override = { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 }; }); r.start('race', id); r.until(() => v.phase === 'play', 14); r.g.traffic.density = 0.5; const Q = (r.modes.raceRules as any).racers as any[]; r.until(() => Q.filter((q) => !q.you && q.done).length >= 4 || v.phase !== 'play', 220);
    console.log(`${id} form ${form}: ${Q.filter((q) => q.done && !q.you).map((q) => q.e.time.toFixed(0)).sort((a: string, b: string) => +a - +b).join(' ')} s`); r.menu(); r.secs(0.3);
  }
}, 5400000);
