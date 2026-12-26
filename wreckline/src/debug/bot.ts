import type { Game, InputAction } from '../core/contracts';
import type { DriveInput, GameSystem, Lane, Vehicle } from '../core/types';
import { clamp, dist, headingOf, wrapPi } from '../core/math';
import { TAP } from '../core/pedals';
import { Fitting, fitOf, type Fit } from '../vehicle/corner';
import { Chauffeur } from '../rivals/chauffeur';
import { REV } from '../modes/nitro';
import type { Entry, OpenRace } from '../rivals/open';

export type BotStyle = 'racer' | 'wrecker' | 'casual' | 'chaos' | 'hands';
export interface HandsWay {
  /** Steps until what is on the screen reaches the thumb: 12 = a fifth of a second. */ react?: number; /** Seconds a corner is turned into too late (+) or too early on average, and how much that varies. */ late?: number; sig?: number;
  /** Never lets go of GAS. */ flat?: boolean; /** Uses BRAKE when the sign says so, and turbo on straights. */ brake?: boolean; turbo?: boolean; /** DRIFT in sharp corners. */ drift?: boolean; /** Steers round cars. */ dodge?: boolean; /** Trusts itself with so much more speed than the sign says, 1 = what it says. */ nerve?: number; seed?: number;
}
/**
 * A PERSON WITH TWO THUMBS, for "Automatic driving" off. Sees the picture a fifth of a second late, lets go of GAS when the sign says EASE OFF, presses BRAKE when it says so, moves the thumb over when it says NOW, with an error in
 * time, keeps to the road by looking a little ahead, and taps GAS twice for turbo. It touches nothing but the touch layer of core/input.ts, with time stamps like a finger, so the pedals of core/pedals.ts are driven as well.
 */
export class Hands {
  readonly n = { secs: 0, lifts: 0, off: 0, brakes: 0, brakeT: 0, turbos: 0, turboT: 0, corners: 0, metres: 0, top: 0, resets: 0 }; /** 0 up, 1 gas, 2 brake: for tests that look at what it wanted. */ readonly out = { gas: false, brake: false, steer: 0, drift: false };
  private o: Required<HandsWay>; private Q: { T: { dist: number; angle: number; to: number; x: number; z: number; vc: number; r?: number } | null; h: number; sp: number; road: { e: number; side: number; half: number } | null; fit: Fit; dodge: number }[] = []; private fits = new Fitting(); private key = ''; private err = 0; private turn: { to: number; side: number; a: number; t: number; x: number; z: number } | null = null; /** Sideways pull at full lock, m/s2: what the thumb has learned about this car. */ private feel = 36; private hand = 1;
  private thumb = 0; private ms = 1e6; private rnd: number; private taps = 0; private tapT = 0; private wasGas = false; private wasBrake = false; private wasDrift = false; private stuck = 0; private lost = 0; private astray = 0; private back = 0; private P = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 } }; private at = { x: 0, y: 0, z: 0 }; private revAt = 1.5;
  constructor(private g: Game, o: HandsWay = {}) { this.o = { react: 12, late: 0, sig: 0.1, flat: false, brake: true, turbo: false, drift: false, dodge: true, nerve: 1, seed: 11, ...o }; this.rnd = this.o.seed; }
  private r(): number { this.rnd = (this.rnd * 48271) % 2147483647; return this.rnd / 2147483647; }
  /** About a bell curve, 1 = one sigma. */ private bell(): number { return (this.r() + this.r() + this.r() - 1.5) * 2; }
  /** What the eyes see of the road a little ahead: how much it points away from the car, metres beside its middle. */
  private look(v: Vehicle, h: number): { e: number; side: number; half: number } | null {
    const way = this.g.modes.view.road; if (way) return { e: wrapPi(way.h - h), side: way.side, half: way.half }; /* the way of the sign: a river bed has no lanes */
    const w = this.g.world, A = this.at, t = 0.45; A.x = v.pos.x + v.vel.x * t; A.y = v.pos.y; A.z = v.pos.z + v.vel.z * t; const n = w.nearestLane(A, 14); if (!n) return null; w.laneAt(n.lane, n.s, this.P); const d = this.P.dir, k = d.x * v.fwd.x + d.z * v.fwd.z < 0 ? -1 : 1, R = this.g.modes.view.road;
    const off = ((A.x - this.P.pos.x) * d.z - (A.z - this.P.pos.z) * d.x) * k; return { e: wrapPi(headingOf(d.x * k, d.z * k) - h), side: R ? R.side : -off, half: R ? R.half : 3 };
  }
  /** Metres to go sideways, + = right, to get past the car in front. */
  private round(v: Vehicle): number {
    let best = 1e9, side = 0; for (const o of this.g.vehicles.list) { if (o === v || Math.abs(o.pos.y - v.pos.y) > 3) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, a = dx * v.fwd.x + dz * v.fwd.z; if (a < 3 || a > 12 + v.speed * 1.3) continue; const close = v.speed - (o.vel.x * v.fwd.x + o.vel.z * v.fwd.z), t = a / Math.max(4, close); if (close < 3 || t > 1.6) continue;
      const l = dx * v.right.x + dz * v.right.z + (o.vel.x * v.right.x + o.vel.z * v.right.z) * t; if (Math.abs(l) > 2.7 || t > best) continue; best = t; side = l > 0 ? l - 3.4 : l + 3.4; } return side;
  }
  step(dt: number): void {
    const g = this.g, I = g.input, v = g.vehicles.player, V = g.modes.view, N = this.n, O = this.o; this.ms += dt * 1000; let gas = true, brake = false, drift = false, steer = 0;
    if (V.phase === 'intro' || V.phase === 'countdown') { const left = V.phase === 'countdown' ? V.countdown : 9; if (left > 2.9) this.revAt = 1.47 + this.bell() * 0.08; this.act(dt, left < this.revAt, false, false, 0, false); this.Q.length = 0; this.turn = null; return; }
    if (v.wrecked) { this.lost += dt; if (this.lost > 0.7 && V.mode !== 'pileup') { this.lost = 0; I.press('reset'); N.resets++; } this.act(dt, true, false, false, 0, false); this.Q.length = 0; this.turn = null; return; }
    if (Math.abs(this.thumb) > 0.4 && v.speed > 12 && !v.drifting) this.feel += (clamp(Math.abs((v as { yawRate?: number }).yawRate ?? 1) * v.speed / Math.abs(this.thumb), 14, 60) - this.feel) * 0.02; N.secs += dt; N.metres += v.speed * dt; N.top = Math.max(N.top, v.speed); if (v.boosting) N.turboT += dt; const h = headingOf(v.vel.x, v.vel.z), T0 = (!V.compass && !V.around ? V.turn : null) as { dist: number; angle: number; to: number; x: number; z: number; vc: number; r?: number } | null; const sees = T0 && { ...T0, vc: T0.vc * O.nerve };
    this.Q.push({ T: sees, h, sp: v.speed, road: v.speed > 5 ? this.look(v, h) : null, fit: this.fits.step(dt, sees, v, (V.turn2 ?? null) as typeof sees, !!sees && sees.dist < 3), dodge: O.dodge ? this.round(v) : 0 }); const S = this.Q.length > O.react ? this.Q.shift()! : this.Q[0], t = S.T, sp = S.sp;
    const key = t ? `${Math.round(t.x / 8)},${Math.round(t.z / 8)}` : ''; if (key !== this.key) { this.key = key; this.err = O.late + this.bell() * O.sig; if (t && Math.abs(t.angle) > 0.75) N.corners++; }
    // the feet: what the sign says
    if (!O.flat && !this.turn) { if (S.fit === 'ease') gas = false; else if (S.fit === 'brake') { gas = false; brake = O.brake; } }
    // the wheel: over at NOW, back when the car points down the new street
    if (t && this.turn && this.turn.t > 0.5 && Math.hypot(t.x - this.turn.x, t.z - this.turn.z) > 22) this.turn = null; /* the sign has the next one: eyes on that */ const sweep = !!t && (t.r ?? 0) > 40; /* a long bend is no turn: along the road, as the eyes see it */
    if (t && !this.turn && !sweep && Math.abs(t.angle) > 0.6 && t.dist < 5 + sp * (0.45 - this.err)) this.turn = { to: t.to, side: Math.sign(t.angle), a: Math.abs(t.angle), t: 0, x: t.x, z: t.z }; if (!this.turn) this.hand = 1 + this.bell() * 0.12;
    if (this.turn) { const c = this.turn; c.t += dt; const rest = wrapPi(c.to - S.h) * c.side; { // round, so that the arc ends in the new street: towards a point in it as far behind the crossing as the car is before it, and the thumb knows how the car answers
        const dx = c.x - v.pos.x, dz = c.z - v.pos.z, d = Math.max(20, Math.hypot(dx, dz)), px = dx - Math.sin(c.to) * d, pz = dz - Math.cos(c.to) * d, a = wrapPi(headingOf(px, pz) - S.h), bow = (2 * Math.sin(clamp(a, -1.5, 1.5))) / Math.max(8, Math.hypot(px, pz)); steer = clamp((-bow * sp * sp * this.hand) / Math.min(this.feel, 2.2 * sp), -1, 1); if (steer * c.side > 0.2) steer = 0; } drift = O.drift && c.a > 0.9 && rest > 0.5; if (!O.flat && t && S.fit !== 'fits' && rest > 0.6 && fitOf({ ...t, dist: 0 }, { ...v, speed: sp } as Vehicle) !== 'fits') { gas = false; brake = O.brake && S.fit === 'brake'; } if (rest < 0.3 + this.err * 0.3 || c.t > 3.2) this.turn = null; }
    else if (V.aim && (V.compass || V.around)) { const e = wrapPi(headingOf(V.aim.x - v.pos.x, V.aim.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)); steer = clamp(-e * 1.6, -1, 1); if (Math.abs(e) > 1.2) { gas = v.speed < 9; brake = O.brake && v.speed > 13; } }
    else if (S.road) { const R = S.road, over = Math.abs(R.side) > R.half - 3 ? R.side - Math.sign(R.side) * (R.half - 3) : 0, side = S.dodge || -over, want = R.e - side * (S.dodge ? 0.045 : 0.05) * (30 / Math.max(20, sp)); steer = Math.abs(want) > (this.thumb ? 0.03 : 0.07) ? clamp((-want * 1.9 * sp) / this.feel, sweep ? -1 : -0.8, sweep ? 1 : 0.8) : 0; }
    // RESET is lit: two seconds of looking for the road again, then they press it
    this.astray = V.lost ? this.astray + dt : 0; if (this.astray > 2) { this.astray = 0; I.press('reset'); N.resets++; }
    // against something: a moment of BRAKE is reverse
    this.stuck = v.speed < 2 && !brake ? this.stuck + dt : 0; if (this.stuck > 1.3) { this.back = 1.2; this.stuck = 0; this.lost++; if (this.lost > 3) { this.lost = 0; I.press('reset'); N.resets++; } } if (v.speed > 15) this.lost = 0; if (this.back > 0) { this.back -= dt; gas = false; brake = true; steer = -steer; }
    const free = !t || S.fit === 'far' && t.dist > sp * 2.6; this.act(dt, gas, brake, drift, steer, O.turbo && free && !this.turn && v.boost > (v.boosting ? 0.02 : 0.3) && v.speed > 18);
  }
  /** The fingers. */
  private act(dt: number, gas: boolean, brake: boolean, drift: boolean, steer: number, turbo: boolean): void {
    const I = this.g.input, N = this.n; this.thumb += clamp(steer - this.thumb, -9 * dt, 9 * dt); if (Math.abs(this.thumb) < 0.03 && !steer) this.thumb = 0; I.touchSteer(this.thumb);
    if (brake !== this.wasBrake) { I.touchHold('brake', brake); this.wasBrake = brake; if (brake) N.brakes++; } if (brake) { gas = false; N.brakeT += dt; } if (drift !== this.wasDrift) { I.touchHold('drift', drift); this.wasDrift = drift; }
    // turbo: up, a short press, up, down and stay. 0 = no, then the four parts of it, 5 = burning
    if (gas && turbo && this.taps === 0) { this.taps = 1; this.tapT = 0; } if (this.taps) { this.tapT += dt; if (!gas || (this.taps === 5 && !turbo && this.tapT > 0.3)) this.taps = 0; else if (this.taps < 5) { const parts = [0.09, TAP.press * 0.5, TAP.gap * 0.4, 0.02]; if (this.tapT > parts[this.taps - 1]) { this.taps++; this.tapT = 0; if (this.taps === 5) N.turbos++; } gas = this.taps === 2 || this.taps >= 4; } if (this.taps === 5 && I.pedal === 'gas') this.taps = 6; if (this.taps === 6 && this.tapT > 2) this.taps = 0; }
    if (gas !== this.wasGas) { I.touchGas(gas, this.ms); this.wasGas = gas; if (!gas && !this.taps) N.lifts++; } if (!gas) N.off += dt; Object.assign(this.out, { gas, brake, steer: this.thumb, drift });
  }
  /** Fingers off the glass. */ rest(): void { const I = this.g.input; I.touchSteer(0); if (this.wasBrake) I.touchHold('brake', false); if (this.wasDrift) I.touchHold('drift', false); if (this.wasGas) I.touchGas(false, this.ms + 1e4); this.wasBrake = this.wasDrift = this.wasGas = false; this.thumb = this.taps = 0; this.Q.length = 0; this.turn = null; this.lost = this.astray = this.stuck = this.back = 0; }
}
/**
 * Plays the game through the same input path as a person: steer, gas, boost, buttons. It never touches the simulation.
 * 'racer' has a rival's brain (src/rivals/chauffeur.ts): in a race it does the burnout start, finds its own way through the checkpoints, brakes, passes,
 * sits in slipstreams and fires its shots, and should come home mid-field. In free roam it drives briskly along the streets.
 * 'hands' is a person with two thumbs on the pedals (class Hands above): no `override`, so the car is really driven by hand. It switches "Automatic driving" off.
 */
export class Bot implements GameSystem {
  readonly id = 'bot'; on = false; style: BotStyle = 'wrecker'; private inp: DriveInput & { actions: InputAction[] } = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0, actions: [] }; private lane: Lane | null = null; private s = 0; private t = 0; private rnd = 7; private stuck = 0; private p = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 } }; private rev = 0;
  private hands: Chauffeur; private race: OpenRace | null = null; private free = false; /** The thumbs of 'hands'. */ thumbs: Hands | null = null;
  constructor(private g: Game) { this.hands = new Chauffeur(g); g.events.on('playerReset', () => this.hands.moved()); }
  private r(): number { this.rnd = (this.rnd * 16807) % 2147483647; return this.rnd / 2147483647; }
  enable(on: boolean, style: BotStyle = 'wrecker', seed = 7): void { this.on = on; this.style = style; this.rnd = Math.max(1, seed); this.lane = null; this.thumbs?.rest(); this.thumbs = on && style === 'hands' ? new Hands(this.g, { turbo: true, seed: Math.max(1, seed) }) : null; if (this.thumbs) { this.g.settings.v.autoDrive = false; (this.g.input as { device: string }).device = 'touch'; } this.g.input.override = on && !this.thumbs ? this.inp : null; }
  /** Something is marked and a shot is ready: FIRE, after about half a second. In the arena and everywhere else alike. */ private aims(): boolean { const W = this.g.weapons; return this.fires && !!W?.target && (W.look()?.shots ?? 0) > 0 && this.r() < .035; } /** For tests that compare. */ fires = true;
  reset(): void { this.thumbs?.rest(); this.lane = null; this.stuck = 0; this.race = null; this.free = false; this.hands.drop(); }
  /** For tests: what the racing brain is up to. */ get brain(): Chauffeur { return this.hands; }
  private racing(dt: number): boolean {
    const g = this.g, i = this.inp, m = g.modes as unknown as { view: { mode: string; phase: string }; burnout?: { rev: number }; raceRules?: { open: OpenRace | null; me: { e: Entry } } }, O = m.view.mode === 'race' ? m.raceRules?.open ?? null : null; if (!O && m.view.mode !== 'roam') return false;
    if (m.view.phase === 'intro' || m.view.phase === 'countdown') { i.steer = i.brake = 0; i.throttle = 1; i.boost = false; i.drift = (m.burnout?.rev ?? 1) < (REV.lo + REV.hi) / 2; return true; }
    if (O) { if (this.race !== O || !this.hands.way) { this.race = O; this.hands.race(O, m.raceRules!.me.e); } } else if (!this.free) { this.free = true; this.hands.stroll(40); }
    this.hands.step(dt); Object.assign(i, this.hands.out); if (this.hands.helpless && !g.vehicles.player.wrecked) { this.hands.helpless = false; i.actions.push('reset'); } return true;
  }
  fixedUpdate(dt: number): void {
    if (!this.on) return; const g = this.g, v = g.vehicles.player, i = this.inp, w = g.world; this.t += dt; i.actions.length = 0; if (!g.playing) return; if (this.thumbs) { this.thumbs.step(dt); if (this.aims()) g.input.press('powerup'); return; }
    if (this.style === 'chaos') { if (this.r() < .04) i.steer = this.r() * 2 - 1; if (this.r() < .02) i.throttle = this.r() < .8 ? 1 : 0; if (this.r() < .02) i.brake = this.r() < .2 ? 1 : 0; i.drift = this.r() < .1 ? !i.drift : i.drift; i.boost = this.r() < .05 ? !i.boost : i.boost; for (const a of ['bank', 'mayhem', 'powerup', 'reset', 'horn', 'camera'] as InputAction[]) if (this.r() < .004) i.actions.push(a); return; }
    if (v.wrecked) { let best = 1e9, sx = 0; for (const o of g.vehicles.list) if (o !== v && !o.wrecked) { const d = dist(o.pos, v.pos); if (d < best && d < 60) { best = d; sx = clamp(wrapPi(headingOf(v.vel.x, v.vel.z) - headingOf(o.pos.x - v.pos.x, o.pos.z - v.pos.z)) * 2, -1, 1); } } i.steer = sx; i.throttle = 1; return; }
    if (this.style !== 'racer' || !this.racing(dt)) this.lanes(dt);
    const c = g.score.chain; if (c.active && ((c.mult >= (this.style === 'casual' ? 3 : 5) && c.timer < 1.4) || c.timer < .5)) i.actions.push('bank'); if (g.setpieces.armed && this.r() < (this.style === 'racer' ? (g.modes.view.timeUsed > 25 && !g.setpieces.armed.routeBreaker ? .003 : 0) : .05)) i.actions.push('mayhem'); if (g.powerups.held(v) ? this.r() < .01 : this.aims()) i.actions.push('powerup');
  }
  /** Everybody else follows the lanes, more or less. */
  private lanes(dt: number): void {
    const g = this.g, v = g.vehicles.player, i = this.inp, w = g.world, foe = g.modes.view.mode === 'arena' ? g.modes.view.next : undefined;
    if (foe) { // no lanes in the arena: go where the arrow points
      const e = wrapPi(headingOf(foe.x - v.pos.x, foe.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)), a = Math.abs(e); i.steer = clamp(-e * (this.style === 'casual' ? 1.4 : 2.2) + (this.style === 'casual' ? Math.sin(this.t * 1.3) * .12 : 0), -1, 1); i.throttle = a > 1.2 && v.speed > 16 ? .3 : 1; i.brake = 0; i.drift = this.style !== 'casual' && a > .7 && v.speed > 16; i.boost = this.style !== 'casual' && a < .25 && v.boost > .2;
      this.stuck = v.speed < 2 ? this.stuck + dt : 0; if (this.stuck > 1) { this.rev = 1; this.stuck = 0; } if (this.rev > 0) { this.rev -= dt; i.throttle = 0; i.brake = 1; i.steer = -i.steer; } return;
    }
    if (!this.lane || dist(v.pos, this.p.pos) > 60) { const n = w.nearestLane(v.pos, 80); if (!n) { i.throttle = 1; i.steer = 0; return; } this.lane = n.lane; this.s = n.s; }
    const look = 10 + v.speed * .55; w.laneAt(this.lane, this.s, this.p); let guard = 0; while (dist(v.pos, this.p.pos) < look && guard++ < 40) { this.s += 2; if (this.s >= this.lane.len) { const nx: number[] = this.lane!.next; if (!nx.length) { this.s = this.lane.len; break; } this.lane = w.lanes[nx[Math.floor(this.r() * nx.length)]] as Lane; this.s = 0; } w.laneAt(this.lane, this.s, this.p); }
    let tx = this.p.pos.x, tz = this.p.pos.z; const h = headingOf(v.fwd.x, v.fwd.z);
    if (this.style === 'wrecker') { let best = 1e9; for (const o of g.vehicles.list) { if (o === v || o.wrecked || o.heavy) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d > 55 || d < 3) continue; const a = Math.abs(wrapPi(headingOf(dx, dz) - h)); if (a < .35 && d * (1 + a * 3) < best) { best = d * (1 + a * 3); const lead = d / Math.max(12, v.speed); tx = o.pos.x + o.vel.x * lead; tz = o.pos.z + o.vel.z * lead; } } }
    const e = wrapPi(headingOf(tx - v.pos.x, tz - v.pos.z) - h); i.steer = clamp(-e * (this.style === 'casual' ? 1.6 : 2.4), -1, 1); if (this.style === 'casual') i.steer = clamp(i.steer + Math.sin(this.t * 1.3) * .12, -1, 1);
    const sharp = Math.abs(e); i.throttle = sharp > 1.1 && v.speed > 26 ? .2 : 1; i.brake = sharp > .8 && v.speed > 38 ? 1 : 0; i.drift = sharp > .55 && v.speed > 22; i.boost = v.boost > .25 && sharp < .3 && this.style !== 'casual' ? true : v.boost > .02 && i.boost && sharp < .3;
    this.stuck = v.speed < 2 ? this.stuck + dt : 0; if (this.stuck > 1.2) { this.rev = 1; this.stuck = 0; } if (this.rev > 0) { this.rev -= dt; i.throttle = 0; i.brake = 1; i.steer = -i.steer; }
  }
}
