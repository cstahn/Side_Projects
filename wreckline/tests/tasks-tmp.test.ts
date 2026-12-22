import { test } from 'vitest'; import fs from 'node:fs';
import { rig, tactics } from './tasks-rig'; import { TASK_IDS } from '../src/tasks/tasks';
const out: string[] = []; const log = (...a: any[]) => { out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); fs.writeFileSync('/tmp/claude-0/s/826104784036/scratchpad/tasks/out.txt', out.join('\n')); };
const ids = (process.env.IDS ?? TASK_IDS.join(',')).split(','), N = +(process.env.N ?? 5), sk = process.env.SK ? +process.env.SK : null;
test('plays', async () => {
  const r = await rig({ traffic: +(process.env.TR ?? .5) }); r.auto = true; r.tasks.enabled = false;
  for (const id of ids) {
    const res: string[] = [];
    for (let k = 0; k < N; k++) {
      r.g.rng.seed(100 + k * 7); r.run(); r.tasks.enabled = false; r.pilot.goal = null; r.pilot.pace = 32; r.pilot.boost = false; r.secs(4 + k * 2.3); if (sk !== null) for (const q of TASK_IDS) (r.tasks as any).skills[q] = sk; else for (const q of TASK_IDS) (r.tasks as any).skills[q] = .35;
      const before = r.ends.length, sc = r.said.length; const job = (r.tasks as any).jobs.find((j: any) => j.id === id); let ok = false; for (let q = 0; q < 12 && !ok; q++) { if (job.plan(false)) { (r.tasks as any).open(job); ok = true; } else r.secs(1); } if (!ok) { res.push('noplan'); continue; }
      tactics(r, id); if (process.env.PACE) { r.pilot.pace = +process.env.PACE; r.pilot.boost = false; } r.me.boost = 1; const t0 = r.g.time.now, c0 = r.g.save.d.scrap; r.secs(70, () => r.ends.length > before); const e = r.ends.at(-1), s = r.said.slice(sc).at(-1); const how = r.log.length;
      res.push(`${e?.won ? 'WON ' : 'lost'} ${(r.g.time.now - t0).toFixed(1)}s ${s?.text ?? r.toasts.at(-1)?.text}: ${s?.sub ?? r.toasts.at(-1)?.sub} +${e?.reward} scrap ${r.g.save.d.scrap - c0} cars ${r.tasks.debug.cars} hooks ${r.heard.filter((h) => h === 'hook').length}`);
    }
    log(id); for (const x of res) log('   ', x);
  }
}, 280000);
