import type { Game, InputAction } from '../core/contracts';
import type { DriveInput, GameSystem, Lane } from '../core/types';
import { clamp, dist, headingOf, wrapPi } from '../core/math';

export type BotStyle = 'racer' | 'wrecker' | 'casual' | 'chaos';
/** Plays the game through the same input path as a person: steer, gas, boost, buttons. It never touches the simulation. */
export class Bot implements GameSystem {
  readonly id = 'bot'; on = false; style: BotStyle = 'wrecker'; private inp: DriveInput & { actions: InputAction[] } = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0, actions: [] }; private lane: Lane | null = null; private s = 0; private t = 0; private rnd = 7; private stuck = 0; private p = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 } }; private rev = 0;
  constructor(private g: Game) {}
  private r(): number { this.rnd = (this.rnd * 16807) % 2147483647; return this.rnd / 2147483647; }
  enable(on: boolean, style: BotStyle = 'wrecker', seed = 7): void { this.on = on; this.style = style; this.rnd = Math.max(1, seed); this.lane = null; this.g.input.override = on ? this.inp : null; }
  reset(): void { this.lane = null; this.stuck = 0; }
  fixedUpdate(dt: number): void {
    if (!this.on) return; const g = this.g, v = g.vehicles.player, i = this.inp, w = g.world; this.t += dt; i.actions.length = 0; if (!g.playing) return;
    if (this.style === 'chaos') { if (this.r() < .04) i.steer = this.r() * 2 - 1; if (this.r() < .02) i.throttle = this.r() < .8 ? 1 : 0; if (this.r() < .02) i.brake = this.r() < .2 ? 1 : 0; i.drift = this.r() < .1 ? !i.drift : i.drift; i.boost = this.r() < .05 ? !i.boost : i.boost; for (const a of ['bank', 'mayhem', 'powerup', 'reset', 'horn', 'camera'] as InputAction[]) if (this.r() < .004) i.actions.push(a); return; }
    if (v.wrecked) { let best = 1e9, sx = 0; for (const o of g.vehicles.list) if (o !== v && !o.wrecked) { const d = dist(o.pos, v.pos); if (d < best && d < 60) { best = d; sx = clamp(wrapPi(headingOf(v.vel.x, v.vel.z) - headingOf(o.pos.x - v.pos.x, o.pos.z - v.pos.z)) * 2, -1, 1); } } i.steer = sx; i.throttle = 1; return; }
    // follow lanes
    if (!this.lane || dist(v.pos, this.p.pos) > 60) { const n = w.nearestLane(v.pos, 80); if (!n) { i.throttle = 1; i.steer = 0; return; } this.lane = n.lane; this.s = n.s; }
    const look = 10 + v.speed * .55; w.laneAt(this.lane, this.s, this.p); let guard = 0; while (dist(v.pos, this.p.pos) < look && guard++ < 40) { this.s += 2; if (this.s >= this.lane.len) { const nx: number[] = this.lane!.next; if (!nx.length) { this.s = this.lane.len; break; } this.lane = w.lanes[nx[Math.floor(this.r() * nx.length)]] as Lane; this.s = 0; } w.laneAt(this.lane, this.s, this.p); }
    let tx = this.p.pos.x, tz = this.p.pos.z; const h = headingOf(v.fwd.x, v.fwd.z);
    if (this.style === 'wrecker') { let best = 1e9; for (const o of g.vehicles.list) { if (o === v || o.wrecked || o.heavy) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d > 55 || d < 3) continue; const a = Math.abs(wrapPi(headingOf(dx, dz) - h)); if (a < .35 && d * (1 + a * 3) < best) { best = d * (1 + a * 3); const lead = d / Math.max(12, v.speed); tx = o.pos.x + o.vel.x * lead; tz = o.pos.z + o.vel.z * lead; } } }
    const e = wrapPi(headingOf(tx - v.pos.x, tz - v.pos.z) - h); i.steer = clamp(-e * (this.style === 'casual' ? 1.6 : 2.4), -1, 1); if (this.style === 'casual') i.steer = clamp(i.steer + Math.sin(this.t * 1.3) * .12, -1, 1);
    const sharp = Math.abs(e); i.throttle = sharp > 1.1 && v.speed > 26 ? .2 : 1; i.brake = sharp > .8 && v.speed > 38 ? 1 : 0; i.drift = sharp > .55 && v.speed > 22; i.boost = v.boost > .25 && sharp < .3 && this.style !== 'casual' ? true : v.boost > .02 && i.boost && sharp < .3;
    this.stuck = v.speed < 2 ? this.stuck + dt : 0; if (this.stuck > 1.2) { this.rev = 1; this.stuck = 0; } if (this.rev > 0) { this.rev -= dt; i.throttle = 0; i.brake = 1; i.steer = -i.steer; }
    const c = g.score.chain; if (c.active && ((c.mult >= (this.style === 'casual' ? 3 : 5) && c.timer < 1.4) || c.timer < .5)) i.actions.push('bank'); if (g.setpieces.armed && this.r() < .05) i.actions.push('mayhem'); if (g.powerups.held(v) && this.r() < .01) i.actions.push('powerup');
  }
}
