/** Put back on the road, and off the road: the first picture after a return shows the next corner with its metres; the needle leads to a road one can drive to, and TURN ROUND is only said when the place lies behind as well. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { navOf } from '../src/rivals/nav';
import { Layer } from '../src/core/contracts';
import { Steady } from '../src/modes/steady';
import { rig, type Rig } from './modes-kit';

const SLOW = 600_000, P = (r: Rig): Car => r.g.vehicles.player as Car, gas = (r: Rig, throttle = 1): void => { Object.assign(r.input.drive, { steer: 0, throttle, brake: 0, drift: false, boost: false, pitch: 0 }); };
test('after a reset no corner is too near to be told; a new place on top of a crossing still waits for the next one', () => {
  const v = { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, speed: 28, wrecked: false } as never, view = (): any => ({ turn: { dist: 10, angle: 1.5 }, turn2: null, then: null, around: false }), to = { x: 0, y: 0, z: -400 }; const s = new Steady(); let m = view(); s.clear(true); s.step(v, m, to, 500, false, 1 / 60); expect(m.turn).toBeTruthy(); expect(m.compass).toBe(false);
  s.clear(); m = view(); s.step(v, m, to, 500, false, 1 / 60); expect(m.turn).toBeNull();
});

test('BACK TO THE RACE and RESET after a wreck: from the first picture on the sign has the corner, and it does not go blank', async () => {
  const r = await rig(7), v = r.modes.view, bad: string[] = []; await r.thumb(); r.input.override = null; let n = 0; const near: number[] = [];
  for (const id of ['race-glass', 'race-lumen', 'glass-humps', 'race-candy']) for (let k = 0; k < 5; k++) {
    r.drive(() => gas(r)); r.start('race', id); r.until(() => v.phase === 'play', 14); r.g.traffic.density = 0; r.g.rivals.clear(); r.bot('racer', k + 1); r.secs(6 + k * 3.1); r.bot(null); r.input.override = null; r.drive(() => gas(r)); if (v.phase !== 'play') continue; r.g.vehicles.wreck(P(r), 0, 'wall' as never, 1.4); let back = 0; const un = r.g.events.on('playerReset', () => { back++; }) as unknown as () => void; r.secs(1); r.input.press('reset'); r.until(() => back > 0, 6); un?.(); if (!back || v.phase !== 'play') continue; r.frame(1); n++;
    // where is the next corner by road? The race's own bends know it, whatever the sign says
    const B = (r.modes.raceRules as any).bends, w = r.modes.raceRules.way! as any, t = B.read(w.strip, w.at.s, P(r), Infinity, 300), d = t?.dist ?? 999; near.push(d); if (t && !v.turn) bad.push(`${id} ${k}: corner in ${d.toFixed(0)} m, sign ${v.compass ? 'needle' : 'empty'}`); if (v.compass) bad.push(`${id} ${k}: needle at ${P(r).pos.x.toFixed(0)},${P(r).pos.z.toFixed(0)}`); const first = v.turn as any; if (first) { let blank = 0; r.until(() => { if (!v.turn && Math.hypot(P(r).pos.x - first.x, P(r).pos.z - first.z) > 40) blank++; return false; }, Math.min(1.5, Math.max(0, first.dist - 20) / 30)); if (blank) bad.push(`${id} ${k}: blank for ${blank} steps`); }
  }
  console.log(`${n} returns, metres to the first corner ${near.map((d) => d.toFixed(0)).join(' ')}`, bad.join(' | ')); expect(n).toBeGreaterThan(12); expect(bad).toEqual([]); r.drive(null); r.menu();
}, SLOW);

test('off the road: the needle points at a road that can be reached in a straight line, or at the place itself, and never back while the place lies ahead', async () => {
  const r = await rig(5), g = r.g, v = r.modes.view, nav = navOf(g.world as never)!, rnd = g.rng; await r.thumb(); r.input.override = null; r.drive(() => gas(r, 0)); r.start('roam', 'free'); g.traffic.density = 0; (r.rivals as any).visitors = 0; g.rivals.clear(); (g.tasks as any).wait = 1e9; r.secs(0.4); const p = P(r), bad: string[] = []; let n = 0, road = 0, far = 0, goal = 0, on = 0, side = 0;
  for (let k = 0; k < 900 && n < 70; k++) {
    const e = nav.edges[Math.floor(rnd.next() * nav.edges.length)]; if (e.cut) continue; const c = nav.pointAt(e, e.len / 2, { x: 0, y: 0, z: 0 }), x = c.x + rnd.range(-90, 90), z = c.z + rnd.range(-90, 90), y = g.world.groundY(x, z), s = Number.isFinite(y) ? nav.snap({ x, y, z }, undefined, 120) : null; if (!s || Math.abs(y - c.y) > 5 || y < 0 || s.dist < nav.edges[s.edge].half + 12) continue;
    const h = rnd.range(-3.1, 3.1); if (g.physics.ray({ x, y: y + 6, z }, { x: 0, y: -1, z: 0 }, 5, Layer.WORLD | Layer.SETPIECE)) continue; r.modes.setGoal(null); g.vehicles.place(p, { x, y: y + 0.4, z }, h, 0, true); const M = nav.nodes[Math.floor(rnd.next() * nav.nodes.length)]; if (Math.hypot(M.x - x, M.z - z) < 260) continue; r.modes.setGoal({ kind: 'point', id: 'n' + k, name: 'N', pos: { x: M.x, y: M.y, z: M.z } } as never); r.secs(0.8); if (!v.compass || !v.aim || p.wrecked) continue; n++;
    const q = p.pos, ax = v.aim.x - q.x, az = v.aim.z - q.z, l = Math.hypot(ax, az), nose = headingOf(p.fwd.x, p.fwd.z), g0 = Math.abs(wrapPi(headingOf(M.x - q.x, M.z - q.z) - nose)), a0 = Math.abs(wrapPi(headingOf(ax, az) - nose)), hit = g.physics.ray({ x: q.x, y: q.y + 1.1, z: q.z }, { x: ax / l, y: (v.aim.y - q.y) / l, z: az / l }, Math.max(1, l - 4), Layer.WORLD | Layer.SETPIECE, p.body);
    if (v.via && a0 > 1.45 && a0 < 1.55) { road++; side++; /* well to the side or behind: the arrow stops at right angles, and that is no place any more */ } else if (v.via) { road++; const t = nav.snap(v.aim, undefined, 40); if (!t || t.dist > nav.edges[t.edge].half + 3) bad.push(`no road at ${v.aim.x.toFixed(0)},${v.aim.z.toFixed(0)}`); if (hit && hit.normal.y < 0.6) bad.push(`through a wall ${q.x.toFixed(0)},${q.z.toFixed(0)}`); if (g0 < 1.2 && a0 > 2.1) bad.push(`backwards ${q.x.toFixed(0)},${q.z.toFixed(0)}`);
      // is there a much nearer one in front of the nose?
      for (let f = 14; f < l - 45; f += 6) { const c2 = { x: q.x + p.fwd.x * f, y: q.y, z: q.z + p.fwd.z * f }, t2 = nav.snap(c2, undefined, 6, true); if (t2 && Math.abs(nav.pointAt(nav.edges[t2.edge], t2.s, c2).y - q.y) < 2) { const w = g.physics.ray({ x: q.x, y: q.y + 1.1, z: q.z }, { x: p.fwd.x, y: 0, z: p.fwd.z }, f, Layer.WORLD | Layer.SETPIECE, p.body); if (!w) { far++; bad.push(`${l.toFixed(0)} m away, one is ${f} m in front ${q.x.toFixed(0)},${q.z.toFixed(0)}`); } break; } }
    } else goal++; if (v.around && g0 < 1.2) bad.push('TURN ROUND, but the place is ahead');
    const t = nav.snap(q, undefined, 40, true); if (t && t.dist < nav.edges[t.edge].half) on++;
  }
  console.log(`${n} places off the road: a road ${road} (${side} beside or behind the car), the place itself ${goal}; much nearer one in front ${far}; on a road already ${on}`, bad.join(' | ')); expect(n).toBeGreaterThan(40); expect(on).toBe(0); expect(bad.length).toBeLessThanOrEqual(1); r.drive(null); r.modes.setGoal(null); r.menu();
}, SLOW);
