/**
 * Damage: dents, loose and lost parts, glass, health.
 *
 * The sim records WHAT happened in `vehicle.rig` and `vehicle.parts`. The view draws it:
 *  - `rig.dents` is a ring of the newest DENT_RING dents. `rig.dentCount` is the total so far; dent number i (0-based) sits
 *    at `rig.dents[i % DENT_RING]`. The view keeps its own counter and presses each one it has not seen into the body (metal.ts).
 *    A dent always points INTO the car (`recordDent`), whichever way round the caller held it.
 *  - `rig.repaired` changes when the car is fixed: restore the mesh and set your own dent counter to `rig.dentCount`.
 *  - `rig.hinge[part]` for Loose parts, radians, + always means "more open":
 *      hood, trunk   lift about X (hood is hinged at its rear edge, trunk at its front edge)
 *      doorL, doorR  swing outward, hinged at the front edge
 *      bumpers       hang from the LEFT end, the right end drops (roll about Z)
 *      spoiler, mirrors, extra   tilt and flutter
 *      wheels        wobble, +- about the car's Z axis (camber); swings with speed
 *  - Glass parts: Loose = cracked, Gone = shattered. `lights`: Loose = flickering, Gone = dead.
 */
import { PartState, type Dent, type V3, type VehicleRig } from '../core/types';
import type { IEvents, IRng } from '../core/contracts';
import { clamp, clamp01, rotate, smooth } from '../core/math';
import type { Car } from './sim';

export const PART = {
  shell: 0, bumperF: 1, bumperR: 2, hood: 3, trunk: 4, doorL: 5, doorR: 6, mirrorL: 7, mirrorR: 8, spoiler: 9,
  wheelFL: 10, wheelFR: 11, wheelRL: 12, wheelRR: 13, glassF: 14, glassR: 15, glassL: 16, glassRt: 17, lights: 18, extra: 19,
} as const;
export const PART_COUNT = 20;
export const DENT_RING = 24;
const WHEEL_BITS = (1 << 10) | (1 << 11) | (1 << 12) | (1 << 13);

export function makeRig(): VehicleRig {
  const dents: Dent[] = [];
  for (let i = 0; i < DENT_RING; i++) dents.push({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 0, depth: 0 });
  return {
    spin: new Float32Array(4), steer: 0, susp: new Float32Array(4), hinge: new Float32Array(PART_COUNT), dents, dentCount: 0,
    scratch: 0, glass: 0, brakeLight: false, reverse: false, indicator: 0, repaired: 0, whole: 0,
  };
}

// ------------------------------------------------------------------ recording damage (sim side)
export interface DamageCtx { events: IEvents; rng: IRng }

/** Which parts a model has, as bits. Things it lacks never emit events. */
const ALL = (1 << 20) - 1, bit = (...p: number[]) => p.reduce((m, i) => m | (1 << i), 0);
const NO_LID = bit(PART.hood, PART.spoiler), POD = ALL & ~bit(PART.spoiler);
export const PARTS_OF: Record<string, number> = {
  sedan: POD, taxi: POD, hatch: POD & ~bit(PART.trunk), van: POD & ~bit(PART.glassR),
  boxtruck: ALL & ~NO_LID & ~bit(PART.glassR), mixer: ALL & ~NO_LID & ~bit(PART.trunk, PART.glassR), tanker: ALL & ~NO_LID & ~bit(PART.trunk, PART.glassR),
  bus: ALL & ~NO_LID & ~bit(PART.trunk, PART.doorL, PART.doorR),
};
export const partsOf = (id: string) => PARTS_OF[id] ?? ALL;

/** Wear at which a part comes loose, and at which it is gone. */
const LOOSE = 0.55, GONE = 1.5;
const tmp: V3 = { x: 0, y: 0, z: 0 }, tmp2: V3 = { x: 0, y: 0, z: 0 };

export function clearDamage(v: Car): void {
  v.parts.fill(0); v.wear.fill(0); v.partTimer.fill(0); v.hingeVel.fill(0);
  const r = v.rig; r.hinge.fill(0); r.glass = 0; r.scratch = 0; r.repaired++; r.whole = r.dentCount; v.health = 1; v.pull = 0;
}

/** Rough centre of a part in vehicle space, good enough to throw debris from. */
export function partCentre(v: Car, p: number, o: V3): V3 {
  const h = v.def.half, y0 = v.geom.clear, top = y0 + h.y * 2, belt = y0 + h.y * 2 * v.geom.belt; o.x = 0; o.y = belt; o.z = 0;
  switch (p) {
    case PART.bumperF: o.y = y0 + 0.15; o.z = -h.z; break;
    case PART.bumperR: o.y = y0 + 0.2; o.z = h.z; break;
    case PART.hood: o.z = -h.z * 0.65; o.y = belt + 0.1; break;
    case PART.trunk: o.z = h.z * 0.88; o.y = belt + 0.1; break;
    case PART.doorL: o.x = -h.x; o.y = belt - 0.2; break;
    case PART.doorR: o.x = h.x; o.y = belt - 0.2; break;
    case PART.mirrorL: o.x = -h.x; o.z = -h.z * 0.22; break;
    case PART.mirrorR: o.x = h.x; o.z = -h.z * 0.22; break;
    case PART.spoiler: o.z = h.z * 0.9; o.y = belt + 0.2; break;
    case PART.wheelFL: case PART.wheelFR: case PART.wheelRL: case PART.wheelRR: {
      const i = p - PART.wheelFL; o.x = (i & 1 ? 1 : -1) * v.def.track / 2; o.y = v.def.wheelRadius; o.z = i < 2 ? v.geom.zF : v.geom.zR; break;
    }
    case PART.glassF: o.z = h.z * v.geom.roof[1] - 0.25; o.y = top - 0.25; break;
    case PART.glassR: o.z = h.z * v.geom.roof[2] + 0.25; o.y = top - 0.25; break;
    case PART.glassL: o.x = -h.x * 0.8; o.y = top - 0.25; break;
    case PART.glassRt: o.x = h.x * 0.8; o.y = top - 0.25; break;
    case PART.lights: o.z = -h.z; break;
    case PART.extra: o.y = top + 0.1; break;
  }
  return o;
}

function setPart(v: Car, p: number, s: PartState, c: DamageCtx): void {
  if (v.parts[p] >= s || !((v.partMask >> p) & 1)) return;
  v.parts[p] = s; v.partTimer[p] = 0;
  const glass = p >= PART.glassF && p <= PART.glassRt;
  if (s === PartState.Loose) {
    v.hingeVel[p] += p === PART.hood || p === PART.trunk ? 5 : 2.5;
    if (glass) { v.rig.glass = Math.min(1, v.rig.glass + 0.08); emitGlass(v, p, 0.25, c); }
    c.events.emit('partLoose', { v, part: p });
    return;
  }
  if (glass) { v.rig.glass = Math.min(1, v.rig.glass + 0.2); emitGlass(v, p, 1, c); }
  const l = partCentre(v, p, tmp), k = v.mods.scale, pos = { x: 0, y: 0, z: 0 }, vel = { x: 0, y: 0, z: 0 };
  l.x *= k; l.y *= k; l.z *= k; rotate(pos, v.rot, l); rotate(tmp2, v.rot, { x: Math.sign(l.x) * 2.5, y: 2.5, z: Math.sign(l.z) });
  vel.x = v.vel.x * 0.85 + tmp2.x + c.rng.range(-1, 1); vel.y = v.vel.y * 0.6 + 2 + tmp2.y + c.rng.range(0, 2.5); vel.z = v.vel.z * 0.85 + tmp2.z + c.rng.range(-1, 1);
  pos.x += v.pos.x; pos.y += v.pos.y; pos.z += v.pos.z;
  c.events.emit('partGone', { v, part: p, pos, vel });
}
function emitGlass(v: Car, p: number, amount: number, c: DamageCtx): void {
  const l = partCentre(v, p, tmp), k = v.mods.scale, pos = { x: 0, y: 0, z: 0 }; l.x *= k; l.y *= k; l.z *= k; rotate(pos, v.rot, l);
  pos.x += v.pos.x; pos.y += v.pos.y; pos.z += v.pos.z;
  c.events.emit('glass', { pos, vel: { x: v.vel.x * 0.8, y: v.vel.y * 0.8 + 1.5, z: v.vel.z * 0.8 }, amount });
}

/** Which way is in, seen from a place on the body: the box round the car, its nearest side counting most. */
const IN: V3 = { x: 0, y: 0, z: 0 };
/**
 * The dent of a hit, for the eye only: where, which way the metal goes, how wide and how deep. Metal always goes INTO the car. Whoever calls may hold the direction the wrong way round, and a blow that only
 * grazes the side still presses it in; so whatever would pull metal away from the middle is turned round, and what runs along the surface is bent inwards.
 */
export function recordDent(v: Car, lx: number, ly: number, lz: number, dx: number, dy: number, dz: number, force: number): void {
  force = Math.min(3, force); if (!(force > 0.12)) return; const h = v.def.half, y0 = v.geom.clear, ym = y0 + h.y, big = clamp(h.z / 2.3, 0.85, 1.5), rig = v.rig, d = rig.dents[rig.dentCount % DENT_RING]; rig.dentCount++;
  d.x = clamp(lx, -h.x, h.x); d.y = clamp(ly, y0, y0 + h.y * 2); d.z = clamp(lz, -h.z, h.z); let l = Math.hypot(dx, dy, dz) || 1, x = dx / l, y = dy / l, z = dz / l;
  const p = (t: number): number => t * Math.abs(t) * Math.abs(t); IN.x = -p(d.x / h.x); IN.y = -p((d.y - ym) / h.y); IN.z = -p(d.z / h.z); l = Math.hypot(IN.x, IN.y, IN.z); if (l > 0.05) {
    IN.x /= l; IN.y /= l; IN.z /= l; let s = x * IN.x + y * IN.y + z * IN.z; if (s < 0) { x = -x; y = -y; z = -z; s = -s; } if (s < 0.5) { const k = 0.5 - s; x += IN.x * k; y += IN.y * k; z += IN.z * k; l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; } }
  d.dx = x; d.dy = y; d.dz = z; d.r = (0.5 + 0.32 * force) * big;
  let again = 1; for (let i = Math.max(0, rig.dentCount - 7); i < rig.dentCount - 1; i++) { const o = rig.dents[i % DENT_RING]; if (o.dx * x + o.dy * y + o.dz * z > 0.5 && Math.hypot(o.x - d.x, o.y - d.y, o.z - d.z) < 0.6 * big) again = 1.4; } // metal that has given way once gives way more easily
  d.depth = clamp((0.08 + 0.24 * force) * again, 0, 0.62) * (v.heavy ? 1.65 : Math.min(1.2, big)); // buses and trucks fold like cars do, not a hand's breadth
}
/**
 * Record a hit in vehicle space. (lx,ly,lz) = where, (dx,dy,dz) = which way the metal is pushed, force 0..3.
 * Dents, part wear, glass. Health is handled by the caller, which knows about armour and who did it.
 */
export function recordHit(v: Car, lx: number, ly: number, lz: number, dx: number, dy: number, dz: number, force: number, c: DamageCtx): void {
  if (!(force > 0.05)) return; recordDent(v, lx, ly, lz, dx, dy, dz, force); recordWear(v, lx, ly, lz, dy, force, c);
}
/** What a hit does to the parts: they come loose and fall off, glass breaks. `dy` = how the blow is counted on roof and lids (below 0 = from above). These are rules: races are played by them. */
export function recordWear(v: Car, lx: number, ly: number, lz: number, dy: number, force: number, c: DamageCtx): void {
  if (!(force > 0.05)) return; force = Math.min(3, force); const h = v.def.half, y0 = v.geom.clear, rig = v.rig;
  rig.scratch = Math.min(1, rig.scratch + force * 0.07);

  const hz = lz / h.z, hx = lx / h.x, hy = (ly - y0) / (2 * h.y), w = v.wear;
  const F = smooth(0.4, 0.85, -hz), R = smooth(0.4, 0.85, hz), S = smooth(0.55, 0.95, Math.abs(hx)), T = smooth(0.62, 0.95, hy) * clamp01(-dy * 1.5 + 0.2), mid = 1 - Math.max(F, R);
  const L = hx < 0;
  w[PART.bumperF] += force * F * 0.62; w[PART.bumperR] += force * R * 0.62;
  w[PART.hood] += force * (F * 0.44 + T * F * 0.4); w[PART.trunk] += force * (R * 0.46 + T * R * 0.4); w[PART.spoiler] += force * (R * 0.42 + T * R * 0.8);
  w[L ? PART.doorL : PART.doorR] += force * S * (0.25 + 0.5 * mid);
  w[L ? PART.mirrorL : PART.mirrorR] += force * S * (F * 0.8 + mid * 1.6 + 0.3);
  w[PART.lights] += force * (F * 0.34 + R * 0.2); w[PART.extra] += force * (T * 1.3 + 0.32);
  w[PART.glassF] += force * (F * 0.30 + T * 0.7 + 0.05); w[PART.glassR] += force * (R * 0.42 + T * 0.6 + 0.05);
  w[L ? PART.glassL : PART.glassRt] += force * (S * (0.25 + mid * 0.4) + T * 0.5);
  const wh = PART.wheelFL + (hz < 0 ? 0 : 2) + (L ? 0 : 1);
  if (hy < 0.6) w[wh] += force * Math.max(S * (F + R) * 0.36, S * 0.14, (F + R) * 0.12);

  for (let p = 1; p < PART_COUNT; p++) {
    const wheel = p >= PART.wheelFL && p <= PART.wheelRR;
    if (p === PART.mirrorL || p === PART.mirrorR) { if (w[p] > 0.6) setPart(v, p, PartState.Gone, c); continue; }
    if (wheel) { if (w[p] > 1.0) setPart(v, p, PartState.Loose, c); if (v.wrecked && w[p] > 2.1) setPart(v, p, PartState.Gone, c); continue; }
    // A part always hangs or flaps for a moment first, unless the hit was enormous.
    if (w[p] > GONE && (v.parts[p] === PartState.Loose ? v.partTimer[p] > 0.12 || force > 1.6 : w[p] > GONE * 1.35)) setPart(v, p, PartState.Gone, c);
    else if (w[p] > LOOSE) setPart(v, p, PartState.Loose, c);
  }
  // A bent corner pulls the steering a little; the caller caps the effect.
  if (F * S > 0.2) v.pull = clamp(v.pull + (L ? -1 : 1) * force * 0.2 * F * S, -1, 1);
}

/** How far bonnet and boot lid are seen to open on the car the player is driving, in radians. */
export const LID = 0.35;
/** The angle a loose lid is drawn at. Who drives has to see the road: at the full swing of stepParts (0.95 and 1.4) the bonnet hid it from 20 to 150 m and the boot lid hid all of it, so on the
 *  player's own car both flap a hand's breadth over the roof line at most. Only the picture: when they fly off is decided by the swing. Wrecks and other cars show it wide open. */
export const lidOpen = (v: Pick<Car, 'kind' | 'wrecked' | 'rig'>, part: number): number => { const a = v.rig.hinge[part]; return v.kind === 'player' && !v.wrecked ? Math.min(LID, (a * LID) / (part === PART.hood ? 0.95 : 1.4)) : a; };

/** Loose parts swing, drag and finally let go. Cheap: returns at once when nothing is loose. */
export function stepParts(v: Car, dt: number, c: DamageCtx): void {
  if (!v.anyLoose) { let any = false; for (let p = 1; p < PART_COUNT; p++) if (v.parts[p] === PartState.Loose) { any = true; break; } if (!any) return; v.anyLoose = true; }
  let any = false; const hinge = v.rig.hinge, hv = v.hingeVel, sp = v.speed, wind = Math.max(0, v.fwdSpeed), jolt = v.joltY;
  for (let p = 1; p < PART_COUNT; p++) {
    if (v.parts[p] !== PartState.Loose || (p >= PART.glassF && p <= PART.lights)) continue;
    any = true; const t = (v.partTimer[p] += dt); let a = hinge[p], w = hv[p], acc = 0, lo = 0, hi = 1, damp = 3, bounce = 0.35;
    const n = Math.sin(v.clock * (17 + p * 3.1) + p) * Math.min(1, sp / 25);
    switch (p) {
      case PART.hood: acc = -14 * Math.cos(a) + wind * wind * 0.045 * (0.35 + a) + jolt * 0.9 + n * 16; hi = v.kind === 'player' && !v.wrecked ? 0.95 : 1.75; bounce = 0.25;           // the player has to see the road: it never stands upright and soon flies off
        if (t > 0.5 && a > hi - 0.3 && sp > (hi < 1 ? 12 : 24) && (v.partTimer[p] += dt * sp * (hi < 1 ? 0.06 : 0.03)) > 2.2) { setPart(v, p, PartState.Gone, c); continue; } break;
      case PART.trunk: acc = -13 * Math.cos(a) - v.accF * 0.5 + jolt * 0.9 + n * 12; hi = 1.4; break;
      case PART.doorL: acc = -v.accF * 0.55 - wind * 0.28 * a - v.accR * 0.7 + v.yawRate * 3 + n * 7; hi = 1.25; damp = 1.6; break;
      case PART.doorR: acc = -v.accF * 0.55 - wind * 0.28 * a + v.accR * 0.7 - v.yawRate * 3 + n * 7; hi = 1.25; damp = 1.6; break;
      case PART.bumperF: case PART.bumperR: acc = 26 * (0.30 - a) + jolt * 0.6 + n * 22; hi = 0.42; damp = 5; lo = 0.05;
        if (sp > 20 && t > 1 && c.rng.next() < dt * (0.05 + sp * 0.004 + v.wear[p] * 0.08)) { setPart(v, p, PartState.Gone, c); continue; } break;
      case PART.wheelFL: case PART.wheelFR: case PART.wheelRL: case PART.wheelRR:
        a = Math.sin(v.rig.spin[p - PART.wheelFL] * 1.0) * (v.wrecked ? 0.32 : 0.13) * (0.35 + 0.65 * Math.min(1, sp / 20)) + (v.wrecked ? 0.12 : 0.05) * (p & 1 ? -1 : 1); hinge[p] = a; continue; // a bent axle: the wheel leans in at the top, also while driving
      default: acc = 40 * (0.22 - a) + n * 40 + jolt * 0.8; hi = 0.7; damp = 4;
        if (sp > 26 && t > 2.5 && c.rng.next() < dt * 0.25) { setPart(v, p, PartState.Gone, c); continue; }
    }
    w += clamp(acc, -260, 260) * dt; w -= w * Math.min(1, damp * dt); a += clamp(w, -14, 14) * dt;
    if (a < lo) { a = lo; w = Math.abs(w) * bounce; } else if (a > hi) { a = hi; w = -Math.abs(w) * bounce; }
    hinge[p] = a; hv[p] = w;
  }
  v.anyLoose = any;
}
