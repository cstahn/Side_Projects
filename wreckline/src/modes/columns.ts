/**
 * COLUMNS of light: checkpoints and start lines that can be seen over the roofs. One draw call for all of them. Colour and shape both
 * differ: next = broad cyan with rising chevrons, the one after = thin white, still open in a scramble = pale cyan in dashes,
 * finish = magenta and white chequers, start line = short green. Close by they fade, so that nothing hides the road or a car on it.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import { LIGHT_PAINT, LIGHT_PAINT_GLSL } from '../render/glow';
import { U } from '../render/midnight';

export const enum Mark { Next, After, Todo, Finish, FinishLater, Start }
const VERT = /* glsl */`
  attribute vec2 aQ; attribute float aPart; attribute vec4 iPos; attribute vec3 iSet; /* kind, ring radius, pop */ varying vec2 vQ; varying float vPart, vK, vKind, vN, vH, vPop;
  void main(){ vQ = aQ; vPart = aPart; vKind = iSet.x; vPop = iSet.z; vec3 p = position; float d = distance(cameraPosition.xz, iPos.xz), k = iSet.x, r = k < .5 ? 2.1 : k < 1.5 ? .6 : k < 2.5 ? 1.2 : k < 3.5 ? 2.5 : k < 4.5 ? 1. : .8; vH = k > 4.5 ? 24. : k < .5 || (k > 2.5 && k < 3.5) ? 190. : 150.; vN = 1.;
    if (aPart < .5) { vec2 to = normalize(cameraPosition.xz - iPos.xz + 1e-3); vN = max(0., dot(to, normalize(p.xz + 1e-6))); p.xz *= r * (1. + d * .0062) * (1. + iSet.z * 1.5); p.y *= vH; vK = mix(.16, 1., smoothstep(14., 70., d)) * smoothstep(3200., 1500., d); if (k > 4.5) vK *= smoothstep(420., 200., d); }
    else { p.xz *= iSet.y * (1. + iSet.z * .3); p.y += .07 + d * .0024; vK = smoothstep(260., 110., d) * .9; }
    vK *= 1. - iSet.z; gl_Position = projectionMatrix * viewMatrix * vec4(p + iPos.xyz, 1.); }`;
const FRAG = /* glsl */`
  uniform float uTime; varying vec2 vQ; varying float vPart, vK, vKind, vN, vH, vPop; ${LIGHT_PAINT_GLSL}
  void main(){ float k = vKind, a; vec3 cy = mix(vec3(0.,.42,1.), vec3(.10,.80,1.), uNight), c = k < .5 ? cy : k < 1.5 ? vec3(.86,.92,1.) : k < 2.5 ? vec3(.45,.88,1.) : k < 4.5 ? vec3(1.,.14,.62) : vec3(.42,1.,.36); bool fin = k > 2.5 && k < 4.5;
    if (vPart < .5) { float y = vQ.y * vH, side = abs(fract(vQ.x * 2.) - .5) * 2.; float top = pow(max(1. - vQ.y, 0.), 1.1), foot = k < 4.5 ? mix(.3, 1.2, smoothstep(2., 16., y)) : 1.; a = pow(max(vN, 0.), 1.6) * top * foot; // faint at the foot: that is where oncoming cars are
      if (k < .5) { float t = fract(y / 9. + side * .5 - uTime * .9); a = a * (.46 + .5 * smoothstep(.5, .6, t) * smoothstep(1., .9, t)) + pow(max(vN, 0.), 22.) * top * foot * .55; c = mix(c, vec3(.75,.97,1.), pow(max(vN, 0.), 22.) * .7); }
      else if (k < 1.5) a *= .5;
      else if (k < 2.5) a *= .15 + .5 * step(.42, fract(y / 7. - uTime * .25));
      else if (fin) { vec2 g = floor(vec2(vQ.x * 10., y / 3.4 - uTime * .35)); float q = mod(g.x + g.y, 2.); c = mix(c, vec3(1.), q); a *= (k < 3.5 ? .62 : .3) * (.55 + .45 * q); }
      else a *= .4; }
    else { float r = vQ.y, e = smoothstep(0., .2, r) * smoothstep(1., .8, r); a = e * (k < .5 ? .5 : .3);
      if (fin) { float q = step(.5, fract(vQ.x * 18.)); c = mix(c, vec3(1.), q); a = e * .5; } else if (k > 4.5) a = e * (.28 + .3 * step(.5, fract(vQ.x * 12. + uTime * .25))); else if (k > .5) a = e * .2 * step(.4, fract(vQ.x * 20.)); }
    a *= vK; if (a < .003) discard; gl_FragColor = lightPaint(c, a); }`;

const attr = (n: number, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
export const MAX_MARKS = 40;
export class Columns {
  private mesh: THREE.Mesh | null = null; private pos = attr(MAX_MARKS, 4); private set_ = attr(MAX_MARKS, 3); private n = 0; private u = { uTime: { value: 0 }, uNight: U.uNight }; private flash = -1;
  constructor(private g: Game) {}
  get count(): number { return this.n; }
  make(): void {
    if (this.mesh || !this.g.gfx?.scene?.add) return; const p: number[] = [], q: number[] = [], part: number[] = [], ix: number[] = [], N = 18, R = 56, vert = (x: number, y: number, z: number, u: number, v: number, k: number) => { p.push(x, y, z); q.push(u, v); part.push(k); };
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); vert(x, 0, z, i / N, 0, 0); vert(x, 1, z, i / N, 1, 0); if (i < N) { const b = i * 2; ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } } const o = p.length / 3;
    for (let i = 0; i <= R; i++) { const a = (i / R) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); vert(x * 0.93, 0, z * 0.93, i / R, 0, 1); vert(x, 0, z, i / R, 1, 1); if (i < R) { const b = o + i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); geo.setIndex(ix); geo.setAttribute('iPos', this.pos); geo.setAttribute('iSet', this.set_); geo.instanceCount = this.n;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'columns', vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, ...LIGHT_PAINT, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'columns'; this.mesh.visible = this.n > 0; this.g.gfx.scene.add(this.mesh);
  }
  begin(): void { this.n = 0; }
  put(x: number, y: number, z: number, kind: Mark, radius: number): void { if (this.n >= MAX_MARKS - 1) return; (this.pos.array as Float32Array).set([x, y, z, 0], this.n * 4); (this.set_.array as Float32Array).set([kind, radius, 0], this.n * 3); this.n++; }
  end(): void { this.make(); if (this.flash > 0) this.pop(); this.sync(); }
  private last = { x: 0, y: 0, z: 0, k: 0, r: 13 };
  /** You went through this one: it flares and is gone. */
  passed(x: number, y: number, z: number, kind: Mark, r: number): void { Object.assign(this.last, { x, y, z, k: kind, r }); this.flash = 1; }
  private pop(): void { const L = this.last; (this.pos.array as Float32Array).set([L.x, L.y, L.z, 0], this.n * 4); (this.set_.array as Float32Array).set([L.k, L.r, 1 - this.flash], this.n * 3); }
  private sync(): void { this.pos.needsUpdate = this.set_.needsUpdate = true; if (!this.mesh) return; const k = this.n + (this.flash > 0 ? 1 : 0); (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = k; this.mesh.visible = k > 0; }
  hide(): void { this.n = 0; this.flash = -1; this.sync(); }
  update(realDt: number): void { this.u.uTime.value = (this.u.uTime.value + realDt) % 1000; if (this.flash <= 0) return; this.flash -= realDt * 2.6; if (this.flash > 0) this.pop(); this.sync(); }
}
