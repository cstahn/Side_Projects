import * as THREE from 'three';
import type { Game, IGfx, LampDef, LightHandle } from '../core/contracts';
import type { V3 } from '../core/types';
import { clamp, damp } from '../core/math';
import { MAX_LIGHTS, MAX_SPARKS, midnight, U, type Variant } from './midnight';
import { Glow } from './glow';
import { Post } from './post';
import { Pace, type Quality } from './pace';
import { Probe } from './probe';
import { HALL, HALL_EV, HALL_MIRROR, HALL_SHADOW, type Hall } from './hall';
import type { Openness } from '../world/openness';
import { createDome } from './skydome';
import { LAYER_COUNT } from './layers';
import { budget } from '../core/tier';
import { isApple, plainLists, wholeLists } from './apple';
import { idle } from './weave';
import { Squeeze } from './squeeze';
import { stage } from '../ui/stage';

declare module '../core/contracts' { interface IGfx { /** Fine detail (props, models, cars, houses) ends sooner by this factor: 1 on high, 1.25 on medium, 1.6 on low, times the guard against pictures with too many triangles (up to 1.45). */ readonly detail?: number } }
const L_MAIN = 0, L_SHADOW = 1, L_FAR = 2, L_MIRROR = 3; /** In how many pictures the far shadows are made anew after a jump. */ const JUMP = 3;
const T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), KEEP: THREE.Material[] = [];
const BLOCK = 64, block = (i: number, j: number): number => (i + 512) * 1024 + j + 512;
const MID = new THREE.Vector3(), KEEN = 5, S5 = new Float64Array(KEEN + 2);
const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => { const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return Math.sqrt(x * x + y * y + z * z); };
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
class Light implements LightHandle { pos: V3 = { x: 0, y: -999, z: 0 }; dir?: V3; intensity = 0; radius = 10; color = new THREE.Color(); alive = false; life = 0; max = 0; score = 0; kill(): void { this.alive = false; } }

/** What is left for one more point light: k = its strength, spent = what the brighter ones already took, d = metres from the lens. A blast 20 m away keeps everything. */
export const flare = (k: number, spent: number, d: number): number => Math.min(k, Math.max(0, 5 + .7 * d - spent));
/** Light of a street lamp on the ground, q = (distance / reach) squared: a pool with the dark between it and the next one, not an even carpet. */
export const pool = (q: number): number => { const n = 1 - q; return q >= 1 ? 0 : n * n * n * 1.12 / (1 + q * 2.2); };
/** The light a lamp throws, taken apart: as much plain light as it is bright, all the way, and its colour on top of that. A shop sign or a neon tube (anything that is not white, amber or gold) keeps TINT of its colour, over half of the reach:
 *  the street stays as light as it was, but no longer turns pink or turquoise from wall to wall. The full colour is in the sign and in its mirror picture in the wet road. Returns colour r, g, b, plain light, and what to multiply q by for the colour. */
export const TINT = { sign: .45, warm: .8, /** for signs: half the reach = 4 times the squared distance */ near: 4 };
export const tint = (c: { r: number; g: number; b: number }): [number, number, number, number, number] => { const n = c.r * .3 + c.g * .55 + c.b * .15, warm = c.r >= c.g && c.g >= c.b * .92 && c.g > c.r * .2, k = warm ? TINT.warm : TINT.sign; return [(c.r - n * 1.04) * k, (c.g - n) * k, (c.b - n * .94) * k, n, warm ? 1 : TINT.near]; };
/** What the pictures one draws into may cost. cap = dots per point at most, dots = dots in all at most (an iPad has three times the points of an iPhone, and not more room for a page), samples = how many looks at every dot's edge, near / wide = dots along one side of the two shadow maps, mirror = size of the picture in the wet road, sides = dots along one side of the surroundings.
 *  A phone shows a dot of a sixth of a millimetre: two looks and the smoothing in post.ts are as good as four there, and four are 60 MB of 80 (counted for 852 x 393 at 2 dots per point). light: see core/tier.ts. */
export function chip(q: Quality, phone: boolean, light: 0 | 1 | 2): { cap: number; dots: number; samples: 0 | 2 | 4; near: number; wide: number; mirror: number; sides: number } {
  const high = q === 'high' || q === 'ultra', c = { cap: high ? 2 : q === 'medium' ? 1.6 : 1.25, dots: Infinity, samples: (high ? 4 : 2) as 0 | 2 | 4, near: q === 'ultra' ? 4096 : q === 'low' ? 1024 : 2048, wide: 1024, mirror: q === 'ultra' ? .75 : q === 'high' ? .5 : .34, sides: q === 'low' ? 0 : q === 'ultra' ? 256 : 128 };
  if (!phone) return c; c.dots = [2.2e6, 1.2e6, .8e6][light]; c.samples = light === 2 ? 0 : 2; /* on an iPhone the smoothed picture is real memory, 23 MB, on some versions half as much again. Without it post.ts smooths alone */ c.near = Math.min(c.near, 1536); if (light === 0) return c;
  c.near = Math.min(c.near, 1024); c.cap = Math.min(c.cap, light === 1 ? 1.5 : 1.25); c.mirror = Math.min(c.mirror, light === 1 ? .34 : .25); /* at 2 only the floor of the garage has one: without it the hall is glaring white */ if (light === 2) { c.wide = 512; c.sides = Math.min(c.sides, 64); } return c;
}
export class Gfx implements IGfx {
  readonly id = 'gfx';
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 2, .15, 2700);
  readonly renderer: THREE.WebGLRenderer; /** Neutral stand-ins for the colour and bump pictures. */ private plain: { alb: THREE.Texture | null; nrm: THREE.Texture | null } = { alb: null, nrm: null };
  readonly uniforms = U as Record<string, THREE.IUniform>;
  readonly post = { boost: 0, wreck: 0, hit: 0, flash: 0, fade: 0, desat: 0 };
  readonly stats = { drawCalls: 0, triangles: 0, frameMs: 16, fps: 60, shadowCalls: 0, mirrorCalls: 0, shadowTris: 0, mirrorTris: 0, probeCalls: 0 };
  readonly glow: Glow; readonly pipe: Post; readonly dome: THREE.Mesh; readonly probe: Probe;
  /** Settings > Glow. 1 = as designed, 0 = almost none, 2 = twice as much. */ glowK = 1; /** Blur of speed, 0..1. 0 when the player has switched it off. */ motion = 1;
  /** What the surroundings are made for when it is not the player's car (viewer, garage). */ focus: THREE.Vector3 | null = null;
  private lit = false; /** The garage's own room (hall.ts); set by game.ts. */ hall: Hall | null = null; /** Is the garage on the screen? */ indoors: () => boolean = () => false;
  mirrorY = 0; /** How close the picture is to the limit of 300k triangles: 0 at 220k, 1 at 255k, 2.4 at most, from 304k on. World, props and cars end their fine detail a quarter sooner at 1. */ load = 0; /** The camera is so high above the street that a wet road mirrors next to nothing (crash mode): no mirror pass. */ highUp = false; autoScale = true; scale = 1;
  /** The quality step. 'ultra' is for computers: sharper mirror, shadows and surroundings. `quality` says 'high' there, for everybody who only knows three. */ level: Quality = 'high';
  get quality(): 'low' | 'medium' | 'high' { return this.level === 'ultra' ? 'high' : this.level; }
  set quality(q: Quality) { this.level = q; }
  get detail(): number { return (this.level === 'low' ? 1.6 : this.level === 'medium' ? 1.25 : 1) * (1 + .25 * this.load); }
  /** Called when the camera stands where this picture is taken from, before anything is drawn. */ readonly before: (() => void)[] = [];
  /** Player headlights. k = 0 turns them off. */
  readonly head = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 }, k: 0 };
  private casters = new Set<THREE.Mesh>(); private farCasters = new Set<THREE.Mesh>(); /** The same two as plain lists, made again when one of them has changed: walking through a set costs an object per thing, hundreds of them in every picture. */ private castList: THREE.Mesh[] | null = null; private farList: THREE.Mesh[] = [];
  private lists(): THREE.Mesh[] { if (!this.castList) { this.castList = [...this.casters]; this.farList = [...this.farCasters]; } return this.castList; }
  private shA: THREE.WebGLRenderTarget; private shB: THREE.WebGLRenderTarget; private shC: THREE.WebGLRenderTarget; /** The far map is redrawn an eighth per frame into shC, then the two swap; after a jump to another place it takes three pictures (JUMP), because half of it at once was still the heaviest picture of the run (42,000 triangles). -1 = nothing to do. */ private farStep = -1; private farN = 8; private farNext = new THREE.Matrix4(); private camA = new THREE.OrthographicCamera(); private camB = new THREE.OrthographicCamera();
  private farAt = new THREE.Vector3(1e9, 0, 0); private farSun = new THREE.Vector3(); private farAge = 0; private mirror!: THREE.WebGLRenderTarget; private smA!: THREE.WebGLRenderTarget; private smB!: THREE.WebGLRenderTarget; private mcam = new THREE.PerspectiveCamera();
  private lights: Light[] = []; private pace = new Pace<Quality>(); /** A computer, not a phone. */ desk = false; private size = new THREE.Vector2(); private lastT = 0;
  /** The lamp map: light in RGB, height of the ground in A, as 16-bit numbers. This is the only copy in the page. */ private lampData: Uint16Array | null = null; private lampTex: THREE.DataTexture | null = null; private lampW = 0; private lampH = 0; private lamps: (LampDef & { h: number; off?: boolean })[] = []; private out = 0; private keen: (LampDef & { h: number; off?: boolean })[] = []; private keenAt = new THREE.Vector3(1e9, 0, 0); private keenD = new Float64Array(KEEN + 2); private lampB = { minX: 0, minZ: 0, tx: 1, tz: 1 };

  /** Test browsers draw on the processor: skip the smoothing there (add ?full to the address for final pictures). */
  private readonly cheap = typeof navigator !== 'undefined' && !!navigator.webdriver && !/[?&]full\b/.test(location.search);
  /** Has Safari's extension that spares it the copies (apple.ts plainLists). */ readonly firstCorner: boolean;
  /** `wanted` = the player's setting: 'auto' starts where it ran well last time, anything else is taken by its word. */
  constructor(canvas: HTMLCanvasElement, wanted: Quality | 'auto' = 'auto') {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false /* only the finished picture goes there: 5 MB for nothing */ }));
    { const gl = r.getContext() as WebGL2RenderingContext; this.firstCorner = plainLists(gl); if (budget.phone || isApple(navigator.userAgent)) wholeLists(gl); } // before anything is made or drawn
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.shadowMap.enabled = false; r.autoClear = true; r.setClearColor(0x0c0e12, 1);
    const mk = (n: number) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, generateMipmaps: false, format: THREE.RedFormat }); /* nobody reads the colour: one byte instead of four */ t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedShortType); /* 180 m and 840 m deep: steps of 3 and 13 mm, far below the 7 and 40 cm by which midnight.ts steps off the wall. Half the memory and half the traffic of 24 bits */ t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
      const was = r.getRenderTarget(); r.setRenderTarget(t); r.clear(); /* an untouched map has no memory yet: the browser then refuses every draw that reads it (warm-up and first pictures) */
      { const gl = r.getContext() as WebGL2RenderingContext, q = r.properties.get(t.texture) as { __webglTexture?: WebGLTexture }; if (q.__webglTexture && gl.framebufferTexture2D) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.deleteTexture(q.__webglTexture); } } /* and without the colour nobody reads it is a third smaller; three.js knows no picture without one */ r.setRenderTarget(was); return t; };
    const C = chip(this.level, budget.phone, budget.light); this.mk = mk; this.shA = mk(Math.min(2048, C.near)); this.shB = mk(C.wide); this.shC = mk(C.wide); U.uShA.value = this.shA.depthTexture; U.uShB.value = this.shB.depthTexture;
    this.camA.layers.set(L_SHADOW); this.camB.layers.set(L_FAR); this.mcam.layers.set(L_MIRROR);
    this.pipe = new Post(r); this.dome = createDome(r);
    /* The sky is the last solid thing. What comes after it (smoke, light, panes) must not touch alpha: there stands how much a dot moves with the world (post.ts, blur of speed) */ const gl = r.getContext(); this.dome.onAfterRender = (_r, _s, c) => { if (c === this.camera) gl.colorMask(true, true, true, false); }; this.dome.layers.enable(L_MIRROR); this.scene.add(this.dome); this.glow = new Glow(this.scene);
    this.glow.fixed.mesh.layers.enable(L_MIRROR); this.glow.halos.mesh.layers.enable(L_MIRROR);
    for (let i = 0; i < 24; i++) this.lights.push(new Light());
    this.probe = new Probe(r, this.scene, this.dome, this.glow.halos.mesh); this.probe.around = this.around; if ((this.desk = computer(r))) this.level = 'ultra'; this.pace.top = this.desk ? 'ultra' : 'high'; if (budget.plain) this.level = this.pace.top = 'low'; else if (wanted !== 'auto') this.level = wanted; else this.remember();
    /* -1 and 1 instead of the distance itself: a broken number as an answer is a new object every time, a thousand times per picture */ r.setTransparentSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.z > b.z ? -1 : a.z < b.z ? 1 : a.id - b.id)); r.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || rank(a.material) - rank(b.material) || (a.z < b.z ? -1 : a.z > b.z ? 1 : a.id - b.id)); // cars first, the land last: what they hide is never worked out
    this.defaultLamp(); this.resize();
  }
  /** Start where it ran well last time. The very first time a phone starts one step below the best and climbs: nobody minds a picture that gets sharper. */
  private remember(): void {
    if (this.cheap || budget.plain || navigator.webdriver) return; if (!this.desk) this.scale = .8; try { /* in a frame without rights even the question for localStorage throws */ const [q, k] = (localStorage.getItem(KEPT) ?? '').split(' '), n = +k; if (['low', 'medium', 'high', 'ultra'].includes(q) && n >= .6 && n <= 1 && (q !== 'ultra' || this.desk)) { this.level = q as Quality; this.scale = n; } } catch { /* private window */ }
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
    this.castList = null; o.traverse((m) => {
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
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ, most = !budget.phone ? 1024 : budget.light < 2 ? 768 : 512, texel = Math.max(.5, Math.max(w, d) / most), W = Math.min(most, Math.ceil(w / texel)), H = Math.min(most, Math.ceil(d / texel));
    this.lampW = W; this.lampH = H; this.lampB = { minX: b.minX, minZ: b.minZ, tx: w / W, tz: d / H };
    this.lamps = lamps.map((l) => ({ ...l, h: -1 })); this.ofProp.clear(); for (const l of this.lamps) if (l.prop !== undefined) { const q = this.ofProp.get(l.prop); q ? q.push(l) : this.ofProp.set(l.prop, [l]); } this.blocks.clear(); this.widest = 0; for (const l of this.lamps) { const k = block(Math.floor(l.x / BLOCK), Math.floor(l.z / BLOCK)), q = this.blocks.get(k); q ? q.push(l) : this.blocks.set(k, [l]); this.widest = Math.max(this.widest, l.radius); } this.keenAt.x = 1e9; this.out++; const D = (this.lampData = new Uint16Array(W * H * 4)), all = [...this.blocks.keys()].sort((a, b) => a - b).flatMap((k) => this.blocks.get(k)!) /* in the order of around(), so that patch() adds up to the very same numbers */, N = 64, F = new Float32Array(W * N * 4);
    for (let z = 0; z < H; z += N) { /* a strip after the other: the whole map as big numbers would be 16 MB, for a moment */ const h = Math.min(N, H - z); F.fill(0); for (let j = 0; j < h; j++) for (let i = 0; i < W; i++) F[(j * W + i) * 4 + 3] = groundY(b.minX + (i + .5) * w / W, b.minZ + (z + j + .5) * d / H); for (const l of all) this.splat(F, l, 0, z, W, h); for (let i = 0, o = z * W * 4; i < W * h * 4; i++) D[o + i] = THREE.DataUtils.toHalfFloat(clamp(F[i], -400, 1000)); }
    this.lampTex?.dispose(); const t = (this.lampTex = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uLamp.value = t; U.uLampRect.value.set(b.minX, b.minZ, 1 / w, 1 / d);
    this.glow.clearFixed(); for (const l of this.lamps) if (l.halo) l.h = this.glow.addFixed(l.x, l.y, l.z, l.color, l.halo, .55 + l.intensity * .5, l.mode, l.phase ?? Math.abs(Math.sin(l.x * 12.9 + l.z * 78.2)));
  }
  /** How much sky every place sees (world/openness.ts). */
  setSky(o?: Openness): void { if (!o) return; const t = new THREE.DataTexture(o.data, o.w, o.h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.onUpdate = () => { t.onUpdate = null; (t.image as { data: unknown }).data = null; }; /* on the chip now */ t.needsUpdate = true; U.uOpen.value = t; U.uOpenRect.value.set(o.minX, o.minZ, 1 / o.sizeX, 1 / o.sizeZ); }
  private cc = new THREE.Color(); private bit = new Float32Array(0);
  /** Lamps by squares of BLOCK metres: the island has 6,700 of them, and nobody should walk through all to find the seven nearest. */ private blocks = new Map<number, (LampDef & { h: number; off?: boolean })[]>(); private widest = 0; private found: (LampDef & { h: number; off?: boolean })[] = [];
  /** All lamps within r metres, and some more: whole squares. The list is used again by the next call. */
  private around = (c: { x: number; z: number }, r: number): (LampDef & { h: number; off?: boolean })[] => { const F = this.found; let n = 0; const x0 = Math.floor((c.x - r) / BLOCK), x1 = Math.floor((c.x + r) / BLOCK), z0 = Math.floor((c.z - r) / BLOCK), z1 = Math.floor((c.z + r) / BLOCK); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const q = this.blocks.get(block(i, j)); if (q) for (let k = 0; k < q.length; k++) F[n++] = q[k]; } F.length = n; return F; }; // written over, not emptied: an emptied list grows anew every time
  /** The dots of the map this lamp reaches: first and last column, first and last row. */
  private reach(l: LampDef): [number, number, number, number] { const { minX, minZ, tx, tz } = this.lampB, r = l.radius; return [Math.max(0, Math.floor((l.x - r - minX) / tx)), Math.min(this.lampW - 1, Math.ceil((l.x + r - minX) / tx)), Math.max(0, Math.floor((l.z - r - minZ) / tz)), Math.min(this.lampH - 1, Math.ceil((l.z + r - minZ) / tz))]; }
  /** Adds the light of a lamp to F, a piece of the map that starts at column x, row z and is w by h dots. */
  private splat(F: Float32Array, l: LampDef, x: number, z: number, w: number, h: number): void {
    const { minX, minZ, tx, tz } = this.lampB, r = l.radius, [a, b, d, e] = this.reach(l), i0 = Math.max(a, x), i1 = Math.min(b, x + w - 1), j0 = Math.max(d, z), j1 = Math.min(e, z + h - 1), c = this.cc.set(l.color), k = l.intensity * (l.mode === 'blink' ? .5 : 1), [cr, cg, cb, n, near] = tint(c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = minX + (i + .5) * tx - l.x, dz = minZ + (j + .5) * tz - l.z, q = (dx * dx + dz * dz) / (r * r); if (q >= 1) continue; const a = pool(q) * k, b = near === 1 ? a : pool(q * near) * k, o = ((j - z) * w + i - x) * 4; F[o] += n * 1.04 * a + cr * b; F[o + 1] += n * a + cg * b; F[o + 2] += n * .94 * a + cb * b; }
  }
  /** Lamps that belong to a smashed prop go dark. */
  lampsOff(prop: number): void { this.switchLamps(prop, true); }
  /** One prop stands again (the replay goes backwards): its lamps alone, not all of the island. */ lampsOn(prop: number): void { this.switchLamps(prop, false); }
  /** The lamps of every prop. A negative number is lent for a moment (world/shopglass.ts) and has to be looked for. */ private ofProp = new Map<number, (LampDef & { h: number; off?: boolean })[]>();
  private switchLamps(prop: number, off: boolean): void { const L = prop < 0 ? this.lamps : this.ofProp.get(prop); if (L) for (const l of L) if (l.prop === prop && !!l.off !== off) { l.off = off; this.keenAt.x = 1e9; this.out++; this.patch(l); } }
  lampsRestore(): void { for (const l of this.lamps) if (l.off) { l.off = false; this.keenAt.x = 1e9; this.out++; this.patch(l); } }
  /** Works out the piece of the map round a lamp again, from every lamp that is on there: after any number of crashes and restarts it is exactly what it was. */
  private patch(l: LampDef & { h: number; off?: boolean }): void {
    const D = this.lampData, t = this.lampTex; if (!D || !t) return; const [i0, i1, j0, j1] = this.reach(l), W = this.lampW, w = i1 - i0 + 1, h = j1 - j0 + 1; if (w > 0 && h > 0) {
      if (this.bit.length < w * h * 4) this.bit = new Float32Array(w * h * 4); const F = this.bit; F.fill(0, 0, w * h * 4); for (const q of this.around(l, l.radius + this.widest + 9)) if (!q.off && Math.abs(q.x - l.x) < q.radius + l.radius + 9 && Math.abs(q.z - l.z) < q.radius + l.radius + 9) this.splat(F, q, i0, j0, w, h);
      for (let j = 0; j < h; j++) { const a = ((j0 + j) * W + i0) * 4; for (let i = 0; i < w; i++) for (let k = 0; k < 3; k++) D[a + i * 4 + k] = THREE.DataUtils.toHalfFloat(clamp(F[(j * w + i) * 4 + k], 0, 1000)); t.addUpdateRange(a, w * 4); }
      t.needsUpdate = true;
    }
    this.glow.fixedSize(l.h, l.off ? 0 : l.halo ?? 0);
  }
  /** Lamp light colour at a place, for tinting smoke and UI. */
  lampColor(x: number, z: number, out: THREE.Color): THREE.Color { const D = this.lampData, half = THREE.DataUtils.fromHalfFloat; if (!D) return out.setRGB(.1, .1, .15); const i = clamp(Math.floor((x - this.lampB.minX) / this.lampB.tx), 0, this.lampW - 1), j = clamp(Math.floor((z - this.lampB.minZ) / this.lampB.tz), 0, this.lampH - 1), o = (j * this.lampW + i) * 4; return out.setRGB(half(D[o]), half(D[o + 1]), half(D[o + 2])); }

  /** On low there is no depth picture, but the photographer's BLUR needs one while it is used (src/replay/replay.ts). */ keepDepth = false;
  /** What the pictures one draws into were last made for. */ private laid = '';
  resize(): void {
    const Q = this.level, high = Q === 'high' || Q === 'ultra', el = this.renderer.domElement, w = el.clientWidth || stage.w, h = el.clientHeight || stage.h, C = chip(Q, budget.phone, budget.light), cap = Math.min(C.cap, Math.sqrt(C.dots / Math.max(1, w * h)));
    const pr = Math.min((devicePixelRatio || 1) * stage.k, cap) * this.scale, laid = [w, h, pr, Q, this.keepDepth].join(); if (laid === this.laid) return; this.laid = laid; /* a phone says 'resize' for many reasons, and all of this together is 40 MB */ this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.renderer.getDrawingBufferSize(this.size);
    this.pipe.size(this.size.x, this.size.y, this.cheap ? 0 : C.samples, Q !== 'low' || this.keepDepth); /* also on low: a phone smooths edges inside its own tile memory, and without it a picture this small is all stairs */
    const q = Math.min(C.mirror, this.cheap ? .3 : 1); this.mirror?.dispose(); this.mirror = new THREE.WebGLRenderTarget(Math.max(2, Math.round(this.size.x * q)), Math.max(2, Math.round(this.size.y * q)), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    this.smA?.dispose(); this.smB?.dispose(); const so = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const, sw = Math.max(2, this.mirror.width >> 1), shh = Math.max(2, this.mirror.height >> 1); this.smA = new THREE.WebGLRenderTarget(sw, shh, so); this.smB = new THREE.WebGLRenderTarget(sw, shh, so); U.uRefl.value = this.mirror.texture; U.uReflB.value = this.smB.texture; U.uReflOn.value = Q === 'low' ? 0 : 1; this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const near = Math.min(C.near, this.cheap ? 2048 : 4096); if (this.shA.width !== near) { this.shA.depthTexture?.dispose(); this.shA.dispose(); this.shA = this.mk(near); U.uShA.value = this.shA.depthTexture; } U.uShN.value.set(near, high && !this.cheap ? 1 : 0, C.wide);
    this.sides(); U.uFine.value = Q === 'low' ? 0 : Q === 'ultra' ? 2 : 1; U.uBump.value = Q === 'low' ? 0 : this.cheap ? 24 : Q === 'ultra' ? 110 : Q === 'high' ? 75 : 30; // sharper or softer is no cut: the surroundings stay
  }
  /** Dots along one side of the surroundings. The garage has a hundred draw calls to spare: there the paint mirrors twice as sharply. */
  private sides(): void { const Q = this.level, n = chip(Q, budget.phone, budget.light).sides; if (!n) this.probe.dispose(); else this.probe.resize(this.cheap ? 64 : this.lit && Q === 'high' && !budget.light ? 256 : n); }
  /** A quality somebody has chosen: with every dot of it. What AUTO had taken away for speed comes back. */
  setQuality(q: Quality): void { if (budget.plain) q = 'low'; if (q !== this.level || this.scale !== 1) { this.level = q; this.scale = 1; this.resize(); } }
  /** AUTO, from the first picture or chosen again later: the pace decides from here on. */
  setAuto(on: boolean): void { const again = on && !this.autoScale; this.autoScale = on; if (again) { const l = this.level, s = this.scale; this.remember(); if (l !== this.level || s !== this.scale) this.resize(); } }
  /** What the picture is about: the player's car, unless the camera is somewhere else. */
  private middle(cam: THREE.Camera): THREE.Vector3 {
    if (this.focus) return MID.copy(this.focus); const s = U.uSee.value, p = cam.position; if ((s.x || s.y || s.z) && Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) < 45) return MID.set(s.x, s.y, s.z);
    MID.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(9).add(p); MID.y = Math.min(Math.max(MID.y, this.mirrorY + 1), this.mirrorY + 12); return MID;
  }
  /** The nearest street lamps throw their own sharp highlight on cars (uSLp). The weakest one of the five nearest is always at zero, so nothing jumps when another takes its place. */
  private sharpen(c: THREE.Vector3): void {
    const L = this.keen, D = this.keenD, N = KEEN + 2; // nearest first; no new arrays, this runs in every picture
    if (this.keenAt.distanceToSquared(c) > 9) { this.keenAt.copy(c); L.length = 0; const near = this.around(c, 55); for (let q = 0; q < near.length; q++) { const l = near[q]; if (l.off || !(l.halo ?? 0) || l.intensity < .75 || l.y < c.y + 3) continue; /* street lamps, no signs */ const d = far(l, c); if (d >= 55 || (L.length === N && d >= D[N - 1])) continue; let i = L.length < N ? L.length : N - 1; for (; i > 0 && D[i - 1] > d; i--) { D[i] = D[i - 1]; L[i] = L[i - 1]; } D[i] = d; L[i] = l; } }
    for (let i = 0; i < L.length; i++) D[i] = far(L[i], c); S5.set(D); let edge = 58; if (L.length >= KEEN) { for (let i = 1; i < L.length; i++) { const x = S5[i]; let j = i; for (; j > 0 && S5[j - 1] > x; j--) S5[j] = S5[j - 1]; S5[j] = x; } edge = S5[KEEN - 1]; } let n = 0;
    for (let i = 0; i < L.length; i++) { if (n >= MAX_SPARKS) break; const l = L[i], k = clamp((edge - D[i]) / Math.max(3, edge * .35), 0, 1) * Math.min(1.6, l.intensity) * U.uLampK.value * .75; if (k <= 0) continue; this.cc.set(l.color); U.uSLp.value[n].set(l.x, l.y, l.z, 1 / (62 * 62)); U.uSLc.value[n].set(this.cc.r * k, this.cc.g * k, this.cc.b * k); n++; }
    for (; n < MAX_SPARKS; n++) { U.uSLp.value[n].set(c.x, c.y + 999, c.z, 1); U.uSLc.value[n].set(0, 0, 0); }
  }

  private fit(cam: THREE.OrthographicCamera, cx: number, cy: number, cz: number, half: number, depth: number, res: number, M: THREE.Matrix4): void {
    const s = U.uSunDir.value; cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 1; cam.far = depth * 2; cam.updateProjectionMatrix();
    cam.up.set(0, 0, 1); cam.position.set(cx + s.x * depth, cy + s.y * depth, cz + s.z * depth); cam.lookAt(cx, cy, cz); cam.updateMatrixWorld(true);
    // snap to texels so shadows do not crawl
    const t = (2 * half) / res, v = T1.set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse), ox = v.x - Math.round(v.x / t) * t, oy = v.y - Math.round(v.y / t) * t; cam.translateX(ox); cam.translateY(oy); cam.updateMatrixWorld(true);
    M.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }
  private depthPass(set: readonly THREE.Mesh[], cam: THREE.OrthographicCamera, rt: THREE.WebGLRenderTarget, clear = true): void {
    const keep = KEEP, n = set.length; for (let i = 0; i < n; i++) { const m = set[i]; keep[i] = m.material as THREE.Material; m.material = (m.material as THREE.ShaderMaterial).userData.depth ?? m.material; } keep.length = n;
    this.renderer.setRenderTarget(rt); if (clear) this.renderer.clear(); this.renderer.autoClear = false; this.renderer.render(this.scene, cam); this.renderer.autoClear = true; for (let i = 0; i < n; i++) set[i].material = keep[i];
  }

  /** Garage: the shadow of the car on show, and of nothing else. */
  private showShadow(hall: Hall): void {
    const own: THREE.Mesh[] = [], c = hall.root.position, cam = this.camA, was = cam.layers.mask; for (const m of this.casters) if (m.layers.mask & HALL) own.push(m); for (const m of own) m.layers.mask |= HALL_SHADOW; cam.layers.mask = HALL_SHADOW;
    this.fit(cam, c.x, this.mirrorY, c.z, 21, 60, this.shA.width, U.uShMA.value); this.depthPass(own, cam, this.shA); cam.layers.mask = was; for (const m of own) m.layers.mask &= ~HALL_SHADOW;
  }
  private now: THREE.Mesh[] = []; private later: THREE.Mesh[] = [];
  /** Shadows of far buildings change slowly: an eighth of them per frame, so no single frame pays for all. After a jump everything at once. */
  private farShadow(at: THREE.Vector3, wait = false): void {
    const d = this.farAt.distanceToSquared(at), sun = this.farSun.dot(U.uSunDir.value), jump = d > 200 * 200 || sun < .97; /* also when the clock was set: long shadows must agree with short ones */ if (this.farStep < 0 || jump) { if (++this.farAge <= 400 && d <= 60 * 60 && sun >= .9994) return; this.farAt.copy(at); this.farSun.copy(U.uSunDir.value); this.farAge = 0; this.farStep = 0; this.farN = jump ? JUMP : 8; this.fit(this.camB, at.x, this.mirrorY, at.z, 330, 420, this.shC.width, this.farNext); if (wait && !jump) return; }
    const n = this.farN, step = this.farStep++, now = this.now, later = this.later; now.length = later.length = 0; this.lists(); const F = this.farList; for (let i = 0; i < F.length; i++) (i % n === step ? now : later).push(F[i]); for (let i = 0; i < later.length; i++) later[i].layers.disable(L_FAR); this.depthPass(now, this.camB, this.shC, step === 0); for (let i = 0; i < later.length; i++) later[i].layers.enable(L_FAR);
    if (this.farStep >= n) { this.farStep = -1; const t = this.shB; this.shB = this.shC; this.shC = t; U.uShB.value = this.shB.depthTexture; U.uShMB.value.copy(this.farNext); }
  }
  /** Behind the loading bar: build every shader program there is, also for things that are hidden until the first skid or smash. Otherwise each one stops the game for a moment when it is first drawn. */
  async warm(tell: (p: number) => void = () => {}): Promise<void> {
    if (budget.phone) { try { await this.warmInTurn(tell); } catch (e) { console.warn('warm-up skipped', e); } return; }
    const r = this.renderer, keep = r.getRenderTarget(), was: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []; try {
      r.setRenderTarget(this.pipe.scene); const a = r.compileAsync(this.scene, this.camera);
      for (const m of this.casters) { was.push([m, m.material]); m.material = (m.material as THREE.ShaderMaterial).userData.depth ?? m.material; } r.setRenderTarget(this.shA); const b = r.compileAsync(this.scene, this.camA); for (const [m, x] of was) m.material = x; was.length = 0;
      await Promise.race([Promise.all([a, b]), new Promise((ok) => setTimeout(ok, 4000))]); if (this.level !== 'low') this.probe.run(this.middle(this.camera), this.mirrorY, true, this.lamps, this.out, 0); if (!this.cheap) this.once(); // a test browser completes them on the processor, slowly, and nobody feels a hitch there
    } catch (e) { console.warn('warm-up skipped', e); } finally { for (const [m, x] of was) m.material = x; r.setRenderTarget(keep); }
  }
  /** Linked is not finished: a graphics chip completes a shader when it first draws with it, and again for every kind of picture (smoothed main picture, road mirror, shadow map). So each one draws a single triangle into each of them now. */
  private once(): void {
    const r = this.renderer, main = new THREE.Scene(), glass = new THREE.Scene(), dark = new THREE.Scene(), K = this.kinds(); for (const k of K) { main.add(k.main); if (k.glass) glass.add(k.glass); if (k.dark) dark.add(k.dark); }
    this.touch(); r.setRenderTarget(this.shA); r.render(dark, this.camera); r.setRenderTarget(this.pipe.scene); r.render(main, this.camera); r.getContext().colorMask(true, true, true, true);
    r.setRenderTarget(this.mirror); r.render(glass, this.camera); r.info.reset(); for (const k of K) k.done();
  }
  /** Shadow maps and mirrors must exist before anybody looks at them: a depth picture that was never drawn into is no shadow map yet, and the driver refuses the whole triangle. */
  private touch(): void { const r = this.renderer; for (const t of [this.shA, this.shB, this.shC, this.mirror, this.smA, this.smB]) { r.setRenderTarget(t); r.clear(); } }
  /** One of every kind of thing there is: what makes a program of its own (material, what the shape consists of, how it is repeated), as a single triangle for the picture, the road mirror and the shadow map. */
  private kinds(): { main: THREE.Object3D; glass: THREE.Object3D | null; dark: THREE.Object3D | null; done(): void }[] {
    const seen = new Set<string>(), plain = new Set<THREE.Material>(), pressed = new Set<THREE.ShaderMaterial>(), all: { main: THREE.Object3D; glass: THREE.Object3D | null; dark: THREE.Object3D | null; done(): void }[] = [];
    this.scene.traverse((q) => {
      const o = q as THREE.Mesh & Partial<THREE.InstancedMesh>, m = o.material as THREE.ShaderMaterial, g = o.geometry; if (!m || Array.isArray(m)) return; if (o.isMesh && g?.attributes?.aKeyA) { for (const x of [m, ...((m.userData.twins as THREE.ShaderMaterial[] | undefined) ?? [])]) pressed.add(x); return; } if (!g?.attributes?.position || !(o.isMesh || (q as THREE.Points).isPoints || (q as THREE.Sprite).isSprite)) return; if (o.isMesh) plain.add(m);
      const kind = `${this.casters.has(o)}${o.layers.mask & (1 << L_MIRROR)}|${m.name || m.uuid}|${JSON.stringify(m.defines ?? 0)}|${m.side}|${m.blending}|${o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0}|${Object.keys(g.attributes).map((k) => { const a = g.attributes[k]; return k + a.itemSize + (a.array?.constructor.name ?? '') + a.normalized; })}`; if (seen.has(kind) && !o.userData.early) return; /* early: big buffers that would otherwise be sent in the middle of the first crash */ seen.add(kind);
      const inst = (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry, t = inst ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) t.setAttribute(k, g.attributes[k]); t.setIndex(g.index); t.setDrawRange(0, 3); t.boundingSphere = new THREE.Sphere(); if (inst) (t as THREE.InstancedBufferGeometry).instanceCount = 1;
      const twin = (mat: THREE.Material): THREE.Object3D => { let x: THREE.Object3D; if (o.isInstancedMesh) { const i = new THREE.InstancedMesh(t, mat, 0); i.instanceMatrix = o.instanceMatrix!; i.instanceColor = o.instanceColor!; i.count = 1; i.boundingSphere = t.boundingSphere; x = i; } else x = (q as THREE.Points).isPoints ? new THREE.Points(t, mat) : (q as THREE.Sprite).isSprite ? Object.assign(new THREE.Sprite(mat as unknown as THREE.SpriteMaterial), { geometry: t }) : new THREE.Mesh(t, mat); x.frustumCulled = false; return x; };
      const d = m.userData.depth as THREE.Material | undefined; all.push({ main: twin(m), glass: o.layers.mask & (1 << L_MIRROR) ? twin(m) : null, dark: d && this.casters.has(o) ? twin(d) : null, done: () => { for (const k of Object.keys(t.attributes)) t.deleteAttribute(k); t.setIndex(null); t.dispose(); } /* the corners belong to the real things: let go of them first */ });
    });
    /* The city is pressed (press.ts) and has no 'position'. three.js would build the biggest shader of the game once more for every material that meets a pressed piece first: the streets, and the one new blocks fade in with (world.ts, `twins`), eleven seconds into the first drive. Here they meet a plain triangle first and take the program that is there already. */
    for (const m of pressed) { if (plain.has(m)) continue; const t = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) t.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n)); for (const k of ['aCol', 'aMat', 'aCol2']) t.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(12), 4, k === 'aCol')); t.boundingSphere = new THREE.Sphere(); const x = new THREE.Mesh(t, m); x.frustumCulled = false; all.push({ main: x, glass: null, dark: null, done: () => t.dispose() }); } return all;
  }
  /** The same on a phone, one program after the other: each is built, draws its triangle and is finished before the next one comes. All at once was the highest point of all the memory while loading (docs/PHONE-v0.3.1.md). */
  private async warmInTurn(tell: (p: number) => void): Promise<void> {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext, cam = this.camera, keep = r.getRenderTarget(), one = new THREE.Scene(); Squeeze.end(); this.even(); this.touch(); const K = this.kinds(), small = (t: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget => { const q = t.texture, c = new THREE.WebGLRenderTarget(8, 8, { type: q.type, format: q.format as THREE.PixelFormat, samples: t.samples, depthBuffer: true, generateMipmaps: false }); if (t.depthTexture) c.depthTexture = new THREE.DepthTexture(8, 8, t.depthTexture.type); return c; } /* what is drawn into decides a program too, but not how big it is */, S = small(this.pipe.scene), M = small(this.mirror), D = this.mk(8);
    try {
      for (const k of K) {
        const go = async (x: THREE.Object3D | null, t: THREE.WebGLRenderTarget): Promise<void> => { if (!x) return; one.add(x); try { r.setRenderTarget(t); await Promise.race([r.compileAsync(one, cam), new Promise((ok) => setTimeout(ok, 1500))]); if (this.cheap) return; r.setRenderTarget(t); const q = (x as THREE.Mesh).material as THREE.Material; if (t === S && q.transparent && q.name !== 'fx-sprites') gl.colorMask(true, true, true, false); /* what comes after the sky is drawn like that (dome.onAfterRender), and Metal builds a pipeline of its own for it */ r.render(one, cam); gl.colorMask(true, true, true, true); } finally { one.remove(x); r.setRenderTarget(keep); } };
        await go(k.dark, D); await go(k.main, S); await go(k.glass, M); if (!this.cheap) await idle(gl); k.done(); tell((K.indexOf(k) + 1) / K.length);
      }
      if (this.level !== 'low') this.probe.run(this.middle(cam), this.mirrorY, true, this.lamps, this.out, 0);
    } finally { r.info.reset(); r.setRenderTarget(keep); for (const t of [S, M, D]) { t.depthTexture?.dispose(); t.dispose(); } }
  }
  /** three.js makes a second program for repeated things without a colour of their own. White gives them one, and the program is saved (each of the big ones is some megabytes). */
  private even(): void { this.scene.traverse((q) => { const o = q as THREE.InstancedMesh; if (o.isInstancedMesh && !o.instanceColor && !Array.isArray(o.material) && o.material.name.startsWith('midnight-prop')) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * 3).fill(1), 3); }); }
  /** In slow motion, and when a full picture (a crash seen by a camera that hardly moves) is too much for a phone, the shadows near the camera, a piece of the far ones and the mirror in the wet road take turns, one of them per picture. After a cut and while driving all are made. */
  private slow = false; /** Triangles of a picture with everything in it. */ private whole = 0; private held = 0; private jobs: number[] = []; private parts = { near: 0, mirror: 0 }; private turn = 0; private beat = false; private wasAt = new THREE.Vector3(1e9, 0, 0); private wasTo = new THREE.Quaternion();
  private share(cam: THREE.Camera): boolean { const step = this.wasAt.distanceToSquared(cam.position), same = !this.pipe.cut && step < 4 && Math.abs(this.wasTo.dot(cam.quaternion)) > .9995, still = this.whole > 270e3 && step < .3 * .3; this.wasAt.copy(cam.position); this.wasTo.copy(cam.quaternion); return (this.slow || still) && same; }
  private shutter = 1; private eyeAt = new THREE.Vector3(1e9, 0, 0); private eyeV = 0;
  /** How much of the blur of speed this picture gets, 0..1. None on foot, all of it from 40 m/s. Slow motion is a fast camera with a short shutter: there things are sharp, because one wants to see them. */
  private smear(cam: THREE.Camera, dt: number): number { const d = this.eyeAt.distanceTo(cam.position); this.eyeAt.copy(cam.position); if (this.pipe.cut || d > 25) this.eyeV = 0; else if (dt > 0) this.eyeV = damp(this.eyeV, d / dt, 6, dt); const k = clamp((this.eyeV - 9) / 31, 0, 1); return k * k * (3 - 2 * k) * this.shutter * this.shutter; }
  /** In or out of the garage's own room: known before the first system draws, or its first picture would have no car in it. */
  enter(): void { if (this.hall?.update(this.indoors())) this.pipe.cut = true; }
  /** Called at the start of a frame, before other systems push sprites. */
  begin(): void { this.glow.begin(); }
  update(_dt: number, realDt: number): void {
    this.slow = _dt > 0 && _dt < realDt * .7; this.shutter = realDt > 0 ? clamp(_dt / realDt, 0, 1) : 1;
    U.uTime.value += _dt; for (const l of this.lights) if (l.alive && l.life !== Infinity) { l.life -= _dt ? (l.max <= .5 ? Math.max(_dt, realDt * .75) : _dt) /* slow motion must not hold a flash of light */ : realDt * .2; if (l.life <= 0) l.alive = false; }
  }

  render(realDt: number): void {
    const r = this.renderer, cam = this.camera, t0 = performance.now(); r.info.reset();
    cam.updateMatrixWorld(true); U.uCam.value.copy(cam.position); this.glow.flush(); this.glow.choose(cam, this.mirrorY); for (const f of this.before) f();
    const hall = this.hall, inside = !!hall && (hall.update(this.indoors()) && (this.pipe.cut = true), hall.on); if (hall) { hall.light(inside); this.probe.only = inside ? hall.root : null; cam.layers.mask = inside ? HALL : 1; this.mcam.layers.mask = inside ? HALL_MIRROR : 1 << L_MIRROR; const x = this.pipe.final.uniforms; if (inside !== this.lit) { this.lit = inside; x.uAuto.value = inside ? 0 : 1; x.uExp.value = inside ? HALL_EV : 1; this.sides(); } /* a dark room is meant to be dark: no automatic exposure */ }
    // brightest lights first
    const L = this.lights; for (const l of L) { if (!l.alive) { l.score = 0; continue; } const d = far(l.pos, cam.position); l.score = l.intensity * (l.life === Infinity ? 1 : l.life / l.max) * l.radius / (12 + d); }
    for (let i = 1; i < L.length; i++) { const x = L[i], s = x.score; let j = i; for (; j > 0 && L[j - 1].score < s; j--) L[j] = L[j - 1]; L[j] = x; } let n = 0; const cap = this.level === 'low' || budget.light === 2 ? 2 : MAX_LIGHTS;
    /* hit, wreck and fire of one crash light the same wall: close to the lens their sum is limited, or car and wall drown in white */ let spent = 0;
    for (; n < cap && L[n].score > .02; n++) { const l = L[n], d = far(l.pos, cam.position), k = flare(l.intensity * (l.life === Infinity ? 1 : l.life / l.max), spent, d); spent += k; U.uPLp.value[n].set(l.pos.x, l.pos.y, l.pos.z, l.radius); U.uPLc.value[n].set(l.color.r * k, l.color.g * k, l.color.b * k); } U.uPLn.value = n;
    U.uHeadP.value.set(this.head.pos.x, this.head.pos.y, this.head.pos.z, this.head.k); const hd = U.uHeadD.value.set(this.head.dir.x, this.head.dir.y, this.head.dir.z).normalize(); U.uHeadS.value.set(-hd.z, 0, hd.x).normalize(); for (const N of [U.uNight, U.uLit]) N.value = N.value > .999 ? 1 : N.value < .001 ? 0 : N.value; /* exactly 0 or 1, so the shaders can leave out the other half of the day */ const beam = this.head.k * U.uLit.value * U.uNightK.value; U.uHeadK.value = beam; U.uMirrorY.value = this.mirrorY;
    // shadows
    const f = T2.set(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize(); const half = this.level === 'low' ? 38 : 52, cx = cam.position.x + f.x * half * .72, cz = cam.position.z + f.z * half * .72;
    const wet = this.level !== 'low' && !this.highUp && (inside || (budget.light < 2 && U.uWet.value > .11 + .1 * U.uNight.value)), had = U.uReflOn.value > 0, share = this.share(cam), J = this.jobs; J.length = 0; J.push(0); if (wet) J.push(1); if (this.farStep >= 0) J.push(2); J.push(3); const job = share ? J[this.turn++ % J.length] : -1, mirror = wet && (job < 0 || job === 1 || !had), cut = this.pipe.cut;
    U.uMaps.value.set(U.uAlb.value && U.uAlb.value !== this.plain.alb ? 1 : 0, U.uNrm.value && U.uNrm.value !== this.plain.nrm ? 1 : 0);
    if (job <= 0 && !inside) { this.fit(this.camA, cx, this.mirrorY, cz, half, 90, this.shA.width, U.uShMA.value); this.depthPass(this.lists(), this.camA, this.shA); this.parts.near = r.info.render.triangles; } if (inside) this.showShadow(hall!); this.stats.shadowCalls = r.info.render.calls;
    this.held = job < 0 && this.farStep >= 0 && this.farN > JUMP && this.whole > 285e3 && !this.pipe.cut && this.held < 40 ? this.held + 1 : 0; // a full picture: the far ones can wait half a second
    if (!inside && !this.held && (job < 0 || this.farStep < 0 || job === 2)) this.farShadow(cam.position, share || this.whole > 285e3);
    const t1 = r.info.render.triangles; this.stats.shadowTris = t1;
    // the surroundings: one side of six, all of them after a cut
    const mid = this.middle(cam); this.sharpen(mid); this.stats.probeCalls = this.level !== 'low' && (cut || (job < 0 ? (!this.cheap && this.level !== 'medium') || (this.beat = !this.beat) : job === 3)) ? this.probe.run(mid, this.mirrorY, cut, this.lamps, this.out, beam) : 0; if (this.focus === null) U.uEnvP.value.set(mid.x, mid.y, mid.z, U.uEnvP.value.w); const tP = r.info.render.triangles;
    // wet road mirror
    U.uReflOn.value = wet ? 1 : 0; // a dry road by day has no mirror: that pass is free
    if (mirror) {
      const h = this.mirrorY, m = this.mcam, p = cam.position; const tgt = T1.set(0, 0, -1).applyQuaternion(cam.quaternion).add(p), up = T2.set(0, 1, 0).applyQuaternion(cam.quaternion);
      m.position.set(p.x, 2 * h - p.y, p.z); m.up.set(-up.x, up.y, -up.z); m.lookAt(tgt.x, 2 * h - tgt.y, tgt.z); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); if (cam.view?.enabled) { m.projectionMatrix.elements[9] *= -1; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); } /* a picture that is moved up (garage) is moved down in the mirror */ m.updateMatrixWorld(true);
      U.uReflM.value.multiplyMatrices(BIAS, m.projectionMatrix).multiply(m.matrixWorldInverse); slant(m, h - .02); U.uMirror.value = 1; U.uHeadK.value = 0; const c0 = r.info.render.calls; r.setRenderTarget(this.mirror); r.clear(); r.render(this.scene, m); U.uMirror.value = 0; U.uHeadK.value = beam; this.stats.mirrorCalls = r.info.render.calls - c0; this.parts.mirror = this.stats.mirrorTris = r.info.render.triangles - tP; this.pipe.runSmear(this.mirror, this.smA, this.smB);
    } else this.stats.mirrorCalls = this.stats.mirrorTris = 0;
    const t2 = r.info.render.triangles; r.setRenderTarget(this.pipe.scene); r.clear(); r.render(this.scene, cam); r.getContext().colorMask(true, true, true, true); this.forget(); this.whole = r.info.render.triangles - t2 + this.parts.near + (wet ? this.parts.mirror : 0); const want = clamp((this.whole - 220e3) / 35e3, 0, 2.4); /* over 1: beyond 255k, in a tight pack downtown in the rain */ this.load += (want - this.load) * (want > this.load ? .2 : .1);
    const q = this.pipe.final.uniforms, P = this.post; q.uBoost.value = P.boost; q.uHit.value = P.hit; q.uFlashK.value = P.flash; q.uFade.value = P.fade; q.uWreck.value = P.wreck; q.uDesat.value = P.desat; q.uTime.value = U.uTime.value; q.uBloom.value = (inside ? .04 : .10) * this.glowK; q.uDay.value = this.pipe.bright.uniforms.uDay.value = 1 - U.uNight.value; q.uShadeK.value = this.level === 'low' || this.cheap ? 0 : .85; q.uEdge.value = this.level === 'low' || this.cheap ? 0 : this.level === 'medium' ? 1 : 2; U.uGlowK.value = this.glowK;
    this.pipe.run(P.boost * .22, 1 - P.boost * .012, { cam, dt: realDt, motion: this.motion * this.smear(cam, realDt) });
    this.stats.drawCalls = r.info.render.calls; this.stats.triangles = r.info.render.triangles;
    const now = performance.now(), ms = this.lastT ? now - this.lastT : 16; this.lastT = now; this.stats.frameMs = damp(this.stats.frameMs, Math.min(ms, 200), 3, Math.min(realDt, .1)); this.stats.fps = 1000 / this.stats.frameMs; void t0;
    if (this.autoScale) this.adapt(ms);
  }
  /** The four-fold picture has been melted down into the real one: tell the chip that it need not be kept. three.js does this on one browser only. Safari on Metal has written it to memory by then all the same: only a picture without smoothing (light 2) spares that. */
  private forget(): void {
    const t = this.pipe.scene, p = this.renderer.properties.get(t) as { __webglMultisampledFramebuffer?: WebGLFramebuffer }, gl = this.renderer.getContext() as WebGL2RenderingContext; if (!t.samples || !p.__webglMultisampledFramebuffer || !gl.invalidateFramebuffer) return;
    const S = this.renderer.state as unknown as { bindFramebuffer(k: number, f: WebGLFramebuffer | null): void }; S.bindFramebuffer(gl.READ_FRAMEBUFFER, p.__webglMultisampledFramebuffer); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  /** Quietly trade pixels for smoothness, and take them back when there is room (pace.ts). */
  private adapt(ms: number): void {
    const p = this.pace; p.quality = this.level; p.scale = this.scale; const before = p.held, changed = p.step(ms); if (before < 60 && p.held >= 60) try { localStorage.setItem(KEPT, `${p.quality} ${p.scale.toFixed(2)}`); } catch { /* private window */ } if (!changed) return; this.level = p.quality; this.scale = p.scale; this.resize();
  }
}
/** Lays the near end of the mirror's view along the road, so that nothing below it gets into the picture (Lengyel, oblique near plane). The shaders need not throw such dots away one by one, and things under the road are not even sent. */
const FLAT = new THREE.Plane(), CORNER = new THREE.Vector4();
function slant(c: THREE.PerspectiveCamera, y: number): void {
  if (c.position.y > y - .05) return; /* the lens is below the road: no such view exists */ FLAT.normal.set(0, 1, 0); FLAT.constant = -y; FLAT.applyMatrix4(c.matrixWorldInverse); const P = c.projectionMatrix.elements, n = FLAT.normal, d = FLAT.constant; CORNER.set((Math.sign(n.x) + P[8]) / P[0], (Math.sign(n.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); const k = 2 / (n.x * CORNER.x + n.y * CORNER.y + n.z * CORNER.z + d * CORNER.w);
  P[2] = n.x * k; P[6] = n.y * k; P[10] = n.z * k + 1; P[14] = d * k;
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
