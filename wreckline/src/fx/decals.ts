/**
 * Marks on the road in ONE draw call: tyre marks (a ring of ribbon pieces), shock rings, scorch marks, wet splashes.
 * Everything ages in the shader, so a mark costs the processor nothing after it is laid down.
 */
import * as THREE from 'three';
import { GLSL_BASE, LIT } from './shared';
import { puffTexture } from './atlas';
import { U } from '../render/midnight';

export const D = { SKID: 0, RING: 1, SCORCH: 2, RIPPLE: 3, DUSTRING: 4 } as const;
const VERT = /* glsl */`
  attribute vec4 iA; /* end 0, birth */ attribute vec4 iB; /* end 1, life */ attribute vec4 iS; /* half widths x z at both ends, or corner heights */ attribute vec4 iC; /* colour, kind */ attribute vec2 iK; /* strength, seed */ /* a ring is widest when nobody sees it any more: the end of its life is left out */
  varying vec2 vQ, vW; varying vec3 vC; varying float vT; varying vec4 vHz; varying vec3 vL; flat varying int vK; flat varying float vS; varying float vA;
  ${GLSL_BASE}
  void main(){
    vec2 q=position.xy*2.; vQ=q; vK=int(iC.w+.5); vC=iC.rgb; vS=iK.y; float age=(uTime-iA.w)/max(iB.w,.001); vT=age; vec3 w; vA=iK.x;
    if(vK==${D.SKID}){ float e=q.y*.5+.5; w=mix(iA.xyz,iB.xyz,e); w.xz+=mix(iS.xy,iS.zw,e)*q.x; w.y+=.018; }
    else { float r=iB.x; if(vK==${D.RING}||vK==${D.DUSTRING}) r*=1.-pow(1.-clamp(age,0.,1.),2.4); else if(vK==${D.RIPPLE}) r*=.25+.75*sqrt(clamp(age,0.,1.)); w=iA.xyz+vec3(q.x*r,0.,q.y*r); float u=r/max(iB.x,.01); vec4 h=iS; w.y=iA.y+mix(mix(h.x,h.y,q.x*.5+.5),mix(h.z,h.w,q.x*.5+.5),q.y*.5+.5)*u+.03; }
    vHz=hazeAt(w); vW=w.xz; vec3 d; vL=lightAt(w+vec3(0.,.3,0.),d)+uAmbUp; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(age>=(vK==${D.RING}?.84:vK==${D.DUSTRING}?.68:1.)||age<0.||iK.x<=0.) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; uniform sampler2D tPuff; varying vec2 vQ, vW; varying vec3 vC; varying float vT; varying vec4 vHz; varying vec3 vL; flat varying int vK; flat varying float vS; varying float vA;
  void main(){
    float r=length(vQ), a=0.; vec3 c=vec3(0.); float left=1.-vT;
    if(vK==${D.SKID}){ /* rubber rubbed into the stones: soft at its sides, a little denser under the shoulders of the tyre, with the lines of the tread and bare spots. The spots belong to the road, so the pieces of a mark join without a seam */
      float x=abs(vQ.x), rib=texture2D(tPuff,vec2(vQ.x*.13+.31,.62)).b, spot=texture2D(tPuff,vW*.31).b, grit=texture2D(tPuff,vW*1.9).b; a=smoothstep(1.,.62,x)*(.74+.34*smoothstep(.15,.7,x))*(.62+.55*rib)*smoothstep(-.25,.75,spot*.55+grit*.45+vA*.35)*vA*min(1.,left*2.2); a=min(a*.80,.74)*(1.-vHz.a); c=vec3(.0065,.0062,.006)*a; }
    else if(vK==${D.RING}){ if(r>1.) discard; float n=texture2D(tPuff,vec2(atan(vQ.y,vQ.x)*.32+vS,.2+vT*.15)).b; float e=smoothstep(.55,.93,r)*smoothstep(1.,.93,r); c=vC*(e*e*(.30+.9*n)*.75)*left*left*vA*(1.-vHz.a); /* a soft sweep of light, no drawn line */ }
    else if(vK==${D.DUSTRING}){ if(r>1.) discard; float n=texture2D(tPuff,vQ*.23+vS).b; float n2=texture2D(tPuff,vQ*.61-vS*3.).b; a=smoothstep(.30,.86,r)*smoothstep(1.,.78,r)*smoothstep(.20,.95,n*.65+n2*.45)*left*left*vA*.62*smoothstep(4.,13.,distance(vW,cameraPosition.xz)); /* driven over, it would be a brown hill before the lens */ float m=max(vL.r,max(vL.g,vL.b)); vec3 l=vL*min(1.,1.5/max(m,.01)); c=vC*mix(vec3(dot(l,vec3(.3,.55,.15))),l,.55)*a*.62; /* turned down as a whole: cut off colour by colour, firelight on dust went yellow-green */ }
    else if(vK==${D.SCORCH}){ if(r>1.) discard; float n=texture2D(tPuff,vQ*.21+vS).b, m=texture2D(tPuff,vQ*.47-vS).b; float ang=atan(vQ.y,vQ.x), ray=texture2D(tPuff,vec2(ang*.318+vS,r*.13)).b; /* soot thrown outwards */ float e=smoothstep(1.,.22,r+(n-.5)*.8+(ray-.5)*.45*r); a=e*(.62+.3*m)*vA*min(1.,left*3.)*(1.-vHz.a); c=vec3(.0075,.0068,.0062)*a; float hot=max(0.,1.-vT*vC.r); c+=vec3(1.7,.36,.04)*pow(m,7.)*e*e*e*2.2*hot*vA; /* embers in the middle, not a lake of lava, and only for a second (vC.r = its life) */ }
    else { if(r>1.) discard; float w=.5+.5*cos((r-vT*.35)*30.), e=pow(w,5.)*smoothstep(1.,.82,r)*smoothstep(.0,.35,r); c=(vL*.26+vec3(.012,.013,.016))*e*left*left*vA; /* three fine waves that run out */ }
    if(a<.002&&max(c.r,max(c.g,c.b))<.002) discard; gl_FragColor=vec4(c,a);
  }`;

export class Decals {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute[] = []; private skid = 0; private fx = 0; /** Burnt places have room of their own (the first of the round marks), so that rings and ripples never wipe them away. */ private soot = 0; private lo = 1e9; private hi = -1; private until = -1;
  constructor(readonly skids: number, readonly marks: number, private ground: (x: number, z: number) => number, readonly burns = 0) {
    const n = skids + marks, g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, s] of [['iA', 4], ['iB', 4], ['iS', 4], ['iC', 4], ['iK', 2]] as const) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.a.push(b); }
    g.instanceCount = n; this.clear();
    const m = new THREE.ShaderMaterial({ name: 'fx-decals', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...LIT, tPuff: { value: puffTexture() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; this.mesh.name = 'fx-decals';
  }
  private put(i: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, life: number, s0: number, s1: number, s2: number, s3: number, r: number, g: number, b: number, kind: number, k: number): void {
    const [A, B, S, C, K] = this.a, o = i * 4; let q = A.array as Float32Array; q[o] = x0; q[o + 1] = y0; q[o + 2] = z0; q[o + 3] = U.uTime.value; q = B.array as Float32Array; q[o] = x1; q[o + 1] = y1; q[o + 2] = z1; q[o + 3] = life; q = S.array as Float32Array; q[o] = s0; q[o + 1] = s1; q[o + 2] = s2; q[o + 3] = s3; q = C.array as Float32Array; q[o] = r; q[o + 1] = g; q[o + 2] = b; q[o + 3] = kind; q = K.array as Float32Array; q[i * 2] = k; q[i * 2 + 1] = Math.random();
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; this.mesh.visible = true; this.until = Math.max(this.until, U.uTime.value + life);
  }
  /** One piece of tyre mark between two wheel positions, with the half-width vectors at both ends. */
  tyre(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ax: number, az: number, bx: number, bz: number, k: number): void { this.put(this.skid, x0, y0, z0, x1, y1, z1, 26, ax, az, bx, bz, 0, 0, 0, D.SKID, k); this.skid = (this.skid + 1) % this.skids; }
  /** Round mark lying on the ground (it follows the slope under its four corners). */
  mark(kind: number, x: number, y: number, z: number, radius: number, life: number, r: number, g: number, b: number, k: number): void {
    const burn = kind === D.SCORCH && this.burns > 0; if (kind === D.SCORCH) { this.burnt(x, z, radius); r = life; }
    const G = this.ground, c = (v: number): number => Math.max(-radius * .3, Math.min(radius * .3, v - y)); this.put(this.skids + (burn ? this.soot : this.burns + this.fx), x, y, z, radius, 0, 0, life, c(G(x - radius, z - radius)), c(G(x + radius, z - radius)), c(G(x - radius, z + radius)), c(G(x + radius, z + radius)), r, g, b, kind, k); if (burn) this.soot = (this.soot + 1) % this.burns; else this.fx = (this.fx + 1) % (this.marks - this.burns);
  }
  /** The same place burns again: a mark that lies wholly under the new one is taken away. At a petrol station six of them lay on each other, and each was paid for. */
  private burnt(x: number, z: number, radius: number): void {
    const A = this.a[0].array as Float32Array, B = this.a[1].array as Float32Array, C = this.a[3].array as Float32Array, K = this.a[4].array as Float32Array; for (let i = this.skids; i < this.skids + this.marks; i++) { const o = i * 4; if (K[i * 2] <= 0 || C[o + 3] !== D.SCORCH || Math.hypot(A[o] - x, A[o + 2] - z) + B[o] * .75 > radius) continue; K[i * 2] = 0; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
  }
  clear(): void { (this.a[4].array as Float32Array).fill(0); (this.a[0].array as Float32Array).fill(-1e6); this.lo = 0; this.hi = this.skids + this.marks - 1; this.skid = this.fx = this.soot = 0; this.until = -1; if (this.mesh) this.mesh.visible = false; }
  /** three empties the ranges itself after the upload. Do not do it here: while the mesh is hidden nothing is uploaded yet,
   *  and a forgotten range would bring old marks back after a restart. */
  flush(): void { if (U.uTime.value > this.until) this.mesh.visible = false; if (this.hi < this.lo) return; for (const b of this.a) { if (b.updateRanges.length > 12) { b.clearUpdateRanges(); b.addUpdateRange(0, b.array.length); } else b.addUpdateRange(this.lo * b.itemSize, (this.hi - this.lo + 1) * b.itemSize); b.needsUpdate = true; } this.lo = 1e9; this.hi = -1; }
}
