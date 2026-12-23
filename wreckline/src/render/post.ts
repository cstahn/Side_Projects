/** HDR scene -> bloom with light trails -> graded picture. Four small passes plus the final one. */
import * as THREE from 'three';

const V = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const BRIGHT = /* glsl */`varying vec2 vUv; uniform sampler2D tA, tPrev; uniform vec2 uPx; uniform float uTrail, uZoom, uDay;
  /* by day a sunlit wall is as bright as a lamp at night: only the sun, its glints and fire may glow */
  vec3 b(vec2 u){ vec3 c=min(texture2D(tA,u).rgb,vec3(24.)); float l=max(c.r,max(c.g,c.b)); return c*smoothstep(1.25+uDay*1.15,3.6+uDay*2.4,l); }
  void main(){ vec3 c=(b(vUv+uPx*vec2(-1.,-1.))+b(vUv+uPx*vec2(1.,-1.))+b(vUv+uPx*vec2(-1.,1.))+b(vUv+uPx*vec2(1.,1.)))*.25;
    vec2 q=(vUv-vec2(.5,.47))*uZoom+vec2(.5,.47); vec3 p=texture2D(tPrev,q).rgb; gl_FragColor=vec4(max(c,p*uTrail),1.); }`;
const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx;
  void main(){ vec3 c=texture2D(tA,vUv).rgb*4.; c+=texture2D(tA,vUv+uPx).rgb+texture2D(tA,vUv-uPx).rgb+texture2D(tA,vUv+vec2(uPx.x,-uPx.y)).rgb+texture2D(tA,vUv+vec2(-uPx.x,uPx.y)).rgb; gl_FragColor=vec4(c*.125,1.); }`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tA, tB; uniform vec2 uPx; uniform float uK;
  void main(){ vec3 c=(texture2D(tA,vUv+uPx*vec2(-1.,0.)).rgb+texture2D(tA,vUv+uPx*vec2(1.,0.)).rgb+texture2D(tA,vUv+uPx*vec2(0.,-1.)).rgb+texture2D(tA,vUv+uPx*vec2(0.,1.)).rgb)*.125;
    c+=(texture2D(tA,vUv+uPx*.5).rgb+texture2D(tA,vUv-uPx*.5).rgb+texture2D(tA,vUv+uPx*vec2(.5,-.5)).rgb+texture2D(tA,vUv+uPx*vec2(-.5,.5)).rgb)*.125; gl_FragColor=vec4(texture2D(tB,vUv).rgb+c*uK,1.); }`;
const SMEAR = /* glsl */`varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uLen;
  void main(){ vec3 c=vec3(0.); float s=0.; for(int i=-6;i<=6;i++){ float t=float(i)/6., w=exp(-t*t*2.4); vec3 q=texture2D(tA,vUv+vec2(uPx.x*(mod(float(i)+6.,2.)-.5),t*uLen)).rgb; float l=max(q.r,max(q.g,q.b)); q*=1./(1.+l*.06); c+=q*w; s+=w; } gl_FragColor=vec4(c/s,1.); }`;
const FINAL = /* glsl */`varying vec2 vUv; uniform sampler2D tA, tBloom; uniform float uBoost, uHit, uFlashK, uFade, uWreck, uDesat, uTime, uBloom, uAspect, uGrain, uDay; uniform vec3 uLift, uGain; uniform vec2 uPx;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  vec3 tone(vec3 x){ x*=.92; vec3 a=x*(2.51*x+.03), b=x*(2.43*x+.59)+.14; return clamp(a/b,0.,1.); }
  void main(){
    vec2 c=vec2(.5,.46), d=vUv-c; float r=length(d*vec2(uAspect*.62,1.)); vec3 col;
    float blur=(uBoost*.040+uHit*.05)*smoothstep(.34,1.0,r);
    if(blur>.0008){ col=vec3(0.); float n=h(gl_FragCoord.xy+fract(uTime)); for(int i=0;i<7;i++){ float t=(float(i)+n)/7.; col+=texture2D(tA,vUv-d*blur*t).rgb; } col/=7.; } else col=texture2D(tA,vUv).rgb;
    float ca=(.0010+uHit*.010+uBoost*.0022)*r; col.r=mix(col.r,texture2D(tA,vUv-d*ca*2.).r,.7); col.b=mix(col.b,texture2D(tA,vUv+d*ca*2.).b,.7);
    /* bloom rolls off when the whole frame is hot, so crashes near bright walls keep their shape */
    vec3 bl=texture2D(tBloom,vUv).rgb; float bm=max(bl.r,max(bl.g,bl.b)); bl/=1.+bm*.55; col/=1.+max(0.,max(col.r,max(col.g,col.b))-1.2)*.16; col+=bl*uBloom*1.15;
    col=tone(col*1.04);
    /* grade: teal-violet shadows, warm lights, a little crunchy contrast */
    float l=dot(col,vec3(.299,.587,.114)); col=mix(vec3(l),col,1.18-uDesat*.95); col=col+uLift*(1.-l)*(1.-l)*.9; col*=mix(vec3(1.),uGain,smoothstep(.25,.9,l)); col=mix(col,col*col*(3.-2.*col),.42);
    col*=1.-smoothstep(.45,1.25,r)*(.42-.24*uDay+.25*uWreck);
    if(uFlashK>.001){ float ray=h(vec2(floor(atan(d.y,d.x)*26.),floor(uTime*24.))); float k=step(.66,ray)*smoothstep(.40,1.05,r); /* the crash itself stays readable: hard contrast in the middle, streaks only at the rim */ vec3 two=smoothstep(vec3(.0),vec3(.70,.72,.78),col*1.15); two=mix(two,two*.4+vec3(.72,.12,.42),k*.75); col=mix(col,two,uFlashK*.85); }
    col*=1.-uFade; col=pow(max(col,0.),vec3(1./2.2)); col+=(h(gl_FragCoord.xy*.71+fract(uTime*7.))-.5)*uGrain;
    gl_FragColor=vec4(col,1.);
  }`;

export class Post {
  scene!: THREE.WebGLRenderTarget; private trail: THREE.WebGLRenderTarget[] = []; private mips: THREE.WebGLRenderTarget[] = []; private ups: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private tri: THREE.Mesh; private sc = new THREE.Scene(); private flip = 0;
  private mk = (f: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
  bright = this.mk(BRIGHT, { tA: { value: null }, tPrev: { value: null }, uPx: { value: new THREE.Vector2() }, uTrail: { value: 0 }, uZoom: { value: 1 }, uDay: { value: 0 } });
  down = this.mk(DOWN, { tA: { value: null }, uPx: { value: new THREE.Vector2() } });
  up = this.mk(UP, { tA: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } });
  final = this.mk(FINAL, { tA: { value: null }, tBloom: { value: null }, uBoost: { value: 0 }, uHit: { value: 0 }, uFlashK: { value: 0 }, uFade: { value: 0 }, uWreck: { value: 0 }, uDesat: { value: 0 }, uTime: { value: 0 }, uBloom: { value: .26 }, uAspect: { value: 2 }, uGrain: { value: .022 }, uDay: { value: 0 }, uPx: { value: new THREE.Vector2() }, uLift: { value: new THREE.Vector3(.004, .005, .022) }, uGain: { value: new THREE.Vector3(1.05, 1.0, .93) } });
  smear = this.mk(SMEAR, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uLen: { value: .085 } });
  /** Vertical blur that turns a mirror image into wet tarmac. */
  runSmear(src: THREE.WebGLRenderTarget, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget): void { const u = this.smear.uniforms; u.tA.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uLen.value = .035; this.pass(this.smear, a); u.tA.value = a.texture; u.uLen.value = .10; this.pass(this.smear, b); }
  levels = 5;
  /** Set after a camera cut so old light trails do not smear into the new view. */
  cut = true;
  constructor(private r: THREE.WebGLRenderer) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g, this.final); this.tri.frustumCulled = false; this.sc.add(this.tri);
  }
  size(w: number, h: number, samples: number): void {
    this.dispose(); const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(w, h, { ...o, samples, depthBuffer: true });
    let a = Math.max(2, w >> 2), b = Math.max(2, h >> 2); this.trail = [0, 1].map(() => new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    this.mips = []; this.ups = []; for (let i = 0; i < this.levels; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); this.ups.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    this.final.uniforms.uAspect.value = w / h;
  }
  dispose(): void { this.scene?.dispose(); [...this.trail, ...this.mips, ...this.ups].forEach((t) => t.dispose()); }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  run(trail: number, zoom: number): void {
    const cur = this.trail[this.flip], prev = this.trail[1 - this.flip]; this.flip = 1 - this.flip; const u = this.bright.uniforms;
    u.tA.value = this.scene.texture; u.tPrev.value = prev.texture; u.uPx.value.set(1 / this.scene.width, 1 / this.scene.height); u.uTrail.value = this.cut ? 0 : trail; this.cut = false; u.uZoom.value = zoom; this.pass(this.bright, cur);
    let src = cur; for (const m of this.mips) { this.down.uniforms.tA.value = src.texture; this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.down, m); src = m; }
    let acc = this.mips[this.levels - 1];
    for (let i = this.levels - 2; i >= 0; i--) { const q = this.up.uniforms; q.tA.value = acc.texture; q.tB.value = this.mips[i].texture; q.uPx.value.set(1 / acc.width, 1 / acc.height); q.uK.value = .85; this.pass(this.up, this.ups[i]); acc = this.ups[i]; }
    const f = this.final.uniforms; f.tA.value = this.scene.texture; f.tBloom.value = acc.texture; this.pass(this.final, null);
  }
}
