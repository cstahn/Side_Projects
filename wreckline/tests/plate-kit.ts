/**
 * THE PLATE DRIVER: somebody who knows nothing but the banner (the real one, src/ui/hud/arrow.ts, on a pretend page). GAS is held; EASE OFF = the thumb leaves it, BRAKE = the thumb is on that, LEFT NOW = the other thumb goes over and stays
 * there until the car points down the new street, all of it `react` seconds late. (In free roam, where nothing helps, the hand steers for the middle of the new street.) In between it follows the road it sees. `red` false = it only lets go of GAS and never brakes, so that the promise of the yellow plate can be measured.
 */
import { vi } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { BrakePedal } from '../src/core/pedals';
import { headingOf, wrapPi } from '../src/core/math';
import { navOf } from '../src/rivals/nav';
import { turnSpeed, type Fit } from '../src/vehicle/corner';
import type { Rig } from './modes-kit';

/** Just enough of a page for a plate with a canvas. */
export function page(): void {
  const x2d = new Proxy({}, { get: () => () => {}, set: () => true });
  class El { cls = new Set<string>(); style = { setProperty() {} }; dataset = {}; textContent = ''; className = ''; content: any; width = 0; height = 0; tagName = 'DIV'; set innerHTML(_: string) { this.content = { firstElementChild: new El() }; } append() {} setAttribute() {} getContext() { return x2d; }
    classList = { add: (...c: string[]) => c.forEach((x) => this.cls.add(x)), remove: (...c: string[]) => c.forEach((x) => this.cls.delete(x)), contains: (c: string) => this.cls.has(c), toggle: (c: string, v?: boolean) => { const q = v ?? !this.cls.has(c); if (q) this.cls.add(c); else this.cls.delete(c); return q; } }; }
  vi.stubGlobal('document', { createElement: () => new El(), createElementNS: () => new El(), createTextNode: () => ({ nodeValue: '' }) }); vi.stubGlobal('window', { devicePixelRatio: 1 });
}
export interface Seen { fit: Fit; now: boolean; side: number; word: string; dark: boolean }
/** One corner, from NOW on. */ export interface Turn { at: string; angle: number; r: number; half: number; /** Colour, speed, what it can take, metres left, at NOW. */ fit: Fit; v: number; can: number; dist: number; /** Seconds from the car's NOW distance to the word on the plate. */ late: number; /** Metres the middle of the car was beyond the edge of the new street, from 20 m behind the crossing on (the crossing itself is wide open), or where a long bend ends. -99 = the next corner came first. */ out: number; /** Hardest wall, m/s. */ hit: number; /** Slowest, m/s. */ low: number; lost: boolean; /** Colours from 200 m before it on. */ told: Fit[]; /** The plate got worse in the corner, or it stayed red below 9 m/s. */ worse: boolean; nag: boolean; follow: number }
export interface Drive { time: number; turns: Turn[]; resets: number; done: boolean; /** Colour changes that took back the one before within a second. */ flick: number; stops: number }
export interface PlateWay { react: number; red?: boolean; ring?: boolean; max?: number; flat?: boolean; /** The end. */ over(): boolean; gate?: () => boolean }
const off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
export async function plateDrive(r: Rig, o: PlateWay): Promise<Drive> {
  page(); const { Arrow, nowAt, gateOf } = (await import('../src/ui/hud/arrow')) as any, A = new Arrow(); A.resize(52); const g = r.g, v = r.modes.view as any, P = () => g.vehicles.player as Car, I = r.input.drive, foot = new BrakePedal(), root = (A.root as unknown as { cls: Set<string> }).cls;
  const W: any = { to: { x: 0, y: 0, z: 0 }, look: 'next' }, out: Drive = { time: 0, turns: [], resets: 0, done: false, flick: 0, stops: 0 }, Q: any[] = [], wait = Math.round(o.react * 60); let turn: { to: number; side: number; x: number; z: number; half: number; t: number } | null = null, thumb = 0, feel = 38, cur: Turn | null = null, curT = 0, cx = 0, cz = 0, cto = 0, cfar = 20, was: Fit = 'far', since = 9, before: Fit = 'far', hit = 0, lost = 0, still = 0, back = 0, wrecked = 0, told: Fit[] = [], toldAt = '', gone = '', nowT = -1;
  const offI = g.events.on('impact', (e: any) => { if (e.a === P() && !e.b && Math.abs(e.normal.y) < 0.6) hit = Math.max(hit, e.speed); }) as unknown as () => void;
  const plate = (dt: number): Seen => {
    const M = (g.gfx.camera.matrixWorld as any).elements, p = P(); M[8] = -p.fwd.x; M[10] = -p.fwd.z; const R = v.race; const c = R?.checkpoints.find((q: any) => q.state === 'next'), to = c?.pos ?? v.next; if (!to || p.wrecked) { A.hide(); return { fit: 'far', now: false, side: 0, word: '', dark: true }; }
    W.to = to; W.look = R && R.left <= 1 ? 'finish' : 'next'; W.name = 'Next'; W.id = R ? R.left : 5000; W.aim = v.aim ?? to; W.left = v.left; W.turn = v.turn; W.turn2 = v.turn2; W.wrong = !!R?.wrongWay; W.around = v.around; W.needle = !!v.compass; W.self = false; W.ring = !!o.ring && !!R; A.update(g, dt, W);
    return { fit: root.has('slow') ? 'brake' : root.has('ease') ? 'ease' : root.has('got') ? 'fits' : 'far', now: root.has('beat'), side: (A as any).side, word: (A as any).word.value, dark: root.has('far') };
  };
  r.drive((dt) => {
    Object.assign(I, off); const p = P(); if (v.phase === 'countdown' || v.phase === 'intro') { I.throttle = v.countdown < 1.47 ? 1 : 0; return; } if (v.phase !== 'play') return; if (p.wrecked) { if ((wrecked += dt) > 0.7) { wrecked = 0; r.input.press('reset'); out.resets++; } Q.length = 0; turn = null; return; }
    const S0 = plate(dt), T = !v.compass && !v.around ? v.turn : null, h = headingOf(p.vel.x, p.vel.z); note(S0, T, p, dt); Q.push({ ...S0, T: T && { ...T }, h, sp: p.speed, road: v.road ? { ...v.road } : null }); const S = Q.length > wait ? Q.shift()! : Q[0]; let gas = true, brake = false, steer = 0;
    if (!o.flat) { if (S.fit === 'ease') gas = false; else if (S.fit === 'brake') { gas = false; brake = o.red !== false; } }
    const sweep = !!S.T && ((S.T.r ?? 0) > 30 || Math.abs(S.T.angle) > 1.9); /* a long bend and a hairpin: along the road, as the eyes see it */ if (S.now && S.T && !turn && !sweep) turn = { to: S.T.to, side: Math.sign(S.T.angle), x: S.T.x, z: S.T.z, half: S.T.half ?? 8, t: 0 };
    if (Math.abs(thumb) > 0.4 && p.speed > 12 && !p.drifting) feel += (Math.max(14, Math.min(60, (Math.abs(p.yawRate) * p.speed) / Math.abs(thumb))) - feel) * 0.02;
    if (turn) { // round, so that the arc ends in the new street: towards a point in it as far behind the crossing as the car is before it. The hand knows how the car answers, as in src/debug/bot.ts
      turn.t += dt; const c = turn, rest = wrapPi(c.to - S.h) * c.side, dx = c.x - p.pos.x, dz = c.z - p.pos.z, l = Math.max(2.5 * c.half, Math.hypot(dx, dz)), px = dx - Math.sin(c.to) * l, pz = dz - Math.cos(c.to) * l, a = wrapPi(headingOf(px, pz) - S.h), bow = (2 * Math.sin(Math.max(-1.5, Math.min(1.5, a)))) / Math.max(8, Math.hypot(px, pz)); steer = Math.max(-1, Math.min(1, (-bow * S.sp * S.sp) / Math.min(feel, 2.2 * S.sp))); if (steer * c.side > 0.2) steer = 0; if (v.race) steer = -c.side * (rest > 0.5 ? 0.95 : rest * 1.9); /* with the steering help of the races on, people hold the thumb over until the car points down the street */ if (rest < 0.3 || c.t > 3.5) turn = null; }
    else if (v.aim && (v.compass || v.around)) { const e = wrapPi(headingOf(v.aim.x - p.pos.x, v.aim.z - p.pos.z) - headingOf(p.fwd.x, p.fwd.z)); steer = Math.max(-1, Math.min(1, -e * 1.6)); if (Math.abs(e) > 1.2) { gas = p.speed < 9; brake = p.speed > 13; } }
    else if (S.road) { const R = sweep ? v.road ?? S.road : S.road, e = wrapPi(R.h - (sweep ? h : S.h)); steer = Math.max(sweep ? -1 : -0.6, Math.min(sweep ? 1 : 0.6, -e * (sweep ? 2.6 : 1.5) - R.side * 0.035)); } // round a long bend of the road people steer by what they see coming, not by the word
    lost = v.lost || v.compass ? lost + dt : 0; if (lost > 2.5) { lost = 0; r.input.press('reset'); out.resets++; Q.length = 0; turn = null; }
    still = p.speed < 2 && !brake ? still + dt : 0; if (still > 1.3) { back = 1.2; still = 0; if (++out.stops > 0 && out.stops % 4 === 0) { r.input.press('reset'); out.resets++; } } if (back > 0) { back -= dt; gas = false; brake = true; steer = -steer; }
    thumb += Math.max(-0.14, Math.min(0.14, steer - thumb)); Object.assign(I, { steer: thumb, throttle: gas ? 1 : 0, brake: foot.step(brake, dt) });
  });
  /** Metres beyond the edge of the nearest road there is, two metres of shoulder included: the way is often one half of a wide street. */ function beside(q: any): number { const n = g.world.nearestLane(q, 30) as any; return n ? n.dist - n.lane.width / 2 - 2 : 30; }
  function note(S: Seen, T: any, p: Car, dt: number): void {
    const key = T ? `${Math.round(T.x / 8)},${Math.round(T.z / 8)}` : ''; if (key !== toldAt) { was = before = S.fit; since = 9; } if (S.fit !== was) { if (S.fit === before && since < 1) out.flick++; before = was; was = S.fit; since = 0; } else since += dt; if (key !== toldAt) { toldAt = key; told = []; nowT = -1; } if (T && T.dist < 200 && told.at(-1) !== S.fit) told.push(S.fit);
    if (T && nowT < 0 && T.dist < nowAt(p.speed, T.half, gateOf(T, p.pos), !v.race)) nowT = out.time;
    if (key !== gone) gone = ''; if (S.now && T && key !== gone && (!cur || cur.at !== key)) { if (cur) end(); if (Math.abs(T.angle) > 0.75) { cur = { at: key, angle: T.angle, r: T.r ?? 0, half: T.half ?? 0, fit: S.fit, v: p.speed, can: turnSpeed(T, p), dist: T.dist, late: out.time - nowT, out: -99, hit: 0, low: 99, lost: false, told: [...told], worse: false, nag: false, follow: 0 }; curT = 0; cx = T.x; cz = T.z; cto = T.to; cfar = Math.max(20, (T.r ?? 0) * Math.tan(Math.min(2.6, Math.abs(T.angle)) / 2) + 5); hit = 0; } }
    if (cur) { curT += dt; const d = Math.hypot(p.pos.x - cx, p.pos.z - cz); cur.hit = Math.max(cur.hit, hit); hit = 0; if (v.compass || v.lost) cur.lost = true; const dx = p.pos.x - cx, dz = p.pos.z - cz, on = -dx * Math.sin(cto) - dz * Math.cos(cto), side = Math.abs(dx * Math.cos(cto) - dz * Math.sin(cto)); if (on > cfar && on < cfar + 25) cur.out = Math.max(cur.out, Math.min(v.road ? Math.abs(v.road.side) - v.road.half /* the street may bend as well */ : side - cur.half, beside(p.pos))); if (d < 45) cur.low = Math.min(cur.low, p.speed); if (S.now && S.fit === 'brake' && p.speed < 9) cur.nag = true;
      if (curT > 7 || on > cfar + 25 || (curT > 1.5 && d > 60 + cfar)) end(); }
  }
  function end(): void { if (cur) { out.turns.push(cur); gone = cur.at; } cur = null; }
  let begun = -1; r.until(() => { if (v.phase === 'play' && begun < 0) begun = 0; if (begun >= 0) out.time += 1 / 60; out.done = o.over(); return out.done; }, o.max ?? 200); end(); offI?.(); r.drive(null); return out;
}
/** Whole race, empty streets. */
export async function plateRace(r: Rig, id: string, o: Partial<PlateWay> & { react: number }): Promise<Drive> {
  await r.thumb(false); Object.assign(r.g.settings.v, { steerHelp: true, autoDrive: false }); r.input.override = null; r.start('race', id); r.g.traffic.density = 0; r.g.rivals.clear(); (r.rivals as any).visitors = 0; for (const q of [...r.g.vehicles.list]) if (q.kind === 'traffic') r.g.vehicles.despawn(q);
  const d = await plateDrive(r, { ...o, over: () => r.modes.view.phase !== 'play' && r.modes.view.phase !== 'countdown' && r.modes.view.phase !== 'intro' || !!r.modes.raceRules.me.e.finished }); r.menu(); r.secs(0.2); return d;
}
/** A way through town in free roam: from one crossing to another one far away, by the banner alone. `seed` picks them. */
export async function plateTown(r: Rig, seed: number, o: Partial<PlateWay> & { react: number }): Promise<Drive & { from: string; to: string }> {
  await r.thumb(false); Object.assign(r.g.settings.v, { steerHelp: true, autoDrive: false }); r.input.override = null; r.start('roam', 'free'); const g = r.g, nav = navOf(g.world as never)!, p = g.vehicles.player, quiet = () => { g.traffic.density = 0; g.rivals.clear(); (r.rivals as any).visitors = 0; for (const q of [...g.vehicles.list]) if (q.kind === 'traffic') g.vehicles.despawn(q); }; quiet(); (g.tasks as any).wait = 1e9; r.secs(0.3);
  const E = nav.edges.filter((e) => !e.cut && e.len > 80 && nav.open(e.id)), pick = (k: number) => E[(k * 7919 + 13) % E.length], P = { x: 0, y: 0, z: 0 }, G = { x: 0, y: 0, z: 0 }; let a = pick(seed), b = a; for (let k = 1; k < 400; k++) { b = pick(seed * 31 + k); nav.pointAt(b, b.len / 2, G); nav.pointAt(a, 10, P); const l = Math.hypot(G.x - P.x, G.z - P.z); if (l > 550 && l < 900 && Math.abs(G.y - P.y) < 12) break; }
  const h = nav.headingAt(a, 10); g.vehicles.place(p, { x: P.x + Math.cos(h) * 2, y: P.y + 0.3, z: P.z - Math.sin(h) * 2 }, h, 15, true); r.modes.setGoal({ kind: 'place', id: 'plate' + seed, name: 'There', pos: { ...G } } as never); r.frame(3);
  const d = await plateDrive(r, { ...o, max: o.max ?? 120, over: () => !r.modes.goal || Math.hypot(p.pos.x - G.x, p.pos.z - G.z) < 40 }); r.modes.setGoal(null); r.menu(); r.secs(0.2); return { ...d, from: a.name, to: b.name };
}
export const sum = (L: Turn[]) => { const n = Math.max(1, L.length), k = (f: (t: Turn) => boolean) => Math.round((L.filter(f).length / n) * 100); return `${L.length} sharp: at NOW green ${k((t) => t.fit === 'fits')} yellow ${k((t) => t.fit === 'ease')} red ${k((t) => t.fit === 'brake')} dark ${k((t) => t.fit === 'far')} %, NOW later than its place ${k((t) => t.late > 0.1)} %, off the road ${k((t) => t.out > 1)} % (over 2.5 m ${k((t) => t.out > 2.5)}), wall ${k((t) => t.hit > 6)} %, lost ${k((t) => t.lost)} %, stopped ${k((t) => t.low < 3)} %, red below 20 mph ${k((t) => t.nag)} %, over the speed ${(L.reduce((s, t) => s + t.v - t.can, 0) / n).toFixed(1)} m/s`; };
