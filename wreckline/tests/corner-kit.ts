/** Robots with one thumb for the corner tests: they read the sign, hold, let go, and press BOOST or DRIFT like a person who does what the sign says. Whole game, no picture. */
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { noSay, signOf } from '../src/vehicle/corner';
import { Hands as Thumbs, type HandsWay } from '../src/debug/bot';
import type { Rig } from './modes-kit';

export type Hands = 'hold' | 'letgo' | 'boost' | 'perfect' | 'drift' | 'always' | 'early' | 'late' | 'soon';
export interface Took { key: string; ok: boolean; /** Seconds from 60 m before the crossing to 60 m behind it, NaN = not cleanly. */ t: number; /** Slowest speed in it, m/s. */ apex: number; into: number; angle: number; slide: number; why: string; /** Somebody ran into the car, or it was wrecked, between the order and the exit. */ hit: boolean; /** Half the width of the new street, the radius the sign has for it and its careful speed. */ half?: number; r?: number; vc?: number }
export interface Lap { hands: Hands; id: string; took: Took[]; time: number; wrecks: number; place: number; /** Times the sign had to take its green back. */ lies: number; won: number[]; /** Driven by hand: what the two thumbs did. */ thumbs?: Thumbs; racers: number; /** At the flag: seconds by which the others were quicker, those that were. */ rel: number[] }
const SAY = noSay();
export async function lap(r: Rig, id: string, hands: Hands, o: { traffic?: number; rivals?: boolean; max?: number; jitter?: () => number; /** Every step of the race. */ watch?: () => void; /** "Automatic driving" off: a person with two thumbs (src/debug/bot.ts) instead of `hands`. */ by?: HandsWay; /** Steering help, for that. */ help?: boolean; /** Form of the others. */ form?: number } = {}): Promise<Lap> {
  const v = r.modes.view, P = () => r.g.vehicles.player as Car, I = r.input.drive, out: Lap = { hands, id, took: [], time: NaN, wrecks: 0, place: 0, lies: 0, won: [], racers: 1, rel: [] };
  await r.thumb(!o.by); r.input.override = null; if (o.by) { Object.assign(r.g.settings.v, { steerHelp: o.help !== false, autoDrive: false }); out.thumbs = new Thumbs(r.g, o.by); } if (o.form !== undefined) r.g.save.d.form = o.form; let tap = 0, let_ = '', cur: any = null, pressed = 0, seen = 0, dead = 0, armedKey = '';
  const say = (e: any) => { if (typeof e?.won === 'number') out.won.push(e.won); }; const unsay = r.g.events.on('perfectDrift', say) as unknown as (() => void) | undefined;
  r.drive((dt) => {
    if (out.thumbs) { out.thumbs.step(dt); return; } const p = P(), T = v.turn as any, key = T ? `${Math.round(T.x / 8)},${Math.round(T.z / 8)}` : ''; Object.assign(I, { steer: 0, throttle: 1, brake: 0, drift: false, boost: hands === 'boost' && v.phase === 'play', pitch: 0 });
    if (v.phase !== 'play') { I.drift = v.phase === 'countdown'; return; } if (p.wrecked) { if (++dead > 40) { dead = 0; r.input.press('reset'); } return; } dead = 0;
    if (v.compass || v.around) { const h = v.aim ? wrapPi(headingOf(v.aim.x - p.pos.x, v.aim.z - p.pos.z) - headingOf(p.fwd.x, p.fwd.z)) : 0; I.steer = Math.max(-1, Math.min(1, -h * 2)); if (++seen > 240) { seen = 0; r.input.press('reset'); } return; } seen = 0;
    if (!T) { I.drift = hands === 'always' && v.timeUsed > 0.4; return; } const s = signOf(p.corner, T, p.speed, p.help > 0, SAY); if (s.lost && let_ === key) { let_ = ''; pressed = 0; out.lies++; } /* HOLD AGAIN, says the sign, and they do */
    if (key !== armedKey) { armedKey = key; let_ = ''; pressed = 0; }
    // the thumb goes over a fifth of a second after the sign turned yellow, and off again as soon as it is green
    if (s.got && hands !== 'hold') let_ = key; if (s.armed || s.got || (hands === 'soon' && T.dist < 300)) { if (++pressed > 12 && let_ !== key) I.steer = -Math.sign(T.angle); }
    I.drift = (hands === 'drift' && (s.armed || s.got)) || (hands === 'always' && v.timeUsed > 0.4); const C = p.corner as any, late = o.jitter?.() ?? 0;
    if (s.got && (hands === 'perfect' || hands === 'early' || hands === 'late')) { const left = s.turning ? -1 : s.ring < 0 && C.slide === 0 ? 9 : C.tau; if (tap === 0 && C.slide === 0 && C.caught === 0 && (hands === 'perfect' ? left < 0.5 + late && left > 0 : hands === 'early' ? left < 1.4 && left > 0.8 : left < -0.05)) tap = 10; } if (tap > 0) { tap--; I.drift = true; }
  });
  r.start('race', id); r.until(() => v.phase === 'play', 14); r.g.traffic.density = o.traffic ?? 0; if (!o.rivals) { r.g.rivals.clear(); if (!o.traffic) for (const q of [...r.g.vehicles.list]) if (q.kind === 'traffic') r.g.vehicles.despawn(q); } let was = false, t = 0, done = '';
  r.until(() => {
    const p = P(), T = v.turn as any; t += 1 / 60; o.watch?.(); if (p.wrecked && !was) out.wrecks++; was = p.wrecked;
    if (T && !cur && T.dist < 60 && T.x !== undefined) { const key = `${Math.round(T.x / 8)},${Math.round(T.z / 8)},${Math.sign(T.angle)}`; if (key !== done) cur = { key, x: T.x, z: T.z, to: T.to, base: T.to - T.angle, half: T.half, r: T.r ?? 0, vc: T.vc ?? 0, angle: T.angle, t0: NaN, t, apex: 99, into: p.speed, slide: 0, hit: false, low: 99 }; }
    if (cur) {
      const dx = p.pos.x - cur.x, dz = p.pos.z - cur.z, back = dx * Math.sin(cur.base) + dz * Math.cos(cur.base), on = -dx * Math.sin(cur.to) - dz * Math.cos(cur.to), side = Math.abs(dx * Math.cos(cur.to) - dz * Math.sin(cur.to)), h = wrapPi(headingOf(p.vel.x, p.vel.z) - cur.to), d = Math.hypot(dx, dz);
      if (Number.isNaN(cur.t0) && back < 60) cur.t0 = t; if (d < 35) { cur.apex = Math.min(cur.apex, p.speed); if (p.drifting) cur.slide = Math.max(cur.slide, Math.abs(p.driftAngle)); }
      const end = (ok: boolean, why: string) => { out.took.push({ key: cur.key, ok, t: ok && why === 'in' ? t - cur.t0 : NaN, apex: cur.apex, into: cur.into, angle: cur.angle, slide: cur.slide, why: why + (cur.low < 99 ? ` in lane ${cur.low.toFixed(0)}/${cur.half}` : ''), hit: cur.hit, half: cur.half, r: cur.r, vc: cur.vc }); done = cur.key; cur = null; };
      if (p.stun > 0.12 || p.wrecked) cur.hit = true; if (on > 24 && on < 60) cur.low = Math.min(cur.low, side); if (d > 130) { cur = null; return false; } /* put somewhere else */
      if (on > 24 && side < cur.half + 3 && Math.abs(h) < 0.6) cur.in = true; // in the new street, along it: that is a corner taken, whatever happens after it
      if (cur.r > 40) { if (v.compass || v.around) cur.lost = true; if (p.wrecked) end(!cur.lost, 'wreck'); else if (back < -20 || d > 90 && t - cur.t > 1.5) end(!cur.lost, 'long'); return v.phase !== 'play'; } // a long bend of the road: taken when the car is still on its way behind it
      if (p.wrecked) end(!!cur.in, 'wreck'); else if (on > 60 && cur.in) end(true, side < 25 ? 'in' : 'far'); else if (cur.in && T && Math.hypot(T.x - cur.x, T.z - cur.z) > 25 && T.dist < 25) end(true, 'next'); else if (d > 95 || t - cur.t > 9) end(!!cur.in, `out ${on.toFixed(0)} ${side.toFixed(0)}`);
    }
    return v.phase !== 'play' || !!r.modes.raceRules.me.e.finished;
  }, o.max ?? 150); out.time = t; if (t > (o.max ?? 150) - 1) { const p = P(), C = p.corner; console.log('    never home:', hands, id, JSON.stringify({ x: p.pos.x | 0, z: p.pos.z | 0, v: p.speed | 0, T: v.turn && { d: v.turn.dist | 0, a: v.turn.angle.toFixed(1) }, needle: v.compass, around: v.around, on: C.on, wait: C.wait, booked: C.booked, held: C.held, spent: C.spent, order: C.order, in: { ...p.input } })); } out.place = v.place ?? 0; { const Q = (r.modes.raceRules as unknown as { racers: { you: boolean; done: boolean; e: { time: number } }[] }).racers, me = Q.find((q) => q.you)?.e.time ?? 0; out.racers = Q.length; out.rel = Q.filter((q) => !q.you && q.done).map((q) => Math.round((me || t) - q.e.time)).sort((a, b) => b - a); } unsay?.(); r.menu(); r.secs(0.2); return out;
}
export const share = (L: Lap[]): number => { const a = L.flatMap((l) => l.took); return a.filter((q) => q.ok).length / Math.max(1, a.length); };
/** ... of the corners in which nobody ran into the car. */ export const clean = (L: Lap[]): number => { const a = L.flatMap((l) => l.took).filter((q) => !q.hit); return a.filter((q) => q.ok).length / Math.max(1, a.length); };
export const mean = (a: number[]): number => { const b = a.filter(Number.isFinite); return b.reduce((s, x) => s + x, 0) / Math.max(1, b.length); };
/** One line for the log. */
export const line = (h: string, L: Lap[]): string => { const a = L.flatMap((l) => l.took); return `${h.padEnd(8)} corners ${a.length} taken ${(share(L) * 100).toFixed(1)} %, not hit ${(clean(L) * 100).toFixed(1)} % of ${a.filter((q) => !q.hit).length}  s/corner ${mean(a.map((q) => q.t)).toFixed(2)}  apex ${mean(a.filter((q) => q.ok).map((q) => q.apex)).toFixed(1)} m/s  slide ${mean(a.filter((q) => q.ok).map((q) => q.slide)).toFixed(2)}  race ${L.map((l) => l.time.toFixed(1)).join(' ')}  wrecks ${L.reduce((s, l) => s + l.wrecks, 0)}  taken back ${L.reduce((s, l) => s + l.lies, 0)}  said ${L.flatMap((l) => l.won).length} x ${mean(L.flatMap((l) => l.won)).toFixed(2)} s`; };
