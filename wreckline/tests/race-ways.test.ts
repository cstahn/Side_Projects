/**
 * THE SIGN AND THE OTHERS GO THE SAME WAY. On every circuit and sprint a car follows the player's sign exactly, and six more follow the plans of the rivals. From each place to the next the sign's way may be a third longer (it knows no short cuts), not twice as
 * long: in Sugar Coated it led 617 m round a block where the others turned round at a gap, 264 m, and jammed there. And nobody has to turn round on a course, except at one sharp crossing that everybody takes. A second test drives the first two races.
 * WAYS=1 prints every leg that is longer, ROADS=1 the streets as well, R=race-glass,.. only these.
 */
import { expect, test } from 'vitest';
import { wrapPi } from '../src/core/math';
import { feel, signTaste } from '../src/modes/race';
import { navOf, type Nav } from '../src/rivals/nav';
import { OpenRace, Way } from '../src/rivals/open';
import { tasteOf, type Router } from '../src/rivals/taste';
import { rig } from './modes-kit';

const E = process.env, WHO = ['nana', 'dex', 'moose', 'prudence', 'kid', 'accountant'] as const, SLOW = 600000;
/** Sharp crossings that belong to the course: everybody brakes there. */ const SHARP = ['Returns Desk'];
interface Walk { len: number[]; back: number[][]; roads: string[] }
/** Metres of every leg for a car that drives exactly as planned, and where the way turns back on itself within 45 m. */
function walk(nav: Nav, O: OpenRace, who: Router, seed: number): Walk {
  const d = O.def.start, h = d.heading, v: any = { pos: { x: d.x, y: d.y ?? 0, z: d.z }, vel: { x: 0, y: 0, z: 0 }, fwd: { x: -Math.sin(h), y: 0, z: -Math.cos(h) }, speed: 0, grounded: 4, airTime: 0, wrecked: false }, out: Walk = { len: [], back: [], roads: [] };
  O.entries.clear(); const e = O.enter(1, v.pos), sign = who === 'guide', w = new Way(O, e, sign ? signTaste(O.def.id) : tasteOf(who, seed), sign); w.begin(v); let from = w.at!.s;
  for (let k = 0; k < O.need && w.marks.length; k++) {
    const m = w.marks[0], S = w.strip!; out.len.push(m.s - from); let t = '', last = ''; const p = { x: 0, y: 0, z: 0 };
    for (let s = Math.max(from, 0); s < m.s; s += 4) { let a = 0; for (let q = s; q < Math.min(S.len - 4, s + 45); q += 3) a += wrapPi(S.heading(q + 3) - S.heading(q)); if (Math.abs(a) > 2.6) { S.place(s + 22, 0, p); out.back.push([k, Math.round(p.x), Math.round(p.z)]); s += 60; } if (E.ROADS) { const q = nav.snap(S.place(s, 0, p), S.heading(s), 12), c = q ? nav.edges[q.edge].name : '?'; if (c !== last) t += ` ${(last = c)}@${p.x.toFixed(0)},${p.z.toFixed(0)}`; } } out.roads.push(t);
    e.taken[m.cp] = true; e.count++; if (e.count % O.cps.length === 0) { e.lap++; e.taken.fill(false); } e.next = e.count % O.cps.length; if (e.count >= O.need) break;
    S.place(m.s, 0, v.pos); const g = S.heading(m.s); v.fwd.x = -Math.sin(g); v.fwd.z = -Math.cos(g); v.vel.x = v.fwd.x * 30; v.vel.z = v.fwd.z * 30; v.speed = 30; w.at!.s = m.s; w.update(v, 1 / 60); from = w.at!.s;
  } return out;
}
test('from each place to the next the sign is at most a third longer than the others, and nobody turns round', async () => {
  const r = await rig(4), nav = navOf(r.g.world as never)!, bad: string[] = [], only = E.R?.split(','); feel(r.g, nav); let n = 0, worst = 0;
  for (const e of r.modes.races) {
    if (!e.race || e.race.type === 'scramble' || (only && !only.includes(e.id))) continue; const O = new OpenRace(nav, e.race, (x, z) => r.g.world.groundY(x, z)), me = walk(nav, O, 'guide', 1), all = WHO.map((k) => walk(nav, O, k, 7)), c = O.cps.length; n++;
    for (let k = 0; k < Math.min(O.need, c + 1); k++) {
      const his = all.map((a) => a.len[k]).filter(Number.isFinite).sort((a, b) => a - b), mid = his[his.length >> 1], q = me.len[k] / mid, name = `${e.id} ${k} > ${O.cps[k % c].name ?? k}`, turns = [me, ...all].flatMap((a) => a.back.filter((z) => z[0] === k).map((z) => `${z[1]},${z[2]}`)); if (me.len[k] - mid > 60) worst = Math.max(worst, q);
      if ((q > 1.35 && me.len[k] - mid > 60) || (turns.length && !SHARP.includes(O.cps[k % c].name ?? ''))) bad.push(`${name}: sign ${me.len[k].toFixed(0)} m, they ${mid.toFixed(0)}${turns.length ? `, turning round at ${[...new Set(turns)].join(' ')}` : ''}`);
      if (E.WAYS && q > 1.15) console.log(`${name}: sign ${me.len[k].toFixed(0)} m, they ${his.map((x) => x.toFixed(0)).join(' ')}${E.ROADS ? `\n  sign${me.roads[k]}\n  they${all[0].roads[k]}` : ''}`);
    } if (E.WAYS) console.log(`${e.id} "${e.name}" L${e.level}: ${O.length.toFixed(0)} m, sign ${me.len.reduce((a, b) => a + b, 0).toFixed(0)}, they ${all.map((a) => a.len.reduce((x, y) => x + y, 0).toFixed(0)).join(' ')}`);
  } console.log(`${n} courses, the longest way round against the others: ${worst.toFixed(2)}`); expect(n).toBeGreaterThan(only ? 0 : 22); expect(bad).toEqual([]);
}, SLOW);
test('nobody crawls on a course: apart from hits, sharp corners and the start the others keep above 40 km/h', async () => {
  const r = await rig(4, true), v = r.modes.view, bad: string[] = []; for (const id of E.CRAWL?.split(',') ?? ['race-candy', 'race-glass']) {
    r.g.save.d.form = 0.12; r.drive(() => { r.input.override = { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 }; }); r.start('race', id); r.until(() => v.phase === 'play', 14); const R = r.modes.raceRules as any, Q = R.racers.filter((q: any) => !q.you) as any[], slow = new Map<string, Map<number, number>>(), calm = new Map<number, number>(); let secs = 0; r.g.vehicles.player.collider.setSensor?.(true);
    r.until(() => { for (const q of Q) { const p = q.v; if (q.done) continue; secs += 1 / 60; const hit = p.wrecked || p.sinceHit < 3 || p.stun > 0 || v.timeUsed < 6; calm.set(q.id, hit ? 0 : (calm.get(q.id) ?? 0) + 1 / 60); if (calm.get(q.id)! < 2 || p.speed > 11.1) continue; const w = r.rivals.list.find((o) => o.id === q.id)!.way!, S = w.strip!, at = w.at!.s; if (p.speed > 6.5 && Math.abs(wrapPi(S.heading(Math.min(S.len, at + 28)) - S.heading(Math.max(0, at - 28)))) > 1.1) continue; /* round a sharp corner a careful one may do 30 km/h */ const k = `${Math.round(p.pos.x / 30) * 30},${Math.round(p.pos.z / 30) * 30}`, m = slow.get(k) ?? new Map(); slow.set(k, m); m.set(q.id, (m.get(q.id) ?? 0) + 1 / 60); } return Q.filter((q) => q.done).length >= Q.length - 1 || v.phase !== 'play'; }, 240); r.g.vehicles.player.collider.setSensor?.(false);
    const spots = [...slow].map(([k, m]) => ({ k, cars: [...m.values()].filter((s) => s > 0.6).length, s: [...m.values()].reduce((a, b) => a + b, 0) })).sort((a, b) => b.s - a.s), all = spots.reduce((a, b) => a + b.s, 0); console.log(`${id}: ${((all / secs) * 100).toFixed(1)} % of the time below 40 km/h, most at ${spots.slice(0, 4).map((q) => `${q.k} ${q.s.toFixed(1)} s by ${q.cars}`).join(', ')}`); for (const q of spots) if (q.cars >= 3) bad.push(`${id} at ${q.k}: ${q.cars} cars, ${q.s.toFixed(0)} s`); r.menu(); r.secs(0.2);
  } expect(bad).toEqual([]);
}, SLOW);
