import { writeSync } from 'node:fs';
import { expect, test } from 'vitest';
import { racer, rig } from './modes-kit';
const say = (...a: unknown[]) => { writeSync(2, a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n'); };
for (const id of ['race-glass', 'race-glass2']) test.runIf((process.env.WHAT ?? '').includes(id + ';'))('detour ' + id, async () => {
  const r = await rig(4); r.drive(racer(r, 36)); r.start('race', id); const v = r.modes.view, R = (r.modes as any).rules.race; r.until(() => v.phase === 'play', 9); r.secs(14); r.g.setpieces.fire('crane', 1); const b = R.track.breaker; say(id, 'breaker', b.d0.toFixed(0), b.d1.toFixed(0), 'len', R.track.len.toFixed(0), 'new', R.track.strip(-1).len.toFixed(0));
  let k = 0; r.until(() => { if (k++ % 240 === 0) say(v.timeUsed.toFixed(0), R.racers.map((q: any) => `${q.name.slice(0, 4)}:${q.w.total.toFixed(0)}${q.w.off ? '!' : ''}${q.v.wrecked ? 'W' : ''}@${q.v.pos.x.toFixed(0)},${q.v.pos.z.toFixed(0)}`).join(' ')); return v.phase === 'results'; }, 130); say(r.modes.result ?? 'none', r.g.rivals.list.map((q: any) => `${q.tag} resets ${q.stats?.resets} stuck ${q.stats?.stuck} wrecked ${q.stats?.wrecked}`)); expect(1).toBe(1);
}, 170000);
