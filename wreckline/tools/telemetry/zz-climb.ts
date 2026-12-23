import { drive, lab, step } from './harness';
import type { Car } from '../../src/vehicle/sim';
export default async function main([sp = '9', id = 'highchair']: string[]) {
  const L = await lab({ car: id }), v = L.car, o = L.vs.spawn('sedan', 'traffic', { x: 0, y: 0, z: -12 }, 0) as Car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, +sp, true); drive(v, { throttle: 0.5 });
  step(L, 110, (i) => { if (i % 4 === 0 && Math.abs(v.pos.z - o.pos.z) < 7) console.log(i, 'z', (v.pos.z - o.pos.z).toFixed(1), 'y', v.pos.y.toFixed(2), 'pitch', (v.fwd.y * 57).toFixed(1), 'comp', [...v.comp].map((x) => x.toFixed(2)).join(' '), 'vy', v.vel.y.toFixed(1), 'sp', v.fwdSpeed.toFixed(1), 'o', o.pos.y.toFixed(2), o.flatNow, o.vel.z.toFixed(1), 'roll', o.right.y.toFixed(2)); });
}
