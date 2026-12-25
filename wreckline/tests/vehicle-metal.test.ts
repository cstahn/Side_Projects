import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import { Assets } from '../src/render/assets';
import { BULGE, Metal, shapeOf, type Shape } from '../src/vehicle/metal';
import { DENT_RING, makeRig, PART, recordDent } from '../src/vehicle/damage';
import { Layer } from '../src/core/contracts';
import type { Dent } from '../src/core/types';
import { box, drive, lab, step, type Lab } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';

const A = new Assets(), file = fs.readFileSync(new URL('../public/assets/cars.bin', import.meta.url)); A.addPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
const shape = (name: string): Shape => { const m = A.mesh(name), g = m.geometry; return shapeOf(m, { rest: g.attributes.position.array as Float32Array, restN: g.attributes.normal.array as Int16Array, stride: 4, mat: g.attributes.aMat.array, index: g.index!.array }); };
const BODIES = A.names().filter((n) => !n.endsWith('_lo'));
/** How far the worst corner went away from the middle of the car: sideways, up or down, along. Also seen from the middle point. Stiff pieces that sit inside are not the body. */
function out(M: Metal): { axis: number; far: number; at: string } {
  const S = M.shape, P = M.pos, R = S.rest; let axis = -1, far = -1, at = ''; for (let i = 0; i < S.n; i++) { if (S.role[i]) continue; const k = i * 3, x = R[k], y = R[k + 1] - S.mid, z = R[k + 2], X = P[k], Y = P[k + 1] - S.mid, Z = P[k + 2], d = Math.max(Math.sign(x) * (X - x), Math.sign(y) * (Y - y), Math.sign(z) * (Z - z)); if (d > axis) { axis = d; at = [x, R[k + 1], z].map((q) => q.toFixed(2)).join(' '); } far = Math.max(far, Math.hypot(X, Y, Z) - Math.hypot(x, y, z)); }
  return { axis, far, at };
}
const wear = (M: Metal, v: Car): void => { for (let i = Math.max(0, v.rig.dentCount - DENT_RING); i < v.rig.dentCount; i++) M.dent(v.rig.dents[i % DENT_RING], { maxDepth: .62 * Math.min(1.75, Math.max(1, v.def.half.z / 2.3)) }); M.settle(); };
const deepest = (M: Metal): number => { let d = 0; for (let i = 0; i < M.pos.length; i += 3) d = Math.max(d, Math.hypot(M.pos[i] - M.shape.rest[i], M.pos[i + 1] - M.shape.rest[i + 1], M.pos[i + 2] - M.shape.rest[i + 2])); return d; };

describe('metal always goes inwards', () => {
  /** Something solid falls on the car, as the big set pieces do. */
  const drop = (L: Lab, x: number, y: number, z: number, vy: number): void => { const R = L.p.R, b = L.p.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinvel(0, vy, 0)), c = L.p.world.createCollider(R.ColliderDesc.cuboid(.7, .5, .7).setDensity(400).setCollisionGroups(L.p.groups(Layer.SETPIECE, Layer.ALL)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), b); L.p.tag(c, { kind: 'setpiece', index: 0, instigator: 0, until: 0 } as never); };
  const WAYS: Record<string, (L: Lab, v: Car) => void> = {
    'a wall, nose first': (L, v) => { box(L, 0, 2, -30, 20, 2, 1); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 30, true); step(L, 100); },
    'a wall, tail first': (L, v) => { box(L, 0, 2, 25, 20, 2, 1); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 0, true); v.body.setLinvel({ x: 0, y: 0, z: 25 }, true); drive(v, { brake: 1 }); step(L, 100); },
    'a wall, along its side': (L, v) => { box(L, 12, 2, 0, 1, 2, 200); L.vs.place(v, { x: 0, y: 0, z: 0 }, -.5, 30, true); step(L, 120); },
    'a wall, sideways': (L, v) => { box(L, -10, 2, 0, 1, 2, 40); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 5, true); v.body.setLinvel({ x: -24, y: 0, z: 0 }, true); step(L, 80); },
    'a pillar with one shoulder': (L, v) => { box(L, .7, 2, -30, .4, 2, .4); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 34, true); step(L, 100); },
    'a pillar with the door': (L, v) => { box(L, -8, 2, 0, .3, 2, .3); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 0, true); v.body.setLinvel({ x: -26, y: 0, z: 0 }, true); step(L, 80); },
    'a kerb after a jump, on its side and on its roof': (L, v) => { box(L, 0, .1, 0, 8, .1, 1); for (const roll of [1.6, 3.1, -1.4]) { L.vs.place(v, { x: 0, y: 0, z: 0 }, .4, 6, false); v.body.setTranslation({ x: 0, y: 6, z: 0 }, true); v.body.setRotation({ x: 0, y: 0, z: Math.sin(roll / 2), w: Math.cos(roll / 2) }, true); v.body.setLinvel({ x: 4, y: -14, z: 2 }, true); step(L, 120); } },
    'something heavy from above': (L, v) => { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 0, true); drop(L, .2, 4, 0, -12); step(L, 90); drop(L, -.4, 4, 1, -14); step(L, 90); },
    'other cars from the side, from behind and head on': (L, v) => { for (const [x, z, h, s] of [[-14, 0, -Math.PI / 2, 26], [0, 16, 0, 34], [0, -22, Math.PI, 26]]) { L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 0, false); L.vs.spawn('sedan', 'traffic', { x, y: 0, z }, h, { speed: s }); step(L, 100); } },
  };
  for (const [name, go] of Object.entries(WAYS)) for (const car of ['rivet', 'vesper']) test(`${car}: ${name}`, async () => {
    const L = await lab({ car }), v = L.car; go(L, v); expect(v.rig.dentCount, 'it was hit').toBeGreaterThan(0); const M = new Metal(shape(car)); wear(M, v);
    const o = out(M); expect(o.axis, `corner ${o.at}`).toBeLessThan(.03); expect(o.far).toBeLessThan(.03); expect(deepest(M), 'and one sees it').toBeGreaterThan(.04);
    for (const c of L.vs.list as Car[]) if (c !== v && c.rig.dentCount) { const T = new Metal(shape(c.def.model)); wear(T, c); expect(out(T).axis, c.def.id).toBeLessThan(.03); }
  });
  test('whichever way round a caller holds the push, it goes in; along the side it goes in too', async () => {
    const L = await lab(), v = L.car, h = v.def.half, y = v.geom.clear + h.y, top = v.geom.clear + h.y * 2; let n = 0;
    for (const [px, py, pz] of [[h.x, y, .2], [-h.x, y, -.4], [.1, top, .3], [.3, y, -h.z], [-.2, y, h.z], [h.x * .9, y, -h.z * .95]]) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [.6, .2, -.7]]) {
      L.vs.damage(v, { x: px, y: py + v.pos.y, z: pz }, { x: dx, y: dy, z: dz }, 1); const d = v.rig.dents[(v.rig.dentCount - 1) % DENT_RING], s = -(d.dx * d.x / h.x ** 2 + d.dy * (d.y - y) / h.y ** 2 + d.dz * d.z / h.z ** 2); expect(s, [px, py, pz, dx, dy, dz].join()).toBeGreaterThan(.05); expect(Math.hypot(d.dx, d.dy, d.dz)).toBeCloseTo(1, 4); n++; }
    expect(n).toBe(42);
  });
});

/** Twelve heavy hits all round. */
const ROUND = (S: Shape): Dent[] => { let x = 0, z = 0, y = 0; for (let i = 0; i < S.n; i++) { x = Math.max(x, S.rest[i * 3]); y = Math.max(y, S.rest[i * 3 + 1]); z = Math.max(z, S.rest[i * 3 + 2]); } const k = Math.min(1.5, Math.max(.85, z / 2.3)); return [[.55, .4, -1, -.15, 0, 1], [-1, .5, .1, 1, 0, 0], [.2, .4, 1, 0, 0, -1], [1, .45, -.45, -1, 0, .2], [-.6, .4, -1, .1, 0, 1], [.1, 1, .1, 0, -1, 0], [-1, .4, .75, 1, 0, -.2], [.7, .5, 1, -.2, 0, -1], [1, .5, .2, -1, 0, 0], [0, .35, -1, 0, 0, 1], [-.4, 1, -.2, .2, -1, 0], [-.9, .4, -.95, .5, 0, .8]].map(([a, b, c, dx, dy, dz]) => ({ x: a * x * .93, y: b * y, z: c * z, dx, dy, dz, r: .95 * k, depth: .32 * k })); };

describe('every body in the game', () => {
  for (const name of BODIES) test(name, () => {
    const S = shape(name), M = new Metal(S), D = ROUND(S); for (const d of D) M.dent(d, { maxDepth: .62 }); expect(M.settle()).toBe(true); expect(M.settle(), 'nothing left to do').toBe(false);
    const o = out(M); expect(o.axis, o.at).toBeLessThan(BULGE + .002); const P = M.pos, R = S.rest;
    // stiff pieces keep their shape: any two of their corners stay as far apart as they were (what reaches across the car may get shorter)
    let bent = 0; for (const s of S.stiff) if (!s.wide && !s.long) for (let i = 1; i < s.v.length; i += 7) { const a = s.v[0] * 3, b = s.v[i] * 3; if (P[a + 1] < .06 || P[b + 1] < .06) continue; /* the ground may stop them */ bent = Math.max(bent, Math.abs(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) - Math.hypot(R[a] - R[b], R[a + 1] - R[b + 1], R[a + 2] - R[b + 2]))); } expect(bent).toBeLessThan(1e-3);
    // nothing runs through a wheel that was not there before
    let through = 0; for (let i = 0; i < S.n; i++) { if (S.role[i]) continue; const k = i * 3, w = S.wheels[(R[k + 2] > 0 ? 2 : 0) + (R[k] > 0 ? 1 : 0)]; if (!w) continue; const inside = (Q: Float32Array): boolean => Math.abs(Q[k]) > w.x0 && Math.abs(Q[k]) < w.x1 && Math.hypot(Q[k + 1] - w.y, Q[k + 2] - w.z) < w.r * .99; if (inside(P) && !inside(R)) through++; } expect(through, 'corners in a wheel').toBe(0);
    for (let i = 0; i < S.n; i++) if (S.role[i] === 1) expect(P[i * 3]).toBe(R[i * 3]); for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) throw new Error('not a number');
    // light: still one unit long; what has not moved shines as before
    const N = M.nrm, q = 32767; for (let i = 0; i < S.n; i += 5) if (Math.hypot(S.restN[i * 4], S.restN[i * 4 + 1], S.restN[i * 4 + 2]) > q / 2) expect(Math.abs(Math.hypot(N[i * 4], N[i * 4 + 1], N[i * 4 + 2]) / q - Math.hypot(S.restN[i * 4], S.restN[i * 4 + 1], S.restN[i * 4 + 2]) / q)).toBeLessThan(.02);
    M.restore(); expect(M.pos).toEqual(S.rest); expect(M.nrm).toEqual(S.restN);
  });
  test('large triangles get no folds: neighbours never stand further apart than a sheet can bend', () => {
    for (const name of ['sedan', 'van', 'bus', 'boxtruck']) { const S = shape(name), M = new Metal(S); for (const d of ROUND(S)) M.dent(d, { maxDepth: .62 }); M.settle(); const I = S.index, R = S.rest, P = M.pos; let long = 0, sharp = 0; const nrm = (Q: Float32Array, t: number): number[] => { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l, l]; };
      for (let t = 0; t < I.length; t += 3) { if (S.role[I[t]] || S.role[I[t + 1]] || S.role[I[t + 2]]) continue; const a = nrm(R, t), b = nrm(P, t); if (a[3] < .02) continue; /* a big one: a hand's breadth and more */ long++; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < .5) sharp++; } expect(sharp / Math.max(1, long), name).toBeLessThan(.11); /* a hard blow has a steep edge: .06 in v0.2 */ }
  });
  test('the crash bar of the starter moves as one piece, lamps and engine too', () => { const S = shape('rivet'), bar = S.info.pieces.filter((p) => p.part === 0 && p.kinds === 1 << 4 && p.size > 1.1 && Math.abs(p.c[2]) > 2); expect(bar.length).toBeGreaterThan(1); for (const b of bar) expect(b.role).toBe('stiff'); expect(S.info.pieces.filter((p) => p.part === PART.lights && p.size < .3).every((p) => p.role === 'stiff')).toBe(true); });
  test('every car with doors has windows that go with them', () => { for (const n of BODIES) { const S = shape(n), doors = S.info.pieces.some((p) => p.part === PART.doorL), panes = S.info.pieces.some((p) => p.part === PART.glassL); if (doors && panes && n !== 'nightbus') /* its front door is all glass */ expect(S.panes.map((p) => p.door).sort(), n).toEqual([PART.doorL, PART.doorR]); } });
  test('a second hit at the same place makes no new folds, and a gone pane stays gone', () => {
    const S = shape('rivet'), M = new Metal(S), d: Dent = { x: .9, y: .7, z: -.1, dx: -1, dy: 0, dz: 0, r: .8, depth: .25 }; M.dent(d); M.settle(); const one = M.pos.slice(); M.dent({ ...d, depth: 1e-6 }); M.settle(); let more = 0; for (let i = 0; i < one.length; i++) more = Math.max(more, Math.abs(one[i] - M.pos[i])); expect(more).toBeLessThan(1e-4);
    const pane = S.panes.find((p) => p.door === PART.doorR)!; M.hide(pane.v); M.dent(d); M.settle(); const a = pane.v[0] * 3; for (const i of pane.v) for (let c = 0; c < 3; c++) expect(M.pos[i * 3 + c]).toBe(M.pos[a + c]);
  });
  /** Furthest place along one axis among the corners `on` picks. */
  const reach = (M: Metal, axis: 0 | 1 | 2, sign: 1 | -1, on: (x: number, y: number, z: number) => boolean): number => { const R = M.shape.rest; let m = -1e9; for (let i = 0; i < M.shape.n; i++) if (!M.shape.role[i] && on(R[i * 3], R[i * 3 + 1], R[i * 3 + 2])) m = Math.max(m, M.pos[i * 3 + axis] * sign); return m; };
  test('nine hard blows break the outline: nose, roof and boot, and none of it further than half a metre', () => {
    const S = shape('rivet'), M = new Metal(S), v = { def: { half: { x: .95, y: .55, z: 2.3 } }, geom: { clear: .17 }, heavy: false, rig: makeRig() } as unknown as Car, hit = (x: number, y: number, z: number, dx: number, dy: number, dz: number, f: number): void => recordDent(v, x, y, z, dx, dy, dz, f), mid = (x: number): boolean => Math.abs(x) < .3; const nose = reach(M, 2, -1, mid), tail = reach(M, 2, 1, mid), roof = reach(M, 1, 1, (x, y, z) => mid(x) && y > 1 && Math.abs(z - .3) < .3);
    for (const x of [.55, .1, -.4]) { hit(x, .6, -2.3, -.1, 0, 1, 1.4); hit(x, .65, 2.3, .1, 0, -1, 1.2); } hit(0, 1.27, .3, 0, -1, 0, 1.4); hit(.95, .75, -.1, -1, 0, 0, 1.2); hit(.95, .75, .5, -1, 0, 0, 1.2); for (let i = 0; i < v.rig.dentCount; i++) M.dent(v.rig.dents[i], { maxDepth: .46 }); M.settle();
    expect(nose - reach(M, 2, -1, mid)).toBeGreaterThan(.18); expect(tail - reach(M, 2, 1, mid)).toBeGreaterThan(.15); expect(roof - reach(M, 1, 1, (x, y, z) => mid(x) && y > 1 && Math.abs(z - .3) < .3)).toBeGreaterThan(.1); expect(deepest(M)).toBeGreaterThan(.4); expect(out(M).axis).toBeLessThan(BULGE + .002);
    // the folds are no pattern: along the door no distance fits all of them
    const side: number[] = []; for (let z = -.6; z < .7; z += .04) side.push(reach(M, 0, 1, (x, y, q) => x > .6 && Math.abs(y - .7) < .07 && Math.abs(q - z) < .04)); const w = side.map((a, i) => (i && i < side.length - 1 ? a - (side[i - 1] + side[i + 1]) / 2 : 0)), pow = w.reduce((n, a) => n + a * a, 0); let best = 0; for (let lag = 3; lag < 12; lag++) { let c = 0; for (let i = lag; i < w.length; i++) c += w[i] * w[i - lag]; best = Math.max(best, c / pow); } expect(best).toBeLessThan(.75);
  });
  test('metal that has been hit once gives way more easily', () => { const v = { def: { half: { x: .95, y: .55, z: 2.3 } }, geom: { clear: .17 }, heavy: false, rig: makeRig() } as unknown as Car; recordDent(v, .3, .6, -2.3, 0, 0, 1, .8); recordDent(v, .2, .6, -2.3, 0, 0, 1, .8); recordDent(v, 0, .6, 2.3, 0, 0, -1, .8); const [a, b, c] = v.rig.dents; expect(b.depth / a.depth).toBeCloseTo(1.4, 2); expect(c.depth).toBeCloseTo(a.depth, 5); });
  test('a bus breaks its back: the middle hangs down, the wheels stay, a later dent does not lift it again', () => {
    const S = shape('bus'), M = new Metal(S), top = (z: number): number => reach(M, 1, 1, (_x, y, q) => y > 2 && Math.abs(q - z) < .7); const z0 = (S.wheels[0].z + S.wheels[2].z) / 2, a = top(z0), e = top(S.wheels[2].z + .8); M.sag(.4); M.settle(); expect(a - top(z0)).toBeGreaterThan(.2); expect(e - top(S.wheels[2].z + .8)).toBeLessThan(.12); for (let i = 0; i < S.n; i++) { if (S.role[i] === 1) expect(M.pos[i * 3 + 1]).toBe(S.rest[i * 3 + 1]); if (M.pos[i * 3 + 1] < Math.min(.05, S.rest[i * 3 + 1]) - 1e-5) throw new Error('through the ground'); }
    const low = top(z0); M.dent({ x: 1.2, y: 1.6, z: z0, dx: -1, dy: 0, dz: 0, r: 1.2, depth: .3 }); M.settle(); expect(top(z0)).toBeLessThan(low + .03); const now = M.pos.slice(), again = M.keep()!; M.restore(); again(); expect(M.pos).toEqual(now); M.dent({ x: 1.2, y: 1.6, z: z0, dx: -1, dy: 0, dz: 0, r: 1.2, depth: .01 }); expect(top(z0)).toBeLessThan(low + .03); M.restore(); expect(M.pos).toEqual(S.rest);
  });
  test('fast enough for a pile-up: a dozen dents in one body and its light', () => { const S = shape('sedan'), M = new Metal(S), D = ROUND(S); let best = 1e9; for (let k = 0; k < 25; k++) { const t = performance.now(); for (const d of D) M.dent(d); M.settle(); best = Math.min(best, performance.now() - t); } expect(best).toBeLessThan(9); });   // best of 25: other programs may be hogging the machine
});
