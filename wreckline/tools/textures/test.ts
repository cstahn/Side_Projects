/**
 * Test page for the surfaces. tools/textures/test.html?view=...
 *   sheet&from=0&n=12&cols=6   every layer as a lit wall with a small, honest PBR shader (one sun, sky light, one lamp at night): what the game's own shader should come close to
 *   near | far | grazing       the same walls from 2.5 m, from 40 m and along the ground
 *   check                      no picture: how long loading took, whether the values arrived exactly (window.__check)
 * size=512|384|256, light=day|night, detail=0|1
 */
import * as THREE from 'three';
import { DETAIL, LAYERS, LAYER_COUNT, LAYER_NAMES, type LayerDef } from '../../src/render/layers';
import { loadStats, loadSurface, loadTextureArray, type Surface } from '../../src/render/textures';

const W = window as any; W.__ready = false; const Q = new URLSearchParams(location.search), q = (k: string, d: string) => Q.get(k) ?? d;
const r = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: q('view', 'sheet') !== 'check' }); r.setPixelRatio(devicePixelRatio); r.setSize(innerWidth, innerHeight, false); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0x15171b);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .05, 500);
const FRAG = /* glsl */`precision highp float; precision mediump sampler2DArray; uniform sampler2DArray uTex, uAlb, uNrm; uniform float uL, uUse, uNight, uDet; uniform vec4 uD; uniform vec3 uC1, uC2, uSun; uniform vec2 uCell; varying vec2 vUv; varying vec3 vW, vN;
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 lin(vec3 s){ return s*(s*(s*.305306011+.682171111)+.012522878); }
  float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
  float vis(float nv,float nl,float a){ float k=a*.5; return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); }
  vec3 sky(vec3 d){ return uNight>.5?mix(vec3(.030,.034,.05),vec3(.008,.010,.02),smoothstep(0.,.6,d.y))+vec3(1.,.8,.5)*.5*smoothstep(.985,.995,dot(d,normalize(vec3(-.5,.25,.83)))):mix(vec3(.75,.82,.92),vec3(.25,.45,.85),smoothstep(0.,.7,d.y))*step(0.,d.y)+vec3(.16,.15,.14)*step(d.y,0.); }
  void main(){ vec3 V=normalize(cameraPosition-vW), N=normalize(vN); vec2 uv=vUv; vec4 t=texture(uTex,vec3(uv,uL)), a=texture(uAlb,vec3(uv,uL)), n=texture(uNrm,vec3(uv,uL)); float l=length(cameraPosition-vW);
    vec3 px=dFdx(vW), py=dFdy(vW); vec2 ux=dFdx(uv), uy=dFdy(uv); vec3 T=normalize(px*uy.y-py*ux.y), B=normalize(py*ux.x-px*uy.x); if(dot(cross(T,B),N)<0.){ T=-T; B=-B; }
    vec2 s=n.rg*2.-1.; float near=uDet*uD.w*smoothstep(14.,3.,l); if(near>0.){ vec4 da=texture(uAlb,vec3(uv*uD.yz,uD.x)), dn=texture(uNrm,vec3(uv*uD.yz,uD.x)), dt=texture(uTex,vec3(uv*uD.yz,uD.x)); a.rgb*=mix(vec3(1.),da.rgb*2.*dt.r*2.,near); s+=(dn.rg*2.-1.)*near; n.a*=mix(1.,dn.a,near); }
    vec3 P=normalize(T*s.x+B*s.y+N*sqrt(max(.05,1.-dot(s,s)))); float ro=max(.08,n.b), al=ro*ro; vec3 c, emit=vec3(0.), F0=vec3(.04); float glass=0.;
    if(uUse>2.5){ if(t.a<.42) discard; c=lin(t.rgb); emit=c*.0; }
    else { c=uC1*t.r*2.; c=mix(c,uC2*(t.r*1.4+.3),t.g); c*=a.rgb*2.; vec2 cell=floor(uv*uCell); float h=hash(cell+3.7), on=uUse>1.5?step(.5,h)*uNight:max(uNight,.35); vec3 tint=hash(cell.yx*1.7)<.55?vec3(1.,.74,.45):vec3(.86,.94,1.); emit=(uUse>1.5?tint:mix(uC2,vec3(1.,.85,.62),.6))*a.rgb*2.*t.b*on*1.6; }
    vec3 L=normalize(uSun), H=normalize(L+V); float nl=max(0.,dot(P,L)), nv=max(.05,abs(dot(P,V))), nh=max(0.,dot(P,H)), f=pow(1.-max(0.,dot(V,H)),5.); vec3 sun=uNight>.5?vec3(.05,.06,.1):vec3(3.1,2.9,2.6);
    vec3 o=c*(sun*nl/3.14159*2.2+(uNight>.5?vec3(.05,.055,.075):vec3(.55,.68,.9))*(.5+.5*P.y)*n.a+(uNight>.5?vec3(0.):vec3(.25,.23,.2))*(.5-.5*P.y)*n.a); o+=sun*nl*ggx(nh,al)*vis(nv,nl,al)*(F0+(1.-F0)*f);
    vec3 lp=vec3(vW.x*.0-3.,3.2,4.5); vec3 D=vec3(floor(cameraPosition.x/8.)*8.,0.,0.)+vec3(-2.5,4.5,3.)-vW; float d2=dot(D,D); vec3 L2=normalize(D), H2=normalize(L2+V); float n2=max(0.,dot(P,L2)); vec3 li=vec3(1.,.86,.66)*uNight*22./(d2+2.); o+=li*n2*(c/3.14159*2.+ggx(max(0.,dot(P,H2)),al)*vis(nv,n2,al)*.05);
    vec3 R=reflect(-V,P); float fr=F0.x+(1.-F0.x)*pow(1.-nv,5.); o+=mix(sky(R),sky(P)*.8,ro)*fr*(1.-ro*.7)*n.a; o+=emit; o*=.95; o=(o*(2.51*o+.03))/(o*(2.43*o+.59)+.14); gl_FragColor=vec4(pow(clamp(o,0.,1.),vec3(1./2.2)),1.); }`;
const VERT = `varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`;
const lin = (h: number) => new THREE.Color(h), night = q('light', 'day') === 'night' ? 1 : 0;
function wall(S: Surface, i: number, x: number, y: number, w: number, h: number, flat = false): void {
  const L = LAYERS[LAYER_NAMES[i]] as LayerDef, pic = L.use === 'picture', g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute; const mu = pic ? 1 : w / L.tile[0], mv = pic ? 1 : h / L.tile[1]; for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) * mu, uv.getY(k) * mv);
  const D = DETAIL[i], m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uTex: { value: S.tex }, uAlb: { value: S.alb }, uNrm: { value: S.nrm }, uL: { value: i }, uUse: { value: pic ? 3 : L.use === 'window' ? 2 : 1 }, uNight: { value: night }, uDet: { value: +q('detail', '1') }, uD: { value: new THREE.Vector4(...D) }, uC1: { value: lin(L.col) }, uC2: { value: lin(L.col2) }, uSun: { value: new THREE.Vector3(-.55, .6, .55) }, uCell: { value: new THREE.Vector2(...(L.cells ?? [1, 1])) } } });
  const o = new THREE.Mesh(g, m); o.position.set(x, y, 0); if (flat) { o.rotation.x = -Math.PI / 2; o.position.set(x, 0, -h / 2 + 3); } scene.add(o);
}
(async () => {
  const size = +q('size', '512') as 512 | 384 | 256; loadStats.longest = 0; const S = await loadSurface(r, { size, onProgress: (p) => { W.__p = p; } }), gl = r.getContext() as WebGL2RenderingContext;
  const fb = gl.createFramebuffer()!, get = (t: THREE.DataArrayTexture, layer: number, level = 0): Uint8Array => { const n = Math.max(1, t.image.width >> level), d = new Uint8Array(n * n * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, (r.properties.get(t) as any).__webglTexture, level, layer); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); r.resetState(); return d; };
  W.__get = (set: 'tex' | 'alb' | 'nrm', name: string, x: number, y: number, level = 0) => { const t = S[set], n = t.image.width >> level, d = get(t, LAYER_NAMES.indexOf(name as never), level); return Array.from(d.subarray((y * n + x) * 4, (y * n + x) * 4 + 4)); };
  W.__means = (set: 'tex' | 'alb' | 'nrm') => LAYER_NAMES.map((n, i) => { const d = get(S[set], i), s = [0, 0, 0, 0]; for (let j = 0; j < d.length; j++) s[j & 3] += d[j]; return [n, ...s.map((v) => +(v / (d.length / 4)).toFixed(2))]; });
  W.__check = { ms: Math.round(loadStats.total), longestStep: Math.round(loadStats.longest), mb: +S.mb.toFixed(1), layers: LAYER_COUNT, size: [S.tex.image.width, S.alb.image.width, S.nrm.image.width], error: gl.getError() };
  const v = q('view', 'sheet');
  if (v === 'sheet') { const from = +q('from', '0'), n = Math.min(+q('n', '12'), LAYER_COUNT - from), cols = +q('cols', '6'), rows = Math.ceil(n / cols), s = +q('m', '6'); for (let i = 0; i < n; i++) wall(S, from + i, (i % cols - (cols - 1) / 2) * (s + .25), ((rows - 1) / 2 - Math.floor(i / cols)) * (s + .25), s, s); const d = Math.max(rows * (s + .25), cols * (s + .25) / cam.aspect) / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, 0, d); cam.lookAt(0, 0, 0); }
  else { const i = LAYER_NAMES.indexOf(q('layer', 'brick') as never), flat = (LAYERS[LAYER_NAMES[i]] as LayerDef).use === 'ground'; if (flat) { wall(S, i, 0, 0, 60, 120, true); cam.position.set(0, 1.5, 3.5); cam.lookAt(0, .2, v === 'near' ? 0 : -14); cam.fov = 60; } else { wall(S, i, 0, 0, 72, 56); if (v === 'near') { cam.position.set(1.2, .2, 2.5); cam.lookAt(0, .35, 0); } else if (v === 'far') { cam.position.set(14, -18, 40); cam.lookAt(0, -10, 0); } else { cam.position.set(-6, -8, 1.6); cam.lookAt(10, -7.6, 0); } } }
  cam.updateProjectionMatrix(); r.render(scene, cam); W.__render = () => r.render(scene, cam); W.__loadOld = () => loadTextureArray(r); W.__ready = true;
})().catch((e) => { console.error(e); W.__err = String(e); W.__ready = true; });
