/** The same car doing the same things in every mode: node tools/telemetry/run.mjs modes [car]. The table in docs/GAME-DESIGN comes from here. */
import { box, count, DEG, drive, DT, KMH, lab, step, track, velHeading, wrap } from './harness';
import * as M from './measure';
import { FEEL } from '../../src/vehicle/feel';
import type { Car } from '../../src/vehicle/sim';

export type ModeKey = keyof typeof FEEL;
export const MODES: ModeKey[] = ['plain', 'roam', 'rush', 'race', 'duel', 'arena', 'crash'];
export async function under<T>(mode: ModeKey, f: () => Promise<T>): Promise<T> { const was = track.mode; track.mode = mode; try { return await f(); } finally { track.mode = was; } }
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

/** A parked sedan is hit by the same car at the same speed. How high (centre of the car above where it was), how long until it lies still, how many turns, how far. Mean of several throws of the dice. */
export async function launch(car = 'rivet', speed = 40, side = false, seeds = [1, 2, 3, 4, 5, 6, 7, 8]) {
  const R: { high: number; time: number; turns: number; far: number; air: number }[] = [];
  for (const seed of seeds) {
    const L = await lab({ car, seed }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); const o = L.vs.spawn('sedan', 'traffic', { x: 0.3, y: 0, z: -20 }, side ? Math.PI / 2 : 0, { speed: 0 }) as Car; let t0 = -1, high = 0, turns = 0, time = 0, air = 0;
    step(L, 60 * 14, (i) => { if (t0 < 0) { if (count(L, 'impact')) { t0 = i; drive(v, { brake: 1 }); } return; } const w = Math.hypot(o.ang.x, o.ang.y, o.ang.z); turns += w * DT / 6.283; if (o.pos.y > 0.4 && !o.grounded) air += DT; high = Math.max(high, o.pos.y); if (w > 0.6 || o.speed > 1.5) time = (i - t0) * DT; });
    R.push({ high, time, turns, far: Math.hypot(o.pos.x - 0.3, o.pos.z + 20), air });
  }
  return { high: mean(R.map((r) => r.high)), time: mean(R.map((r) => r.time)), turns: mean(R.map((r) => r.turns)), far: mean(R.map((r) => r.far)), air: mean(R.map((r) => r.air)) };
}
/** The same shove, side on, again and again until the other racer is a wreck. `tail` = in reverse, tail first. Also what it did to the one who does the shoving. */
export async function hitsToWreck(speed = 16, tail = false, victim = 'rivet', where: 'side' | 'nose' | 'tail' = 'side', most = 20) {
  const L = await lab(), v = L.car, o = L.vs.spawn(victim, 'rival', { x: 0, y: 0, z: -9 }, 0, { id: 2 }) as Car; let n = 0; const head = where === 'side' ? Math.PI / 2 : where === 'nose' ? Math.PI : 0;
  while (n < most && !o.wrecked && !v.wrecked) { const h = o.health; L.vs.place(o, { x: 0, y: 0, z: -9 }, head, 0, false); o.health = h; const mine = v.health; L.vs.place(v, { x: 0, y: 0, z: 0 }, tail ? Math.PI : 0, tail ? -speed : speed, false); v.health = mine; drive(v, {}); drive(o, { brake: 0 }); n++; step(L, 45); }
  return { n: o.wrecked ? n : Infinity, them: o.health, me: v.wrecked ? 0 : v.health, meWrecked: v.wrecked };
}
/** Off a ramp (15 degrees, 30 m) with the wheel held over for the first second: how high, how long, how far, and how far the nose came round. */
export async function leap(car = 'rivet', speed = 45) {
  const L = await lab({ car }), v = L.car, a = 15 / DEG, len = 30, h = Math.sin(a) * len, end = -40 - Math.cos(a) * len; box(L, 0, h / 2 - Math.cos(a), -40 - Math.cos(a) * len / 2, 8, 1, len / 2, 'asphalt', a);
  L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); drive(v, { throttle: 1 }); let top = 0, t = 0, yaw = 0, land = 0;
  step(L, 60 * 7, () => { if (v.pos.z > end || land) return; if (!v.grounded) { t += DT; top = Math.max(top, v.pos.y); drive(v, { throttle: 1, steer: t < 0.8 ? 1 : 0 }); yaw = Math.max(yaw, Math.abs(wrap(Math.atan2(-v.fwd.x, -v.fwd.z))) * DEG); } else if (t > 0.3) land = -(v.pos.z - end); });
  const e = L.log.find((x) => x.k === 'land')?.e; return { top, over: top - h, air: t, far: land, yaw, clean: e?.clean, wrecked: v.wrecked };
}
/** Fastest way round a right-angled corner between two 20 m streets without touching anything: from the outside, past the inner corner, to the outside. `sideways` = in a drift. Entry, slowest and exit speed in m/s. */
export async function street(car = 'rivet', sideways = false) {
  const go = async (speed: number, R: number, ahead: number) => {
    const L = await lab({ car }), v = L.car, W = 10, S = -7.4, c = S + R; box(L, 60 + W, 5, 100, 60, 5, 100 - W); box(L, -W - 1, 5, 40, 1, 5, 200); box(L, 100, 5, -W - 1, 112, 5, 1); // the block inside, two walls outside; the middle of the crossing is 0,0
    L.vs.place(v, { x: S, y: 0, z: c + speed * 0.7 }, 0, speed, true); let min = speed;
    step(L, 420, () => {
      const look = ahead * v.speed / 35; let tx: number, tz: number; const on = (l: number) => { if (l < 0) { tx = S; tz = c - l; } else if (l < R * Math.PI / 2) { tx = c - R * Math.cos(l / R); tz = c - R * Math.sin(l / R); } else { tx = c + l - R * Math.PI / 2; tz = S; } };
      const at = v.pos.z > c ? c - v.pos.z : v.pos.x < c ? R * Math.atan2(c - v.pos.z, c - v.pos.x) : R * Math.PI / 2 + v.pos.x - c; on(at + look); const e = wrap(Math.atan2(-(tx! - v.pos.x), -(tz! - v.pos.z)) - velHeading(v)), st = Math.max(-1, Math.min(1, -e * 5)), inside = at > -speed * 0.12 && at < R * 1.2;
      drive(v, { throttle: v.speed < speed || at > R * 0.8 ? 1 : 0.4, steer: sideways && inside && !v.drifting ? 1 : st, drift: sideways && inside && !v.drifting }); min = Math.min(min, v.speed); return v.pos.x > 90;
    });
    return { ok: v.pos.x > 90 && !count(L, 'impact') && !count(L, 'scrape'), min, exit: v.speed };
  };
  let best = { entry: 0, slowest: 0, exit: 0 }; for (let sp = 30; sp <= 64; sp += 1.5) { let ok = false; for (const R of [44, 50, 56]) for (const a of [14, 19, 24]) { if (ok) break; const c = await go(sp, R, a); if (c.ok) { ok = true; best = { entry: sp, slowest: c.min, exit: c.exit }; } } if (!ok && sp > best.entry + 5) break; }
  return best;
}
/** Foot down hard at 200 km/h. */
export async function stop(car = 'rivet') { const L = await lab({ car }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 55.6, true); drive(v, { throttle: 0.8 }); step(L, 20); drive(v, { brake: 1 }); const z = v.pos.z; let dive = 0; step(L, 400, () => { dive = Math.max(dive, -v.fwd.y * DEG); return v.speed < 0.5; }); return { dist: Math.abs(v.pos.z - z), dive }; }
/** Another racer leans on you at speed (6 m/s sideways) and is gone again; nobody touches the wheel. Speed lost, and how far off line one second later. */
export async function bump(speed = 55) {
  const L = await lab(), v = L.car; const run = (hit: boolean) => { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); drive(v, { throttle: 0.7 }); let r: Car | null = null, t = -1, min = speed, x = 0; if (hit) { r = L.vs.spawn('rivet', 'rival', { x: 2.4, y: 0, z: 0 }, 0, { id: 2, speed }) as Car; r.body.setLinvel({ x: -6, y: 0, z: -speed }, true); }
    L.log.length = 0; step(L, 90, (i) => { if (r && t < 0 && count(L, 'impact')) t = i; if (r && t >= 0 && i === t + 2) L.vs.place(r, { x: 60, y: 0, z: 0 }, 0, 0, true); min = Math.min(min, v.speed); if (i === 70) x = Math.abs(v.pos.x); }); if (r) L.vs.despawn(r); return { min, x, t, end: v.speed }; };
  const a = run(false), b = run(true); return { hit: b.t >= 0, lost: Math.max(0, a.min - b.min), off: b.x };
}

export async function sheet(car = 'rivet') {
  const out: Record<string, Record<string, number>> = {};
  for (const m of MODES) out[m] = await under(m, async () => {
    const s = await M.straight(car), t = await M.turning(car, 150), t60 = await M.turning(car, 60), d = await M.drift(car, 40, 0.75, 2.5), hi = await launch(car, 40), sd = await launch(car, 40, true), lp = await leap(car), sg = await street(car), sd2 = await street(car, true), sh = await M.shunt(car, 55, 15), lc = await M.laneChange(car, 60), g = await M.wallGlance(car, 25, 45), bp = await bump();
    const nose = await hitsToWreck(16), hard = await hitsToWreck(22), rear = await hitsToWreck(16, true);
    return {
      '0-100 km/h, s': s.t100, 'top speed, km/h': s.top * KMH, 'with boost, km/h': s.boost * KMH, 'braking from 200 km/h, m': (await stop(car)).dist, 'nose dive while braking, deg': (await stop(car)).dive, 'reverse, km/h': -s.rev * KMH,
      'corner radius at 150 km/h, m': t.radius, 'speed held there, km/h': t.speed * KMH, 'corner radius at 60 km/h, m': t60.radius, 'street corner by grip: fastest entry, km/h': sg.entry * KMH, '... slowest point, km/h': sg.slowest * KMH, 'street corner in a drift: fastest entry': sd2.entry * KMH, '... slowest point, km/h ': sd2.slowest * KMH, '... out again at, km/h': sd2.exit * KMH, 'lane change at 216 km/h, s': lc.t,
      'drift angle, deg': d.avg, 'speed kept per s of drift, %': (1 - d.lossPerSec) * 100, 'drift radius, m': d.radius, 'out of the drift, km/h': d.s2 * KMH,
      'ramp: height over the lip, m': lp.over, 'ramp: air time, s': lp.air, 'ramp: distance, m': lp.far, 'ramp: turned in the air, deg': lp.yaw,
      'wall at 25 deg, 162 km/h: speed kept, %': g.keep * 100, 'leaned on at 198 km/h: speed lost, km/h': bp.lost * KMH, '... off line a second later, m': bp.off, 'pod hit from behind at 198: speed lost, km/h': sh.loss * KMH,
      'sedan hit from behind at 144: height, m': hi.high, '... tumbles for, s': hi.time, '... turns': hi.turns, '... thrown, m': hi.far, 'sedan hit side-on at 144: height, m': sd.high, '... tumbles for, s ': sd.time, '... turns ': sd.turns, '... thrown, m ': sd.far,
      'side rams at 58 km/h to wreck': nose.n, 'side rams at 79 km/h to wreck': hard.n, 'my health after those at 58, %': nose.me * 100, 'tail-first rams at 58 to wreck': rear.n, 'my health after those, %': rear.me * 100,
    };
  });
  return out;
}
export default async function (args: string[]) {
  const car = args[0] ?? 'rivet', S = await sheet(car), keys = Object.keys(S.roam), f = (x: number) => (!Number.isFinite(x) ? 'never' : Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(x < 10 ? 2 : 1));
  console.log(car.padEnd(44) + MODES.map((m) => m.padStart(9)).join('')); for (const k of keys) console.log(k.padEnd(44) + MODES.map((m) => f(S[m][k]).padStart(9)).join('')); void velHeading;
}
