/** Every number we tune by. Each function builds its own little world, drives, and returns figures. */
import { box, mesh, count, DEG, drive, DT, finite, heading, KMH, lab, step, velHeading, wrap, type Lab } from './harness';
import type { Car } from '../../src/vehicle/sim';

export async function straight(car = 'rivet') {
  const L = await lab({ car }), v = L.car; drive(v, { throttle: 1 }); let t100 = 0, t200 = 0, nose = 0;
  step(L, 60 * 16, (i) => { if (!t100 && v.speed * KMH >= 100) t100 = (i + 1) * DT; if (!t200 && v.speed * KMH >= 200) t200 = (i + 1) * DT; nose = Math.max(nose, v.fwd.y); });
  const top = v.speed; v.boost = 9; v.boostMax = 9; drive(v, { throttle: 1, boost: true }); let tb = 0; step(L, 60 * 6, (i) => { if (!tb && v.speed > v.def.handling.boostSpeed * 0.95) tb = (i + 1) * DT; }); const boost = v.speed;
  v.boost = 0; let t = 0; step(L, 600, () => { t += DT; return v.speed < v.def.handling.topSpeed + 2; }); const fall = t;
  drive(v, { brake: 1 }); const z = v.pos.z; let dive = 0; const n = step(L, 600, () => { dive = Math.min(dive, v.fwd.y); return v.speed < 0.5; }); const dist = Math.abs(v.pos.z - z);
  step(L, 90); const rev = v.fwdSpeed;
  return { t100, t200, top, boost, tb, fall, brakeT: n * DT, brakeDist: dist, rev, squat: nose * DEG, dive: dive * DEG, y: v.pos.y };
}
/** Hold full lock at a constant speed; returns path radius and body lean. */
export async function turning(car: string, kmh: number, wet = 1) {
  const L = await lab({ car }), v = L.car, sp = kmh / KMH; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, sp, true); v.wetGrip = wet;
  let lean = 0, slip = 0, a = 0, len = 0; step(L, 60);
  let last = 0;
  step(L, 240, (i) => { drive(v, { steer: i > 0 ? 1 : 0, throttle: v.speed < sp ? 1 : 0 }); if (i > 60) { const h = velHeading(v); if (i > 61) { a += Math.abs(wrap(h - last)); len += v.speed * DT; } last = h; lean = Math.max(lean, Math.asin(Math.abs(v.right.y)) * DEG); slip = Math.max(slip, Math.abs(v.driftAngle) * DEG); } });
  return { radius: len / a, yaw: a / (178 * DT), speed: v.speed, lean, slip, drifted: v.drifting };
}
/** Weaving through traffic: seconds to be 4 m further to the side and pointing straight again, and how far it goes too far. */
export async function laneChange(car: string, speed = 55) {
  const L = await lab({ car }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); step(L, 10); let t = 0, over = 0, n = 0; const x0 = v.pos.x;
  step(L, 180, (i) => { const off = 4 - (v.pos.x - x0), h = -velHeading(v), want = Math.max(-0.16, Math.min(0.16, off * 0.055)); drive(v, { throttle: 1, steer: Math.max(-1, Math.min(1, (want - h) * 14)) }); over = Math.max(over, -off); if (Math.abs(off) < 0.35 && Math.abs(h) < 0.03) { if (++n === 3 && !t) t = (i + 1) * DT; } else n = 0; });
  return { t, over, drifted: v.drifting };
}
export async function drift(car = 'rivet', speed = 35, steer = 0.75, secs = 3, throttle = 1) {
  const L = await lab({ car }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); drive(v, { throttle }); step(L, 5);
  drive(v, { throttle, steer: 1, drift: true }); step(L, 12); const s0 = v.speed; let min = 99, max = 0, sum = 0, n = 0, t30 = 0, a = 0, last = velHeading(v), len = 0, y = 0;
  drive(v, { throttle, steer });
  step(L, secs * 60, (i) => { const d = Math.abs(v.driftAngle) * DEG; if (!t30 && d > 30) t30 = (i + 13) * DT; if (i > 40) { min = Math.min(min, d); max = Math.max(max, d); sum += d; n++; } const h = velHeading(v); a += wrap(h - last); last = h; len += v.speed * DT; y = Math.max(y, Math.abs(v.ang.y)); });
  const s1 = v.speed, still = v.drifting; drive(v, { throttle, steer: 0 }); let out = 0; step(L, 120, (i) => { if (!v.drifting && !out) out = (i + 1) * DT; }); const s2 = v.speed;
  return { still, avg: sum / n, min, max, t30, lossPerSec: 1 - Math.pow(s1 / s0, 1 / secs), s0, s1, radius: Math.abs(len / a), exitT: out, s2, straightAfter: Math.abs(v.driftAngle) * DEG, yawMax: y, ends: count(L, 'driftEnd') };
}
/** 90 degree city corner between two 20 m roads. A simple driver aims for the exit; returns how close it came to the walls. */
export async function corner(car = 'rivet', speed = 35, useDrift = true, ahead = 26) {
  const L = await lab({ car }), v = L.car, W = 10;
  box(L, 60 + W, 5, 100, 60, 5, 100 - W); box(L, -W - 1, 5, 40, 1, 5, 160); box(L, 100, 5, -W - 1, 112, 5, 1);     // inside block, outer walls; the corner is at 0,0, turning right
  L.vs.place(v, { x: -6.5, y: 0, z: 95 }, 0, speed, true); let hits = 0, minS = 99, maxD = 0; const path: number[][] = [];
  const n = step(L, 420, (i) => {
    // Pure pursuit on a wide arc with an entry flick.
    const R = 44, cx = -6.5 + R, cz = -6.5 + R; let tx: number, tz: number; const look = ahead * v.speed / 35;
    if (v.pos.z > cz + 4) { tx = -6.5; tz = v.pos.z - look; if (v.pos.z - look < cz) { const over = (cz - (v.pos.z - look)) / R; tx = cx - R * Math.cos(over); tz = cz - R * Math.sin(over); } }
    else if (v.pos.x < cx) { const a0 = Math.atan2(cz - v.pos.z, cx - v.pos.x), a1 = a0 + look / R; if (a1 < Math.PI / 2) { tx = cx - R * Math.cos(a1); tz = cz - R * Math.sin(a1); } else { tx = cx + (a1 - Math.PI / 2) * R; tz = cz - R; } }
    else { tx = v.pos.x + look; tz = -6.5; }
    const want = Math.atan2(-(tx - v.pos.x), -(tz - v.pos.z)), e = wrap(want - velHeading(v)), st = Math.max(-1, Math.min(1, -e * 2.6));
    drive(v, { throttle: v.speed < speed || v.pos.x > 15 ? 1 : 0.4, steer: st, drift: useDrift && !v.drifting && st > 0.4 && v.pos.x < 10 }); minS = Math.min(minS, v.speed); maxD = Math.max(maxD, Math.abs(v.driftAngle) * DEG);
    if (i % 6 === 0) path.push([+v.pos.x.toFixed(1), +v.pos.z.toFixed(1), +v.speed.toFixed(1), Math.round(v.driftAngle * DEG)]);
    return v.pos.x > 80;
  });
  hits = count(L, 'impact') + count(L, 'scrape'); return { hits, time: n * DT, minS, exit: v.speed, maxD, out: v.pos.x > 80, path };
}
export async function wallGlance(car: string, deg: number, speed: number, throttle = 1) {
  const L = await lab({ car }), v = L.car, a = deg / DEG; box(L, 10 + 1, 5, 0, 1, 5, 2000);                               // wall face at x = 10
  const d = speed * 0.25; L.vs.place(v, { x: 10 - 1.2 - Math.sin(a) * (d + 2), y: 0, z: 0 }, -a, speed, true); drive(v, { throttle });
  let touchT = -1, s1 = 0, maxX = -99; step(L, 150, (i) => { maxX = Math.max(maxX, v.pos.x); if (touchT < 0 && count(L, 'impact') + count(L, 'scrape')) touchT = i; if (touchT >= 0 && i === touchT + 12) s1 = v.speed; });
  return { wrecked: v.wrecked, keep: s1 / speed, end: v.speed / speed, along: Math.abs(wrap(heading(v))) * DEG, x: v.pos.x, maxX, up: v.up.y, health: v.health, scrapes: count(L, 'scrape'), impacts: count(L, 'impact') };
}
export async function shunt(car = 'rivet', mine = 40, theirs = 15, victim = 'sedan', headOn = false, offset = 0.3) {
  const L = await lab({ car }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, mine, true); const o = L.vs.spawn(victim, 'traffic', { x: offset, y: 0, z: headOn ? -60 : -20 }, headOn ? Math.PI : 0, { speed: theirs }) as Car;
  drive(o, { throttle: 0.5 }); drive(v, { throttle: mine > 58 ? 1 : 0.5, boost: mine > 60 }); v.boost = 3; v.boostMax = 3; let t = -1, before = 0, after = 0, high = 0, spin = 0, dist = 0, yaw = 0; const gone = o.pos.z;
  step(L, 300, (i) => { if (t < 0) { if (count(L, 'impact')) { t = i; } else before = v.speed; } else { if (i === t + 10) after = v.speed; high = Math.max(high, o.pos.y); spin = Math.max(spin, Math.hypot(o.ang.x, o.ang.y, o.ang.z)); yaw = Math.max(yaw, Math.abs(v.ang.y)); } dist = Math.hypot(o.pos.x, o.pos.z - gone); });
  const w = L.log.find((x) => x.k === 'wreck' && x.e.victim === o);
  return { hit: t >= 0, before, after, loss: before - after, me: v.wrecked, health: v.health, them: o.wrecked, loose: o.loose, by: w?.e.by, cause: w?.e.cause, force: w?.e.force, high, spin, dist, yaw, slept: o.body.isSleeping(), y: v.pos.y };
}
/** Off a cliff edge: fall time as asked, land on flat ground. */
export async function jump(car = 'rivet', airSecs = 1.5, speed = 50, input: Partial<Car['input']> = {}) {
  const L = await lab({ car, floor: true }), v = L.car, h = 0.5 * 19 * airSecs * airSecs; box(L, 0, h / 2, 100, 20, h / 2, 100, 'asphalt');
  L.vs.place(v, { x: 0, y: h, z: speed * 0.5 }, 0, speed, true); drive(v, { throttle: 1 }); let bounce = 0, landed = -1, minUp = 1, sLand = 0, squash = 0;
  step(L, 60 * 5, (i) => { const land = L.log.find((x) => x.k === 'land'); if (v.airTime > 0.1 && landed < 0) drive(v, { throttle: 1, ...input }); if (land && landed < 0) { landed = i; sLand = v.speed; drive(v, { throttle: 1 }); } if (landed >= 0) { if (i > landed + 8 && i < landed + 90) bounce = Math.max(bounce, v.pos.y); squash = Math.min(squash, v.pos.y); minUp = Math.min(minUp, v.up.y); } });
  const e = L.log.find((x) => x.k === 'land')?.e; return { air: e?.airTime, height: e?.height, impact: e?.impact, clean: e?.clean, spin: e?.spin, bounce, squash, minUp, wrecked: v.wrecked, keep: v.speed / speed, sLand, lands: count(L, 'land'), jumps: count(L, 'jumpStart') };
}
export async function kerb(car = 'rivet', speed = 60, deg = 90) {
  const L = await lab({ car }), v = L.car, a = (90 - deg) / DEG; box(L, 0, 0.08, -530, 400, 0.08, 500, 'concrete', 0);                       // edge at z = -30, 0.16 high
  L.vs.place(v, { x: 0, y: 0, z: 0 }, -a, speed, true); drive(v, { throttle: 1 }); let hop = 0, pitch = 0, roll = 0, yaw = 0, air = 0;
  step(L, 150, () => { hop = Math.max(hop, v.pos.y - 0.16); pitch = Math.max(pitch, Math.abs(v.fwd.y) * DEG); roll = Math.max(roll, Math.abs(v.right.y) * DEG); yaw = Math.max(yaw, Math.abs(wrap(heading(v) + a)) * DEG); if (!v.grounded) air += DT; });
  return { hop, pitch, roll, yaw, air, keep: v.speed / Math.min(speed, v.def.handling.topSpeed), wrecked: v.wrecked, impacts: count(L, 'impact') };
}
export async function bank(car = 'rivet', deg = 25, speed = 30) {
  const L = await lab({ car, floor: false }), v = L.car; box(L, 0, 0, 0, 1000, 1, 1000, 'asphalt', 0, 0, deg / DEG);                      // whole world tilted sideways
  const y0 = 1 / Math.cos(deg / DEG); L.vs.place(v, { x: 0, y: y0, z: 100 }, 0, speed, true); drive(v, { throttle: speed ? 0.4 : 0 }); step(L, 180); return { side: v.pos.x, up: v.up.y, speed: v.speed, wheels: v.grounded };
}
export async function ramp(car = 'rivet', deg = 15, speed = 50, len = 30) {
  const L = await lab({ car }), v = L.car, a = deg / DEG, h = Math.sin(a) * len; box(L, 0, h / 2 - Math.cos(a) * 1, -40 - Math.cos(a) * len / 2 - Math.sin(a) * 1 * 0, 8, 1, len / 2, 'asphalt', a);
  L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); drive(v, { throttle: 1 }); let top = 0, sTop = 0, pitch = 0; step(L, 300, () => { top = Math.max(top, v.pos.y); if (v.airTime > 0 && !sTop) sTop = v.speed; if (v.airTime > 0) pitch = Math.max(pitch, Math.abs(v.fwd.y) * DEG); });
  const e = L.log.find((x) => x.k === 'land')?.e; return { top, takeoff: sTop, rampH: h, pitch, air: e?.airTime, clean: e?.clean, wrecked: v.wrecked, up: v.up.y, end: v.speed, lands: count(L, 'land'), impacts: count(L, 'impact') };
}
/** Nose to the wall, foot down (as with automatic gas): does it work itself free, and how fast? */
export async function wedged(car = 'rivet', steer = 0, deg = 90) {
  const L = await lab({ car }), v = L.car; L.vs.autoReset = false; box(L, 0, 5, -6, 200, 5, 1); L.vs.place(v, { x: 0, y: 0, z: -2.2 }, (90 - deg) / DEG, 0, true); drive(v, { throttle: 1, steer });
  let free = 0; step(L, 600, (i) => { if (!free && v.speed > 8) free = (i + 1) * DT; }); L.vs.place(v, { x: 0, y: 0, z: -2.2 }, 0, 0, true); drive(v, { brake: 1, throttle: 1 }); step(L, 60); return { free, reversed: v.pos.z + 2.2, wrecked: v.wrecked };
}
export async function pile(n = 25, seed = 3) {
  const L = await lab({ seed }), v = L.car; L.vs.place(v, { x: 500, y: 0, z: 500 }, 0, 0, true); const kinds = ['sedan', 'hatch', 'van', 'taxi', 'boxtruck'], cars: Car[] = [];
  for (let i = 0; i < n; i++) { const c = L.vs.spawn(kinds[i % 5], 'traffic', { x: (i % 5) * 3.4 - 7, y: 0, z: Math.floor(i / 5) * 8 - 16 }, i * 1.3) as Car; L.vs.kick(c, { x: Math.sin(i * 2.1) * 14 * c.h.mass, y: 6 * c.h.mass, z: Math.cos(i * 1.7) * 14 * c.h.mass }); cars.push(c); }
  let settled = 0, worst = 0, phys = 0; step(L, 60 * 12, (i) => { worst = Math.max(worst, L.p.stats.ms); phys += L.p.stats.ms; if (!settled && cars.every((c) => c.body.isSleeping())) settled = (i + 1) * DT; });
  return { settled, asleep: cars.filter((c) => c.body.isSleeping()).length, low: Math.min(...cars.map((c) => c.pos.y)), ok: cars.every(finite), wrecked: cars.filter((c) => c.wrecked).length, physAvg: phys / 720, physWorst: worst };
}
/** A walled yard with ramps, kerbs, blocks and traffic, driven by a monkey. */
export async function soak(car = 'rivet', seconds = 120, seed = 1, pods = 10) {
  const L = await lab({ car, seed, floor: false, log: false }), v = L.car, r = L.g.rng, S = 140; let resets = 0, wrecks = 0, falls = 0, impacts = 0; L.ev.on('playerReset', () => { resets++; }); L.ev.on('wreck', () => { wrecks++; }); L.ev.on('impact', () => { impacts++; });
  box(L, 0, -1, 0, S + 5, 1, S + 5, 'asphalt'); for (const [x, z, a, b] of [[S, 0, 0.3, S], [-S, 0, 0.3, S], [0, S, S, 0.3], [0, -S, S, 0.3]]) box(L, x, 6, z, a, 6, b);
  for (let i = 0; i < 9; i++) box(L, (i % 3 - 1) * 80 + 17, 4, (Math.floor(i / 3) - 1) * 80 + 20, 9, 4, 6, 'wall', 0, i * 0.7);
  for (let i = 0; i < 6; i++) box(L, r.range(-110, 110), 0.2, r.range(-110, 110), 4, 1.2, 9, 'wood', 0.24, r.range(0, 6)); for (let i = 0; i < 5; i++) box(L, r.range(-110, 110), 0.0, r.range(-110, 110), 12, 0.16, 9, 'concrete', 0, r.range(0, 6));
  L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 20, true); const ids = ['sedan', 'hatch', 'van', 'taxi', 'bus', 'mixer'], cars: Car[] = [];
  for (let i = 0; i < pods; i++) cars.push(L.vs.spawn(ids[i % 6], 'traffic', { x: r.range(-120, 120), y: 0, z: r.range(-120, 120) }, r.range(0, 6), { speed: 8 }) as Car);
  let bad = 0, maxV = 0, wreckT = 0, js = 0, phys = 0, bottom = 0, stuckLong = 0, still = 0, sunk = 0; const inp = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 };
  step(L, seconds * 60, (i) => {
    if (i % 17 === 0) { inp.steer = r.chance(0.3) ? 0 : r.range(-1, 1); inp.throttle = r.chance(0.8) ? 1 : 0; inp.brake = r.chance(0.12) ? 1 : 0; inp.drift = r.chance(0.2); inp.boost = r.chance(0.4); inp.pitch = r.chance(0.2) ? r.range(-1, 1) : 0; } Object.assign(v.input, inp); v.boost = 1;
    for (const c of cars) { if (i % 60 === 0) drive(c, { throttle: 0.5, steer: r.range(-0.4, 0.4) }); if (c.wrecked && c.body.isSleeping() && r.chance(0.01)) L.vs.place(c, { x: r.range(-120, 120), y: 0, z: r.range(-120, 120) }, r.range(0, 6), 8, true); }
    wreckT = v.wrecked ? wreckT + DT : 0; if (wreckT > 3) L.vs.place(v, { x: r.range(-20, 0), y: 0, z: r.range(-20, 0) }, r.range(0, 6), 20, true);
    if (!finite(v) || cars.some((c) => !finite(c))) bad++; for (const c of [v, ...cars]) { if (c.pos.y < -1.5 || Math.abs(c.pos.x) > S + 3 || Math.abs(c.pos.z) > S + 3) { if (c === v) falls++; else { sunk++; L.vs.place(c, { x: r.range(-120, 120), y: 0, z: r.range(-120, 120) }, 0, 8, true); } } bottom = Math.min(bottom, c.pos.y); }
    maxV = Math.max(maxV, v.speed); js += L.vs.stats.ms; phys += L.p.stats.ms; still = v.speed < 1 ? still + DT : 0; stuckLong = Math.max(stuckLong, still);
  });
  return { bad, falls, /** Pods squeezed into the ground by something heavier; in the game traffic takes them away. */ sunk, bottom, resets, wrecks, impacts, maxV, stuckLong, jsPerStep: js / (seconds * 60), physPerStep: phys / (seconds * 60) };
}
/** JS cost of one fully simulated car per step, ms. */
export async function cost(car = 'rivet', n = 8) {
  const L = await lab({ car, log: false }), v = L.car; const all: Car[] = [v]; for (let i = 1; i < n; i++) all.push(L.vs.spawn(car, 'rival', { x: i * 12, y: 0, z: 0 }, 0, { id: 1 + i, speed: 20 }) as Car);
  const run = (k: number) => { let ms = 0, best = 1e9; step(L, k, (i) => { for (const c of all) drive(c, { throttle: 1, steer: Math.sin(i * 0.03), drift: i % 200 < 20 }); ms += L.vs.stats.ms; if (i % 60 === 59) { best = Math.min(best, ms / 60); ms = 0; } }); return best / n; };   // quietest second: other programs may be hogging the machine
  run(400); return { full: run(1200) };
}
export type { Lab };
/** Rolling hills with walls, all one triangle mesh split in chunks, like the real world. Looks for hiccups: sudden speed loss, hops, falls. */
export async function hills(car = 'rivet', speed = 60, seed = 2, amp = 1, wreckIt = false) {
  const L = await lab({ car, floor: false, seed }), v = L.car, N = 40, C = 4; const hy = (x: number, z: number) => amp * (2.2 * Math.sin(z * 0.035 + seed) + 1.2 * Math.sin(x * 0.05 + z * 0.02) + 0.5 * Math.sin(z * 0.11)) - 0.06 * Math.abs(x) * amp;
  for (let c = -2; c < 14; c++) { const V: number[] = [], I: number[] = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= 10; i++) { const x = (i - 5) * C, z = -(c * N + j) * C; V.push(x, hy(x, z), z); }
    for (let j = 0; j < N; j++) for (let i = 0; i < 10; i++) { const a = j * 11 + i, b = a + 1, d = a + 11, e = d + 1; I.push(a, b, e, a, e, d); }
    const o = V.length / 3; for (let j = 0; j <= N; j++) { const z = -(c * N + j) * C; for (const x of [-20, 20]) V.push(x, hy(x, z) - 1, z, x, hy(x, z) + 6, z); } for (let j = 0; j < N; j++) for (let s = 0; s < 2; s++) { const a = o + j * 4 + s * 2, b = a + 1, d = a + 4, e = d + 1; if (s) I.push(a, e, d, a, b, e); else I.push(a, d, e, a, e, b);   // wound to face the road: Rapier's FIX_INTERNAL_EDGES makes walls one-sided
    }
    const m = L.p.world.createCollider(L.p.R.ColliderDesc.trimesh(new Float32Array(V), new Uint32Array(I), L.p.R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.8).setCollisionGroups(L.p.groups(1, 0xffff))); L.p.tag(m, { kind: 'world', surface: 'asphalt' }); }
  L.p.step(DT); L.vs.place(v, { x: 0, y: hy(0, 0), z: 0 }, 0, speed, true); v.boostMax = v.boost = 99; let last = speed, worst = 0, hop = 0, below = 0, airT = 0, off = 0; if (wreckIt) { L.vs.wreck(v, 0, 'wall', 2); L.vs.kick(v, { x: 3000, y: 14 * v.h.mass, z: 0 }); }
  step(L, 60 * 14, (i) => { const lane = Math.sin(i * 0.02) * 6, e = Math.atan2(-(lane - v.pos.x), 22), d = wrap(e - heading(v)); drive(v, { throttle: 1, steer: Math.max(-1, Math.min(1, -d * 3)), boost: speed > 60 }); worst = Math.max(worst, last - v.speed); last = v.speed; const h = v.pos.y - hy(v.pos.x, v.pos.z); hop = Math.max(hop, h); below = Math.min(below, h); if (!v.grounded) airT += DT; off = Math.max(off, Math.abs(v.pos.x)); return v.pos.z < -4 * N * 13; });
  return { worstStepLoss: worst, hop, below, airT, off, end: v.speed, z: v.pos.z, impacts: count(L, 'impact'), scrapes: count(L, 'scrape'), wrecked: v.wrecked, up: v.up.y };
}
/** Falls from the sky in every attitude onto a thin triangle floor. Nothing may go through. */
export async function drops(height = 60, n = 24) {
  const L = await lab({ floor: false }), S = 150, v = L.car; mesh(L, [-S, 0, -S, S, 0, -S, S, 0, S, -S, 0, S], [0, 2, 1, 0, 3, 2]); L.vs.autoReset = false; const cars: Car[] = [v];
  const ids = ['sedan', 'van', 'bus', 'mixer', 'hatch', 'boxtruck']; for (let i = 0; i < n; i++) cars.push(L.vs.spawn(ids[i % 6], 'traffic', { x: (i % 6) * 14 - 40, y: 0, z: Math.floor(i / 6) * 16 - 30 }, i, {}) as Car);
  cars.forEach((c, i) => { L.vs.wreck(c, 0, 'fall', 1); const a = i * 0.9, s = Math.sin(a / 2); c.body.setTranslation({ x: i ? c.pos.x : 60, y: height, z: c.pos.z }, true); c.body.setRotation({ x: s * 0.8, y: 0, z: s * 0.6, w: Math.cos(a / 2) }, true); c.body.setAngvel({ x: i % 3, y: 1, z: -i % 4 }, true); });
  let low = 0; step(L, 420, () => { for (const c of cars) low = Math.min(low, c.pos.y); }); return { low, ok: cars.every(finite), asleep: cars.filter((c) => c.body.isSleeping()).length, n: cars.length, resting: Math.max(...cars.map((c) => c.pos.y)) };
}
