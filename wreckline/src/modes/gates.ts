/**
 * GATES: the light that says "this way". Two neon pillars with a bar of chasing chevrons over the road at the next checkpoint, gold
 * and chequered at the finish line. One small mesh that moves along; you drive through it, it never stops anybody.
 */
import * as THREE from 'three';
import type { Game, ModeView } from '../core/contracts';
import type { V3 } from '../core/types';

const VERT = /* glsl */`
  attribute float aPart; varying vec2 vQ; varying float vPart; varying float vK; uniform float uPop, uHalf;
  void main(){ vPart = aPart; vQ = uv; vec3 p = position; float grow = 1. + uPop * .35; p.x *= uHalf * grow; p.y *= grow; vec4 w = modelMatrix * vec4(p, 1.);
    float d = distance(cameraPosition.xz, w.xz); vK = smoothstep(4., 16., d) * smoothstep(620., 340., d) * (1. - uPop); if (aPart > .5) p.y += d * .006; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.); }`;
const FRAG = /* glsl */`
  varying vec2 vQ; varying float vPart; varying float vK; uniform float uTime, uLast; uniform vec3 uCol;
  void main(){ float a; vec3 c = uCol;
    if (vPart < .5) { float x = abs(vQ.x - .5) * 2.; a = pow(1. - vQ.y, 1.4) * (exp(-x * x * 26.) * 1.5 + (1. - x) * .16); }                  // pillar of light
    else if (vPart < 1.5) { float e = smoothstep(0., .12, vQ.y) * smoothstep(1., .88, vQ.y);
      if (uLast > .5) { vec2 g = floor(vec2(vQ.x * 28., vQ.y * 2.)); a = mod(g.x + g.y, 2.) < .5 ? 1. : .1; }
      else { float u = abs(vQ.x - .5) * 2., t = fract(u * 7. + abs(vQ.y - .5) * 1.1 + uTime * 1.6); a = smoothstep(.45, .55, t) * smoothstep(1., .9, t) * (.35 + .65 * (1. - u)); }      // arrows running inwards
      a *= e; }
    else { float x = vQ.y; a = smoothstep(0., .3, x) * smoothstep(1., .5, x) * .55; }                                                             // line on the road
    gl_FragColor = vec4(c * a * vK, 1.); }`;

export class Gates {
  private mesh: THREE.Mesh | null = null; private u = { uTime: { value: 0 }, uPop: { value: 0 }, uHalf: { value: 10 }, uLast: { value: 0 }, uCol: { value: new THREE.Color(0x29e0ff) } };
  private want: { x: number; y: number; z: number; h: number; half: number; last: boolean } | null = null; private pop = 0;
  constructor(private g: Game) {}
  private make(): THREE.Mesh | null {
    if (this.mesh || !this.g.gfx?.scene) return this.mesh; const pos: number[] = [], uv: number[] = [], part: number[] = [];
    const quad = (k: number, a: number[], b: number[], c: number[], d: number[]) => { for (const [p, q] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [a, [0, 0]], [c, [1, 1]], [d, [0, 1]]] as const) { pos.push(...p); uv.push(...q); part.push(k); } };
    const w = 0.09; for (const s of [-1, 1]) quad(0, [s - w, 0, 0], [s + w, 0, 0], [s + w, 15, 0], [s - w, 15, 0]); quad(1, [-1, 6.4, 0], [1, 6.4, 0], [1, 7.7, 0], [-1, 7.7, 0]); quad(2, [-1, 0.06, 0.8], [1, 0.06, 0.8], [1, 0.06, -0.8], [-1, 0.06, -0.8]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; this.mesh.name = 'gate'; this.g.gfx.scene.add(this.mesh); return this.mesh;
  }
  show(p: V3, heading: number, half: number, last: boolean): void { this.want = { x: p.x, y: p.y, z: p.z, h: heading, half: half + 1, last }; if (this.pop <= 0) this.settle(); }
  private settle(): void { const m = this.make(), w = this.want; if (!m) return; m.visible = !!w; if (!w) return; m.position.set(w.x, w.y, w.z); m.rotation.y = w.h; this.u.uHalf.value = w.half; this.u.uLast.value = w.last ? 1 : 0; this.u.uCol.value.setHex(w.last ? 0xffc53a : 0x29e0ff); this.u.uPop.value = 0; }
  /** You went through: it flares and jumps ahead. */ passed(): void { this.pop = 1; }
  hide(): void { this.want = null; this.pop = 0; if (this.mesh) this.mesh.visible = false; }
  update(realDt: number, _v: ModeView): void { this.u.uTime.value += realDt; if (this.pop > 0) { this.pop -= realDt * 5; this.u.uPop.value = 1 - Math.max(0, this.pop); if (this.pop <= 0) this.settle(); } }
}
