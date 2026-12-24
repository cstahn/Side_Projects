import * as THREE from 'three';
import type { Game, ICameraRig } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { V3 } from '../core/types';
import { MINE, U } from './midnight';
import type { Car } from '../vehicle/sim';
import { clamp, damp, headingOf, lerp, slerp, smooth, wrapPi } from '../core/math';
import { GEOM } from '../vehicle/defs';

const noise = (t: number, s: number) => Math.sin(t * 1.0 + s) * .5 + Math.sin(t * 2.3 + s * 1.7) * .3 + Math.sin(t * 4.1 + s * 2.9) * .2;

/** Chase camera: low, close, swings wide in drifts, stretches on boost, and stays out of walls. */
export class CameraRig implements ICameraRig {
  readonly id = 'camera';
  mode: ICameraRig['mode'] = 'chase';
  look = { yaw: 0.6, pitch: 0.18, dist: 7 };
  focus: V3 | null = null;
  private trauma = 0; private kickV = new THREE.Vector3(); private yaw = 0; private dist = 6; private high = 2; private fov = 52; private snap = true; private t = 0; private spin = 0; private focusK = 0; private wreckYaw = 0;
  private p = new THREE.Vector3(); private at = new THREE.Vector3(); private q = { x: 0, y: 0, z: 0, w: 1 }; private o = { x: 0, y: 0, z: 0 }; private d = { x: 0, y: 0, z: 0 }; private roll = 0; private back = 1; private dipY = 0;
  /** Arena: seconds of ramming in reverse. The picture swings round to show what is about to be hit; the steering already fits it (modes/arena.ts). */ private backT = 0;
  /** Interpolated pose of the player this frame, for others that draw. */
  readonly target = new THREE.Vector3();

  /** What a bus needs on top of a car: metres further back, and metres higher so that the road can be seen over the roof. 0 for a normal car. */
  private long = 0; private tall = 0; private roof = 1.4; private sized = '';
  private measure(id: string, half: V3): void { if (id === this.sized) return; this.sized = id; this.roof = (GEOM[id]?.clear ?? 0.3) + half.y * 2; this.tall = clamp(Math.max(this.roof * 1.18 - 1.6, (this.roof - 2.6) * 8), 0, 2.3); /* the line over the roof meets the road 35 m ahead: an oncoming car is seen whole, whatever one drives */ this.long = Math.max(0, half.z - 2.75) * 1.4 + this.tall * 0.8; }

  constructor(private g: Game) {
    g.events.on('impact', (e) => { if (e.a === g.vehicles.player || e.b === g.vehicles.player) { const s = clamp(e.speed / 34, 0, 1); const k = e.a === g.vehicles.player ? 1 : -1; this.kickV.addScaledVector(new THREE.Vector3(e.normal.x, 0, e.normal.z), k * s * .5); } });
    g.events.on('land', (e) => { if (e.v === g.vehicles.player) this.dipY = -clamp(e.impact / 30, 0, .55); });
  }
  addShake(x: number): void { this.trauma = clamp(this.trauma + x, 0, 1); }
  kick(d: V3): void { this.kickV.x += d.x; this.kickV.y += d.y; this.kickV.z += d.z; }
  cut(): void { this.snap = true; (this.g.gfx as any).pipe && ((this.g.gfx as any).pipe.cut = true); }
  reset(): void { this.trauma = 0; this.kickV.set(0, 0, 0); this.focus = null; this.mode = 'chase'; this.cut(); }

  update(dt: number, realDt: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, v = g.vehicles.player; if (v) { const p = cam.position, d = Math.hypot(v.pos.x - p.x, v.pos.y - p.y, v.pos.z - p.z); U.uSee.value.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha) + .7, lerp(v.prevPos.z, v.pos.z, alpha), this.mode !== 'hood' && this.mode !== 'garage' && d > 2.5 && d < 32 ? 1 : 0); }
    if (!v) return; MINE.value.w = v.def.id === 'lastsupper' && !v.wrecked && v.speed > 7 && this.mode !== 'free' && this.mode !== 'garage' && this.mode !== 'menu' && this.mode !== 'orbit' ? -(1000.2 + lerp(v.prevPos.y, v.pos.y, alpha) + this.roof) : 0; /* the road can be seen through the ice cream */ if (this.mode === 'free') return;
    // in slow motion the camera keeps some of its own speed so it feels alive
    const cdt = Math.min(.05, lerp(dt, realDt, .35)), snap = this.snap; this.snap = false; this.t += realDt;
    const ip = this.target; ip.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(this.q, v.prevRot, v.rot, alpha);
    this.measure(v.def.id, v.def.half); const sp = v.speed, boost = v.boosting ? 1 : 0, big = v.mods.scale; let wantFov = 50, dist = 6, high = 2, aimUp = 1.05, wantYaw = this.yaw, rate = 7;
    const sp0 = v.speed; if (this.mode === 'garage' || this.mode === 'menu' || this.mode === 'orbit') {
      this.spin += realDt * (this.mode === 'orbit' ? (g.playing ? 1.05 : .35) : .09); /* crossing the line: a quick swing to the front of the car */ const y = this.mode === 'orbit' && !this.focus ? this.proud(ip, headingOf(v.fwd.x, v.fwd.z), realDt, snap) : this.look.yaw + (this.mode === 'orbit' ? this.spin : Math.sin(this.spin * 1.6) * (this.mode === 'garage' ? .5 : .42)) /* a slow swing, so the face of the car stays in the picture */, f = this.focus ?? ip, D = this.look.dist + (this.mode === 'orbit' && !this.focus ? this.long + (g.playing ? 0 : 1.1) : 0); /* garage and menu bring their own distance */
      let e = this.look.pitch, r = 1; if (this.mode !== 'garage') { this.o.x = f.x; this.o.y = f.y + 1.1; this.o.z = f.z; r = this.clear(this.tmpD(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)), D); if (r < .8) for (const q of [.5, .85, 1.2]) { const k = this.clear(this.tmpD(Math.sin(y) * Math.cos(q), Math.sin(q), Math.cos(y) * Math.cos(q)), D); if (k > r + .1) { r = k; e = q; if (k > .85) break; } } }
      const DD = Math.max(D * r, this.mode === 'orbit' ? 5.4 : 4.2); this.p.set(f.x + Math.sin(y) * Math.cos(e) * DD, f.y + .5 + Math.sin(e) * DD, f.z + Math.cos(y) * Math.cos(e) * DD); this.at.set(f.x, f.y + .62, f.z); this.fov = damp(this.fov, 38, 4, realDt); this.place(cam, snap || sp0 > 4 ? 99 : 6, realDt); return;
    }
    const vh = sp > 4 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z), fh = headingOf(v.fwd.x, v.fwd.z);
    if (this.mode === 'wreck') { this.wreckYaw += cdt * .55; wantYaw = vh + this.wreckYaw * .6; dist = 8.2 + this.long; high = 2.6 + this.tall * .4; wantFov = 48; rate = 3.2; aimUp = .7; if (this.focus) { wantYaw = headingOf(this.focus.x - ip.x, this.focus.z - ip.z); rate = 4.5; wantFov = 56; dist = 9.5; } } // nobody is steering: put what is coming down behind the car
    else {
      this.wreckYaw = 0; const rev = v.fwdSpeed < -3 && v.input.brake > 0 ? 1 : 0;
      // between where the car points and where it goes, so drifts show the side of the car
      const dv = wrapPi(vh - fh); wantYaw = fh + (rev ? 0 : clamp(dv, -.9, .9) * smooth(6, 22, sp) * .62); rate = lerp(4.5, 9, smooth(5, 45, sp)); if (v.grounded === 0) { wantYaw = vh; rate = 2.5; }
      // a tail that is a hammer wants to see the nail
      this.backT = !v.wrecked && (this.backT > 0 ? v.fwdSpeed < -3 : v.input.brake > 0.3 && v.fwdSpeed < -5) && (v as Car).feel.tailGive > 1 ? this.backT + cdt : 0; if (this.backT > .15 && this.mode !== 'hood') { wantYaw = fh + Math.PI; rate = 10; }
      const s = clamp(sp / 80, 0, 1); dist = (this.mode === 'far' ? 8.4 : 6.1) + this.long + s * .9 + boost * .75; high = (this.mode === 'far' ? 3 : 1.76) + this.tall - s * .25; aimUp += this.tall * .15; wantFov = 48 + s * 14 + boost * 9;
      // Nose against a wall at walking pace: from above, to see the way out.
      if ((this.pinT += cdt) > .12) { this.pinT = 0; let shut = false; if (sp < 7 && v.grounded > 1 && this.mode !== 'hood') { const f = v.fwd; this.s.x = v.pos.x; this.s.y = v.pos.y + .9; this.s.z = v.pos.z; shut = !!g.physics.ray(this.s, f, v.def.half.z + 5.5, Layer.WORLD | Layer.SETPIECE); } this.pinned = shut; }
      // The road falls away: up and over the roof, and look down with it, or the car hides the road and what comes up it. Uphill half as much the other way.
      this.hill = damp(this.hill, v.grounded > 1 && !v.wrecked ? clamp(v.fwd.y, -.32, .32) : v.grounded === 0 ? clamp(v.vel.y / Math.max(sp, 12), -.32, .1) : this.hill, 3.2, cdt); if (snap) this.hill = 0;
      this.pin = damp(this.pin, this.pinned ? 1 : 0, this.pinned ? 4 : 1.6, cdt); dist += this.pin * 2.6; high += this.pin * 4.2;
      if (this.mode === 'hood') { dist = -.35; high = 1.05; aimUp = 1.0; wantFov += 8; } else if (this.hill < 0) { const k = -this.hill; high += k * dist * 1.0 + smooth(.02, .16, k) * .55; }
    }
    if (snap) { this.yaw = wantYaw; this.dist = dist; this.high = high; this.fov = wantFov; }
    this.yaw += wrapPi(wantYaw - this.yaw) * (1 - Math.exp(-rate * cdt)); this.dist = damp(this.dist, dist * big, 3.5, cdt); this.high = damp(this.high, high * (1 + (big - 1) * .8), 4, cdt); this.fov = damp(this.fov, wantFov, boost ? 5 : 3, cdt);
    // Something big is coming down: the camera swings round the car until both are in the picture. The car stays where it was.
    this.focusK = damp(this.focusK, this.focus && this.mode !== 'hood' ? 1 : 0, this.focus ? 4 : 2.4, realDt); let lift = 0; if (this.focus) { const fx = this.focus.x - ip.x, fz = this.focus.z - ip.z, a = wrapPi(headingOf(fx, fz) - this.yaw), lim = this.mode === 'wreck' ? 3.2 : lerp(.8, .28, smooth(8, 30, sp)); /* at speed the road ahead comes first */ this.swing = Math.abs(a) > (this.mode === 'wreck' ? 9 : 2) ? 0 : clamp(a, -lim, lim); this.liftTo = clamp(Math.atan2(this.focus.y - ip.y, Math.hypot(fx, fz)) * .55, 0, .26); } if (this.focusK > .01) lift = this.liftTo * this.focusK;
    // A wreck in a corner: walk round it to the side with the best view.
    if (this.mode !== 'wreck') { this.aside = this.asideTo = 0; this.asideT = .25; } else { if ((this.asideT -= realDt) <= 0) { this.asideT = .3; this.o.x = ip.x; this.o.y = ip.y + 1.25 * big; this.o.z = ip.z; const e = .3, c = Math.cos(e), at = (y: number) => this.clear(this.tmpD(Math.sin(y) * c, Math.sin(e), Math.cos(y) * c), this.dist), Y = this.yaw + this.swing * this.focusK; if (at(Y + this.asideTo) < .8) { let best = -1, to = this.asideTo; for (const o of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) { const k = at(Y + o) - Math.abs(o) * .04; if (k > best + .05) { best = k; to = o; } } this.asideTo = to; } } this.aside = damp(this.aside, this.asideTo, 2.6, realDt); }
    const vy = this.yaw + this.swing * smooth(0, 1, this.focusK) + this.aside, sy = Math.sin(vy), cy = Math.cos(vy); this.dipY = damp(this.dipY, 0, 6, cdt);
    // keep out of walls: ray from the roof to the wanted spot
    this.o.x = ip.x; this.o.y = ip.y + 1.25 * big; this.o.z = ip.z; const wx = sy * this.dist, wy = this.high - 1.25, wz = cy * this.dist, L = Math.hypot(wx, wy, wz); this.d.x = wx / L; this.d.y = wy / L; this.d.z = wz / L;
    const free = this.mode === 'hood' ? 1 : this.clear(this.d, L);
    // something is in the way: look over it instead of crawling into the boot of the car. The lowest view that has room wins.
    let up = 0; if (free < .72 && this.mode !== 'hood') { let best = free; for (const e of sp > 9 && this.mode !== 'wreck' ? [.3, .5, .68] : [.45, .8, 1.1]) { /* driving: never so steep that the road ahead is gone */ const c = Math.cos(e), k = this.clear(this.tmpD(sy * c, Math.sin(e), cy * c), L); if (k > best + .12) { best = k; up = e; if (k > .85) break; } } }
    this.over = snap ? up : damp(this.over, up, up > this.over ? 9 : 2.2, cdt); if (this.over > .01) { const e = Math.max(this.over, Math.asin(clamp(wy / L, -1, 1))), c = Math.cos(e); this.d.x = sy * c; this.d.y = Math.sin(e); this.d.z = cy * c; }
    const k = this.mode === 'hood' ? 1 : this.over > .01 ? this.clear(this.d, L) : free; this.back = snap || k < this.back ? k : damp(this.back, k, 3, cdt); const reach = Math.max(L * this.back, Math.min((this.mode === 'wreck' ? 4.4 : 3.5) * big + this.long * .8, L));
    this.p.set(this.o.x + this.d.x * reach, this.o.y + this.d.y * reach + (1 - this.back) * .5 + this.dipY * .5, this.o.z + this.d.z * reach); const gy = g.world.groundY(this.p.x, this.p.z); if (this.p.y < gy + .55 && this.p.y > gy - 6 && ip.y > gy - 1.2) this.p.y = gy + .55; // not when the car itself is underneath (tunnels, under the pier)
    if (this.mode !== 'hood') (g.world as { horizon?: { under?: { pull(car: V3, cam: V3): void } } }).horizon?.under?.pull(ip, this.p); // into the sea with it
    const ahead = (2.2 + sp * .05) * (1 - .9 * clamp(this.over * 1.2 + this.pin, 0, 1)); /* looking down into an alley: the car in the middle, not at the lower edge */ this.at.set(ip.x - sy * ahead * (this.mode === 'wreck' ? .2 : 1), ip.y + aimUp * big + this.dipY + (this.mode === 'chase' || this.mode === 'far' ? this.hill * ahead * (this.hill < 0 ? 1.15 : .35) * (1 - clamp(this.over + this.pin, 0, 1)) : 0), ip.z - cy * ahead * (this.mode === 'wreck' ? .2 : 1));
    if (this.mode === 'hood') { const f = v.fwd, n = .3 + Math.max(0, v.def.half.z - 2.75), up = Math.max(0, this.roof - 2.6) * 1.8; this.p.set(ip.x + f.x * n, ip.y + 1.12 + up + f.y * n, ip.z + f.z * n); this.at.set(ip.x + f.x * (12 + n), ip.y + 1.0 + up * .8 + f.y * (12 + n), ip.z + f.z * (12 + n)); }
    if (lift > .001) this.at.y += Math.tan(lift) * Math.hypot(this.at.x - this.p.x, this.at.z - this.p.z);
    if (this.mode !== 'hood') { // whatever else is going on, the car stays in the picture
      const ax = this.at.x - this.p.x, az = this.at.z - this.p.z, ay = this.at.y - this.p.y, cx = ip.x - this.p.x, cz = ip.z - this.p.z, cyy = ip.y + .6 - this.p.y, off = wrapPi(Math.atan2(ax, az) - Math.atan2(cx, cz)), lim = .30, pa = Math.atan2(ay, Math.hypot(ax, az)), pc = Math.atan2(cyy, Math.hypot(cx, cz)), over = pa - pc;
      if (Math.abs(off) > lim || over > .36 || over < -.36) { const h = Math.atan2(cx, cz) + clamp(off, -lim, lim), e = pc + clamp(over, -.36, .36), D = Math.hypot(ax, ay, az), c = Math.cos(e); this.at.set(this.p.x + Math.sin(h) * c * D, this.p.y + Math.sin(e) * D, this.p.z + Math.cos(h) * c * D); }
    }
    this.roll = damp(this.roll, clamp(-v.latSpeed * .0035 - v.input.steer * smooth(15, 60, sp) * .022, -.07, .07), 4, cdt);
    this.place(cam, 0, realDt);
  }
  private proudY = 0; private proudTo = 0; private proudT = 0;
  /** The end of a run: a three-quarter view of the car from whichever side has room, swaying a little. Never against a wall, never a screen full of door. */
  private proud(ip: V3, h: number, dt: number, snap: boolean): number {
    if ((this.proudT -= dt) <= 0 || snap) { this.proudT = .5; this.o.x = ip.x; this.o.y = ip.y + 1.1; this.o.z = ip.z; const D = this.look.dist + this.long, c = Math.cos(.16), s = Math.sin(.16); let best = -1; for (const o of [2.45, -2.45, 2.05, -2.05, 2.85, -2.85, 1.5, -1.5, .75, -.75, 0]) { const y = h + o, k = this.clear(this.tmpD(Math.sin(y) * c, s, Math.cos(y) * c), D, Layer.WORLD | Layer.SETPIECE | Layer.PROP) - (Math.abs(wrapPi(y - this.proudTo)) < .3 ? 0 : .06) - (this.crowded(ip, Math.sin(y), Math.cos(y), D) ? .5 : 0) - this.covered(ip, y, D) * .3; if (k > best + .02) { best = k; this.proudTo = y; if (k > .9) break; } } }
    if (snap) this.proudY = this.proudTo; this.proudY += clamp(wrapPi(this.proudTo - this.proudY) * 2.2, -1.5, 1.5) * dt; return this.proudY + Math.sin(this.spin * .8) * .22;
  }
  /** How many ends of the car (0..2) stand behind something: a lamp post is fine in front of the door, a phone box in front of the boot is not. */
  private covered(ip: V3, y: number, D: number): number {
    const v = this.g.vehicles.player, w = v.def.half.z * .85, P = this.g.physics; let n = 0;
    for (const e of [-1, 1]) { this.s.x = ip.x + v.fwd.x * w * e; this.s.y = ip.y + .9; this.s.z = ip.z + v.fwd.z * w * e; const x = ip.x + Math.sin(y) * D - this.s.x, z = ip.z + Math.cos(y) * D - this.s.z, h = .16 * D - .4, l = Math.hypot(x, h, z) || 1; const hit = P.ray(this.s, this.tmpD(x / l, h / l, z / l), l - .3, Layer.WORLD | Layer.SETPIECE | Layer.PROP); if (hit) n++; }
    return n;
  }
  /** Another car, or what is left of it, between the lens and the hero of the picture. */
  private crowded(ip: V3, x: number, z: number, D: number): boolean { for (const o of this.g.vehicles.list) { if (o === this.g.vehicles.player) continue; const dx = o.pos.x - ip.x, dz = o.pos.z - ip.z, a = dx * x + dz * z; if (a > 0 && a < D + 3 && Math.abs(dx * z - dz * x) < 2.6 + a * .1 && Math.abs(o.pos.y - ip.y) < 3) return true; } return false; }
  private hill = 0; private over = 0; private pin = 0; private pinT = 0; private pinned = false; private swing = 0; private liftTo = 0; private aside = 0; private asideTo = 0; private asideT = 0; private e = { x: 0, y: 0, z: 0 }; private s = { x: 0, y: 0, z: 0 };
  private tmpD(x: number, y: number, z: number): V3 { this.e.x = x; this.e.y = y; this.e.z = z; return this.e; }
  /** How much of the way from the roof of the car (this.o) along d is open, 0.1..1. Three rays as wide as the picture near the lens, so posts and corners count too. */
  private clear(d: V3, L: number, what: number = Layer.WORLD | Layer.SETPIECE): number {
    const P = this.g.physics, h = Math.hypot(d.x, d.z) || 1, rx = -d.z / h, rz = d.x / h; let k = 1;
    for (const o of [0, -.42, .42]) { this.s.x = this.o.x + rx * o; this.s.y = this.o.y; this.s.z = this.o.z + rz * o; const hit = P.ray(this.s, d, L + .4, what); if (hit) k = Math.min(k, clamp((hit.dist - .4) / L, .1, 1)); }
    return k;
  }
  private place(cam: THREE.PerspectiveCamera, ease: number, dt: number): void {
    if (ease && ease < 90) cam.position.lerp(this.p, 1 - Math.exp(-ease * dt)); else cam.position.copy(this.p);
    this.kickV.multiplyScalar(Math.exp(-7 * dt)); cam.position.add(this.kickV);
    const set = this.g.settings.v.shake, s = this.trauma * this.trauma * set, T = this.t * 22; cam.up.set(0, 1, 0); cam.lookAt(this.at);
    if (s > .0005) { cam.position.x += noise(T, 1) * s * .30; cam.position.y += noise(T, 5) * s * .26; cam.position.z += noise(T, 9) * s * .30; cam.rotateX(noise(T, 13) * s * .035); cam.rotateY(noise(T, 17) * s * .035); cam.rotateZ(noise(T, 21) * s * .055); }
    cam.rotateZ(this.roll); this.trauma = Math.max(0, this.trauma - dt * 1.5);
    // keep the horizontal view sensible on very wide phones
    const f = this.fov * (cam.aspect > 1.9 ? .94 : cam.aspect < 1.5 ? 1.12 : 1); if (Math.abs(cam.fov - f) > .01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
}
