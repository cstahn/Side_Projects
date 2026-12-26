/**
 * ROAD STUDS: small glass eyes along both edges of every road (white) and down its middle (amber). They only answer your own headlights, so by day
 * and behind the car there is nothing. A row of them shows where the road goes long before the tarmac itself can be made out: over a crest, round a
 * bend, through fog. They stay below the brightness at which things start to glow.
 *
 * Each is a flat glint that lies ON the road, three times as wide as high, with a soft edge: 10 cm next to the car, about one point of the phone far away. Close to the
 * bumper, where the beam passes over them, they go out: a disc that size in front of the wheels looks like a ball in the air.
 * Where a barrier parts the two directions they only answer the traffic of their own side, like real ones: the other half stays almost dark for the cars on it.
 *
 * `posts` are the reflectors on posts and rails of hill roads and on the stakes of dirt tracks (world/eyes.ts), upright like the real lens they sit on. They catch a
 * little moonlight, so a road or a track can be found from the middle of a dark meadow.
 *
 * Taken from the lane graph when the map is ready, nothing is baked. One draw call, a few hundred quads near the camera.
 */
import * as THREE from 'three';
import type { LaneGraph } from '../world/lanes';
import { along, lengthOf } from '../world/roads';
import { U } from './midnight';

/** Metres between two studs on a straight, and in a bend, where a row seen from the side needs to be closer to look like a line. */
const STEP = 12, BEND = 6, RANGE = 330, MAX = 2048;
const VERT = /* glsl */`
  attribute vec4 iS; uniform vec4 uHeadP; uniform vec3 uHeadD; uniform float uNight, uNightK, uFogDen; varying vec2 vQ; varying vec3 vC;
  void main(){
    float post=step(19.5,iS.w), kind=iS.w-20.*post; vec4 c=viewMatrix*vec4(iS.xyz,1.); float d=-c.z; vec3 h=iS.xyz-uHeadP.xyz; float r=length(h), k=uHeadP.w*uNight*smoothstep(.30,.80,dot(h/max(r,.01),uHeadD)), way=mod(kind,10.)-1.; if(post<.5&&way>-.5&&dot(h.xz,vec2(sin(way),cos(way)))<0.) k*=.22; k=max(k,post*uNight*.20);
    k*=mix(smoothstep(13.,34.,r),smoothstep(4.,18.,r),post)*(1.-smoothstep(230.,${RANGE}.,r))*exp(-pow(d*uFogDen,1.25)*.34)*mix(.8,1.25,smoothstep(20.,120.,r))*min(1.25,.35+.65*uNightK);
    float f=d/projectionMatrix[1][1]; vec2 s=mix(vec2(max(.05,f*.0046),max(.016,f*.0021)),vec2(max(.045,f*.0028),max(.085,f*.0038)),post); /* never smaller than about one point on the phone */
    vQ=position.xy*2.; vC=(kind<4.?vec3(1.05,1.12,1.20):kind<9.5&&post>.5?vec3(1.75,.34,.22):kind<9.5?vec3(1.05,1.12,1.20):vec3(1.90,1.12,.17))*k; c.xy+=position.xy*2.*s; c.y+=s.y*(1.-post); c.xyz*=1.-min(.25,d*.01)/max(d,.1); gl_Position=(k<.02||d<1.)?vec4(2.,2.,2.,1.):projectionMatrix*c;
  }`;
const FRAG = /* glsl */`varying vec2 vQ; varying vec3 vC; void main(){ float a=1.-dot(vQ,vQ); if(a<.01) discard; gl_FragColor=vec4(vC*a*sqrt(a),1.); }`;

interface Row { x: number; z: number; r: number; pts: Float32Array /* x y z colour */ }
export class Studs {
  readonly mesh: THREE.Mesh; readonly total: number; private rows: Row[] = []; private at = new THREE.Vector3(1e9, 0, 0); private a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); private g = new THREE.InstancedBufferGeometry();
  constructor(graph: LaneGraph | null, scene: THREE.Scene, posts: readonly number[] = []) {
    let n = posts.length / 4; { const cells = new Map<string, number[]>(); for (let i = 0; i < posts.length; i += 4) { const k = `${Math.floor(posts[i] / 160)},${Math.floor(posts[i + 2] / 160)}`, l = cells.get(k) ?? []; l.push(posts[i], posts[i + 1], posts[i + 2], posts[i + 3] + 20); cells.set(k, l); } for (const [k, l] of cells) { const [a, b] = k.split(',').map(Number); this.rows.push({ x: (a + .5) * 160, z: (b + .5) * 160, r: 114, pts: new Float32Array(l) }); } }
    for (const s of graph?.segments ?? []) {
      const L = lengthOf(s.pts), hw = s.halfWidth - .8, out: number[] = [], split = s.median > .5, /* way: 1 = only for traffic along the line, -1 = against it, 0 = both */ put = (q: number, off: number, amber: 0 | 1, way: number): void => { const { p, d, b } = along(s.pts, q); out.push(p.x - d.z * off, p.y + b * off + .012, p.z + d.x * off, amber * 10 + (way ? 1 + (Math.atan2(d.x * way, d.z * way) + Math.PI * 2) % (Math.PI * 2) : 0)); }, bend = (q: number): boolean => { const a = along(s.pts, Math.max(0, q - 14)).d, c = along(s.pts, Math.min(L, q + 14)).d; return Math.abs(Math.atan2(a.x * c.z - a.z * c.x, a.x * c.x + a.z * c.z)) > .055; };
      for (let q = Math.min(STEP, L) / 2, i = 0; q < L; q += bend(q) ? BEND : STEP, i++) { put(q, -hw, 0, split ? -1 : 0); put(q, hw, 0, split ? 1 : 0); if (split) { put(q, s.divider - s.median / 2 + .12, 1, -1); put(q, s.divider + s.median / 2 - .12, 1, 1); } else if (s.lanesBack && i % 2 === 0) put(q, s.divider, 1, 0); }
      let x = 0, z = 0; const k = out.length / 4; for (let i = 0; i < k; i++) { x += out[i * 4] / k; z += out[i * 4 + 2] / k; } let r = 0; for (let i = 0; i < k; i++) r = Math.max(r, Math.hypot(out[i * 4] - x, out[i * 4 + 2] - z)); this.rows.push({ x, z, r, pts: new Float32Array(out) }); n += k;
    }
    this.total = n; const g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, 1.5, -.5, 0, -.5, 1.5, 0]), 3)); g.setIndex([0, 1, 2]); /* one triangle round each disc */ this.a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iS', this.a); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'studs', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uHeadP: U.uHeadP, uHeadD: U.uHeadD, uNight: U.uLit, uNightK: U.uNightK, uFogDen: U.uFogDen }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation }));
    this.mesh.name = 'studs'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  /** Picks the ones around the camera again after every 12 m. */
  update(cam: THREE.Camera): void {
    this.mesh.visible = U.uLit.value > .15 && this.g.instanceCount > 0; const c = cam.position; if (this.at.distanceToSquared(c) < 144) return; this.at.copy(c); const A = this.a.array as Float32Array; let n = 0;
    for (const w of this.rows) { if (Math.hypot(w.x - c.x, w.z - c.z) > w.r + RANGE) continue; const p = w.pts; for (let i = 0; i < p.length && n < MAX; i += 4) { const dx = p[i] - c.x, dz = p[i + 2] - c.z; if (dx * dx + dz * dz > RANGE * RANGE) continue; A[n * 4] = p[i]; A[n * 4 + 1] = p[i + 1]; A[n * 4 + 2] = p[i + 2]; A[n * 4 + 3] = p[i + 3]; n++; } }
    this.g.instanceCount = n; this.a.clearUpdateRanges(); this.a.addUpdateRange(0, n * 4); this.a.needsUpdate = true;
  }
}
