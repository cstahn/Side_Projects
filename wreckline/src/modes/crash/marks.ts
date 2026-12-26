/**
 * What Crash Mode paints into the city: orange hazard-striped columns and rings at the sites (one draw call), arrows along the best line
 * (one) and floating pickups (one). All of it fades out close to the camera: the road comes first.
 *
 *   const marks = new CrashMarks(g); marks.update(realDt, true); marks.inside() -> the site whose ring the player is in, or null
 */
import * as THREE from 'three';
import { freed } from '../../render/weave';
import type { CrashView, Game, Goal } from '../../core/contracts';
import { LIGHT_PAINT, LIGHT_PAINT_GLSL } from '../../render/glow';
import { U } from '../../render/midnight';
import type { At, CrashSite } from '../../world/districts/data';
import { allSites, isOpen, medalOf } from './list';
import { OFFER, RING } from './prices';

const COL_V = /* glsl */`
  attribute vec2 aQ; attribute float aPart; attribute vec4 iPos; /* place, state 0 open 1 gold 2 closed, +4 = another one is chosen */ varying vec2 vQ; varying float vPart, vK, vS, vD;
  void main(){ vQ = aQ; vPart = aPart; float other = step(3.5, iPos.w); vS = iPos.w - 4. * other; vec3 p = position; float d = distance(cameraPosition.xz, iPos.xz); if (aPart < .5) p.xz *= 1. + d * .006; else p.xz *= ${RING.toFixed(1)}; p.y += aPart > .5 ? .09 + d * .002 : 0.;
    vD = d; vK = aPart < .5 ? smoothstep(16., 60., d) * smoothstep(1300., 260., d) : smoothstep(130., 60., d); if (aPart < .5) vK *= 1. - .78 * other; gl_Position = projectionMatrix * viewMatrix * vec4(p + iPos.xyz, 1.); }`;
const COL_F = /* glsl */`
  uniform float uTime; varying vec2 vQ; varying float vPart, vK, vS, vD; ${LIGHT_PAINT_GLSL}
  void main(){ if (vPart < .5 && !gl_FrontFacing) discard; /* the far side would turn the stripes into a lattice */ float a; vec3 c = vS > 1.5 ? vec3(.32,.34,.42) : vS > .5 ? vec3(1.,.74,.16) : vec3(1.,.36,.05);
    if (vPart < .5) { float s = fract(vQ.x * 4. + vQ.y * 9. - uTime * .22), st = smoothstep(.0,.06,s) * smoothstep(.56,.5,s); a = (st * .62 + .05) * pow(1. - vQ.y, 1.5) * smoothstep(0., .02 + vD * .0004, vQ.y); /* far ones melt into the haze instead of being cut off by a roof */ }
    else { float r = vQ.y, s = fract(vQ.x * 16. + r * .9 + uTime * .12), st = smoothstep(.0,.05,s) * smoothstep(.55,.5,s); a = smoothstep(.0,.12,r) * smoothstep(1.,.88,r) * (st * .85 + .10); }
    gl_FragColor = lightPaint(c, a * vK); }`;
const ARR_V = /* glsl */`
  attribute vec4 iPos; attribute vec2 iDir; attribute float iN; varying vec2 vQ; varying float vK, vN; uniform float uShow;
  void main(){ vQ = position.xz; vN = iN; float d = distance(cameraPosition, iPos.xyz); vK = uShow * smoothstep(4., 12., d) * smoothstep(190., 90., d); vec2 r = vec2(-iDir.y, iDir.x); vec3 w = iPos.xyz + vec3(r.x * position.x + iDir.x * -position.z * 3.4, .08 + d * .0025, r.y * position.x + iDir.y * -position.z * 3.4); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const ARR_F = /* glsl */`
  uniform float uTime; varying vec2 vQ; varying float vK, vN; ${LIGHT_PAINT_GLSL}
  void main(){ float y = -vQ.y / 1.5, x = abs(vQ.x) / 1.7, u = y + x * .85; float a = smoothstep(.12,.2,u) * smoothstep(.72,.64,u) * smoothstep(1.,.93,x); float run = fract(vN * .11 - uTime * 1.3); a *= .42 + .6 * smoothstep(.6, 1., run); if (a * vK < .004) discard; gl_FragColor = lightPaint(vec3(1.,.40,.06), a * vK); }`;
const PICK_V = /* glsl */`
  attribute vec4 iPos; /* place, pop */ attribute float iKind; varying vec2 vQ; varying float vKind, vPop, vK; uniform float uTime;
  void main(){ vQ = position.xy; vKind = iKind; vPop = iPos.w; vec3 c = iPos.xyz; c.y += sin(uTime * 2.4 + iPos.x) * .12; float d = distance(cameraPosition, c); vK = smoothstep(4.5, 9., d); float a = sin(uTime * 1.9 + iPos.z) * .5, s = (1.15 + d * .009) * (1. + vPop * .5); vec4 v = viewMatrix * vec4(c, 1.); v.xy += vec2(position.x * cos(a), position.y) * s; gl_Position = projectionMatrix * v; }`;
const PICK_F = /* glsl */`
  uniform sampler2D uTex; varying vec2 vQ; varying float vKind, vPop, vK;
  void main(){ vec2 uv = vec2((vKind + vQ.x * .5 + .5) / 5., vQ.y * .5 + .5); vec4 t = texture2D(uTex, uv); float a = t.a * vK * (1. - vPop); if (a < .02) discard; gl_FragColor = vec4(t.rgb * a * 1.05, a); }`;
export type PickKind = CrashSite['pickups'][number]['kind'];
export const PICKS: readonly PickKind[] = ['cash', 'x2', 'x3', 'boom', 'traffic'];
export interface Pick { x: number; y: number; z: number; kind: PickKind; gone: boolean; pop: number; /** Fell off an ice cream truck in the middle of the crash. */ dropped?: true }

/** Signs for the pickups, drawn once: a dark disc with a bright rim and a fat symbol. */
function signs(): THREE.Texture {
  const S = 160, c = document.createElement('canvas'); c.width = S * 5; c.height = S; const x = c.getContext('2d')!; const COL = ['#7dff6a', '#ff2e9a', '#ff2e9a', '#ff5a2a', '#29e0ff'];
  PICKS.forEach((k, i) => {
    x.save(); x.translate(i * S + S / 2, S / 2); x.lineWidth = 11; x.strokeStyle = COL[i]; x.fillStyle = 'rgba(8,8,24,.86)'; x.beginPath(); x.arc(0, 0, S * 0.41, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (k === 'cash' || k === 'x2' || k === 'x3') { x.font = `${k === 'cash' ? 96 : 64}px Anton, Impact, "Arial Black", sans-serif`; x.fillText(k === 'cash' ? '$' : k === 'x2' ? '+x1' : '+x2' /* what it adds to the multiplier, in the words of the plan */, 0, 5); }
    else if (k === 'boom') { x.beginPath(); x.arc(-5, 10, 27, 0, 7); x.fill(); x.lineWidth = 9; x.beginPath(); x.moveTo(13, -9); x.quadraticCurveTo(22, -30, 36, -26); x.stroke(); x.fillStyle = '#ffc53a'; x.beginPath(); for (let q = 0; q < 10; q++) { const a = (q / 10) * 6.283, r = q % 2 ? 6 : 14; x.lineTo(38 + Math.cos(a) * r, -28 + Math.sin(a) * r); } x.fill(); }
    else for (const [px, py] of [[-20, -20], [20, -4], [-14, 18]]) { x.beginPath(); x.roundRect(px - 19, py - 3, 38, 13, 5); x.roundRect(px - 11, py - 13, 22, 12, 5); x.fill(); }
    x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return freed(t);
}
const attr = (n: number, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };

export class CrashMarks {
  private mesh: THREE.Mesh | null = null; private pos!: THREE.InstancedBufferAttribute; private n = -1; private key = ''; private u = { uTime: { value: 0 }, uNight: U.uNight }; private checkT = 0;
  constructor(private g: Game) {}
  make(): void {
    if (this.mesh || !this.g.gfx?.scene?.add) return; const p: number[] = [], q: number[] = [], part: number[] = [], ix: number[] = [], N = 20, H = 90; const vert = (x: number, y: number, z: number, u: number, v: number, k: number) => { p.push(x, y, z); q.push(u, v); part.push(k); };
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); vert(x * 1.7, 0, z * 1.7, i / N, 0, 0); vert(x * 1.7, H, z * 1.7, i / N, 1, 0); if (i < N) { const b = i * 2; ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } } const o = p.length / 3, R = 40;
    for (let i = 0; i <= R; i++) { const a = (i / R) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); vert(x * 0.84, 0, z * 0.84, i / R, 0, 1); vert(x, 0, z, i / R, 1, 1); if (i < R) { const b = o + i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(ix); this.pos = attr(24, 4); g.setAttribute('iPos', this.pos);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'crash-marks', vertexShader: COL_V, fragmentShader: COL_F, uniforms: this.u, ...LIGHT_PAINT, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'crash-marks'; this.g.gfx.scene.add(this.mesh);
  }
  show(on: boolean): void { if (this.mesh) this.mesh.visible = on && this.n > 0; this.shown = on; }
  private shown = false;
  update(realDt: number, on: boolean): void {
    if (!on) { if (this.shown) this.show(false); return; } this.make(); this.u.uTime.value += realDt; this.shown = true; if ((this.checkT -= realDt) > 0) return; this.checkT = 0.4; const S = allSites(), d = this.g.save.d; if (!this.mesh) return;
    const M = this.g.modes as { goal?: Goal | null; view: { crash?: CrashView | null } }, one = M.goal?.kind === 'site' ? M.goal.id : M.goal ? '' : M.view.crash?.suggest ?? ''; // the one the arrow points at; the others step back
    const key = one + S.map((s) => s.id + medalOf(d, s.id) + isOpen(d, s.level)).join(); if (key !== this.key) { this.key = key; const a = this.pos.array as Float32Array; this.n = 0; for (const s of S) { if (this.n >= 24) break; a.set([s.ring.x, s.ring.y ?? this.g.world.groundY(s.ring.x, s.ring.z), s.ring.z, (!isOpen(d, s.level) ? 2 : medalOf(d, s.id) === 3 ? 1 : 0) + (one && one !== s.id ? 4 : 0)], this.n++ * 4); } this.pos.needsUpdate = true; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n; } this.mesh.visible = this.n > 0;
  }
  /** The open site whose ring the player is in. */
  inside(radius = RING, /** The one the player is driving to: near enough is there. */ goal = ''): CrashSite | null { const P = this.g.vehicles.player.pos; for (const s of allSites()) { const dx = P.x - s.ring.x, dz = P.z - s.ring.z; const R = s.id === goal ? Math.max(radius, OFFER.ring) : radius; if (dx * dx + dz * dz < R * R && Math.abs(P.y - (s.ring.y ?? this.g.world.groundY(s.ring.x, s.ring.z))) < 4 && isOpen(this.g.save.d, s.level)) return s; } return null; }
}

/** Arrows on the road and pickups of one site. */
export class LaunchMarks {
  readonly picks: Pick[] = []; private arrows: THREE.Mesh | null = null; private signs: THREE.Mesh | null = null; private aP!: THREE.InstancedBufferAttribute; private aD!: THREE.InstancedBufferAttribute; private aN!: THREE.InstancedBufferAttribute; private pP!: THREE.InstancedBufferAttribute; private pK!: THREE.InstancedBufferAttribute; private u = { uTime: { value: 0 }, uShow: { value: 0 }, uTex: { value: null as THREE.Texture | null }, uNight: U.uNight }; private want = 0;
  constructor(private g: Game) {}
  make(): void {
    if (this.arrows || !this.g.gfx?.scene?.add || typeof document === 'undefined') return; const quad = (a: number[]) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
    const A = quad([-1.7, 0, 0.2, 1.7, 0, 0.2, 1.7, 0, -1.6, -1.7, 0, -1.6]); this.aP = attr(64, 4); this.aD = attr(64, 2); this.aN = attr(64, 1); A.setAttribute('iPos', this.aP); A.setAttribute('iDir', this.aD); A.setAttribute('iN', this.aN); const add = (g: THREE.BufferGeometry, v: string, f: string, b: THREE.Blending, name: string) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader: v, fragmentShader: f, uniforms: this.u, transparent: true, depthWrite: false, blending: b, side: THREE.DoubleSide, premultipliedAlpha: b === THREE.NormalBlending, ...(b === THREE.AdditiveBlending ? LIGHT_PAINT : {}) })); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; m.name = name; this.g.gfx.scene.add(m); return m; };
    this.arrows = add(A, ARR_V, ARR_F, THREE.AdditiveBlending, 'crash-arrows'); const B = quad([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]); this.pP = attr(16, 4); this.pK = attr(16, 1); B.setAttribute('iPos', this.pP); B.setAttribute('iKind', this.pK); this.u.uTex.value = signs(); this.signs = add(B, PICK_V, PICK_F, THREE.NormalBlending, 'crash-picks');
  }
  load(s: CrashSite): void {
    this.make(); const y = (p: At) => p.y ?? this.g.world.groundY(p.x, p.z); this.picks.length = 0; for (const p of s.pickups) this.picks.push({ x: p.at.x, y: y(p.at) + (p.at.up ?? 1.1), z: p.at.z, kind: p.kind, gone: false, pop: 0 }); if (!this.arrows) return;
    let n = 0, next = 14, run = 0; const P = this.aP.array as Float32Array, D = this.aD.array as Float32Array, N = this.aN.array as Float32Array; for (let i = 0; i + 1 < s.line.length; i++) { const a = s.line[i], b = s.line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; while (next < run + l && n < 64) { const t = (next - run) / l, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; P.set([x, a.y === undefined && b.y === undefined ? this.g.world.groundY(x, z) : y(a) + (y(b) - y(a)) * t, z, 0], n * 4); D.set([(b.x - a.x) / l, (b.z - a.z) / l], n * 2); N[n] = n; n++; next += 13; } run += l; }
    for (const q of [this.aP, this.aD, this.aN]) q.needsUpdate = true; (this.arrows.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.pose();
  }
  show(on: boolean): void { this.want = on ? 1 : 0; this.pose(); }
  /** One more sign on the road, now. Only so many fit: the oldest make room. */
  drop(at: { x: number; y: number; z: number }, kind: PickKind): void { if (this.picks.length >= 15) { const i = this.picks.findIndex((p) => p.gone || p.dropped); this.picks.splice(Math.max(0, i), 1); } this.picks.push({ x: at.x, y: at.y + 1.1, z: at.z, kind, gone: false, pop: 0, dropped: true }); this.pose(); }
  private pose(): void { if (!this.signs) return; const P = this.pP.array as Float32Array, K = this.pK.array as Float32Array; let n = 0; for (const p of this.picks) { if ((p.gone && p.pop >= 1) || (this.want <= 0 && !p.dropped && !p.gone)) continue; P.set([p.x, p.y, p.z, p.pop], n * 4); K[n] = PICKS.indexOf(p.kind); n++; } this.pP.needsUpdate = this.pK.needsUpdate = true; (this.signs.geometry as THREE.InstancedBufferGeometry).instanceCount = n; }
  update(realDt: number): void { if (!this.arrows || !this.signs) return; this.u.uTime.value += realDt; const s = this.u.uShow; s.value += (this.want - s.value) * Math.min(1, realDt * 6); this.arrows.visible = s.value > 0.02; let moving = false; for (const p of this.picks) if (p.gone && p.pop < 1) { p.pop = Math.min(1, p.pop + realDt * 3.5); moving = true; } this.signs.visible = this.want > 0 || moving || this.picks.some((p) => p.dropped && !p.gone); if (moving) this.pose(); }
}
