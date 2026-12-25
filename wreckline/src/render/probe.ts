/**
 * PROBE: the surroundings of the player's car as a small cube picture, so that paint, glass, chrome and wet things mirror the street that is really there.
 *
 *  - One side per picture (six pictures for all round, about ten times a second), all six after a cut.
 *  - A side holds a cheap version of the world: the walls and the land that fill most of it (the coarse lists the road mirror uses), the ground as one lit plate, the sky, lamps and headlights. No cars, no props,
 *    no shadows. The car it is made for is never in it.
 *  - `raw` is what was drawn, `env` (U.uEnv) is what surfaces read: level 0 is sharp, every further level is blurred the way a rougher surface sees it (GGX), and the last one is the light a matt surface gets.
 *  - U.uEnvC remembers where every side was taken, U.uEnvP is where the car is now. The shader looks things up through the real place of the street (envLook in midnight.ts), so between two pictures a
 *    reflection still slides as it should.
 *
 * Cost per picture: at most `OBJECTS` walls + ground + sky + lamps + headlights + 4 blurred levels (5 on ultra) = 14 draw calls.
 */
import * as THREE from 'three';
import { U } from './midnight';

const OBJECTS = 6, LAMPS = 96, TAPS = 32;
/** Which way each side looks and what is up in it, in the order the graphics chip wants. */
const SIDES: readonly [THREE.Vector3, THREE.Vector3][] = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]].map((a) => [new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5])]);
/** Roughness of the blurred levels, counted from the sharp end; the last level is matt. */
const ROUGH = [.2, .4, .75], ROUGH_BIG = [.1, .2, .4, .75];

const FV = /* glsl */`varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=vec4(position.xy,0.,1.); }`;
const FF = /* glsl */`precision highp float; precision highp samplerCube; varying vec2 vQ; uniform samplerCube tRaw; uniform int uSide, uN; uniform vec4 uTap[${TAPS}];
  void main(){
    vec2 q=vQ; vec3 n=normalize(uSide==0?vec3(1.,-q.y,-q.x):uSide==1?vec3(-1.,-q.y,q.x):uSide==2?vec3(q.x,1.,q.y):uSide==3?vec3(q.x,-1.,-q.y):uSide==4?vec3(q.x,-q.y,1.):vec3(-q.x,-q.y,-1.));
    if(uN==0){ gl_FragColor=vec4(textureLod(tRaw,n,0.).rgb,1.); return; }
    vec3 u=abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.), t=normalize(cross(u,n)), b=cross(n,t), c=vec3(0.); float s=0.;
    for(int i=0;i<uN;i++){ vec4 k=uTap[i]; float w=uN==${TAPS}?1.:k.z; /* the matt level is spread with the cosine already */ c+=min(textureLod(tRaw,t*k.x+b*k.y+n*k.z,k.w).rgb,vec3(60.))*w; s+=w; }
    gl_FragColor=vec4(c/s,1.); }`;

const PLATE_V = /* glsl */`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const PLATE_F = /* glsl */`precision highp float; varying vec3 vW; uniform sampler2D uLamp; uniform vec4 uLampRect; uniform vec3 uSunDir,uSunCol,uAmbUp,uSkyTop,uSkyHor,uGlowCol,uGround,uHeadD,uHeadC; uniform vec4 uHeadP; uniform float uNight,uNightK,uLampK,uFogDen,uWet,uHeadBeam;
  void main(){ vec3 d=vW-cameraPosition; float r=length(d); vec3 L=texture2D(uLamp,(vW.xz-uLampRect.xy)*uLampRect.zw).rgb*uLampK*uNight; L/=1.+max(L.r,max(L.g,L.b))*.34;
    vec3 c=uGround*(uAmbUp+L*1.35+uSunCol*max(uSunDir.y,0.)+vec3(.072,.075,.082)*uNight*uNightK);
    vec3 hd=vW-uHeadP.xyz; float hr=length(hd); c+=uGround*uHeadC*uHeadBeam*smoothstep(.80,.97,dot(hd/max(hr,.1),uHeadD))*1.2/(1.+hr*hr*.0008);
    c+=mix(uSkyHor,uSkyTop,.4)*uWet*.10; c=mix(c,uSkyHor+uGlowCol*.42*uNight,1.-exp(-pow(r*uFogDen,1.25))); gl_FragColor=vec4(c,1.); }`;

const LAMP_V = /* glsl */`attribute vec4 iA, iB; varying vec2 vQ; varying vec3 vC; uniform float uDot, uLit, uLampK; void main(){ vQ=position.xy*2.; vec4 c=viewMatrix*vec4(iA.xyz,1.); float d=length(c.xyz), s=max(iA.w,d*uDot); vC=iB.rgb*(iA.w*iA.w/(s*s))*uLit*uLampK; c.xy+=position.xy*2.*s; gl_Position=projectionMatrix*c; if(uLit<.02) gl_Position=vec4(2.,2.,2.,1.); }`;
const LAMP_F = /* glsl */`precision highp float; varying vec2 vQ; varying vec3 vC; void main(){ float r=dot(vQ,vQ); if(r>1.) discard; gl_FragColor=vec4(vC*(1.-r*r),1.); }`;

interface Lamp { x: number; y: number; z: number; color: number; intensity: number; halo?: number; off?: boolean }
interface Wall { m: THREE.Mesh; at: THREE.Vector3; r: number }

export class Probe {
  private raw!: THREE.WebGLCubeRenderTarget; private env!: THREE.WebGLCubeRenderTarget; private cam = new THREE.PerspectiveCamera(90, 1, .4, 900); private fr = new THREE.Frustum(); private pv = new THREE.Matrix4();
  private scene = new THREE.Scene(); private fs = new THREE.Scene(); private fcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private filter: THREE.ShaderMaterial; private taps: THREE.Vector4[][] = []; private counts: number[] = [];
  private plate: THREE.Mesh; private lampMesh: THREE.Mesh; private lampGeo = new THREE.InstancedBufferGeometry(); private lampAt = new THREE.Vector3(1e9, 0, 0); private lampFrom: unknown = null; private lampOff = -1;
  private walls: Wall[] = []; private age = 1e9; private step = 0; private last = new THREE.Vector3(1e9, 0, 0); private size = 0; private levels = 0; private tmp = new THREE.Vector3(); private pick: Wall[] = [];
  /** Colour of the ground as cars mirror it. Dry tarmac by default; a district of sand may want its own. */ readonly ground = { value: new THREE.Color(.085, .085, .088) };
  /** Draw calls of the last picture, for the counters. */ calls = 0;
  constructor(private r: THREE.WebGLRenderer, private world: THREE.Scene, private sky: THREE.Mesh, private sparks: THREE.Object3D) {
    this.scene.matrixWorldAutoUpdate = false; this.scene.matrixAutoUpdate = false; this.cam.matrixAutoUpdate = true; this.cam.layers.mask = 1 | 8; // 8: things pick the version they keep for blurred mirrors
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.filter = new THREE.ShaderMaterial({ name: 'probe-blur', vertexShader: FV, fragmentShader: FF, depthTest: false, depthWrite: false, uniforms: { tRaw: { value: null }, uSide: { value: 0 }, uN: { value: 0 }, uTap: { value: Array.from({ length: TAPS }, () => new THREE.Vector4()) } } });
    const tri = new THREE.Mesh(g, this.filter); tri.frustumCulled = false; this.fs.add(tri); this.fs.matrixWorldAutoUpdate = false;
    const p = new THREE.PlaneGeometry(1600, 1600); p.rotateX(-Math.PI / 2); this.plate = new THREE.Mesh(p, new THREE.ShaderMaterial({ name: 'probe-ground', vertexShader: PLATE_V, fragmentShader: PLATE_F, side: THREE.DoubleSide, uniforms: { uLamp: U.uLamp, uLampRect: U.uLampRect, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmbUp: U.uAmbUp, uSkyTop: U.uSkyTop, uSkyHor: U.uSkyHor, uGlowCol: U.uGlowCol, uGround: this.ground, uHeadP: U.uHeadP, uHeadD: U.uHeadD, uHeadC: U.uHeadC, uHeadBeam: { value: 0 }, uNight: U.uNight, uNightK: U.uNightK, uLampK: U.uLampK, uFogDen: U.uFogDen, uWet: U.uWet } }));
    this.plate.frustumCulled = false; this.plate.matrixAutoUpdate = false;
    const lg = this.lampGeo; lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); lg.setIndex([0, 1, 2, 0, 2, 3]); for (const k of ['iA', 'iB']) lg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(LAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage)); lg.instanceCount = 0;
    this.lampMesh = new THREE.Mesh(lg, new THREE.ShaderMaterial({ name: 'probe-lamps', vertexShader: LAMP_V, fragmentShader: LAMP_F, side: THREE.DoubleSide, uniforms: { uDot: { value: .01 }, uLit: U.uLit, uLampK: U.uLampK } })); this.lampMesh.frustumCulled = false; this.lampMesh.matrixAutoUpdate = false;
  }

  /** Dots along one side of the cube: 128, on ultra 256, for test browsers 64. */
  resize(size: number): void {
    if (size === this.size) return; this.dispose(); this.size = size; const big = size >= 256, rough = big ? ROUGH_BIG : ROUGH; this.levels = rough.length + 2;
    this.raw = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); this.raw.texture.name = 'probe-raw';
    this.env = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.env.texture.name = 'probe';
    this.env.texture.mipmaps = Array.from({ length: this.levels }, () => ({})) as never; // tells three.js how many levels to keep room for
    U.uEnv.value = this.env.texture; U.uEnvK.value.y = this.levels - 1; (this.lampMesh.material as THREE.ShaderMaterial).uniforms.uDot.value = 1.5 / size;
    // where to look for each level: more looks for wider blurs, each one already a little blurred itself (from the levels of `raw`), so a single lamp does not leave a pattern of dots
    this.taps = []; this.counts = []; const one = (4 * Math.PI) / (6 * size * size);
    for (let l = 0; l <= rough.length; l++) {
      const matt = l === rough.length, n = matt ? TAPS : [10, 14, 24, 28][l + (big ? 0 : 1)] ?? 24, a = matt ? 1 : rough[l] ** 2, out: THREE.Vector4[] = [];
      for (let i = 0; i < n; i++) { let b = i, y = 0, f = .5; while (b) { y += (b & 1) * f; b >>= 1; f /= 2; } const x = (i + .5) / n, ph = 2 * Math.PI * y; let cz: number, pdf: number, th: number;
        if (matt) { cz = Math.sqrt(1 - x); th = Math.sqrt(x); pdf = 1 / Math.PI; out.push(new THREE.Vector4(Math.cos(ph) * th, Math.sin(ph) * th, cz, 0)); }
        else { const ch = Math.sqrt((1 - x) / (1 + (a * a - 1) * x)), sh = Math.sqrt(1 - ch * ch), q = ch * ch * (a * a - 1) + 1, D = (a * a) / (Math.PI * q * q); cz = 2 * ch * ch - 1; if (cz <= 0) continue; th = 2 * ch * sh; pdf = D / 4; out.push(new THREE.Vector4(Math.cos(ph) * th, Math.sin(ph) * th, cz, 0)); }
        out[out.length - 1].w = Math.max(0, .5 * Math.log2(1 / (n * pdf * one)) + 1); }
      this.taps.push(out); this.counts.push(out.length); }
    this.step = 0; this.last.set(1e9, 0, 0);
  }
  /** Take the picture of these things alone: the hall of the garage. */ only: THREE.Object3D | null = null;
  /** Sides still to be made after a cut. */ private due = 0;
  dispose(): void { this.raw?.dispose(); this.env?.dispose(); U.uEnvK.value.x = 0; this.size = 0; }

  /** Everything big and solid that stands in the world: merged houses and the land. New pieces come in while driving. */
  private gather(): void {
    this.walls.length = 0; this.world.traverseVisible((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return; const n = (m.material as THREE.Material).name; if (!n || !(n.startsWith('midnight-world') || n.startsWith('midnight-terrain'))) return;
      const g = m.geometry; if (!g.boundingSphere) { if (!g.attributes.position?.array.length) return; g.computeBoundingSphere(); } const s = g.boundingSphere!; if (!(s.radius > 4)) return; this.walls.push({ m, at: s.center.clone().applyMatrix4(m.matrixWorld), r: s.radius * m.matrixWorld.getMaxScaleOnAxis() }); });
  }
  /** The lamps round this place, brightest and nearest first. */
  private lamps(c: THREE.Vector3, all: readonly Lamp[], off: number): void {
    if (this.lampFrom === all && this.lampOff === off && this.lampAt.distanceToSquared(c) < 36) return; this.lampFrom = all; this.lampOff = off; this.lampAt.copy(c); const D = this.nearD, L = this.nearL; let n = 0; // the best so far, in order; no new arrays every few metres
    const some = this.around ? this.around(c, 170) : all; for (let q = 0; q < some.length; q++) { const l = some[q]; if (l.off || !(l.halo ?? 0)) continue; const x = l.x - c.x, y = l.y - c.y, z = l.z - c.z, d = Math.sqrt(x * x + y * y + z * z); if (d >= 170) continue; const w = d / (.3 + l.intensity); if (n === LAMPS && w >= D[LAMPS - 1]) continue; let i = n < LAMPS ? n++ : LAMPS - 1; for (; i > 0 && D[i - 1] > w; i--) { D[i] = D[i - 1]; L[i] = L[i - 1]; } D[i] = w; L[i] = l; }
    const A = this.lampGeo.attributes.iA as THREE.InstancedBufferAttribute, B = this.lampGeo.attributes.iB as THREE.InstancedBufferAttribute, a = A.array as Float32Array, b = B.array as Float32Array, k = this.hue;
    for (let i = 0, o = 0; i < n; i++, o += 4) { const l = L[i]; k.set(l.color).multiplyScalar(7.5 * Math.min(2, .35 + l.intensity)) /* a dot of the cube is much bigger than a lamp, so it is dimmer; the nearest ones draw their own sharp dot in midnight.ts */; a[o] = l.x; a[o + 1] = l.y; a[o + 2] = l.z; a[o + 3] = .26 + .05 * (l.halo ?? 0); b[o] = k.r; b[o + 1] = k.g; b[o + 2] = k.b; b[o + 3] = 0; } A.needsUpdate = B.needsUpdate = true; this.lampGeo.instanceCount = n;
  }
  /** Lamps near a place without going through all of them (gfx.ts). */ around: ((c: THREE.Vector3, r: number) => readonly Lamp[]) | null = null;
  private nearD = new Float64Array(LAMPS); private nearL: Lamp[] = []; private hue = new THREE.Color(); private ball = new THREE.Sphere(); private sides: number[] = []; private seen: THREE.Object3D[] = []; private none: THREE.Object3D[] = []; private one: THREE.Object3D[] = [];

  /**
   * Call once per picture, before the picture itself. at = the middle, y = height of the road there, all = make the whole cube now (after a cut). Returns the draw calls it took.
   * lamps, off = the lamps of the world and how many of them are out (a change makes it choose again).
   */
  run(at: THREE.Vector3, y: number, all: boolean, lamps: readonly Lamp[], off: number, beam: number): number {
    if (!this.size) return 0; const r = this.r, c0 = r.info.render.calls; U.uEnvP.value.set(at.x, at.y, at.z, U.uEnvP.value.w); if (this.last.distanceToSquared(at) > 30 * 30) all = true; this.last.copy(at); if (all) this.due = U.uEnvK.value.x ? 6 : 0; // the first time all at once, behind the loading bar. After a cut three pictures share the work: that one picture would be the heaviest of all
    const now = all && !this.due ? 6 : this.due ? 2 : 1;
    if (all || ++this.age > 45) { this.age = 0; this.gather(); } this.lamps(at, lamps, off); this.plate.position.set(at.x, y - .05, at.z); this.plate.updateMatrix(); this.plate.matrixWorld.copy(this.plate.matrix);
    (this.plate.material as THREE.ShaderMaterial).uniforms.uHeadBeam.value = beam; const keepH = U.uHeadK.value, keepS = U.uSee.value.w, keepL = U.uLens.value.y; U.uMirror.value = 2; U.uHeadK.value = 0; U.uSee.value.w = 0; U.uLens.value.y = 0;
    const S = this.sides; S.length = 0; for (let i = 0; i < now; i++) { S.push(this.step); this.step = (this.step + 1) % 6; } for (const s of S) this.side(s, at); for (const s of S) this.blur(s); this.due = Math.max(0, this.due - now);
    U.uMirror.value = 0; U.uHeadK.value = keepH; U.uSee.value.w = keepS; U.uLens.value.y = keepL; U.uEnvK.value.x = 1; return (this.calls = r.info.render.calls - c0);
  }
  private side(s: number, at: THREE.Vector3): void {
    const c = this.cam, [f, u] = SIDES[s], r = this.r; c.position.copy(at); c.up.copy(u); c.lookAt(this.tmp.copy(at).add(f)); c.updateMatrixWorld(true); this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); U.uEnvC.value[s].copy(at);
    // what fills most of this side: near and big first
    if (this.only) { this.one[0] = this.only; this.scene.children = this.one; r.setRenderTarget(this.raw, s); r.clear(); r.render(this.scene, c); this.scene.children = this.none; return; }
    const P = this.pick; P.length = 0; if (s !== 3) { const S = this.ball; for (const w of this.walls) { S.center.copy(w.at); S.radius = w.r; const d = w.at.distanceTo(at); if (d - w.r > 420 || !w.m.visible || !w.m.parent?.visible || !this.fr.intersectsSphere(S)) continue; P.push(w); } P.sort((a, b) => a.at.distanceTo(at) / a.r - b.at.distanceTo(at) / b.r); P.length = Math.min(P.length, OBJECTS); }
    const ch = this.seen; ch.length = 0; ch.push(this.plate); for (const w of P) ch.push(w.m); if (s !== 3) { ch.push(this.sky); if (U.uLit.value > .02) { ch.push(this.lampMesh); if (this.sparks.visible) ch.push(this.sparks); } }
    this.scene.children = ch; r.setRenderTarget(this.raw, s); r.clear(); r.render(this.scene, c); this.scene.children = this.none;
  }
  private blur(s: number): void {
    const q = this.filter.uniforms, r = this.r; q.tRaw.value = this.raw.texture; q.uSide.value = s; r.autoClear = false; r.setRenderTarget(this.raw, s); this.copy(s);
    for (let l = 0; l < this.levels - 1; l++) { const n = this.size >> (l + 1), T = q.uTap.value as THREE.Vector4[], K = this.taps[l]; for (let i = 0; i < K.length; i++) T[i].copy(K[i]); q.uN.value = this.counts[l]; this.env.viewport.set(0, 0, n, n); this.env.scissor.set(0, 0, n, n); r.setRenderTarget(this.env, s, l + 1); r.render(this.fs, this.fcam); } r.autoClear = true;
  }
  /** Side s of `raw` as it is into level 0 of `env`, without a draw call. */
  private copy(s: number): void {
    const r = this.r, gl = r.getContext() as WebGL2RenderingContext, n = this.size; this.env.viewport.set(0, 0, n, n); this.env.scissor.set(0, 0, n, n); r.initRenderTarget(this.env); const P = r.properties as unknown as { get(o: unknown): { __webglFramebuffer: WebGLFramebuffer[][] & WebGLFramebuffer[] } }, S = r.state as unknown as { bindFramebuffer(t: number, f: WebGLFramebuffer | null): void };
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(this.raw).__webglFramebuffer[s] as WebGLFramebuffer); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, (P.get(this.env).__webglFramebuffer[s] as unknown as WebGLFramebuffer[])[0]); gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.COLOR_BUFFER_BIT, gl.NEAREST); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
}
