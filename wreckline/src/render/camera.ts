import * as THREE from 'three';
import type { Game, ICameraRig, PackMesh } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { U } from './midnight';
import type { Car } from '../vehicle/sim';
import { clamp, damp, headingOf, lerp, slerp, smooth, wrapPi } from '../core/math';
import { GEOM } from '../vehicle/defs';

/** The camera's own near edge (gfx.ts). */ const NEAR = .15; /** Where a car stands when nobody says more: the middle of the screen. */ const MIDDLE = [.2, .18, .8, .84] as const;
/** From where the end of a run may be looked at: heights above the ground, then sides of the car (0 = from behind), the best ones first. */ const UPS = [.16, .42, .75, 1.1, 1.42], ROUND = [2.45, -2.45, 2.05, -2.05, 2.85, -2.85, 1.5, -1.5, .75, -.75, 0];
/** How high a vehicle is for a picture: the cone of the ice-cream van counts, the whip of an aerial does not (fewer than one corner in 250 is up there). */
function top(m: PackMesh): number { const p = m.geometry.attributes.position?.array as ArrayLike<number> | undefined, n = (p?.length ?? 0) / 3; if (!p || n < 100) return m.hi.y; const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = p[i * 3 + 1]; y.sort(); return Math.min(m.hi.y, y[Math.floor(n * .996)] + .06); }
/** How steeply the lens looks over what is behind the car: a wreck is looked at, a car is driven. */ const STEEP = [.45, .8, 1.1], FLAT = [.3, .5, .66];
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
  reset(): void { this.hangs = null; this.stay = this.risen = 0; this.trauma = 0; this.kickV.set(0, 0, 0); this.focus = null; this.mode = 'chase'; this.cut(); }

  update(dt: number, realDt: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, v = g.vehicles.player; if (v) { const p = cam.position, d = Math.hypot(v.pos.x - p.x, v.pos.y - p.y, v.pos.z - p.z); U.uSee.value.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha) + .7, lerp(v.prevPos.z, v.pos.z, alpha), this.mode !== 'hood' && !this.posed && d > 2.5 && d < 32 && this.stay < .15 /* nobody bites holes into the house that is to be seen */ ? 1 : 0); if (this.mode === 'orbit') { U.uLens.value.y = 0; U.uLid.value.w = 0; } /* a picture to look at has no holes in it: it finds a view without anything in front */ }
    if (!v) { this.center(cam); return; } if (this.mode !== 'garage' && this.mode !== 'orbit') { this.center(cam); this.fitted = false; } if (this.mode === 'free') return;
    // in slow motion the camera keeps some of its own speed so it feels alive
    const cdt = Math.min(.05, lerp(dt, realDt, .35)), snap = this.snap; this.snap = false; this.t += realDt;
    const ip = this.target; ip.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(this.q, v.prevRot, v.rot, alpha);
    this.measure(v.def.id, v.def.half); const sp = v.speed, boost = v.boosting ? 1 : 0, big = v.mods.scale; let wantFov = 50, dist = 6, high = 2, aimUp = 1.05, wantYaw = this.yaw, rate = 7;
    if (this.mode !== 'chase' && this.mode !== 'far' && this.mode !== 'hood' && this.mode !== 'wreck') { this.hangs = null; this.stay = this.risen = 0; }
    const sp0 = v.speed; if (this.mode === 'garage' || this.mode === 'orbit') { this.show(cam, v, ip, realDt, snap || !this.fitted, snap || sp0 > 4); return; }
    if (this.mode === 'menu') { // the main menu and the title bring their own distance and look past the car (ui/ui.ts)
      this.spin += realDt * .09; const y = this.look.yaw + Math.sin(this.spin * 1.6) * .42 /* a slow swing, so the face of the car stays in the picture */, f = this.focus ?? ip, D = this.look.dist;
      let e = this.look.pitch, r = 1; { this.o.x = f.x; this.o.y = f.y + 1.1; this.o.z = f.z; r = this.clear(this.tmpD(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)), D); if (r < .8) for (const q of [.5, .85, 1.2]) { const k = this.clear(this.tmpD(Math.sin(y) * Math.cos(q), Math.sin(q), Math.cos(y) * Math.cos(q)), D); if (k > r + .1) { r = k; e = q; if (k > .85) break; } } }
      const DD = Math.max(D * r, 4.2); this.p.set(f.x + Math.sin(y) * Math.cos(e) * DD, f.y + .5 + Math.sin(e) * DD, f.z + Math.cos(y) * Math.cos(e) * DD); this.at.set(f.x, f.y + .62, f.z); this.fov = damp(this.fov, 38, 4, realDt); this.place(cam, snap || sp0 > 4 ? 99 : 6, realDt); return;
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
    if (this.focus && this.mode !== 'wreck' && this.g.settings.v.slowmo) { wantFov -= 17 * smooth(60, 140, Math.hypot(this.focus.x - ip.x, this.focus.z - ip.z)); } // something big comes down far ahead: a closer look at it. Obeys the setting of the slow motion that goes with it
    if (snap) { this.yaw = wantYaw; this.dist = dist; this.high = high; this.fov = wantFov; }
    this.yaw += wrapPi(wantYaw - this.yaw) * (1 - Math.exp(-rate * cdt)); this.dist = damp(this.dist, dist * big, 3.5, cdt); this.high = damp(this.high, high * (1 + (big - 1) * .8), 4, cdt); this.fov = damp(this.fov, wantFov, boost ? 5 : 3, cdt);
    // Something big is coming down: the camera swings round the car until both are in the picture. The car stays where it was.
    this.focusK = damp(this.focusK, this.focus && this.mode !== 'hood' ? 1 : 0, this.focus ? 4 : 2.4, realDt); let lift = 0; if (this.focus) { const fx = this.focus.x - ip.x, fz = this.focus.z - ip.z, a = wrapPi(headingOf(fx, fz) - this.yaw), lim = this.mode === 'wreck' ? 3.2 : lerp(.8, .28, smooth(8, 30, sp)); /* at speed the road ahead comes first */ this.swing = Math.abs(a) > (this.mode === 'wreck' ? 9 : 2) ? 0 : clamp(a, -lim, lim); this.liftTo = clamp(Math.atan2(this.focus.y - ip.y, Math.hypot(fx, fz)) * .55, 0, .26); } if (this.focusK > .01) lift = this.liftTo * this.focusK;
    // Under a deck (car park, tunnel) the lens of a wreck stays below it: the ceiling is no wall one could look over.
    let lid = 99; if (this.mode === 'wreck') { this.o.x = ip.x; this.o.y = ip.y + .4; /* it may be thrown up against it */ this.o.z = ip.z; const hit = g.physics.ray(this.o, this.tmpD(0, 1, 0), 8, Layer.WORLD); this.lid = lid = Math.min(hit ? hit.dist + .4 - 1.25 * big : 99, snap ? 99 : this.lid + 8 * cdt); }
    // A wreck in a corner: walk round it to the side with the best view.
    if (this.mode !== 'wreck') { this.aside = this.asideTo = 0; this.asideT = .25; } else { if ((this.asideT -= realDt) <= 0) { this.asideT = .3; this.o.x = ip.x; this.o.y = ip.y + 1.25 * big; this.o.z = ip.z; const e = Math.min(.3, Math.asin(clamp((lid - .5) / this.dist, .02, 1))), c = Math.cos(e), at = (y: number) => this.clear(this.tmpD(Math.sin(y) * c, Math.sin(e), Math.cos(y) * c), this.dist), Y = this.yaw + this.swing * this.focusK; if (at(Y + this.asideTo) < .8) { let best = -1, to = this.asideTo; for (const o of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) { const k = at(Y + o) - Math.abs(o) * .04; if (k > best + .05) { best = k; to = o; } } this.asideTo = to; } } this.aside = damp(this.aside, this.asideTo, 2.6, realDt); }
    const vy = this.yaw + this.swing * smooth(0, 1, this.focusK) + this.aside, sy = Math.sin(vy), cy = Math.cos(vy); this.dipY = damp(this.dipY, 0, 6, cdt);
    // keep out of walls: ray from the roof to the wanted spot
    this.o.x = ip.x; this.o.y = ip.y + 1.25 * big; this.o.z = ip.z; const wx = sy * this.dist, wy = Math.min(this.high - 1.25, lid - .5), wz = cy * this.dist, L = Math.hypot(wx, wy, wz); this.d.x = wx / L; this.d.y = wy / L; this.d.z = wz / L;
    const free = this.mode === 'hood' ? 1 : this.clear(this.d, L);
    // something is in the way: look over it instead of crawling into the boot of the car. The lowest view that has room wins.
    let up = 0, room = free; if (free < .72 && this.mode !== 'hood') { let best = free; for (const e of this.mode === 'wreck' ? STEEP : FLAT) { /* whoever has to steer sees where to: never so steep that the way ahead is gone */ const c = Math.cos(e), k = this.clear(this.tmpD(sy * c, Math.sin(e), cy * c), L); if (k > best + .12) { best = k; up = e; if (k > .85) break; } } room = best; }
    // No room behind at all, and slow: over the roof and looking ahead, where the way out is. Nobody can steer by a picture of their own roof.
    const slow = this.mode === 'chase' || this.mode === 'far' ? 1 - smooth(8, 15, sp) : 0, tightTo = slow * smooth(3.7, 1.9, room * L); this.tight = snap ? tightTo : damp(this.tight, tightTo, tightTo > this.tight ? 6 : 2.2, cdt); const tight = this.tight;
    this.over = snap ? up : damp(this.over, up, up > this.over ? 9 : 2.2, cdt); if (this.over > .01) { const e = Math.max(this.over, Math.asin(clamp(wy / L, -1, 1))), c = Math.cos(e); this.d.x = sy * c; this.d.y = Math.sin(e); this.d.z = cy * c; }
    const k = this.mode === 'hood' ? 1 : this.over > .01 ? this.clear(this.d, L) : free; this.back = snap || k < this.back ? k : damp(this.back, k, 3, cdt); const least = Math.min((this.mode === 'wreck' ? 4.4 : 3.5) * big + this.long * .8, L), reach = Math.max(L * this.back, this.mode === 'wreck' ? Math.min(least, Math.max(2.4, L * k)) /* near the wreck rather than behind the wall */ : lerp(least, Math.min(least, Math.max(1, L * k)), slow));
    this.p.set(this.o.x + this.d.x * reach, this.o.y + Math.min(this.d.y * reach + (1 - this.back) * .5, lid - .35) + this.dipY * .5, this.o.z + this.d.z * reach); const gy = g.world.groundY(this.p.x, this.p.z); if (this.p.y < gy + .55 && this.p.y > gy - 6 && ip.y > gy - 1.2) this.p.y = gy + .55; // not when the car itself is underneath (tunnels, under the pier)
    if (tight > .01) { this.o.y = ip.y + 1.25 * big; const hit = g.physics.ray(this.o, this.tmpD(0, 1, 0), 2.2, Layer.WORLD | Layer.SETPIECE), back = clamp(room * L * .8, .3, 1.5), y = Math.max(ip.y + this.roof * big + .28 /* never inside the car */, Math.min(ip.y + this.roof * big + .85, hit ? this.o.y + hit.dist - .3 : 1e9)); this.p.x = lerp(this.p.x, ip.x + sy * back, tight); this.p.y = lerp(this.p.y, y, tight); this.p.z = lerp(this.p.z, ip.z + cy * back, tight); }
    if (this.mode !== 'hood') (g.world as { horizon?: { under?: { pull(car: V3, cam: V3): void } } }).horizon?.under?.pull(ip, this.p); // into the sea with it
    const ahead = (2.2 + sp * .05) * (1 - .9 * clamp(this.over * 1.2 + this.pin, 0, 1)); /* looking down into an alley: the car in the middle, not at the lower edge */ this.at.set(ip.x - sy * ahead * (this.mode === 'wreck' ? .2 : 1), ip.y + aimUp * big + this.dipY + (this.mode === 'chase' || this.mode === 'far' ? this.hill * ahead * (this.hill < 0 ? 1.15 : .35) * (1 - clamp(this.over + this.pin, 0, 1)) : 0), ip.z - cy * ahead * (this.mode === 'wreck' ? .2 : 1));
    if (tight > .01) { this.at.x = lerp(this.at.x, ip.x - sy * 9, tight); this.at.y = lerp(this.at.y, ip.y + .5 * big + v.fwd.y * 9 * Math.max(0, -(v.fwd.x * sy + v.fwd.z * cy)), tight); this.at.z = lerp(this.at.z, ip.z - cy * 9, tight); }
    if (this.mode === 'hood') { const f = v.fwd, n = .3 + Math.max(0, v.def.half.z - 2.75), up = Math.max(0, this.roof - 2.6) * 1.8; this.p.set(ip.x + f.x * n, ip.y + 1.12 + up + f.y * n, ip.z + f.z * n); this.at.set(ip.x + f.x * (12 + n), ip.y + 1.0 + up * .8 + f.y * (12 + n), ip.z + f.z * (12 + n)); }
    if (lift > .001) this.at.y += Math.tan(lift) * Math.hypot(this.at.x - this.p.x, this.at.z - this.p.z);
    this.crane(v, ip, dt, realDt, snap);
    if (this.mode !== 'hood') { // whatever else is going on, the car stays in the picture
      const ax = this.at.x - this.p.x, az = this.at.z - this.p.z, ay = this.at.y - this.p.y, cx = ip.x - this.p.x, cz = ip.z - this.p.z, cyy = ip.y + .6 - this.p.y, off = wrapPi(Math.atan2(ax, az) - Math.atan2(cx, cz)), lim = .30 + tight * 3, tall = .36 + tight * 2, pa = Math.atan2(ay, Math.hypot(ax, az)), pc = Math.atan2(cyy, Math.hypot(cx, cz)), over = pa - pc;
      if (Math.abs(off) > lim || over > tall || over < -.36) { const h = Math.atan2(cx, cz) + clamp(off, -lim, lim), e = pc + clamp(over, -.36, tall), D = Math.hypot(ax, ay, az), c = Math.cos(e); this.at.set(this.p.x + Math.sin(h) * c * D, this.p.y + Math.sin(e) * D, this.p.z + Math.cos(h) * c * D); }
    }
    this.roll = damp(this.roll, clamp(-v.latSpeed * .0035 - v.input.steer * smooth(15, 60, sp) * .022, -.07, .07), 4, cdt);
    this.place(cam, 0, realDt);
  }
  // ---------------------------------------------------------------- a house comes down
  /** The house the lens is waiting for: its middle, half its size, its height, the way the car went through, seconds of the game and of the player. */ private hangs: { x: number; y: number; z: number; r: number; h: number; fx: number; fz: number; t: number; real: number; look: number } | null = null;
  /** How far the lens has stayed behind, and how far it has risen, 0..1. */ private stay = 0; private risen = 0;
  /**
   * The player has brought a house down and is about to leave it behind. Until it lies there the lens does not pass it: it waits before the front, rises and widens, so that the roof comes down in the picture while the car drives out at the far side, with the road before it.
   * Camera only. p = the foot of the house, r = half its size, h = its height. False = there is no room for it here, or nobody drives.
   */
  hang(p: V3, r: number, h: number): boolean {
    const g = this.g, v = g.vehicles.player, u = Math.hypot(v.vel.x, v.vel.z); if ((this.mode !== 'chase' && this.mode !== 'far') || v.wrecked || u < 8 || this.focus) return false; const fx = v.vel.x / u, fz = v.vel.z / u, H = this.hangs = { x: p.x, y: p.y, z: p.z, r, h, fx, fz, t: 0, real: 0, look: .3 };
    if (!this.open(H, v.pos)) { this.hangs = null; return false; } return true;
  }
  /** Nothing of the city between the car and the place where the lens waits. The house itself does not count. */
  private open(H: NonNullable<CameraRig['hangs']>, car: V3): boolean { this.spot(H, car, this.s2); this.o.x = car.x; this.o.y = car.y + 1.6; this.o.z = car.z; const x = this.s2.x - this.o.x, y = this.s2.y - this.o.y, z = this.s2.z - this.o.z, l = Math.hypot(x, y, z) || 1; return this.clear(this.tmpD(x / l, y / l, z / l), l, Layer.WORLD) > .97; }
  private s2 = { x: 0, y: 0, z: 0 };
  /** Where the lens waits: before the front, on the line of the car, and so high that it sees the car over the roof on the far side. It creeps on while the roof comes down. */
  private spot(H: NonNullable<CameraRig['hangs']>, car: V3, o: V3): void { const side = clamp((car.x - H.x) * -H.fz + (car.z - H.z) * H.fx, -H.r, H.r), back = H.r + 8 - Math.min(1, H.t) * 2; o.x = H.x - H.fx * back - H.fz * side; o.z = H.z - H.fz * back + H.fx * side; o.y = H.y + H.h + 6; }
  private crane(v: Vehicle, ip: V3, dt: number, real: number, snap: boolean): void {
    if (this.g.paused) real = 0; let H = this.hangs; if (snap) { H = this.hangs = null; this.stay = this.risen = 0; } if (H) { H.t += dt; H.real += real; const far = (ip.x - H.x) * H.fx + (ip.z - H.z) * H.fz; let shut = false; if ((H.look -= real) <= 0) { H.look = .12; shut = !this.open(H, ip); } /* it has turned a corner */ if (shut || H.t > .88 || H.real > 2.1 || far > 46 || far < -H.r - 45 || v.wrecked || (this.mode !== 'chase' && this.mode !== 'far')) { this.left = H; H = this.hangs = null; } }
    this.stay = H ? Math.min(1, this.stay + real * 5) : Math.max(0, this.stay - real * 1.9); this.risen = H ? Math.min(1, this.risen + real * 1.7) : Math.max(0, this.risen - real * 1.9); const Q = H ?? this.left; if (this.stay <= 0 || !Q) return; this.left = Q;
    const k = smooth(0, 1, this.stay), e = smooth(0, 1, this.risen) * k; this.spot(Q, ip, this.s2); const P = this.p, gone = (P.x - this.s2.x) * Q.fx + (P.z - this.s2.z) * Q.fz; /* how far the usual place is past the front: before it the lens just drives on */
    if (gone > 0) { P.x += (this.s2.x - P.x) * k; P.z += (this.s2.z - P.z) * k; } P.y += (Math.max(P.y, this.s2.y) - P.y) * e; const gy = this.g.world.groundY(P.x, P.z); if (gy < Q.y + 3) P.y = Math.max(P.y, gy + 1); /* the car is down the hill already: over the crest and not through it */ const m = .42 * k; this.at.x += (lerp(ip.x, Q.x, .4) - this.at.x) * k; this.at.z += (lerp(ip.z, Q.z, .4) - this.at.z) * k; this.at.y += (ip.y + 1.4 - this.at.y) * m;
  }
  /** The one it has just left, for the way back. */ private left: CameraRig['hangs'] = null;
  // ---------------------------------------------------------------- a picture of the car: garage and results
  /** Where on the screen the car may stand, as parts of its width and height: left, top, right, bottom. The screens say it (ui/ui.ts); without it the car stands in the middle. */ room: readonly [number, number, number, number] | null = null;
  /** Garage: how far the car has turned by itself, and seconds it waits because a finger holds it. */ turn = 0; rest = 0;
  private get posed(): boolean { return this.mode === 'garage' || this.mode === 'orbit'; }
  /** Metres that stand on the roof while the car is on show: its weapon (weapons/weapons.ts). */ carry = 0;
  private fitted = false; private pose = { dist: 8, x: 0, y: 0 }; private box = { x: 1, y0: 0, y1: 1.4, z0: -2.3, z1: 2.3 }; private boxed = ''; private view = { mid: 0, low: 0, high: 0 }; private c = new THREE.Vector3(); private ends = Array.from({ length: 8 }, () => new THREE.Vector3());
  /** The corners of the car as it lies there now, round its own middle (this.c): with cone, light bar and mirrors, because that is what the model says. */
  private corners(v: Car, ip: V3): void {
    const id = v.def.id, B = this.box; if (id !== this.boxed) { this.boxed = id; const h = v.def.half, A = this.g.assets, m = A?.has?.(id) ? A.mesh(id) : null, lo = m?.lo, hi = m?.hi; B.x = lo && hi ? Math.max(-lo.x, hi.x) : h.x; B.y0 = lo ? Math.min(0, lo.y) : 0; B.y1 = Math.max(m ? top(m) : 0, h.y * 2); B.z0 = lo?.z ?? -h.z; B.z1 = hi?.z ?? h.z; }
    const s = v.mods.scale, R = v.right, U_ = v.up, F = v.fwd, up = B.y1 + this.carry, my = (B.y0 + up) / 2 * s, mz = (B.z0 + B.z1) / 2 * s; this.c.set(ip.x + U_.x * my - F.x * mz, ip.y + U_.y * my - F.y * mz, ip.z + U_.z * my - F.z * mz);
    for (let i = 0; i < 8; i++) { const x = B.x * s * (i & 1 ? 1 : -1), y = (up - B.y0) / 2 * s * (i & 2 ? 1 : -1), z = (B.z1 - B.z0) / 2 * s * (i & 4 ? 1 : -1); this.ends[i].set(R.x * x + U_.x * y - F.x * z, R.y * x + U_.y * y - F.y * z, R.z * x + U_.z * y - F.z * z); }
  }
  /** Where the car lies in a picture taken from yaw y, height e and D metres (in tangents): middle, lowest, highest, and how much it needs of a room of w x h. */
  private extent(y: number, e: number, D: number, w: number, h: number): number {
    const c = Math.cos(e), s = Math.sin(e), sy = Math.sin(y), cy = Math.cos(y), V = this.view; let l = 1e9, r = -1e9, b = 1e9, t = -1e9; for (const q of this.ends) { const d = Math.max(.5, D - (q.x * sy * c + q.y * s + q.z * cy * c)), px = (q.x * cy - q.z * sy) / d, py = (q.y * c - s * (q.x * sy + q.z * cy)) / d; if (px < l) l = px; if (px > r) r = px; if (py < b) b = py; if (py > t) t = py; }
    V.mid = (l + r) / 2; V.low = b; V.high = t; return Math.max((r - l) / w, (t - b) / h);
  }
  /** How far away the lens must be to get the whole car into that room. */
  private fit(y: number, e: number, w: number, h: number): number { let D = 7; for (let k = 0; k < 5; k++) D = clamp(D * this.extent(y, e, D, w, h), 3.4, 60); return D; }
  /** Shows the whole car in the free part of the screen, as big as it gets there. Garage: on its stand, turning slowly. Results: from a side where nothing is in the way. */
  private show(cam: THREE.PerspectiveCamera, v: Vehicle, ip: V3, dt: number, fresh: boolean, hard: boolean): void {
    const hall = this.mode === 'garage', R = this.room ?? MIDDLE, P = this.pose; if (fresh) this.fov = hall ? 30 : 36; else this.fov = damp(this.fov, hall ? 30 : 36, 4, dt); this.fitted = true;
    const th = Math.tan(this.lens(cam) * Math.PI / 360), tw = th * cam.aspect, w = (R[2] - R[0]) * 2 * tw, h = (R[3] - R[1]) * 2 * th; this.corners(v as Car, ip); let y: number, e: number;
    if (hall) { if (this.rest > 0) this.rest -= dt; else this.turn += dt * .1; y = this.look.yaw + this.turn; e = this.look.pitch; } else { this.proud(cam, v, ip, dt, fresh, w, h); y = this.proudY + Math.sin((this.spin += dt * .35) * .8) * .12; e = this.proudE; }
    let D = Math.max(this.fit(y, e, w, h) * (hall ? .92 : 1) /* the garage sells the car: it may use the gap to the list and the panel as well */, hall ? 4 : 5); if (!hall) { this.o.x = ip.x; this.o.y = ip.y + (e > .7 ? 2.2 : 1.1); this.o.z = ip.z; D = Math.max(D * this.clear(this.tmpD(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)), D), 4.2); }
    const k = fresh ? 1 : 1 - Math.exp(-(hall ? 9 : 4) * dt), c = Math.cos(e), V = this.view; P.dist += (D - P.dist) * k; this.extent(y, e, P.dist, w, h);
    /* its middle stands in the middle of the room, its tyres a little above the lower edge */ const free = Math.max(0, (R[3] - R[1]) - (V.high - V.low) / (2 * th)), dx = (R[0] + R[2]) / 2 - (.5 + V.mid / (2 * tw)), dy = R[3] - free * (hall ? .36 : .45) - (.5 - V.low / (2 * th)); P.x += (dx - P.x) * k; P.y += (dy - P.y) * k;
    this.p.set(this.c.x + Math.sin(y) * c * P.dist, this.c.y + Math.sin(e) * P.dist, this.c.z + Math.cos(y) * c * P.dist); this.at.copy(this.c); this.roll = 0; this.place(cam, fresh || hard || hall ? 99 : 6, dt); cam.near = hall ? Math.max(NEAR, P.dist - 13) : NEAR; /* a bus needs more room than the hall has: its wall behind the camera is left out */ cam.setViewOffset(cam.aspect, 1, -P.x * cam.aspect, -P.y, cam.aspect, 1);
  }
  private center(cam: THREE.PerspectiveCamera): void { if (cam.view?.enabled) { cam.near = NEAR; cam.clearViewOffset(); } }
  private proudY = 0; private proudE = .16; private proudTo = 0; private proudUp = .16; private proudT = 0;
  /** The end of a run: a three-quarter view of the car from whichever side has room for all of it. If there is none at eye level it goes higher, in the end straight up: never against a wall, never a screen full of door. */
  private proud(cam: THREE.PerspectiveCamera, v: Vehicle, ip: V3, dt: number, fresh: boolean, w: number, h: number): void {
    if (fresh) { this.proudT = 0; this.proudTo = this.proudY = Math.atan2(cam.position.x - ip.x, cam.position.z - ip.z); this.proudUp = this.proudE = .16; }
    if ((this.proudT -= dt) <= 0) {
      this.proudT = .5; const H = headingOf(v.fwd.x, v.fwd.z), wasY = this.proudTo, wasE = this.proudUp; let best = -9, open = 0;
      for (const e of UPS) { const c = Math.cos(e), s = Math.sin(e); for (const o of ROUND) {
        const y = H + o, D = this.fit(y, e, w, h); this.o.x = ip.x; this.o.y = ip.y + (e > .7 ? 2.2 : 1.1); this.o.z = ip.z; const free = this.clear(this.tmpD(Math.sin(y) * c, s, Math.cos(y) * c), D, Layer.WORLD | Layer.SETPIECE | Layer.PROP), k = Math.min(free, .97) - (Math.abs(wrapPi(y - wasY)) < .3 && Math.abs(e - wasE) < .05 ? 0 : .06) - (e < .7 && this.crowded(ip, Math.sin(y), Math.cos(y), D) ? .5 : 0) - this.covered(ip, y, D, s) * .3 - e * .02;
        if (k > best + .02) { best = k; open = free; this.proudTo = y; this.proudUp = e; } if (best > .85) break; } if (best > .8) break; }
      const y = this.proudY, e = this.proudE; this.o.x = ip.x; this.o.y = ip.y + 1.1; this.o.z = ip.z; if (!fresh && open > .7 && this.clear(this.tmpD(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)), this.pose.dist) < .55) { this.proudY = this.proudTo; this.proudE = this.proudUp; this.cut(); } // the way round leads through a wall: cut
    }
    if (fresh && !this.g.playing) { this.proudY = this.proudTo; this.proudE = this.proudUp; } this.proudY += clamp(wrapPi(this.proudTo - this.proudY) * 2.2, -1.5, 1.5) * dt; this.proudE += clamp((this.proudUp - this.proudE) * 2.2, -1, 1) * dt;
  }
  /** How many ends of the car (0..2) stand behind something: a lamp post is fine in front of the door, a phone box in front of the boot is not. */
  private covered(ip: V3, y: number, D: number, up = .16): number {
    const v = this.g.vehicles.player, w = v.def.half.z * .85, P = this.g.physics; let n = 0;
    for (const e of [-1, 1]) { this.s.x = ip.x + v.fwd.x * w * e; this.s.y = ip.y + .9; this.s.z = ip.z + v.fwd.z * w * e; const x = ip.x + Math.sin(y) * D - this.s.x, z = ip.z + Math.cos(y) * D - this.s.z, h = up * D - .4, l = Math.hypot(x, h, z) || 1; const hit = P.ray(this.s, this.tmpD(x / l, h / l, z / l), l - .3, Layer.WORLD | Layer.SETPIECE | Layer.PROP); if (hit) n++; }
    return n;
  }
  /** Another car, or what is left of it, between the lens and the hero of the picture. */
  private crowded(ip: V3, x: number, z: number, D: number): boolean { for (const o of this.g.vehicles.list) { if (o === this.g.vehicles.player) continue; const dx = o.pos.x - ip.x, dz = o.pos.z - ip.z, a = dx * x + dz * z; if (a > 0 && a < D + 3 && Math.abs(dx * z - dz * x) < 2.6 + a * .1 && Math.abs(o.pos.y - ip.y) < 3) return true; } return false; }
  /** Metres of free air over the point from which a wreck is looked at. */ private lid = 99; /** 1 = squeezed against a wall behind: over the roof. */ private tight = 0; private hill = 0; private over = 0; private pin = 0; private pinT = 0; private pinned = false; private swing = 0; private liftTo = 0; private aside = 0; private asideTo = 0; private asideT = 0; private e = { x: 0, y: 0, z: 0 }; private s = { x: 0, y: 0, z: 0 };
  private tmpD(x: number, y: number, z: number): V3 { this.e.x = x; this.e.y = y; this.e.z = z; return this.e; }
  /** How much of the way from the roof of the car (this.o) along d is open, 0.1..1. Three rays as wide as the picture near the lens, so posts and corners count too. */
  private clear(d: V3, L: number, what: number = Layer.WORLD | Layer.SETPIECE): number {
    const P = this.g.physics, h = Math.hypot(d.x, d.z) || 1, rx = -d.z / h, rz = d.x / h; let k = 1;
    for (const o of [0, -.42, .42]) { this.s.x = this.o.x + rx * o; this.s.y = this.o.y; this.s.z = this.o.z + rz * o; const hit = P.ray(this.s, d, L + .4, what); if (hit) k = Math.min(k, clamp((hit.dist - .4) / L, .1, 1)); }
    return k;
  }
  private lens(cam: THREE.PerspectiveCamera): number { return (this.fov + 9 * this.stay) * (cam.aspect > 1.9 ? .94 : cam.aspect < 1.5 ? 1.12 : 1); }
  private place(cam: THREE.PerspectiveCamera, ease: number, dt: number): void {
    if (ease && ease < 90) cam.position.lerp(this.p, 1 - Math.exp(-ease * dt)); else cam.position.copy(this.p);
    this.kickV.multiplyScalar(Math.exp(-7 * dt)); cam.position.add(this.kickV);
    const set = this.g.settings.v.shake, s = this.trauma * this.trauma * set, T = this.t * 22; cam.up.set(0, 1, 0); cam.lookAt(this.at);
    if (s > .0005) { cam.position.x += noise(T, 1) * s * .30; cam.position.y += noise(T, 5) * s * .26; cam.position.z += noise(T, 9) * s * .30; cam.rotateX(noise(T, 13) * s * .035); cam.rotateY(noise(T, 17) * s * .035); cam.rotateZ(noise(T, 21) * s * .055); }
    cam.rotateZ(this.roll); this.trauma = Math.max(0, this.trauma - dt * 1.5);
    // keep the horizontal view sensible on very wide phones
    const f = this.lens(cam); if (Math.abs(cam.fov - f) > .01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
}
