import { test } from 'vitest'; import fs from 'node:fs';
import { rig, tactics } from './tasks-rig';
const out: string[] = []; const log = (...a: any[]) => { out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); fs.writeFileSync('/tmp/claude-0/s/826104784036/scratchpad/tasks/out2.txt', out.join('\n')); };
test('trace', async () => {
  const r = await rig({ traffic: +(process.env.TR ?? .5), seed: +(process.env.SEED ?? 5) }); r.auto = true; r.tasks.enabled = false;
  for (const k of (process.env.KS ?? '1').split(',').map(Number)) { r.g.rng.seed(100 + k * 7); r.run(); r.tasks.enabled = false; r.pilot.goal = null; r.pilot.boost = false; log('--- k', k); r.pilot.pace = 32; r.secs(4 + k * 2.3); r.tasks.offer('repo'); tactics(r, 'repo'); r.pilot.pace = +(process.env.PACE ?? 38); r.pilot.boost = false;
  for (let i = 0; i < +(process.env.HALF ?? 60) && r.tasks.current; i++) { r.step(30); const j = (r.tasks as any).job; if (!j) break; log((i / 2).toFixed(1), 'me', Math.round(r.me.speed), Math.round(r.me.pos.x), Math.round(r.me.pos.z), r.me.wrecked ? 'W' : '', '|', j.trucks.map((t: any) => `${t.state === 'out' ? 'OUT' : ''} d${Math.round(Math.hypot(t.v.pos.x - r.me.pos.x, t.v.pos.z - r.me.pos.z))} v${Math.round(t.v.speed)} hp${t.hp.toFixed(1)} c${t.crumb < 0 ? '-' : r.tasks as any && (r.tasks as any).trail.n - t.crumb} ch${t.charge.toFixed(1)}${t.hooked ? 'HOOK' : ''} (${Math.round(t.v.pos.x)},${Math.round(t.v.pos.z)})`).join(' | '), 'towed', j.towed.toFixed(1)); }
  log(r.ends.at(-1), r.said.at(-1)); }
}, 100000);
