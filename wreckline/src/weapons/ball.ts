/**
 * GUTTER BALL: a bowling ball as wide as a car. It drops over the bonnet, rolls down the street faster than whoever threw it, and cars fly out of its way like pins.
 * The body only meets walls and giants (their contact ends the show); cars are met by looking, not by the solver. So nothing can stop it halfway, it can never touch its owner, and every pin leaves the lane sideways.
 * What it looks like to roll is worked out here too: at 90 m/s the true spin is a blur of nothing.
 * At a wall it cracks: two halves tumble back, rock like bowls and lie there for a moment. Where they are follows from the place, the way and the seconds alone (half()), so the tape needs no more numbers for it: a size below 0 is the age of the crack.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Layer, type ColliderRef, type Contact, type Game, type Mark, type Shooter } from '../core/contracts';
import { PLAYER, type ActorId, type V3, type Vehicle } from '../core/types';
import { clamp } from '../core/math';
import { seaAt } from '../fx/shared';
import { finishOff, floorAt, gentle, heft, isHero, isPlayer, same, shove, spin, unhitch, wallNear } from '../powerups/kit';
import { pose } from '../powerups/art';
import { roofOf } from '../powerups/shape';
import { HALL, HALL_MIRROR } from '../render/hall';
import { Kind } from '../render/kinds';
import { oneProgram } from '../render/one';

/** Metres, seconds, m/s. `lean` = how hard it may steer sideways, m/s2: a hint, not a missile. `show` = the player's own has to be seen: until it is `free` metres before the car it stays in front of the bonnet, and as long as it is no further than `far` it never rolls further aside than `aside` (tangent of the angle, left and right: there are the buttons), with `hold` m/s2 at most. */
export const BALL = { r: 0.9, ahead: 5, plus: 22, max: 95, min: 8, life: 5, lean: 8, show: { free: 13, far: 60, aside: [0.34, 0.24], hold: 34 }, most: 2, fade: 0.35, /** Seconds the two halves are there, and from when on they sink into the ground. */ rest: 3.7, sink: 3.1, again: 0.8, pin: { side: 9.5, up: 7.5, on: 0.36 }, rival: { dv: 10, harm: 0.25 }, spare: 3, strike: 5 } as const;
/** Numbers of one ball on the tape: place, size, turn. */ export const BALL_TAPE = 8;

interface Ball { owner: Vehicle; by: ActorId; mark: Mark | null; id: number; /** Its place on the tape, 0 or 1, for as long as it rolls. */ slot: number; body: RAPIER.RigidBody; col: RAPIER.Collider; ref: ColliderRef; mesh: THREE.Mesh; t: number; /** When it hit something it cannot pass, -1 = still rolling. */ done: number; over: boolean; /** Pins down, and which call was made. */ pins: number; said: number; hit: Map<ActorId, number>; p: V3; was: THREE.Vector3; now: THREE.Vector3; rw: THREE.Quaternion; rn: THREE.Quaternion; v: V3; bang: { at: V3; s: number } | null; tick: number; /** Which way the street runs here. */ way: V3 | null; next: Vehicle | null; nextId: ActorId; roll: number; /** A house is so near that its walls are not mown down like bins: they get their blow in house(). */ beside: boolean }
/** On the roof the finger holes look at whoever stands beside the car. */ const TIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.85, 0, 0.35));
const AX = new THREE.Vector3(), DQ = new THREE.Quaternion(), Z0: V3 = { x: 0, y: 0, z: 0 }, AT = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };

export class GutterBall implements Shooter {
  readonly id = 'ball' as const; readonly balls: Ball[] = []; private free: THREE.Mesh[] = []; /** The halves of both balls, two and two. */ private halves: THREE.Mesh[] = []; private root = new THREE.Group(); private ending = false; private n = 0;
  constructor(private g: Game) {
    this.root.name = 'gutterball'; g.gfx?.scene?.add(this.root); if (g.gfx?.scene) for (let i = 0; i < BALL.most; i++) { this.free.push(this.make()); for (const s of [0, 1]) this.halves.push(this.make(half(s))); } // both of them exist from the start: nothing is built in the middle of a drive
    g.physics.onContact((c) => { for (const b of this.balls) if (c.a === b.ref || c.b === b.ref) this.touch(b, c); }); g.events.on('runEnd', () => { this.ending = true; }); // it may come from inside the physics: cleared in the next step or picture
  }
  private make(geometry = shape()): THREE.Mesh {
    const g = this.g.gfx, b = g.material('prop', {}); let mat: THREE.Material = b; if (b.uniforms && b.vertexShader) { const m = new THREE.ShaderMaterial({ name: b.name, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader, uniforms: { ...b.uniforms, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uOwn: { value: 0.4 } }, defines: b.defines, side: b.side }); m.userData.depth = b.userData.depth; mat = oneProgram(m, b); } // the shader of the street furniture, never see-through
    const o = new THREE.Mesh(geometry, mat); o.name = 'gutterball'; o.visible = false; o.frustumCulled = false; g.castShadow?.(o); g.reflect?.(o); this.root.add(o); return o;
  }

  /** One of them on the roof of a car that stands: for the garage. It is a good deal smaller there than on the street, like everything that waits. null = down again. */
  onRoof(v: Vehicle | null): void {
    const m = this.stand ?? (v ? this.free[this.free.length - 1] : undefined); if (!m) return; if (!v) { m.visible = false; m.layers.mask &= ~(HALL | HALL_MIRROR); this.stand = undefined; return; } this.stand = m; m.layers.mask |= HALL | HALL_MIRROR; const at = roofOf(this.g, v), r = 0.34 * v.mods.scale; pose(v, 1, AX, DQ); m.quaternion.copy(DQ).multiply(TIP); m.position.set(0, at.y * v.mods.scale + r * 0.94, at.z * v.mods.scale).applyQuaternion(DQ).add(AX); m.scale.setScalar(r); m.visible = true;
  }
  private stand: THREE.Mesh | undefined;
  // ---------------------------------------------------------------- one throw
  fire(v: Vehicle, at: Mark | null): boolean {
    if (v.wrecked) return false; const { g } = this, ph = g.physics, R = ph.R, s = v.mods.scale, r = BALL.r; while (this.balls.length >= BALL.most) this.drop(this.balls.find((b) => b.done >= 0) ?? this.balls[0]); /* halves that lie about go before a ball that rolls */
    const V = Math.hypot(v.vel.x, v.vel.z), on = v.vel.x * v.fwd.x + v.vel.z * v.fwd.z, k = V > 8 && on > V * 0.5 ? 0.5 : 0; let x = v.fwd.x * (1 - k) + (k && v.vel.x / V) * k, z = v.fwd.z * (1 - k) + (k && v.vel.z / V) * k; const l = Math.hypot(x, z) || 1; x /= l; z /= l; /* in a slide: between where the car points and where it goes */
    let d = Math.max(BALL.ahead, v.def.half.z * s + r + 0.8); while (d > 1 && wallNear(g, v.pos, 1, x, z, d + r)) d -= 0.8; /* nose to the wall: it begins on the bonnet, in front of the wall and not behind it */ const px = v.pos.x + x * d, pz = v.pos.z + z * d, py = Math.max(v.pos.y, floorAt(g, px, pz, v.pos.y)) + r + 1.15, sp = clamp(Math.max(0, on) + BALL.plus, BALL.plus, BALL.max);
    const body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(px, py, pz).setLinvel(x * sp, Math.min(1, v.vel.y) - 2, z * sp).setCcdEnabled(true).setCanSleep(false).lockRotations());
    const col = ph.world.createCollider(R.ColliderDesc.ball(r).setMass(900).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0.18).setCollisionGroups(ph.groups(Layer.DEBRIS, Layer.WORLD | Layer.SETPIECE)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body), ref: ColliderRef = { kind: 'debris', index: -1, instigator: v.id, until: Infinity }; ph.tag(col, ref);
    const mesh = this.free.pop() ?? (g.gfx?.scene ? this.make() : new THREE.Mesh()), q = new THREE.Quaternion().setFromAxisAngle(AX.set(0, 1, 0), Math.atan2(-x, -z)); // the finger holes begin on top, a little towards the driver
    this.balls.push({ owner: v, by: v.id, mark: at && { ...at, pos: { ...at.pos } }, id: this.n++, slot: this.balls.some((b) => b.slot === 0) ? 1 : 0, body, col, ref, mesh, t: 0, done: -1, over: false, pins: 0, said: 0, hit: new Map(), p: { x: px, y: py, z: pz }, was: new THREE.Vector3(px, py, pz), now: new THREE.Vector3(px, py, pz), rw: q.clone(), rn: q, v: { x: x * sp, y: -2, z: z * sp }, bang: null, tick: 0, way: null, next: at?.v ?? null, nextId: at?.v?.id ?? 0, roll: 0.25, beside: false });
    g.audio.play('ball_hit', { pos: v.pos, vol: 0.75, rate: 0.72 }); if (isPlayer(v.id)) g.fx.shake(0.16); return true;
  }

  // ---------------------------------------------------------------- walls
  /** Inside the physics step: only written down. Kerbs and ramps look up, a glancing wall is the gutter: it rolls on along it. */
  private touch(b: Ball, c: Contact): void { const o = c.a === b.ref ? c.b : c.a; if (b.done >= 0 || b.bang || Math.abs(c.normal.y) > 0.5 || (o.kind !== 'world' && o.kind !== 'setpiece')) return; if (c.speed > 7 && c.speed > 0.34 * Math.hypot(b.v.x, b.v.z)) b.bang = { at: { ...c.point }, s: c.speed }; }
  /** A house takes the blow once, with all the speed the ball has. A baked wall stands, with a hole in it if it can have one. */
  private wall(b: Ball, at: V3, s: number): void {
    const { g } = this, l = Math.hypot(b.v.x, b.v.z) || 1, dir = { x: b.v.x / l, y: 0, z: b.v.z / l }; if (!g.houses?.strike?.(at, dir, 1.7, s, b.by, 'shot')) g.harm?.hit(at, dir, s, b.by, { kind: 'ball', spare: this.mine(b) }); this.halt(b, at, s);
  }
  private halt(b: Ball, at: V3, s: number): void {
    const { g } = this; b.done = b.t; const p = b.body.translation(); b.body.setEnabled(false); b.now.set(p.x, p.y, p.z); b.was.copy(b.now); b.rn.setFromAxisAngle(AX.set(0, 1, 0), Math.atan2(-b.v.x, -b.v.z)); b.rw.copy(b.rn); /* from here on: the way it came */ g.audio.play('bricks', { pos: at, vol: 0.7, rate: 1.35 });
    g.audio.play('ball_hit', { pos: at, vol: 1, rate: 0.7 }); g.fx.burst('dust', at, { power: clamp(s / 26, 0.6, 1.8), count: 10 }); g.fx.burst('chunks', at, { power: clamp(s / 30, 0.4, 1.4), count: 14 }); g.fx.shake(0.3, at);
  }
  private mine(b: Ball): Vehicle | null { return same(this.g, b.owner, b.by) ? b.owner : null; }

  // ---------------------------------------------------------------- time
  step(dt: number): void {
    if (this.ending) this.reset(); if (!this.balls.length) return; const H = this.g.harm as { tool?: string } | undefined, was = H?.tool ?? ''; if (H) H.tool = 'ball'; /* so the score knows who did what breaks now */ for (const b of [...this.balls]) this.go(b, dt); if (H) H.tool = was;
  }
  private go(b: Ball, dt: number): void {
    const { g } = this;
    b.t += dt; b.tick++; const q = b.body.translation(), v = b.body.linvel(); b.p.x = q.x; b.p.y = q.y; b.p.z = q.z; b.was.copy(b.now); b.now.set(q.x, q.y, q.z); b.rw.copy(b.rn);
    if (b.bang) { const w = b.bang; b.bang = null; if (b.done < 0) this.wall(b, w.at, Math.max(w.s, Math.hypot(b.v.x, b.v.z))); } if (b.done < 0) { b.v.x = v.x; b.v.y = v.y; b.v.z = v.z; } const sp = Math.hypot(b.v.x, b.v.z), end = b.done >= 0 ? b.done + BALL.rest : BALL.life; if (b.t >= end - 1e-6 || q.y < b.owner.pos.y - 60) { this.drop(b); return; }
    const sea = seaAt(g, { x: q.x, y: q.y - BALL.r, z: q.z }); if (sea !== null) { g.fx.burst('splash', { x: q.x, y: sea + 0.2, z: q.z }, { power: 1.4, count: 40 }); this.drop(b); return; }
    if (b.done >= 0) return; if (sp < BALL.min) { this.halt(b, b.p, 6); return; }
    this.steer(b, sp, dt); AX.set(b.v.z / sp, 0, -b.v.x / sp); b.rn.premultiply(DQ.setFromAxisAngle(AX, Math.min(sp / BALL.r, 17) * dt)).normalize();
    if (this.house(b, sp)) return; this.cars(b, sp, dt); if (b.tick % 2 && !b.beside) g.props.smashInRadius({ x: q.x + b.v.x * dt * 2, y: q.y, z: q.z + b.v.z * dt * 2 }, BALL.r + 0.3, 8 + sp * 0.5, b.by);
    if ((b.roll -= dt) <= 0) { b.roll = 0.05; g.audio.play('ball_roll', { pos: b.p, vol: clamp(sp / 45, 0.35, 1.2) }); } /* a loop: it goes on for as long as it is asked for */
  }
  /** It holds on to the road over crests, and leans: to its mark, then to the next pin it can still reach, and in between along the street. */
  private steer(b: Ball, sp: number, dt: number): void {
    const { g } = this, p = b.p, v = b.v, fx = v.x / sp, fz = v.z / sp, rx = -fz, rz = fx, up = p.y - BALL.r - floorAt(g, p.x, p.z, p.y - BALL.r); let a = 0, aim: V3 | null = null, mv: V3 = Z0;
    const need = (q: V3, w: V3): number => { const dx = q.x - p.x, dz = q.z - p.z, on = dx * fx + dz * fz; if (on < 1.5) return NaN; const t = clamp(on / Math.max(10, sp - (w.x * fx + w.z * fz)), 0.05, 2.5); return (4 * ( /* twice what would just do: early, not in the last moment */dx * rx + dz * rz + (w.x * rx + w.z * rz) * t)) / (t * t); };
    let n = b.next; if (n && (!same(g, n, b.nextId) || b.hit.has(n.id) || Number.isNaN(need(n.pos, n.vel)))) n = b.next = null; if (n) { aim = n.pos; mv = n.vel; } else if (b.mark && !b.mark.v && !Number.isNaN(need(b.mark.pos, Z0))) aim = b.mark.pos;
    if (!aim && b.tick % 6 === 0) { let best = 110; for (const o of g.vehicles.list) { if (o === b.owner || o.wrecked || b.hit.has(o.id) || Math.abs(o.pos.y - p.y) > 5) continue; const on = (o.pos.x - p.x) * fx + (o.pos.z - p.z) * fz; if (on > 2 && on < best && Math.abs(need(o.pos, o.vel)) < BALL.lean * 1.4) { best = on; b.next = o; b.nextId = o.id; } } }
    if (aim) a = clamp(need(aim, mv), -BALL.lean, BALL.lean);
    else { if (b.tick % 6 === 1) { const l = g.world.nearestLane?.(p, 11); if (l) { g.world.laneAt(l.lane, l.s, AT); const k = AT.dir.x * fx + AT.dir.z * fz, h = Math.hypot(AT.dir.x, AT.dir.z) || 1; b.way = Math.abs(k) > 0.6 * h ? { x: (AT.dir.x / h) * Math.sign(k), y: 0, z: (AT.dir.z / h) * Math.sign(k) } : null; } else b.way = null; } if (b.way) a = clamp((b.way.x * rx + b.way.z * rz) * sp * 3, -BALL.lean, BALL.lean); }
    a = this.stay(b, a, rx, rz);
    const down = b.t > 0.3 && up > 0.12 && up < 4 ? 60 * dt : 0; v.x += rx * a * dt; v.z += rz * a * dt; { const k = sp / (Math.hypot(v.x, v.z) || 1); v.x *= k; v.z *= k; } /* it turns, it does not get faster */ v.y -= down; b.body.setLinvel(v, true);
  }
  /** The player's ball stays in the picture: it is the joke of the weapon that one sees it. In front of the bonnet for the first metres; then it may bend, but it goes along when the car turns. Looked at a third of a second ahead, from the car. */
  private stay(b: Ball, a: number, rx: number, rz: number): number {
    const o = b.owner, S = BALL.show; if (!isPlayer(b.by) || !same(this.g, o, b.by) || o.wrecked) return a; const x = b.p.x - o.pos.x, z = b.p.z - o.pos.z, on = x * o.fwd.x + z * o.fwd.z; if (on < 1 || on > S.far) return a;
    const left = this.g.settings?.v.leftHanded === true, T = 0.33, w = clamp(o.ang?.y ?? 0, -1.6, 1.6) * T, c = Math.cos(w), s = Math.sin(w), fx = o.fwd.x * c + o.fwd.z * s, fz = o.fwd.z * c - o.fwd.x * s, X = x + (b.v.x - o.vel.x) * T, Z = z + (b.v.z - o.vel.z) * T, u = X * fx + Z * fz, side = -X * fz + Z * fx; if (u < 2) return a;
    const R = S.aside[left ? 0 : 1] * u, L = -S.aside[left ? 1 : 0] * u, near = on < S.free, to = near ? clamp(side, -1.1, 1.1) : clamp(side, L, R), q = (to - side) * 2 / (T * T) * (rx * -fz + rz * fx);
    return to === side ? a : clamp(a + q, -S.hold, S.hold);
  }
  /** Houses stand on boxes of their own: asked directly, so that a wall that is out already lets the ball in. */
  private house(b: Ball, sp: number): boolean {
    const { g } = this, p = b.p; b.beside = false; for (const h of g.houses?.list ?? []) { if (h.stage > 1) continue; const x = p.x - h.pos.x, z = p.z - h.pos.z; if (x * x + z * z > 900) continue; const c = Math.cos(h.heading), s = Math.sin(h.heading), far = Math.max(Math.abs(c * x - s * z) - h.hx, Math.abs(s * x + c * z) - h.hz) - BALL.r; if (far > 4) continue; b.beside = true; if (far > 0.5) continue;
      const at = { x: p.x + (b.v.x / sp) * 0.5, y: p.y, z: p.z + (b.v.z / sp) * 0.5 }; if (g.houses.strike(at, { x: b.v.x / sp, y: 0, z: b.v.z / sp }, BALL.r + 0.35, sp, b.by, 'shot')) { this.halt(b, at, sp); return true; } } return false;
  }
  private cars(b: Ball, sp: number, dt: number): void {
    for (const v of this.g.vehicles.list) { // looked at in two places of the step: at 95 m/s it moves a metre and a half
      if (v === b.owner && v.id === b.by) continue; const at = b.hit.get(v.id); if (at !== undefined && b.t - at < BALL.again) continue; const s = v.mods.scale, dy = v.pos.y + v.def.half.y * s - b.p.y; if (Math.abs(dy) > v.def.half.y * s + BALL.r + 0.2) continue;
      for (const k of [0.5, 0]) { const x = v.pos.x - (b.p.x - b.v.x * dt * k), z = v.pos.z - (b.p.z - b.v.z * dt * k); if (x * x + z * z > 100) break; const sx = Math.max(0, Math.abs(x * v.right.x + z * v.right.z) - v.def.half.x * s), sz = Math.max(0, Math.abs(x * v.fwd.x + z * v.fwd.z) - v.def.half.z * s); if (sx * sx + sz * sz > BALL.r * BALL.r) continue; this.pin(b, v, sp, x, z); break; }
    }
  }
  /** Out of the lane, always: up, a little along, and to the side on which it already stands. */
  private pin(b: Ball, v: Vehicle, sp: number, x: number, z: number): void {
    const { g } = this, fx = b.v.x / sp, fz = b.v.z / sp, rx = -fz, rz = fx, lat = x * rx + z * rz, side = Math.abs(lat) > 0.15 ? Math.sign(lat) : b.pins % 2 ? 1 : -1, hero = isHero(v), h = Math.max(0.42, Math.min(1, heft(v))), fresh = !v.wrecked, at = { x: b.p.x + x * 0.5, y: b.p.y + 0.1, z: b.p.z + z * 0.5 }, f = clamp(sp / 24, 0.8, 3); b.hit.set(v.id, b.t); const had = v.health;
    unhitch(g, v, b.by); g.vehicles.damage(v, at, { x: fx, y: 0.1, z: fz }, hero ? 1.4 : f);
    if (hero) { const soft = gentle(g, v, b.by) ? 0.3 : 1, D = BALL.rival.dv * soft; shove(g, v, rx * side * D * 0.8 - v.vel.x * 0.25 * soft, D * 0.45, rz * side * D * 0.8 - v.vel.z * 0.25 * soft, b.by); v.stun = Math.max(v.stun, 0.5 * soft); if (fresh) { v.health = had - BALL.rival.harm * soft; /* all of it: dents and all */ if (v.health <= 0.02) { if (gentle(g, v, b.by)) finishOff(g, v, b.by, 1); else g.vehicles.wreck(v, b.by, 'weapon', f); } } }
    else { const P = BALL.pin, on = Math.max(0, sp * P.on - (v.vel.x * fx + v.vel.z * fz)); shove(g, v, (rx * side * P.side + fx * on) * h, P.up * h, (rz * side * P.side + fz * on) * h, b.by); const r = g.rng.range(-1, 1); spin(v, fz * 3 * h, r * 4 * h, -fx * 3 * h); if (fresh) g.vehicles.wreck(v, b.by, 'weapon', f); }
    const keep = v.heavy ? 0.8 : 0.96; b.v.x *= keep; b.v.z *= keep; b.body.setLinvel(b.v, true); if (fresh) b.pins++;
    g.audio.play('ball_hit', { pos: at, vol: 0.95, rate: 0.95 + g.rng.next() * 0.25 }); if (fresh) g.audio.play('bowl', { pos: at, vol: 0.85, rate: 1 + 0.05 * Math.min(6, b.pins) }); g.fx.burst('sparks', at, { power: 1.6, count: 24, vel: { x: b.v.x * 0.3, y: 3, z: b.v.z * 0.3 } }); g.fx.shake(0.22, at); if (fresh && b.by === PLAYER) this.call(b);
  }
  /** SPARE and STRIKE are said and paid by the score (score/score.ts), which counts the pins of every ball. Here only the hand and the stands. */
  private call(b: Ball): void { const s = b.pins >= BALL.strike ? 2 : b.pins >= BALL.spare ? 1 : 0; if (s <= b.said) return; b.said = s; if (s === 2) this.g.audio.play('applause', { vol: 0.7 }); this.g.haptics.pulse(0.5 + 0.2 * s, 40 + 25 * s); }

  // ---------------------------------------------------------------- pictures
  /** How big it is drawn: it grows out of nothing in a tenth of a second, and one that has rolled for five seconds, 300 metres away, shrinks. Below 0: cracked so many seconds ago. */
  private size(b: Ball): number { return b.done >= 0 ? -Math.max(0.001, b.t - b.done) : BALL.r * clamp(0.35 + b.t * 7, 0, 1) * clamp((BALL.life - b.t) / BALL.fade, 0, 1); }
  /** Puts the two halves of ball k where they are `age` seconds after the crack at p, or takes them away. */
  private split(k: number, p: THREE.Vector3 | null, q?: THREE.Quaternion, age = 0): void { const y = p ? floorAt(this.g, p.x, p.z, p.y - 0.5) : 0; for (const s of [0, 1]) { const m = this.halves[k * 2 + s]; if (!m) continue; m.visible = !!p; if (p) tumble(m, s ? 1 : -1, p, q!, age, y); } }
  draw(_dt: number, alpha: number): void { if (this.ending) this.reset(); for (const b of this.balls) { const s = this.size(b); b.mesh.visible = s > 0; if (s < 0) { this.split(b.slot, b.now, b.rn, -s + alpha / 60); continue; } b.mesh.position.lerpVectors(b.was, b.now, alpha); b.mesh.quaternion.slerpQuaternions(b.rw, b.rn, alpha); b.mesh.scale.setScalar(Math.max(0.001, s)); } }
  /** For the tape (replay/tape.ts): both balls, eight numbers each, size 0 = none. A ball keeps its place in the row as long as it lives. */
  note(o: Float32Array, at: number): void { for (let k = 0; k < BALL.most; k++) { const b = this.balls.find((q) => q.slot === k), i = at + k * BALL_TAPE; if (!b) { o[i + 3] = 0; continue; } const p = b.now, q = b.rn; o[i] = p.x; o[i + 1] = p.y; o[i + 2] = p.z; o[i + 3] = this.size(b); o[i + 4] = q.x; o[i + 5] = q.y; o[i + 6] = q.z; o[i + 7] = q.w; } }
  private ghosts: THREE.Mesh[] = [];
  /** The replay shows what note() wrote down, t of the way from place a to place b. null = the film is over. */
  show(o: Float32Array | null, a = 0, b = 0, t = 0): void {
    for (let k = 0; k < BALL.most; k++) this.split(k, null); if (!o) { for (const m of this.ghosts) if (m) { m.visible = false; if (!this.balls.some((q) => q.mesh === m)) this.free.push(m); } this.ghosts.length = 0; for (const q of this.balls) q.mesh.visible = true; return; } for (const q of this.balls) q.mesh.visible = false; if (!this.root.parent) return;
    for (let k = 0; k < BALL.most; k++) { const i = a + k * BALL_TAPE, j = b + k * BALL_TAPE; if (!(o[i + 3] > 0)) { if (this.ghosts[k]) this.ghosts[k].visible = false; if (o[i + 3] < 0) this.split(k, AX.set(o[i], o[i + 1], o[i + 2]), DQ.set(o[i + 4], o[i + 5], o[i + 6], o[i + 7]), -o[i + 3] + (o[j + 3] < o[i + 3] ? (o[i + 3] - o[j + 3]) * t : 0)); continue; } const m = (this.ghosts[k] ??= this.free.pop() ?? this.balls.find((q) => q.mesh.parent && !this.ghosts.includes(q.mesh))?.mesh ?? this.make()); m.visible = true; const u = o[j + 3] > 0 && Math.hypot(o[j] - o[i], o[j + 2] - o[i + 2]) < 9 ? t : 0; m.position.set(o[i], o[i + 1], o[i + 2]).lerp(AX.set(o[j], o[j + 1], o[j + 2]), u); m.quaternion.set(o[i + 4], o[i + 5], o[i + 6], o[i + 7]); if (u) m.quaternion.slerp(DQ.set(o[j + 4], o[j + 5], o[j + 6], o[j + 7]), u); m.scale.setScalar(o[i + 3] + (o[j + 3] - o[i + 3]) * u); }
  }
  private drop(b: Ball): void { const i = this.balls.indexOf(b); if (i < 0) return; this.balls.splice(i, 1); const ph = this.g.physics; ph.untag(b.col); ph.world.removeRigidBody(b.body); b.mesh.visible = false; this.split(b.slot, null); if (b.mesh.parent) this.free.push(b.mesh); b.hit.clear(); }
  reset(): void { this.ending = false; while (this.balls.length) this.drop(this.balls[0]); }
}

/** One half of a cracked ball: back from the wall and out to its side, a turn or two in the air, two small hops, and then it rocks like a bowl with the broken side up. It is sunk before it goes. */
function tumble(m: THREE.Mesh, s: number, p: THREE.Vector3, q: THREE.Quaternion, t: number, floor: number): void {
  const r = BALL.r, f = (1 - Math.exp(-1.9 * t)) / 1.9, G = 20, h = Math.max(0, p.y - floor - r), u = 5.2, a = (u + Math.sqrt(u * u + 2 * G * h)) / G, u2 = 3, b = a + (2 * u2) / G, k = clamp(t / b, 0, 1), e = k * k * (3 - 2 * k), rest = Math.max(0, t - a), y = t < a ? h + u * t - (G / 2) * t * t : t < b ? u2 * (t - a) - (G / 2) * (t - a) ** 2 : 0;
  T3.set(s * (0.1 + (2.6 + 0.5 * s) * f), 0, (2.9 - 0.6 * s) * f).applyQuaternion(q); m.position.set(p.x + T3.x, floor + r * 0.98 + Math.max(0, y) - Math.max(0, t - BALL.sink) * 1.9, p.z + T3.z); m.scale.setScalar(r);
  E3.set(0.55 * Math.exp(-1.5 * rest) * Math.sin(rest * 8.5) * k, s * 2.4 * f, -s * (Math.PI / 2 + Math.PI * 2) * e + 0.4 * Math.exp(-1.3 * rest) * Math.sin(rest * 7.1 + 1) * k * s, 'YXZ'); m.quaternion.setFromEuler(E3).premultiply(q);
}
const T3 = new THREE.Vector3(), E3 = new THREE.Euler();
const cut: THREE.BufferGeometry[] = [];
/** Half of the ball, cut from pole to pole: s = 1 the one on the right (+X), with a rough break that shows its pale core. About 700 triangles each, together no more than the whole one. */
function half(s: number): THREE.BufferGeometry {
  if (cut[s]) return cut[s]; const g = shape(), P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array, C = g.attributes.aCol.array as Uint8Array, M = g.attributes.aMat.array as Uint8Array, I = g.index!.array, w = s ? 1 : -1, p: number[] = [], n: number[] = [], c: number[] = [], m: number[] = [], ix: number[] = [], at = new Map<number, number>();
  const put = (i: number): number => { let k = at.get(i); if (k === undefined) { k = p.length / 3; at.set(i, k); const x = P[i * 3] * w < 0 ? 0 : P[i * 3]; /* what reaches over the cut ends at it */ p.push(x, P[i * 3 + 1], P[i * 3 + 2]); n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); c.push(C[i * 4], C[i * 4 + 1], C[i * 4 + 2], C[i * 4 + 3]); m.push(M[i * 4], M[i * 4 + 1], 0, 0); } return k; };
  for (let i = 0; i < I.length; i += 3) if ((P[I[i] * 3] + P[I[i + 1] * 3] + P[I[i + 2] * 3]) * w > 0.02) ix.push(put(I[i]), put(I[i + 1]), put(I[i + 2]));
  const K = 26, ring = [0, 0.42, 0.46, 0.93, 0.995], col = [[232, 214, 176], [214, 188, 146], [120, 22, 34], [92, 10, 22], [60, 6, 16]], o = p.length / 3; // the break: a pale heart, dark red round it, and no plane at all
  ring.forEach((r, j) => { for (let i = 0; i < K; i++) { const a = (i / K) * Math.PI * 2, y = Math.sin(a) * r, z = Math.cos(a) * r, d = j === 4 ? 0 : (0.07 * Math.sin(y * 9 + 1.3) * Math.cos(z * 7.5) + 0.03 * Math.sin(a * 5 + j)) /* the same hills on both, one the other way round */; p.push(d, y, z); n.push(-w, 0, 0); const q = 0.82 + 0.18 * Math.sin(a * 7 + j * 2); c.push(col[j][0] * q, col[j][1] * q, col[j][2] * q, 215); m.push(Kind.MATTE, 30, 0, 0); if (j) { const e = o + j * K + i, f = o + j * K + ((i + 1) % K), a0 = e - K, b0 = f - K; if (w > 0) ix.push(a0, b0, e, b0, f, e); else ix.push(a0, e, b0, b0, e, f); } } });
  for (let i = ix.length - (ring.length - 1) * K * 6; i < ix.length; i += 3) { const [a, b, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], x = (p[b + 1] - p[a + 1]) * (p[d + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[d + 1] - p[a + 1]); if (x * w > 0) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } } // it looks out of the cut
  const h = new THREE.BufferGeometry(), L = p.length / 3; h.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); h.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); h.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(c), 4, true)); h.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(m), 4)); h.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(L * 2), 2)); h.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(L * 4), 4)); h.setIndex(ix); return (cut[s] = h);
}
let geo: THREE.BufferGeometry | null = null;
/** A ball of radius 1: dark red with lighter clouds in it, a cream stripe so that one sees it turn, three finger holes. 1,200 triangles. */
export function shape(): THREE.BufferGeometry {
  if (geo) return geo; const p: number[] = [], n: number[] = [], c: number[] = [], m: number[] = [], ix: number[] = [], U = 30, W = 16, RED = [150, 18, 30], DEEP = [84, 6, 18], PINK = [206, 58, 62], CREAM = [236, 222, 190];
  const put = (x: number, y: number, z: number, r: number, k: readonly number[], gloss: number): number => { p.push(x * r, y * r, z * r); n.push(x, y, z); c.push(k[0], k[1], k[2], 240); m.push(Kind.MATTE, gloss, 0, 0); return p.length / 3 - 1; }, mix = (a: number[], b: number[], t: number): number[] => a.map((q, i) => Math.round(q + (b[i] - q) * t));
  const cloud = (x: number, y: number, z: number): number => 0.5 + 0.5 * Math.sin(x * 4.1 + 2.6 * Math.sin(y * 3.3 + z * 2.1) + z * 2.7);
  // rings from the pole with the holes to the other one; the stripe has edges of its own so that it stays sharp
  const rows: [number, boolean][] = []; for (let j = 0; j <= W; j++) { const a = (j / W) * Math.PI, s = a > 1.9 && a < 2.2; if (!s) rows.push([a, false]); if (a < 1.9 && ((j + 1) / W) * Math.PI >= 1.9) rows.push([1.9, false], [1.9, true], [2.12, true], [2.12, false]); } rows.sort((a, b) => a[0] - b[0] || (a[0] < 2 ? Number(a[1]) - Number(b[1]) : Number(b[1]) - Number(a[1])));
  rows.forEach(([a, s], j) => { for (let i = 0; i <= U; i++) { const f = (i / U) * Math.PI * 2, x = Math.sin(a) * Math.cos(f), y = Math.cos(a), z = Math.sin(a) * Math.sin(f), k = cloud(x, y, z); put(x, y, z, 1, s ? CREAM : k > 0.5 ? mix(RED, PINK, (k - 0.5) * 1.5) : mix(RED, DEEP, (0.5 - k) * 2), 225); if (j && i) { const q = j * (U + 1) + i, o = q - U - 1; ix.push(o - 1, o, q - 1, o, q, q - 1); } } });
  // the holes: dark wells with a bright worn edge, lying a hair above the skin
  for (const [t, f, r] of [[0.3, 1.1, 0.125], [0.3, 2.04, 0.125], [0.36, 4.71, 0.15]]) { const C = new THREE.Vector3(Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)), A = new THREE.Vector3(1, 0, 0).cross(C).normalize(), B = C.clone().cross(A), N = 14, w = new THREE.Vector3(), mid = put(C.x, C.y, C.z, 1.006, [4, 2, 4], 20), at = (q: number, i: number, k: readonly number[]): number => { const a = (i / N) * Math.PI * 2; w.copy(C).addScaledVector(A, Math.cos(a) * r * q).addScaledVector(B, Math.sin(a) * r * q).normalize(); return put(w.x, w.y, w.z, 1.006, k, 40); };
    const ring = [0, 1, 2].map((q) => Array.from({ length: N + 1 }, (_, i) => at([0.86, 0.86, 1.08][q], i, q ? [224, 96, 96] : [4, 2, 4]))); for (let i = 0; i < N; i++) ix.push(mid, ring[0][i], ring[0][i + 1], ring[1][i], ring[2][i], ring[2][i + 1], ring[1][i], ring[2][i + 1], ring[1][i + 1]); }
  // every face looks outwards, whichever way it was written down
  const g = new THREE.BufferGeometry(); for (let i = 0; i < ix.length; i += 3) { const [a, b, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2]; if ((uy * vz - uz * vy) * p[a] + (uz * vx - ux * vz) * p[a + 1] + (ux * vy - uy * vx) * p[a + 2] < 0) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  const N = p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(c), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(m), 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(N * 4), 4)); g.setIndex(ix); return (geo = g);
}
