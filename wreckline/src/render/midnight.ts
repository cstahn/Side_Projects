/**
 * MIDNIGHT: the one shader of the game, for everything solid. Physically based since v0.2: it should look photographed.
 *
 * Variants: world (merged static), road, terrain, prop (instanced), pod (instanced undamaged traffic), car (one damageable car; `glass` = its panes and lamp covers, a second, see-through pass).
 * All variants share the uniform objects in `U`, so changing U.x.value changes the whole world at once.
 *
 * Units: light is what a white matt surface sends back (irradiance / pi), so a colour of .18 under a light of 1 is .18 in the picture. Highlights of lamps and sun use the same light times pi.
 *
 * Where the light comes from:
 *  - uSunCol / uSunDir: sun or moon, with shadows. uAmbUp / uAmbDn: sky and ground, for everything far from the camera's subject.
 *  - uLamp: top-down map of all lamp light (rgb) and ground height (a). Everything samples it.
 *  - uEnv: the surroundings (probe.ts): a small cube picture of the street round the player's car. Blurred step by step down its levels: level 0 is a mirror, the last one is the light a matt surface gets.
 *    It is looked up through the real place of the street (`envLook`), so that reflections slide over a body instead of sticking to it.
 *  - uRefl: a small mirrored picture for wet roads, smeared vertically.
 *  - uSLp / uSLc: the nearest street lamps, for sharp highlights on paint and glass.
 */
import * as THREE from 'three';
import { Kind } from './kinds';
import { DETAIL, LAYER_COUNT } from './layers';

export const MAX_LIGHTS = 6, /** Street lamps that make their own highlight on cars. */ MAX_SPARKS = 4, /** Cars that shade the ground below them, moving ones and parked ones. */ MAX_BLOBS = 12;
/** What a variant is made of. Code for other kinds is left out of its shader, so do not put a WINDOW into a road or WATER into a car: roads are MATTE, GLOW and CUTOUT, land is MATTE and WATER, cars have everything but WATER and the textured kinds. */
export const PARTS = 20;
const c = (h: number) => new THREE.Color(h); // hex is sRGB, stored linear

/** What the player's own car gets instead of uSee: it never turns see-through, but for what stands on its roof (render/camera.ts). */
export const MINE = { value: new THREE.Vector4(0, 0, 0, 0) };
/** A usual car paint: x = how much flake sparkles, y = how metallic the colour is, z = clear coat, w = roughness under the coat. */
export const FINISH = { metallic: [.35, .62, 1, .26], solid: [0, 0, 1, .5], satin: [.25, .35, .12, .42], chrome: [0, 1, 1, .08] } as const;
/** Stands in until the city is there: a sampler of whole numbers must never look at an ordinary picture. */ const NO_PAL = new THREE.DataTexture(new Uint32Array(4), 1, 1, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); NO_PAL.internalFormat = 'RGBA32UI'; NO_PAL.needsUpdate = true;
export const U = {
  /** Colours, materials and normals of the pressed city (press.ts). */ uPal: { value: NO_PAL as THREE.DataTexture }, /** The standing props (world/stock.ts), which bring their own; 0 = an ordinary mesh with corners of its own. */ uStock: { value: null as THREE.Texture | null }, uStand: { value: null as THREE.Texture | null }, uStockN: { value: 0 },
  uGlowK: { value: 1 }, uTime: { value: 0 }, uWind: { value: 0.25 },
  uSunDir: { value: new THREE.Vector3(0.35, 0.8, 0.45).normalize() }, uSunCol: { value: c(0x7f93d8).multiplyScalar(0.55) },
  uAmbUp: { value: c(0x3a3f86).multiplyScalar(0.55) }, uAmbDn: { value: c(0x4a2f4a).multiplyScalar(0.35) },
  uSkyTop: { value: c(0x05081c) }, uSkyHor: { value: c(0x1c1a3e) }, uGlowCol: { value: c(0x9a5230).multiplyScalar(.6) },
  uFogDen: { value: 0.0021 }, /** How fast the haze thins out with height: morning mist lies in the street, the roofs stand out of it. */ uFogH: { value: .006 }, /** Low sun shining through daytime mist; black in clear weather. */ uMist: { value: c(0x000000) }, uNight: { value: 1 },
  /** How much lamps count: car lights, reflectors, studs, street lamps. 1 at night, 0 on a clear day, in between when mist makes everybody switch them on. */ uLit: { value: 1 }, uWet: { value: 0.55 }, uRain: { value: 0 }, uFlash: { value: 0 },
  /** How much sky every place sees (world/openness.ts). */ uOpen: { value: null as THREE.Texture | null }, uOpenRect: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLamp: { value: null as THREE.Texture | null }, uLampRect: { value: new THREE.Vector4(-1000, -1000, 1 / 2000, 1 / 2000) }, uLampK: { value: 1 },
  uTex: { value: null as THREE.Texture | null }, uCells: { value: Array.from({ length: LAYER_COUNT }, () => new THREE.Vector2(4, 4)) }, /** Fine grain laid over a surface near the camera (layers.ts): its layer, repeats along u and v, strength. */ uDet: { value: DETAIL.map((d) => new THREE.Vector4(...d)) },
  /** Photo colour, same layers as uTex: rgb * 2 multiplies the colour, a = height. Neutral grey until a real one is put here. */ uAlb: { value: null as THREE.Texture | null },
  /** Same layers: rg = normal (v up), b = roughness, a = shade in the cracks. */ uNrm: { value: null as THREE.Texture | null }, /** Which of the two are real pictures, 0 or 1 each. Set by gfx.ts. */ uMaps: { value: new THREE.Vector2(0, 0) },
  /** The surroundings (probe.ts). */ uEnv: { value: null as THREE.Texture | null }, /** Middle of the surroundings now; w = half width of the street in metres. */ uEnvP: { value: new THREE.Vector4(0, -999, 0, 24) }, /** Where each of the six sides was taken. */ uEnvC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, /** x = 1 when there is one, y = last level, z = reach in metres round the middle, w = strength. */ uEnvK: { value: new THREE.Vector4(0, 4, 60, 1) },
  uShA: { value: null as THREE.Texture | null }, uShB: { value: null as THREE.Texture | null },
  uShMA: { value: new THREE.Matrix4() }, uShMB: { value: new THREE.Matrix4() }, uShOn: { value: 1 }, /** x = dots of the near shadow map along one side, y = 1 for the soft filter (nine looks instead of four), z = same for the far one. */ uShN: { value: new THREE.Vector3(2048, 1, 1024) },
  uRefl: { value: null as THREE.Texture | null }, uReflB: { value: null as THREE.Texture | null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, /** 1 = this is the road mirror, 2 = one side of the surroundings. */ uMirror: { value: 0 }, uMirrorY: { value: 0 },
  uPLn: { value: 0 }, uPLp: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -999, 0, 1)) }, uPLc: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  /** Nearest street lamps: place, w = 1 / reach squared. */ uSLp: { value: Array.from({ length: MAX_SPARKS }, () => new THREE.Vector4(0, 999, 0, 1)) }, uSLc: { value: Array.from({ length: MAX_SPARKS }, () => new THREE.Vector3()) },
  /** Cars standing on the ground (vehicle/view.ts): x, z, cosine and sine of the heading. */ uBlobN: { value: 0 }, uBlobA: { value: Array.from({ length: MAX_BLOBS }, () => new THREE.Vector4(1e6, 1e6, 1, 0)) }, /** Half width, half length, height of the ground, strength. */ uBlobB: { value: Array.from({ length: MAX_BLOBS }, () => new THREE.Vector4(1, 2, 0, 0)) },
  uHeadP: { value: new THREE.Vector4(0, -999, 0, 0) }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, /** Sideways of uHeadD. */ uHeadS: { value: new THREE.Vector3(1, 0, 0) }, /** Strength of the beam on the world: lamps x uLit x brightness setting, 0 on a clear day and in the mirror pass. Set once per frame (gfx.ts). */ uHeadK: { value: 0 }, uHeadC: { value: c(0xfff3e2).multiplyScalar(2.2) },
  uCam: { value: new THREE.Vector3() }, /** The player's car, and 1 when whatever stands between it and the camera should turn see-through. */ uSee: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Crash Mode (modes/crash/camera.ts), all 0 elsewhere. A roof dissolves where one looks through it at the ground round the wreck: middle x and z of that place, y = height from which on things dissolve, w = its radius. */ uLid: { value: new THREE.Vector4(0, 0, 0, 0) }, /** x = height of the ground there, y = metres in front of the lens in which things dissolve. */ uLens: { value: new THREE.Vector2(0, 0) },
  /** Settings > Night brightness: own headlights, reflectors and the fill light on road and land. 1 = as designed. */ uNightK: { value: 1 },
  /** How much fine work: 0 = low (flat windows), 1 = as designed, 2 = ultra. */ uFine: { value: 1 }, /** Metres from the camera up to which surfaces have bumps. */ uBump: { value: 75 }, /** How far away the last blade of grass stands (world/turf.ts). */ uTurf: { value: 56 }, /** Light inside the cabins: 0 in the street, up to 1 in the garage (hall.ts), where one wants to see seats and wheel. */ uInside: { value: 0 },
} satisfies Record<string, THREE.IUniform>;

const COMMON = /* glsl */`
  uniform float uTime, uWind, uFogDen, uFogH, uNight, uLit, uWet, uRain, uFlash, uLampK, uShOn, uReflOn, uMirror, uMirrorY, uFine, uBump;
  uniform vec3 uSunDir, uSunCol, uAmbUp, uAmbDn, uSkyTop, uSkyHor, uGlowCol, uMist, uCam; uniform vec4 uSee, uLid; uniform vec2 uLens;
  uniform sampler2D uLamp; uniform vec4 uLampRect;
  vec3 toLin(vec3 s){ return s*(s*(s*.305306011+.682171111)+.012522878); }
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float lumi(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
  uniform sampler2D uOpen; uniform vec4 uOpenRect;
  /** Share of the sky that a point sees: 1 in the open, next to nothing in a tunnel. ground = height of the ground there */
  float skyAt(vec3 p, float ground){ vec4 o=texture2D(uOpen,(p.xz-uOpenRect.xy)*uOpenRect.zw); float s=mix(o.r,1.,(1.-o.a)*smoothstep(0.,o.g*63.75+.5,p.y-ground-1.)); /* under a roof it does not get lighter higher up */ return o.a>.02?mix(s,1.,o.a*smoothstep(-.3,.3,p.y+40.-o.b*255./o.a)):s; }
  vec4 lampAt(vec2 xz){ return texture2D(uLamp,(xz-uLampRect.xy)*uLampRect.zw); }
  /* The city was painted for coloured lamps. Real walls, ground and concrete are never darker than soot, never brighter than fresh plaster, and grey rather than violet. Colours that are believable already pass unchanged. */
  vec3 believable(vec3 a, float dark, float keep){ float m=max(a.r,max(a.g,a.b)), s=(m-min(a.r,min(a.g,a.b)))/max(m,1e-4), l=lumi(a);
    a=mix(a,vec3(max(a.r,a.g),max(a.r,a.g)*.985,max(a.r,a.g)*.97),smoothstep(.82,.35,s)*step(max(a.r,a.g),a.b)*.85);
    a=mix(vec3(lumi(a)),a,s>keep?(keep+(s-keep)*.42)/s:1.); float q=lumi(a); return a*(min(q+dark*exp(-q/dark),.75)/max(q,1e-4)); }
`;

const VERT = /* glsl */`
  #define MIDNIGHT
  attribute vec4 aCol; attribute vec4 aMat;
  #ifdef DETAIL
    attribute vec4 aCol2; varying vec2 vUv; flat varying float vLayer; varying vec3 vCol2; flat varying float vSeed;
  #endif
  #if defined(TERRAIN)&&defined(IFX) /* the land itself (terrain.ts): every corner knows a second look to blend into. uv = its two colours packed, aMat = kind, nearness of a road, its picture, its share */
    #define LAND
    varying vec3 vColB, vCol2B; varying vec2 vBlend; flat varying float vLayerB; vec3 unpack(float c){ return vec3(floor(c/65536.),mod(floor(c/256.),256.),mod(c,256.))/255.; }
  #endif
  #if defined(DETAIL)&&!defined(PROP)&&!defined(LAND) /* pieces of the city, 16 bytes a corner (render/press.ts). A mesh without these has corners of its own, as ever */
    #define PRESSED
    attribute vec4 aKeyA, aKeyB; uniform highp usampler2D uPal;
  #endif
  varying vec3 vCol, vN, vW; varying float vAo, vDmg; flat varying int vKind; varying vec3 vSurf; uniform float uTurf;
  #if defined(CAR)||defined(POD)||defined(PROP)
    flat varying float vHide;
  #endif
  ${COMMON}
  #ifndef DOUBLE_SIDED
    uniform mat4 uShMA, uShMB; varying vec3 vShA, vShB; /* place in the two shadow maps, a little off the surface. The light has no perspective, so this may be done per corner */
  #endif
  #if defined(CAR)||defined(POD)
    uniform vec3 uPiv[4]; uniform vec4 uCab2; flat varying vec4 vState; varying vec3 vO, vEye, vWh, vLd; /* place on the car, the eye seen from the car, place on its wheel, where lamp light comes from */
  #endif
  #ifdef CAR
    uniform mat4 uPart[${PARTS}]; uniform vec3 uPaintA, uPaintB; uniform vec4 uState; attribute float aDmg;
  #endif
  #ifdef POD
    attribute vec3 iPaintA, iPaintB; attribute vec4 iState; /* spin, steer, brake, seed */
  #endif
  #ifdef PROP
    #ifdef USE_INSTANCING_COLOR
      #define HAS_ICOL
    #endif
    #ifdef IFX
      attribute vec4 iFx; /* lamp on 0..1, extra sway, shrink 0..1, seed */
    #else /* the standing props of the whole city (world/stock.ts): no buffers of corners, only a list of numbers. Each says which prop and which corner of its shape, and both are looked up here */
      #define STOCK
      uniform highp sampler2D uStock, uStand; uniform highp int uStockN; vec3 bytes(float c){ return vec3(mod(c,256.),mod(floor(c/256.),256.),floor(c/65536.)); }
    #endif
    flat varying vec4 vState;
  #endif
  mat3 rotX(float a){ float s=sin(a), k=cos(a); return mat3(1.,0.,0., 0.,k,s, 0.,-s,k); }
  mat3 rotY(float a){ float s=sin(a), k=cos(a); return mat3(k,0.,-s, 0.,1.,0., s,0.,k); }
  void main(){
    vec3 p=position, n=normal; vec4 cCol=aCol, cMat=aMat;
    #ifdef DETAIL
      vec4 cCol2=aCol2; vec2 cUv=uv;
    #endif
    #ifdef PRESSED
      uvec4 k=uvec4(aKeyA.xz,aKeyB.xz)|(uvec4(aKeyA.yw,aKeyB.yw)<<16u); if((k.x&2097151u)>131072u){
        uint id=(k.y>>27u)|((k.z>>22u)<<5u)|((k.w>>30u)<<15u); uvec4 r=texelFetch(uPal,ivec2(id&255u,id>>8u),0);
        p=vec3(ivec3(uvec3(k.x&2097151u,(k.x>>21u)|(((k.y>>21u)&63u)<<11u),k.y&2097151u))-ivec3(1048576,20480,1048576))/512.;
        n=max(vec3(ivec3(uvec3(r.x>>24u,r.z>>24u,r.w&255u))-128)/127.,-1.);
        cCol=vec4(uvec4(r.x&255u,(r.x>>8u)&255u,(r.x>>16u)&255u,(k.w>>22u)&255u))/255.; cMat=vec4(uvec4(r.z&255u,(r.z>>8u)&255u,(r.z>>16u)&255u,0u)); cCol2=vec4(uvec4(r.y&255u,(r.y>>8u)&255u,(r.y>>16u)&255u,r.y>>24u));
        cUv=vec2(ivec2(k.zw&4194303u)-2097152)/4096.+vec2(ivec2(uvec2(r.w>>8u,r.w>>12u)&15u)-8)*512.; }
    #endif
    #ifdef STOCK
      vec3 dye=vec3(1.); vHide=0.; if(uStockN>0){
        int i=gl_VertexID/uStockN, v=gl_VertexID-i*uStockN; ivec2 at=ivec2((i%512)*2,i/512); vec4 a=texelFetch(uStand,at,0), b=texelFetch(uStand,at+ivec2(1,0),0); v+=int(a.w+.5);
        at=ivec2((v%512)*3,v/512); vec4 c=texelFetch(uStock,at,0), d=texelFetch(uStock,at+ivec2(1,0),0), e=texelFetch(uStock,at+ivec2(2,0),0); vec3 q=bytes(e.x); n=max((bytes(c.w)-128.)/127.,-1.);
        if(q.y>1.5){ /* a brush of a car wash turns, and swings out of the way of the car: it hangs from its upper end */ float t=uTime*4.6+a.x, x=cos(t), y=sin(t), k=clamp(1.-c.y*.36,0.,1.); vec2 o=a.xz-uSee.xz; float r=max(length(o),.01); c.xz=vec2(c.x*x+c.z*y,c.z*x-c.x*y); n.xz=vec2(n.x*x+n.z*y,n.z*x-n.x*y); o*=max(0.,2.7-r)/r*k*(1.6-.6*k); c.xz+=vec2(b.x*o.x-b.y*o.y,b.y*o.x+b.x*o.y); }
        p=vec3(b.x*c.x+b.y*c.z,length(b.xy)*c.y,b.x*c.z-b.y*c.x)+a.xyz; n=vec3(b.x*n.x+b.y*n.z,length(b.xy)*n.y,b.x*n.z-b.y*n.x);
        cCol=vec4(bytes(d.z),q.x)/255.; cMat=vec4(bytes(d.w),q.y); cCol2=vec4(bytes(e.y),q.z); cUv=d.xy; if(int(cMat.x+.5)==1) dye=vec3(floor(b.z/4096.)/4095.,mod(b.z,4096.)/4095.,fract(b.w)*2.);
        /* a part of a house that stands between the lens and the car is not there at all: a wall, a roof or a brush drawn in dots over the car looks like a fault. Its box, a little larger, against the line from the lens to the car */
        if(b.w>=1.&&uSee.w>.5&&uMirror<.5){ float k=1./dot(b.xy,b.xy), g=floor(b.w); vec3 h=vec3(mod(g,16.),mod(floor(g/16.),16.),floor(g/256.))*.2, A=cameraPosition-a.xyz, D=uSee.xyz-cameraPosition; A=vec3(b.x*A.x-b.y*A.z,0.,b.y*A.x+b.x*A.z)*k+vec3(0.,A.y*sqrt(k)-h.y,0.); D=vec3(b.x*D.x-b.y*D.z,0.,b.y*D.x+b.x*D.z)*k+vec3(0.,D.y*sqrt(k),0.);
          h+=vec3(.75,.35,.75); D+=step(abs(D),vec3(1e-4))*1e-4; vec3 l=-A/D, w=abs(h/D), t0=l-w, t1=l+w; float on=max(t0.x,max(t0.y,t0.z)), off=min(t1.x,min(t1.y,t1.z)); vHide=on<off&&off>0.&&on<.9?1.:-1.; } }
    #endif
    vKind=int(cMat.x+.5); vSurf=vec3(cMat.y/255., cMat.z/255., cMat.w); vCol=toLin(cCol.rgb); vAo=cCol.a; vDmg=0.;
    #ifdef STOCK
      vCol*=dye;
    #elif defined(PROP)
      vHide=0.;
    #endif
    #if defined(CAR)||defined(POD)
      int part=int(cMat.w+.5); vO=p; vWh=vec3(9.); if(part>=10&&part<=13&&dot(uPiv[0],uPiv[0])>0.) vWh=p-uPiv[part-10];
      /* the ring that stands for spokes in a blur (tools/blender/wheel_blur.py): folded away into the hub until the wheel turns fast */
      #ifdef CAR
        float turns=uCab2.z;
      #else
        float turns=mod(iState.w,16.)/15.;
      #endif
      if(vWh.x<8.&&vKind==${Kind.METAL}&&cMat.z>245.&&cMat.z<254.&&turns<.5) p=uPiv[part-10];
    #endif
    #ifdef CAR
      mat4 pm=uPart[part]; p=(pm*vec4(p,1.)).xyz; n=mat3(pm)*n; vDmg=aDmg; vState=uState;
      if(vKind==1) vCol*=uPaintA; else if(vKind==2) vCol*=uPaintB;
    #endif
    #ifdef POD
      vState=iState;
      if(part>=10&&part<=13){ int w=part-10; vec3 o=uPiv[w]; p-=o; float r=iState.x; mat3 R=rotX(-r); if(w<2) R=rotY(iState.y)*R; p=R*p+o; n=R*n; }
      if(vKind==1) vCol*=iPaintA; else if(vKind==2) vCol*=iPaintB;
    #endif
    #ifdef PROP
      vState=vec4(1.,0.,0.,0.);
      #ifdef IFX
        vState=iFx; p*=1.-iFx.z;
      #endif
      #ifdef HAS_ICOL
        if(vKind==1) vCol*=instanceColor;
      #endif
    #endif
    vec4 w=vec4(p,1.);
    #ifdef USE_INSTANCING
      w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
    #endif
    w=modelMatrix*w; n=mat3(modelMatrix)*n;
    #if defined(CAR)||defined(POD)
      vHide=0.; if(uMirror<.5&&dot(uSee.xyz,uSee.xyz)>0.){ vec4 mid=vec4(0.,.6,0.,1.);
        #ifdef USE_INSTANCING
          mid=instanceMatrix*mid;
        #endif
        mid=modelMatrix*mid; vec3 sa=mid.xyz-cameraPosition, sb=uSee.xyz-cameraPosition; float L=length(sb), st=dot(sa,sb)/(L*L), sd=length(cross(sa,sb))/L;
        /* a car is there or it is not: these edges are short, so one that keeps pace with you is not drawn in dots for seconds */ vHide=uSee.w>.5&&uLens.y<=0.?smoothstep(1.78,1.58,sd)*smoothstep(-.11,-.05,st)*smoothstep(.66,.62,st):0.; vHide=max(vHide,smoothstep(2.7,2.4,length(sa))); }
    #endif
    #if defined(CAR)||defined(POD)
      { mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
          M=M*instanceMatrix;
        #endif
        vEye=(cameraPosition-M[3].xyz)*mat3(M)/max(dot(M[0].xyz,M[0].xyz),1e-6);
        /* the lamp map gets brighter towards the lamp: that is the side its light comes from */
        vLd=vec3(0.,1.,0.); if(uNight>0.&&uMirror<.5){ float a=lumi(lampAt(w.xz).rgb), x=lumi(lampAt(w.xz+vec2(2.2,0.)).rgb)-lumi(lampAt(w.xz-vec2(2.2,0.)).rgb), z=lumi(lampAt(w.xz+vec2(0.,2.2)).rgb)-lumi(lampAt(w.xz-vec2(0.,2.2)).rgb); vLd=vec3(x,.55*a+.02,z)/(a+.05); } }
    #endif
    if(vKind==${Kind.FOLIAGE}||vKind==${Kind.FLAG}||(vKind==${Kind.CUTOUT}&&vSurf.y>.02)){
      float k=vKind==${Kind.FLAG}?vSurf.y:vSurf.y; float t=uTime*(1.4+uWind*3.)+w.x*.35+w.z*.27;
      w.xyz+=vec3(sin(t),.25*sin(t*1.7),cos(t*.8))*k*(.10+uWind*.55);
    }
    #if defined(TERRAIN)&&!defined(IFX)
      if(vKind==${Kind.CUTOUT}){ /* turf.ts: far plants sink into the ground, each at its own distance. The bare ground under them has their colour */ float far=uTurf*(.42+.58*cCol2.r/255.); w.y-=cCol2.g*.0121*smoothstep(far*.74,far,distance(w.xz,cameraPosition.xz)); }
    #endif
    #ifdef DETAIL
      vUv=cUv; vSeed=floor(cMat.w+.5)*7.31+floor(cCol2.r*.38+.5); vLayer=cCol2.a; vCol2=toLin(cCol2.rgb/255.);
      #ifdef ROAD
        if(vKind==${Kind.MATTE}){ vCol=believable(vCol,.066,mix(.22,1.,smoothstep(.10,.26,max(vCol.r,vCol.g)))); /* painted lines keep their yellow */ vCol2=believable(vCol2,.040,.25); }
      #elif defined(TERRAIN)
        if(vKind==${Kind.MATTE}){ vCol=believable(vCol,.030,.60); vCol2=believable(vCol2,.026,.60); }
      #else
        if(vKind==${Kind.MATTE}||vKind==${Kind.WINDOW}||vKind==${Kind.FOLIAGE}||vKind==${Kind.FLAG}||vKind==${Kind.METAL}){ float keep=vKind==${Kind.FOLIAGE}?.9:vKind==${Kind.METAL}?.40:.52; vCol=believable(vCol,.026,keep); vCol2=believable(vCol2,.022,keep); }
      #endif
    #endif
    #ifdef LAND
      vColB=believable(toLin(unpack(cUv.x)),.030,.60); vCol2B=believable(toLin(unpack(cUv.y)),.026,.60); vBlend=vec2(cMat.w,cMat.y)/255.; vLayerB=cMat.z; vSurf=vec3(.05,0.,0.);
    #endif
    vW=w.xyz; vN=n;
    #ifndef DOUBLE_SIDED
      { vec3 off=n*inversesqrt(max(dot(n,n),1e-12)); vShA=(uShMA*vec4(vW+off*.07,1.)).xyz; vShB=(uShMB*vec4(vW+off*.4,1.)).xyz; }
    #endif
    gl_Position=projectionMatrix*viewMatrix*w;
    #ifdef STOCK
      if(vHide>.5&&projectionMatrix[2][3]<-.5) gl_Position=vec4(2.,2.,2.,1.); /* its shadow stays: light looks straight, not in perspective */
    #endif
    #if (defined(CAR)||defined(POD))&&!defined(GLASSY)
      if(vKind==${Kind.LENS}) gl_Position=vec4(2.,2.,2.,1.); /* a clear cover is drawn with the panes or not at all */
    #endif
  }
`;

const FRAG = /* glsl */`
  precision highp float; precision highp sampler2DShadow; precision highp samplerCube; precision mediump sampler2DArray;
  varying vec3 vCol, vN, vW; varying float vAo, vDmg; flat varying int vKind; varying vec3 vSurf;
  #if defined(CAR)||defined(POD)||defined(PROP)
    flat varying float vHide;
  #endif
  ${COMMON}
  const float PI=3.14159265;
  #ifdef DETAIL
    uniform sampler2DArray uTex, uAlb, uNrm; uniform vec2 uCells[${LAYER_COUNT}], uMaps; uniform vec4 uDet[${LAYER_COUNT}]; varying vec2 vUv; flat varying float vLayer; varying vec3 vCol2; flat varying float vSeed;
  #endif
  #if defined(TERRAIN)&&defined(IFX)
    #define LAND
    varying vec3 vColB, vCol2B; varying vec2 vBlend; flat varying float vLayerB;
    /* one picture of the ground, z times as big as life. Rock hangs on the side that looks at you, its beds level but for a gentle fold; everything else lies flat */
    float gLod; /* how fine the ground is drawn here, log2 of metres per dot, both directions together. Set once per dot; with it all looks at the ground need no gradients, which are slow on every chip */
    vec4 look(sampler2DArray T, vec2 uv, float l, float r){ return textureLod(T,vec3(uv,l),max(0.,gLod+log2(float(textureSize(T,0).x)*r))); }
    vec4 groundOf(sampler2DArray T, float l, float z, vec3 n){
      if(abs(l-13.)<.5){ vec2 a=abs(n.xz); float k=smoothstep(.43,.57,a.x/(a.x+a.y+.001)), r=1./(9.*z), y=vW.y+2.1*sin(vW.x*.031+1.4*sin(vW.z*.023)); vec4 o=vec4(0.);
        if(k<1.) o+=(1.-k)*look(T,vec2(vW.x,y+vW.z*.12)*r,13.,r);
        if(k>0.) o+=k*look(T,vec2(vW.z,y+vW.x*.12)*r,13.,r);
        float top=smoothstep(.66,.77,n.y); if(top>0.) o=mix(o,look(T,vec2(vW.x+vW.z*.3,vW.z-vW.x*.3)*r,13.,r),top); return o; }
      float s=z*(l<2.?8.:l<4.?5.:abs(l-37.)<.5?3.:7.); return look(T,vW.xz/s,l,1./s); }
    /* bumps of the ground: the picture's sideways lean, laid on the land */
    vec3 lean(float l, vec3 n, vec4 t){ vec2 q=t.xy*2.-1.; if(abs(l-13.)<.5){ vec2 a=abs(n.xz); float k=smoothstep(.36,.64,a.x/(a.x+a.y+.001)); return n+vec3(q.x*(1.-k),q.y,q.x*k); } return n+vec3(q.x,0.,q.y); }
    /* One look of the land: its colours, the fine grain of the photo close by, and and further away the same photo nearly five times as big, so that nothing repeats and a hillside is no flat sheet.
       dry = how much of the grass is straw */
    vec3 soil(float l, vec3 c, vec3 c2, float dry, vec3 n, float dist, out vec4 t){
      if(l<.5){ t=vec4(.5,0.,0.,0.); return c; } t=groundOf(uTex,l,1.,n); if(abs(l-15.)<.5) c2=mix(c2,vec3(.275,.212,.105),dry); vec3 a=mix(c*t.r*2.,c2*(t.r*1.4+.3),t.g);
      if(uMaps.x>.5&&uMirror<.5){ float near=smoothstep(58.,26.,dist); vec3 p=vec3(0.); if(near<1.) p+=(1.-near)*groundOf(uAlb,l,4.7,n).rgb*2.; if(near>0.){ /* close by: every blade and pebble, dark between them */ vec4 h=groundOf(uAlb,l,1.,n); p+=near*h.rgb*(1.16+(1.6*h.a-.70)*step(14.5,l))*1.72; } a*=p; } return a; }
  #endif
  #if defined(CAR)||defined(POD)||defined(PROP)
    flat varying vec4 vState;
  #endif
  uniform sampler2DShadow uShA, uShB; uniform vec3 uShN;
  #ifdef DOUBLE_SIDED
    uniform mat4 uShMA, uShMB; /* the back of a leaf looks the other way: worked out here */
  #else
    varying vec3 vShA, vShB;
  #endif
  uniform sampler2D uRefl, uReflB; uniform mat4 uReflM;
  uniform int uPLn; uniform vec4 uPLp[${MAX_LIGHTS}]; uniform vec3 uPLc[${MAX_LIGHTS}];
  uniform vec4 uHeadP; uniform vec3 uHeadD, uHeadS, uHeadC; uniform float uNightK, uHeadK;
  uniform samplerCube uEnv; uniform vec4 uEnvP, uEnvK; uniform vec3 uEnvC[6];
  uniform float uOwn; /* written into alpha: how much this surface moves with the world behind the car. 0 = keep it sharp when the picture blurs with speed */

  #if defined(CAR)||defined(POD)
    varying vec3 vO, vEye, vWh, vLd; uniform vec4 uFinish, uCab, uCab2; uniform float uInside; uniform vec4 uSLp[${MAX_SPARKS}]; uniform vec3 uSLc[${MAX_SPARKS}];
    /* a direction that lies on the surface, given on the car, as it lies in the world now (wheels turn, doors open) */
    vec3 toWorld(vec3 e, vec3 fx, vec3 fy){ float a=dot(fx,fx), b=dot(fx,fy), d=dot(fy,fy), x=dot(fx,e), y=dot(fy,e), k=1./max(a*d-b*b,1e-20); return dFdx(vW)*((d*x-b*y)*k)+dFdy(vW)*((a*y-b*x)*k)+vec3(1e-9); }
    vec3 hash3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
  #else
    uniform int uBlobN; uniform vec4 uBlobA[${MAX_BLOBS}], uBlobB[${MAX_BLOBS}];
    /* the ground under a car gets next to no light from the sky or from lamps: 1 = open, 0 = right below it */
    float open_(vec3 w){ float o=0.; for(int i=0;i<uBlobN;i++){ vec2 d=w.xz-uBlobA[i].xy; if(dot(d,d)>64.) continue; vec4 B=uBlobB[i]; float h=abs(w.y-B.z); if(h>.7) continue;
      vec2 e=abs(vec2(d.x*uBlobA[i].z-d.y*uBlobA[i].w,d.x*uBlobA[i].w+d.y*uBlobA[i].z))-B.xy; float s=length(max(e,0.))+min(max(e.x,e.y),0.); float k=clamp(.5-s*1.15,0.,1.); o=max(o,B.w*k*k*(3.-2.*k)*(1.-h*1.2)); } return 1.-min(o,.93); }
  #endif
  #ifdef CAR
    uniform vec3 uChar; /* burnt at the bonnet 0..1, burnt all over 0..1, still glowing 0..1 */ uniform float uRim; /* a thin bright edge, as if a lamp stood behind it: one's own wreck in Crash Mode, so that one finds it in the dark. 0 = none */
    float vn2(vec2 p){ vec2 i=floor(p), f=p-i; f*=f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
    /* cracked glass: thin straight rays from the hit, each with one kink, short straight links between them, a dull crushed spot in the middle. A few of them catch the light, most are a grey hair. x = lines, y = how much of the pane is dull */
    vec2 cracks(vec2 q, float dmg, vec3 e){
      vec2 g=floor(q/.78), h=vec2(hash(g+3.7),hash(g+9.1)), d=q-(g+.26+.48*h)*.78; float r=length(d), px=max(fwidth(q.x)+fwidth(q.y),.0006)*.5, n=15.+floor(h.x*9.), a=(atan(d.y,d.x)/6.2832+h.y)*n, id=floor(a), rnd=hash(vec2(id,h.x*31.)), r2=hash(vec2(id,h.y*17.+5.)), f=a-id-.5;
      f+=(r2-.5)*.66*max(0.,1.-(.03+.09*rnd)/max(r,.001)); float ang=6.2832/n, side=abs(f)*r*ang, w=max(.0007,px*.55), thin=min(1.,.0016/px), L=(.05+.34*rnd*rnd)*(.45+dmg);
      float ray=smoothstep(w*1.6,w*.4,side)*smoothstep(L,L*.8,r), rc=r*cos(f*ang)/.034+rnd*2.3, j=floor(rc), link=smoothstep(w*1.6,w*.4,abs(rc-j-.5)*.034)*step(.62,hash(vec2(j,id+h.x*9.)))*smoothstep(.17,.10,r/(.45+dmg));
      float flash=pow(.5+.5*sin(rnd*44.+dot(e,vec3(31.,19.,37.))),10.); float crush=vn2(q*260.)*.6+vn2(q*90.)*.4;
      return vec2(max(ray*(.22+.95*flash),link*(.16+.6*flash*r2))*thin+smoothstep(.016*(.4+dmg),.0,r)*.35*crush,smoothstep(.10*(.3+dmg),.01,r)*.30*(.4+crush)); }
  #endif

  /* nine looks that add up to an even tent five dots wide: soft edges, and nothing crawls when the camera moves */
  float tent(sampler2DShadow m, vec3 p, float n){ float t=1./n; vec2 uv=p.xy*n, b=floor(uv+.5), f=uv+.5-b; b=(b-.5)*t;
    vec3 wx=vec3(4.-3.*f.x,7.,1.+3.*f.x), wy=vec3(4.-3.*f.y,7.,1.+3.*f.y), ox=vec3((3.-2.*f.x)/wx.x-2.,(3.+f.x)/7.,f.x/wx.z+2.)*t, oy=vec3((3.-2.*f.y)/wy.x-2.,(3.+f.y)/7.,f.y/wy.z+2.)*t; float s=0.;
    s+=wy.x*dot(wx,vec3(texture(m,vec3(b+vec2(ox.x,oy.x),p.z)),texture(m,vec3(b+vec2(ox.y,oy.x),p.z)),texture(m,vec3(b+vec2(ox.z,oy.x),p.z))));
    s+=wy.y*dot(wx,vec3(texture(m,vec3(b+vec2(ox.x,oy.y),p.z)),texture(m,vec3(b+vec2(ox.y,oy.y),p.z)),texture(m,vec3(b+vec2(ox.z,oy.y),p.z))));
    s+=wy.z*dot(wx,vec3(texture(m,vec3(b+vec2(ox.x,oy.z),p.z)),texture(m,vec3(b+vec2(ox.y,oy.z),p.z)),texture(m,vec3(b+vec2(ox.z,oy.z),p.z)))); return s/144.; }
  float shadow(vec3 w, vec3 n){
    if(uShOn<.5||uMirror>.5) return 1.;
    #ifdef DOUBLE_SIDED
      vec3 a=(uShMA*vec4(w+n*.07,1.)).xyz, b=(uShMB*vec4(w+n*.4,1.)).xyz;
    #else
      vec3 a=vShA, b=vShB;
    #endif
    vec2 e=abs(a.xy-.5); float m=max(e.x,e.y), near=0., k=0.;
    if(m<.488&&a.z<1.){ k=smoothstep(.488,.455,m);
      if(uShN.y>.5&&uNight<.5&&distance(w,cameraPosition)<28.) near=tent(uShA,a,uShN.x); else { float t=1./uShN.x; near=(texture(uShA,vec3(a.xy+vec2(-.7,-.35)*t,a.z))+texture(uShA,vec3(a.xy+vec2(.35,-.7)*t,a.z))+texture(uShA,vec3(a.xy+vec2(.7,.35)*t,a.z))+texture(uShA,vec3(a.xy+vec2(-.35,.7)*t,a.z)))*.25; }
      if(k>=1.) return near; }
    e=abs(b.xy-.5); float far=max(e.x,e.y)>.49||b.z>1.?1.:texture(uShB,b);
    return mix(far,near,k); /* one map melts into the other */
  }

  /* ---- highlights. D and V of GGX for a light in direction L; r = roughness as one sees it, 0..1 */
  float ggx(vec3 N, vec3 V, vec3 L, float r){ vec3 H=normalize(L+V); float nh=max(dot(N,H),0.), lh=max(dot(L,H),.08), a=max(r*r,.0035), a2=a*a; vec3 NxH=cross(N,H); float one=dot(NxH,NxH), d=a/(one+nh*nh*a2); return d*d/PI*(.25/(lh*lh*(r+.5))); }
  /* the picture of a street lamp in clear lacquer or glass: a small bright dot with a soft edge, 1 in its middle. a = its size, bigger where the surface bends within a dot of the picture */
  float spark(vec3 N, vec3 V, vec3 L, float a){ float nh=max(dot(N,normalize(L+V)),1e-3), n2=nh*nh; return exp(-(1.-n2)/(n2*a*a)); }
  /* how much of an even surrounding a rough surface throws back */
  vec3 envF(vec3 f0, float r, float nv){ vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 AB=vec2(-1.04,1.04)*a+q.zw; return f0*AB.x+AB.y; }
  float occl(float nv, float ao, float r){ float o=clamp(pow(nv+ao,exp2(-16.*r-1.))-1.+ao,0.,1.);
    #if defined(CAR)||defined(POD)
      o*=min(1.,pow(ao,1.45)*1.3); /* inside a wheel, a grille or a panel gap there is only more car to be seen */
    #endif
    return o; }

  /* What a mirror at w sees in direction r, without the cube picture: sky, city glow, lamps above, lit road below. g = height of the ground there. Far away and on slow phones. */
  vec3 envAt(vec3 w, vec3 r, float rough, float g){
    float h=max(r.y,0.), pk=0.; vec3 sky=mix(uSkyHor,uSkyTop,smoothstep(0.,mix(.27,.55,uNight),h)), lamps=vec3(0.), ground=uAmbUp*.12;
    if(uNight>0.){
      sky+=uGlowCol*exp(-h*9.)*.5*uNight;
      float dist=min((r.y>=0.?max(1.,g+7.5-w.y):max(.15,w.y-g))/max(abs(r.y),.07),46.);
      vec3 L=lampAt(w.xz+r.xz*dist).rgb*uLampK*uNight; pk=max(L.r,max(L.g,L.b)); ground+=L*.10;
      lamps=L*(mix(pk*pk*1.9,.40,rough)*exp(-dist*.03)*1.3); lamps/=1.+max(0.,max(lamps.r,max(lamps.g,lamps.b))-1.2)*.5;
    }
    if(uNight<1.){
      if(uNight<.9){ float cs=sin(r.x*4.+r.z*2.6+sin(r.z*5.+uTime*.05))*sin(r.z*3.-r.x*1.7+1.7); sky=mix(sky,uSkyHor*.4+uSkyTop*.35+uSunCol*.20,(1.-uNight)*smoothstep(.0,.75,cs)*smoothstep(.08,.35,h)*.5); }
      ground+=(uSunCol*.06+uAmbUp*.04)*(1.-uNight);
    }
    return mix(ground,sky*(1.-.35*pk)+lamps,smoothstep(-.06-.3*rough,.06+.3*rough,r.y));
  }
  /* Where to look in the cube picture for what a mirror at w sees along r: on to the road, or to the houses on both sides of the street, and from there back to where the picture was taken.
     So a lamp or a sign stays where it is while the car drives on, and its reflection slides over the bonnet. */
  vec3 envLook(vec3 w, vec3 r){
    vec2 o=w.xz-uEnvP.xz; float a=dot(r.xz,r.xz)+1e-5, b=dot(o,r.xz), c=dot(o,o)-uEnvP.w*uEnvP.w, t=70.; if(c<0.) t=min(t,(-b+sqrt(b*b-a*c))/a);
    if(r.y<-.01) t=min(t,max(w.y-uMirrorY,.05)/-r.y);
    vec3 d=w+r*t-uEnvP.xyz, m=abs(d); int s=m.x>=m.y&&m.x>=m.z?(d.x>0.?0:1):m.y>=m.z?(d.y>0.?2:3):(d.z>0.?4:5); vec3 l=w+r*t-uEnvC[s]; if(vKind==${Kind.WATER}) l.y=max(l.y,.05*length(l.xz)); /* the sides of the cube are taken one after the other: over the sea, where a glance hits the horizon, one side would show sky and the next one water, with a torn edge between them. Water mirrors what stands above it */ return l; }
  /* What lacquer mirrors, as a camera sees it: dark things darker, so that a horizon and a row of houses can be read in a door. Below the clear layer lies colour, and it shows through everything
     but lamps and the sun: the sky on a red roof is a deep red one, never a pink veil. alb = the paint */
  vec3 lacq(vec3 e, vec3 alb){ float l=max(lumi(e),1e-4), m=max(alb.r,max(alb.g,alb.b)); e*=clamp(pow(l/mix(.55,.30,uNight),mix(.75,.45,uNight)),.18,1.25); return mix(e,e*(alb+.004)/(m+.004),.68*smoothstep(mix(5.,2.4,uNight),mix(1.6,.6,uNight),l)); }
  float envLevel(float r){ return max(0.,uEnvK.y-4.)*smoothstep(.0,.1,r)+(r<.4?r*5.:2.+(r-.4)*2.85); }
  /* The surroundings for a surface of this roughness: the cube picture near the camera's subject, the guess everywhere else */
  vec3 around(vec3 w, vec3 r, float rough, float g){
    if(uEnvK.x>.5){ float k=smoothstep(uEnvK.z,uEnvK.z*.7,distance(w.xz,uEnvP.xz)); if(k>0.){ vec3 e=textureLod(uEnv,envLook(w,r),min(envLevel(rough),uEnvK.y-1.)).rgb*uEnvK.w; return k<1.?mix(envAt(w,r,rough,g),e,k):e; } }
    return envAt(w,r,rough,g); }

  /* Your own headlights. Where a place lies in the beam: x = strength (0 = outside, by day or in the mirror: then nothing more is worked out),
     y = how far ahead of the lamps (cosine), z = how far to the side, w = distance. d = direction from the lamps. */
  vec4 inBeam(vec3 w, out vec3 d){
    d=w-uHeadP.xyz; float r=length(d); if(uHeadK<=0.||r>330.) return vec4(0.); d/=max(r,.01); float ahead=dot(d,uHeadD), high=d.y-uHeadD.y; if(ahead<.45||high>.24) return vec4(0.);
    return vec4(uHeadK*smoothstep(.24,.05,high),ahead,abs(dot(d,uHeadS))-.075,r); }
  /* what anything that throws light straight back (paint, reflectors) returns */
  float beamBack(vec4 b){ return b.x*smoothstep(.45,.88,b.y)*smoothstep(3.,16.,b.w)*smoothstep(330.,230.,b.w); }
  /* holes without a pattern: every dot of the picture has its own number from 0 to 1, a new one in every picture, and unlike its neighbours' (so no lumps and no rows). Only asked for where something fades */
  float holes(){ vec2 p=floor(gl_FragCoord.xy)+mod(floor(uTime*60.),64.)*vec2(37.,17.); float v=hash(p)-(hash(p+vec2(1.,0.))+hash(p-vec2(1.,0.))+hash(p+vec2(0.,1.))+hash(p-vec2(0.,1.)))*.25; return 1./(1.+exp(-5.27*v)); }

  #ifdef DETAIL
    /* the picture's own axes on the surface: metres in the world for one whole repeat along u and v */
    void axes(out vec3 T, out vec3 B){ vec3 px=dFdx(vW), py=dFdy(vW); vec2 ux=dFdx(vUv), uy=dFdy(vUv); float d=ux.x*uy.y-ux.y*uy.x; d=abs(d)<1e-12?1e-12:d; T=(px*uy.y-py*ux.y)/d; B=(py*ux.x-px*uy.x)/d; }
  #endif
  #if defined(DETAIL)&&!defined(ROAD)&&!defined(TERRAIN)
    /* A room behind every pane. f = place in the cell 0..1, d = way of the eye into it (cells per metre along u and v, metres inward), returns what is seen there when its light is on */
    vec3 room(vec2 f, vec3 d, vec2 id, float seed, vec3 lampc){
      float h=hash(id+seed*1.31), h2=hash(id.yx+seed*2.17), h3=hash(id*1.7+seed+4.), deep=3.2+3.*h; vec3 r=vec3(d.xy,max(d.z,.02)/deep);
      vec2 t2=(step(0.,r.xy)-f)/(r.xy+vec2(r.x<0.?-1e-4:1e-4,r.y<0.?-1e-4:1e-4)); float t=min(min(t2.x,t2.y),1./r.z); vec3 q=vec3(f+r.xy*t,r.z*t);
      vec3 wall=mix(vec3(.62,.59,.54),mix(vec3(.45,.50,.56),vec3(.60,.46,.34),h2),h3*.7), col=wall; float lit=.55;
      if(t2.y<=t2.x&&t2.y*r.z<1.){ if(r.y>0.){ col=vec3(.72); vec2 g=abs(fract(vec2(q.x*2.,q.z*deep*.55))-.5); lit=.8+5.*step(max(g.x-.30,g.y-.13),0.); } else { col=vec3(.20,.17,.15)*(.6+.8*h2); lit=.8; } }
      else if(t2.x*r.z<1.) lit=.62*(.7+.5*q.y); else { lit=.9*(.55+.5*q.y); /* furniture against the back wall */ float n=floor(q.x*4.); if(q.y<.18+.34*hash(vec2(n,h*37.))) col=vec3(.10,.085,.075)+.12*vec3(h2,h3,h)*step(.6,hash(vec2(n,h2*91.))); }
      vec3 o=col*lampc*lit*mix(1.05,.55,q.z);
      if(h3>.70) o=mix(o,mix(vec3(.62,.58,.50),vec3(.45,.48,.52),h)*lampc*.42*(.85+.15*step(.5,fract(f.y*26.))),smoothstep(-.01,.01,f.y-(.15+.75*h2))); /* a blind, half way down */
      return o; }
  #endif
  #ifdef GLASSY
    /* 1 where one looks through this pane and out of another one: two dark sheets instead of one. Same box as in cabin() below */
    float twoPanes(vec3 p, vec3 d){ vec3 i=1./(abs(d)+vec3(1e-3)); float t=max(min(((d.x>0.?-p.x:p.x)+uCab2.x)*i.x,min((d.y>0.?uCab.y+.05-p.y:p.y-uCab.x+.55)*i.y,(d.z>0.?uCab.w-p.z:p.z-uCab.z)*i.z)),0.); return smoothstep(-.06,.06,p.y+d.y*t-uCab.x)*smoothstep(.15,.5,t); }
  #endif
  #if (defined(CAR)||defined(POD))&&!defined(GLASSY)
    /* Behind dark glass, without drawing it: seats, the door on the far side, and the street through the window over there. Seen from the car itself (metres). uCab: door line, roof, front and back end of the glass; uCab2.x = half width */
    vec3 cabin(vec3 p, vec3 d, vec3 wd, float g, vec3 fill){
      vec3 i=1./(abs(d)+vec3(1e-3)); float hw=uCab2.x, tx=(d.x>0.?hw-p.x:p.x+hw)*i.x, ty=(d.y>0.?uCab.y+.05-p.y:p.y-uCab.x+.55)*i.y, tz=(d.z>0.?uCab.w-p.z:p.z-uCab.z)*i.z, t=max(min(tx,min(ty,tz)),.02); vec3 q=p+d*t;
      vec3 back=vec3(.013)+vec3(.030,.022,.015)*uNight*smoothstep(1.5,.0,abs(q.z-uCab.z)) /* the instruments light the cabin a little */+fill*.022; float through=d.y*t+p.y>uCab.x&&t<ty?1.:0.; if(through>.5) back=around(vW+wd*t,wd,.32,g)*mix(.16,.34,uNight); else back*=1.+1.5*smoothstep(uCab.x-.5,uCab.x,q.y);
      for(int k=0;k<2;k++){ float z=mix(uCab.z,uCab.w,k==0?.50:.80), s=(z-p.z)/(abs(d.z)<1e-3?1e-3:d.z); if(s>.0&&s<t+.02){ vec3 e=p+d*s; vec2 o=vec2(abs(e.x)-hw*.52,e.y-uCab.x); float head=length(max(abs(o-vec2(0.,.10))-vec2(.10,.05),0.))-.035, seat=length(max(abs(o-vec2(0.,-.30))-vec2(.20,.27),0.))-.05; float m=smoothstep(.012,-.012,min(head,seat)); back=mix(back,(vec3(.014,.0135,.013)+fill*.016)*(.6+.8*smoothstep(-.4,.15,o.y)),m);
        if(k==0){ /* somebody drives: helmet and shoulders on the left */ vec2 u=vec2(e.x+hw*.52,e.y-uCab.x); float him=min(length(u-vec2(0.,.17))-.125,length(max(abs(u-vec2(0.,-.16))-vec2(.13,.10),0.))-.09); back=mix(back,(u.y>.05?vec3(.075,.074,.070):vec3(.020,.021,.024))*(.35+1.5*min(lumi(fill),1.)),smoothstep(.010,-.010,him)); } } }
      return back; }
  #endif

  void main(){
    #if !defined(ROAD)&&!defined(TERRAIN)
      #if defined(CAR)||defined(POD)
        /* another car between the lens and yours is taken out as a whole, softly (vHide, worked out per car). In a crash cars stay whole: only what would cut through the lens goes. The player's own car (uSee 0,0,0) is never touched */
        if(vHide>0.&&uMirror<.5&&holes()<vHide) discard;
      #else
      /* see through whatever stands between the camera and the player's car: holes, and nothing at all in the middle. The edge is short and what is gone is gone to the last dot: a hundredth that stays is a grid of dots over the whole picture */
      bool ground=vN.y>.7&&vW.y<uSee.y+.1;
      #ifdef PROP
        ground=ground||vHide<-.5; /* parts of houses are there or they are not (vertex shader) */
      #endif
      if(uSee.w>.5&&uMirror<.5&&vKind!=${Kind.WATER}&&!ground){ vec3 sa=vW-cameraPosition, sb=uSee.xyz-cameraPosition; float st=dot(sa,sb)/dot(sb,sb);
        #ifdef PROP
          /* chairs, cones and crates stay whole, they are gone in a moment anyway. A tree is wider than the car: a bigger window, and nothing at all right in front of the lens */
          if(length(cross(sa,sb))/length(sb)<1.5&&holes()<smoothstep(2.6,2.1,length(sa))) discard;
          float wide=1.25*step(uSee.y+.9,vW.y), far=.90;
        #else
          float wide=mix(.8,1.2,step(uSee.y+.6,vW.y)), far=.82;
        #endif
        if(st>.01&&st<far){ float sr=(.45+1.25*min(st,1.))*wide, sd=length(cross(sa,sb))/(length(sb)*max(st,1.));
        if(sd<sr&&holes()<smoothstep(sr,sr*.82,sd)) discard; } }
      /* the same screen of holes, bigger: whatever comes close to the lens of a crash, and the roof the wreck lies under or flies over (from there its top looks like ground, a white plain over half of the picture) */
      if(uLens.y>0.&&uMirror<.5&&vKind!=${Kind.WATER}&&(!ground||(uLid.w>0.&&vW.y>uLid.y))&&dot(uSee.xyz,uSee.xyz)>0.){ vec3 la=vW-cameraPosition;
        #ifdef PROP
          float gone=1.-smoothstep(min(uLens.y,2.6)*.72,min(uLens.y,2.6)*.86,length(la));
        #else
          float gone=1.-smoothstep(uLens.y*.72,uLens.y*.86,length(la));
        #endif
          if(uLid.w>0.&&vW.y>uLid.y&&la.y<-.01){ float on=length(vW.xz-uLid.xz)*.62+step(uLid.y+4.5,vW.y)*99.; gone=max(gone,1.-smoothstep(uLid.w*.82,uLid.w*.94,min(on,length(cameraPosition.xz+la.xz*((uLens.x-cameraPosition.y)/la.y)-uLid.xz)))); }
        if(holes()<gone) discard; }
      #endif
    #endif
    vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 Ng=N; float drops=0., hid=0.; /* hid = how much of the opening lies in the shadow of its own edge */
    float cover=1.; vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; int kind=vKind; float day=1.-uNight; vec3 hd; vec4 hb=inBeam(vW,hd);
    vec4 lm=lampAt(vW.xz); float sky=skyAt(vW,lm.a), deck=texture2D(uOpen,(vW.xz-uOpenRect.xy)*uOpenRect.zw).a, cave=day*max(smoothstep(.20,.06,sky),deck*smoothstep(.50,.24,sky)), lit=max(uNight,cave); /* in tunnels the lamps burn all day */
    /* what the surface is made of */
    vec3 alb=vCol, emit=vec3(0.); float gloss=vSurf.x, rough=-1., metal=0., f0=.04, coat=0., ao=vAo, wetMask=0., pane=0., leaf=0.; bool real=false; /* real = colour of a lamp, a sign or a car: leave it alone */
    #if defined(CAR)||defined(POD)
      vec3 eO=normalize(vEye-vO); float px=dist*.0016+1e-5; vec3 nBase=N; float flakes=0.; vec3 inner=vec3(0.); float fk=0.; real=true;
      /* flat coordinates on whichever side of the body this is, so scratches, cracks, soot and weave stay put and never smear */
      vec3 fx=dFdx(vO), fy=dFdy(vO), on=abs(cross(fx,fy)); vec2 sO=on.x>max(on.y,on.z)?vO.zy:on.y>on.z?vO.zx+7.3:vO.xy+3.1; px=max(length(fx),length(fy))+1e-6;
    #endif
    #ifdef CAR
      if(vDmg>.02){ vec3 fN=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fN,V)<0.) fN=-fN; N=normalize(mix(N,fN,clamp(vDmg*.4,0.,.20))); nBase=N; } /* the folds bring their own faces (vehicle/damage.ts): the flat triangle only sharpens them */
    #endif

    #ifdef LAND
      { { vec3 gx=dFdx(vW), gy=dFdy(vW); gLod=.25*log2((dot(gx,gx)+1e-12)*(dot(gy,gy)+1e-12)); } vec2 q=vW.xz; bool live=uMirror<.5; float gap=(1.-vBlend.y)*32., m=vBlend.x, w=0., wide=smoothstep(35.,120.,dist);
        /* the noise of nature: a photo of stones laid out over whole hillsides. n1 = clumps of a few metres, n2 = patches of twenty, n3 = whole meadows */
        vec4 s1=look(uAlb,q/53.,37.,1./53.); float n1=s1.a, n2=look(uAlb,q.yx/293.+.37,37.,1./293.).a, n3=.5+.5*sin(q.x*.0117+1.9*sin(q.y*.0093+.4))*cos(q.y*.0131+1.1*sin(q.x*.0079));
        float dry=smoothstep(.28,.70,n3*.42+n2*.50+(n1-.5)*.22+.5*smoothstep(.95,.72,N.y)-.30*N.z*uSunDir.y/* the side away from the noon sun stays green */-.35*smoothstep(1.,.72,sky)/* and so do the hollows */); vec4 ta, tb; alb=soil(vLayer,vCol,vCol2,dry,N,dist,ta); gloss=max(gloss,ta.a); float rock=step(abs(vLayer-13.),.5), loose=step(13.5,vLayer);
        if(m>.003){ /* a torn line where two looks meet: sharp round rock, soft between grass, sand and earth */
          vec3 b=soil(vLayerB,vColB,vCol2B,dry,N,dist,tb); float rb=step(abs(vLayerB-13.),.5), any=max(rock,rb), e=mix(.2,.07,any), x=m+((n1-.5)*.50+(tb.r+ta.r-1.)*.55)*min(1.,6.*m*(1.-m)); w=smoothstep(.5-e,.5+e,x);
          alb=mix(alb,b,w); gloss=mix(gloss,max(.05,tb.a),w); rock=mix(rock,rb,w); loose=mix(loose,step(13.5,vLayerB),w); ao*=1.-.30*any*exp(-(x-.5)*(x-.5)*160.); }
        /* light and dark that is wider than any picture */ alb*=(.90+.20*n2)*mix(1.,.90+.20*n1,wide);
        /* where it is too steep for soil the rock comes through, broken stone below it: the shape of the hill decides, not a stain */
        { float s=Ng.y+(n1-.5)*.20, bare=smoothstep(.775,.70,s)*(1.-rock)*step(.5,vLayer), scree=smoothstep(.87,.78,s)*(1.-rock)*step(.5,vLayer); if(scree>.01){ vec3 stone=mix(vCol,vec3(lumi(vCol)),.45); alb=mix(alb,stone*(.62+.5*n1),scree*.55); if(bare>.01){ alb=mix(alb,stone*(live&&uMaps.x>.5?groundOf(uAlb,13.,4.7,N).rgb*2.:vec3(1.))*.95,bare*.9); rock=max(rock,bare*.85); } } }
        if(live){
          if(gap<10.&&loose>.02&&dist<220.){ /* crushed stone along the tarmac, thrown out by the wheels and thinning into the land */
            float v=loose*smoothstep(1.,.15,(gap-1.)/4.2+(n1-.5)*1.1); if(v>.01){ alb=mix(alb,mix(vec3(.205,.188,.162),vCol,.5)*groundOf(uTex,37.,1.,N).r*groundOf(uAlb,37.,1.,N).rgb*4.,v*.92); ao*=1.-.2*v; } }
          /* scrub: dark round bushes over open country, dense in the hollows of the noise, none beside a road. Close by they are only darker growth, the real ones stand there */
          float grow=(abs(mix(vLayer,vLayerB,step(.5,w))-15.)<.5?1.:.5*loose*smoothstep(4.,10.,vW.y))*smoothstep(5.,15.,gap)*smoothstep(.55,.78,N.y);
          if(grow>.02){ float cover=grow*(.34+.62*smoothstep(.34,.62,n2)), s=smoothstep(-.02,.17,n1-(1.-cover*.78)); s*=mix(.45,.92,wide); if(day>.3&&wide>.02&&dist<700.&&uFine>.5){ /* the bushes throw their shadow down the slope, away from the sun */ float n1b=look(uAlb,(q+uSunDir.xz*min(1.9/max(uSunDir.y,.25),4.))/53.,37.,1./53.).a; alb*=1.-.42*day*wide*smoothstep(smoothstep(.0,.3,s),1.,smoothstep(-.02,.17,n1b-(1.-cover*.78))); } if(s>.01){ alb=mix(alb,mix(mix(vec3(.034,.043,.018),vec3(.095,.102,.046),s1.g*1.3),alb*vec3(.62,.68,.60),.55-.55*step(14.5,mix(vLayer,vLayerB,step(.5,w)))),s); if(dist<700.&&wide>.02){ vec2 u=look(uNrm,q/53.,37.,1./53.).xy*2.-1.; N=normalize(N+vec3(u.x,0.,u.y)*(1.7*s*wide)); } } }
          if(uMaps.y>.5){ float l=w>.5?vLayerB:vLayer, k=smoothstep(uBump,uBump*.5,dist); if(l>.5){ rough=.92; if(k>0.){ vec4 nm=groundOf(uNrm,l,1.,N); N=normalize(mix(N,lean(l,N,nm),k)); rough=mix(.92,nm.b,k); ao*=mix(1.,nm.a,k); }
            if(rock>.3&&dist<900.&&uFine>.5){ vec4 nm=groundOf(uNrm,13.,4.7,N); N=normalize(mix(N,lean(13.,N,nm),.8*rock)); ao*=mix(1.,nm.a,.8*rock); } } } }
        /* where the waves were a moment ago the sand is dark and shines */ float tide=smoothstep(-.75,-1.55,vW.y+(n1-.5)*.5)*loose; alb*=1.-.52*tide; if(tide>.01) rough=mix(rough<0.?.9:rough,.24,tide);
      }
    #elif defined(DETAIL)
      if(vLayer>.5||kind==${Kind.WINDOW}){
        float L=floor(vLayer+.5); vec4 t=texture(uTex,vec3(vUv,L));
        if(kind==${Kind.SCREEN}||kind==${Kind.CUTOUT}){
          #ifdef PROP
            cover=clamp((t.a-.42)/max(fwidth(t.a),.03)+.5,0.,1.); if(cover<.12) discard; /* soft edges of leaves: the share of the dot that is leaf becomes a share of its samples (alphaToCoverage below) */
          #else
            if(t.a<.42) discard;
          #endif
          #ifndef TERRAIN
            if(kind==${Kind.CUTOUT}&&vSurf.y>.02&&dist>3.){ vec3 flat3=cross(dFdx(vW),dFdy(vW)); if(abs(dot(flat3,V))<.17*length(flat3)) discard; } /* a twig seen from its thin side is a green sword: gone */
          #endif
          vec3 pic=toLin(t.rgb); alb=pic*vCol; real=true;
          if(kind==${Kind.SCREEN}){ emit=pic*vCol*vSurf.y*(.12+2.1*uNight); alb*=mix(.85,.35,uNight); }
          else if(vSurf.y>.02){ /* leaves (they sway): no two twigs have the same green, and close by each leaf has its own bend */ leaf=1.; { float k=smoothstep(34.,8.,dist); f0=.016*k; gloss*=k; } /* the shine of single leaves: only close by, or a whole crown would gleam like wax */ float v=sin(vW.x*.71+1.7*sin(vW.z*.53+vW.y*.4))*cos(vW.z*.67-vW.x*.21+vW.y*.5); alb*=1.+vec3(.22,.12,.05)*v; alb=mix(vec3(lumi(alb)),alb,.86)*vec3(1.01,.95,1.); /* leaves in the sun are never the most colourful thing in a street */
            #ifdef TERRAIN
              alb*=2.; leaf=.55; /* turf: straw is brighter than its picture, and lets less light through than a leaf */
            #endif

            if(uMaps.y>.5&&uMirror<.5&&dist<30.){ vec3 T, B; axes(T,B); vec2 b=texture(uNrm,vec3(vUv,L)).xy*2.-1.; N=normalize(N+(T/max(length(T),1e-5)*b.x+B/max(length(B),1e-5)*b.y)*smoothstep(30.,12.,dist)*1.6); } }
        } else {
          vec3 ph=uMaps.x>.5&&uMirror<.5?texture(uAlb,vec3(vUv,L)).rgb*2.:vec3(1.); /* what the photo adds: grain, stains, and the colours of the rooms behind windows */
          alb*=t.r*2.; alb=mix(alb,vCol2*(t.r*1.4+.3),t.g)*ph; gloss=max(gloss,t.a); if(vLayer>18.5&&vLayer<22.5) alb=mix(alb,vec3(.9,.87,.8),smoothstep(.72,.92,t.b)*(1.-uNight)); /* painted shop names by day */
          #if !defined(ROAD)&&!defined(TERRAIN)&&!defined(PROP)
            if(abs(Ng.y)<.5&&uMirror<1.5){ /* weather, sun and paint of other years: along a street walls get lighter and darker, warmer and colder, no faster than from house to house */ float q=vW.x+vW.z*.31, z=vW.z-vW.x*.27, a=sin(q*.083+1.9*sin(z*.047)+vSeed*.9)*cos(z*.071+1.3*sin(q*.039)), b=sin(q*.049-z*.061+vSeed*1.7); alb*=(1.+.17*a)*mix(vec3(.955,1.,1.055),vec3(1.05,1.,.93),.5+.5*b); }
          #endif
          bool bumps=uMaps.y>.5&&uMirror<.5&&dist<uBump; vec3 T, B; bool rooms=kind==${Kind.WINDOW}&&uFine>.5&&uMirror<.5; if(bumps||rooms) axes(T,B);
          if(bumps){ vec4 nm=texture(uNrm,vec3(vUv,L)); float k=smoothstep(uBump,uBump*.5,dist)*(1.-t.b*step(1.,float(kind==${Kind.WINDOW}))); vec2 q=(nm.xy*2.-1.)*k;
            vec4 dt=uDet[int(L)]; float n2=dt.w*smoothstep(uBump*.19,3.,dist); if(n2>0.){ vec3 du=vec3(vUv*dt.yz,dt.x); alb*=mix(vec3(1.),texture(uAlb,du).rgb*texture(uTex,du).r*4.,n2*.8); vec4 dn=texture(uNrm,du); q+=(dn.xy*2.-1.)*n2; nm.a*=mix(1.,dn.a,n2); }
            N=normalize(T/max(length(T),1e-5)*q.x+B/max(length(B),1e-5)*q.y+N*sqrt(max(.05,1.-dot(q,q)))); rough=mix(1.-gloss*.85,nm.b,k); ao*=mix(1.,nm.a,k); }
          if(kind==${Kind.WINDOW}){
            vec2 cells=uCells[int(L)], cu=vUv*cells, cell=floor(cu); float h=hash(cell+vSeed), h2=hash(cell.yx*1.7+3.1+vSeed), s0=.14+.42*vSurf.y, on=step(1.-s0,h), size=max(fwidth(cu.x),fwidth(cu.y)); vec2 fw=fwidth(vUv);
            /* office white, warm living rooms, now and then the cold light of a screen */
            vec3 tint=h2<.52?vec3(1.,.62,.30):h2<.74?vec3(1.,.82,.56):h2<.90?vec3(.60,.80,1.):h2<.95?vec3(1.,.42,.55):vec3(.36,.60,1.); float amt=.35+.75*h2*h2;
            if(L<7.5&&L>4.5||L>35.5){ /* offices: lights go on by the floor or by the wing, mostly dimmed, now and then somebody works late */
              float f1=hash(vec2(cell.y*1.31+3.,vSeed+7.)), b1=hash(vec2(floor(cell.x/(L>35.5?8.:5.))+.7,cell.y)+vSeed*1.9+11.), all_=step(1.-s0*.34,f1), wing=step(1.-s0*.62,b1); on=max(max(all_,wing),step(1.-s0*.12,h)); float w=all_>.5?fract(f1*37.):wing>.5?fract(b1*37.):h2;
              tint=w<.45?vec3(1.,.84,.62):w<.8?vec3(.70,.86,1.):vec3(1.,.68,.38); amt=(max(all_,wing)>.5?(w>.86?.80:.20+.24*w):.55)*(.85+.3*h); }
            on=mix(on,s0*.5,smoothstep(.45,1.1,size)); /* from far away a tower is one even glimmer, not a mosaic */
            pane=t.b;
            #if !defined(ROAD)&&!defined(TERRAIN)
              if(rooms&&pane>.02&&dist<uBump){ /* the pane lies a hand and a half deep in the wall. Looked at once more from where the sun comes in (without sun: from above): where there is wall, the opening throws its shadow on the glass */
                float inS=dot(uSunDir,Ng); vec3 to=day>.3&&inS>.05?uSunDir*(min(.30/inS,.90)):vec3(0.,.27,0.); vec2 way=vec2(dot(to,T)/dot(T,T),dot(to,B)/dot(B,B)); hid=pane*smoothstep(uBump,uBump*.55,dist)*(1.-textureLod(uTex,vec3(vUv+way,L),max(0.,log2(max(fw.x,fw.y)*float(textureSize(uTex,0).x)+1e-6)-.8)).b); }
              if(rooms&&pane>.02){ float flat_=smoothstep(.12,.34,size); vec3 r=vec3(.42)*(.7+.6*h)*ph;
                if(flat_<1.){ vec3 D=-V; float inw=max(dot(D,-Ng),.02); vec3 d=vec3(dot(D,T)/dot(T,T)*cells.x,dot(D,B)/dot(B,B)*cells.y,inw); r=mix(room(fract(cu),d,cell,vSeed,vec3(1.)),r,flat_); }
                emit+=r*tint*pane*(on*uNight*amt*2.1*(1.-.35*hid)+day*(.055+.10*on)*(1.-.72*hid)); /* by day a glimpse of the room */
              } else emit+=ph*tint*pane*on*uNight*amt*.62;
            #else
              emit+=ph*tint*pane*on*uNight*amt*.62;
            #endif
            alb=mix(alb,vec3(.034,.036,.039),pane*.92); ao*=1.-.78*hid; rough=mix(rough<0.?1.-gloss*.8:rough,.05,pane); f0=mix(f0,L>35.5||L>6.5&&L<7.5?.20:.085,pane); /* the panes of towers carry a thin mirror coat */
          } else emit+=ph*mix(vCol2,vec3(1.,.82,.58),.55)*t.b*(vSurf.y*1.5+.45)*max(.10+.95*uNight,vLayer>18.5&&vLayer<22.5?.5*smoothstep(.72,.92,t.b):0.);
          #ifdef ROAD
            wetMask=t.a;
          #endif
        }
      }
    #endif

    #if !defined(ROAD)&&!defined(TERRAIN)
    #if defined(CAR)||defined(POD)
    if(kind==${Kind.PAINT}||kind==${Kind.PAINT2}){
      #ifdef CAR
        vec4 fin=uFinish;
      #else
        const vec4 fin=vec4(${FINISH.metallic.join(',')});
      #endif
      coat=fin.z; metal=fin.y; rough=fin.w; flakes=fin.x;
      /* looked at from the side the colour goes through more lacquer: deeper and richer. Straight on the flakes throw it back, brighter */
      float nv0=max(dot(N,V),0.), edge=(1.-nv0)*(1.-nv0)*metal; alb=mix(alb,alb*alb*1.15+alb*.18,edge*.9)*(1.+.22*metal*nv0*nv0);
      #ifdef CAR
        if(vDmg>.02){ /* hit metal: paint cracks off in ragged flakes, dark primer at the edge, bare steel and long scratches inside */
float s1=vn2(sO*vec2(2.6,15.)), s2=vn2(sO*vec2(6.,88.)+5.), s3=vn2(sO*vec2(23.,31.)+9.), fold=smoothstep(.10,.55,length(dFdx(vN))+length(dFdy(vN)))*smoothstep(9.,3.,dist), q=vDmg*.60+(s1-.5)*.60+(s2-.5)*.46+(s3-.5)*.20+fold*.10; /* scratches run along the car, folds lose their paint first */ float worn=smoothstep(.24,.52,q), bare=smoothstep(.565,.60,q);
          alb=mix(alb,alb*.62+vec3(.012,.011,.011),worn*.6*(1.-bare)); alb=mix(alb,vec3(.085,.081,.078),smoothstep(.535,.565,q)*(1.-bare)); alb=mix(alb,vec3(.36,.355,.35)*(.35+.85*s2*s2+.2*s1),bare); coat*=1.-worn; flakes*=1.-worn; rough=mix(rough,.55,worn); rough=mix(rough,.34+.3*s1,bare); metal=mix(metal*(1.-worn),.95,bare); }
      #endif
    }
    else if(kind==${Kind.METAL}){ metal=1.; rough=max(.05,1.-gloss*.92); alb=min(alb*1.08+.01,vec3(.92)); }
    else if(kind==${Kind.GLASS}||kind==${Kind.LENS}){ coat=1.; rough=.5; alb=vec3(0.);
      #ifdef CAR
        if(vDmg>.04&&kind==${Kind.GLASS}){ vec2 cr=cracks(sO,min(1.,vDmg*1.3),eO)*min(1.,vDmg*2.); fk=min(1.,cr.x+cr.y); alb=vec3(.60,.65,.68)*cr.x+vec3(.24,.26,.27)*cr.y; }
      #endif
    }
    else if(kind==${Kind.CARBON}){ /* threads 2 mm wide, over two, under two; each lies round, so half of them catch the light */
      coat=1.; metal=.35; rough=.38; float k=smoothstep(.0016,.0005,px); vec2 q=sO/.0021, c=floor(q); float up=step(2.,mod(c.x+c.y,4.)); vec2 s=fract(q)-.5; float bend=up>.5?s.x:s.y; vec3 e=on.x>max(on.y,on.z)?(up>.5?vec3(0.,0.,1.):vec3(0.,1.,0.)):on.y>on.z?(up>.5?vec3(0.,0.,1.):vec3(1.,0.,0.)):(up>.5?vec3(1.,0.,0.):vec3(0.,1.,0.)), A=k>0.?normalize(toWorld(e,fx,fy)):vec3(0.);
      alb=mix(vec3(.048,.049,.053),vec3(.018,.018,.021)+vec3(.082,.084,.090)*up*(1.-bend*bend*3.),k); nBase=normalize(N+A*bend*.55*k); }
    else if(kind==${Kind.GRILLE}){ /* honeycomb with a dark hole behind every cell */
      float cs=(vSurf.y>.01?vSurf.y*255.:12.)*.001; vec2 lean=(on.x>max(on.y,on.z)?eO.zy:on.y>on.z?eO.zx:eO.xy), q=sO/cs, s=vec2(1.,1.7320508);
      vec2 a=mod(q,s)-s*.5, b=mod(q-s*.5,s)-s*.5, g=dot(a,a)<dot(b,b)?a:b; vec2 e=abs(g); float d=.5-max(e.x,dot(e,vec2(.5,.8660254))), w=px/cs, bar=smoothstep(.13+w,.13-w*.5,d), melt=smoothstep(.35,.9,w);
      a=mod(q-lean*.9,s)-s*.5; b=mod(q-lean*.9-s*.5,s)-s*.5; g=dot(a,a)<dot(b,b)?a:b; e=abs(g); float d2=.5-max(e.x,dot(e,vec2(.5,.8660254))), in_=smoothstep(.18,.06,d2);
      bar=mix(bar,.42,melt); alb=mix(vec3(.004)+.012*in_*(1.-melt),vec3(.032),bar); ao=mix(ao*.25,max(ao,.72),bar); rough=mix(.9,.32,bar); f0=.05*bar; }
    else if(kind==${Kind.DISC}){ /* turned on a lathe: rings, and a highlight that is drawn out into two fans */
      metal=1.; alb=mix(alb,vec3(.60,.59,.58),.6); rough=.30; float R=length(vWh.yz); if(vWh.x<8.&&R>.01){ vec3 out_=normalize(toWorld(vec3(0.,vWh.yz/R),fx,fy)), along=cross(N,out_); float k=smoothstep(.0014,.0004,px), ring=(hash(vec2(floor(R*800.),3.))-.5)*k;
        N=normalize(N+out_*ring*.18); N=normalize(mix(N,normalize(V-along*dot(V,along)),.45)); alb*=.9+.3*ring; } }
    else if(kind==${Kind.CABIN}){ rough=.92; f0=.03; ao*=.42; float k=smoothstep(.004,.001,px); alb=min(alb,vec3(.35)); alb*=1.-.25*k*hash(floor(sO*700.)); }
    else if(kind==${Kind.RUBBER}){ rough=.86; f0=.036; alb=mix(min(alb,vec3(.055)),vec3(.041,.040,.039),.7); /* worn and dusty: black tyres would vanish in the shadow under the car */
      if(vWh.x<8.){ float R=length(vWh.yz), th=atan(vWh.y,vWh.z), k=smoothstep(.010,.0025,px); if(vSurf.y<.5){ /* tread: long grooves round the tyre, slanted cuts at the shoulders */
          float x=vWh.x, a=th*R; float g=smoothstep(.0045,.0028,abs(abs(x)-.022))+smoothstep(.0045,.0028,abs(abs(x)-.062)); float cut=fract((a+abs(x)*.55*sign(x))/.032), side=smoothstep(.026,.034,abs(x)); g=max(g,smoothstep(.10,.06,abs(cut-.5))*side*.9); g=max(g,smoothstep(.05,.03,abs(fract(a/.064)-.5))*(1.-side)*.8); g=min(g,1.)*k; alb*=1.-.75*g; ao*=1.-.7*g; f0*=1.-g; rough=.80; }
        else { /* side wall: fine ribs near the rim and the shoulder, a smooth band with raised blocks between them */ float rib=sin(R*2400.)*k*smoothstep(.0011,.0006,px); /* finer than a dot: gone, or the tyre shimmers */ vec2 r=vWh.yz/max(R,.01); float band=0.; if(k>0.){ /* raised lettering, six times round: OVERKILL. Four by five dots a letter; it reads the right way round on both sides */ const int ABC[8]=int[8](0x69996,0x99966,0xF8E8F,0xE9EA9,0x9ACA9,0x66666,0x8888F,0x8888F); float q=th*(vO.x>0.?1.:-1.)*21.01+66., cell=mod(floor(q),22.), v=(fract(R*22.)-.24)/.52; ivec2 g=ivec2(int(fract(q)*5.),int((1.-v)*5.)); if(cell<8.&&g.x<4&&v>0.&&v<1.) band=float((ABC[int(cell)]>>(19-g.y*4-g.x))&1); } alb*=1.+.22*rib+.35*band*k; rough=.74-.12*band*k; } } }
    else if(kind==${Kind.MATTE}){ rough=1.-gloss*.92; f0=.045; coat=gloss>.8?1.:0.; if(coat>0.) rough=.5; }
    else
    #else
    if(kind==${Kind.PAINT}||kind==${Kind.PAINT2}){ real=true; float k=smoothstep(.25,.62,gloss); coat=.8*k; rough=mix(.85,.45,k); /* painted wood and cloth are matt, enamel shines */ }
    else if(kind==${Kind.METAL}){ metal=1.; rough=max(.12,1.-gloss*.85); alb=min(alb*1.25+.03,vec3(.9)); }
    else if(kind==${Kind.GLASS}){ f0=.07; rough=.05; alb*=.25; real=true; }
    else
    #endif
    #endif
    #ifndef TERRAIN
    if(kind==${Kind.GLOW}){ float fl=1.; real=true;
      #ifdef PROP
        fl=vState.x;
      #endif
      emit=vCol*vSurf.y*(1.9+2.6*vSurf.y*vSurf.y)*mix(.16,1.,max(uLit,cave))*fl; if(vSurf.y<.58&&hb.x>0.) emit*=1.+1.3*beamBack(hb); /* whatever glows only faintly is a reflector: studs, posts, chevron boards */ }
    #endif
    #if !defined(ROAD)&&!defined(TERRAIN)
    else if(kind==${Kind.HEAD}||kind==${Kind.TAIL}){ real=true;
      #if defined(CAR)||defined(POD)
        #ifdef CAR
          float lampOn=vState.x, br=vState.y;
        #else
          float lampOn=step(-.5,vState.z), br=max(0.,vState.z); /* -1 = a wreck, lights out */
        #endif
        float broken=step(.35,vDmg); emit=(kind==${Kind.HEAD}?vCol*(13.*lampOn*mix(.42,1.,uLit)):mix(vCol*vCol/max(max(vCol.r,vCol.g),.05),vec3(1.,.010,.004),step(vCol.g*3.,vCol.r))*((1.35+6.6*br)*lampOn*mix(.6,1.,uLit)))*(1.-broken); alb*=.5; rough=.25;
      #else
        emit=vCol*vSurf.y*5.;
      #endif
    }
    #endif
    if(kind==${Kind.FOLIAGE}) leaf=1.; if(leaf>.5) alb=mix(alb,vec3(lumi(alb)),.35*uNight)*mix(1.,.62,uNight); /* by lamp light a tree is a dark, grey green */
    #if defined(DETAIL)&&!defined(ROAD)
    if(kind==${Kind.WATER}){ real=true; f0=.02; vec2 q=vW.xz; float t=uTime, sh=vSurf.y; vec2 g=vec2(cos(q.x*.21+t*.9)+cos(q.x*.13+q.y*.17-t*.7),cos(q.y*.19-t*.8)+cos(q.y*.12-q.x*.2+t*.6))*.018;
      /* ripples: the bumps of a photo of stones, soft and slow, three sizes drifting across each other. Far out they melt into a rougher shine */
      if(uMirror<.5&&uMaps.y>.5){ float lod=log2(max(dist,1.)*.6); g+=(textureLod(uNrm,vec3(q/43.+vec2(t*.006,t*.011),37.),max(2.6,lod-2.4)).xy*2.-1.)*.30+(textureLod(uNrm,vec3(q.yx/17.-vec2(t*.021,t*.013),37.),max(2.6,lod-1.)).xy*2.-1.)*.24+(textureLod(uNrm,vec3(q/5.3+vec2(t*.05,-t*.036),37.),max(2.2,lod+.6)).xy*2.-1.)*.20; }
      g*=(1.+uRain*.5)*mix(1.,.45,smoothstep(40.,500.,dist)); N=normalize(vec3(g.x,1.,g.y)); rough=mix(.07,.24,smoothstep(20.,420.,dist)); vec3 back=reflect(-V,N); /* from far off one sees the fronts of the waves, and they mirror the sky higher up, not the haze */ back.y=max(back.y,.02)+.20*smoothstep(15.,220.,dist); N=normalize(normalize(back)+V);
      /* cat's paws: where a gust runs over it, the water is darker */ if(uMirror<.5&&uMaps.x>.5){ float gust=uFine<.5?.5:textureLod(uAlb,vec3(q/vec2(420.,170.)+t*.0016,37.),2.5).a; rough=mix(rough*.75,rough*1.5,smoothstep(.3,.7,gust)); ao*=.72+.5*gust; }
      /* what comes back out of the water: nearly black green far out, over the sand at the edge the sand itself */
      alb=mix(vec3(.007,.036,.054),vec3(.078,.108,.086),sh*sh)*(1.-.62*uNight); emit+=alb*sh*.05*uNight;
      if(sh>.004){ /* two lines of foam roll in, torn into lace, and a rim of it where the water ends */
        float n=.5, lace=.5; if(uMaps.x>.5){ n=textureLod(uAlb,vec3(q/29.+t*.004,37.),2.).a; lace=texture(uAlb,vec3(q/4.7+vec2(.0,t*.018),37.)).a*.62+texture(uAlb,vec3(q.yx/1.9-t*.013,37.)).a*.38; }
        float ph=fract((1.-sh)*2.1+t*.06+(n-.5)*.7), line=smoothstep(.0,.03,ph)*smoothstep(.34,.03,ph)*smoothstep(.10,.55,sh), edge=smoothstep(.80,.97,sh+(n-.5)*.18+.02*sin(t*.55+q.x*.13));
        float foam=smoothstep(.60,.86,lace+line*.42+edge*.42-.14)*max(step(.001,line),edge); alb=mix(alb,vec3(.52,.54,.53),foam*.92); rough=mix(rough,.85,foam); N=normalize(mix(N,vec3(0.,1.,0.),foam*.7)); emit+=foam*vec3(.014,.017,.020)*uNight; } }
    #endif

    alb=min(alb,vec3(.78));
    if(rough<0.) rough=1.-gloss*.88;
    #ifdef CAR
      /* fire: soot creeps back from the bonnet with a brown edge of blistered paint; a blast leaves a black shell with thin seams that still glow */
      float soot=0.; if(uChar.x+uChar.y>.01){ float n=.55*vn2(sO*2.3)+.30*vn2(sO*6.7+3.)+.15*vn2(sO*19.); float s=max(uChar.y,uChar.x*smoothstep(1.3,-1.5,vO.z)); s=smoothstep(.0,.42,s*1.42-n*.74); soot=s;
        float ash=.6*vn2(sO*3.7+11.)+.4*vn2(sO*11.+2.); alb=mix(alb,vec3(.20,.10,.06)*(.5+n),min(1.,s*(1.-s)*3.4)); alb=mix(alb,mix(vec3(.012,.011,.012),mix(vec3(.046,.036,.031),vec3(.066,.063,.064),n),smoothstep(.40,.95,ash))*(kind==${Kind.GLASS}?.35:1.),s*.95); rough=mix(rough,.92,s); coat*=1.-.94*s; metal*=1.-.8*s; flakes*=1.-s; emit*=1.-.92*s;
        float glow1=smoothstep(.50,.92,1.-ash)*smoothstep(1.5,.35,vO.y); emit+=(vec3(.55,.07,.006)*glow1*glow1*glow1+vec3(2.2,.55,.07)*smoothstep(.030,.0,abs(n-.5))*glow1*glow1)*(.75+.25*sin(uTime*6.+vO.z*4.))*uChar.z*uChar.z*s; }
    #endif

    /* rain: dark where it soaks in, and a film of water on top */
    float wetUp=uWet*smoothstep(.35,.9,Ng.y);
    #if !defined(CAR)&&!defined(POD)
      if(kind!=${Kind.WATER}&&kind!=${Kind.SCREEN}&&kind!=${Kind.GLOW}){
        #ifdef ROAD
          alb*=1.-.34*wetUp;
        #else
          alb*=1.-.38*wetUp*rough; rough=mix(rough,.34,wetUp*.62);
        #endif
      }
    #endif
    #if defined(CAR)||defined(POD)
      /* rain on lacquer and glass: a darker colour, and beads of water that bend what is mirrored in them. They sit still, a few run down the sides */
      float soaked=smoothstep(.62,.88,uWet); /* a damp night (.5 to .6) is no rain: no beads then */ if(soaked>0.&&coat>.3&&vWh.x>8.&&uMirror<.5){ alb*=1.-.24*soaked; float k=soaked*smoothstep(.0058,.0024,px); /* beads smaller than two dots were red and black speckle */ if(k>.01){ float run=step(on.y,max(on.x,on.z)); vec2 u=sO/.017; u.y+=run*uTime*uRain*1.6*step(.86,hash(vec2(floor(u.x),3.))); vec2 g=floor(u), c=(vec2(hash(g+7.),hash(g+13.))-.5)*.5, d=fract(u)-.5-c; float w=hash(g), q=length(d)/(.13+.25*w);
        if(w>.30&&q<1.){ drops=k; vec2 t=d/(.13+.25*w)*k; vec3 e=on.x>max(on.y,on.z)?vec3(0.,t.y,t.x):on.y>on.z?vec3(t.y,0.,t.x):vec3(t.x,t.y,0.); N=normalize(N+normalize(toWorld(e+vec3(1e-5),fx,fy))*length(t)*.55); } } }
      /* above some twelve turns a second a rim is a disc: spokes and gaps melt into one shade */
      #ifdef CAR
        float whirl=uCab2.z;
      #else
        float whirl=mod(vState.w,16.)/15.;
      #endif
      if(whirl>.01&&vWh.x<8.&&kind!=${Kind.RUBBER}){ whirl*=.86; vec3 nO=normalize(cross(fx,fy)+vec3(1e-12)), eA=vec3(vO.x<0.?-1.:1.,0.,0.), ax=normalize(toWorld(eA-nO*dot(eA,nO),fx,fy)+Ng*abs(dot(eA,nO))); /* the axle: the part of it that lies on this face, and the part that stands on it */ N=normalize(mix(N,ax,whirl)); alb=mix(alb,vec3(.17,.172,.178)*(.75+.5*smoothstep(.10,.28,length(vWh.yz))),whirl); if(vSurf.y>.96&&vSurf.y<.995&&kind==${Kind.METAL}){ float R=length(vWh.yz); alb*=mix(.42,.22+.42*hash(vec2(floor(R*70.),5.)),smoothstep(.006,.002,px)); } /* rings where spokes are wide, dark between them */ metal=mix(metal,.55,whirl); rough=mix(rough<0.?.5:rough,.42,whirl); ao=mix(ao,.62,whirl); coat*=1.-whirl; }
    #endif
    #ifdef ROAD
      float paint=uLit>0.||day>0.?smoothstep(.22,.42,max(alb.r,alb.g)):0.; /* lines and arrows are full of glass beads */
    #endif

    #if (defined(CAR)||defined(POD))&&!defined(GLASSY)
      /* nothing on a car is blacker than a tyre: behind a lost bumper or an open door there are panels, not a hole */
      if(kind!=${Kind.GLASS}&&kind!=${Kind.PAINT}&&kind!=${Kind.PAINT2}&&max(alb.r,max(alb.g,alb.b))<.034) alb+=vec3(.030,.030,.032)*(1.-max(alb.r,max(alb.g,alb.b))/.034);
      if(kind!=${Kind.GLASS}) ao=max(ao,kind==${Kind.PAINT}||kind==${Kind.PAINT2}?.16:.30);
      /* what lies inside the car sees the sky only through dark panes */
      if(kind!=${Kind.PAINT}&&kind!=${Kind.PAINT2}&&kind!=${Kind.GLASS}&&vWh.x>=8.){ vec3 q=vec3(uCab2.x-.03-abs(vO.x),min(vO.y-uCab.x+.75,uCab.y-.02-vO.y),min(vO.z-uCab.z-.10,uCab.w-.10-vO.z)); ao*=mix(1.,mix(kind==${Kind.CABIN}?.62:.36,1.6,max(uCab2.y,uInside)),smoothstep(0.,.05,min(q.x,min(q.y,q.z)))); } /* uCab2.y: how much day comes in where a door or a pane is gone */
    #endif
    /* ---- light on matt surfaces */
    float sh=uNight<.5&&leaf<.5&&max(dot(N,uSunDir),dot(Ng,uSunDir))<=0.?0.:shadow(vW,Ng), sun=(leaf>.5?max(0.,dot(N,uSunDir)*.74+.26)*(.25+.75*ao):max(dot(N,uSunDir),0.))*sh*(1.-.8*hid), shade=day*(1.-.8*sun)*mix(.25,1.,sky); vec3 amb=mix(uAmbDn,uAmbUp,N.y*.5+.5), moon=uSunCol; amb.g+=.75*max(0.,min(amb.r,amb.b)-amb.g); /* a violet evening sky is lovely, violet walls and roads are not */
    #ifdef ROAD
      amb=mix(amb,vec3(1.03,1.,.95)*lumi(amb),.75*uNight); moon=mix(moon,vec3(1.03,1.,.95)*lumi(moon),.75*uNight); /* a blue night belongs in the sky: tarmac is black and grey */
    #endif
    amb=mix(vec3(1.06,1.,.92)*lumi(amb),amb,smoothstep(.04,.42,sky)); vec3 light=amb*((ao*.88+.12)*mix(.20,1.,sky)), lamp=vec3(0.), key=moon*sun; float under=1.;
    #if !defined(CAR)&&!defined(POD)
      if(uBlobN>0&&dist<90.&&uMirror<.5){ under=open_(vW); light*=under; }
    #endif
    #if defined(CAR)||defined(POD)
      if(uEnvK.x>.5&&uMirror<.5){ float k=smoothstep(uEnvK.z,uEnvK.z*.7,distance(vW.xz,uEnvP.xz)); if(k>0.) light=mix(light,textureLod(uEnv,N,uEnvK.y).rgb*uEnvK.w*((ao*.9+.1)*mix(1.,.78,uNight)*(1.-.62*smoothstep(.35,-.5,N.y)*exp(-1.3*max(0.,vW.y-uMirrorY)))),k); /* low down the ground lies in the car's own shade */ }
    #endif
    if(lit>0.){ lamp=lm.rgb*uLampK*lit; lamp/=1.+max(lamp.r,max(lamp.g,lamp.b))*.34; /* pools stay pools */ { float grey=.80*day; /* a neon sign must not paint concrete pink under a deck at noon */
      #if !defined(CAR)&&!defined(POD)
        grey=max(grey,.45*smoothstep(.5,.9,N.y)); /* tarmac and slabs are grey: they take less of the colour of a lamp than a wall beside it */
      #endif
      lamp=mix(lamp,vec3(1.05,1.,.93)*lumi(lamp),grey); } float hg=max(0.,vW.y-lm.a), up=hg<7.?1.:exp(-(hg-7.)*.16);
      #if defined(CAR)||defined(POD)
        float lw=(.08+.14*max(N.y,0.)+.84*max(0.,dot(N,normalize(vLd+vec3(0.,.35,0.)))))*(.60+.40*smoothstep(-.25,.75,N.y));
      #else
        float lw=(.38+.62*max(N.y,0.));
        #if !defined(ROAD)&&!defined(TERRAIN)
          /* a street lamp shines down: the foot of a wall is lit, its upper floors fade into the night, roofs get next to nothing */
          #ifdef PROP
            lw*=mix(1.,mix(.86,.34,smoothstep(1.5,8.,hg)),uNight);
          #else
            lw*=mix(1.,mix(.58,.12,smoothstep(1.,7.,hg))*mix(1.,.45,smoothstep(.6,.9,N.y)*smoothstep(2.5,5.,hg)),uNight);
          #endif
        #endif
      #endif
      #ifdef LAND
        up*=smoothstep(.50,.88,Ng.y); /* the map of lamps is seen from above: on a cliff it would climb to the top */
      #endif
      light+=lamp*(up*lw*(ao*.75+.25)*mix(.42,1.,sh)*1.62*under); }
    light+=key; if(leaf>.5) light+=uSunCol*vec3(1.25,1.1,.40)*(sh*ao*leaf*(.10+.75*pow(max(0.,-dot(V,uSunDir)),4.))); /* the sun shines through leaves */
    #if defined(CAR)||defined(POD)
      /* a little light from behind the camera: the shape of a car can be read in the darkest street */
      light+=(vec3(.115,.118,.125)+lamp*.10)*(.35+.65*max(0.,dot(N,normalize(V+vec3(0.,.8,0.)))))*(.30+.70*uNight)*max(ao,.38*step(.5,float(kind!=${Kind.PAINT}&&kind!=${Kind.PAINT2}&&kind!=${Kind.GRILLE})));
    #endif
    #ifdef ROAD
      /* the road is the hero: it always has enough light of its own to read lanes, kerbs and whatever is coming */
      light+=(mix(vec3(.048,.048,.051)*uNight*mix(1.,.45,smoothstep(.11,.24,lumi(alb))),vec3(.24,.232,.216)*cave,step(uNight,cave))*(uNightK*(.60+.40*smoothstep(130.,20.,dist)))+vec3(.12,.12,.12)*shade)*under;
    #endif
    #ifdef ROAD
      light+=vec3(.135,.137,.142)*(paint*uNight*uNightK*smoothstep(190.,30.,dist)*under); /* glass beads: lines and arrows stand out at any speed */
    #endif
    #ifdef TERRAIN
      light+=(uSunCol*.24+vec3(.098,.103,.117)*uNightK)*((.4+.6*N.y)*uNight*mix(.22,1.,smoothstep(300.,45.,dist))*mix(1.,.26,smoothstep(.04,.26,lumi(alb)))) /* pale sand needs less of it, or a beach at midnight looks like noon */+vec3(.09,.09,.10)*shade; /* moonlight: slopes and walls can be read off the road */ emit+=vec3(.0055,.0062,.0082)*(uNight*uNightK*(.45+.55*N.y)); /* dark grass is never black */
      #ifdef LAND
        light+=vec3(.15,.163,.19)*(uNight*uNightK*smoothstep(30.,3.,(1.-vBlend.y)*32.)*N.y*smoothstep(.26,.06,max(alb.r,alb.g))); /* and beside a road you see where the land goes */
      #endif
    #endif
    #if defined(DETAIL)&&!defined(ROAD)&&!defined(TERRAIN)
      light+=vec3(.050,.053,.062)*(uNight*uNightK*(.4+.6*smoothstep(.4,.9,N.y))*under)+vec3(.07,.07,.07)*shade;
    #endif
    #ifdef PROP
      light+=vec3(.062,.066,.075)*(uNight*uNightK*(.4+.6*smoothstep(.3,-.6,N.y))); /* light from the ground: the underside of a tree is dark, never a black hole */
    #endif
    light*=1.+(uNightK-1.)*.35*uNight;
    if(uFlash>0.) light+=vec3(.78,.84,1.)*uFlash*(.25+.75*max(0.,dot(N,normalize(vec3(.3,.9,.2)))));

    /* ---- highlights: two layers for lacquered things, one for the rest */
    #if defined(CAR)||defined(POD)
      /* an edge that bends within one dot of the picture mirrors half the street there: blurred like that, or it would sparkle and break into dashes */
      vec3 nx=dFdx(Ng), ny=dFdy(Ng); float bend2=min(.6*(dot(nx,nx)+dot(ny,ny)),.22), cr=sqrt(sqrt(bend2)); rough=sqrt(sqrt(min(1.,rough*rough*rough*rough+bend2)));
    #else
      const float cr=0.;
    #endif
    float nv=leaf>.5?.8:clamp(dot(N,V),0.,1.), rs=clamp(rough,.045,1.); vec3 F0=mix(vec3(f0),alb,metal), spec=vec3(0.), top=vec3(0.); float near=uMirror<.5?1.:0.;
    #ifdef CAR
      if(uRim>0.){ float e=1.-clamp(dot(Ng,V),0.,1.); emit+=vec3(.86,.94,1.06)*uRim*e*e*e*(.45+.55*smoothstep(-.3,.5,Ng.y)); }
    #endif
    if(near>.5){
      if(sun>0.) { vec3 L=uSunDir, k=key*(PI*mix(1.,.16,uNight)); /* next to street lamps the moon leaves no highlight */ spec+=k*ggx(N,V,L,max(rs,.10)); if(coat>0.) top+=k*ggx(Ng,V,L,max(.075,cr)); }
      vec3 pl=vec3(0.); if(uPLn>0){ for(int i=0;i<uPLn;i++){ vec3 d=uPLp[i].xyz-vW; float r=length(d), a=1.-r/uPLp[i].w; if(a<=0.) continue; a*=a; vec3 L=d/max(r,.01); float nl=max(0.,dot(N,L)); pl+=uPLc[i]*a*(nl*.82+.18); vec3 e=uPLc[i]*(a*nl*PI); spec+=min(e*ggx(N,V,L,max(rs,.24)),vec3(2.6)); if(coat>0.) top+=min(e*ggx(N,V,L,max(.14,cr)),vec3(6.)); }
        /* however many blasts go off, together they brighten a surface, they never erase it */ light+=pl/(1.+max(pl.r,max(pl.g,pl.b))*.42); }
      #if defined(CAR)||defined(POD)
        if(uNight>0.) for(int i=0;i<${MAX_SPARKS};i++){ vec3 d=uSLp[i].xyz-vW; float r2=dot(d,d), a=1.-r2*uSLp[i].w; if(a<=0.) continue; a*=a; vec3 L=d*inversesqrt(r2); float nl=max(0.,dot(N,L)); if(nl<=0.) continue; vec3 e=uSLc[i]*(a*nl*PI*uNight*mix(.5,1.,sh)); spec+=min(e*ggx(N,V,L,max(rs,.16)),vec3(3.))*.5; if(coat>0.){ float s=max(.014,cr*cr); top+=uSLc[i]*(a*min(1.,nl*4.)*uNight*sh*34.*(.000196/(s*s))*spark(Ng,V,L,s)); } }
        if(flakes>0.){ /* flakes: tiny mirrors, each tilted its own way and fixed to the metal. Farther away many share one dot of the picture: then bigger, fainter ones, so that nothing flickers */
          float lod=max(0.,log2(px*1500.)), l0=floor(lod), fz=lod-l0, s=1500./exp2(l0), am=flakes*exp2(-lod*.85)*near*smoothstep(8.,3.,dist); vec3 r=hash3(floor(vO*s)+17.)-.5, r1=hash3(floor(vO*s*.5)+17.)-.5; r=mix(r,r1,fz);
          nBase=normalize(N+r*(.62*am)); float tw=0.; vec3 Hs=normalize(uSunDir+V); vec3 nf=normalize(N+r*1.1); tw=pow(max(dot(nf,Hs),0.),260.); spec+=key*tw*am*mix(26.,6.,uNight);
          if(uNight>0.){ vec3 d=normalize(uSLp[0].xyz-vW); spec+=uSLc[0]*(pow(max(dot(nf,normalize(d+V)),0.),260.)*am*18.*uNight*max(0.,1.-dot(uSLp[0].xyz-vW,uSLp[0].xyz-vW)*uSLp[0].w)); } }
      #endif
      if(hb.x>0.){
        /* the road is hit at a grazing angle and is nearly black, so the ground gets a share of its own: a wide soft pool near the car, two lobes that reach far */
        float r2=hb.w*hb.w, wide=smoothstep(.62,.97,hb.y), lobe=smoothstep(.86,.95,hb.y)*exp(-hb.z*hb.z*85.);
        float wall=hb.x*(.45*wide+.75*lobe)/(1.+r2*.00011)*smoothstep(330.,230.,hb.w)*(.34+.66*max(0.,-dot(N,hd)));
        float floor_=hb.x*(wide*.62/(1.+r2*.0010)+lobe*1.02/(1.+r2*.00055))*smoothstep(.5,11.,hb.w)*smoothstep(230.,70.,hb.w);
        /* the shade in the lamp cuts the light off in a line, a step higher and farther on your own side of the road; above it only what is scattered */
        float side=dot(hd,uHeadS), own_=smoothstep(-.03,.09,side), cut=mix(.030,.075,own_), ends=mix(44.,88.,own_); wall*=mix(.42,1.25,smoothstep(cut+.013,cut-.010,hd.y-uHeadD.y)); floor_*=mix(.55,1.45,smoothstep(ends*1.22,ends*.86,hb.w));
        #if defined(CAR)||defined(POD)
          wall*=mix(.40,1.15,smoothstep(.05,.16,max(alb.r,max(alb.g,alb.b)))); /* the body of an oncoming car has to show between its lamps, but tyres, grilles and bumpers stay black */
        #endif
        #ifdef ROAD
          if(paint>0.) floor_=mix(floor_,floor_*.75/(.6+floor_)+beamBack(hb)*.58,paint);
        #endif
        light+=uHeadC*mix(wall*.62,floor_*.80/(1.+floor_*1.1)*mix(.10,1.,under),smoothstep(.45,.85,Ng.y)); /* no light from the front reaches the road under a car. The strong part of the beam is held back: the road ahead is never brighter than by day, and white cars and lines stand out on it */
      }
    }
    #ifdef ROAD
      light=mix(light,min(light,vec3(1.9)),paint*uNight); /* lines are bright, they never glow */
    #endif
    vec3 col=alb*light*(1.-metal);

    /* ---- reflections */
    vec3 R=reflect(-V,N); float alpha=1.;
    #ifdef ROAD
      float pud=smoothstep(.45,.75,wetMask+(uWet-.5)*.7); float w=clamp(mix(-.07,.16,uNight)+uWet*.62+pud*.35*uWet,0.,1.);
      if(uMirror<.5){
        /* dry tarmac against the light: a faint sheen of a thousand stones */ col+=(key*PI*ggx(N,V,uSunDir,.62))*.045*(1.-paint*.5);
        vec3 rf; float fr=.02+.98*pow(1.-nv,5.), F=mix(fr*.60+.022*(1.-nv),fr,pud);
        if(uReflOn>.5){
          vec4 q=uReflM*vec4(vW,1.); vec2 uvR=q.xy/q.w; float jag=(texture(uTex,vec3(vW.xz*.23,1.)).r-.5), up=.012*clamp(10./max(dist,4.),.1,1.);
          /* every stone leans a little and throws its piece of the picture aside; where water stands it lies still */
          vec3 lean=N-Ng, right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); uvR+=vec2(dot(lean,right)*.10+jag*.016*(1.+uRain),abs(dot(lean,cross(right,vec3(0.,1.,0.))))*-.10)*mix(1.,.14,pud)*clamp(9./dist,.12,1.);
          vec3 soft=texture2D(uReflB,uvR+vec2(0.,-up)).rgb, sharp=texture2D(uRefl,uvR).rgb; rf=mix(soft,sharp,.05+.50*pud*pud);
        } else rf=around(vW,normalize(R+vec3((hash(floor(vW.xz*9.))-.5)*.10,0.,0.)),.30,lm.a)*mix(.25,1.,sky); if(uReflOn<.5&&uNight>0.) rf=mix(rf,vec3(1.03,1.,.95)*lumi(rf),.55*uNight)*mix(1.,.5,uNight); /* without a mirror (low) the lamps are guessed from their map: a faint shine, no blue puddles */
        F*=1.-.55*uNight*smoothstep(45.,170.,dist); /* far ahead the road would only be a mirror of the lights behind it: there it stays darker than its edges */ rf=rf/(1.+max(rf.r,max(rf.g,rf.b))*.16); { float l=lumi(rf); rf=mix(rf,vec3(1.02,1.,.96)*l,uNight*.6*smoothstep(.30,.04,l)); } /* what shines in it keeps its colour, the sky lies on it grey */ col=col*(1.-F*w)+rf*(F*w);
        if(uRain>.05&&dist<38.){ vec2 rc=floor(vW.xz*2.6); float ph=fract(uTime*1.7+hash(rc)*7.); vec2 o=fract(vW.xz*2.6)-.5-(vec2(hash(rc+3.),hash(rc+9.))-.5)*.5; float ring=smoothstep(.035,.0,abs(length(o)-ph*.38))*(1.-ph); col+=(uSkyHor+lamp*.5)*ring*uRain*.10*smoothstep(26.,5.,dist); }
      }
    #elif defined(CAR)||defined(POD)
      if(uMirror<.5){
        float ro=occl(nv,ao,rs), low=R.y<0.?mix(.30,1.,smoothstep(.0,1.3,max(vW.y-uMirrorY,0.)/max(-R.y,.05))):1.; /* close to the ground a body mirrors its own shadow */
        if(kind==${Kind.GLASS}||kind==${Kind.LENS}){
          float fr=.045+.955*pow(1.-nv,5.); vec3 e=around(vW,R,.0,lm.a)*(fr*low)+(kind==${Kind.GLASS}?min(top*fr*.40,vec3(mix(.55,.13,uNight))):top*fr);
          #ifdef GLASSY
            float tint=kind==${Kind.GLASS}?mix(.78,.93,twoPanes(vO,-eO))*(1.-.45*uInside):.05; col=col+e*(1.-fk*.6)+emit; alpha=clamp(tint+fk*.85+fr*.5,0.,1.);
            #ifdef CAR
              alpha=mix(alpha,.96,soot); col*=1.-.6*soot;
            #endif
          #else
            col+=cabin(vO,-eO,-V,lm.a,light)*(1.-fr)*(1.-fk)*(1.-min(1.,vDmg*.3)); col+=e*(1.-fk*.6);
          #endif
        } else {
          vec3 Fb=envF(F0,rs,nv); if(coat>.5) Fb=F0*(max(Fb.r,max(Fb.g,Fb.b))/max(max(F0.r,max(F0.g,F0.b)),.02)*.74); /* colour seen flat stays colour */ vec3 Rb=reflect(-V,nBase); col+=around(vW,Rb,rs,lm.a)*Fb*(ro*low*mix(1.,.72,uNight))+spec*(F0+.02)*mix(1.,.35,coat);
          if(coat>0.){ float nc=clamp(dot(Ng,V),0.,1.);
            #ifdef CAR
              vec3 Nc=vDmg>.02||drops>0.?N:Ng;
            #else
              vec3 Nc=drops>0.?N:Ng;
            #endif
            float fc=(.065+.935*pow(1.-clamp(dot(Nc,V),0.,1.),5.))*coat; vec3 Rc=reflect(-V,Nc); float lowc=Rc.y<0.?mix(.30,1.,smoothstep(.0,1.3,max(vW.y-uMirrorY,0.)/max(-Rc.y,.05))):1.; col=col*(1.-fc)+(lacq(around(vW,Rc,cr,lm.a),alb)*(lowc*occl(nc,ao,.1)*mix(1.55,1.7,uNight))+top)*fc; /* at night a camera is set for the lamps: what they light shows in the lacquer */ }
        }
      }
    #else
      if(uMirror<.5&&(rough<.92||metal>.5||pane>.0)){
        vec3 F=envF(F0,rs,nv)*(occl(nv,ao,rs)*mix(.25,1.,sky));
        if(max(F.r,max(F.g,F.b))>.004){ float high=pane>0.?smoothstep(10.,22.,vW.y-lm.a):0.; vec3 e=high<1.?around(vW,R,rs,lm.a):vec3(0.); if(high>0.){ vec3 up=normalize(R+vec3(0.,.22,0.)); e=mix(e,uEnvK.x>.5?textureLod(uEnv,up,1.).rgb*uEnvK.w:mix(uSkyHor,uSkyTop,smoothstep(0.,.55,up.y)) /* low: only sky, the lamps of the street do not colour a tower */,high); F*=1.+high*(.9+2.*pow(1.-nv,3.)); } col+=e*F; } /* rough walls seen from the front would add less than the eye can tell from nothing: most of the city */
        col+=spec*F0; if(coat>0.){ float fc=(.04+.96*pow(1.-nv,5.))*coat; col=col*(1.-fc)+(around(vW,R,.06,lm.a)*mix(.25,1.,sky)+top)*fc; }
      } else if(uMirror<.5) col+=spec*F0; else if(metal>.5||pane>.0) col+=envAt(vW,R,.5,lm.a)*envF(F0,.5,nv);
    #endif
    #ifndef GLASSY
      col+=emit;
    #endif
    if(uMirror>1.5) col+=emit*.8*uNight; /* lit windows and signs are what paint has to mirror */
    /* haze, tinted by the city and by the lamps you look through */
    if(uMirror<1.5||dist>60.){ float fog=1.-exp(-pow(dist*uFogDen,1.25)*exp(-max(0.,vW.y-uMirrorY)*uFogH));
    vec3 fc=mix(uSkyHor,uSkyTop,smoothstep(.0,mix(.27,.6,uNight),-V.y))+uGlowCol*exp(-max(0.,-V.y)*7.)*.42*uNight+uMist*pow(max(0.,-dot(V,uSunDir)),6.)+uFlash*.4;
    col=mix(col,fc*alpha,clamp(fog,0.,.97)); }
    #ifdef GLASSY
      gl_FragColor=vec4(min(max(col,0.),vec3(400.)),alpha);
    #else
      #ifdef POD
        gl_FragColor=vec4(min(max(col,0.),vec3(400.)),floor(vState.w/16.)/15.);
      #else
        gl_FragColor=vec4(min(max(col,0.),vec3(400.)),uOwn*cover);
      #endif
    #endif
  }
`;
const DEPTH_FRAG = /* glsl */`precision mediump sampler2DArray; flat varying int vKind;
  #ifdef DETAIL
    uniform sampler2DArray uTex; varying vec2 vUv; flat varying float vLayer;
  #endif
  void main(){
    #ifdef DETAIL
      if(vKind==${Kind.CUTOUT}&&texture(uTex,vec3(vUv,floor(vLayer+.5))).a<.42) discard;
    #endif
    gl_FragColor=vec4(1.); }`;

export type Variant = 'world' | 'road' | 'terrain' | 'prop' | 'pod' | 'car';
const DEF: Record<Variant, Record<string, unknown>> = {
  world: { DETAIL: 1 }, road: { DETAIL: 1, ROAD: 1 }, terrain: { DETAIL: 1, TERRAIN: 1 }, prop: { DETAIL: 1, PROP: 1 }, pod: { POD: 1 }, car: { CAR: 1 },
};
const cache = new Map<string, THREE.ShaderMaterial>();

/** Shared material for a variant. 'car' (and 'pod', which needs wheel pivots) return a fresh one each call because they own uniforms.
 *  opts: { ifx: true } for props with an `iFx` instanced attribute; { side: THREE.DoubleSide }; { see: true } = the city's own copy, which always turns see-through in front of the player's
 *  car (powerups/art.ts switches that off on the shared one, and with it every fallen tree and far prop stayed solid); { glass: body } = the panes and lamp covers of the car whose own material is `body`:
 *  blended, drawn after everything solid, with the same uniform objects. The matching shadow material is material.userData.depth. */
export function midnight(variant: Variant, opts: { ifx?: boolean; side?: THREE.Side; see?: boolean; glass?: THREE.ShaderMaterial } = {}): THREE.ShaderMaterial {
  const key = `${variant}|${!!opts.ifx}|${opts.side ?? 0}${opts.see ? '|see' : ''}`, own = variant === 'car' || variant === 'pod';
  if (opts.glass) { // premultiplied: what the pane throws back is added, what lies behind is dimmed. Alpha stays what it was (post.ts reads it)
    const m = new THREE.ShaderMaterial({ name: `midnight-${variant}-glass`, vertexShader: VERT, fragmentShader: FRAG, uniforms: opts.glass.uniforms, defines: { ...DEF[variant], GLASSY: 1 }, side: THREE.FrontSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, blendEquation: THREE.AddEquation }); return m;
  }
  if (!own && cache.has(key)) return cache.get(key)!;
  const wheels = (): THREE.Vector3[] => [0, 1, 2, 3].map(() => new THREE.Vector3()), shared: Record<string, THREE.IUniform> = own ? { uPiv: { value: wheels() }, /** See FINISH. */ uFinish: { value: new THREE.Vector4(...FINISH.metallic) }, /** Door line, roof, front and back end of the panes, metres. */ uCab: { value: new THREE.Vector4(.95, 1.35, -.9, 1.3) }, /** Half width of the cabin. */ uCab2: { value: new THREE.Vector4(.72, 0, 0, 0) } } : {};
  const extra: Record<string, THREE.IUniform> = variant === 'car' ? {
    ...shared, uPart: { value: identityParts() }, uPaintA: { value: new THREE.Color(0xff3b2f) }, uPaintB: { value: new THREE.Color(0xf4f7ff) }, uState: { value: new THREE.Vector4(1, 0, 0, 0) }, uChar: { value: new THREE.Vector3() }, uRim: { value: 0 }, uOwn: { value: .5 },
  } : { ...shared, uOwn: { value: variant === 'pod' ? .6 : 1 } };
  const uniforms = { ...U, ...extra } as Record<string, THREE.IUniform>, defines = { ...DEF[variant], ...(opts.ifx ? { IFX: 1 } : {}) };
  const m = new THREE.ShaderMaterial({ name: 'midnight-' + key, vertexShader: VERT, fragmentShader: FRAG, uniforms, defines, side: opts.side ?? THREE.FrontSide });
  if (variant === 'prop') { m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor; } // the colour is written as ever; alpha is added, because post.ts must go on reading 1 there
  const d = new THREE.ShaderMaterial({ name: 'depth-' + key, vertexShader: VERT, fragmentShader: DEPTH_FRAG, uniforms, defines, side: THREE.DoubleSide, colorWrite: false });
  d.polygonOffset = true; d.polygonOffsetFactor = 2; d.polygonOffsetUnits = 4;
  m.userData.depth = d; if (!own) cache.set(key, m);
  return m;
}
export function identityParts(): Float32Array { const a = new Float32Array(PARTS * 16); for (let i = 0; i < PARTS; i++) a[i * 16] = a[i * 16 + 5] = a[i * 16 + 10] = a[i * 16 + 15] = 1; return a; }

/** Tell a car's material where its wheels and its cabin are: pivots from the pack, the cabin from where its panes are. Old and new bodies alike. */
export function fitCar(m: THREE.ShaderMaterial, geo: THREE.BufferGeometry, piv: Record<string, number[]> | undefined): void {
  ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].forEach((w, i) => { const p = piv?.[w]; if (p) (m.uniforms.uPiv.value as THREE.Vector3[])[i].set(p[0], p[1], p[2]); });
  let box = geo.userData.cab as number[] | undefined; if (!box) { // only once per body
    const P = geo.attributes.position.array, M = geo.attributes.aMat.array; let y0 = 9, y1 = -9, z0 = 9, z1 = -9, x1 = 0, n = 0; for (let i = 0; i < M.length / 4; i++) if (M[i * 4] === Kind.GLASS) { n++; const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; if (x > x1) x1 = x; }
    geo.userData.cab = box = n ? [y0 + (y1 - y0) * .16, y1, z0, z1, x1 - .04] : [.95, 1.35, -.9, 1.3, .72]; }
  (m.uniforms.uCab.value as THREE.Vector4).set(box[0], box[1], box[2], box[3]); (m.uniforms.uCab2.value as THREE.Vector4).x = box[4];
}
