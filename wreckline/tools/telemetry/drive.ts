/** Prints the whole tuning sheet. node tools/telemetry/run.mjs drive [section] [car] */
import * as M from './measure';
const f = (o: Record<string, unknown>) => Object.entries(o).map(([k, v]) => `${k}=${typeof v === 'number' ? +v.toFixed(3) : v}`).join('  ');
export default async function main([only = 'all', car = 'rivet']: string[]) {
  const on = (s: string) => only === 'all' || only === s, p = (l: string, o: object) => console.log(l.padEnd(26), f(o as Record<string, unknown>));
  if (on('straight')) p('straight', await M.straight(car));
  if (on('turn')) for (const k of [30, 60, 120, 200]) p(`turn ${k} km/h`, await M.turning(car, k));
  if (on('turn')) p('turn 120 wet', await M.turning(car, 120, 0.6));
  if (on('drift')) for (const s of [0.4, 0.75, 1]) p(`drift 35 m/s steer ${s}`, await M.drift(car, 35, s));
  if (on('drift')) { p('drift 50 m/s', await M.drift(car, 50, 0.75)); p('drift 22 m/s', await M.drift(car, 22, 0.75)); }
  if (on('corner')) { const { path, ...r } = await M.corner(car, 35); p('corner drift 35', r); if (only === 'corner') console.log(path.map((q) => q.join(',')).join(' | ')); const c2 = await M.corner(car, 30, false); delete (c2 as any).path; p('corner grip 30', c2); }
  if (on('wall')) for (const sp of [20, 40, 58, 80]) for (const d of [10, 20, 40, 70, 90]) p(`wall ${d} deg ${sp} m/s`, await M.wallGlance(car, d, sp));
  if (on('shunt')) for (const [a, b, id, h] of [[40, 15, 'sedan', false], [40, 0, 'sedan', false], [25, 15, 'sedan', false], [18, 14, 'sedan', false], [58, 15, 'van', false], [40, 12, 'bus', false], [40, 12, 'mixer', false], [80, 12, 'mixer', false], [40, 15, 'sedan', true], [58, 15, 'sedan', true], [40, 12, 'mixer', true], [40, 12, 'bus', true]] as const) p(`${h ? 'head-on' : 'shunt'} ${a} vs ${b} ${id}`, await M.shunt(car, a, b, id, h));
  if (on('jump')) { p('jump 1.5 s', await M.jump(car)); p('jump 0.7 s', await M.jump(car, 0.7)); p('jump 2.5 s', await M.jump(car, 2.5)); p('jump steering', await M.jump(car, 1.5, 50, { steer: 1 })); p('jump pitch up', await M.jump(car, 1.5, 50, { pitch: 1 })); }
  if (on('kerb')) { p('kerb 60 m/s square', await M.kerb(car)); p('kerb 60 m/s 30 deg', await M.kerb(car, 60, 30)); p('kerb 30 m/s 15 deg', await M.kerb(car, 30, 15)); }
  if (on('slope')) { for (const d of [10, 25, 35]) p(`bank ${d}`, await M.bank(car, d)); p('parked on 25', await M.bank(car, 25, 0)); for (const [d, s] of [[10, 40], [15, 50], [20, 60], [25, 35], [25, 75]]) p(`ramp ${d} deg ${s} m/s`, await M.ramp(car, d, s)); }
  if (on('wedge')) { p('wedged straight', await M.wedged(car)); p('wedged steer', await M.wedged(car, 0.6)); p('wedged 60 deg', await M.wedged(car, 0, 60)); }
  if (on('pile')) p('pile of 25', await M.pile());
  if (on('soak')) p('soak 120 s', await M.soak(car));
  if (on('cost')) p('cost', await M.cost(car));
}
