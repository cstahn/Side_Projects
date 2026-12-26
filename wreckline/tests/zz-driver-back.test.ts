/**
 * A tool, skipped unless BACK is set: where would a wreck or RESET put the car, asked twice a second in every race while a robot drives, without doing it. Finds the rare places that cost half a lap.
 *   BACK=race-glass,flash-flood SEEDS=2 npx vitest run --silent=false tests/zz-driver-back.test.ts        BACK=all
 */
import { test } from 'vitest';
import { headingOf } from '../src/core/math';
import type { Car } from '../src/vehicle/sim';
import { rig } from './modes-kit';
test.runIf(!!process.env.BACK)('where a wreck puts the car', async () => {
  const r = await rig(5), v = r.modes.view, ids = process.env.BACK === 'all' ? r.modes.races.map((e) => e.id) : process.env.BACK!.split(','), M: number[] = []; let ms = 0;
  for (let sd = 0; sd < Number(process.env.SEEDS ?? 1); sd++) for (const id of ids) {
    r.bot('racer', 5 + sd); r.start('race', id); if (!r.until(() => v.phase === 'play', 14)) continue; const R = r.modes.raceRules as any, O = R.open, L: number[] = []; let n = 0, bad = 0;
    r.until(() => {
      const p = r.g.vehicles.player as Car, E = R.me.e; if (v.phase !== 'play') return true; if (++n % 30 || p.wrecked || v.timeUsed < 3) return false; const c = O.cps[E.next]; if (!c) return false; const keep = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, trail = R.kept;
      for (const [off, wreck] of [[0, true], [0, false], [14, true], [-14, true], [30, true], [-30, true]] as const) {
        p.pos.x = keep.x + p.right.x * off; p.pos.z = keep.z + p.right.z * off; const T = [R.lastT, { ...R.lastAt }], top = O.scramble ? 0 : E.total + E.dist - Math.max(E.total, R.peak.top); p.wrecked = wreck; const t0 = performance.now(); let s = null as any; try { s = R.spot(); } finally { p.wrecked = false; } ms = Math.max(ms, performance.now() - t0); R.kept = trail; R.lastT = T[0]; Object.assign(R.lastAt, T[1]);
        const d = R.nav.distance(c.field, c.goal, s.pos), now = R.nav.distance(c.field, c.goal, p.pos), back = d - (O.scramble ? Math.min(E.dist, R.peak.left) : Math.min(E.dist, top)), air = Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z); L.push(back); if (back > 150 || (air > 250 && !wreck) || back < -40) { bad++; const q = R.nav.snap(keep, headingOf(p.vel.x, p.vel.z), 40), w = R.nav.snap(s.pos, s.heading, 40); console.log(`  ${id} ${v.timeUsed.toFixed(0)}s off ${off} ${wreck ? 'wreck' : 'reset'}: ${back.toFixed(0)} m back, ${air.toFixed(0)} m away, ${keep.x.toFixed(0)},${keep.y.toFixed(0)},${keep.z.toFixed(0)} (${q ? R.nav.edges[q.edge].name : '-'}) > ${s.pos.x.toFixed(0)},${s.pos.y.toFixed(0)},${s.pos.z.toFixed(0)} (${w ? R.nav.edges[w.edge].name : '-'}) cp ${E.count} dist ${E.dist.toFixed(0)} now ${now.toFixed(0)}`); }
      }
      p.pos.x = keep.x; p.pos.z = keep.z; R.way.plan(p, 'back', true); return false;
    }, 170); L.sort((a, b) => a - b); M.push(...L); console.log(`${id}: ${L.length} asked, middle ${L[L.length >> 1]?.toFixed(0)}, 95 % ${L[Math.floor(L.length * 0.95)]?.toFixed(0)}, most ${L.at(-1)?.toFixed(0)}, bad ${bad}`); r.menu(); r.secs(0.1);
  } M.sort((a, b) => a - b); console.log(`ALL ${M.length}: middle ${M[M.length >> 1].toFixed(0)}, 95 % ${M[Math.floor(M.length * 0.95)].toFixed(0)}, 99 % ${M[Math.floor(M.length * 0.99)].toFixed(0)}, most ${M.at(-1)!.toFixed(0)}, over 150 ${M.filter((x) => x > 150).length}; slowest ${ms.toFixed(0)} ms`);
}, 3000000);
