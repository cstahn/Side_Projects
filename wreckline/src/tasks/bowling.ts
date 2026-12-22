import type RAPIER from '@dimforge/rapier3d-compat';
import { Layer } from '../core/contracts';
import type { EventMap, V3 } from '../core/types';
import { clamp, headingOf, quatFromHeading } from '../core/math';
import { Tint } from './gear';
import { Job, type Finish } from './job';
import { Route, roadPoint } from './road';

const R = 1.55, MASS = 420, ROWS = 4, PITCH = 3.1, PAINT = [0x2a7fff, 0x21b26b, 0xff6a2a];
interface Pin { p: V3; up: boolean; fall: number; dx: number; dz: number; speed: number; tint: number; /** Knocked down by traffic that has nothing to do with you: it is set up again. */ foul: boolean; back: number }
/**
 * OVERKILL LANES: the crane lost its ball, the crew lost ten portable toilets, and you found both on the same road.
 * Ram the ball, it rolls down the road and into the toilets. Driving through them yourself also counts; nobody is checking.
 */
export class Bowling extends Job {
  readonly id = 'bowling'; readonly title = 'Overkill Lanes';
  private body: RAPIER.RigidBody | null = null; private stop: RAPIER.RigidBody | null = null; private r = new Route(); private T = roadPoint(); private ball: V3 = { x: 0, y: 0, z: 0 }; private prev: V3 = { x: 0, y: 0, z: 0 }; private q = { x: 0, y: 0, z: 0, w: 1 }; private vel: V3 = { x: 0, y: 0, z: 0 };
  private pins: Pin[] = []; private dir: V3 = { x: 0, y: 0, z: -1 }; private head: V3 = { x: 0, y: 0, z: 0 }; private rolling = false; private rollT = 0; private down = 0; private settle = 0; private hq = { x: 0, y: 0, z: 0, w: 1 }; private lastDown: V3 = { x: 0, y: 0, z: 0 }; private bumped = new Set<number>(); private p: V3 = { x: 0, y: 0, z: 0 };

  plan(force: boolean): boolean {
    const w = this.k.way(), g = this.g, r = this.r, LANE = 62; if (!r.build(g, this.me.pos, w.x, w.z, 330, 'calm')) return false;
    for (let d = force ? 60 : 105; d + LANE + 22 < r.len && d < 230; d += 10) {
      if (r.bend(g, d - 25, d + LANE + 16) > 0.09) continue; r.at(g, d, this.T); const a = { ...this.T.pos }, dir = { ...this.T.dir }; r.at(g, d + LANE, this.T); const b = this.T.pos;
      const l = r.laneAt(d); if (l.road !== r.laneAt(d + LANE).road || l.signal !== r.laneAt(d + LANE + 14).signal) continue; // not across a junction
      if (Math.abs(b.y - a.y - dir.y * LANE) > 0.6 || !this.k.clear(a, 9) || !this.k.clear(b, 12) || !this.k.open(r, 5, d + LANE + 20)) continue;
      Object.assign(this.ball, a); const k = Math.hypot(b.x - a.x, b.z - a.z) || 1; this.dir.x = (b.x - a.x) / k; this.dir.y = (b.y - a.y) / k; this.dir.z = (b.z - a.z) / k; Object.assign(this.head, b); return true;
    }
    return false;
  }
  begin(): void {
    const g = this.g, P = g.physics, B = P.R, D = this.dir; this.view.goal = 6 + Math.round(2 * this.skill); this.view.timeLeft = 32; this.view.hint = 'One wrecking ball. Ten toilets. You know what to do.'; this.rolling = false; this.rollT = this.down = this.settle = 0; this.bumped.clear();
    this.ball.y += R + 0.05; Object.assign(this.prev, this.ball); quatFromHeading(this.hq, headingOf(D.x, D.z)); this.q.x = this.q.y = this.q.z = 0; this.q.w = 1; this.vel.x = this.vel.y = this.vel.z = 0;
    if (!this.body) {
      this.body = P.world.createRigidBody(B.RigidBodyDesc.dynamic().setLinearDamping(0.06).setAngularDamping(0.1).setCcdEnabled(true));
      // no tag on purpose: other systems must not take the ball for a crash, a set piece or a prop
      P.world.createCollider(B.ColliderDesc.ball(R).setMass(MASS).setFriction(0.7).setRestitution(0.25).setCollisionGroups(P.groups(Layer.DEBRIS, Layer.WORLD | Layer.VEHICLE | Layer.SETPIECE)), this.body);
    }
    const b = this.body; b.setEnabled(true); b.setTranslation(this.ball, true); b.setRotation(this.q, true); b.setLinvel(this.vel, true); b.setAngvel(this.vel, true); b.lockTranslations(true, true);
    // Pods look for fallen set pieces with a ray. Two thin bars that touch nothing else make them wait politely on both sides of the lane.
    if (!this.stop) { this.stop = P.world.createRigidBody(B.RigidBodyDesc.fixed()); for (const z of [7, -20]) P.world.createCollider(B.ColliderDesc.cuboid(6.5, 0.14, 0.1).setTranslation(0, 0.93, z).setCollisionGroups(P.groups(Layer.SETPIECE, Layer.SENSOR)), this.stop); }
    this.stop.setEnabled(true); this.stop.setTranslation(this.head, true); this.stop.setRotation(this.hq, true);
    this.pins.length = 0; for (let i = 0; i < ROWS; i++) for (let j = 0; j <= i; j++) { const x = this.head.x + D.x * i * PITCH * 0.88 - D.z * (j - i / 2) * PITCH, z = this.head.z + D.z * i * PITCH * 0.88 + D.x * (j - i / 2) * PITCH; this.pins.push({ p: { x, y: g.world.groundY(x, z), z }, up: true, fall: -1, dx: 0, dz: 0, speed: 0, tint: PAINT[(i + j) % 3], foul: false, back: 0 }); }
    this.view.target = this.ball;
  }
  step(dt: number): Finish | null {
    const g = this.g, b = this.body!, me = this.me, B = this.ball, V = this.vel; Object.assign(this.prev, B); const t = b.translation(), v = b.linvel(), q = b.rotation(); B.x = t.x; B.y = t.y; B.z = t.z; V.x = v.x; V.y = v.y; V.z = v.z; this.q.x = q.x; this.q.y = q.y; this.q.z = q.z; this.q.w = q.w;
    const sp = Math.hypot(V.x, V.z);
    if (!this.rolling) {
      if (this.near(B) < 26 + me.speed * 0.25) b.lockTranslations(false, true); // held in place until the player is here, so traffic cannot steal it
      const ram = sp > 5 && this.near(B) < 12; if (ram) { this.rolling = true; this.rollT = 0; this.aim(sp); g.fx?.shake(0.5, B); g.fx?.burst('metal', B, { power: 1 }); g.fx?.burst('sparks', B, { power: 1.6 }); g.audio?.play('bowl', { pos: B }); g.ui?.callout('BOWL!', undefined, 'hot'); this.view.target = this.pins[4].p; }
    } else {
      this.rollT += dt; if (this.rollT < 2.2) this.guide(dt, sp); else if (sp < 3 || this.rollT > 6) this.view.target = this.pins.find((x) => x.up)?.p;
      if (sp > 9 && ((this.t * 60) | 0) % 3 === 0) g.props?.smashInRadius(B, R + 0.4, sp * 0.7, 1);
      if (sp > 7) for (const o of g.vehicles.list) { // whatever it meets, it flattens, and the player gets the bill
        if (o === me || o.wrecked || this.bumped.has(o.id)) continue; const dx = o.pos.x - B.x, dz = o.pos.z - B.z, d = Math.hypot(dx, dz); if (d > R + o.def.half.z + 0.4 || Math.abs(o.pos.y - B.y + R) > 2.5) continue; const la = Math.abs(dx * o.fwd.x + dz * o.fwd.z), si = Math.abs(dx * o.right.x + dz * o.right.z); if (la > o.def.half.z + R + 0.3 || si > o.def.half.x + R + 0.3) continue;
        this.bumped.add(o.id); const m = o.def.handling.mass; g.vehicles.credit(o, 1); g.vehicles.kick(o, { x: V.x * m * 0.6, y: m * 5, z: V.z * m * 0.6 }); g.vehicles.wreck(o, 1, 'setpiece', clamp(sp / 12, 0.8, 2.5));
      }
    }
    for (const pin of this.pins) {
      if (!pin.up) { if (pin.foul && (pin.back -= dt) <= 0 && this.k.clear(pin.p, 5)) { pin.up = true; pin.foul = false; g.fx?.burst('dust', pin.p, { power: 0.5 }); } continue; } if (pin.fall >= 0) { pin.fall -= dt; if (pin.fall < 0) this.topple(pin); continue; }
      let dx = pin.p.x - B.x, dz = pin.p.z - B.z; if (sp > 2 && Math.hypot(dx, dz) < R + 0.95) { this.knock(pin, V.x, V.z, 0); continue; }
      for (const o of g.vehicles.list) { if (o.speed < 2.5) continue; dx = pin.p.x - o.pos.x; dz = pin.p.z - o.pos.z; if (dx * dx + dz * dz > 60) continue; if (Math.abs(dx * o.fwd.x + dz * o.fwd.z) < o.def.half.z + 0.6 && Math.abs(dx * o.right.x + dz * o.right.z) < o.def.half.x + 0.6 && Math.abs(o.pos.y - pin.p.y) < 2.6) { pin.foul = !this.rolling && o !== me && !(o.instigator === 1 && o.instigatorUntil > g.time.now); this.knock(pin, o.vel.x, o.vel.z, 0); break; } }
    }
    this.view.progress = Math.min(this.down, this.view.goal); this.view.hint = this.rolling ? (this.down ? `${this.down} of 10. ${this.down < this.view.goal ? 'Drive through the rest!' : 'Beautiful form.'}` : 'Here it goes...') : 'One wrecking ball. Ten toilets. You know what to do.';
    if (this.down >= this.view.goal) { this.settle += dt; this.view.timeLeft += dt; if (this.settle > 1.5 || this.down >= 10) { const all = this.down >= 10, first = all && this.rolling && this.rollT < 7; if (first) g.fx?.slowmo(0.3, 0.9); return { won: true, text: first ? 'STRIKE' : all ? 'SPARE' : 'GOOD ENOUGH', sub: first ? 'Overkill & Sons have asked for their toilets back.' : `${this.down} of 10. Please wash your hands.`, quality: first ? 1.8 : all ? 1.3 : 0.9, at: this.lastDown }; } }
    return this.leaving(this.head, 210, dt) ? this.quiet('The toilets remain occupied.') : null;
  }
  /** The first push points it at the head pin. Bumpers up for beginners, less so for experts. */
  private aim(sp: number): void {
    const b = this.body!, B = this.ball, V = this.vel; let dx = this.head.x - B.x, dz = this.head.z - B.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const k = 0.95 - 0.3 * this.skill, x = (V.x / sp) * (1 - k) + dx * k, z = (V.z / sp) * (1 - k) + dz * k, m = Math.hypot(x, z) || 1, s = clamp(Math.max(sp, this.me.speed * 1.35 + 4), 18, 66); // always quicker than the car, so you get to watch
    b.setLinvel({ x: (x / m) * s, y: 0.5, z: (z / m) * s }, true); b.setAngvel({ x: ((z / m) * s) / R, y: 0, z: (-(x / m) * s) / R }, true);
  }
  private guide(dt: number, sp: number): void {
    const B = this.ball, V = this.vel; const dx = this.head.x - B.x, dz = this.head.z - B.z, l = Math.hypot(dx, dz); if (l < 5 || sp < 6 || dx * V.x + dz * V.z < 0) return; const k = (1.5 - 1.1 * this.skill) * dt, x = V.x + ((dx / l) * sp - V.x) * k, z = V.z + ((dz / l) * sp - V.z) * k; this.body!.setLinvel({ x, y: V.y, z }, true);
  }
  private knock(pin: Pin, vx: number, vz: number, wait: number): void { const s = Math.hypot(vx, vz) || 1; pin.fall = wait; pin.dx = vx / s; pin.dz = vz / s; pin.speed = s; if (!wait) { pin.fall = -1; this.topple(pin); } }
  private topple(pin: Pin): void {
    const g = this.g, r = g.rng, s = clamp(pin.speed, 6, 34), p = this.p; const by = pin.foul ? 0 : 1; pin.up = false; pin.fall = -1; pin.back = 2.5; if (by) this.down++; Object.assign(this.lastDown, pin.p); p.x = pin.p.x; p.y = pin.p.y + 1.3; p.z = pin.p.z;
    for (let i = 0; i < 5; i++) g.props?.debris(`p_portable_toilet_k${i}`, { x: pin.p.x, y: pin.p.y + 0.1, z: pin.p.z }, this.hq, { x: pin.dx * s * r.range(0.5, 1) + r.range(-3, 3), y: r.range(4, 10), z: pin.dz * s * r.range(0.5, 1) + r.range(-3, 3) }, { x: r.range(-7, 7), y: r.range(-4, 4), z: r.range(-7, 7) }, by, { tint: pin.tint, life: 6 });
    g.fx?.burst('papers', p, { power: 1.1 }); g.fx?.burst('splash', p, { power: 1, color: 0x2f8fff }); // blue. It is always blue.
    g.events.emit('smash', { type: 'portable_toilet', value: 200, force: clamp(s / 14, 0.6, 2.5), pos: { ...p }, vel: { x: pin.dx * s, y: 2, z: pin.dz * s }, material: 'plastic', big: false, instigator: by });
    for (const o of this.pins) { if (!o.up || o.fall >= 0) continue; const dx = o.p.x - pin.p.x, dz = o.p.z - pin.p.z, d = Math.hypot(dx, dz); if (d > PITCH * 1.25 || (dx * pin.dx + dz * pin.dz) / d < 0.25 || !r.chance(0.72)) continue; o.foul = pin.foul; this.knock(o, dx / d * s * 0.7 + pin.dx * s * 0.3, dz / d * s * 0.7 + pin.dz * s * 0.3, r.range(0.07, 0.16)); } // pins knock pins
  }
  late(): Finish { return { won: false, text: this.rolling ? 'GUTTER BALL' : 'LANE CLOSED', sub: this.down ? `${this.down} of 10. The rest are engaged.` : this.rolling ? 'Shoes must be returned at the counter.' : 'The ball is still waiting for its call.' }; }
  override end(): void { if (this.stop) { this.stop.setTranslation({ x: 0, y: -800, z: 0 }, false); this.stop.setEnabled(false); } if (this.body) { this.body.setLinvel({ x: 0, y: 0, z: 0 }, false); this.body.setTranslation({ x: 0, y: -800, z: 0 }, false); this.body.setEnabled(false); } this.pins.length = 0; }
  override impact(_e: EventMap['impact']): void {}
  override draw(alpha: number): void {
    const K = this.k.gear, B = this.ball, p = this.p; p.x = this.prev.x + (B.x - this.prev.x) * alpha; p.y = this.prev.y + (B.y - this.prev.y) * alpha; p.z = this.prev.z + (B.z - this.prev.z) * alpha; K.put('ball', p, this.q, R); K.halo(p, Tint.target, 1.6, 0.35);
    for (const pin of this.pins) if (pin.up) { K.put('toilet', pin.p, this.hq, 1, 1, 1, pin.tint); K.halo(pin.p, 0xe8f0ff, 0.8, 0.4, 2.7); }
    p.y -= R; if (!this.rolling) K.beacon(p, Tint.target, 1); K.beacon(this.head, Tint.stunt, this.rolling ? 1 : 0.8, this.rolling ? 'beam' : 'pin');
  }
}
