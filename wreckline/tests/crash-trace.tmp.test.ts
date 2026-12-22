import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { crashRig } from './crash-kit';
const out = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
it('trace', async () => {
  const r = await crashRig(), c = r.crash;
  for (const job of process.env.JOBS!.split(',')) {
    const [id, k, sd, bs] = job.split('/'), seed = +sd; r.start(id, seed, true); r.bot.start(k as never, bs ? +bs : seed * 31 + 5); let n = 0, w = 0; out('== ' + job);
    r.until(() => {
      if (n++ % 30 === 0) { const P = r.g.vehicles.player, F = c.site!.focus, W = (r.g.world as any).horizon?.waterAt(P.pos.x, P.pos.z); out(`${c.phase} ${c.since.toFixed(1)} pos ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)} v ${P.speed.toFixed(0)} vy ${P.vel.y.toFixed(1)} sea ${W?.toFixed?.(1) ?? '-'} far ${Math.hypot(P.pos.x - F.x, P.pos.z - F.z).toFixed(0)} wr +${c.bill.wrecks - w} mult ${c.bill.mult} $${(c.bill.total / 1e6).toFixed(1)}M det ${c.crash.detonator.have}/${c.crash.detonator.need} ${c.director.away ? 'cut' : ''} ${r.captions.at(-1) ?? ''}`); w = c.bill.wrecks; }
      return c.phase === 'bill' || c.phase === 'done';
    }, 150); r.bot.stop();
  }
}, 1e6);
