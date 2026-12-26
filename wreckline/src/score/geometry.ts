import type { V3, Vehicle } from '../core/types';

/** Squared distance from a point to an oriented rectangle. (fx, fz) is its unit long axis. */
const pointRect2 = (px: number, pz: number, cx: number, cz: number, fx: number, fz: number, hx: number, hz: number) => {
  const dx = px - cx, dz = pz - cz;
  const l = Math.max(0, Math.abs(dx * fx + dz * fz) - hz), s = Math.max(0, Math.abs(dz * fx - dx * fz) - hx);
  return l * l + s * s;
};

/** Gap in metres between two oriented rectangles seen from above. 0 when they touch or overlap. */
export function rectGap(
  ax: number, az: number, afx: number, afz: number, ahx: number, ahz: number,
  bx: number, bz: number, bfx: number, bfz: number, bhx: number, bhz: number,
): number {
  const dx = bx - ax, dz = bz - az;
  const c = Math.abs(afx * bfx + afz * bfz), s = Math.abs(afx * bfz - afz * bfx);
  // separating axes: if none of the four keeps them apart, they overlap
  const apart = Math.abs(dx * afx + dz * afz) > ahz + bhz * c + bhx * s
    || Math.abs(dz * afx - dx * afz) > ahx + bhz * s + bhx * c
    || Math.abs(dx * bfx + dz * bfz) > bhz + ahz * c + ahx * s
    || Math.abs(dz * bfx - dx * bfz) > bhx + ahz * s + ahx * c;
  if (!apart) return 0;
  // two convex shapes that do not touch are nearest at a corner of one of them
  let m = Infinity;
  for (let i = 0; i < 4; i++) {
    const u = i & 1 ? 1 : -1, v = i & 2 ? 1 : -1;
    m = Math.min(m,
      pointRect2(ax + afx * ahz * u - afz * ahx * v, az + afz * ahz * u + afx * ahx * v, bx, bz, bfx, bfz, bhx, bhz),
      pointRect2(bx + bfx * bhz * u - bfz * bhx * v, bz + bfz * bhz * u + bfx * bhx * v, ax, az, afx, afz, ahx, ahz));
  }
  return Math.sqrt(m);
}

/** Smallest gap while A slides by (mx, mz) relative to B and ends at its current place. The gap is convex in time, so a ternary search is exact. */
export function sweptGap(
  ax: number, az: number, afx: number, afz: number, ahx: number, ahz: number,
  bx: number, bz: number, bfx: number, bfz: number, bhx: number, bhz: number, mx: number, mz: number,
): number {
  const at = (t: number) => rectGap(ax - mx * (1 - t), az - mz * (1 - t), afx, afz, ahx, ahz, bx, bz, bfx, bfz, bhx, bhz);
  let lo = 0, hi = 1, best = Math.min(at(0), at(1));
  if (best === 0 || mx * mx + mz * mz < 1e-4) return best;
  for (let i = 0; i < 9; i++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3, ga = at(a), gb = at(b);
    best = Math.min(best, ga, gb);
    if (best === 0) return 0;
    if (ga < gb) hi = b; else lo = a;
  }
  return best;
}

const fa = { x: 0, z: 0 }, fb = { x: 0, z: 0 };
/** Direction of the car's long axis on the ground, also when it stands on its nose. */
const flat = (v: Vehicle, o: { x: number; z: number }) => {
  let x = v.fwd.x, z = v.fwd.z, l = Math.hypot(x, z);
  if (l < 0.3) { x = v.right.z; z = -v.right.x; l = Math.hypot(x, z) || 1; }
  o.x = x / l; o.z = z / l;
};
export interface Gap { dist: number; flat: number; over: number }
/**
 * Gap between two vehicles over the last step of dt seconds.
 * flat = seen from above, over = height between them, dist = both together. Only the flat part is swept.
 */
export function vehicleGap(a: Vehicle, b: Vehicle, dt: number, out: Gap): Gap {
  flat(a, fa); flat(b, fb);
  const sa = a.mods.scale || 1, sb = b.mods.scale || 1, ha = a.def.half, hb = b.def.half;
  // a car's origin is on the ground under it, so the lower one reaches 2 x its half height up
  const up = a.pos.y - b.pos.y;
  out.over = Math.max(0, up >= 0 ? up - 2 * hb.y * sb : -up - 2 * ha.y * sa);
  out.flat = sweptGap(a.pos.x, a.pos.z, fa.x, fa.z, ha.x * sa, ha.z * sa, b.pos.x, b.pos.z, fb.x, fb.z, hb.x * sb, hb.z * sb,
    (a.vel.x - b.vel.x) * dt, (a.vel.z - b.vel.z) * dt);
  out.dist = out.over > 0 ? Math.hypot(out.flat, out.over) : out.flat;
  return out;
}
export const relSpeed = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
