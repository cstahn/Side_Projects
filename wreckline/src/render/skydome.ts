/**
 * The sky you see. Colours of the air from physics (sky.ts fills a small picture with them), clouds from photographs, sun, moon, stars, milky way, lightning.
 * One draw call (plus one in the wet-road mirror and one per side of the surroundings, probe.ts). At most three texture looks per dot for sky and clouds.
 * Driven by the shared uniforms U and the SKY ones here; src/render/sky.ts decides the values.
 *
 *  tSky   the cloudless sky: u = direction from the sun (0) to the opposite side (1), v = square root of the height above the horizon (0..1). rgb = light, a = haze that glares round the sun
 *  tA     r, g = fair weather clouds: cover, light     b, a = the same for clouds that stand in front of a low sun
 *  tB     r, g = broken clouds: cover, light           b = closed ceiling: light            a = thin high clouds: cover
 *  tMilk  the milky way
 * The clouds are cut out of real skies (public/assets/sky/sky.bin, made by tools/sky/build.py) and lit here with the light of the hour. In all pictures the sun was at u = 0, so they turn with the game's sun and
 * their bright sides look the right way. Until the file has arrived the sky is simply clear.
 */
import * as THREE from 'three';
import { whole } from './packs';
import skyUrl from '../../public/assets/sky/sky.bin?url';
import { U } from './midnight';
import { budget } from '../core/tier';
import { Weaver } from './weave';

const c = (h: number) => new THREE.Color(h);
export const BOLT_POINTS = 40, /** Size of tSky. */ SKY_W = 48, SKY_H = 48;
/** Sharpness of the two lobes of the glare round the sun, and the share of the wide one. Same as in tools/sky/atmosphere.py. */
export const GLARE = [.86, .35, .55] as const;
const half = new Uint16Array(SKY_W * SKY_H * 4), air = new THREE.DataTexture(half, SKY_W, SKY_H, THREE.RGBAFormat, THREE.HalfFloatType); air.minFilter = air.magFilter = THREE.LinearFilter; air.needsUpdate = true;
const none = (): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
export const SKY = {
  /** The cloudless sky; `half` is its data. */ tSky: { value: air }, tA: { value: none() as THREE.Texture }, tB: { value: none() as THREE.Texture }, tMilk: { value: none() as THREE.Texture },
  /** How much there is of: fair weather clouds, clouds of a low sun, broken clouds, closed ceiling. */ uCov: { value: new THREE.Vector4(1, 0, 0, 0) }, /** Thin high clouds. */ uCirrus: { value: 0 }, /** Clouds have drifted this far round (1 = all round), and the slow swelling. */ uTurn: { value: new THREE.Vector2() },
  /** Light on the shady side of a cloud, what the sun adds on the bright side, and the light of the city from below. */ uCloudAmb: { value: c(0x808890) }, uCloudSun: { value: c(0) }, uCloudLow: { value: c(0) },
  uMoonDir: { value: new THREE.Vector3(-.35, .30, -.88).normalize() }, uMoonK: { value: 1 }, uSunK: { value: 0 }, uStars: { value: 1 }, uMilky: { value: 0 }, /** Colour of the disc of the sun, brightest part = 1. */ uSunDisc: { value: c(0xffc27a) }, /** Colour and strength of the glare round it. */ uGlare: { value: c(0) }, uSunPos: { value: new THREE.Vector3(0, -1, 0) },
  /** 0 = open sky .. 1 = lost in fog */ uHaze: { value: 0 }, /** Storm drama: contrast. */ uStorm: { value: 0 },
  /** Lightning far away, inside the clouds: direction, strength. */ uFar: { value: new THREE.Vector4(0, .2, -1, 0) },
  /** The bolt: xy pairs (side, height) in units of the view direction, thickness of each piece in w. */ uBolt: { value: Array.from({ length: BOLT_POINTS }, () => new THREE.Vector4()) }, uBoltDir: { value: new THREE.Vector3(0, 0, -1) }, uBoltK: { value: 0 },
};
/** Data of tSky, half floats. Set SKY.tSky.value.needsUpdate afterwards. */ export const AIR = half;

/** The far shore (world/horizon.ts): two strips of 4096 x 256, land above city. r = distance, g = slope left/right, b = slope up (land) or windows (city), a = cover. */
export const FAR = { value: none() as THREE.Texture };
const n5 = (x: number): string => x.toFixed(5);
/** GLSL: cloudless sky and haze in direction d. For everything that has to melt into the sky far away; needs AIR_USES among its uniforms. */
export const AIR_GLSL = /* glsl */`uniform sampler2D tSky; uniform vec3 uSkyHor,uGlowCol,uGlare,uSunPos,uMist,uSunDir; uniform float uNight,uFlash;
  vec3 hazeAt(vec3 d){ return uSkyHor+uGlowCol*.42*uNight+uFlash*.4+uMist*pow(max(0.,dot(d,uSunDir)),6.); }
  vec3 airAt(vec3 d){ vec2 fl=normalize(d.xz+vec2(1e-5)), sf=normalize(uSunPos.xz+vec2(1e-4)); float el=asin(clamp(d.y,0.,1.))*.63661977, az=acos(clamp(dot(fl,sf),-1.,1.))*.31830989, k=1.1225-.70*dot(d,uSunPos);
    vec4 g=textureLod(tSky,vec2(az*${n5((SKY_W - 1) / SKY_W)}+${n5(.5 / SKY_W)},sqrt(el)*${n5((SKY_H - 1) / SKY_H)}+${n5(.5 / SKY_H)}),0.); vec3 c=g.rgb+uGlare*g.a*(.03840/(k*sqrt(k))+.10); return mix(c,hazeAt(d),smoothstep(.022,-.012,d.y)*.92); }`;

const V = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
const F = /* glsl */`precision highp float; varying vec3 vD; uniform sampler2D tSky, tA, tB, tMilk; uniform vec3 uSkyHor,uGlowCol,uMoonDir,uSunDisc,uGlare,uSunPos,uBoltDir,uMist,uSunDir,uCloudAmb,uCloudSun,uCloudLow; uniform vec2 uTurn; uniform vec4 uCov, uFar, uBolt[${BOLT_POINTS}];
  uniform float uCirrus,uMoonK,uStars,uMilky,uSunK,uTime,uNight,uFlash,uHaze,uStorm,uBoltK,uMirror;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float vn(vec2 p){ vec2 i=floor(p), f=p-i; f*=f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
  float lobe(float c, float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)*.0795775/(k*sqrt(k)); }
  /* a layer of stars: many faint ones, few bright ones, each with its own tint. px = size of a dot of the screen: a star is never smaller, only fainter */
  vec3 stars(vec2 sp, float cells, float cut, float bright, float px){ sp*=cells; vec2 id=floor(sp); float r=h(id); if(r<cut) return vec3(0.); float m=(r-cut)/(1.-cut); m*=m*m; m*=m; vec2 o=fract(sp)-.5-(vec2(h(id+7.),h(id+13.))-.5)*.6; float R=(.0007+.0008*m)*cells, P=px*cells*.70, e=max(R,P); float d=length(o)/e; float tw=.85+.15*sin(uTime*(2.+m*5.)+r*900.);
    return mix(vec3(.72,.83,1.),vec3(1.,.86,.70),h(id+3.)*h(id+5.)*1.3)*max(0.,1.-d*d)*(.07+m*bright)*tw*(R*R)/(e*e)*1.7; }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, e=b-a; return length(q-e*clamp(dot(q,e)/max(dot(e,e),1e-6),0.,1.)); }
  /* k = 1: the cloud as it was photographed; with less of it the thin parts go first */
  float grow(float a, float k){ return a*smoothstep(.10,1.,k*1.6-(1.-a)*.6); }
  void main(){
    vec3 d=normalize(vD); vec3 fd=fwidth(d); float px=max(fd.x,max(fd.y,fd.z))*.8, y=max(d.y,0.); vec2 fl=normalize(d.xz+vec2(1e-5));
    vec3 mist=uMist*pow(max(0.,dot(d,uSunDir)),6.), haze=uSkyHor+uGlowCol*.42*uNight+uFlash*.4+mist; /* must be the haze of the world shader */
    if(d.y<-.02){ gl_FragColor=vec4(max(haze,0.),1.); return; }
    vec2 sf=normalize(uSunPos.xz+vec2(1e-4)); float el=asin(min(y,1.))*.63661977, az=atan(fl.y*sf.x-fl.x*sf.y,dot(fl,sf))*.15915494, s=clamp(dot(d,uSunPos),-1.,1.), m=dot(d,uMoonDir);
    vec4 g=textureLod(tSky,vec2(abs(az)*${n5(2 * (SKY_W - 1) / SKY_W)}+${n5(.5 / SKY_W)},sqrt(el)*${n5((SKY_H - 1) / SKY_H)}+${n5(.5 / SKY_H)}),0.);
    vec3 air=g.rgb+uGlare*g.a*(${n5(1 - GLARE[2])}*min(lobe(s,${n5(GLARE[0])}),uMirror>1.5?2.5:9.)+${n5(GLARE[2])}*lobe(s,${n5(GLARE[1])})), c=air;
    float hz=clamp(uHaze*(exp(-y*2.6)*1.25+uHaze*.55),0.,1.); vec3 fogc=mix(haze,air+mist,smoothstep(0.,.5,y)*(1.-uHaze))+vec3(.80,.87,1.)*pow(max(m,0.),24.)*uMoonK*.05*uHaze;
    if(hz<1.){ /* thick fog hides everything that follows */
    /* clouds: how much they cover (a), how bright they are (L: 1 = in full sun, .3 = belly) */
    vec2 uv=vec2(az+uTurn.x+.0009*sin(el*46.+uTurn.y*6.3+az*37.7),el*(1.7-.7*el)+.0016*sin(az*88.+uTurn.y*5.1)*el); float lod=max(0.,log2(px*651.9)-.35);
    vec4 A=textureLod(tA,uv,lod), B=vec4(0.); if(uCov.z+uCov.w+uCirrus>.001) B=textureLod(tB,uv,lod);
    float aF=grow(A.r,uCov.x), aE=grow(A.b,uCov.y), aB=grow(B.r,uCov.z), Lo=B.b*B.b*2.5, aO=smoothstep(0.,1.,uCov.w*1.9-.9*clamp(Lo*.55,0.,1.)), hi=B.a*uCirrus;
    float n1=1.-aB, n2=n1*(1.-aF), a=1.-n2*(1.-aE), L=(aB*(B.g*B.g*.82+.045)+n1*aF*max(A.g*A.g,.13)+n2*aE*A.a*A.a)*2.5/max(a,.004); a=mix(a,1.,aO); L=mix(L,Lo,aO/max(a,.004));
    float th=sqrt(max(0.,2.-2.*s)), near=1.+1.5*exp(-pow(th*2.86,1.2)); float open=(1.-a)*(1.-hi*.7);
    /* stars and moon only shine through the gaps */
    if(uStars>.005){ vec2 sp=d.xz/(1.+d.y); float up=smoothstep(.03,.40,y); vec3 st=vec3(0.); if(uMirror<.5){ st=stars(sp,150.,.90,.8,px); if(uStars>.62) st+=stars(sp+3.7,46.,.955,2.,px)*smoothstep(.62,1.1,uStars); } /* big bright stars only far from the lights of a city */ if(uMilky>.005) st+=vec3(.70,.74,.92)*textureLod(tMilk,vec2(atan(fl.y,fl.x)*.15915494,uv.y),max(0.,lod-2.)).r*uMilky; c+=st*uStars*up*open; }
    if(uMoonK>.005&&m>.2){ float mu=min(uMoonK,1.); vec3 mr=normalize(cross(vec3(0.,1.,0.),uMoonDir)), mup=cross(uMoonDir,mr); float mR=max(.0150,px*1.2); vec2 mp=vec2(dot(d,mr),dot(d,mup))/mR; float rr=length(mp), ang=sqrt(max(0.,2.-2.*m)); c+=(vec3(.80,.88,1.)*.0018/(ang*ang*46.+.020+ang*.6)+vec3(.30,.52,1.)*.020*exp(-ang*1.7))*uMoonK*(1.-a*.7);
      if(rr<1.2&&m>0.){ float disc=smoothstep(1.+px/mR*.7,1.-px/mR*.7,rr); vec3 mn=vec3(mp,sqrt(max(0.,1.-rr*rr))); vec2 q=mp*2.1+3.3; float sea=smoothstep(.42,.70,vn(q)*.62+vn(q*2.3+5.)*.38), fine=vn(mp*9.+2.)*.6+vn(mp*21.)*.4; float lit=smoothstep(-.10,.42,dot(mn,normalize(vec3(.62,.30,.60)))); vec3 mo=vec3(1.,.97,.92)*(.02+lit*(1.05-.42*sea)*(.86+.28*fine)); c=mix(c,c*.3+mo*1.15*mu*(.0150*.0150)/(mR*mR),disc*mu*open*open); } }
    /* thin high clouds, lit through */
    if(hi>.003) c=mix(c,uCloudSun*(.62+.5*(near-1.))+uCloudAmb*.55+uCloudLow*exp(-y*3.)*.5,hi*.62);
    /* the clouds: shade, sun, and by night the city below and the moon behind */
    float sunny=max(L-.26,0.); sunny*=1.42/(1.+.5*sunny); vec3 cc=uCloudAmb*mix((.50+.66*min(L,1.5))*(1.+.5*(near-1.)),pow(L,1.+uStorm*.7),aO)+uCloudSun*sunny*near;
    if(uNight>0.){ cc+=uCloudLow*(.22+.78*L)*(exp(-y*2.2)*.82+.18)+vec3(.78,.86,1.)*uMoonK*(.0120*L+.060*pow(max(m,0.),14.)*(1.-a*.55)+.22*pow(max(m,0.),180.)*(1.-a*.7)); }
    float fk=uFar.w*pow(max(dot(d,normalize(uFar.xyz)),0.),13.); vec3 zap=vec3(.74,.82,1.)*(uFlash*(.25+1.4*L*L)*(.13+1.45*pow(max(dot(d,normalize(uBoltDir+vec3(0.,.25,0.))),0.),7.))+fk*(.10+2.4*L*L*L)*.9); cc+=zap;
    cc/=1.+max(0.,max(cc.r,cc.g)-.9)*.30; cc=mix(cc,mix(haze,air,.8),clamp(exp(-y*9.)*(1.-.5*aO)*.94,0.,1.)); /* far away they stand in the haze */
    c=mix(c,cc,a);
    if(uSunK>.004){ float R=max(.0062,px*.85), thru=open*open, disc=smoothstep(R*1.18,R*.86,th); c+=uSunDisc*uSunK*(uMirror>1.5?0.:1.)*(disc*46.*(.0062*.0062)/(R*R)*thru+(.55*exp(-th*46.)+.10*exp(-th*13.))*(thru*.8+.2*open)); }
    c+=vec3(.10,.11,.15)*uFlash+vec3(.5,.56,.8)*fk*.05;
    if(uBoltK>.01){ vec3 br=normalize(cross(uBoltDir,vec3(0.,1.,0.))); vec2 bp=vec2(dot(d,br),d.y); if(dot(d,uBoltDir)>0.&&abs(bp.x)<.5){ float core=0., glow=0.; for(int i=0;i<${BOLT_POINTS - 1};i++){ vec4 p=uBolt[i], q=uBolt[i+1]; if(q.w<=0.) continue; float r=seg(bp,p.xy,q.xy), w=max(.00125*q.w,px*.7); core=max(core,smoothstep(w*1.5,w*.4,r)*min(1.,q.w*1.2)*min(1.,.00125*q.w/w+.35)); glow=max(glow,q.w/(1.+r*r*5200.)); }
      float under=smoothstep(.46,.22,d.y+(L-.6)*.10); c+=(vec3(15.,16.,20.)*core+vec3(.42,.55,1.05)*glow*glow*.75)*uBoltK*under; } }
    }
    /* fog swallows the sky from the bottom up; below the horizon is always haze */
    c=mix(c,fogc+uFlash*.0,hz);
    c=mix(c,haze,smoothstep(.022,-.012,d.y)*.92);
    gl_FragColor=vec4(max(c,0.),1.); }`;

// ------------------------------------------------------------------ the photographs
interface Head { top: number; planes: { n: string; w: number; h: number; at: number; len: number }[] }
async function picture(bytes: Uint8Array): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/webp' }); if (typeof createImageBitmap === 'function') try { return await createImageBitmap(blob); } catch { /* older Safari: use an image element */ }
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im;
}
/** What AIR_GLSL reads. */
export const AIR_USES = { tSky: SKY.tSky, uGlare: SKY.uGlare, uSunPos: SKY.uSunPos, uSkyHor: U.uSkyHor, uGlowCol: U.uGlowCol, uMist: U.uMist, uSunDir: U.uSunDir, uNight: U.uNight, uFlash: U.uFlash };
/** How big the sky is on a phone, compared with the pictures it was made from. Clouds are soft and get smaller; packed they would show little squares (cover and light have nothing to do with each other), so they stay plain. The mountains on the horizon are sharp and are packed. */ export const skySize = (light: 0 | 1 | 2): { clouds: number; far: number } => ({ clouds: [.5, .375, .25][light], far: [.75, .5, .375][light] });
/** The same for a phone: woven by the graphics chip (weave.ts). 9 MB there instead of 21, and none in the page. */
async function loadSmall(r: THREE.WebGLRenderer): Promise<void> {
  const buf = await whole(skyUrl), n = new DataView(buf.buffer, buf.byteOffset).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + n))) as Head, base = 8 + n, { clouds, far } = skySize(budget.light), W = new Weaver(r), breath = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));
  const one = async (names: string[], k: number, weight: [number, number, number, number] | null): Promise<THREE.Texture> => { const P = names.map((q) => head.planes.find((p) => p.n === q)!), t = await W.sheet(P.map((p) => buf.subarray(base + p.at, base + p.at + p.len)), Math.round(P[0].w * k / 4) * 4, Math.round(P[0].h * k / 4) * 4, weight, new THREE.Texture()); await breath(); return t; };
  try { SKY.tA.value = await one(['fairA', 'fairL', 'eveningA', 'eveningL'], clouds, null); SKY.tB.value = await one(['brokenA', 'brokenL', 'overL', 'cirrusA'], clouds, null); SKY.tMilk.value = await one(['milkyA'], far, null); FAR.value = await one(['farD', 'farX', 'farB', 'farA'], far, [1.2, .8, .8, 1.2]); } finally { W.dispose(); }
}
/** In the background: each picture is decoded in turn, with a breath between them, so the game never stops for it. */
async function load(): Promise<void> {
  const buf = await whole(skyUrl), n = new DataView(buf.buffer, buf.byteOffset).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + n))) as Head, base = 8 + n;
  const cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true, alpha: false }) as CanvasRenderingContext2D, breath = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));
  const weave = async (names: string[], format: THREE.PixelFormat): Promise<THREE.DataTexture> => {
    const P = names.map((k) => head.planes.find((p) => p.n === k)!), small = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? .75 : 1 /* a finger shows no more than that: 16 MB less */, w = Math.round(P[0].w * small / 4) * 4, h = Math.round(P[0].h * small / 4) * 4, N = names.length, out = new Uint8Array(w * h * N); cv.width = w; cv.height = h;
    for (let k = 0; k < N; k++) { const b = await picture(buf.subarray(base + P[k].at, base + P[k].at + P[k].len)); x.drawImage(b, 0, 0, w, h); if ('close' in b) b.close(); const rows = 160; for (let y = 0; y < h; y += rows) { const s = x.getImageData(0, y, w, Math.min(rows, h - y)).data; for (let i = 0, o = y * w * N + k; i < s.length; i += 4, o += N) out[o] = s[i]; await breath(); } }
    const t = new THREE.DataTexture(out, w, h, format, THREE.UnsignedByteType); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1;
    t.onUpdate = () => { (t.image as { data: unknown }).data = null; t.onUpdate = null as never; }; /* on the graphics card now: let go of our copy (10 MB) */ t.needsUpdate = true; return t;
  };
  const a = await weave(['fairA', 'fairL', 'eveningA', 'eveningL'], THREE.RGBAFormat); SKY.tA.value = a; await breath(); const b = await weave(['brokenA', 'brokenL', 'overL', 'cirrusA'], THREE.RGBAFormat); SKY.tB.value = b; await breath(); SKY.tMilk.value = await weave(['milkyA'], THREE.RedFormat); await breath(); FAR.value = await weave(['farD', 'farX', 'farB', 'farA'], THREE.RGBAFormat); cv.width = cv.height = 1;
}
/** Resolves when the clouds are there (tools and the loading bar may wait for it; the game does not have to). */
export let skyReady: Promise<void> = Promise.resolve();
export function createDome(r?: THREE.WebGLRenderer): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ name: 'sky-dome', vertexShader: V, fragmentShader: F, side: THREE.BackSide, depthWrite: false, uniforms: { ...SKY, uSkyHor: U.uSkyHor, uGlowCol: U.uGlowCol, uMist: U.uMist, uSunDir: U.uSunDir, uTime: U.uTime, uNight: U.uNight, uFlash: U.uFlash, uMirror: U.uMirror } });
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), m); o.name = 'sky-dome'; o.frustumCulled = false; o.renderOrder = 10; /* after everything solid: only the pixels that really show sky are worked out. See-through things come later still */
  o.userData.ready = false; skyReady = (budget.phone && r ? loadSmall(r) : load()).catch((e) => console.warn('no clouds:', (e as Error).message)).then(() => { o.userData.ready = true; }); return o;
}
