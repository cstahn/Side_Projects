/**
 * What side tasks draw: one shared mesh for all light beams, and a few instanced models (crate, scrap, ball, toilets, bars).
 * Immediate mode: jobs say every frame what should be seen, so there is nothing to clean up and nothing can be left behind.
 * The road and oncoming cars must stay easier to see than any of this: beams are thin, and everything fades out as you get close.
 * Without a renderer (tests) every call does nothing.
 */
import { LIGHT_PAINT, LIGHT_PAINT_GLSL } from '../render/glow';
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { Q4, V3 } from '../core/types';
import { Kind } from '../render/kinds';

export const Tint = { target: 0xff9a3c, stunt: 0x29e0ff, scrap: 0xffc53a, danger: 0xff4438, ghost: 0x9fd8ff, good: 0x7dff6a, tow: 0xffb52e } as const;

const BEAM_V = /* glsl */`
  attribute float aPart; attribute vec4 iP; attribute vec4 iC; varying vec2 vQ; varying vec3 vC; varying float vK; flat varying float vPart; uniform float uTime;
  void main(){
    vPart=aPart; vC=iC.rgb; vQ=uv; float s=abs(iP.w), d=distance(cameraPosition.xz,iP.xyz.xz); vec3 p=position; float t=uTime+iP.x*.13; vK=1.;
    if(aPart<.5){ float r=(1.1+p.y*.9)*s*(1.+d*.0045); p=vec3(p.x*r,p.y*46.*min(1.,s+.25),p.z*r); vK=smoothstep(10.,55.,d); }
    else if(aPart<1.5){ float r=s*(4.2+.35*sin(t*4.)); p=vec3(p.x*r,.1,p.z*r); vK=smoothstep(900.,200.,d); }
    else { float a=t*1.9, k=.85*s*(1.+d*.012), c=cos(a), n=sin(a); p*=k; p=vec3(p.x*c-p.z*n,p.y,p.x*n+p.z*c); p.y+=5.6*s+.45*sin(t*3.2)+d*.012; vK=smoothstep(9.,34.,d); }
    if(iC.a<.5&&aPart<.5) vK=0.; if(iC.a>1.5&&aPart>.5&&aPart<1.5) vK=0.;
    gl_Position=projectionMatrix*viewMatrix*vec4(p+iP.xyz,1.); if(vK<.01) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const BEAM_F = /* glsl */`
  varying vec2 vQ; varying vec3 vC; varying float vK; flat varying float vPart; uniform float uTime; ${LIGHT_PAINT_GLSL}
  void main(){ float a; vec3 c=vC;
    if(vPart<.5){ a=pow(1.-vQ.y,1.7)*.20*(.75+.25*sin(vQ.y*40.-uTime*7.)); a+=pow(1.-vQ.y,14.)*.2; }
    else if(vPart<1.5){ a=smoothstep(0.,.25,vQ.y)*smoothstep(1.,.55,vQ.y)*(.55+.45*step(.5,fract(vQ.x*12.-uTime*.5))); c*=1.2; }
    else { a=1.; c=mix(c,vec3(1.),.08)*(.55+.5*vQ.y); }
    gl_FragColor=lightPaint(c,a*vK); }`;

function beamGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], part: number[] = [], add = (p: number, ...v: number[]) => { for (let i = 0; i < v.length; i += 5) { pos.push(v[i], v[i + 1], v[i + 2]); uv.push(v[i + 3], v[i + 4]); part.push(p); } };
  const N = 16;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.28318, b = ((i + 1) / N) * 6.28318, x = Math.cos(a), z = Math.sin(a), X = Math.cos(b), Z = Math.sin(b), u = i / N, w = (i + 1) / N;
    add(0, x, 0, z, u, 0, X, 0, Z, w, 0, X, 1, Z, w, 1, x, 0, z, u, 0, X, 1, Z, w, 1, x, 1, z, u, 1);
    add(1, x * .8, 0, z * .8, u, 0, X, 0, Z, w, 1, x, 0, z, u, 1, x * .8, 0, z * .8, u, 0, X * .8, 0, Z * .8, w, 0, X, 0, Z, w, 1);
  }
  // an arrow head that points down, four-sided, open at the top like a crown
  const q = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; add(2, 0, -1.25, 0, .5, 0, a[0], .35, a[1], 0, 1, b[0], .35, b[1], 1, 1, a[0], .35, a[1], 0, .4, 0, .05, 0, .5, 0, b[0], .35, b[1], 1, .4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); return g;
}

type Face = (x: number, y: number, z: number) => [color: number, kind: number, gloss: number, glow: number];
/** Give plain geometry the attributes of the Midnight shader, one look per triangle. */
export function dress(src: THREE.BufferGeometry, look: Face): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src, P = g.attributes.position, n = P.count, col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), c2 = new Uint8Array(n * 4);
  for (let i = 0; i < n; i += 3) {
    const [c, k, gl, gw] = look((P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3);
    for (let j = i; j < i + 3; j++) { col.set([c >> 16, (c >> 8) & 255, c & 255, 255], j * 4); mat.set([k, gl, gw, 0], j * 4); c2.set([c >> 16, (c >> 8) & 255, c & 255, 0], j * 4); }
  }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aCol2', new THREE.BufferAttribute(c2, 4));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.computeBoundingSphere(); return g;
}

export type Model = 'crate' | 'scrap' | 'ball' | 'toilet' | 'bar' | 'cap';
const MAX: Record<Model, number> = { crate: 2, scrap: 48, ball: 1, toilet: 10, bar: 24, cap: 8 };
const PACK: Partial<Record<Model, string[]>> = { crate: ['p_crate'], toilet: ['p_portable_toilet'] };
const HAZARD = 0xffb21e, STEEL = 0x565d70;
function build(m: Model): THREE.BufferGeometry {
  if (m === 'scrap') return dress(new THREE.TorusGeometry(.40, .19, 5, 6), () => [0xffc53a, Kind.GLOW, 180, 70]);
  // a wrecking ball that somebody has dressed up for the bowling alley: a lit belt and hazard blocks, so you see it roll (limits sit on the sphere's own rings)
  if (m === 'ball') return dress(new THREE.SphereGeometry(1, 32, 20), (x, y, z) => { const a = Math.abs(y), k = Math.floor((Math.atan2(z, x) / 6.2831853 + 1) * 32 + 1e-3) >> 1; return a < .13 ? [0xff8a2a, Kind.GLOW, 200, 190] : a < .43 ? [k & 1 ? HAZARD : 0x15161f, Kind.PAINT, 215, k & 1 ? 14 : 0] : a > .97 ? [0xff8a2a, Kind.GLOW, 200, 120] : [0xb9c0d6, Kind.METAL, 150, 0]; });
  if (m === 'cap') return dress(new THREE.CylinderGeometry(.5, .5, 1, 10), () => [0xffffff, Kind.PAINT, 160, 0]);
  if (m === 'toilet') return dress(new THREE.BoxGeometry(1.3, 2.8, 1.3).translate(0, 1.4, 0), () => [0x2a7fff, Kind.PAINT, 120, 0]);
  if (m === 'crate') return dress(new THREE.BoxGeometry(1.1, 1.1, 1.1).translate(0, .55, 0), () => [0xb8743a, Kind.MATTE, 60, 0]);
  return dress(new THREE.BoxGeometry(1, 1, 1), () => [0xffffff, Kind.PAINT, 170, 0]);
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color(), A = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
export class Gear {
  readonly on: boolean; private meshes = new Map<Model, THREE.InstancedMesh>(); private beams: THREE.Mesh | null = null; private bp!: THREE.InstancedBufferAttribute; private bc!: THREE.InstancedBufferAttribute; private nb = 0;
  static readonly BEAMS = 8;
  constructor(private g: Game) { this.on = !!g.gfx?.scene; }

  /** Start of a frame. */
  begin(): void { this.nb = 0; for (const m of this.meshes.values()) m.count = 0; }
  /** End of a frame: hand everything to the renderer. */
  end(): void {
    if (this.beams) { (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount = this.nb; this.beams.visible = this.nb > 0; if (this.nb) this.bp.needsUpdate = this.bc.needsUpdate = true; }
    for (const m of this.meshes.values()) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  }
  /** beam = tall light, ring and arrow; pin = ring and arrow; spot = beam and arrow without the ring (moving things). */
  beacon(p: V3, color: number, size = 1, look: 'beam' | 'pin' | 'spot' = 'beam'): void {
    if (!this.on || this.nb >= Gear.BEAMS) return; this.makeBeams(); if (!this.beams) return; const i = this.nb++; C.set(color);
    this.bp.setXYZW(i, p.x, p.y, p.z, size); this.bc.setXYZW(i, C.r * 1.5, C.g * 1.5, C.b * 1.5, look === 'pin' ? 0 : look === 'beam' ? 1 : 2);
  }
  put(m: Model, p: V3, q: Q4 | null, sx = 1, sy = sx, sz = sx, color = 0xffffff): void {
    if (!this.on) return; const im = this.meshes.get(m) ?? this.make(m); if (im.count >= MAX[m]) return;
    P.set(p.x, p.y, p.z); if (q) Q.set(q.x, q.y, q.z, q.w); else Q.identity(); M.compose(P, Q, S.set(sx, sy, sz)); im.setMatrixAt(im.count, M); im.setColorAt(im.count, C.set(color)); im.count++;
  }
  /** A straight bar (or cable) from a to b. */
  bar(a: V3, b: V3, thick: number, color: number): void {
    if (!this.on) return; const im = this.meshes.get('bar') ?? this.make('bar'); if (im.count >= MAX.bar) return;
    A.set(b.x - a.x, b.y - a.y, b.z - a.z); const l = A.length() || .01; Q.setFromUnitVectors(Z, A.divideScalar(l)); M.compose(P.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), Q, S.set(thick, thick, l)); im.setMatrixAt(im.count, M); im.setColorAt(im.count, C.set(color)); im.count++;
  }
  /** Light sprite for this frame. */
  halo(p: V3, color: number, size: number, k = 1, up = 0): void { (this.g.gfx as any)?.glow?.halo?.(p.x, p.y + up, p.z, color, size, k); }
  pool(p: V3, r: number, color: number, k: number): void { (this.g.gfx as any)?.glow?.pool?.(p.x, p.y + .06, p.z, 0, r, r, color, k, 0); }

  private make(m: Model): THREE.InstancedMesh {
    const g = this.g, name = PACK[m]?.find((n) => g.assets?.has(n)), geo = name ? g.assets.mesh(name).geometry : build(m);
    const im = new THREE.InstancedMesh(geo, g.gfx.material('prop'), MAX[m]); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, C.set(0xffffff)); im.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false; im.count = 0; im.name = 'task-' + m; g.gfx.scene.add(im); if (m !== 'scrap' && m !== 'bar') g.gfx.castShadow(im); g.gfx.reflect(im); this.meshes.set(m, im); return im;
  }
  makeBeams(): void {
    if (!this.on || this.beams) return; const src = beamGeometry(), geo = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'uv', 'aPart']) geo.setAttribute(k, src.attributes[k]);
    this.bp = new THREE.InstancedBufferAttribute(new Float32Array(Gear.BEAMS * 4), 4); this.bc = new THREE.InstancedBufferAttribute(new Float32Array(Gear.BEAMS * 4), 4); this.bp.setUsage(THREE.DynamicDrawUsage); this.bc.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iP', this.bp); geo.setAttribute('iC', this.bc); geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ name: 'task-beam', vertexShader: BEAM_V, fragmentShader: BEAM_F, uniforms: { uTime: this.g.gfx.uniforms.uTime ?? { value: 0 }, uNight: this.g.gfx.uniforms.uNight ?? { value: 1 } }, side: THREE.DoubleSide, ...LIGHT_PAINT });
    this.beams = new THREE.Mesh(geo, mat); this.beams.frustumCulled = false; this.beams.renderOrder = 19; this.beams.name = 'task-beams'; this.g.gfx.scene.add(this.beams); this.g.gfx.reflect(this.beams);
  }
}
