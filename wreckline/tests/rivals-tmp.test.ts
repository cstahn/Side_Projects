import { test } from 'vitest';
import { bench } from '../src/rivals/bench';
import { Line, Track } from '../src/rivals/course';
import { Pilot } from '../src/rivals/pilot';
import { DRIVERS, RIVAL_KEYS } from '../src/rivals/drivers';
test('solo laps', async () => {
  const b = await bench({}); const T = new Track(b.course); const t0 = performance.now(); T.prepare(); console.log('prepare ms', performance.now() - t0, 'len', T.len, 'cuts', T.cuts, T.strip(0).len);
  for (const key of RIVAL_KEYS) {
    const D = DRIVERS[key], gr = T.grid(6)[0], v = b.vehicles.spawn(D.car, 'rival', gr.pos, gr.heading, { id: 2 }), W = T.start(v.pos), p = new Pilot(), S = T.strip(-1); p.line = new Line(S, D.skill.line, D.skill.hug); p.at = W; p.grip = D.skill.corner; p.brakes = D.skill.brake;
    const n = p.line.corners.length; let laps: number[] = [], t = 0, last = 0, maxSide = 0, hits = 0, sumErr = 0, k = 0, top = 0; const off = b.events.on('impact', (e) => { if (e.a === v) hits++; });
    while (laps.length < 2 && t < 240) { p.drive(v, 1 / 60, D.skill.wander); b.step(1); T.follow(W, v.pos); t += 1 / 60; top = Math.max(top, v.speed); const e = Math.abs(W.side - S.read(p.line.side, W.s)); maxSide = Math.max(maxSide, t > 3 ? e : 0); sumErr += e; k++; if (W.lap > laps.length) { laps.push(t - last); last = t; } }
    console.log(key.padEnd(11), D.car.padEnd(8), 'laps', laps.map((x) => x.toFixed(1)).join(' '), 'corners', n, 'avgErr', (sumErr / k).toFixed(2), 'maxErr', maxSide.toFixed(1), 'hits', hits, 'top', top.toFixed(0), 'wrecked', v.wrecked); off(); b.vehicles.despawn(v);
  }
}, 120000);
