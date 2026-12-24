import * as THREE from 'three';
import type { Game, IGfx, LampDef, LightHandle } from '../core/contracts';
import type { V3 } from '../core/types';
import { clamp, damp } from '../core/math';
import { MAX_LIGHTS, MAX_SPARKS, midnight, U, type Variant } from './midnight';
import { Glow } from './glow';
import { Post } from './post';
import { Pace, type Quality } from './pace';
import { Probe } from './probe';
import { HALL, HALL_EV, HALL_MIRROR, type Hall } from './hall';
import type { Openness } from '../world/openness';
import { createDome } from './skydome';
import { LAYER_COUNT } from './layers';

const L_MAIN = 0, L_SHADOW = 1, L_FAR = 2, L_MIRROR = 3;
const T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), KEEP: THREE.Material[] = [];
const MID = new THREE.Vector3(), KEEN = 5;
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
class Light implements LightHandle { pos: V3 = { x: 0, y: -999, z: 0 }; dir?: V3; intensity = 0; radius = 10; color = new THREE.Color(); alive = false; life = 0; max = 0; score = 0; kill(): void { this.alive = false; } }

/** What is left for one more point light: k = its strength, spent = what the brighter ones already took, d = metres from the lens. A blast 20 m away keeps everything. */
export const flare = (k: number, spent: number, d: number): number => Math.min(k, Math.max(0, 5 + .7 * d - spent));
export class Gfx implements IGfx {
  readonly id = 'gfx';
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 2, .15, 1800);
  readonly renderer: THREE.WebGLRenderer; /** Neutral stand-ins for the colour and bump pictures. */ private plain: { alb: THREE.Texture | null; nrm: THREE.Texture | null } = { alb: null, nrm: null };
  readonly uniforms = U as Record<string, THREE.IUniform>;
  readonly post = { boost: 0, wreck: 0, hit: 0, flash: 0, fade: 0, desat: 0 };
  readonly stats = { drawCalls: 0, triangles: 0, frameMs: 16, fps: 60, shadowCalls: 0, mirrorCalls: 0, shadowTris: 0, mirrorTris: 0, probeCalls: 0 };
  readonly glow: Glow; readonly pipe: Post; readonly dome: THREE.Mesh; readonly probe: Probe;
  /** Settings > Glow. 1 = as designed, 0 = almost none, 2 = twice as much. */ glowK = 1; /** Blur of speed, 0..1. 0 when the player has switched it off. */ motion = 1;
  /** What the surroundings are made for when it is not the player's car (viewer, garage). */ focus: THREE.Vector3 | null = null;
  private lit = false; /** The garage's own room (hall.ts); set by game.ts. */ hall: Hall | null = null; /** Is the garage on the screen? */ indoors: () => boolean = () => false;
  mirrorY = 0; /** How close the picture is to the limit of 300k triangles: 0 at 240k, 1 at 280k, 1.8 at most. World, props and cars end their fine detail a quarter sooner at 1. */ load = 0; /** The camera is so high above the street that a wet road mirrors next to nothing (crash mode): no mirror pass. */ highUp = false; autoScale = true; scale = 1;
  /** The quality step. 'ultra' is for computers: sharper mirror, shadows and surroundings. `quality` says 'high' there, for everybody who only knows three. */ level: Quality = 'high';
  get quality(): 'low' | 'medium' | 'high' { return this.level === 'ultra' ? 'high' : this.level; }
  set quality(q: Quality) { this.level = q; }
  /** Called when the camera stands where this picture is taken from, before anything is drawn. */ readonly before: (() => void)[] = [];
  /** Player headlights. k = 0 turns them off. */
  readonly head = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 }, k: 0 };
  private casters = new Set<THREE.Mesh>(); private farCasters = new Set<THREE.Mesh>();
  private shA: THREE.WebGLRenderTarget; private shB: THREE.WebGLRenderTarget; private shC: THREE.WebGLRenderTarget; /** The far map is redrawn an eighth per frame into shC, then the two swap; after a jump to another place it takes two pictures, because all of it at once made that one the heaviest of the run. -1 = nothing to do. */ private farStep = -1; private farN = 8; private farNext = new THREE.Matrix4(); private camA = new THREE.OrthographicCamera(); private camB = new THREE.OrthographicCamera();
  private farAt = new THREE.Vector3(1e9, 0, 0); private farSun = new THREE.Vector3(); private farAge = 0; private mirror!: THREE.WebGLRenderTarget; private smA!: THREE.WebGLRenderTarget; private smB!: THREE.WebGLRenderTarget; private mcam = new THREE.PerspectiveCamera();
  private lights: Light[] = []; private pace = new Pace<Quality>(); /** A computer, not a phone. */ desk = false; private size = new THREE.Vector2(); private lastT = 0;
  private lampData: Uint16Array | null = null; private lampTex: THREE.DataTexture | null = null; private lampW = 0; private lampH = 0; private lamps: (LampDef & { h: number; off?: boolean })[] = []; private out = 0; private keen: (LampDef & { h: number; off?: boolean })[] = []; private keenAt = new THREE.Vector3(1e9, 0, 0); private lampB = { minX: 0, minZ: 0, tx: 1, tz: 1 };

  /** Test browsers draw on the processor: skip the smoothing there (add ?full to the address for final pictures). */
  private readonly cheap = typeof navigator !== 'undefined' && !!navigator.webdriver && !/[?&]full\b/.test(location.search);
  constructor(canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.shadowMap.enabled = false; r.autoClear = true; r.setClearColor(0x0c0e12, 1);
    const mk = (n: number) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, generateMipmaps: false, format: THREE.RedFormat }); /* nobody reads the colour: one byte instead of four */ t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
      const was = r.getRenderTarget(); r.setRenderTarget(t); r.clear(); r.setRenderTarget(was); /* an untouched map has no memory yet: the browser then refuses every draw that reads it (warm-up and first pictures) */ return t; };
    this.mk = mk; this.shA = mk(2048); this.shB = mk(1024); this.shC = mk(1024); U.uShA.value = this.shA.depthTexture; U.uShB.value = this.shB.depthTexture;
    this.camA.layers.set(L_SHADOW); this.camB.layers.set(L_FAR); this.mcam.layers.set(L_MIRROR);
    this.pipe = new Post(r); this.dome = createDome();
    /* The sky is the last solid thing. What comes after it (smoke, light, panes) must not touch alpha: there stands how much a dot moves with the world (post.ts, blur of speed) */ const gl = r.getContext(); this.dome.onAfterRender = (_r, _s, c) => { if (c === this.camera) gl.colorMask(true, true, true, false); }; this.dome.layers.enable(L_MIRROR); this.scene.add(this.dome); this.glow = new Glow(this.scene);
    this.glow.fixed.mesh.layers.enable(L_MIRROR); this.glow.halos.mesh.layers.enable(L_MIRROR);
    for (let i = 0; i < 24; i++) this.lights.push(new Light());
    this.probe = new Probe(r, this.scene, this.dome, this.glow.halos.mesh); if ((this.desk = computer(r))) this.level = 'ultra'; this.pace.top = this.desk ? 'ultra' : 'high'; this.remember();
    r.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || rank(a.material) - rank(b.material) || a.z - b.z || a.id - b.id); // cars first, the land last: what they hide is never worked out
    this.defaultLamp(); this.resize();
  }
  /** Start where it ran well last time. The very first time a phone starts one step below the best and climbs: nobody minds a picture that gets sharper. */
  private remember(): void {
    if (this.cheap || typeof localStorage === 'undefined' || navigator.webdriver) return; try { const [q, k] = (localStorage.getItem(KEPT) ?? '').split(' '), n = +k; if (['low', 'medium', 'high', 'ultra'].includes(q) && n >= .6 && n <= 1 && (q !== 'ultra' || this.desk)) { this.level = q as Quality; this.scale = n; } else if (!this.desk) this.scale = .8; } catch { /* private window */ }
  }
  private mk: (n: number) => THREE.WebGLRenderTarget;
  private defaultLamp(): void {
    const t = new THREE.DataTexture(new Uint16Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; U.uLamp.value = t; const all = new THREE.DataTexture(new Uint8Array([255, 0, 0, 0]), 1, 1); all.needsUpdate = true; U.uOpen.value = all;
    const flat = (px: number[]): THREE.DataArrayTexture => { const a = new THREE.DataArrayTexture(new Uint8Array(LAYER_COUNT * 4).map((_, i) => px[i % 4]), 1, 1, LAYER_COUNT); a.needsUpdate = true; return a; };
    if (!U.uTex.value) U.uTex.value = flat([128, 0, 0, 0]); this.plain.alb = flat([128, 128, 128, 128]); this.plain.nrm = flat([128, 128, 200, 255]); U.uAlb.value ??= this.plain.alb; U.uNrm.value ??= this.plain.nrm;
    if (!U.uEnv.value) { const dot = (): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([20, 20, 24, 255]), 1, 1); t.needsUpdate = true; return t; }, e = new THREE.CubeTexture([0, 1, 2, 3, 4, 5].map(dot) as never); e.needsUpdate = true; U.uEnv.value = e; }
  }
  material(v: Variant, opts: Record<string, unknown> = {}): THREE.ShaderMaterial { return midnight(v, opts as any); }

  castShadow(o: THREE.Object3D, on = true): void {
    o.traverse((m) => {
      if (!(m as THREE.Mesh).isMesh) return; const me = m as THREE.Mesh, far = (me.material as THREE.ShaderMaterial).name?.startsWith('midnight-world');
      if (on) { me.layers.enable(L_SHADOW); this.casters.add(me); if (far) { me.layers.enable(L_FAR); this.farCasters.add(me); this.farAge = 999; } } else { me.layers.disable(L_SHADOW); me.layers.disable(L_FAR); this.casters.delete(me); this.farCasters.delete(me); }
    });
  }
  reflect(o: THREE.Object3D, on = true): void { o.traverse((m) => (on ? m.layers.enable(L_MIRROR) : m.layers.disable(L_MIRROR))); }

  light(pos: V3, color: number, intensity: number, radius: number, seconds = Infinity): LightHandle {
    let l = this.lights.find((x) => !x.alive); if (!l) l = this.lights.reduce((a, b) => (a.life < b.life ? a : b));
    l.alive = true; l.pos.x = pos.x; l.pos.y = pos.y; l.pos.z = pos.z; l.color.set(color); l.intensity = intensity; l.radius = radius; l.life = l.max = seconds; return l;
  }

  setLamps(lamps: LampDef[], b: { minX: number; maxX: number; minZ: number; maxZ: number }, groundY: (x: number, z: number) => number): void {
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ, texel = Math.max(.5, Math.max(w, d) / 1024), W = Math.min(1024, Math.ceil(w / texel)), H = Math.min(1024, Math.ceil(d / texel));
    this.lampW = W; this.lampH = H; this.lampB = { minX: b.minX, minZ: b.minZ, tx: w / W, tz: d / H };
    const F = new Float32Array(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) F[(j * W + i) * 4 + 3] = groundY(b.minX + (i + .5) * w / W, b.minZ + (j + .5) * d / H);
    this.lamps = lamps.map((l) => ({ ...l, h: -1 })); this.keenAt.x = 1e9; this.out++; for (const l of this.lamps) this.splat(F, l, 1);
    this.lampF = F; const D = (this.lampData = new Uint16Array(F.length)); for (let i = 0; i < F.length; i++) D[i] = THREE.DataUtils.toHalfFloat(clamp(F[i], -400, 1000));
    this.lampTex?.dispose(); const t = (this.lampTex = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uLamp.value = t; U.uLampRect.value.set(b.minX, b.minZ, 1 / w, 1 / d);
    this.glow.clearFixed(); for (const l of this.lamps) if (l.halo) l.h = this.glow.addFixed(l.x, l.y, l.z, l.color, l.halo, .55 + l.intensity * .5, l.mode, l.phase ?? Math.abs(Math.sin(l.x * 12.9 + l.z * 78.2)));
  }
  /** How much sky every place sees (world/openness.ts). */
  setSky(o?: Openness): void { if (!o) return; const t = new THREE.DataTexture(o.data, o.w, o.h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uOpen.value = t; U.uOpenRect.value.set(o.minX, o.minZ, 1 / o.sizeX, 1 / o.sizeZ); }
  private lampF: Float32Array | null = null; private cc = new THREE.Color();
  private splat(F: Float32Array, l: LampDef, sign: number): [number, number, number, number] {
    const { minX, minZ, tx, tz } = this.lampB, W = this.lampW, H = this.lampH, r = l.radius, i0 = Math.max(0, Math.floor((l.x - r - minX) / tx)), i1 = Math.min(W - 1, Math.ceil((l.x + r - minX) / tx)), j0 = Math.max(0, Math.floor((l.z - r - minZ) / tz)), j1 = Math.min(H - 1, Math.ceil((l.z + r - minZ) / tz));
    const c = this.cc.set(l.color), k = l.intensity * (l.mode === 'blink' ? .5 : 1) * sign;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = minX + (i + .5) * tx - l.x, dz = minZ + (j + .5) * tz - l.z, q = (dx * dx + dz * dz) / (r * r); if (q >= 1) continue; const a = (1 - q) * (1 - q) * k / (1 + q * 2.2), o = (j * W + i) * 4; F[o] += c.r * a; F[o + 1] += c.g * a; F[o + 2] += c.b * a; }
    return [i0, i1, j0, j1];
  }
  /** Lamps that belong to a smashed prop go dark. */
  lampsOff(prop: number): void { for (const l of this.lamps) if (l.prop === prop && !l.off) { l.off = true; this.keenAt.x = 1e9; this.out++; this.patch(l, -1); } }
  lampsRestore(): void { for (const l of this.lamps) if (l.off) { l.off = false; this.keenAt.x = 1e9; this.out++; this.patch(l, 1); } }
  private patch(l: LampDef & { h: number }, sign: number): void {
    const F = this.lampF, D = this.lampData, t = this.lampTex; if (!F || !D || !t) return; const [i0, i1, j0, j1] = this.splat(F, l, sign), W = this.lampW;
    for (let j = j0; j <= j1; j++) { const a = (j * W + i0) * 4, b = (j * W + i1 + 1) * 4; for (let o = a; o < b; o++) D[o] = THREE.DataUtils.toHalfFloat(clamp(F[o], (o & 3) === 3 ? -400 : 0, 1000)); t.addUpdateRange(a, b - a); }
    t.needsUpdate = true; this.glow.fixedSize(l.h, sign < 0 ? 0 : l.halo ?? 0);
  }
  /** Lamp light colour at a place, for tinting smoke and UI. */
  lampColor(x: number, z: number, out: THREE.Color): THREE.Color { const F = this.lampF; if (!F) return out.setRGB(.1, .1, .15); const i = clamp(Math.floor((x - this.lampB.minX) / this.lampB.tx), 0, this.lampW - 1), j = clamp(Math.floor((z - this.lampB.minZ) / this.lampB.tz), 0, this.lampH - 1), o = (j * this.lampW + i) * 4; return out.setRGB(F[o], F[o + 1], F[o + 2]); }

  resize(): void {
    const Q = this.level, high = Q === 'high' || Q === 'ultra', el = this.renderer.domElement, w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight, cap = high ? 2 : Q === 'medium' ? 1.6 : 1.25;
    const pr = Math.min(devicePixelRatio || 1, cap) * this.scale; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.renderer.getDrawingBufferSize(this.size);
    this.pipe.size(this.size.x, this.size.y, Q === 'low' || this.cheap ? 0 : Q === 'medium' ? 2 : 4, Q !== 'low');
    const q = this.cheap ? .3 : Q === 'ultra' ? .75 : Q === 'high' ? .5 : .34; this.mirror?.dispose(); this.mirror = new THREE.WebGLRenderTarget(Math.max(2, Math.round(this.size.x * q)), Math.max(2, Math.round(this.size.y * q)), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    this.smA?.dispose(); this.smB?.dispose(); const so = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const, sw = Math.max(2, this.mirror.width >> 1), shh = Math.max(2, this.mirror.height >> 1); this.smA = new THREE.WebGLRenderTarget(sw, shh, so); this.smB = new THREE.WebGLRenderTarget(sw, shh, so); U.uRefl.value = this.mirror.texture; U.uReflB.value = this.smB.texture; U.uReflOn.value = Q === 'low' ? 0 : 1; this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const near = Q === 'ultra' && !this.cheap ? 4096 : 2048; if (this.shA.width !== near) { this.shA.depthTexture?.dispose(); this.shA.dispose(); this.shA = this.mk(near); U.uShA.value = this.shA.depthTexture; } U.uShN.value.set(near, high && !this.cheap ? 1 : 0, 1024);
    if (Q === 'low') this.probe.dispose(); else this.probe.resize(this.cheap ? 64 : Q === 'ultra' ? 256 : 128); U.uFine.value = Q === 'low' ? 0 : Q === 'ultra' ? 2 : 1; U.uBump.value = Q === 'low' ? 0 : this.cheap ? 24 : Q === 'ultra' ? 110 : Q === 'high' ? 75 : 30; // sharper or softer is no cut: the surroundings stay
  }
  setQuality(q: Quality): void { if (q !== this.level) { this.level = q; this.resize(); } }
  /** What the picture is about: the player's car, unless the camera is somewhere else. */
  private middle(cam: THREE.Camera): THREE.Vector3 {
    if (this.focus) return MID.copy(this.focus); const s = U.uSee.value, p = cam.position; if ((s.x || s.y || s.z) && Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) < 45) return MID.set(s.x, s.y, s.z);
    MID.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(9).add(p); MID.y = Math.min(Math.max(MID.y, this.mirrorY + 1), this.mirrorY + 12); return MID;
  }
  /** The nearest street lamps throw their own sharp highlight on cars (uSLp). The weakest one of the five nearest is always at zero, so nothing jumps when another takes its place. */
  private sharpen(c: THREE.Vector3): void {
    if (this.keenAt.distanceToSquared(c) > 9) { this.keenAt.copy(c); const L = this.keen; L.length = 0; for (const l of this.lamps) { if (l.off || !(l.halo ?? 0) || l.intensity < .75 || l.y < c.y + 3) continue; /* street lamps, no signs */ const d = Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z); if (d < 55) L.push(l); } const D = (l: LampDef): number => Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z); L.sort((a, b) => D(a) - D(b)); L.length = Math.min(L.length, KEEN + 2); }
    const L = this.keen, d = L.map((l) => Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z)).sort((a, b) => a - b), edge = d[KEEN - 1] ?? 58; let n = 0;
    for (const l of L) { if (n >= MAX_SPARKS) break; const r = Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z), k = clamp((edge - r) / Math.max(3, edge * .35), 0, 1) * Math.min(1.6, l.intensity) * U.uLampK.value * .75; if (k <= 0) continue; this.cc.set(l.color); U.uSLp.value[n].set(l.x, l.y, l.z, 1 / (62 * 62)); U.uSLc.value[n].set(this.cc.r * k, this.cc.g * k, this.cc.b * k); n++; }
    for (; n < MAX_SPARKS; n++) { U.uSLp.value[n].set(c.x, c.y + 999, c.z, 1); U.uSLc.value[n].set(0, 0, 0); }
  }

  private fit(cam: THREE.OrthographicCamera, cx: number, cy: number, cz: number, half: number, depth: number, res: number, M: THREE.Matrix4): void {
    const s = U.uSunDir.value; cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 1; cam.far = depth * 2; cam.updateProjectionMatrix();
    cam.up.set(0, 0, 1); cam.position.set(cx + s.x * depth, cy + s.y * depth, cz + s.z * depth); cam.lookAt(cx, cy, cz); cam.updateMatrixWorld(true);
    // snap to texels so shadows do not crawl
    const t = (2 * half) / res, v = T1.set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse), ox = v.x - Math.round(v.x / t) * t, oy = v.y - Math.round(v.y / t) * t; cam.translateX(ox); cam.translateY(oy); cam.updateMatrixWorld(true);
    M.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }
  private depthPass(set: Iterable<THREE.Mesh>, cam: THREE.OrthographicCamera, rt: THREE.WebGLRenderTarget, clear = true): void {
    const keep = KEEP; keep.length = 0; for (const m of set) { keep.push(m.material as THREE.Material); m.material = (m.material as THREE.ShaderMaterial).userData.depth ?? m.material; }
    this.renderer.setRenderTarget(rt); if (clear) this.renderer.clear(); this.renderer.autoClear = false; this.renderer.render(this.scene, cam); this.renderer.autoClear = true; let i = 0; for (const m of set) m.material = keep[i++];
  }

  private now: THREE.Mesh[] = []; private later: THREE.Mesh[] = [];
  /** Shadows of far buildings change slowly: an eighth of them per frame, so no single frame pays for all. After a jump everything at once. */
  private farShadow(at: THREE.Vector3, wait = false): void {
    const d = this.farAt.distanceToSquared(at), sun = this.farSun.dot(U.uSunDir.value), jump = d > 200 * 200 || sun < .97; /* also when the clock was set: long shadows must agree with short ones */ if (this.farStep < 0 || jump) { if (++this.farAge <= 400 && d <= 60 * 60 && sun >= .9994) return; this.farAt.copy(at); this.farSun.copy(U.uSunDir.value); this.farAge = 0; this.farStep = 0; this.farN = jump ? 2 : 8; this.fit(this.camB, at.x, this.mirrorY, at.z, 330, 420, 1024, this.farNext); if (wait && !jump) return; }
    const n = this.farN, step = this.farStep++, now = this.now, later = this.later; now.length = later.length = 0; let i = 0; for (const m of this.farCasters) (i++ % n === step ? now : later).push(m); for (const m of later) m.layers.disable(L_FAR); this.depthPass(now, this.camB, this.shC, step === 0); for (const m of later) m.layers.enable(L_FAR);
    if (this.farStep >= n) { this.farStep = -1; const t = this.shB; this.shB = this.shC; this.shC = t; U.uShB.value = this.shB.depthTexture; U.uShMB.value.copy(this.farNext); }
  }
  /** Behind the loading bar: build every shader program there is, also for things that are hidden until the first skid or smash. Otherwise each one stops the game for a moment when it is first drawn. */
  async warm(): Promise<void> {
    const r = this.renderer, keep = r.getRenderTarget(), was: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []; try {
      r.setRenderTarget(this.pipe.scene); const a = r.compileAsync(this.scene, this.camera);
      for (const m of this.casters) { was.push([m, m.material]); m.material = (m.material as THREE.ShaderMaterial).userData.depth ?? m.material; } r.setRenderTarget(this.shA); const b = r.compileAsync(this.scene, this.camA); for (const [m, x] of was) m.material = x; was.length = 0;
      await Promise.race([Promise.all([a, b]), new Promise((ok) => setTimeout(ok, 4000))]); if (this.level !== 'low') this.probe.run(this.middle(this.camera), this.mirrorY, true, this.lamps, this.out, 0); if (!this.cheap) this.once(); // a test browser completes them on the processor, slowly, and nobody feels a hitch there
    } catch (e) { console.warn('warm-up skipped', e); } finally { for (const [m, x] of was) m.material = x; r.setRenderTarget(keep); }
  }
  /** Linked is not finished: a graphics chip completes a shader when it first draws with it, and again for every kind of picture (smoothed main picture, road mirror, shadow map). So each one draws a single triangle into each of them now. */
  private once(): void {
    const r = this.renderer, seen = new Set<string>(), main = new THREE.Scene(), glass = new THREE.Scene(), dark = new THREE.Scene(), made: THREE.Object3D[] = [];
    this.scene.traverse((q) => {
      const o = q as THREE.Mesh & Partial<THREE.InstancedMesh>, m = o.material as THREE.ShaderMaterial, g = o.geometry; if (!m || Array.isArray(m) || !g?.attributes?.position || !(o.isMesh || (q as THREE.Points).isPoints)) return;
      const kind = `${this.casters.has(o)}${o.layers.mask & (1 << L_MIRROR)}|${m.name || m.uuid}|${JSON.stringify(m.defines ?? 0)}|${m.side}|${m.blending}|${o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0}|${Object.keys(g.attributes).map((k) => { const a = g.attributes[k]; return k + a.itemSize + (a.array?.constructor.name ?? '') + a.normalized; })}`; if (seen.has(kind)) return; seen.add(kind);
      const inst = (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry, t = inst ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) t.setAttribute(k, g.attributes[k]); t.setIndex(g.index); t.setDrawRange(0, 3); t.boundingSphere = new THREE.Sphere(); if (inst) (t as THREE.InstancedBufferGeometry).instanceCount = 1;
      const twin = (mat: THREE.Material): THREE.Object3D => { let x: THREE.Object3D; if (o.isInstancedMesh) { const i = new THREE.InstancedMesh(t, mat, 0); i.instanceMatrix = o.instanceMatrix!; i.instanceColor = o.instanceColor!; i.count = 1; i.boundingSphere = t.boundingSphere; x = i; } else x = (q as THREE.Points).isPoints ? new THREE.Points(t, mat) : new THREE.Mesh(t, mat); x.frustumCulled = false; made.push(x); return x; };
      main.add(twin(m)); if (o.layers.mask & (1 << L_MIRROR)) glass.add(twin(m)); const d = m.userData.depth as THREE.Material | undefined; if (d && this.casters.has(o)) dark.add(twin(d));
    });
    // Shadow maps and mirrors must exist before anybody looks at them: a depth picture that was never drawn into is no shadow map yet, and the driver refuses the whole triangle.
    for (const t of [this.shA, this.shB, this.shC, this.mirror, this.smA, this.smB]) { r.setRenderTarget(t); r.clear(); }
    r.setRenderTarget(this.shA); r.render(dark, this.camera); r.setRenderTarget(this.pipe.scene); r.render(main, this.camera); r.getContext().colorMask(true, true, true, true);
    r.setRenderTarget(this.mirror); r.render(glass, this.camera); r.info.reset();
    for (const x of made) { const t = (x as THREE.Mesh).geometry; for (const k of Object.keys(t.attributes)) t.deleteAttribute(k); t.setIndex(null); t.dispose(); } // the corners belong to the real things: let go of them first
  }
  /** In slow motion, and when a full picture (a crash seen by a camera that hardly moves) is too much for a phone, the shadows near the camera, a piece of the far ones and the mirror in the wet road take turns, one of them per picture. After a cut and while driving all are made. */
  private slow = false; /** Triangles of a picture with everything in it. */ private whole = 0; private held = 0; private jobs: number[] = []; private parts = { near: 0, mirror: 0 }; private turn = 0; private beat = false; private wasAt = new THREE.Vector3(1e9, 0, 0); private wasTo = new THREE.Quaternion();
  private share(cam: THREE.Camera): boolean { const step = this.wasAt.distanceToSquared(cam.position), same = !this.pipe.cut && step < 4 && Math.abs(this.wasTo.dot(cam.quaternion)) > .9995, still = this.whole > 270e3 && step < .3 * .3; this.wasAt.copy(cam.position); this.wasTo.copy(cam.quaternion); return (this.slow || still) && same; }
  /** Called at the start of a frame, before other systems push sprites. */
  begin(): void { this.glow.begin(); }
  update(_dt: number, realDt: number): void {
    this.slow = _dt > 0 && _dt < realDt * .7;
    U.uTime.value += _dt; for (const l of this.lights) if (l.alive && l.life !== Infinity) { l.life -= _dt ? (l.max <= .5 ? Math.max(_dt, realDt * .75) : _dt) /* slow motion must not hold a flash of light */ : realDt * .2; if (l.life <= 0) l.alive = false; }
  }

  render(realDt: number): void {
    const r = this.renderer, cam = this.camera, t0 = performance.now(); r.info.reset();
    cam.updateMatrixWorld(true); U.uCam.value.copy(cam.position); this.glow.flush(); this.glow.choose(cam, this.mirrorY); for (const f of this.before) f();
    const hall = this.hall, inside = !!hall && (hall.update(this.indoors()) && (this.pipe.cut = true), hall.on); if (hall) { hall.light(inside); this.probe.only = inside ? hall.root : null; cam.layers.mask = inside ? HALL : 1; this.mcam.layers.mask = inside ? HALL_MIRROR : 1 << L_MIRROR; U.uShOn.value = inside ? 0 : 1; const x = this.pipe.final.uniforms; if (inside !== this.lit) { this.lit = inside; x.uAuto.value = inside ? 0 : 1; x.uExp.value = inside ? HALL_EV : 1; } /* a dark room is meant to be dark: no automatic exposure */ }
    // brightest lights first
    const L = this.lights; for (const l of L) { if (!l.alive) { l.score = 0; continue; } const d = Math.hypot(l.pos.x - cam.position.x, l.pos.y - cam.position.y, l.pos.z - cam.position.z); l.score = l.intensity * (l.life === Infinity ? 1 : l.life / l.max) * l.radius / (12 + d); }
    L.sort((a, b) => b.score - a.score); let n = 0; const cap = this.level === 'low' ? 2 : MAX_LIGHTS;
    /* hit, wreck and fire of one crash light the same wall: close to the lens their sum is limited, or car and wall drown in white */ let spent = 0;
    for (; n < cap && L[n].score > .02; n++) { const l = L[n], d = Math.hypot(l.pos.x - cam.position.x, l.pos.y - cam.position.y, l.pos.z - cam.position.z), k = flare(l.intensity * (l.life === Infinity ? 1 : l.life / l.max), spent, d); spent += k; U.uPLp.value[n].set(l.pos.x, l.pos.y, l.pos.z, l.radius); U.uPLc.value[n].set(l.color.r * k, l.color.g * k, l.color.b * k); } U.uPLn.value = n;
    U.uHeadP.value.set(this.head.pos.x, this.head.pos.y, this.head.pos.z, this.head.k); const hd = U.uHeadD.value.set(this.head.dir.x, this.head.dir.y, this.head.dir.z).normalize(); U.uHeadS.value.set(-hd.z, 0, hd.x).normalize(); for (const N of [U.uNight, U.uLit]) N.value = N.value > .999 ? 1 : N.value < .001 ? 0 : N.value; /* exactly 0 or 1, so the shaders can leave out the other half of the day */ const beam = this.head.k * U.uLit.value * U.uNightK.value; U.uHeadK.value = beam; U.uMirrorY.value = this.mirrorY;
    // shadows
    const f = T2.set(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize(); const half = this.level === 'low' ? 38 : 52, cx = cam.position.x + f.x * half * .72, cz = cam.position.z + f.z * half * .72;
    const wet = this.level !== 'low' && !this.highUp && U.uWet.value > .11 + .1 * U.uNight.value, had = U.uReflOn.value > 0, share = this.share(cam), J = this.jobs; J.length = 0; J.push(0); if (wet) J.push(1); if (this.farStep >= 0) J.push(2); J.push(3); const job = share ? J[this.turn++ % J.length] : -1, mirror = wet && (job < 0 || job === 1 || !had), cut = this.pipe.cut;
    U.uMaps.value.set(U.uAlb.value && U.uAlb.value !== this.plain.alb ? 1 : 0, U.uNrm.value && U.uNrm.value !== this.plain.nrm ? 1 : 0);
    if (job <= 0 && !inside) { this.fit(this.camA, cx, this.mirrorY, cz, half, 90, this.shA.width, U.uShMA.value); this.depthPass(this.casters, this.camA, this.shA); this.parts.near = r.info.render.triangles; } this.stats.shadowCalls = r.info.render.calls;
    this.held = job < 0 && this.farStep >= 0 && this.farN > 2 && this.whole > 285e3 && !this.pipe.cut && this.held < 40 ? this.held + 1 : 0; // a full picture: the far ones can wait half a second
    if (!inside && !this.held && (job < 0 || this.farStep < 0 || job === 2)) this.farShadow(cam.position, share || this.whole > 285e3);
    const t1 = r.info.render.triangles; this.stats.shadowTris = t1;
    // the surroundings: one side of six, all of them after a cut
    const mid = this.middle(cam); this.sharpen(mid); this.stats.probeCalls = this.level !== 'low' && (cut || (job < 0 ? (!this.cheap && this.level !== 'medium') || (this.beat = !this.beat) : job === 3)) ? this.probe.run(mid, this.mirrorY, cut, this.lamps, this.out, beam) : 0; if (this.focus === null) U.uEnvP.value.set(mid.x, mid.y, mid.z, U.uEnvP.value.w); const tP = r.info.render.triangles;
    // wet road mirror
    U.uReflOn.value = wet ? 1 : 0; // a dry road by day has no mirror: that pass is free
    if (mirror) {
      const h = this.mirrorY, m = this.mcam, p = cam.position; const tgt = T1.set(0, 0, -1).applyQuaternion(cam.quaternion).add(p), up = T2.set(0, 1, 0).applyQuaternion(cam.quaternion);
      m.position.set(p.x, 2 * h - p.y, p.z); m.up.set(-up.x, up.y, -up.z); m.lookAt(tgt.x, 2 * h - tgt.y, tgt.z); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); m.updateMatrixWorld(true);
      U.uReflM.value.multiplyMatrices(BIAS, m.projectionMatrix).multiply(m.matrixWorldInverse); U.uMirror.value = 1; U.uHeadK.value = 0; const c0 = r.info.render.calls; r.setRenderTarget(this.mirror); r.clear(); r.render(this.scene, m); U.uMirror.value = 0; U.uHeadK.value = beam; this.stats.mirrorCalls = r.info.render.calls - c0; this.parts.mirror = this.stats.mirrorTris = r.info.render.triangles - tP; this.pipe.runSmear(this.mirror, this.smA, this.smB);
    } else this.stats.mirrorCalls = this.stats.mirrorTris = 0;
    const t2 = r.info.render.triangles; r.setRenderTarget(this.pipe.scene); r.clear(); r.render(this.scene, cam); r.getContext().colorMask(true, true, true, true); this.forget(); this.whole = r.info.render.triangles - t2 + this.parts.near + (wet ? this.parts.mirror : 0); const want = clamp((this.whole - 240e3) / 40e3, 0, 1.8); /* over 1: beyond 280k, only ever for a moment */ this.load += (want - this.load) * (want > this.load ? .2 : .1);
    const q = this.pipe.final.uniforms, P = this.post; q.uBoost.value = P.boost; q.uHit.value = P.hit; q.uFlashK.value = P.flash; q.uFade.value = P.fade; q.uWreck.value = P.wreck; q.uDesat.value = P.desat; q.uTime.value = U.uTime.value; q.uBloom.value = .10 * this.glowK; q.uDay.value = this.pipe.bright.uniforms.uDay.value = 1 - U.uNight.value; q.uShadeK.value = this.level === 'low' || this.cheap ? 0 : .85; U.uGlowK.value = this.glowK;
    this.pipe.run(P.boost * .22, 1 - P.boost * .012, { cam, dt: realDt, motion: this.motion });
    this.stats.drawCalls = r.info.render.calls; this.stats.triangles = r.info.render.triangles;
    const now = performance.now(), ms = this.lastT ? now - this.lastT : 16; this.lastT = now; this.stats.frameMs = damp(this.stats.frameMs, Math.min(ms, 200), 3, Math.min(realDt, .1)); this.stats.fps = 1000 / this.stats.frameMs; void t0;
    if (this.autoScale) this.adapt(ms);
  }
  /** The four-fold picture has been melted down into the real one: tell the chip that it need not be written to memory (40 MB of colour and 20 MB of depth, sixty times a second). three.js does this on one browser only. */
  private forget(): void {
    const t = this.pipe.scene, p = this.renderer.properties.get(t) as { __webglMultisampledFramebuffer?: WebGLFramebuffer }, gl = this.renderer.getContext() as WebGL2RenderingContext; if (!t.samples || !p.__webglMultisampledFramebuffer || !gl.invalidateFramebuffer) return;
    const S = this.renderer.state as unknown as { bindFramebuffer(k: number, f: WebGLFramebuffer | null): void }; S.bindFramebuffer(gl.READ_FRAMEBUFFER, p.__webglMultisampledFramebuffer); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  /** Quietly trade pixels for smoothness, and take them back when there is room (pace.ts). */
  private adapt(ms: number): void {
    const p = this.pace; p.quality = this.level; p.scale = this.scale; const before = p.held, changed = p.step(ms); if (before < 60 && p.held >= 60) try { localStorage.setItem(KEPT, `${p.quality} ${p.scale.toFixed(2)}`); } catch { /* private window */ } if (!changed) return; this.level = p.quality; this.scale = p.scale; this.resize();
  }
}
/** Where the picture settled last time. Says something about the device only, so it is not part of the save. */ const KEPT = 'wreckline-picture';
const ORDER = ['midnight-car', 'midnight-pod', 'midnight-prop', 'midnight-world', 'midnight-road', 'midnight-terrain'];
const rank = (m: THREE.Material): number => (m.userData.rank ??= ORDER.findIndex((o) => m.name.startsWith(o)) + 1 || 9) as number;
/** A computer with a graphics card gets the finest step to begin with (pace.ts takes it back if that is too much). Phones and tablets, also iPads that call themselves Macs, do not. */
function computer(r: THREE.WebGLRenderer): boolean {
  if (typeof navigator === 'undefined' || navigator.webdriver || navigator.maxTouchPoints > 2 || /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent)) return false;
  try { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); return !/swiftshader|llvmpipe|software|basic render|intel\(r\) hd|uhd graphics|mali|adreno|powervr/i.test(n); } catch { return false; }
}
export const createGfx = (_g: Partial<Game>, canvas: HTMLCanvasElement) => new Gfx(canvas);
