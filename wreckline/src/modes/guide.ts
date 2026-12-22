/** ROUTE HELP: a faint line of arrows on the road along a good way to the next checkpoint. One draw call. Never in the way: it is paint, not light. */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { V3 } from '../core/types';
import { LIGHT_PAINT, LIGHT_PAINT_GLSL } from '../render/glow';
import { U } from '../render/midnight';
import type { Way } from '../rivals/open';

const VERT = /* glsl */`
  attribute vec4 iPos; attribute vec2 iDir; varying vec2 vQ; varying float vK; uniform float uShow;
  void main(){ vQ = position.xz; float d = distance(cameraPosition, iPos.xyz); vK = uShow * smoothstep(7., 15., d) * smoothstep(190., 110., d); float x = position.x * 1.15, z = position.z * 3.6; /* stretched like real road paint: seen from this low it would vanish */ vec3 w = iPos.xyz + vec3(-iDir.y * x - iDir.x * z, .07 + d * .0024, iDir.x * x - iDir.y * z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const FRAG = /* glsl */`
  varying vec2 vQ; varying float vK; ${LIGHT_PAINT_GLSL} void main(){ float u = -vQ.y / 1.7 + abs(vQ.x) / 1.25 * .8, a = smoothstep(.3, .4, u) * smoothstep(.95, .85, u) * smoothstep(1.25, 1.12, abs(vQ.x)) * vK * .42; if (a < .004) discard; gl_FragColor = lightPaint(mix(vec3(.05, .6, 1.), vec3(.25, .85, 1.), uNight), a); }`;
const N = 15, GAP = 13;
export class Guide {
  private mesh: THREE.Mesh | null = null; private pos!: THREE.InstancedBufferAttribute; private dir!: THREE.InstancedBufferAttribute; private u = { uShow: { value: 0 }, uNight: U.uNight }; private p: V3 = { x: 0, y: 0, z: 0 }; private on = false;
  constructor(private g: Game) {}
  private make(): void {
    if (this.mesh || !this.g.gfx?.scene?.add) return; const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1.25, 0, 0.3, 1.25, 0, 0.3, 1.25, 0, -1.7, -1.25, 0, -1.7], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); this.pos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.dir = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); this.pos.setUsage(THREE.DynamicDrawUsage); this.dir.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iPos', this.pos); geo.setAttribute('iDir', this.dir); geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'route-help', vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, ...LIGHT_PAINT, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; this.mesh.name = 'route-help'; this.g.gfx.scene.add(this.mesh);
  }
  /** Lays the arrows along a way; they stand still on the road and are only dealt out anew. */
  update(realDt: number, way: Way | null): void {
    this.on = !!way?.strip && !!way.at && !way.at.off; if (this.on) this.make(); if (!this.mesh) return; const s = this.u.uShow; s.value += ((this.on ? 1 : 0) - s.value) * Math.min(1, realDt * 5); this.mesh.visible = s.value > 0.02; if (!this.on) return;
    const S = way!.strip!, end = way!.marks[0]?.s ?? S.len, P = this.pos.array as Float32Array, D = this.dir.array as Float32Array, off = way!.marks[0] ? end % GAP : 0; let n = 0;
    for (let k = Math.ceil((way!.at!.s + 8 - off) / GAP); n < N; k++) { const at = k * GAP + off; if (at > Math.min(S.len, end + 60)) break; S.place(at, 0, this.p); const tx = S.read(S.tx, at), tz = S.read(S.tz, at), l = Math.hypot(tx, tz) || 1; P[n * 4] = this.p.x; P[n * 4 + 1] = this.p.y; P[n * 4 + 2] = this.p.z; D[n * 2] = tx / l; D[n * 2 + 1] = tz / l; n++; }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.pos.needsUpdate = this.dir.needsUpdate = true;
  }
  hide(): void { this.on = false; this.u.uShow.value = 0; if (this.mesh) this.mesh.visible = false; }
}
