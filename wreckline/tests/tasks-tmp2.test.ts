import { test } from 'vitest'; import fs from 'node:fs';
import { rig, tactics } from './tasks-rig';
const out: string[] = []; const log = (...a: any[]) => { out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); fs.writeFileSync('/tmp/claude-0/s/826104784036/scratchpad/tasks/out2.txt', out.join('\n')); };
test('trace', async () => {
  const r = await rig({ traffic: 1 }); r.auto = true; r.tasks.enabled = false; const g = r.g;
  const T: Record<string, number> = {}; const wrap = (n: string, o: any, k: string) => { if (!o[k]) return; const f = o[k].bind(o); o[k] = (...a: any[]) => { const t = performance.now(); f(...a); T[n + '.' + k] = (T[n + '.' + k] ?? 0) + performance.now() - t; }; };
  for (const n of ['world', 'traffic', 'tasks', 'vehicles', 'props', 'score']) for (const k of ['fixedUpdate', 'postPhysics']) wrap(n, g[n], k); wrap('physics', g.physics, 'step'); wrap('pilot', r.pilot, 'step');
  r.pilot.pace = 32; r.secs(4); r.tasks.offer('runaway'); tactics(r, 'runaway'); r.me.boost = 1;
  for (let i = 0; i < 40 && r.tasks.current; i++) { r.step(30); const j = (r.tasks as any).job; const v = j?.pod; if (v) log(i / 2, 'd', Math.round(Math.hypot(v.pos.x - r.me.pos.x, v.pos.z - r.me.pos.z)), 'pod', Math.round(v.speed), 'me', Math.round(r.me.speed), 'hp', j.hp, 'steer', r.me.input.steer.toFixed(2), 'pos', Math.round(r.me.pos.x), Math.round(r.me.pos.z), 'pod', Math.round(v.pos.x), Math.round(v.pos.z), r.me.wrecked ? 'WRECKED' : ''); }
  log(r.ends, r.steps, T);
}, 100000);
