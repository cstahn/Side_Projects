/**
 * Light trails: the lamps of racing cars draw lines through the night while they boost or drift. ONE draw call for all of them.
 * Every ribbon is a short list of places in the world; each frame the list is turned into a strip that faces the camera.
 * The light leaves the lamp, sinks within a car's length and then lies on the road. So a trail is always below the lens, also downhill and over a crest,
 * where the road behind the car is higher than the camera: it can never cross the sky. Nothing is drawn beyond the lamp it comes from, so it never lies
 * over the road ahead either, and it fades before the lens. It costs no visibility.
 */
import * as THREE from 'three';

const N = 40, RIBBONS = 24, LIFE = .55, STEP2 = .30 * .30, F = 6, /** metres of driving until the light lies on the road */ SINK = 2.6;
interface Ribbon { key: number; p: Float32Array; head: number; n: number; seen: number; r: number; g: number; b: number }
const VERT = /* glsl */`attribute vec3 aC; attribute float aS; varying vec3 vC; varying float vS; void main(){ vC=aC; vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const FRAG = /* glsl */`varying vec3 vC; varying float vS; void main(){ float x=1.-abs(vS); float a=x*x*x*.80+smoothstep(.45,1.,x)*.36; /* a lamp smeared by a slow shutter: a fine bright line in a faint veil */ gl_FragColor=vec4(vC*a,1.); }`;

export class Trails {
  readonly mesh: THREE.Mesh; private list: Ribbon[] = []; private g = new THREE.BufferGeometry(); private P: THREE.BufferAttribute; private C: THREE.BufferAttribute; private S: THREE.BufferAttribute; private I: THREE.BufferAttribute; private now = 0;
  constructor() {
    for (let i = 0; i < RIBBONS; i++) this.list.push({ key: -1, p: new Float32Array(N * F), head: 0, n: 0, seen: -9, r: 0, g: 0, b: 0 });
    const v = RIBBONS * N * 2, at = (s: number): THREE.BufferAttribute => { const a = new THREE.BufferAttribute(new Float32Array(v * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.P = at(3); this.C = at(3); this.S = at(1); this.I = new THREE.BufferAttribute(new Uint16Array(RIBBONS * (N - 1) * 6), 1); this.I.setUsage(THREE.DynamicDrawUsage);
    this.g.setAttribute('position', this.P); this.g.setAttribute('aC', this.C); this.g.setAttribute('aS', this.S); this.g.setIndex(this.I); this.g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ name: 'fx-trails', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 19; this.mesh.visible = false; this.mesh.name = 'fx-trails';
  }
  /** Where a lamp is this frame. key = car and lamp, drop = how far the road is below it, k = how bright (0 lets the ribbon end), r g b = light. */
  put(key: number, x: number, y: number, z: number, drop: number, k: number, r: number, g: number, b: number): void {
    let q: Ribbon | null = null, old = this.list[0]; for (const e of this.list) { if (e.key === key) { q = e; break; } if (e.seen < old.seen) old = e; }
    if (!q) { if (k < .03) return; q = old; q.key = key; q.n = 0; } if (this.now - q.seen > .12) q.n = 0; q.seen = this.now; q.r = r; q.g = g; q.b = b;
    const o = q.head * F, p = q.p; if (q.n > 1) { const l = ((q.head + N - 1) % N) * F, soon = this.now - p[l + 4] < LIFE / (N - 3) /* at 120 pictures a second the places would not reach as far as the line lives */, d2 = (x - p[l]) ** 2 + (y - p[l + 1]) ** 2 + (z - p[l + 2]) ** 2; if (d2 > 64) q.n = 0; else if (d2 < STEP2 || soon) { p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = k; p[o + 4] = this.now; p[o + 5] = drop; return; } }
    q.head = (q.head + 1) % N; const w = q.head * F; p[w] = x; p[w + 1] = y; p[w + 2] = z; p[w + 3] = k; p[w + 4] = this.now; p[w + 5] = drop; q.n = Math.min(N, q.n + 1);
  }
  /** Before the cars report their lamps. */
  tick(dt: number): void { this.now += dt; }
  flush(cam: THREE.Camera): void {
    const P = this.P.array as Float32Array, C = this.C.array as Float32Array, S = this.S.array as Float32Array, I = this.I.array as Uint16Array, e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14]; let v = 0, ix = 0;
    for (const q of this.list) {
      if (q.key < 0 || q.n < 3) continue; if (this.now - q.seen > LIFE) { q.key = -1; q.n = 0; continue; } const p = q.p, H = q.head * F; let first = true, gone = 0, y0 = p[H + 1], y1 = y0, y2 = y0; const deep = -((p[H] - cx) * e[8] + (p[H + 1] - cy) * e[9] + (p[H + 2] - cz) * e[10]); // y0 y1 y2: heights of the last, this and the next place
      for (let i = 0; i < q.n; i++) {
        const a = ((q.head - i + N) % N) * F, b = ((q.head - Math.min(i + 1, q.n - 1) + N) % N) * F, c = ((q.head - Math.max(i - 1, 0) + N) % N) * F, age = (this.now - p[a + 4]) / LIFE; if (age >= 1) break;
        { const ux = p[b] - p[a], uz = p[b + 2] - p[a + 2]; gone += Math.sqrt(ux * ux + uz * uz); } const s1 = Math.min(1, gone / SINK); y0 = y1; y1 = y2; y2 = p[b + 1] - p[b + 5] * s1 * (2 - s1);
        const dx = p[c] - p[b], dy = y0 - y2, dz = p[c + 2] - p[b + 2], vx = cx - p[a], vy = cy - y1, vz = cz - p[a + 2], d = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1; let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1, w = (.10 + d * .002) * (1 - age * .35); sx *= w / l; sy *= w / l; sz *= w / l;
        const over = vx * e[8] + vy * e[9] + vz * e[10] - deep; // metres beyond the lamp, seen from the camera
        const k = p[a + 3] * (1 - age) * (1 - age) * Math.min(1, Math.max(0, (d - 1.2) / 2.6)) * Math.min(1, Math.max(0, 1 - over / 1.5)); // gone before it reaches the lens
        for (let s = -1; s < 2; s += 2) { P[v * 3] = p[a] + sx * s; P[v * 3 + 1] = y1 + sy * s; P[v * 3 + 2] = p[a + 2] + sz * s; C[v * 3] = q.r * k; C[v * 3 + 1] = q.g * k; C[v * 3 + 2] = q.b * k; S[v] = s; v++; }
        if (!first) { I[ix++] = v - 4; I[ix++] = v - 3; I[ix++] = v - 2; I[ix++] = v - 3; I[ix++] = v - 1; I[ix++] = v - 2; } first = false;
      }
    }
    this.mesh.visible = ix > 0; this.g.setDrawRange(0, ix); if (!ix) return; this.send(this.P, v * 3); this.send(this.C, v * 3); this.send(this.S, v); this.send(this.I, ix);
  }
  private send(b: THREE.BufferAttribute, n: number): void { b.clearUpdateRanges(); b.addUpdateRange(0, n); b.needsUpdate = true; }
  clear(): void { for (const q of this.list) { q.key = -1; q.n = 0; } this.mesh.visible = false; }
}
