/**
 * Rain in ONE draw call and no work per drop on the processor. Each drop lives in a box that travels with the camera but
 * stands still in the world, so you drive THROUGH it: at speed the drops stretch toward you.
 * Drops are nearly invisible in the dark and light up under lamps, in headlights and next to explosions. A share of them are
 * the little splashes on the road.
 */
import * as THREE from 'three';
import { GLSL_BASE, LIT } from './shared';

const VERT = /* glsl */`
  attribute vec4 iR; attribute vec2 iK; /* order 0..1, kind: 0 near drop, 1 far drop, 2 splash */ uniform vec3 uOff, uRel, uFwd; uniform vec4 uCar; uniform float uAmt, uPx; varying vec2 vQ; varying vec4 vC; flat varying float vK;
  ${GLSL_BASE}
  float h1(float x){ return fract(sin(x*91.345)*47453.5453); }
  void main(){
    vec2 q=position.xy*2.; vQ=q; vK=iK.y; vec4 off=vec4(2.,2.,2.,1.); gl_Position=off; vC=vec4(0.); if(iK.x>uAmt) return; vec3 w, dir;
    if(iK.y<1.5){
      bool far=iK.y>.5; vec3 box=far?vec3(32.,13.,32.):vec3(14.,8.,14.); vec3 c=cameraPosition+uFwd*box.x*.36; vec3 p=mod(iR.xyz*box+uOff-c,box)-box*.5; w=c+p;
      float sp=length(uRel); vec3 ax=uRel/max(sp,.01); float len=clamp(sp*(far?.020:.0135),.12,far?.85:.42)*(.6+.8*iR.w); /* what the drop travels while the shutter is open */ vec3 tv=cameraPosition-w; float d=length(tv); tv/=d; vec3 sd=cross(ax,tv); float sl=length(sd); sd/=max(sl,.02);
      float real=.0024+.0024*iR.x, wd=max(real,d*uPx*.70); vec3 dd; vec3 L=lightAt(w,dd); float fade=smoothstep(.5,far?9.:2.2,d)*smoothstep(box.x*.52,box.x*.36,d)*mix(.35,1.,smoothstep(.02,.3,sl))*mix(1.,far?.75:.5,smoothstep(22.,48.,sp)); /* at speed rain is a grey haze, not needles; and no thread is drawn across the car you drive */ if(uCar.w>0.){ vec3 tc=uCar.xyz-cameraPosition; float cd=max(length(tc),.1), al=dot(-tv*d,tc/cd); fade*=1.-.85*min(uCar.w,1.)*step(0.,al)*smoothstep(cd+1.5,cd,al)*smoothstep(2.1,1.2,length(-tv*d-tc/cd*al)*cd/max(al,.6)); }
      vec4 hz=hazeAt(w); vec3 col=(uAmbUp*.55+uSkyHor*.6)+L*1.25; /* a drop is a small lens: against the light it shines, otherwise it is a faint grey thread */ vec3 to=normalize(w-cameraPosition), toward=normalize(dd+vec3(0.,1e-3,0.)); float back=pow(max(dot(to,toward),0.),3.); float k=(far?.80:.74)*fade*clamp(real/wd*1.8+.26,0.,1.); vC=vec4(mix(col*(.55+1.9*back),hz.rgb,hz.a*.5)*k,k*.30); vec3 e=w+ax*len*.5*q.y+sd*wd*q.x; gl_Position=projectionMatrix*viewMatrix*vec4(e,1.);
    } else {
      float t=uTime*(2.1+iR.w)+iR.z*7., cy=floor(t), ph=fract(t); vec2 a=vec2(h1(iR.x*37.+cy*1.7),h1(iR.y*53.+cy*2.3))*44.; vec2 c=cameraPosition.xz+uFwd.xz*15.; vec2 xz=mod(a-c,44.)-22.+c; float g=lampAt(xz).a; float s=.016+.040*ph*(.5+iR.w); w=vec3(xz.x,g+.01,xz.y);
      vec3 L=lightAt(w+vec3(0.,.2,0.),dir); float d=distance(cameraPosition,w); vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); float hh=(.022+.040*iR.w)*4.*ph*(1.-ph)+.004; s=max(s,d*uPx*1.2); hh=max(hh,d*uPx*.9);
      float k=(1.-ph)*.70*smoothstep(1.,3.,d)*smoothstep(24.,12.,d); vC=vec4((uAmbUp*.5+uSkyHor*.4+L*1.1)*k,0.); vec3 e=w+rt*q.x*s+vec3(0.,(q.y*.5+.5)*hh*2.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(e,1.);
    }
  }`;
const FRAG = /* glsl */`precision highp float; varying vec2 vQ; varying vec4 vC; flat varying float vK;
  void main(){ float a; if(vK<1.5){ float x=1.-abs(vQ.x); a=x*smoothstep(1.,.6,abs(vQ.y)); } else { float y=vQ.y*.5+.5, x=vQ.x; /* a tiny burst of spray that opens upwards, three beads torn off its edge */ a=smoothstep(1.,.1,abs(x)/(.30+.60*y))*pow(1.-y,1.7)*.95+.7*smoothstep(.13,0.,length(vec2(x-.56,(y-.70)*.8)))+.6*smoothstep(.10,0.,length(vec2(x+.62,(y-.52)*.8)))+.6*smoothstep(.09,0.,length(vec2(x+.12,(y-.84)*.8))); } if(a<.01) discard; gl_FragColor=vC*a; }`;

export class Rain {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private off = new THREE.Vector3(); private rel = new THREE.Vector3(0, -12, 0); private fwd = new THREE.Vector3(); private amt = { value: 0 }; private px = { value: .002 }; private last = new THREE.Vector3(); private cv = new THREE.Vector3(); private first = true;
  /** 0..1 how open the sky is above the camera (0 = under a roof). */
  open = 1;
  constructor(readonly cap: number, /** The player's car, see sprites.ts. */ car = { value: new THREE.Vector4(0, 0, 0, 0) }) {
    const g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const R = new Float32Array(cap * 4), K = new Float32Array(cap * 2); for (let i = 0; i < cap; i++) { for (let k = 0; k < 4; k++) R[i * 4 + k] = Math.random(); K[i * 2] = (i + .5) / cap; K[i * 2 + 1] = i % 5 === 4 ? 2 : i % 5 === 1 ? 0 : 1; }
    g.setAttribute('iR', new THREE.InstancedBufferAttribute(R, 4)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(K, 2)); g.instanceCount = cap;
    const m = new THREE.ShaderMaterial({ name: 'fx-rain', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...LIT, uCar: car, uOff: { value: this.off }, uRel: { value: this.rel }, uFwd: { value: this.fwd }, uAmt: this.amt, uPx: this.px }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 14; this.mesh.visible = false; this.mesh.name = 'fx-rain';
  }
  /** amount 0..1; wx, wz wind m/s. dt is game time so slow motion hangs the drops in the air. */
  update(dt: number, cam: THREE.PerspectiveCamera, amount: number, wx: number, wz: number, pixelH: number, frac: number): void {
    const e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14]; if (dt > 0) { const dx = x - this.last.x, dy = y - this.last.y, dz = z - this.last.z; if (!this.first && dx * dx + dy * dy + dz * dz < 25) { const k = 1 - Math.exp(-dt * 12); this.cv.x += (dx / dt - this.cv.x) * k; this.cv.y += (dy / dt - this.cv.y) * k; this.cv.z += (dz / dt - this.cv.z) * k; } else this.cv.set(0, 0, 0); this.first = false; this.last.set(x, y, z); }
    const a = amount * this.open; this.amt.value = Math.pow(a, .8) * frac; this.g.instanceCount = Math.min(this.cap, Math.ceil(this.cap * this.amt.value)); this.mesh.visible = a > .015; if (!this.mesh.visible) return;
    const vy = -13 - amount * 5; this.off.x = (this.off.x + wx * dt) % 1408; this.off.y = (this.off.y + vy * dt) % 1408; this.off.z = (this.off.z + wz * dt) % 1408; this.rel.set(wx - this.cv.x, vy - this.cv.y * .5, wz - this.cv.z); this.fwd.set(-e[8], 0, -e[10]).normalize(); this.px.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, pixelH);
  }
}
