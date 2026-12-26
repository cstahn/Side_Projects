/** A crushed side never lets the tyre out: seen from the side, what was covered by sheet metal before a hit is covered after it. On the road and in a hard bend the wheel sits 5 to 13 cm higher in its arch than in the model. Before v0.3's repair: 123, 227 and 271 of 300. */
import fs from 'node:fs';
import { expect, test } from 'vitest';
import { Assets } from '../src/render/assets';
import { Metal, shapeOf, type Shape } from '../src/vehicle/metal';
import { makeRig, recordDent } from '../src/vehicle/damage';
import type { Car } from '../src/vehicle/sim';

const A = new Assets(), file = fs.readFileSync(new URL('../public/assets/cars.bin', import.meta.url)); A.addPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
const shape = (name: string): Shape => { const m = A.mesh(name), g = m.geometry; return shapeOf(m, { rest: g.attributes.position.array as Float32Array, restN: g.attributes.normal.array as Int16Array, stride: 4, mat: g.attributes.aMat.array, index: g.index!.array }); };
let LIFT = .05; const G = .025;
/** Seen from the left (-1) or right (1): how far out the outermost wheel (true) or body (false) reaches at every place of a grid round the wheels. */
function look(S: Shape, P: Float32Array, side: number, wheel: boolean, z0: number, W: number, H: number, only: number): Float32Array {
  const out = new Float32Array(W * H).fill(-1), I = S.index, w = S.wheels[only]; for (let t = 0; t < I.length; t += 3) {
    const r = S.role[I[t]]; if ((r === 1) !== wheel) continue; const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (S.rest[a] * side < .2) continue; const up = wheel ? LIFT : 0, ay = P[a + 1] + up, by = P[b + 1] + up, cy = P[c + 1] + up, az = P[a + 2], bz = P[b + 2], cz = P[c + 2]; if (Math.max(az, bz, cz) < w.z - w.r - .1 || Math.min(az, bz, cz) > w.z + w.r + .1) continue;
    const d = (by - ay) * (cz - az) - (cy - ay) * (bz - az); if (Math.abs(d) < 1e-9) continue; const i0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / G)), i1 = Math.min(W - 1, Math.floor((Math.max(az, bz, cz) - z0) / G)), j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) / G)), j1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const y = j * G - ay, z = z0 + i * G - az, u = (y * (cz - az) - (cy - ay) * z) / d, v = ((by - ay) * z - y * (bz - az)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue; const x = (P[a] + (P[b] - P[a]) * u + (P[c] - P[a]) * v) * side; if (x > out[j * W + i]) out[j * W + i] = x; }
  } return out;
}
/** Square centimetres of tyre that stand outside sheet metal which hid them before. */
function bare(S: Shape, P: Float32Array, only: number): number {
  const w = S.wheels[only], side = only & 1 ? 1 : -1, z0 = w.z - w.r - .05, W = Math.ceil((w.r * 2 + .1) / G) + 1, H = Math.ceil((w.y + w.r + .12) / G) + 1, r = look(S, S.rest, side, false, z0, W, H, only), t = look(S, S.rest, side, true, z0, W, H, only), n = look(S, P, side, false, z0, W, H, only); let k = 0; for (let i = 0; i < r.length; i++) if (t[i] > 0 && r[i] > t[i] && n[i] <= t[i]) k++; return k * G * G * 1e4;
}
const CARS = ['rivet', 'vesper', 'pico', 'tusk', 'sedan'];
for (const lift of [.05, .09, .13]) test(`sixty heavy blows on the side of five cars, the wheel ${lift * 100} cm up: the tyre stays behind the panel`, () => {
  LIFT = lift; let seed = 7; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647, say: string[] = []; let bad = 0, all = 0, sum = 0; for (const name of CARS) {
    const S = shape(name); let hx = 0, hz = 0, top = 0; for (let i = 0; i < S.n; i++) { hx = Math.max(hx, S.rest[i * 3]); top = Math.max(top, S.rest[i * 3 + 1]); hz = Math.max(hz, S.rest[i * 3 + 2]); } const y0 = .17, M = new Metal(S), n0 = bad; let worst = 0;
    for (let k = 0; k < 60; k++) {
      const v = { def: { half: { x: hx, y: (top - y0) / 2, z: hz } }, geom: { clear: y0 }, heavy: false, rig: makeRig() } as unknown as Car, side = rnd() < .5 ? -1 : 1, hits = 1 + Math.floor(rnd() * 4); M.restore(); for (let i = 0; i < hits; i++) recordDent(v, side * hx, .35 + rnd() * .7, (rnd() * 2 - 1) * hz * .95, -side, rnd() * .5 - .35, rnd() * .8 - .4, .8 + rnd() * .5);
      for (let i = 0; i < v.rig.dentCount; i++) M.dent(v.rig.dents[i], { maxDepth: k % 3 ? .46 : .62 }); let b = 0; for (const w of side > 0 ? [1, 3] : [0, 2]) b = Math.max(b, bare(S, M.pos, w)); all++; sum += b; if (b > 25) bad++; worst = Math.max(worst, b);
    } say.push(`${name} ${bad - n0}/60, worst ${Math.round(worst)} cm2`);
  }
  expect(sum / all).toBeLessThan(6); expect(bad, say.join()).toBeLessThan(all * .03);
}, 60000);
