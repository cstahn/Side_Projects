/**
 * THE FRAME: what has to be in the picture of a crash, and where the camera stands so that all of it is. Pure geometry, no walls, no game
 * objects: the director (camera.ts) looks for the free places and moves there smoothly.
 *
 * Everything that matters is a dot with a weight from 0 to 1. A dot that fades is drawn in towards the wreck, so the picture closes slowly
 * and never jumps. `fit` finds the shortest distance from which every dot lies inside SAFE, the part of the screen without bill and buttons, and none of them nearer to the lens than 5 m.
 */
import type { V3 } from '../../core/types';
import { clamp } from '../../core/math';

/** In half screens from the middle. The bill hangs at the top, thumbs lie in the lower corners. */
export const SAFE = { side: 0.78, top: 0.38, low: -0.72 } as const;
/** A camera place relative to the thing it belongs to: metres to the right, up the picture, and back. */
export interface Rig { r: number; u: number; d: number }

export class Dots {
  n = 0; readonly x = new Float32Array(120); readonly y = new Float32Array(120); readonly z = new Float32Array(120);
  clear(): void { this.n = 0; }
  /** w = 0..1, how far from the origin o the dot may pull the picture. */
  add(o: V3, x: number, y: number, z: number, w = 1): void { if (w <= 0.02 || this.n >= 120) return; const k = Math.min(1, w), i = this.n++; this.x[i] = o.x + (x - o.x) * k; this.y[i] = o.y + (y - o.y) * k; this.z[i] = o.z + (z - o.z) * k; }
}

/** tan = tangent of half the vertical field of view. The distance stays between least and most; when that is too near for everything, the origin still stays in. */
export function fit(o: V3, D: Dots, yaw: number, pitch: number, tan: number, aspect: number, least: number, most: number, q: Rig): Rig {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), a = SAFE.side * tan * aspect, t = SAFE.top * tan, l = SAFE.low * tan;
  let A = 0, B = 0, U = 0, V = 0, F = 0; // the origin itself: right 0, up 0, ahead 0
  for (let i = 0; i < D.n; i++) {
    const x = D.x[i] - o.x, y = D.y[i] - o.y, z = D.z[i] - o.z, r = x * cy - z * sy, u = -x * sy * sp + y * cp - z * cy * sp, f = -x * sy * cp - y * sp - z * cy * cp;
    A = Math.max(A, r - a * f); B = Math.min(B, r + a * f); U = Math.max(U, u - t * f); V = Math.min(V, u - l * f); F = Math.max(F, -f);
  }
  const d = clamp(Math.max((A - B) / (2 * a), (U - V) / (t - l), F + 5), least, most); q.d = d; q.r = clamp((A + B) / 2, -a * d, a * d); q.u = clamp((U - t * d + V - l * d) / 2, -t * d, -l * d); return q;
}
/** Where the camera stands for a rig. */
export function place(o: V3, yaw: number, pitch: number, q: Rig, p: V3): V3 {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch); p.x = o.x + cy * q.r - sy * sp * q.u + sy * cp * q.d; p.y = o.y + cp * q.u + sp * q.d; p.z = o.z - sy * q.r - cy * sp * q.u + cy * cp * q.d; return p;
}
/** Is this point on the screen, seen from this rig? */
export function inside(o: V3, yaw: number, pitch: number, q: Rig, tan: number, aspect: number, px: number, py: number, pz: number): boolean {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), x = px - o.x, y = py - o.y, z = pz - o.z, k = (q.d - x * sy * cp - y * sp - z * cy * cp) * tan, u = -x * sy * sp + y * cp - z * cy * sp - q.u; return k > 0.5 && Math.abs(x * cy - z * sy - q.r) < k * aspect * 0.94 && u < k * 0.66 && u > -k * 0.94;
}
/** Shift a rig just as much as it takes to have the origin on the screen again. edge = half screens. */
export function hold(q: Rig, tan: number, aspect: number, edge = 0.84): void { const a = edge * tan * aspect * q.d, b = edge * tan * q.d; q.r = clamp(q.r, -a, a); q.u = clamp(q.u, -b * 0.5, b); }
/** Shift a rig so that the origin sits inside a window of the screen, in half screens: at most `side` from the middle, between low and high. */
export function seat(q: Rig, tan: number, aspect: number, side: number, low: number, high: number): void { const a = tan * aspect * q.d, b = tan * q.d; q.r = clamp(q.r, -side * a, side * a); q.u = clamp(q.u, -high * b, -low * b); }
