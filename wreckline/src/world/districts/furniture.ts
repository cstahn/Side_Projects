/** Street furniture with its lights: thin helpers over builder.prop() that also add the lamps that belong to the prop. */
import type { WorldBuilder } from '../builder';
import { propLamps } from '../propdefs';

type Opt = { y?: number; scale?: number; tint?: number };
export function put(b: WorldBuilder, type: string, x: number, z: number, heading = 0, o: Opt = {}): void {
  const p = b.prop(type, x, z, heading, o), L = propLamps(type, p, p.heading, p.scale ?? 1); if (!L.length) return;
  const n = Math.abs(Math.round(p.x * 7.3 + p.z * 3.1)); for (const l of L) { l.phase = (n * 0.137) % 1; if (type === 'lamp' && n % 23 === 5) l.mode = 'flicker'; b.lamps.push(l); } p.lights = L;
}
/** Props in a line from a to c. heading = their front. */
export function line(b: WorldBuilder, type: string, ax: number, az: number, cx: number, cz: number, step: number, heading: number, o: Opt & { skip?: (i: number) => boolean } = {}): void {
  const L = Math.hypot(cx - ax, cz - az), n = Math.max(1, Math.round(L / step)); for (let i = 0; i <= n; i++) { if (o.skip?.(i)) continue; put(b, type, ax + ((cx - ax) * i) / n, az + ((cz - az) * i) / n, heading, o); }
}
