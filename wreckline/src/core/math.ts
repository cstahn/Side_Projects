import type { Q4, V3 } from './types';

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, x: number) => clamp01((x - a) / (b - a));
export const smooth = (a: number, b: number, x: number) => { const t = invLerp(a, b, x); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach: rate = fraction per second in exponential terms. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const approach = (a: number, b: number, step: number) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
export const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

export const set = (o: V3, x: number, y: number, z: number): V3 => { o.x = x; o.y = y; o.z = z; return o; };
export const copy = (o: V3, a: V3): V3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const add = (o: V3, a: V3, b: V3): V3 => set(o, a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (o: V3, a: V3, b: V3): V3 => set(o, a.x - b.x, a.y - b.y, a.z - b.z);
export const mad = (o: V3, a: V3, b: V3, k: number): V3 => set(o, a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
export const scale = (o: V3, a: V3, k: number): V3 => set(o, a.x * k, a.y * k, a.z * k);
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (o: V3, a: V3, b: V3): V3 => set(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a: V3) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const lenXZ = (a: V3) => Math.sqrt(a.x * a.x + a.z * a.z);
export const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const distXZ = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (o: V3, a: V3): V3 => { const l = len(a) || 1; return scale(o, a, 1 / l); };

/** Rotate a by quaternion q. */
export const rotate = (o: V3, q: Q4, a: V3): V3 => {
  const { x, y, z } = a, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return set(o, x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx);
};
export const unrotate = (o: V3, q: Q4, a: V3): V3 => { T.x = -q.x; T.y = -q.y; T.z = -q.z; T.w = q.w; return rotate(o, T, a); };
const T: Q4 = { x: 0, y: 0, z: 0, w: 1 };
/** Heading 0 faces -Z. Positive heading turns LEFT (counter-clockwise from above), like three.js rotation.y. */
export const quatFromHeading = (o: Q4, h: number): Q4 => { o.x = 0; o.z = 0; o.y = Math.sin(h / 2); o.w = Math.cos(h / 2); return o; };
export const headingOf = (dirX: number, dirZ: number) => Math.atan2(-dirX, -dirZ);
export const headingFwd = (o: V3, h: number): V3 => set(o, -Math.sin(h), 0, -Math.cos(h));
export const slerp = (o: Q4, a: Q4, b: Q4, t: number): Q4 => {
  let bx = b.x, by = b.y, bz = b.z, bw = b.w, c = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0 = 1 - t, k1 = t;
  if (c < 0.9995) { const w = Math.acos(c), s = Math.sin(w); k0 = Math.sin(k0 * w) / s; k1 = Math.sin(k1 * w) / s; }
  o.x = a.x * k0 + bx * k1; o.y = a.y * k0 + by * k1; o.z = a.z * k0 + bz * k1; o.w = a.w * k0 + bw * k1;
  const l = Math.hypot(o.x, o.y, o.z, o.w) || 1; o.x /= l; o.y /= l; o.z /= l; o.w /= l; return o;
};
