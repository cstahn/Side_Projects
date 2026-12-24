/**
 * Damage: dents, loose and lost parts, glass, health.
 *
 * The sim records WHAT happened in `vehicle.rig` and `vehicle.parts`. The view draws it:
 *  - `rig.dents` is a ring of the newest DENT_RING dents. `rig.dentCount` is the total so far; dent number i (0-based) sits
 *    at `rig.dents[i % DENT_RING]`. The view keeps its own counter and calls `applyDent` for each one it has not seen.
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
    scratch: 0, glass: 0, brakeLight: false, reverse: false, indicator: 0, repaired: 0,
  };
}

// ------------------------------------------------------------------ bending a mesh (pure, used by the view)
export interface DentOptions {
  /** Part index of vertex i is partOf[i * partStride + partOffset]. Defaults 1 and 0. Pass aMat's array with 4 and 3. */
  partStride?: number; partOffset?: number;
  /** Bit p set = do not touch part p. Wheels are always skipped. */
  skipMask?: number;
  /** Furthest any vertex may move from its rest position, metres. */
  maxDepth?: number;
  /** 0 = smooth bowl, 1 = very crumpled. */
  noise?: number;
  /** Optional normals to tilt so gloss breaks up over the dent. Same component type for both; int8, int16 or float. */
  normals?: Int8Array | Int16Array | Float32Array; restNormals?: Int8Array | Int16Array | Float32Array; normalStride?: number;
}
/** Reused between calls. `ranges` holds `n` pairs [first vertex, vertex count]. */
export interface DentResult { touched: number; n: number; ranges: number[] }
const result: DentResult = { touched: 0, n: 0, ranges: [] };

/** Three sets of folds that cross at odd angles: direction, folds per metre, share. Sheet metal keeps flat faces and gets sharp lines between them. */
const FOLD = [[.80, .33, .50, 2.1, .44], [-.55, .62, .56, 3.3, .32], [.28, -.74, .61, 5.6, .24]] as const, SLOPE = 4 * (2.1 * .44 + 3.3 * .32 + 5.6 * .24);
/** The folds of every corner of a body and which way they slope, worked out once per body (they hang on the resting place only, so split corners stay together): four bytes per corner. A body of 40,000 corners then takes a dent in about a millisecond. */
const known = new WeakMap<Float32Array, Int8Array>();
export function folds(rest: Float32Array): Int8Array {
  let F = known.get(rest); if (F) return F; const n = rest.length / 3; F = new Int8Array(n * 4);
  for (let i = 0, k = 0; k < n * 3; i += 4, k += 3) {
    const x = rest[k], y = rest[k + 1], z = rest[k + 2], bend = Math.sin(x * 1.9 + y * 2.3 + .7) * .16 + Math.sin(z * 1.7 - y * 1.3) * .19; let c = 0, gx = 0, gy = 0, gz = 0; // the lines run a little crooked
    for (const [dx, dy, dz, f, a] of FOLD) { let t = (x * dx + y * dy + z * dz) * f + bend * f; t -= Math.floor(t); const up = t < .38; c += a * (up ? t / .38 * 2 - 1 : 1 - (t - .38) / .62 * 2); const s = a * f * (up ? 2 / .38 : -2 / .62); gx += s * dx; gy += s * dy; gz += s * dz; }
    F[i] = Math.round(clamp(c, -1, 1) * 127); F[i + 1] = Math.round(clamp(gx / SLOPE, -1, 1) * 127); F[i + 2] = Math.round(clamp(gy / SLOPE, -1, 1) * 127); F[i + 3] = Math.round(clamp(gz / SLOPE, -1, 1) * 127);
  }
  known.set(rest, F); return F;
}

/**
 * Bend `positions` (xyz per vertex) with one dent. `rest` is the undamaged copy. Returns which vertices moved.
 * Deterministic. Nothing is allocated after the first dent of a body (`folds`); about 1 ms for a car of 40,000 corners.
 */
export function applyDent(positions: Float32Array, rest: Float32Array, dent: Dent, partOf: ArrayLike<number> | null, o: DentOptions = {}): DentResult {
  const ps = o.partStride ?? 1, po = o.partOffset ?? 0, skip = (o.skipMask ?? 0) | WHEEL_BITS;
  const maxD = o.maxDepth ?? 0.5, noise = o.noise ?? 0.45, nrm = o.normals, rn = o.restNormals, ns = o.normalStride ?? 3;
  const { x: cx, y: cy, z: cz, r, depth } = dent, r2 = r * r, count = Math.min(positions.length, rest.length) / 3;
  const dl = Math.hypot(dent.dx, dent.dy, dent.dz) || 1, dx = dent.dx / dl, dy = dent.dy / dl, dz = dent.dz / dl;
  result.touched = 0; result.n = 0;
  if (!(r > 0) || !(depth > 0)) return result;
  const F = folds(rest), ranges = result.ranges, unit = nrm instanceof Int8Array ? 1 / 127 : nrm instanceof Int16Array ? 1 / 32767 : 1; let start = -1, last = -100;
  for (let i = 0, k = 0; i < count; i++, k += 3) {
    const x = rest[k], ex = x - cx; if (ex > r || ex < -r) continue;
    const z = rest[k + 2], ez = z - cz; if (ez > r || ez < -r) continue;
    const y = rest[k + 1], ey = y - cy, d2 = ex * ex + ey * ey + ez * ez; if (d2 >= r2) continue;
    if (partOf && (skip >> partOf[i * ps + po]) & 1) continue;
    const q = 1 - d2 / r2, f = q * q, h = i * 4, c = F[h] / 127;
    // The bowl, uneven, plus folds that are strongest halfway out where sheet metal buckles.
    const push = depth * f * (1 + noise * 0.6 * c), fold = depth * noise * 0.55 * q * (1 - q) * 4 * c;
    let px = positions[k] + dx * push - ex / r * fold * 0.5, py = positions[k + 1] + dy * push + fold * 0.35, pz = positions[k + 2] + dz * push - ez / r * fold * 0.5;
    // Never further than maxDepth from rest, never through the floor or the middle of the car.
    let mx = px - x, my = py - y, mz = pz - z; const m = Math.sqrt(mx * mx + my * my + mz * mz);
    if (m > maxD) { const s = maxD / m; mx *= s; my *= s; mz *= s; }
    px = x + mx; py = y + my; pz = z + mz;
    if (px * x < 0) px = 0; if (pz * z < 0) pz = 0; if (py < 0.05 && y >= 0.05) py = 0.05;
    positions[k] = px; positions[k + 1] = py; positions[k + 2] = pz;
    if (nrm && rn) {
      // n' = n - (d . n) grad(push) - (e . n) grad(fold): the bowl tilts it softly, every face between two folds gets a tilt of its own.
      const j = i * ns, s8 = unit; let nx = nrm[j] * s8, ny = nrm[j + 1] * s8, nz = nrm[j + 2] * s8;
      const dn = dx * nx + dy * ny + dz * nz, g = 4 * q / r2 * depth * dn, en = (ex * nx + ez * nz) / r * -0.5 + ny * 0.35, w = clamp(depth * noise * (dn * f * 0.6 + en * 2.2 * q * (1 - q)), -0.16, 0.16) * SLOPE / 127;
      nx += ex * g - w * F[h + 1]; ny += ey * g - w * F[h + 2]; nz += ez * g - w * F[h + 3];
      const l = 1 / (s8 * (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1));
      nrm[j] = s8 === 1 ? nx * l : Math.round(nx * l); nrm[j + 1] = s8 === 1 ? ny * l : Math.round(ny * l); nrm[j + 2] = s8 === 1 ? nz * l : Math.round(nz * l);
    }
    result.touched++;
    if (i - last > 96) { if (start >= 0) { ranges[result.n * 2] = start; ranges[result.n * 2 + 1] = last - start + 1; result.n++; } start = i; }
    last = i;
  }
  if (start >= 0) { ranges[result.n * 2] = start; ranges[result.n * 2 + 1] = last - start + 1; result.n++; }
  return result;
}

/** Undo everything. */
export function restoreMesh(positions: Float32Array, rest: Float32Array, normals?: Int8Array | Int16Array | Float32Array, restNormals?: Int8Array | Int16Array | Float32Array): void {
  positions.set(rest); if (normals && restNormals) (normals as Float32Array).set(restNormals as Float32Array);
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
  const r = v.rig; r.hinge.fill(0); r.glass = 0; r.scratch = 0; r.repaired++; v.health = 1; v.pull = 0;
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

/**
 * Record a hit in vehicle space. (lx,ly,lz) = where, (dx,dy,dz) = which way the metal is pushed, force 0..3.
 * Dents, part wear, glass. Health is handled by the caller, which knows about armour and who did it.
 */
export function recordHit(v: Car, lx: number, ly: number, lz: number, dx: number, dy: number, dz: number, force: number, c: DamageCtx): void {
  if (!(force > 0.05)) return;
  const h = v.def.half, y0 = v.geom.clear, big = clamp(h.z / 2.3, 0.85, 1.5), rig = v.rig;
  force = Math.min(3, force);
  if (force > 0.12) {
    const d = rig.dents[rig.dentCount % DENT_RING]; rig.dentCount++;
    d.x = clamp(lx, -h.x, h.x); d.y = clamp(ly, y0, y0 + h.y * 2); d.z = clamp(lz, -h.z, h.z);
    const l = Math.hypot(dx, dy, dz) || 1; d.dx = dx / l; d.dy = dy / l; d.dz = dz / l;
    d.r = (0.5 + 0.32 * force) * big; d.depth = clamp(0.06 + 0.17 * force, 0, 0.5) * (v.heavy ? 1.65 : Math.min(1.2, big)); // buses and trucks fold like cars do, not a hand's breadth
  }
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
        a = Math.sin(v.rig.spin[p - PART.wheelFL] * 1.0) * (v.wrecked ? 0.32 : 0.13) * (0.35 + 0.65 * Math.min(1, sp / 20)) + (v.wrecked ? 0.12 : 0); hinge[p] = a; continue;
      default: acc = 40 * (0.22 - a) + n * 40 + jolt * 0.8; hi = 0.7; damp = 4;
        if (sp > 26 && t > 2.5 && c.rng.next() < dt * 0.25) { setPart(v, p, PartState.Gone, c); continue; }
    }
    w += clamp(acc, -260, 260) * dt; w -= w * Math.min(1, damp * dt); a += clamp(w, -14, 14) * dt;
    if (a < lo) { a = lo; w = Math.abs(w) * bounce; } else if (a > hi) { a = hi; w = -Math.abs(w) * bounce; }
    hinge[p] = a; hv[p] = w;
  }
  v.anyLoose = any;
}
