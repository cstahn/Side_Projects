/** The photographer's lens: what lies before and behind the subject goes soft. One pass over a picture that stands still; made when it is first asked for, thrown away when the camera is put down. */
import * as THREE from 'three';

const V = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
/** A disc of 84 looks. How far out of focus a dot is follows from its distance like in a real lens; what is sharp never bleeds into what is soft behind it. Alpha (what moves with the world) stays. */
const F = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform highp sampler2D tDepth; uniform vec4 uL; /* near, far, focus, strength */ uniform vec2 uPx;
  float far(vec2 u){ float d=texture2D(tDepth,u).r; return uL.x*uL.y/(uL.y-d*(uL.y-uL.x)); }
  float soft(float z){ return clamp(abs(1.-uL.z/max(z,.1))*uL.w-.0012,0.,.021); }
  void main(){ vec4 own=texture2D(tA,vUv); float z=far(vUv), c=soft(z), R=.021, a=6.2831853*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); vec3 s=min(own.rgb,vec3(30.)); float w=1.;
    for(int i=0;i<84;i++){ float r=sqrt((float(i)+.5)/84.)*R, t=a+float(i)*2.39996; vec2 u=vUv+vec2(cos(t)*uPx.x,sin(t)*uPx.y)*r; float q=far(u), k=soft(q); if(q>z) k=min(k,c*1.6); float m=smoothstep(r-.0012,r+.0012,k); s+=min(texture2D(tA,u).rgb,vec3(30.))*m; w+=m; }
    gl_FragColor=vec4(s/w,own.a); }`;

export class Lens {
  /** Metres to the subject. */ focus = 8; /** 0 = everything is sharp. */ blur = 0; private rt: THREE.WebGLRenderTarget | null = null; private sc = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private mat: THREE.ShaderMaterial | null = null;
  constructor(private r: THREE.WebGLRenderer) {}
  readonly draw = (S: THREE.WebGLRenderTarget, view?: { cam: THREE.PerspectiveCamera }): THREE.Texture | null => {
    if (!(this.blur > .01) || !S.depthTexture || !view) return null; if (!this.mat) { this.mat = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, uniforms: { tA: { value: null }, tDepth: { value: null }, uL: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.sc.add(m); }
    if (!this.rt || this.rt.width !== S.width || this.rt.height !== S.height) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(S.width, S.height, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); }
    const u = this.mat.uniforms, c = view.cam; u.tA.value = S.texture; u.tDepth.value = S.depthTexture; /* a long lens blurs more */ u.uL.value.set(c.near, c.far, this.focus, this.blur * .018 * Math.min(2.2, 34 / c.fov)); u.uPx.value.set(1 / c.aspect, 1); this.r.setRenderTarget(this.rt); this.r.render(this.sc, this.cam); return this.rt.texture;
  };
  drop(): void { this.blur = 0; this.rt?.dispose(); this.rt = null; }
}
