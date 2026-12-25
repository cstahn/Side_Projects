/**
 * PLACE AND GAP SAY WHAT ONE SEES. A robot drives a duel against every rival. Ten times a second, like the list on the screen: on the same stretch of road the car in front is first, and the gap never jumps by more
 * than 0.7 seconds between two pictures of the list, unless somebody was wrecked or put back. `LOUD=1 GAPS=3 npx vitest run tests/race-gap.test.ts` prints every case.
 */
import { expect, test } from 'vitest';
import type { Vehicle } from '../src/core/types';
import { headingOf, wrapPi } from '../src/core/math';
import { rig } from './modes-kit';

const LOUD = !!process.env.LOUD, SLOW = 900000;
test('in a duel the car in front is first and the gap moves smoothly', async () => {
  const r = await rig(5), v = r.modes.view, said: string[] = []; let jumps = 0, wrong = 0, close = 0, lists = 0, off = 0, big = 0;
  for (let round = 0; round < Number(process.env.GAPS ?? 1); round++) for (const [k, key] of ['nana', 'dex', 'moose', 'prudence', 'kid', 'accountant'].entries()) {
    const C = r.modes.challenge as any; C.duels.clear(); r.menu(); r.frame(2); r.bot('racer', k + 3 + round * 7); r.start('race', `duel-${key}`); if (!r.until(() => v.phase === 'play', 14)) continue; const R = r.modes.raceRules, O = R.open!, N = R.nav!, me = R.me, he = R.racers.find((q) => !q.you)!; let was = NaN, calm = 0, n = 0, wr = 0, cl = 0, jm = 0, turned = 0; const P = { x: 0, y: 0, z: 0 };
    const said0 = said.length, offs = [r.g.events.on('playerReset', () => { calm = 25; }), r.g.events.on('callout' as never, () => {})], hisWas = { x: 0, z: 0 }, on = (q: Vehicle) => { const s = N.snap(q.pos, headingOf(q.vel.x, q.vel.z), 20); return s && s.dist < N.edges[s.edge].half + 2 && Math.abs(N.pointAt(N.edges[s.edge], s.s, P).y - q.pos.y) < 3 ? s : null; };
    r.until(() => {
      if (++n % 6) return v.phase !== 'play'; const a = me.v, b = he.v; if (a.wrecked || b.wrecked || Math.hypot(b.pos.x - hisWas.x, b.pos.z - hisWas.z) > 15 || v.timeUsed < 3 || me.done || he.done) calm = 25; else if (calm > 0) calm--; hisWas.x = b.pos.x; hisWas.z = b.pos.z;
      const L = v.standings, mine = L.find((q) => q.you)!, his = L.find((q) => !q.you)!, gap = (mine.place === 1 ? 1 : -1) * Math.max(mine.gap ?? 0, his.gap ?? 0); if (calm > 0) { was = gap; return v.phase !== 'play'; } lists++;
      if (Math.abs(gap - was) > 0.7) { jm++; big = Math.max(big, Math.abs(gap - was)); if (LOUD) said.push(`${key} ${v.timeUsed.toFixed(1)} s: gap ${was.toFixed(1)} > ${gap.toFixed(1)}`); } was = gap;
      const sa = on(a), sb = on(b); if (sa && sb && sa.edge === sb.edge && me.e.count === he.e.count) { const d = sa.s - sb.s, h = N.headingAt(N.edges[sa.edge], sa.s), c = O.cps[me.e.next], ways = N.distance(c.field, c.goal, a.pos) - N.distance(c.field, c.goal, b.pos); if (Math.abs(d) > 5 && Math.abs(d) < 80 && Math.abs(ways) < 100 && a.speed > 8 && b.speed > 8 && Math.abs(wrapPi(headingOf(a.vel.x, a.vel.z) - h)) < 0.6 && Math.abs(wrapPi(headingOf(b.vel.x, b.vel.z) - h)) < 0.6) { cl++; const bad = (d > 0) !== (mine.place === 1); turned = bad ? turned + 1 : 0; if (turned > 4) { wr++; if (LOUD && turned === 5) said.push(`${key} ${v.timeUsed.toFixed(1)} s: I am ${d.toFixed(0)} m in front on ${N.edges[sa.edge].name}, list says ${mine.place} by ${gap.toFixed(1)}; left ${me.e.left.toFixed(0)} / ${he.e.left.toFixed(0)}, roads ${N.distance(c.field, c.goal, a.pos).toFixed(0)} / ${N.distance(c.field, c.goal, b.pos).toFixed(0)}, firm ${me.e.firm} / ${he.e.firm}`); } } }
      return v.phase !== 'play';
    }, 200); for (const f of offs) (f as unknown as () => void)?.(); jumps += jm; wrong += wr; close += cl; void off; console.log(`${key}: ${jm} jumps, ${wr} of ${cl} lists on the same road wrong, ${said.length - said0} notes, home in ${v.timeUsed.toFixed(0)} s`);
  }
  console.log(`${lists} lists: ${jumps} jumps, biggest ${big.toFixed(1)} s; on the same stretch ${close}, wrong ${wrong}\n${said.slice(0, 80).join('\n')}`); expect(lists).toBeGreaterThan(500); expect(jumps).toBe(0); expect(wrong).toBeLessThanOrEqual(close * 0.02);
}, SLOW);
test('nobody is told that they lead while the car is off the roads', async () => {
  const r = await rig(5), v = r.modes.view; r.start('race', 'duel-nana'); expect(r.until(() => v.phase === 'play', 14)).toBe(true); r.secs(3); const R = r.modes.raceRules as any, say = r.modes.say.bind(r.modes), said: string[] = []; (r.modes as any).say = (k: string) => { said.push(k); };
  const wait = () => { for (let i = 0; i < 40; i++) R.places(0.1); }; R.me.place = 1; R.lastPlace = R.newPlace = 2; R.placeT = 0; R.wild = true; wait(); expect(said).not.toContain('lead'); R.wild = false; R.me.e.firm = 0; wait(); expect(said).not.toContain('lead'); R.me.e.firm = 9; wait(); expect(said).toContain('lead'); (r.modes as any).say = say; r.menu();
}, SLOW);
