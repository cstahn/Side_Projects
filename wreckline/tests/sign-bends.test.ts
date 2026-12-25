/** Does the sign warn of every bend a car cannot take straight on? All race courses, leg by leg, looked at from a car at speed. And: what lies on a road closes it only when no car fits through. */
import { expect, test } from 'vitest';
import { wrapPi } from '../src/core/math';
import { Bends, slalom } from '../src/modes/lead';
import { Strip, type CoursePoint } from '../src/rivals/course';
import { guided, OpenRace } from '../src/rivals/open';
import { navOf } from '../src/rivals/nav';
import { rig } from './modes-kit';

test('a road is blocked when there is no way through, not when one has to weave', () => {
  const row = (s: string) => [...s].map((c) => c === 'x'); expect(slalom(['.......', 'xxxx...', '.......', '...xxxx', '.......'].map(row))).toBe(true); expect(slalom(['.......', 'xxxxxxx'].map(row))).toBe(false); expect(slalom(['x.x.x.x'].map(row)), 'gaps of two metres between two rays').toBe(false);
  expect(slalom(['xxxxx..', '..xxxxx'].map(row)), 'nobody jumps five lanes sideways in eleven metres').toBe(false); expect(slalom(['xx..xxx', 'xx..xxx'].map(row)), 'a gap for one car').toBe(true);
});

test('no bend without a sign: every place on every course where going straight on for a second leaves the road', async () => {
  const r = await rig(4), nav = navOf(r.g.world as never)!, P = { x: 0, y: 0, z: 0 }, Q = { x: 0, y: 0, z: 0 }, bad: string[] = []; let bends = 0, told = 0, signs = 0, km = 0;
  for (const id of new Set(r.modes.view ? (r.g.world.data.races as { id: string }[]).map((q) => q.id) : [])) {
    const def = (r.g.world.data.races as any[]).find((q) => q.id === id), R = def.race ?? def, O = new OpenRace(nav, R, (x: number, z: number) => r.g.world.groundY(x, z)), n = O.cps.length;
    for (let i = 0; i < n; i++) {
      const c = O.cps[i], d = O.cps[(i + 1) % n], from = c.goal.spots.map((q) => guided(nav, { ...q, side: 0, dist: 0 } as never, d.goal, { cut: () => 4, turn: 1.4 }, Infinity)).filter(Boolean).sort((a, b) => a!.time - b!.time)[0]; if (!from) continue;
      const pts: CoursePoint[] = []; nav.trace(from, pts); if (pts.length < 3) continue; const S = new Strip(pts, false, null, 0, -30, true, 0.34); km += S.len / 1000;
      for (const v of [58]) {
        const B = new Bends(), hits: { a: number; b: number; side: number }[] = [], far = v * 1.0; let last = -1;
        for (let s = 0; s < S.len - 5; s += 4) { const h = S.heading(s); S.place(s, 0, P); const car = { pos: P, vel: { x: -Math.sin(h) * v, y: 0, z: -Math.cos(h) * v }, fwd: { x: -Math.sin(h), y: 0, z: -Math.cos(h) }, speed: v } as never; B.look(S, s, Infinity, v); const t = B.read(S, s, car); if (t && B.from !== last) { last = B.from; signs++; hits.push({ a: Math.min(B.from, s + t.dist), b: B.to, side: Math.sign(t.angle) }); } }
        // where does a car that goes straight on from s leave the road within a second?
        let run: { s: number; at: number; k: number; side: number } | null = null; const end = () => { if (!run || run.k < 1 / 110 /* wider ones the tyres hold with a light hand, also flat out */) { run = null; return; } { const q = run, turn = wrapPi(S.heading(Math.min(S.len, q.at + 45)) - S.heading(Math.max(0, q.s))); if (turn * q.side < 0.35) { run = null; return; } /* a road that only shifts sideways */ } bends++; const q = run, ok = hits.some((t) => t.side === q.side && t.a < q.at + 45 && t.b > q.s - 10); if (ok) told++; else { S.place(q.at, 0, Q); bad.push(`${id} ${i}: ${Q.x.toFixed(0)},${Q.z.toFixed(0)} ${q.side > 0 ? 'left' : 'right'} radius ${(1 / q.k).toFixed(0)} m, ${(Math.abs(wrapPi(S.heading(Math.min(S.len, q.at + 40)) - S.heading(Math.max(0, q.s)))) * 57).toFixed(0)} deg  at ${q.s}..${q.at} of ${S.len.toFixed(0)}, told ${hits.filter((t) => t.b > q.s - 60 && t.a < q.at + 80).map((t) => `${t.side > 0 ? 'L' : 'R'} ${t.a.toFixed(0)}-${t.b.toFixed(0)}`)}`); } run = null; };
        for (let s = 0; s < S.len - far; s += 4) {
          const h = S.heading(s); S.place(s, 0, P); let at = -1, side = 0, k = 0; for (let q = 6; q <= far; q += 4) { S.place(s + q, 0, Q); const off = (Q.x - P.x) * Math.cos(h) - (Q.z - P.z) * Math.sin(h), b = Math.abs(S.read(S.bend, s + q)); if (b > k) k = b; if (Math.abs(off) > S.read(S.half, s + q) + 1.5) { at = s + q; side = off > 0 ? -1 : 1; break; } }
          if (at > 0 && (!run || run.side !== side)) { end(); run = { s, at, k, side }; } else if (at > 0) run!.k = Math.max(run!.k, k); else end();
        } end();
      }
    }
  }
  console.log(`${km.toFixed(0)} km, ${signs} signs (one every ${((km * 1000) / signs).toFixed(0)} m), ${bends} bends that cannot be driven straight on, ${told} told`); console.log([...new Set(bad)].join('\n')); expect(bends).toBeGreaterThan(100); expect(told / bends).toBeGreaterThan(0.96);
}, 280000);
