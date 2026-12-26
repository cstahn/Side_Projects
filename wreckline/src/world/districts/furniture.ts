/** Street furniture with its lights: thin helpers over builder.prop() that also add the lamps that belong to the prop. */
import type { WorldBuilder } from '../builder';
import { propLamps } from '../propdefs';

type Opt = { y?: number; scale?: number; tint?: number };
export function put(b: WorldBuilder, type: string, x: number, z: number, heading = 0, o: Opt = {}): void {
  const p = b.prop(type, x, z, heading, o), L = propLamps(type, p, p.heading, p.scale ?? 1); if (!L.length) return;
  const n = Math.abs(Math.round(p.x * 7.3 + p.z * 3.1)); for (const l of L) { l.phase = (n * 0.137) % 1; if (type === 'lamp' && n % 23 === 5) l.mode = 'flicker'; b.lamps.push(l); } p.lights = L;
}
const STREET = new Set(['lamp', 'lamp_double', 'phonebox', 'bench', 'bin', 'mailbox', 'newsbox', 'hydrant', 'parking_meter', 'trafficlight', 'neon_sign_post', 'tree', 'palm', 'planter', 'bush', 'vending_machine', 'bus_shelter', 'bollard', 'dumpster', 'kiosk', 'crate']);
/** Takes street furniture and its lights away again where a roof is over the road: tunnels have lights on their walls. Below `top` only. */
export function noFurniture(b: WorldBuilder, x0: number, z0: number, x1: number, z1: number, top = 5, types: ReadonlySet<string> = STREET): void {
  for (let i = b.props.length - 1; i >= 0; i--) { const p = b.props[i]; if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1 || p.y > top || !types.has(p.type)) continue; for (const l of p.lights ?? []) { const k = b.lamps.indexOf(l); if (k >= 0) b.lamps.splice(k, 1); } b.props.splice(i, 1); }
}
/** Props in a line from a to c. heading = their front. */
export function line(b: WorldBuilder, type: string, ax: number, az: number, cx: number, cz: number, step: number, heading: number, o: Opt & { skip?: (i: number) => boolean } = {}): void {
  const L = Math.hypot(cx - ax, cz - az), n = Math.max(1, Math.round(L / step)); for (let i = 0; i <= n; i++) { if (o.skip?.(i)) continue; put(b, type, ax + ((cx - ax) * i) / n, az + ((cz - az) * i) / n, heading, o); }
}
