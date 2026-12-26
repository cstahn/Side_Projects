/**
 * The picture after it is drawn: HDR scene (smoothed, with depth) -> shade where things touch -> bloom of real lamps -> exposure -> film.
 *
 * Alpha of the scene picture = how much a dot moves with the world: 1 for streets and houses, half for other cars, 0 for the player's own (uOwn in midnight.ts).
 * Passes: contact shade 1 (half size, off on low), bloom 1 + 5 + 4, exposure 1, final 1. The final one does speed blur, tone curve and everything the game asks for (hit, wreck, flash, fade, desat).
 * Tone curve: AgX (as in Blender, and in the reference photographs of tools/blender/studio.py), with a little more contrast. Bright things run into white, colours stay what they are.
 */
import * as THREE from 'three';
import { budget } from '../core/tier';

const V = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
/** Quarter size: what is really a lamp, and (alpha) how bright the picture is, as a logarithm, for the exposure. */
const BRIGHT = /* glsl */`varying vec2 vUv; uniform sampler2D tA, tPrev; uniform vec2 uPx; uniform float uTrail, uZoom, uDay;
  vec4 b(vec2 u){ vec3 c=clamp(texture2D(tA,u).rgb,vec3(0.),vec3(26.)); float l=max(c.r,max(c.g,c.b)); /* by day a sunlit wall is as bright as a lamp at night: only the sun, its glints and fire may glow */
    float k=smoothstep(1.6+uDay*2.4,5.+uDay*9.,l); return vec4(c*k/(1.+l*.05),log2(dot(c,vec3(.2126,.7152,.0722))+.002)); }
  void main(){ vec4 c=(b(vUv+uPx*vec2(-1.,-1.))+b(vUv+uPx*vec2(1.,-1.))+b(vUv+uPx*vec2(-1.,1.))+b(vUv+uPx*vec2(1.,1.)))*.25;
    if(uTrail>.001){ vec2 q=(vUv-vec2(.5,.47))*uZoom+vec2(.5,.47); c.rgb=max(c.rgb,texture2D(tPrev,q).rgb*uTrail); } gl_FragColor=c; }`;
const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx;
  void main(){ vec4 c=texture2D(tA,vUv)*4.; c+=texture2D(tA,vUv+uPx)+texture2D(tA,vUv-uPx)+texture2D(tA,vUv+vec2(uPx.x,-uPx.y))+texture2D(tA,vUv+vec2(-uPx.x,uPx.y)); gl_FragColor=c*.125; }`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tA, tB; uniform vec2 uPx; uniform float uK;
  void main(){ vec3 c=(texture2D(tA,vUv+uPx*vec2(-1.,0.)).rgb+texture2D(tA,vUv+uPx*vec2(1.,0.)).rgb+texture2D(tA,vUv+uPx*vec2(0.,-1.)).rgb+texture2D(tA,vUv+uPx*vec2(0.,1.)).rgb)*.125;
    c+=(texture2D(tA,vUv+uPx*.5).rgb+texture2D(tA,vUv-uPx*.5).rgb+texture2D(tA,vUv+uPx*vec2(.5,-.5)).rgb+texture2D(tA,vUv+uPx*vec2(-.5,.5)).rgb)*.125; gl_FragColor=vec4(texture2D(tB,vUv).rgb+c*uK,1.); }`;
const SMEAR = /* glsl */`varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uLen;
  void main(){ vec3 c=vec3(0.); float s=0.; for(int i=-6;i<=6;i++){ float t=float(i)/6., w=exp(-t*t*2.4); vec3 q=texture2D(tA,vUv+vec2(uPx.x*(mod(float(i)+6.,2.)-.5),t*uLen)).rgb; float l=max(q.r,max(q.g,q.b)); q*=1./(1.+l*.06); c+=q*w; s+=w; } gl_FragColor=vec4(c/s,1.); }`;
/** Shade where things touch: under cars, at the foot of walls, behind kerbs. Ten looks at the depth picture round every other dot, up to a metre away; the final pass smooths them. */
const SHADE = /* glsl */`precision highp float; varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec4 uLens; uniform vec2 uPx;
  float far(vec2 u){ float d=texture2D(tDepth,u).r; return uLens.z*uLens.w/(uLens.w-d*(uLens.w-uLens.z)); }
  vec3 at(vec2 u, float z){ return vec3((u*2.-1.)*uLens.xy*z,-z); }
  void main(){ float z=far(vUv); if(z>90.){ gl_FragColor=vec4(1.); return; } vec3 P=at(vUv,z);
    vec2 e=uPx; vec3 l=at(vUv-vec2(e.x,0.),far(vUv-vec2(e.x,0.)))-P, r=at(vUv+vec2(e.x,0.),far(vUv+vec2(e.x,0.)))-P, d=at(vUv-vec2(0.,e.y),far(vUv-vec2(0.,e.y)))-P, u=at(vUv+vec2(0.,e.y),far(vUv+vec2(0.,e.y)))-P;
    vec3 N=normalize(cross(abs(l.z)<abs(r.z)?-l:r,abs(d.z)<abs(u.z)?-d:u)); float R=.9, size=min(R/(2.*uLens.y*z),.16), turn=6.2831853*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))), s=0.;
    if(size<e.y*1.2){ gl_FragColor=vec4(1.); return; }
    for(int i=0;i<10;i++){ float k=(float(i)+.5)/10., a=turn+float(i)*2.39996; vec2 o=vec2(cos(a)*uLens.y/uLens.x,sin(a))*size*k, q=vUv+o; vec3 v=at(q,far(q))-P; float vv=dot(v,v), f=max(0.,1.-vv/(R*R)); s+=f*f*max(0.,dot(v,N)-.012-z*.0016)/(sqrt(vv)+.02); }
    gl_FragColor=vec4(mix(max(0.,1.-s*.22),1.,smoothstep(55.,90.,z))); }`;
/** One dot that slowly follows the brightness of the picture, a little more from the middle than from the edges. Gentle: it never doubles or halves anything. */
const EXPOSE = /* glsl */`uniform sampler2D tA, tPrev; uniform float uRate; uniform vec2 uKey; uniform float uDay; varying vec2 vUv;
  void main(){ float s=0., w=0.; for(int j=0;j<4;j++) for(int i=0;i<6;i++){ vec2 u=vec2((float(i)+.5)/6.,(float(j)+.5)/4.), d=u-vec2(.5,.42); float k=exp(-dot(d,d)*5.); s+=texture2D(tA,u).a*k; w+=k; }
    float l=exp2(s/w), e=mix(clamp(pow(uKey.x/max(l,.001),.34),.72,1.7),clamp(pow(uKey.y/max(l,.001),.45),1.,2.),uDay); float p=texture2D(tPrev,vec2(.5)).r; gl_FragColor=vec4(mix(p,e,uRate),0.,0.,1.); }`;

const FV = /* glsl */`varying vec2 vUv; flat varying float vE; uniform sampler2D tExp; uniform float uAuto; void main(){ vUv=position.xy*.5+.5; vE=mix(1.,texture2D(tExp,vec2(.5)).r,uAuto); gl_Position=vec4(position.xy,0.,1.); }`;
const FINAL = /* glsl */`precision highp float; varying vec2 vUv; flat varying float vE; uniform sampler2D tA, tBloom, tShade; uniform highp sampler2D tDepth; uniform mat4 uBack; uniform vec2 uPx, uPxS; uniform vec4 uFilm;
  uniform float uBoost, uHit, uFlashK, uFade, uWreck, uDesat, uTime, uBloom, uAspect, uDay, uSpeed, uShadeK, uExp, uEdge;
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  vec3 sq(vec3 c){ c=clamp(c,0.,400.); return c/(1.+max(c.r,max(c.g,c.b))); } float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
  /* The four-fold smoothing averages light before the film does: one part lamp and three parts night is already white, a staircase. So the steps left over are smoothed here, on squeezed light: four looks at half a dot
     find an edge, four more, only there, run along it. A stroke as thin as a dot (letters) is no step and stays */
  vec3 smooth_(vec3 col){ vec3 m=sq(col), a=sq(texture2D(tA,vUv+uPx*vec2(-.5,-.5)).rgb), b=sq(texture2D(tA,vUv+uPx*vec2(.5,-.5)).rgb), c=sq(texture2D(tA,vUv+uPx*vec2(-.5,.5)).rgb), e=sq(texture2D(tA,vUv+uPx*vec2(.5,.5)).rgb);
    float la=lu(a), lb=lu(b), lc=lu(c), le=lu(e), lm=lu(m), l4=min(min(la,lb),min(lc,le)), h4=max(max(la,lb),max(lc,le)), lo=min(lm,l4), hi=max(lm,h4); if(hi-lo<max(.035,hi*.16)) return col;
    vec2 t=vec2(lc+le-la-lb,la+lc-lb-le); t=clamp(t/(min(abs(t.x),abs(t.y))+max((la+lb+lc+le)*.03125,.008)),-6.,6.)*uPx;
    vec3 A=.5*(sq(texture2D(tA,vUv-t*.16667).rgb)+sq(texture2D(tA,vUv+t*.16667).rgb)), B=A*.5+.25*(sq(texture2D(tA,vUv-t*.5).rgb)+sq(texture2D(tA,vUv+t*.5).rgb)); float lB=lu(B); vec3 o=lB<lo||lB>hi?A:B;
    float thin=.9*smoothstep(.0,.16,max(lm-h4,l4-lm)/(hi-lo)); o=mix(o,m,max(thin,mix(.85,.0,smoothstep(.36,.56,hi)))); /* and ordinary white on dark needs little: the film does not burn it */ return o/max(1.-max(o.r,max(o.g,o.b)),.0025); }
  /* AgX, the film curve of Blender: colours lean towards white as they get brighter, instead of breaking into pure red or cyan. See uFilm in the class below */
  float curve(float g){ float l=clamp((log2(max(g,1e-10))+12.47393)/16.5,0.,1.); l=clamp((l-uFilm.y)*uFilm.x+uFilm.y,0.,1.); float x2=l*l, x4=x2*x2; return pow(max(15.5*x4*x2-40.14*x4*l+31.96*x4-6.868*x2*l+.4298*x2+.1191*l-.00232,0.),2.2); }
  vec3 film(vec3 c){ float m=max(c.r,max(c.g,c.b)), red=.98*smoothstep(.30,.10,max(c.g,c.b)/max(c.r,1e-4))*smoothstep(.35,1.6,m); /* a brake lamp is never salmon */ vec3 pure=c/max(m,1e-5)*curve(m); /* the same curve without the leaning: mixed in, so that a red car stays red in the sun */
    c=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956)*c; c=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859)*c;
    c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); c=clamp((c-uFilm.y)*uFilm.x+uFilm.y,0.,1.); vec3 x2=c*c, x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
    c=max(c,0.); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(l)+uFilm.z*(c-l),0.);
    c=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405)*c; c=pow(max(c,0.),vec3(2.2));
    return mix(clamp(mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187)*c,0.,1.),pure,max(uFilm.w*smoothstep(12.,1.5,m),red)); }
  void main(){
    vec2 d=vUv-vec2(.5,.46); float r=length(d*vec2(uAspect*.62,1.)); vec4 own=texture2D(tA,vUv); vec3 col=own.rgb;
    /* blur of speed: along the way every dot has really moved since the last picture. The car you drive goes with you and stays sharp (alpha 0) */
    vec2 way=vec2(0.); if(uSpeed>.001){ float z=texture2D(tDepth,vUv).r; vec4 p=uBack*vec4(vUv*2.-1.,z*2.-1.,1.); way=(vUv-(p.xy/p.w*.5+.5))*uSpeed*clamp(own.a,0.,1.); float l=length(way*vec2(uAspect,1.)); way*=min(1.,.024/max(l,1e-5)); }
    way+=d*((uBoost*.024+uHit*.034)*smoothstep(.36,1.05,r)*(.25+.75*clamp(own.a,0.,1.)));
    float len=length(way/uPx); if(uEdge>.5&&len<5.) col=smooth_(col); /* what is blurred has no steps */ if(len>1.2){ float n=ign(gl_FragCoord.xy), s=1.; int N=uEdge<1.5?(len>24.?9:6):len>24.?14:len>11.?9:6; for(int i=0;i<N;i++){ float t=(float(i)+n)/float(N)-.5; vec4 q=texture2D(tA,vUv+way*t); float w=smoothstep(.72,1.,q.a); /* the rim of your own car is half road: it must not run into the blur */ col+=min(q.rgb,vec3(60.))*w; s+=w; } col/=s; }
    float peak=max(col.r,max(col.g,col.b));
    if(uShadeK>0.){ float a=(texture2D(tShade,vUv+uPxS*vec2(-1.,-1.)).r+texture2D(tShade,vUv+uPxS*vec2(1.,-1.)).r+texture2D(tShade,vUv+uPxS*vec2(-1.,1.)).r+texture2D(tShade,vUv+uPxS*vec2(1.,1.)).r)*.25; col*=1.-(1.-a)*uShadeK*(1.-smoothstep(1.5,5.,peak)); }
    col+=texture2D(tBloom,vUv).rgb*uBloom; float e=vE*uExp;
    if(uFlashK>.001) e*=1.+uFlashK*.9; /* the instant of a crash: overexposed for a blink */
    e*=1.-uWreck*.12; e*=1.-smoothstep(.55,1.35,r)*(.16-.06*uDay+.26*uWreck+.10*uHit); /* a hint of darker corners */
    col=film(col*e); float l=dot(col,vec3(.2126,.7152,.0722)); float sat=1.-uDesat*.9-uWreck*.22-uFlashK*.6; if(sat<1.) col=mix(vec3(l),col,max(sat,0.)); if(uFlashK>.001) col=mix(col,smoothstep(.04,.82,col),uFlashK*.6);
    col*=1.-uFade; col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col)); gl_FragColor=vec4(col+(ign(gl_FragCoord.xy+5.3)-.5)/255.,1.); /* half a step of brightness, so that dark skies show no bands */
  }`;

/** How long the shutter stays open, in sixtieths of a second: long enough to feel the speed, short enough to read a sign beside the road. */ const SHUTTER = .34;
export interface View { /** Camera of this picture. */ cam: THREE.PerspectiveCamera; /** Seconds since the last one. */ dt: number; /** 0..1: how much the picture blurs with speed. */ motion: number }
export class Post {
  scene!: THREE.WebGLRenderTarget; private trail: THREE.WebGLRenderTarget[] = []; private mips: THREE.WebGLRenderTarget[] = []; private ups: THREE.WebGLRenderTarget[] = []; private shade: THREE.WebGLRenderTarget | null = null; private expo: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private tri: THREE.Mesh; private sc = new THREE.Scene(); private flip = 0;
  private mk = (f: string, u: Record<string, THREE.IUniform>, v = V) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
  bright = this.mk(BRIGHT, { tA: { value: null }, tPrev: { value: null }, uPx: { value: new THREE.Vector2() }, uTrail: { value: 0 }, uZoom: { value: 1 }, uDay: { value: 0 } });
  down = this.mk(DOWN, { tA: { value: null }, uPx: { value: new THREE.Vector2() } });
  up = this.mk(UP, { tA: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } });
  contact = this.mk(SHADE, { tDepth: { value: null }, uLens: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() } });
  expose = this.mk(EXPOSE, { tA: { value: null }, tPrev: { value: null }, uRate: { value: 1 }, /** Middle brightness that is wanted, night and day. */ uKey: { value: new THREE.Vector2(.15, .30) }, uDay: { value: 0 } });
  final = this.mk(FINAL, { tA: { value: null }, tBloom: { value: null }, tShade: { value: null }, tDepth: { value: null }, tExp: { value: null }, uAuto: { value: 1 }, uBack: { value: new THREE.Matrix4() }, uPxS: { value: new THREE.Vector2() }, /** contrast, its pivot, strength of colour, how much bright colours stay pure */ uFilm: { value: new THREE.Vector4(1.28, .67, 1.12, .5) }, uExp: { value: 1 }, /** Smooth bright edges: 0 = no (low), 1 = yes, 2 = and a finer blur (high). */ uEdge: { value: 2 }, uSpeed: { value: 0 }, uShadeK: { value: 0 }, uBoost: { value: 0 }, uHit: { value: 0 }, uFlashK: { value: 0 }, uFade: { value: 0 }, uWreck: { value: 0 }, uDesat: { value: 0 }, uTime: { value: 0 }, uBloom: { value: .1 }, uAspect: { value: 2 }, uDay: { value: 0 }, uPx: { value: new THREE.Vector2() } }, FV);
  smear = this.mk(SMEAR, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uLen: { value: .085 } });
  /** Vertical blur that turns a mirror image into wet tarmac. */
  runSmear(src: THREE.WebGLRenderTarget, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget): void { const u = this.smear.uniforms; u.tA.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uLen.value = .035; this.pass(this.smear, a); u.tA.value = a.texture; u.uLen.value = .10; this.pass(this.smear, b); }
  levels = 5;
  /** Photo mode: a picture with everything out of focus that is not where the lens looks (src/replay/lens.ts). Null = as it is. */ lens: ((S: THREE.WebGLRenderTarget, view?: View) => THREE.Texture | null) | null = null;
  /** Set after a camera cut so old light does not smear into the new view, and eyes and exposure start afresh. */
  cut = true;
  private was = new THREE.Matrix4(); private now = new THREE.Matrix4(); private fresh = true;
  constructor(private r: THREE.WebGLRenderer) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g, this.final); this.tri.frustumCulled = false; this.sc.add(this.tri);
    this.expo = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }));
  }
  /** depth = keep the depth picture: contact shade and the blur of speed need it. */
  size(w: number, h: number, samples: number, depth = true): void {
    if (this.scene) { this.dispose(); if (budget.phone) this.r.getContext().finish(); } /* the chip lets go of the old ones (40 MB) before the new ones are made */ const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(w, h, { ...o, samples, depthBuffer: true, resolveDepthBuffer: depth }); if (depth) { const d = (this.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)); d.minFilter = d.magFilter = THREE.NearestFilter; }
    if (depth) this.shade = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); else this.shade = null;
    let a = Math.max(2, w >> 2), b = Math.max(2, h >> 2); this.trail = [0, 1].map(() => new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    this.mips = []; this.ups = []; for (let i = 0; i < this.levels; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); this.ups.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    this.final.uniforms.uAspect.value = w / h; this.fresh = true;
  }
  dispose(): void { this.scene?.depthTexture?.dispose(); this.scene?.dispose(); this.shade?.dispose(); [...this.trail, ...this.mips, ...this.ups].forEach((t) => t.dispose()); }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  /** trail = how much of the last picture's glow stays, zoom = how it grows. */
  run(trail: number, zoom: number, view?: View): void {
    const cut = this.cut || this.fresh; this.cut = this.fresh = false; const f = this.final.uniforms, S = this.scene, depth = S.depthTexture;
    if (view) { this.now.multiplyMatrices(view.cam.projectionMatrix, view.cam.matrixWorldInverse); if (cut) this.was.copy(this.now); (f.uBack.value as THREE.Matrix4).copy(this.now).invert().premultiply(this.was); this.was.copy(this.now); }
    (f.uFilm.value as THREE.Vector4).set(1.28 + .09 * f.uDay.value, .67 + .03 * f.uDay.value, 1.12 + .2 * (1 - f.uDay.value), .5); f.uSpeed.value = depth && view && !cut ? view.motion * Math.min(1, SHUTTER * (1 / 60) / Math.max(view.dt, 1e-3)) : 0; f.tDepth.value = depth; f.uPx.value.set(1 / S.width, 1 / S.height); // the shutter is open for a fixed time, however long the picture took
    if (this.shade && f.uShadeK.value > 0 && view && depth) { const u = this.contact.uniforms, P = view.cam.projectionMatrix.elements; u.tDepth.value = depth; u.uLens.value.set(1 / P[0], 1 / P[5], view.cam.near, view.cam.far); u.uPx.value.set(1 / this.shade.width, 1 / this.shade.height); this.pass(this.contact, this.shade); f.tShade.value = this.shade.texture; f.uPxS.value.set(1 / this.shade.width, 1 / this.shade.height); } else f.uShadeK.value = 0;
    const cur = this.trail[this.flip], prev = this.trail[1 - this.flip], ex = this.expo[this.flip], exWas = this.expo[1 - this.flip]; this.flip = 1 - this.flip; const u = this.bright.uniforms;
    u.tA.value = S.texture; u.tPrev.value = prev.texture; u.uPx.value.set(1 / S.width, 1 / S.height); u.uTrail.value = cut ? 0 : trail; u.uZoom.value = zoom; this.pass(this.bright, cur);
    let src = cur; for (const m of this.mips) { this.down.uniforms.tA.value = src.texture; this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.down, m); src = m; }
    { const q = this.expose.uniforms; q.tA.value = src.texture; q.tPrev.value = exWas.texture; q.uDay.value = f.uDay.value; q.uRate.value = cut ? 1 : 1 - Math.exp(-1.6 * (view?.dt ?? .016)); this.pass(this.expose, ex); f.tExp.value = ex.texture; }
    let acc = this.mips[this.levels - 1];
    for (let i = this.levels - 2; i >= 0; i--) { const q = this.up.uniforms; q.tA.value = acc.texture; q.tB.value = this.mips[i].texture; q.uPx.value.set(1 / acc.width, 1 / acc.height); q.uK.value = .85; this.pass(this.up, this.ups[i]); acc = this.ups[i]; }
    f.tA.value = this.lens?.(S, view) ?? S.texture; f.tBloom.value = acc.texture; this.pass(this.final, null);
  }
}
