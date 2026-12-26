/** Does the sign warn of every bend a car cannot take straight on? All race courses, leg by leg, looked at from a car at speed. And: what lies on a road closes it only when no car fits through. */
import { expect, test } from 'vitest';
import { wrapPi } from '../src/core/math';
import { Bends, slalom } from '../src/modes/lead';
import { Ruler, Strip, type CoursePoint } from '../src/rivals/course';
import { guided, OpenRace } from '../src/rivals/open';
import { navOf } from '../src/rivals/nav';
import type { Car } from '../src/vehicle/sim';
import { lap } from './corner-kit';
import { rig, type Rig } from './modes-kit';

const RL = new Ruler(), P3 = { x: 0, y: 0, z: 0 };
/** A race in which the sign is empty: the car knows nothing but its lane. Gives back a function that puts everything right again. */
async function silent(r: Rig): Promise<() => void> {
  await r.thumb(); r.input.override = null;   r.start('race', 'race-glass'); r.until(() => r.modes.view.phase === 'play', 14); r.g.traffic.density = 0; r.g.rivals.clear(); for (const q of [...r.g.vehicles.list]) if (q.kind === 'traffic') r.g.vehicles.despawn(q); const mv = r.modes.view as any, rules = r.modes.raceRules as any, step = rules.step;
  rules.step = () => { mv.turn = mv.turn2 = mv.then = mv.road = null; mv.around = mv.compass = mv.lost = false; }; r.drive(() => Object.assign(r.input.drive, { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 })); return () => { rules.step = step; r.drive(null); r.menu(); };
}
let behind = 0; /** Metres beside the road when the bend is over, below 0 = on it. */
/** The real car, thumb at rest, from s0 on this way until b: metres beside the road at most, 99 = wrecked. */
function atRest(r: Rig, S: Strip, s0: number, b: number, v: number): number {
  const p = r.g.vehicles.player as Car; S.place(s0, 2.2, P3); const y = r.g.world.groundY(P3.x, P3.z); r.g.vehicles.place(p, { x: P3.x, y: (Number.isFinite(y) && Math.abs(y - P3.y) < 3 ? y : P3.y) + 0.2, z: P3.z }, S.heading(s0), v, true); let s = s0, wide = -9;
  r.until(() => { const q = RL.project(S, p.pos.x, p.pos.z, s); s = q.s; const w = Math.abs(q.side) - S.read(S.half, s); if (w > wide && (w < 0 || p.surf.some((q) => q !== 'asphalt')) /* where two roads are joined the middle of the way swings about: all wheels on asphalt is on the road */) wide = w; return s > Math.min(S.len - 6, b) || wide > 4 || p.wrecked; }, 8); behind = Math.abs(RL.project(S, p.pos.x, p.pos.z, s).side) - S.read(S.half, s); return p.wrecked ? 99 : wide;
}

test('a road is blocked when there is no way through, not when one has to weave', () => {
  const row = (s: string) => [...s].map((c) => c === 'x'); expect(slalom(['.......', 'xxxx...', '.......', '...xxxx', '.......'].map(row))).toBe(true); expect(slalom(['.......', 'xxxxxxx'].map(row))).toBe(false); expect(slalom(['x.x.x.x'].map(row)), 'gaps of two metres between two rays').toBe(false);
  expect(slalom(['xxxxx..', '..xxxxx'].map(row)), 'nobody jumps five lanes sideways in eleven metres').toBe(false); expect(slalom(['xx..xxx', 'xx..xxx'].map(row)), 'a gap for one car').toBe(true);
});

test('no bend without a sign: every place on every course where going straight on for a second leaves the road', async () => {
  const r = await rig(4), nav = navOf(r.g.world as never)!, P = { x: 0, y: 0, z: 0 }, Q = { x: 0, y: 0, z: 0 }, bad: string[] = [], quiet: { S: Strip; a: number; b: number; say: string }[] = []; let bends = 0, told = 0, signs = 0, km = 0;
  for (const id of new Set(r.modes.view ? (r.g.world.data.races as { id: string }[]).map((q) => q.id) : [])) {
    const def = (r.g.world.data.races as any[]).find((q) => q.id === id), R = def.race ?? def, O = new OpenRace(nav, R, (x: number, z: number) => r.g.world.groundY(x, z)), n = O.cps.length;
    for (let i = 0; i < n; i++) {
      const c = O.cps[i], d = O.cps[(i + 1) % n], from = c.goal.spots.map((q) => guided(nav, { ...q, side: 0, dist: 0 } as never, d.goal, { cut: () => 4, turn: 1.4 }, Infinity)).filter(Boolean).sort((a, b) => a!.time - b!.time)[0]; if (!from) continue;
      const pts: CoursePoint[] = []; nav.trace(from, pts); if (pts.length < 3) continue; const S = new Strip(pts, false, null, 0, -30, true, 0.34); km += S.len / 1000;
      for (const v of [58]) {
        const B = new Bends(() => r.g.world), hits: { a: number; b: number; side: number }[] = [], far = v * 1.0; let last = -1;
        for (let s = 0; s < S.len - 5; s += 4) { const h = S.heading(s); S.place(s, 0, P); const car = { pos: P, vel: { x: -Math.sin(h) * v, y: 0, z: -Math.cos(h) * v }, fwd: { x: -Math.sin(h), y: 0, z: -Math.cos(h) }, speed: v } as never; B.look(S, s); const t = B.read(S, s, car); if (t && B.from !== last) { last = B.from; signs++; hits.push({ a: Math.min(B.from, s + t.dist), b: B.to, side: Math.sign(t.angle) }); } }
        // where does a car that goes straight on from s leave the road within a second?
        let run: { s: number; at: number; k: number; side: number } | null = null; const end = () => { if (!run || run.k < 1 / 110 /* wider ones the tyres hold with a light hand, also flat out */) { run = null; return; } { const q = run, turn = wrapPi(S.heading(Math.min(S.len, q.at + 45)) - S.heading(Math.max(0, q.s))); if (turn * q.side < 0.35) { run = null; return; } /* a road that only shifts sideways */ } bends++; const q = run, ok = hits.some((t) => t.side === q.side && t.a < q.at + 45 && t.b > q.s - 10); if (ok) told++; else { S.place(q.at, 0, Q); quiet.push({ S, a: q.s, b: Math.min(q.at + 45, ...hits.filter((t) => t.a > q.s + 10).map((t) => t.a - 4)) /* until the next one that is told */, say: `${id} ${i}: ${Q.x.toFixed(0)},${Q.z.toFixed(0)} ${q.side > 0 ? 'left' : 'right'} radius ${(1 / q.k).toFixed(0)} m, ${(Math.abs(wrapPi(S.heading(Math.min(S.len, q.at + 40)) - S.heading(Math.max(0, q.s)))) * 57).toFixed(0)} deg  at ${q.s}..${q.at} of ${S.len.toFixed(0)}, told ${hits.filter((t) => t.b > q.s - 60 && t.a < q.at + 80).map((t) => `${t.side > 0 ? 'L' : 'R'} ${t.a.toFixed(0)}-${t.b.toFixed(0)}`)}` }); } run = null; };
        for (let s = 0; s < S.len - far; s += 4) {
          const h = S.heading(s); S.place(s, 0, P); let at = -1, side = 0, k = 0; for (let q = 6; q <= far; q += 4) { S.place(s + q, 0, Q); const off = (Q.x - P.x) * Math.cos(h) - (Q.z - P.z) * Math.sin(h), b = Math.abs(S.read(S.bend, s + q)); if (b > k) k = b; if (Math.abs(off) > S.read(S.half, s + q) + 1.5) { at = s + q; side = off > 0 ? -1 : 1; break; } }
          if (at > 0 && (!run || run.side !== side)) { end(); run = { s, at, k, side }; } else if (at > 0) run!.k = Math.max(run!.k, k); else end();
        } end();
      }
    }
  }
  // missing on the sign, but does the road take them by itself? The real car with the thumb at rest
  const undo = await silent(r); let easy = 0; for (const q of quiet) { const s0 = Math.max(4, q.a), w = Math.max(atRest(r, q.S, s0, q.b, 45), atRest(r, q.S, s0, q.b, 56)); if (w < 1) easy++; else bad.push(`${q.say}, thumb at rest ${w.toFixed(1)} m off before ${q.b.toFixed(0)} at ${r.g.vehicles.player.pos.x.toFixed(0)},${r.g.vehicles.player.pos.z.toFixed(0)}`); } undo();
  console.log(`${km.toFixed(0)} km, ${signs} signs (one every ${((km * 1000) / signs).toFixed(0)} m), ${bends} bends that cannot be driven straight on, ${told} told, ${easy} more are taken by the road itself`); console.log([...new Set(bad)].join('\n')); expect(bends).toBeGreaterThan(100); expect((told + easy) / bends).toBeGreaterThan(0.98);
}, 280000);

const FIVE = ['race-glass', 'race-lumen', 'race-candy', 'race-rust', 'city-1'];
test('one countdown for each corner: whole races, nothing breaks into the metres to a real corner', async () => {
  const r = await rig(4), v = r.modes.view, bad: string[] = []; let turns = 0; const legs = process.env.HANDS ? [process.env.HANDS] : ['letgo', 'boost'];
  for (const id of FIVE) for (const hands of legs) {
    let cur: any = null, before: any = null, t = 0; const line: string[] = [];
    await lap(r, id, hands as never, { max: 170, watch: () => {
      t += 1 / 60; const T = v.turn as any, p = r.g.vehicles.player; if (p.wrecked || v.phase !== 'play') { cur = before = null; return; } if (!T) return; // an empty sign for a moment is no other corner
      const same = (a: any) => !!a && Math.hypot(a.x - T.x, a.z - T.z) < 22 && a.angle * T.angle > 0; if (same(cur)) { cur.dist = T.dist; cur.t = t; return; }
      if (same(before) && t - before.t < 6 && before.dist > 12 && T.dist > 12) bad.push(`${id} ${hands} at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}: ${before.dist.toFixed(0)} m, then ${cur.angle.toFixed(2)} in ${cur.first.toFixed(0)} m, then ${T.dist.toFixed(0)} m`);
      if (Math.abs(T.angle) < 0.6 && T.dist < 60) bad.push(`${id} ${hands}: a slight bend of ${T.angle.toFixed(2)} out of nowhere, ${T.dist.toFixed(0)} m at ${T.x.toFixed(0)},${T.z.toFixed(0)}`); before = cur; cur = { x: T.x, z: T.z, angle: T.angle, dist: T.dist, first: T.dist, t }; turns++; line.push(`${T.angle.toFixed(1)}@${T.dist.toFixed(0)}`);
    } }); console.log(id, hands, line.join(' '));
  } console.log(`${turns} corners told, broken into: ${bad.length}`, bad.join(' | ')); expect(turns).toBeGreaterThan(60); expect(bad).toEqual([]);
}, 900000);

test('what is not told is really taken by the road: every bend of these courses that is missing on the sign, real car, thumb at rest', async () => {
  const r = await rig(4), g = r.g, nav = navOf(g.world as never)!, ways: { S: Strip; id: string }[] = [], P = { x: 0, y: 0, z: 0 }; await r.thumb(); r.input.override = null;
  for (const id of FIVE) { r.start('race', id); const O = r.modes.raceRules.open!, n = O.cps.length; for (let i = 0; i < n; i++) { const c = O.cps[i], d = O.cps[(i + 1) % n], from = c.goal.spots.map((q) => guided(nav, { ...q, side: 0, dist: 0 } as never, d.goal, { cut: () => 4, turn: 1.4 }, Infinity)).filter(Boolean).sort((a, b) => a!.time - b!.time)[0]; if (!from) continue; const pts: CoursePoint[] = []; nav.trace(from, pts); if (pts.length > 2) ways.push({ S: new Strip(pts, false, null, 0, -30, true, 0.34), id }); } r.until(() => r.modes.view.phase === 'play', 14); ways.push({ S: r.modes.raceRules.way!.strip!, id: id + ' grid' }); /* from the grid on as well */ r.menu(); }
  const undo = await silent(r);
  const seen = new Set<string>(), bad: string[] = []; let quiet = 0, told = 0, worst = -9;
  for (const { S, id } of ways) {
    const B = new Bends(() => g.world), hits: { a: number; b: number; side: number }[] = []; for (let s = 0; s < S.len; s += 4) { B.look(S, s); if (B.from >= 0) hits.push({ a: B.from, b: B.to, side: -Math.sign(S.read(S.bend, (B.from + B.to) / 2)) }); }
    let k = 0, free = 0, big = false, pa = 0; while (k < S.n) {
      if (Math.abs(S.bend[k]) < 1 / 200) { k++; continue; } const sg = Math.sign(S.bend[k]); let sum = 0, last = k; for (let q = k; q < S.n && (q - last) * S.step < 9; q++) { const c = S.bend[q] * sg; if (c > 1 / 200) { sum += c * S.step; last = q; } else if (c < -1 / 200) break; } const a = k * S.step, b = last * S.step, from = free; k = last + 1; const turned = big, start = a - free < 12 ? pa : 1e9 /* two in one: from before the first */; if (sum > 0.12) { free = b; pa = a; big = hits.some((h) => h.a < b && h.b > a); } if (sum < 0.2 || b > S.len - 12 || a < 12) continue; S.place((a + b) / 2, 0, P); const key = `${Math.round(P.x / 12)},${Math.round(P.z / 12)},${sg}`; if (seen.has(key)) continue; seen.add(key);
      if (hits.some((h) => h.a < b && h.b > a)) { told++; continue; } quiet++;
      for (const v of from > 0 && a - from < 45 && turned ? [30, 38] /* nobody comes out of a corner any faster */ : [45, 58]) {
        const wide = atRest(r, S, turned ? Math.max(4, Math.min(a - 6, from + 6), a - v * 0.9) : Math.max(4, Math.min(start - 6, Math.max(from + 6, a - v * 0.9))), Math.min(b + 40, ...hits.filter((h) => h.a > b).map((h) => h.a - 4)) /* until the next one that is told */, v); worst = Math.max(worst, wide); if (wide > 3 || behind > -0.5 /* two wheels over the edge for a moment, where a wide road gets narrow, is nothing: behind the bend it drives on in its lane */) { S.place(a, 0, P); bad.push(`${id} ${P.x.toFixed(0)},${P.z.toFixed(0)} angle ${sum.toFixed(2)} at ${v} m/s, ${(a - from).toFixed(0)} m after the last: ${wide.toFixed(1)} m off the road, behind it ${behind.toFixed(1)}`); }
      }
    }
  } undo(); console.log(`bends told ${told}, not told ${quiet}, not survived: ${bad.length}, furthest over the edge ${worst.toFixed(1)} m`, bad.join(' | ')); expect(told).toBeGreaterThan(15); expect(quiet).toBeGreaterThan(8); expect(bad).toEqual([]);
}, 600000);
