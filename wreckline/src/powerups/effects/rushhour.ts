/**
 * RUSH HOUR: every pod near the victim turns angry and drives at them. Pods only know roads: leave the road and they give up.
 *
 * HOOK FOR TRAFFIC. Traffic has no "hunt this car" order yet, so this module does it from outside: it runs right after traffic in the step order and
 * overwrites the speed and the turning of each hired pod (body.setLinvel / setAngvel). Traffic keeps tracking the pod's place on the lanes and takes
 * over again the moment we stop. If traffic ever grows a `hunt(v, victim, seconds)`, call it in `hire` and drop `steer`.
 */
import * as THREE from 'three';
import type { ActorId, V3, Vehicle } from '../../core/types';
import { approach, clamp, headingOf, wrapPi } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { nameOf, isHero, isPlayer, rivalOf, same, type Ctx, type EndReason } from '../kit';
import { dials, EYES, pose } from '../art';
import { Base } from './base';

const T = TUNE.rushhour, P = new THREE.Vector3(), Q = new THREE.Quaternion(), O = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4(), LV: V3 = { x: 0, y: 0, z: 0 }, AV: V3 = { x: 0, y: 0, z: 0 };
interface Hired { v: Vehicle; id: ActorId; u: number; w: number; glow: number; t: number; off: number; lost: number }

export class RushHour extends Base {
  readonly id = 'rushhour' as const; override readonly tied = false;
  victim: Vehicle; private victimId: ActorId; readonly pods: Hired[] = []; private tick = 0; private eyes: THREE.InstancedMesh; private mark: THREE.Mesh; private onRoad = true; private honk = 0; private hits = 0; private been = new Set<ActorId>();
  static target(c: Ctx, v: Vehicle): Vehicle | null {
    const t = rivalOf(c.g, v, T.range), n = t ? RushHour.crowd(c, v, t) : 0; return n > 0 ? t : null;
  }
  static crowd(c: Ctx, owner: Vehicle, t: Vehicle): number { let n = 0; for (const o of c.g.vehicles.list) if (o !== t && o !== owner && RushHour.fit(o) && Math.hypot(o.pos.x - t.pos.x, o.pos.z - t.pos.z) < T.range) n++; return n; }
  private static fit(o: Vehicle): boolean { return o.kind === 'traffic' && !o.loose && !o.wrecked; }
  constructor(c: Ctx, v: Vehicle, t: Vehicle) { super(c, v); this.victim = t; this.victimId = t.id; this.left = POWER.rushhour.seconds; this.eyes = c.art.take('eyes') as THREE.InstancedMesh; this.mark = c.art.take('mark'); dials(this.mark).uCol.value.set(0xff2810); if (isPlayer(t.id)) c.say(t, 'RUSH HOUR', `from ${nameOf(c.g, v.id)}. ${POWER.rushhour.warn}`, 'bad'); }
  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, t = this.victim; this.tick++; if (this.left <= 0) { this.over = 'time'; return; } if (!same(g, t, this.victimId) || t.wrecked) { this.over = 'done'; return; }
    if (this.tick % 12 === 1) { const n = g.world.nearestLane(t.pos, 30); const was = this.onRoad; this.onRoad = !!n && n.dist < (isPlayer(t.id) ? T.road - 3.2 : T.road); if (was && !this.onRoad && isPlayer(t.id) && this.pods.length) { this.c.say(t, 'SHAKEN OFF', 'They do not do pavements', 'good'); this.over = 'done'; return; } this.hire(); }
    for (let i = this.pods.length - 1; i >= 0; i--) { const p = this.pods[i], v = p.v; if (!same(g, v, p.id) || v.loose || v.wrecked) { this.fire(i); continue; } this.steer(p, dt); if (p.lost > 1) this.fire(i); }
    if ((this.honk -= dt) <= 0 && this.pods.length) { this.honk = g.rng.range(0.12, 0.4); g.events.emit('honk', { v: g.rng.pick(this.pods).v }); }
  }
  private hire(): void {
    const { g } = this.c; if (!this.onRoad) return;
    for (const v of g.vehicles.list) { if (this.pods.length >= T.max) return; if (v === this.victim || v === this.owner || this.been.has(v.id) || !RushHour.fit(v) || Math.hypot(v.pos.x - this.victim.pos.x, v.pos.z - this.victim.pos.z) > T.range || Math.abs(v.pos.y - this.victim.pos.y) > 14) continue; this.been.add(v.id); this.pods.push({ v, id: v.id, u: Math.max(0, v.fwdSpeed), w: 0, glow: v.glow, t: 0, off: g.rng.range(-1.2, 1.2), lost: 0 }); v.glow = 0xff2810; g.vehicles.credit(v, this.ownerId); }
  }
  private fire(i: number): void { const p = this.pods[i]; if (same(this.c.g, p.v, p.id)) p.v.glow = p.glow; this.pods.splice(i, 1); }
  /** Point it at where the victim is going to be, and floor it. */
  private steer(p: Hired, dt: number): void {
    const { g } = this.c, v = p.v, t = this.victim, b = v.body; p.t += dt; if (this.tick % 45 === 0) g.vehicles.credit(v, this.ownerId);
    const big = v.def.half.z > 3, top = big ? T.truck : T.speed, dx0 = t.pos.x - v.pos.x, dz0 = t.pos.z - v.pos.z, d0 = Math.hypot(dx0, dz0), lead = clamp(d0 / (p.u + Math.max(0, -(t.vel.x * dx0 + t.vel.z * dz0) / (d0 || 1)) + 6), 0, 1.6);
    let tx = t.pos.x + t.vel.x * lead + t.right.x * p.off, tz = t.pos.z + t.vel.z * lead + t.right.z * p.off; if (d0 < 9) { tx = t.pos.x + t.vel.x * 0.15; tz = t.pos.z + t.vel.z * 0.15; }
    const e = wrapPi(headingOf(tx - v.pos.x, tz - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)), behind = Math.abs(e) > 1.9 && d0 > 18;
    if ((this.tick + v.id) % 15 === 0) { const n = g.world.nearestLane(v.pos, 24); p.lost = !this.onRoad || !n || n.dist > T.road + 3 || (behind && p.t > 2.5) ? p.lost + 0.5 : 0; }
    if (!this.onRoad) return;                                                                                  // it does not know that place: back to normal driving
    const maxW = big ? 0.75 : T.turn, wantU = Math.abs(e) > 0.8 ? 9 : top; p.u = approach(Math.max(p.u, 0), wantU, (wantU > p.u ? 11 : 16) * dt); p.w = approach(p.w, clamp(e * 2.6, -maxW, maxW) * Math.min(1, p.u / 5), 6 * dt);
    const h = Math.hypot(v.fwd.x, v.fwd.z) || 1, cx = v.fwd.x / h, cz = v.fwd.z / h; b.linvel(LV); if (v.fwdSpeed < p.u - 7) p.u = Math.max(0, v.fwdSpeed + 7);
    LV.x = cx * (p.u + 0.06); LV.z = cz * (p.u + 0.06); b.setLinvel(LV, true); b.angvel(AV); AV.y = p.w; b.setAngvel(AV, true); v.rig.indicator = 2; v.rig.brakeLight = false; v.rig.steer = clamp(p.w * 0.35, -0.5, 0.5);
  }
  /** Somebody hired met the victim. */
  bang(a: Vehicle, b: Vehicle | null): void { const o = a === this.victim ? b : b === this.victim ? a : null; if (o && this.been.has(o.id)) { this.hits++; this.c.pay(this.ownerId, this.hits > 1 ? `PEAK TRAFFIC x${this.hits}` : 'PEAK TRAFFIC', isHero(this.victim) ? 260 : 120, this.victim.pos); } }
  draw(_dt: number, alpha: number): void {
    const cam = this.c.g.gfx.camera.position, wob = Math.sin(this.t * 22) * 0.06; let n = 0;
    for (const p of this.pods) { if (n >= EYES) break; const v = p.v; pose(v, alpha, P, Q); const top = v.def.half.y * 2 + 0.75, d = Math.hypot(cam.x - P.x, cam.z - P.z), s = Math.min(1, p.t * 5) * (1.7 + Math.min(1.6, d * 0.02)); O.set(0, top + s * 0.18, -v.def.half.z * 0.25).applyQuaternion(Q).add(P); this.eyes.setMatrixAt(n++, M.compose(O, Q, S.set(s * (1 + wob), s * 0.56 * (1 - wob), s))); }
    this.eyes.count = n; this.eyes.instanceMatrix.needsUpdate = true; pose(this.victim, alpha, P, Q); this.mark.position.set(P.x, P.y + 0.12, P.z); this.mark.scale.setScalar(4.4 + Math.sin(this.t * 9) * 0.25); dials(this.mark).uK.value = this.onRoad ? 1 : 0.3;
  }
  threatens(v: Vehicle): boolean { return v === this.victim && this.pods.length > 0; }
  end(_why: EndReason): void { for (let i = this.pods.length - 1; i >= 0; i--) this.fire(i); this.eyes.count = 0; this.c.art.put(this.eyes); this.c.art.put(this.mark); this.been.clear(); }
}
