/**
 * The run-up forgives. Drivers who steer badly (off to one side, late, early, in jerks) all get to the traffic: a rail or a kerb scrapes, slows a little and turns the car back,
 * it does not wreck it and does not start the crash. Two bad drivers a site as a rule; the whole measurement only when asked:
 *   CRASH_RUNUP=1-3 [SITE=off-ramp] [OUT=/tmp/runup.txt] tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-runup.test.ts
 * By hand ("Automatic driving" off) there is no such help: the same drivers, second test.
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { clamp, headingOf, wrapPi } from '../src/core/math';
import { SITE_LIST } from '../src/modes/crash/list';
import { crashRig } from './crash-kit';

/** off = metres to the right of the line, lag = seconds between seeing and steering, far = how much further ahead they look, hold = seconds a thumb stays where it is, boost = holds BOOST all the way. */
interface Hand { name: string; off?: number; lag?: number; far?: number; hold?: number; boost?: boolean; /** Never touches the stick. */ none?: boolean }
const BAD: Hand[] = [{ name: 'right', off: 3 }, { name: 'left', off: -3 }, { name: 'late', lag: 0.45 }, { name: 'early', far: 2.6 }, { name: 'jerky', hold: 0.5 }, { name: 'late+boost', lag: 0.35, boost: true }, { name: 'jerky+boost', hold: 0.4, boost: true }, { name: 'slow', hold: 0.9, lag: 0.3 }, { name: 'nobody', none: true }];

export async function runUp(id: string, h: Hand, seed: number, /** "Automatic driving" off: nothing turns the car back onto the road or pulls it towards anybody. */ byHand = false): Promise<{ ok: boolean; note: string }> {
  const r = await crashRig(), c = r.crash, P = r.g.vehicles.player; r.bot.stop(); r.start('crash-' + id, seed, true); const s = c.site!, L = s.line, queue: number[] = [], out = { steer: 0, throttle: 1, brake: 0, drift: false, boost: !!h.boost, pitch: 0, actions: [] }; r.pad.override = byHand ? null : out; Object.assign(r.g.settings.v, { autoDrive: byHand ? false : undefined, steerHelp: byHand ? true : undefined }); let t = 0, held = 0, rails = 0, least = 99, other = '';
  const off = r.g.events.on('impact', (e) => { if (c.phase !== 'launch' || (e.a !== P && e.b !== P)) return; const o = e.a === P ? e.b : e.a; if (o) other = o.def.id; else if (e.speed > 3) rails++; });
  r.until(() => {
    if (c.phase !== 'launch') return true; t += 1 / 60; if (t > 1) least = Math.min(least, P.speed); let best = 1e9, bi = 0, bt = 0; for (let i = 0; i + 1 < L.length; i++) { const x = L[i + 1].x - L[i].x, z = L[i + 1].z - L[i].z, k = clamp(((P.pos.x - L[i].x) * x + (P.pos.z - L[i].z) * z) / (x * x + z * z || 1), 0, 1), d = Math.hypot(L[i].x + x * k - P.pos.x, L[i].z + z * k - P.pos.z); if (d < best) { best = d; bi = i; bt = k; } }
    let i = bi, left = (9 + P.speed * 0.42) * (h.far ?? 1), k = bt, to = { x: 0, z: 0 }; for (;;) { const a = L[i], b = L[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, rest = l * (1 - k); if (left <= rest || i + 2 >= L.length) { const q = k + left / l, side = (h.off ?? 0) / l; to = { x: a.x + (b.x - a.x) * q - (b.z - a.z) * side, z: a.z + (b.z - a.z) * q + (b.x - a.x) * side }; break; } left -= rest; k = 0; i++; }
    const want = clamp(-wrapPi(headingOf(to.x - P.pos.x, to.z - P.pos.z) - headingOf(P.fwd.x, P.fwd.z)) * 2.5, -1, 1); queue.push(want); const seen = queue[Math.max(0, queue.length - 1 - Math.round((h.lag ?? 0) * 60))]; if (h.none) out.steer = 0; else if (h.hold) { if ((held -= 1 / 60) <= 0) { held = h.hold; out.steer = Math.abs(seen) < 0.12 ? 0 : seen < 0 ? -0.7 : 0.7; } } else out.steer = seen; if (byHand) Object.assign(r.pad.drive, out, { actions: undefined }); return false;
  }, 20); r.g.events; (off as unknown as (() => void) | undefined)?.();
  const F = s.focus, far = Math.hypot(P.pos.x - F.x, P.pos.z - F.z), ok = !c.missed && c.phase === 'crash' && (!!other || far < s.radius + 6); r.pad.override = null; Object.assign(r.pad.drive, { steer: 0, throttle: 0, boost: false }); Object.assign(r.g.settings.v, { autoDrive: undefined, steerHelp: undefined });
  return { ok, note: `${id.padEnd(20)} ${h.name.padEnd(11)} #${seed} ${ok ? 'ok  ' : 'FAIL'} ${c.missed ? 'missed ' : ''}hit ${other || 'wall'} ${Math.round(far)} m from the middle (${s.radius}), at ${t.toFixed(1)} s, rails ${rails}, slowest ${Math.round(least * 3.6)} km/h` };
}
const ask = process.env.CRASH_RUNUP, [a, b] = (ask ?? '1-1').split('-').map(Number), sites = process.env.SITE?.split(',') ?? SITE_LIST.map((q) => q[0]);
describe('the run-up forgives', () => {
  test('bad drivers reach the traffic at every site', async () => {
    const lines: string[] = []; let ok = 0, n = 0; const hands = ask ? BAD : [BAD[2], BAD[4], BAD[6]]; const per: Record<string, number> = {};
    for (const id of sites) for (const h of hands) for (let seed = a; seed <= (b || a); seed++) { const q = await runUp(id, h, seed); n++; if (q.ok) ok++; else per[id] = (per[id] ?? 0) + 1; if (ask || !q.ok) lines.push(q.note); }
    const say = lines.join('\n') + `\n${ok} of ${n} reach the traffic; failed ${JSON.stringify(per)}`; console.log(say); if (process.env.OUT) appendFileSync(process.env.OUT, say + '\n'); expect(ok / n, say).toBeGreaterThanOrEqual(0.95);
  }, 600_000);
  test('by hand as well: no help, and the same bad drivers nearly always get there', async () => {
    const lines: string[] = []; let ok = 0, n = 0; for (const id of sites) for (const h of [BAD[2], BAD[4], BAD[6]]) { const q = await runUp(id, h, 1, true); n++; if (q.ok) ok++; lines.push(q.note); } const say = lines.filter((l) => ask || /FAIL/.test(l)).join('\n') + `\nby hand ${ok} of ${n} reach the traffic`; console.log(say); expect(ok / n, say).toBeGreaterThanOrEqual(0.85);
  }, 600_000);
});
