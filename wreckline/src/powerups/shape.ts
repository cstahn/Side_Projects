/** Builds small solid props in the game's own vertex format, so they get the same light, gloss and wet reflections as everything else. */
import * as THREE from 'three';
import { Kind, type KindId } from '../render/kinds';

export interface Look { c: number; kind?: KindId; gloss?: number; glow?: number; ao?: number }
const V = new THREE.Vector3(), N = new THREE.Matrix3();

export class Shape {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private m: number[] = []; private i: number[] = [];
  /** Put a three.js geometry in. `paint` may colour each vertex by its own position. */
  add(g: THREE.BufferGeometry, look: Look | ((x: number, y: number, z: number) => Look), at?: THREE.Matrix4): this {
    const base = this.p.length / 3, P = g.attributes.position, Q = g.attributes.normal; if (at) N.getNormalMatrix(at);
    for (let k = 0; k < P.count; k++) {
      V.fromBufferAttribute(P as THREE.BufferAttribute, k); const L = typeof look === 'function' ? look(V.x, V.y, V.z) : look; if (at) V.applyMatrix4(at); this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(Q as THREE.BufferAttribute, k); if (at) V.applyMatrix3(N); V.normalize(); this.n.push(V.x, V.y, V.z);
      this.c.push((L.c >> 16) & 255, (L.c >> 8) & 255, L.c & 255, Math.round((L.ao ?? 1) * 255)); this.m.push(L.kind ?? Kind.MATTE, Math.round((L.gloss ?? 0.3) * 255), Math.round((L.glow ?? 0) * 255), 0);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    g.dispose(); return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, look: Look, rx = 0, ry = 0, rz = 0): this { return this.add(new THREE.BoxGeometry(w, h, d), look, at(x, y, z, rx, ry, rz)); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.m), 4));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const E = new THREE.Euler(), Qt = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Qt.setFromEuler(E.set(rx, ry, rz)), S1);

const HAZ_A = 0xffc21a, HAZ_B = 0x15151f;
/** Horseshoe magnet, standing on its bend, 1.2 m wide. */
export function magnetShape(): THREE.BufferGeometry {
  const s = new Shape(), pink: Look = { c: 0xff3d7f, kind: Kind.PAINT, gloss: 0.9 }, tip: Look = { c: 0xf4f7ff, kind: Kind.METAL, gloss: 0.9 };
  s.add(new THREE.TorusGeometry(0.46, 0.17, 10, 14, Math.PI), pink, at(0, 0.64, 0, 0, 0, Math.PI));
  for (const x of [-0.46, 0.46]) { s.add(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10), pink, at(x, 0.79, 0)); s.add(new THREE.CylinderGeometry(0.175, 0.175, 0.24, 10), tip, at(x, 1.06, 0)); s.add(new THREE.TorusGeometry(0.2, 0.035, 6, 12), { c: 0xff8fc4, kind: Kind.GLOW, glow: 0.9 }, at(x, 0.95, 0, Math.PI / 2)); }
  s.box(0.5, 0.1, 0.5, 0, 0.03, 0, { c: 0x22222e, gloss: 0.5 }); return s.build();
}
/** V-shaped ram blade, 2.4 m wide, bottom at y = 0, its tip at z = -0.9. */
export function plowShape(): THREE.BufferGeometry {
  const s = new Shape(), W = 1.2, seg = 5, H = [0, 0.18, 0.55, 0.95], Z = [-0.14, -0.02, 0.05, -0.05];           // cross-section: a curved blade
  const quad = (q: number[], look: Look) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); s.add(g, look); };
  for (const side of [-1, 1]) for (let i = 0; i < seg; i++) for (let k = 0; k < 3; k++) {
    const a = i / seg, b = (i + 1) / seg, z = (t: number, n: number) => -0.9 + t * 0.9 + Z[n], A = [side * a * W, H[k], z(a, k)], B = [side * b * W, H[k], z(b, k)], C = [side * b * W, H[k + 1], z(b, k + 1)], D = [side * a * W, H[k + 1], z(a, k + 1)];
    quad(side > 0 ? [...B, ...A, ...D, ...C] : [...A, ...B, ...C, ...D], { c: i % 2 ? HAZ_A : HAZ_B, kind: Kind.PAINT, gloss: 0.8 });
    for (const p of [A, B, C, D]) p[2] += 0.07; quad(side > 0 ? [...A, ...B, ...C, ...D] : [...B, ...A, ...D, ...C], { c: 0x2a2a36, gloss: 0.5 });
  }
  const ang = Math.atan2(0.9, W), L = Math.hypot(0.9, W);
  for (const side of [-1, 1]) { s.box(L, 0.05, 0.05, side * W / 2, 0.03, -0.62, { c: 0xffe27a, kind: Kind.GLOW, glow: 1 }, 0, -side * ang, 0); s.box(L, 0.06, 0.09, side * W / 2, 0.97, -0.48, { c: 0x8b8fa0, kind: Kind.METAL, gloss: 0.8 }, 0, -side * ang, 0); s.box(0.12, 0.12, 0.8, side * 0.55, 0.42, 0, { c: 0x3a3a48, kind: Kind.METAL, gloss: 0.6 }); }
  return s.build();
}
/** Amber warning light, 0.5 m wide, with two bright lenses. Turned by whoever draws it. */
export function beaconShape(): THREE.BufferGeometry {
  const s = new Shape(); s.add(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 12), { c: 0x20202a, gloss: 0.6 }); s.add(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), { c: 0xff9a12, kind: Kind.PAINT, gloss: 0.9 }, at(0, 0.05, 0));
  for (const x of [-1, 1]) s.box(0.06, 0.2, 0.24, x * 0.17, 0.12, 0, { c: 0xffc040, kind: Kind.GLOW, glow: 1 }); return s.build();
}
/** Iron ball, radius 1, with a hazard belt that glows. */
export function ballShape(): THREE.BufferGeometry {
  const s = new Shape();
  s.add(new THREE.SphereGeometry(1, 26, 18), (_x, y) => (Math.abs(y) < 0.2 ? { c: 0x101018, kind: Kind.PAINT, gloss: 0.8 } : { c: 0x6a6f86, kind: Kind.METAL, gloss: 0.72 }));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.box(0.26, 0.34, 0.05, Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0, { c: 0xffc21a, kind: Kind.GLOW, glow: 0.55 }, 0, Math.PI / 2 - a, 0.5); }
  s.add(new THREE.TorusGeometry(0.2, 0.07, 8, 12), { c: 0x9a9fb4, kind: Kind.METAL, gloss: 0.8 }, at(0, 1.12, 0)); return s.build();
}
export function linkShape(): THREE.BufferGeometry { return new Shape().add(new THREE.TorusGeometry(0.13, 0.045, 6, 10).scale(0.8, 1.55, 1), { c: 0x9aa0b8, kind: Kind.METAL, gloss: 0.8 }).build(); }
/** The parcel: 1 m of cardboard, string, a clock and bad news. Bottom at y = 0. */
export function parcelShape(): THREE.BufferGeometry {
  const s = new Shape(), box: Look = { c: 0xc98d4f, gloss: 0.12 }, red: Look = { c: 0xff3b3b, kind: Kind.PAINT, gloss: 0.6 };
  s.box(1.06, 0.8, 0.86, 0, 0.4, 0, box); s.box(1.08, 0.82, 0.16, 0, 0.4, 0, red); s.box(0.16, 0.82, 0.88, 0, 0.4, 0, red);
  for (const x of [-1, 1]) s.add(new THREE.TorusGeometry(0.17, 0.055, 6, 10), red, at(x * 0.17, 0.92, 0, 0, 0, x * 0.5)); s.box(0.12, 0.12, 0.12, 0, 0.84, 0, red);
  for (const z of [-1, 1]) {
    s.add(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 18), { c: 0xf4f7ff, kind: Kind.GLOW, glow: 0.2 }, at(0, 0.42, z * 0.46, Math.PI / 2)); s.add(new THREE.TorusGeometry(0.3, 0.04, 6, 18), { c: 0x2a2a36, kind: Kind.METAL, gloss: 0.8 }, at(0, 0.42, z * 0.48));
    s.box(0.045, 0.22, 0.03, 0, 0.5, z * 0.5, { c: 0x15151f }); s.box(0.16, 0.045, 0.03, 0.06, 0.42, z * 0.5, { c: 0xff2020, kind: Kind.GLOW, glow: 0.8 });
  }
  for (const x of [-0.18, 0.18]) { s.add(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 8), { c: 0xff2020, kind: Kind.GLOW, glow: 0.45 }, at(x * 2.2, 0.95, 0.2, 0.2, 0, x)); }
  return s.build();
}
/** Everything that was in the machine: socks, shirts, boxers, one duck. Sits on the funnel (radius grows with height). */
export function laundryShape(radius: (y: number) => number): THREE.BufferGeometry {
  const s = new Shape(), cols = [0xff5fa8, 0xf4f7ff, 0x29e0ff, 0xffd23c, 0x7dff6a, 0xff9a3c, 0xb06bff];
  const cloth = (pts: [number, number][], c: number, m: THREE.Matrix4) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); s.add(new THREE.ShapeGeometry(sh), { c, kind: Kind.FLAG, glow: 0.5, gloss: 0.2 }, m); };
  const sock: [number, number][] = [[-.2, .6], [.2, .6], [.2, -.1], [.62, -.3], [.6, -.6], [.1, -.6], [-.2, -.3]], shirt: [number, number][] = [[-.35, .55], [-.12, .45], [.12, .45], [.35, .55], [.8, .2], [.6, -.02], [.36, .14], [.36, -.7], [-.36, -.7], [-.36, .14], [-.6, -.02], [-.8, .2]], boxers: [number, number][] = [[-.45, .4], [.45, .4], [.55, -.4], [.08, -.45], [0, -.05], [-.08, -.45], [-.55, -.4]];
  for (let i = 0; i < 15; i++) { const y = 1.6 + (i / 15) * 10, a = i * 2.399, r = radius(y) * 1.04 + 0.2, k = [sock, shirt, boxers][i % 3], m = at(Math.cos(a) * r, y, Math.sin(a) * r, Math.sin(i * 7) * 0.6, -a + Math.PI / 2, Math.sin(i * 3.3) * 1.2); m.scale(new THREE.Vector3(1.35, 1.35, 1)); cloth(k, cols[i % cols.length], m); }
  const dx = radius(5) + 0.4; s.add(new THREE.SphereGeometry(0.5, 12, 8).scale(1.2, 0.8, 0.9), { c: 0xffd23c, kind: Kind.PAINT, gloss: 0.8 }, at(dx, 5, 0)); s.add(new THREE.SphereGeometry(0.33, 10, 8), { c: 0xffd23c, kind: Kind.PAINT, gloss: 0.8 }, at(dx + 0.35, 5.6, 0)); s.add(new THREE.ConeGeometry(0.14, 0.3, 8), { c: 0xff7a1e, kind: Kind.PAINT, gloss: 0.7 }, at(dx + 0.75, 5.55, 0, 0, 0, -Math.PI / 2));
  return s.build();
}
