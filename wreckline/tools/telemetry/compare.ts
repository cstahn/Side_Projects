/** One line per hero car: node tools/telemetry/run.mjs compare */
import { HERO_IDS } from '../../src/vehicle/defs';
import * as M from './measure';
export default async function main(args: string[]) {
  const rows: Record<string, string>[] = [];
  for (const c of args.length ? args : HERO_IDS) {
    const s = await M.straight(c), t = [await M.turning(c, 60), await M.turning(c, 120), await M.turning(c, 200)], d = await M.drift(c, 35, 0.75), k = await M.corner(c, 35), h = await M.shunt(c, 40, 15), hv = await M.shunt(c, 45, 12, 'boxtruck'), w = await M.wallGlance(c, 40, 45), j = await M.jump(c, 1.5), ke = await M.kerb(c, 55, 30);
    const f = (x: number, n = 1) => x.toFixed(n);
    rows.push({ car: c, '0-100': f(s.t100, 2), top: f(s.top), boost: f(s.boost), stop: f(s.brakeDist, 0), squat: f(s.squat), dive: f(s.dive), R60: f(t[0].radius), R120: f(t[1].radius), R200: f(t[2].radius, 0), lean: f(t[1].lean), drift: `${f(d.avg, 0)}deg ${f(d.lossPerSec * 100)}%/s R${f(d.radius, 0)}`, corner: `${f(k.time, 2)}s min${f(k.minS, 0)} hit${k.hits}`, shunt: f(h.loss), truck: `${f(hv.loss)}${hv.me ? ' WRECK' : ''}`, 'wall40@45': w.wrecked ? 'WRECK' : `keep ${f(w.keep, 2)} hp ${f(w.health, 2)}`, jump: `${j.clean ? 'clean' : 'rough'} sq${f(j.squash, 2)} b${f(j.bounce, 2)}${j.wrecked ? ' WRECK' : ''}`, kerb: `p${f(ke.pitch)} r${f(ke.roll)} hop${f(ke.hop, 2)}` });
  }
  const keys = Object.keys(rows[0]); const W = keys.map((k) => Math.max(k.length, ...rows.map((r) => r[k].length)));
  console.log(keys.map((k, i) => k.padEnd(W[i])).join('  ')); for (const r of rows) console.log(keys.map((k, i) => r[k].padEnd(W[i])).join('  '));
}
