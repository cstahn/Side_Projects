import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { crashRig } from './crash-kit';
const out = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
it.runIf(!!process.env.JOBS && !!process.env.OUT)('trace', async () => {
  const r = await crashRig(), c = r.crash;
  for (const job of process.env.JOBS!.split(',')) {
    const [id, k, sd, bs] = job.split('/'), seed = +sd; r.start(id, seed, true); r.bot.start(k as never, bs ? +bs : seed * 31 + 5); let n = 0, w = 0; out('== ' + job);
    r.until(() => {
      if (n++ % 30 === 0) { const P = r.g.vehicles.player, F = c.site!.focus, W = (r.g.world as any).horizon?.waterAt(P.pos.x, P.pos.z); out(`${c.phase} ${c.since.toFixed(1)} pos ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)} v ${P.speed.toFixed(0)} vy ${P.vel.y.toFixed(1)} sea ${W?.toFixed?.(1) ?? '-'} far ${Math.hypot(P.pos.x - F.x, P.pos.z - F.z).toFixed(0)} wr +${c.bill.wrecks - w} mult ${c.bill.mult} $${(c.bill.total / 1e6).toFixed(1)}M det ${c.crash.detonator.have}/${c.crash.detonator.need} ${c.director.away ? 'cut' : ''} ${r.captions.at(-1) ?? ''}`); w = c.bill.wrecks; }
      return c.phase === 'bill' || c.phase === 'done';
    }, 150); r.bot.stop();
  }
}, 1e6);

it.runIf(!!process.env.OUT)('drive', async () => {
  const r = await crashRig(), C = r.crash.crash, P = r.g.vehicles.player; r.g.save.d.events = {}; r.g.save.d.level = 20; (r.g.vehicles as any).autoReset = true; r.start('crash', 5); r.bot.start('decent', 3); let last = '', n = 0;
  for (let i = 0; i < 5; i++) { r.until(() => { if (n++ % 120 === 0 || C.suggest !== last) { last = C.suggest ?? ''; const R = r.view.route; let len = 0; if (R) for (let k = 1; k < R.length; k++) len += Math.hypot(R[k].x - R[k - 1].x, R[k].z - R[k - 1].z); out(`${(n / 60).toFixed(0)}s ${C.phase} to ${C.suggest} pos ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)} v ${P.speed.toFixed(0)} steer ${r.pad.drive.steer.toFixed(2)} thr ${r.pad.drive.throttle} brk ${r.pad.drive.brake.toFixed(1)} route ${len.toFixed(0)} m ${R ? `first ${R[0].x.toFixed(0)},${R[0].z.toFixed(0)} then ${R[1].x.toFixed(0)},${R[1].z.toFixed(0)}` : ''}${P.wrecked ? ' WRECKED' : ''}`); } return C.phase === 'arrive'; }, 100); out(`-- ${C.phase} ${C.site?.id}`); r.until(() => C.phase === 'crash', 40); r.secs(2); r.pad.press('back'); r.secs(0.3); }
  r.bot.stop();
}, 1e6);

it.runIf(!!process.env.JOBS && !!process.env.OUT)('fired', async () => { const r = await crashRig(), c = r.crash; for (const job of process.env.JOBS!.split(',')) { const [id, k, sd] = job.split('/'), seed = +sd; r.start(id, seed, true); r.bot.start(k as never, seed * 31 + 5); let n = 0; out('== ' + job); r.until(() => { for (; n < r.log.length; n++) { const { k: key, e } = r.log[n]; const P = r.g.vehicles.player.pos; if (key !== 'wreck') out(`${c.since.toFixed(2)} ${key} ${e.id ?? ''} by ${e.by ?? e.instigator} at ${e.pos.x.toFixed(0)},${e.pos.z.toFixed(0)} r ${e.radius ?? ''} me ${P.x.toFixed(0)},${P.z.toFixed(0)}`); } return c.phase === 'bill'; }, 150); r.bot.stop(); } }, 1e6);

it.runIf(!!process.env.JOBS && !!process.env.OUT)('straight', async () => { const r = await crashRig(), c = r.crash; for (const id of process.env.JOBS!.split(',')) { r.start('crash-' + id, 3, true); r.pad.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }; r.until(() => c.phase === 'crash', 16); r.pad.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; let n = 0; out(`== ${id} ${c.phase}`); r.until(() => { if (n++ % 40 === 0) { const P = r.g.vehicles.player; out(`${c.phase} ${c.since.toFixed(1)} pos ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)} v ${P.speed.toFixed(0)} $${(c.bill.total / 1e6).toFixed(1)}M x${c.bill.mult} wr ${c.bill.wrecks} quiet ${c.crash.quiet.toFixed(1)} over ${c.crash.over} feed ${c.feed.on} cars ${r.g.vehicles.list.length} enc ${c.log.encores} det ${c.crash.detonator.have}/${c.crash.detonator.need}`); } return c.phase === 'bill'; }, 90); r.pad.override = null; } }, 1e6);
