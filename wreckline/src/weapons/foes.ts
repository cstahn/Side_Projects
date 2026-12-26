/**
 * THE OTHERS SHOOT TOO, in races and in the arena, with the same launcher as the player and by rules that make it fair:
 *   ten seconds of truce at the start, nothing aimed at the player in the last 150 m, and eleven seconds of peace after any attack on them (shared with the power-ups)
 *   0.95 s before the shot the screen says ROCKET! SWERVE, big and between the thumbs, with an arrow to where it comes from (ui/hud/alarm.ts). Half a second of drift or of full lock, before or during the flight, shakes it off
 *   a hit costs a quarter of the speed and never the car
 * Settings, "Rivals use rockets" (rivalsShoot), switches all of it off.
 */
import type { Game } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { PLAYER } from '../core/types';
import { nameOf, relief as say, same } from '../powerups/kit';
import { Aim } from './aim';
import type { Rockets } from './rockets';

export const FOE = { truce: 10, /** Seconds of warning before the shot; the flight comes on top. */ warn: 0.95, /** Seconds of drift or full lock that shake it off. */ swerve: 0.5, lock: 0.8, peace: 11, /** And so much more before the next rocket for the player. */ more: [3, 12], from: 15, to: 70, cone: (10 * Math.PI) / 180, /** Metres before the finish in which nobody shoots at the player. */ end: 150, /** Seconds between two shots of one rival, and between any two of them. */ rest: [6, 13], gap: 1.1 } as const;
/** What the powers next door know about who may be picked on (powerups/powerups.ts). */ interface Peace { peace?: boolean; picked?(): void }

export class Foes {
  /** What the driver has to do right now, '' = nothing. */ warning = ''; /** Where it comes from: the rocket, or whoever is about to fire it. ui/hud/alarm.ts points there. */ get from(): V3 | null { return this.warning ? this.rockets.next(PLAYER) ?? this.hunt?.v.pos ?? null : null; } private aim: Aim; private next = new Map<ActorId, number>(); private hunt: { v: Vehicle; id: ActorId; t: number; shaken: boolean } | null = null; private tick = 0; private gap = 0; private calm = 0; private obeyT = 0;
  /** For tests: when the player was attacked (game time), and how it ended. */ readonly log: { t: number; by: ActorId; end: '' | 'hit' | 'shaken' }[] = [];
  constructor(private g: Game, private rockets: Rockets, private launch: (v: Vehicle, at: { pos: V3; v?: Vehicle } | null) => boolean, private ready: (v: Vehicle) => boolean) { this.aim = new Aim(g); rockets.onHit = (s, v) => { if (v.kind !== 'player') return; const L = this.log.at(-1); if (L && !L.end) L.end = 'hit'; g.ui?.callout('NOISE COMPLAINT', `from ${nameOf(g, s.by)}`, 'bad'); g.fx?.shake(0.5, s.p); g.haptics?.pulse(0.8, 70); }; }
  private get P(): Peace | null { return this.g.powerups as Peace | null; }
  /** May anybody aim at the player? */
  private fair(): boolean {
    const g = this.g, p = g.vehicles.player, m = g.modes.view, now = g.time.now; if (p.wrecked || now < this.calm || this.P?.peace === false || this.hunt || m.phase !== 'play') return false;
    const R = m.race, F = R?.checkpoints?.at(-1)?.pos; return !(R && F && R.left <= 1 && Math.hypot(F.x - p.pos.x, F.z - p.pos.z) < FOE.end + p.speed * FOE.warn /* the shot comes that much later */);
  }
  step(dt: number, on: boolean): void {
    const g = this.g, m = g.modes?.view, p = g.vehicles.player; this.tick++; this.gap -= dt; if (!on || !m || m.phase !== 'play') { if (this.hunt || this.warning) this.quiet(); return; } this.swerve(dt, p);
    const h = this.hunt; if (h) { h.t -= dt; if (!same(g, h.v, h.id) || h.v.wrecked || p.wrecked) this.hunt = null; else if (h.t <= 0) { this.hunt = null; const d = Math.hypot(p.pos.x - h.v.pos.x, p.pos.z - h.v.pos.z), on = (p.pos.x - h.v.pos.x) * h.v.fwd.x + (p.pos.z - h.v.pos.z) * h.v.fwd.z; if (on > d * 0.85 && d < 100) { const mine = !h.shaken; if (this.launch(h.v, mine ? { pos: { ...p.pos }, v: p } : null) && !mine) for (const s of this.rockets.air) if (s.by === h.id && s.t === 0) s.miss = PLAYER; this.P?.picked?.(); } } }
    this.warning = this.hunt && !this.hunt.shaken ? 'ROCKET! SWERVE' : this.rockets.coming(PLAYER) ? 'ROCKET! SWERVE' : '';
    if (this.tick % 12 || !g.settings.v.rivalsShoot || m.timeUsed < FOE.truce) return; const now = g.time.now, me = this.fair();
    for (const v of g.vehicles.list) {
      if (v.kind !== 'rival' || v.wrecked || v.stun > 0.2 || this.gap > 0 || !this.ready(v) || !g.rivals?.list.some((q) => q.id === v.id) /* City Recovery has a hook and no launcher: a rocket "from somebody" is nobody's */) continue; let t = this.next.get(v.id); if (t === undefined) this.next.set(v.id, (t = now + g.rng.range(0.5, 7))); if (now < t) continue;
      const at = this.aim.look(v, { range: FOE.to, near: FOE.from, cone: FOE.cone, heroes: true, taken: (k) => (k === PLAYER ? !me : this.rockets.covered(k)) }); if (!at?.v) { this.next.set(v.id, now + 0.4); continue; } this.gap = FOE.gap; this.next.set(v.id, now + g.rng.range(FOE.rest[0], FOE.rest[1]));
      if (at.v.kind === 'player') { this.hunt = { v, id: v.id, t: FOE.warn, shaken: false }; this.obeyT = 0; this.calm = now + FOE.peace + g.rng.range(FOE.more[0], FOE.more[1]); this.P?.picked?.(); this.log.push({ t: now, by: v.id, end: '' }); if (this.log.length > 60) this.log.shift(); g.audio?.play('parcel_tick', { vol: 0.8, rate: 1.5 }); g.haptics?.pulse(0.4, 40); return; }
      if (this.launch(v, at)) for (const s of this.rockets.air) if (s.by === v.id && s.t === 0) s.miss = PLAYER; /* meant for somebody else: it flies past the player, who has not been warned */
    }
  }
  /** It works, the first time, and it says so. */
  private swerve(dt: number, p: Vehicle): void {
    const due = (this.hunt && !this.hunt.shaken) || this.rockets.coming(PLAYER) > 0; if (!due || p.wrecked) { this.obeyT = 0; return; } const I = p.input; this.obeyT = Math.abs(I.steer) > FOE.lock || I.drift || p.drifting ? this.obeyT + dt : Math.max(0, this.obeyT - dt * 0.5); if (this.obeyT < FOE.swerve) return;
    this.obeyT = 0; if (this.hunt) this.hunt.shaken = true; this.rockets.shake(p); const L = this.log.at(-1); if (L && !L.end) L.end = 'shaken'; say(this.g, 'SHAKEN OFF'); this.g.audio?.play('collect', { vol: 0.5, rate: 1.2 });
  }
  private quiet(): void { this.hunt = null; this.warning = ''; this.obeyT = 0; }
  reset(): void { this.quiet(); this.next.clear(); this.gap = this.calm = 0; this.log.length = 0; }
}
