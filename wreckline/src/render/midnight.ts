/**
 * MIDNIGHT: the one shader of the game. Early-2000s night street racing: glossy paint, wet roads, lamp light, neon.
 *
 * Variants: world (merged static), road, terrain, prop (instanced), pod (instanced undamaged traffic), car (one damageable car).
 * All variants share the uniform objects in `U`, so changing U.x.value changes the whole world at once.
 *
 * Cheap tricks that make it look expensive:
 *  - uLamp is a top-down map of all lamp light (rgb) and ground height (a). Everything samples it for lamp light, and
 *    reflections look it up where the mirrored ray meets a ceiling 7 m up, so lamps slide over car bodies.
 *  - uRefl is a small mirrored render used by wet roads, smeared vertically.
 */
import * as THREE from 'three';
import { Kind } from './kinds';

export const MAX_LIGHTS = 6;
/** What a variant is made of. Code for other kinds is left out of its shader, so do not put a WINDOW into a road or WATER into a car: roads are MATTE, GLOW and CUTOUT, land is MATTE and WATER, cars have everything but WATER and the textured kinds. */
export const PARTS = 20;
const c = (h: number) => new THREE.Color(h); // hex is sRGB, stored linear

/** What the player's own car gets instead of uSee: it never turns see-through, but for what stands on its roof (render/camera.ts). */
export const MINE = { value: new THREE.Vector4(0, 0, 0, 0) };
export const U = {
  uGlowK: { value: 1 }, uTime: { value: 0 }, uWind: { value: 0.25 },
  uSunDir: { value: new THREE.Vector3(0.35, 0.8, 0.45).normalize() }, uSunCol: { value: c(0x7f93d8).multiplyScalar(0.55) },
  uAmbUp: { value: c(0x3a3f86).multiplyScalar(0.55) }, uAmbDn: { value: c(0x4a2f4a).multiplyScalar(0.35) },
  uSkyTop: { value: c(0x05081c) }, uSkyHor: { value: c(0x1c1a3e) }, uGlowCol: { value: c(0x9a5230).multiplyScalar(.6) },
  uFogDen: { value: 0.0021 }, /** How fast the haze thins out with height: morning mist lies in the street, the roofs stand out of it. */ uFogH: { value: .006 }, /** Low sun shining through daytime mist; black in clear weather. */ uMist: { value: c(0x000000) }, uNight: { value: 1 },
  /** How much lamps count: car lights, reflectors, studs, street lamps. 1 at night, 0 on a clear day, in between when mist makes everybody switch them on. */ uLit: { value: 1 }, uWet: { value: 0.55 }, uRain: { value: 0 }, uFlash: { value: 0 },
  uLamp: { value: null as THREE.Texture | null }, uLampRect: { value: new THREE.Vector4(-1000, -1000, 1 / 2000, 1 / 2000) }, uLampK: { value: 1 },
  uTex: { value: null as THREE.Texture | null }, uCells: { value: Array.from({ length: 32 }, () => new THREE.Vector2(4, 4)) },
  uShA: { value: null as THREE.Texture | null }, uShB: { value: null as THREE.Texture | null },
  uShMA: { value: new THREE.Matrix4() }, uShMB: { value: new THREE.Matrix4() }, uShOn: { value: 1 },
  uRefl: { value: null as THREE.Texture | null }, uReflB: { value: null as THREE.Texture | null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uMirror: { value: 0 }, uMirrorY: { value: 0 },
  uPLn: { value: 0 }, uPLp: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -999, 0, 1)) }, uPLc: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  uHeadP: { value: new THREE.Vector4(0, -999, 0, 0) }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, /** Sideways of uHeadD. */ uHeadS: { value: new THREE.Vector3(1, 0, 0) }, /** Strength of the beam on the world: lamps x uLit x brightness setting, 0 on a clear day and in the mirror pass. Set once per frame (gfx.ts). */ uHeadK: { value: 0 }, uHeadC: { value: c(0xfff0d0).multiplyScalar(2.2) },
  uCam: { value: new THREE.Vector3() }, /** The player's car, and 1 when whatever stands between it and the camera should turn see-through. */ uSee: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Crash Mode (modes/crash/camera.ts), all 0 elsewhere. A roof dissolves where one looks through it at the ground round the wreck: middle x and z of that place, y = height from which on things dissolve, w = its radius. */ uLid: { value: new THREE.Vector4(0, 0, 0, 0) }, /** x = height of the ground there, y = metres in front of the lens in which things dissolve. */ uLens: { value: new THREE.Vector2(0, 0) },
  /** Settings > Night brightness: own headlights, reflectors and the fill light on road and land. 1 = as designed. */ uNightK: { value: 1 },
} satisfies Record<string, THREE.IUniform>;

const COMMON = /* glsl */`
  uniform float uTime, uWind, uFogDen, uFogH, uNight, uLit, uWet, uRain, uFlash, uLampK, uShOn, uReflOn, uMirror, uMirrorY;
  uniform vec3 uSunDir, uSunCol, uAmbUp, uAmbDn, uSkyTop, uSkyHor, uGlowCol, uMist, uCam; uniform vec4 uSee, uLid; uniform vec2 uLens;
  uniform sampler2D uLamp; uniform vec4 uLampRect;
  vec3 toLin(vec3 s){ return s*(s*(s*.305306011+.682171111)+.012522878); }
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec4 lampAt(vec2 xz){ return texture2D(uLamp,(xz-uLampRect.xy)*uLampRect.zw); }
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
  varying vec3 vCol, vN, vW; varying float vAo, vDmg; flat varying int vKind; varying vec3 vSurf;
  ${COMMON}
  #ifndef DOUBLE_SIDED
    uniform mat4 uShMA, uShMB; varying vec3 vShA, vShB; /* place in the two shadow maps, a little off the surface. The light has no perspective, so this may be done per corner */
  #endif
  #ifdef CAR
    uniform mat4 uPart[${PARTS}]; uniform vec3 uPaintA, uPaintB; uniform vec4 uState; attribute float aDmg; flat varying vec4 vState; varying vec3 vO;
  #endif
  #ifdef POD
    uniform vec3 uPiv[4]; attribute vec3 iPaintA, iPaintB; attribute vec4 iState; /* spin, steer, brake, seed */ flat varying vec4 vState;
  #endif
  #ifdef PROP
    #ifdef USE_INSTANCING_COLOR
      #define HAS_ICOL
    #endif
    #ifdef IFX
      attribute vec4 iFx; /* lamp on 0..1, extra sway, shrink 0..1, seed */
    #endif
    flat varying vec4 vState;
  #endif
  mat3 rotX(float a){ float s=sin(a), k=cos(a); return mat3(1.,0.,0., 0.,k,s, 0.,-s,k); }
  mat3 rotY(float a){ float s=sin(a), k=cos(a); return mat3(k,0.,-s, 0.,1.,0., s,0.,k); }
  void main(){
    vec3 p=position, n=normal; vKind=int(aMat.x+.5); vSurf=vec3(aMat.y/255., aMat.z/255., aMat.w); vCol=toLin(aCol.rgb); vAo=aCol.a; vDmg=0.;
    #ifdef CAR
      mat4 pm=uPart[int(aMat.w+.5)]; vO=p; p=(pm*vec4(p,1.)).xyz; n=mat3(pm)*n; vDmg=aDmg; vState=uState;
      if(vKind==1) vCol*=uPaintA; else if(vKind==2) vCol*=uPaintB;
    #endif
    #ifdef POD
      int part=int(aMat.w+.5); vState=iState;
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
    if(vKind==${Kind.FOLIAGE}||vKind==${Kind.FLAG}||(vKind==${Kind.CUTOUT}&&vSurf.y>.02)){
      float k=vKind==${Kind.FLAG}?vSurf.y:vSurf.y; float t=uTime*(1.4+uWind*3.)+w.x*.35+w.z*.27;
      w.xyz+=vec3(sin(t),.25*sin(t*1.7),cos(t*.8))*k*(.10+uWind*.55);
    }
    #ifdef DETAIL
      vUv=uv; vSeed=floor(aMat.w+.5)*7.31+floor(aCol2.r*.38+.5); vLayer=aCol2.a; vCol2=toLin(aCol2.rgb/255.);
    #endif
    #ifdef LAND
      vColB=toLin(unpack(uv.x)); vCol2B=toLin(unpack(uv.y)); vBlend=vec2(aMat.w,aMat.y)/255.; vLayerB=aMat.z; vSurf=vec3(.05,0.,0.);
    #endif
    vW=w.xyz; vN=n;
    #ifndef DOUBLE_SIDED
      { vec3 off=n*inversesqrt(max(dot(n,n),1e-12)); vShA=(uShMA*vec4(vW+off*.06,1.)).xyz; vShB=(uShMB*vec4(vW+off*.4,1.)).xyz; }
    #endif
    gl_Position=projectionMatrix*viewMatrix*w;
  }
`;

const FRAG = /* glsl */`
  precision highp float; precision highp sampler2DShadow; precision mediump sampler2DArray;
  varying vec3 vCol, vN, vW; varying float vAo, vDmg; flat varying int vKind; varying vec3 vSurf;
  ${COMMON}
  #ifdef DETAIL
    uniform sampler2DArray uTex; uniform vec2 uCells[32]; varying vec2 vUv; flat varying float vLayer; varying vec3 vCol2; flat varying float vSeed;
  #endif
  #if defined(TERRAIN)&&defined(IFX)
    #define LAND
    varying vec3 vColB, vCol2B; varying vec2 vBlend; flat varying float vLayerB;
    /* one picture of the ground. Rock hangs on the side that looks at you, with its layers level; everything else lies flat */
    vec4 ground(float l, vec3 n, vec3 gx, vec3 gy){
      if(l<.5) return vec4(.5,0.,0.,0.);
      if(abs(l-13.)<.5){ vec2 a=abs(n.xz); float k=smoothstep(.36,.64,a.x/(a.x+a.y+.001)); vec4 o=vec4(0.);
        if(k<1.) o+=(1.-k)*textureGrad(uTex,vec3(vec2(vW.x,vW.y+vW.z*.12)/9.,13.),vec2(gx.x,gx.y+gx.z*.12)/9.,vec2(gy.x,gy.y+gy.z*.12)/9.);
        if(k>0.) o+=k*textureGrad(uTex,vec3(vec2(vW.z,vW.y+vW.x*.12)/9.,13.),vec2(gx.z,gx.y+gx.x*.12)/9.,vec2(gy.z,gy.y+gy.x*.12)/9.); return o; }
      float s=l<2.?8.:l<4.?5.:7.; return textureGrad(uTex,vec3(vW.xz/s,l),gx.xz/s,gy.xz/s); }
    vec3 tinted(vec4 t, vec3 c, vec3 c2, float l, float day){ c=mix(c*t.r*2.,c2*(t.r*1.4+.3),t.g); return day>0.?mix(c,pow(c,vec3(abs(l-1.)<.5?.68:.95)),day):c; }
  #endif
  #if defined(CAR)||defined(POD)||defined(PROP)
    flat varying vec4 vState;
  #endif
  uniform sampler2DShadow uShA, uShB;
  #ifdef DOUBLE_SIDED
    uniform mat4 uShMA, uShMB; /* the back of a leaf looks the other way: worked out here */
  #else
    varying vec3 vShA, vShB;
  #endif
  uniform sampler2D uRefl, uReflB; uniform mat4 uReflM;
  uniform int uPLn; uniform vec4 uPLp[${MAX_LIGHTS}]; uniform vec3 uPLc[${MAX_LIGHTS}];
  uniform vec4 uHeadP; uniform vec3 uHeadD, uHeadS, uHeadC; uniform float uNightK, uHeadK;

  #ifdef CAR
    varying vec3 vO; uniform vec3 uChar; /* burnt at the bonnet 0..1, burnt all over 0..1, still glowing 0..1 */
    float vn2(vec2 p){ vec2 i=floor(p), f=p-i; f*=f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
    /* a star of cracks round every hit: long rays, broken rings between them, white dust in the middle. Fixed to the glass, so it does not crawl when the car moves */
    float cracks(vec2 q, float dmg){
      vec2 g=floor(q/.62), h=vec2(hash(g+3.7),hash(g+9.1)); vec2 d=q-(g+.32+.36*h)*.62; float r=length(d), px=max(fwidth(q.x)+fwidth(q.y),.0015), k=9.+floor(h.x*5.), s=atan(d.y,d.x)*k/6.2832+h.y; float id=floor(s), side=(.5-abs(fract(s)-.5))*r*6.2832/k, rnd=hash(vec2(id,h.x*31.));
      float ray=smoothstep(px*1.5,px*.3,side)*step(r,(.10+.24*rnd)*(.5+dmg)); float ring=smoothstep(px*1.4,px*.3,abs(fract(r*15.+rnd*.7)-.5)/15.)*step(.45,hash(vec2(floor(r*15.+rnd*.7),id)))*step(r,.19*(.5+dmg));
      return min(1.,(ray+ring*.8)*min(1.,.009/px)+smoothstep(.055*dmg,.0,r))*smoothstep(.31,.24,r); } /* from far away the lines melt into the glass instead of growing into white blobs */
  #endif
  float shadow(vec3 w, vec3 n){
    if(uShOn<.5||uMirror>.5) return 1.;
    #ifdef DOUBLE_SIDED
      vec3 a=(uShMA*vec4(w+n*.06,1.)).xyz, b=(uShMB*vec4(w+n*.4,1.)).xyz;
    #else
      vec3 a=vShA, b=vShB;
    #endif
    vec2 e=abs(a.xy-.5);
    if(max(e.x,e.y)<.485&&a.z<1.){
      float t=1./2048.; float s=texture(uShA,vec3(a.xy+vec2(-.7,-.35)*t,a.z))+texture(uShA,vec3(a.xy+vec2(.35,-.7)*t,a.z))+texture(uShA,vec3(a.xy+vec2(.7,.35)*t,a.z))+texture(uShA,vec3(a.xy+vec2(-.35,.7)*t,a.z));
      return s*.25;
    }
    e=abs(b.xy-.5); if(max(e.x,e.y)>.49||b.z>1.) return 1.;
    return texture(uShB,b);
  }
  /* What a mirror at w sees in direction r: sky, city glow, lamps above, lit road below. g = height of the ground there. */
  vec3 envAt(vec3 w, vec3 r, float rough, float g){
    float h=max(r.y,0.), pk=0.; vec3 sky=mix(uSkyHor,uSkyTop,smoothstep(0.,mix(.27,.55,uNight),h)), lamps=vec3(0.), ground=uAmbUp*.25;
    if(uNight>0.){
      sky+=uGlowCol*exp(-h*9.)*.5*uNight;
      float dist=min((r.y>=0.?max(1.,g+7.5-w.y):max(.15,w.y-g))/max(abs(r.y),.07),46.);
      vec3 L=lampAt(w.xz+r.xz*dist).rgb*uLampK*uNight; pk=max(L.r,max(L.g,L.b)); ground+=L*.22;
      lamps=L*(mix(pk*pk*1.6,.55,rough)*exp(-dist*.028)*1.5); lamps/=1.+max(0.,max(lamps.r,max(lamps.g,lamps.b))-.9)*.62; /* the square makes streaks crisp, but right under a strong lamp it ran away and painted whole cars yellow */
    }
    ground*=vec3(.55,.55,.65);
    if(uNight<1.){
      if(uNight<.9){ /* by day paint and glass carry drifting clouds and a hard bright line at the horizon */ float cs=sin(r.x*4.+r.z*2.6+sin(r.z*5.+uTime*.05))*sin(r.z*3.-r.x*1.7+1.7); sky=mix(sky,uSkyHor*.4+uSkyTop*.35+uSunCol*.20,(1.-uNight)*(smoothstep(.0,.75,cs)*smoothstep(.08,.35,h)*.6+exp(-h*16.)*.3)); }
      ground+=(uSunCol*.055+uAmbUp*.05)*(1.-uNight);
    }
    return mix(ground,sky*(1.-.35*pk)+lamps,smoothstep(-.06,.06,r.y));
  }
  /* Your own headlights. Where a place lies in the beam: x = strength (0 = outside, by day or in the mirror: then nothing more is worked out),
     y = how far ahead of the lamps (cosine), z = how far to the side, w = distance. d = direction from the lamps. */
  vec4 inBeam(vec3 w, out vec3 d){
    d=w-uHeadP.xyz; float r=length(d); if(uHeadK<=0.||r>330.) return vec4(0.); d/=max(r,.01); float ahead=dot(d,uHeadD), high=d.y-uHeadD.y; if(ahead<.45||high>.24) return vec4(0.);
    return vec4(uHeadK*smoothstep(.24,.05,high),ahead,abs(dot(d,uHeadS))-.075,r); }
  /* what anything that throws light straight back (paint, reflectors) returns */
  float beamBack(vec4 b){ return b.x*smoothstep(.45,.88,b.y)*smoothstep(3.,16.,b.w)*smoothstep(330.,230.,b.w); }
  void main(){
    #ifdef CLIPY
      if(uMirror>.5&&vW.y<uMirrorY-.02) discard;
    #endif
    #if !defined(ROAD)&&!defined(TERRAIN)
      /* see through whatever stands between the camera and the player's car: a fine screen of holes, widest in the middle */
      if(uSee.w>.5&&uMirror<.5&&vKind!=${Kind.WATER}){ vec3 sa=vW-cameraPosition, sb=uSee.xyz-cameraPosition; float st=dot(sa,sb)/dot(sb,sb); 
        #ifdef PROP
          /* a tree is wider than the car: a bigger window, and nothing at all right in front of the lens */
          if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<smoothstep(5.,2.2,length(sa))*.96) discard;
          float tall=step(uSee.y+.15,vW.y), wide=mix(1.9,2.3,tall), far=mix(.89,1.45,tall); /* tall things also right beside the car, and the tree that is just falling on it */
        #else
          float wide=mix(1.,1.5,step(uSee.y+.6,vW.y)), far=.82;
        #endif
        if(st>.01&&st<far){ float sr=(.45+1.25*min(st,1.))*wide, sd=length(cross(sa,sb))/(length(sb)*max(st,1.));
        if(sd<sr&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<smoothstep(sr,sr*.6,sd)*.88) discard; } }
      /* and the giant ice cream on the player's own roof, while driving: MINE.w = -(1000 + the height it begins at) */
      if(uSee.w<-.5&&uMirror<.5&&vW.y>-uSee.w-1000.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<.7) discard;
      /* the same screen of holes, bigger: whatever comes close to the lens of a crash, and the roof the wreck lies under. The player's own car (uSee 0,0,0) stays whole, and cars are no roofs */
      if(uLens.y>0.&&uMirror<.5&&vKind!=${Kind.WATER}&&dot(uSee.xyz,uSee.xyz)>0.){ vec3 la=vW-cameraPosition; float gone=.98*(1.-smoothstep(uLens.y*.55,uLens.y,length(la)));
        #if !defined(CAR)&&!defined(POD)
          if(uLid.w>0.&&vW.y>uLid.y&&la.y<-.01){ float on=length(vW.xz-uLid.xz)*.62+step(uLid.y+4.5,vW.y)*99.; gone=max(gone,.98*(1.-smoothstep(uLid.w*.72,uLid.w,min(on,length(cameraPosition.xz+la.xz*((uLens.x-cameraPosition.y)/la.y)-uLid.xz))))); }
        #endif
        if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<gone) discard; }
    #endif
    vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
    vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; int kind=vKind; vec3 alb=vCol; float gloss=vSurf.x, glow=0.; vec3 emit=vec3(0.); float metal=0., f0=.04; float wetMask=0., pane=0., day=1.-uNight; vec3 hd; vec4 hb=inBeam(vW,hd);
    #ifdef CAR
      /* flat coordinates on whichever side of the body this is, so scratches, cracks and soot stay put and never smear */
      vec2 sO=vec2(0.); if(vDmg>.02||uChar.x+uChar.y>.01){ vec3 on=abs(cross(dFdx(vO),dFdy(vO))); sO=on.x>max(on.y,on.z)?vO.zy:on.y>on.z?vO.zx+7.3:vO.xy+3.1; }
      if(vDmg>.02){ vec3 fN=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fN,V)<0.) fN=-fN; N=normalize(mix(N,fN,clamp(vDmg*1.4,0.,.85))); }
    #endif
    #ifdef LAND
      { vec3 gx=dFdx(vW), gy=dFdy(vW); vec4 ta=ground(vLayer,N,gx,gy); alb=tinted(ta,vCol,vCol2,vLayer,day); gloss=max(gloss,ta.a); float rock=step(abs(vLayer-13.),.5), m=vBlend.x;
        float q=m>.003||rock>.5?sin(vW.x*.83+1.3*sin(vW.z*.61))*cos(vW.z*.77+1.2*sin(vW.x*.52)):0.;
        if(m>.003){ /* a torn line where two looks meet: sharp round rock, soft between grass, sand and earth */
          vec4 tb=ground(vLayerB,N,gx,gy); float rb=step(abs(vLayerB-13.),.5), any=max(rock,rb), e=mix(.2,.06,any), x=m+(q*.16+(tb.r+ta.r-1.)*.45)*min(1.,6.*m*(1.-m)), w=smoothstep(.5-e,.5+e,x);
          alb=mix(alb,tinted(tb,vColB,vCol2B,vLayerB,day),w); gloss=mix(gloss,max(.05,tb.a),w); rock=mix(rock,rb,w);
          alb*=1.-.55*any*exp(-(x-.5)*(x-.5)*160.); /* rock stands in a dark line, like everything solid */ }
        /* what is too steep to drive on is a wall: level bands of light and dark that no meadow has */
        if(rock>.01){ float s=rock*smoothstep(.90,.66,N.y), b=abs(fract(vW.y*.24+q*.10)-.5)*2.; alb*=mix(1.,mix(.60,1.22,smoothstep(.22,.55,b)),s); }
      }
    #elif defined(DETAIL)
      if(vLayer>.5||kind==${Kind.WINDOW}){
        vec4 t=texture(uTex,vec3(vUv,floor(vLayer+.5)));
        if(kind==${Kind.SCREEN}||kind==${Kind.CUTOUT}){
          if(t.a<.42) discard; vec3 pic=toLin(t.rgb); alb=pic*vCol;
          if(kind==${Kind.SCREEN}){ emit=pic*vCol*vSurf.y*(.12+1.78*uNight); alb*=mix(.85,.35,uNight); }
        } else {
          alb*=t.r*2.; alb=mix(alb,vCol2*(t.r*1.4+.3),t.g); gloss=max(gloss,t.a); if(vLayer>18.5&&vLayer<22.5) alb=mix(alb,vec3(.9,.87,.8),smoothstep(.72,.92,t.b)*(1.-uNight)); /* painted shop names by day */
          if(kind==${Kind.WINDOW}){
            vec2 cell=floor(vUv*uCells[int(vLayer+.5)]); float h=hash(cell+vSeed), h2=hash(cell.yx*1.7+3.1);
            float on=step(1.-(.16+.44*vSurf.y),h)*uNight; vec3 tint=h2<.62?vec3(1.,.66,.34):(h2<.86?vec3(.62,.86,1.):mix(vec3(1.,.36,.62),vec3(.35,1.,.86),step(.93,h2)));
            emit+=tint*t.b*on*(.45+.9*h2*h2)*1.05; metal=t.a*.4; pane=t.b;
          } else emit+=mix(vCol2,vec3(1.,.8,.5),.35)*t.b*(vSurf.y*1.5+.45)*max(.12+.88*uNight,vLayer>18.5&&vLayer<22.5?.5*smoothstep(.72,.92,t.b):0.);
          #ifdef ROAD
            wetMask=t.a;
          #endif
        }
      }
    #endif
    #if !defined(ROAD)&&!defined(TERRAIN)
    if(kind==${Kind.PAINT}||kind==${Kind.PAINT2}){ f0=.07+.06*day; gloss=max(gloss,.82);
      #ifdef CAR
        if(vDmg>.02){ /* hit metal: paint cracks off in ragged flakes, dark primer at the edge, bare steel and long scratches inside */
          float s1=vn2(sO*vec2(5.,11.)), s2=vn2(sO*vec2(13.,43.)+5.), q=vDmg*.72+(s1-.5)*.78+(s2-.5)*.36; float worn=smoothstep(.10,.46,q), bare=smoothstep(.52,.60,q);
          alb=mix(alb,alb*.55+vec3(.02,.018,.02),worn*.7*(1.-bare)); alb=mix(alb,vec3(.05,.045,.05),smoothstep(.45,.53,q)*(1.-bare)); alb=mix(alb,vec3(.33,.32,.35)*(.45+.95*s2*s2+.25*s1),bare); gloss*=1.-.5*worn; metal=bare*.55; }
      #endif
    }
    else if(kind==${Kind.METAL}){ metal=.9; }
    else if(kind==${Kind.GLASS}){ f0=.10; gloss=1.; alb*=.35;
      #ifdef CAR
        if(vDmg>.04){ float cr=cracks(sO,min(1.,vDmg*1.3)); alb+=vec3(.55,.65,.75)*cr*min(1.,vDmg*2.); gloss=mix(.85,.35,cr); }
      #endif
    }
    else
    #endif
    #ifndef TERRAIN
    if(kind==${Kind.GLOW}){ float fl=1.;
      #ifdef PROP
        fl=vState.x;
      #endif
      emit=vCol*vSurf.y*1.9*mix(.16,1.,uLit)*fl; if(vSurf.y<.58&&hb.x>0.) emit*=1.+1.3*beamBack(hb); /* whatever glows only faintly is a reflector: studs, posts, chevron boards */ }
    #endif
    #if !defined(ROAD)&&!defined(TERRAIN)
    else if(kind==${Kind.HEAD}||kind==${Kind.TAIL}){
      #if defined(CAR)||defined(POD)
        #ifdef CAR
          float on=vState.x, br=vState.y;
        #else
          float on=step(-.5,vState.z), br=max(0.,vState.z); /* -1 = a wreck, lights out */
        #endif
        float broken=step(.35,vDmg); emit=vCol*(kind==${Kind.HEAD}?5.*on*mix(.35,1.,uLit):(.9+5.*br)*on)*(1.-broken);
      #else
        emit=vCol*vSurf.y*3.;
      #endif
    }
    #endif
    #if defined(DETAIL)&&!defined(ROAD)
    if(kind==${Kind.WATER}){ f0=.04; gloss=1.; vec2 q=vW.xz; float t=uTime; vec2 g=vec2(cos(q.x*.21+t*.9)+cos(q.x*.13+q.y*.17-t*.7)+.6*cos(q.x*.9+q.y*.5+t*2.1), cos(q.y*.19-t*.8)+cos(q.y*.12-q.x*.2+t*.6)+.6*cos(q.y*.8-q.x*.6+t*1.9)); N=normalize(vec3(g.x*.035,1.,g.y*.035)); alb=mix(alb,uSkyTop*.42+vec3(.0,.10,.11),day*.8);
      float sh=vSurf.y; if(sh>.004){ /* shallow water: 1 at the water's edge, 0 where it is deep. Two soft lines of foam roll in, torn by slow noise */
        float n=cos(q.x*.31+1.7*sin(q.y*.23+t*.11))*.55+cos(q.x*.117-q.y*.19-t*.07)*.45, ph=fract((1.-sh)*2.4+t*.07+n*.16), line=smoothstep(.0,.05,ph)*smoothstep(.24,.05,ph)*smoothstep(-.45,.6,n+.35*cos(q.x*.9+q.y*1.3))*smoothstep(.12,.7,sh), edge=smoothstep(.86,.97,sh+.035*n+.02*sin(t*.55+q.x*.13));
        float foam=clamp(line*.55+edge*.6,0.,1.); alb=mix(alb,vec3(.34,.42,.47),foam); gloss=mix(1.,.25,foam); emit+=foam*vec3(.035,.05,.065)+sh*sh*vec3(.004,.016,.02)*uNight; } }
    #endif

    /* daylight: colours painted for lamp light open up, darkest first. Tarmac turns warm grey, its paint stays white */
    #ifdef ROAD
      if(day>0.) alb=mix(alb,pow(alb,vec3(.68))*vec3(1.03,1.,.93),day);
    #elif defined(LAND)
      /* done in tinted(), look by look */
    #elif defined(TERRAIN)
      if(day>0.) alb=mix(alb,pow(alb,vec3(abs(vLayer-1.)<.5?.68:.95)),day);
    #elif defined(DETAIL)
      if(day>0.&&kind!=${Kind.WATER}) alb=mix(alb,pow(alb,vec3(.84)),day);
    #endif
    #ifdef CAR
      /* fire: soot creeps back from the bonnet with a brown edge of blistered paint; a blast leaves a black shell with thin seams that still glow */
      if(uChar.x+uChar.y>.01){ float n=.55*vn2(sO*2.3)+.30*vn2(sO*6.7+3.)+.15*vn2(sO*19.); float s=max(uChar.y,uChar.x*smoothstep(1.3,-1.5,vO.z)); s=smoothstep(.0,.42,s*1.42-n*.74);
        float ash=.6*vn2(sO*3.7+11.)+.4*vn2(sO*11.+2.); alb=mix(alb,vec3(.20,.10,.06)*(.5+n),min(1.,s*(1.-s)*3.4)); alb=mix(alb,mix(vec3(.012,.011,.012),mix(vec3(.060,.036,.026),vec3(.062,.058,.062),n),smoothstep(.40,.95,ash))*(kind==${Kind.GLASS}?.35:1.),s*.95); gloss*=1.-.62*s; metal*=1.-.8*s; f0=mix(f0,.05,s); emit*=1.-.92*s;
        float glow1=smoothstep(.50,.92,1.-ash)*smoothstep(1.5,.35,vO.y); emit+=(vec3(1.5,.19,.014)*glow1*glow1+vec3(2.2,.62,.09)*smoothstep(.05,.0,abs(n-.5))*glow1)*(.75+.25*sin(uTime*6.+vO.z*4.))*uChar.z*uChar.z*s; }
    #endif
    float wetUp=uWet*smoothstep(.35,.9,N.y);
    #if !defined(CAR)&&!defined(POD)
      if(kind!=${Kind.WATER}&&kind!=${Kind.SCREEN}){ alb*=1.-.42*wetUp*(1.-gloss*.5); gloss=max(gloss,wetUp*.55); }
    #endif
    #ifdef ROAD
      float paint=uLit>0.?smoothstep(.16,.38,max(alb.r,alb.g)):0.; /* lines and arrows are full of glass beads */
    #endif
    vec4 lm=lampAt(vW.xz);
    float sh=shadow(vW,N); float ndl=dot(N,uSunDir); float sun=smoothstep(-.02,.45,ndl)*sh;
    vec3 amb=mix(uAmbDn,uAmbUp,N.y*.5+.5)*(vAo*.85+.15);
    /* lamps hang above: light tops fully, walls partly, and use the shadow map a little so cars sit on the road */
    float lw=.42+.58*max(N.y,0.), shade=day*(1.-.7*sun); vec3 light=amb+uSunCol*sun, lamp=vec3(0.);
    if(uNight>0.){ lamp=lm.rgb*uLampK*uNight; lamp/=1.+max(lamp.r,max(lamp.g,lamp.b))*.55; /* pools stay pools, they never burn the paint out */ float hg=max(0.,vW.y-lm.a); light+=lamp*((hg<7.?1.:exp(-(hg-7.)*.16))*lw*(vAo*.7+.3)*mix(.45,1.,sh)*1.35); }
    #if defined(CAR)||defined(POD)
      /* cars are jewellery: a soft fill from the camera side keeps their colour readable in the dark */
      light+=(vec3(.30,.32,.42)+lamp*.25)*(.35+.65*max(0.,dot(N,normalize(V+vec3(0.,.9,0.)))))*(.35+.65*uNight)*vAo;
    #endif
    #ifdef ROAD
      /* the road is the hero: it always has enough light of its own to read lanes, kerbs and whatever is coming */
      light+=vec3(.30,.32,.40)*(uNight*uNightK*(.55+.45*smoothstep(120.,20.,dist)))+vec3(.46,.44,.43)*shade;
    #endif
    #ifdef TERRAIN
      light+=(uSunCol*.6+vec3(.40,.45,.66)*uNightK)*((.4+.6*N.y)*uNight)+vec3(.26,.27,.30)*shade; /* moonlight: slopes and walls can be read off the road */ emit+=vec3(.010,.013,.023)*(uNight*uNightK*(.45+.55*N.y)); /* dark grass is never black */
      #ifdef LAND
        light+=vec3(.36,.42,.60)*(uNight*uNightK*vBlend.y*N.y*smoothstep(.26,.06,max(alb.r,alb.g))); /* and beside a road you see where the land goes */
      #endif
    #endif
    #if defined(DETAIL)&&!defined(ROAD)&&!defined(TERRAIN)
      light+=vec3(.11,.12,.18)*(uNight*uNightK*(.35+.65*smoothstep(.4,.9,N.y)))+vec3(.18,.17,.17)*shade;
    #endif
    #ifdef PROP
      light+=vec3(.15,.18,.27)*(uNight*uNightK*(.4+.6*smoothstep(.3,-.6,N.y))); /* light from the ground: the underside of a tree is dark, never a black hole */
    #endif
    light*=1.+(uNightK-1.)*.5*uNight;
    if(uFlash>0.) light+=vec3(.75,.8,1.)*uFlash*(.25+.75*max(0.,dot(N,normalize(vec3(.3,.9,.2)))));
    vec3 spec=vec3(0.);
    if(uMirror<.5){
      vec3 pl=vec3(0.); if(uPLn>0){ for(int i=0;i<uPLn;i++){ vec3 d=uPLp[i].xyz-vW; float r=length(d), a=1.-r/uPLp[i].w; if(a<=0.) continue; a*=a; vec3 L=d/max(r,.01); pl+=uPLc[i]*a*(max(0.,dot(N,L))*.8+.2); vec3 H=normalize(L+V); spec+=uPLc[i]*a*pow(max(0.,dot(N,H)),mix(12.,90.,gloss))*gloss; }
      /* however many blasts go off, together they brighten a surface, they never erase it */ light+=pl/(1.+max(pl.r,max(pl.g,pl.b))*.42); spec=min(spec,vec3(3.)); }
      #if defined(CAR)||defined(POD)
        spec*=.6; /* glossy paint next to a fire: a highlight, not a white car */
      #endif
      if(hb.x>0.){
        /* the road is hit at a grazing angle and is nearly black, so the ground gets a share of its own: a wide soft pool near the car, two lobes that reach far */
        float r2=hb.w*hb.w, wide=smoothstep(.62,.97,hb.y), lobe=smoothstep(.86,.95,hb.y)*exp(-hb.z*hb.z*85.);
        float wall=hb.x*(.45*wide+.75*lobe)/(1.+r2*.00011)*smoothstep(330.,230.,hb.w)*(.34+.66*max(0.,-dot(N,hd)));
        float floor_=hb.x*(wide*1.05/(1.+r2*.0010)+lobe*1.55/(1.+r2*.00055))*smoothstep(.5,11.,hb.w)*smoothstep(230.,70.,hb.w);
        #if defined(CAR)||defined(POD)
          wall*=1.7; /* the body of an oncoming car has to show between its lamps */
        #endif
        #ifdef ROAD
          if(paint>0.) floor_=mix(floor_,floor_*.75/(.6+floor_)+beamBack(hb)*.58,paint);
        #endif
        light+=uHeadC*mix(wall,floor_,smoothstep(.45,.85,N.y));
      }
    }
    #ifdef ROAD
      light=mix(light,min(light,vec3(2.4)),paint*uNight); /* lines are bright, they never glow */
    #endif
    vec3 col=alb*light*(1.-metal*.7);
    /* reflections */
    vec3 R=reflect(-V,N); float nv=max(0.,dot(N,V)); float fr=f0+(1.-f0)*pow(1.-nv,5.);
    #ifdef ROAD
      float pud=smoothstep(.45,.75,wetMask+(uWet-.5)*.7); float w=clamp(mix(-.07,.16,uNight)+uWet*.62+pud*.35*uWet,0.,1.);
      if(uMirror<.5){
        vec3 rf;
        if(uReflOn>.5){
          vec4 q=uReflM*vec4(vW,1.); vec2 uvR=q.xy/q.w; float jag=(texture(uTex,vec3(vW.xz*.23,1.)).r-.5);
          uvR.x+=jag*mix(.030,.008,pud)*(1.+uRain); float up=.012*clamp(10./max(dist,4.),.1,1.);
          vec3 soft=texture2D(uReflB,uvR+vec2(0.,-up)).rgb*1.25, sharp=texture2D(uRefl,uvR+vec2(0.,jag*.01)).rgb; rf=mix(soft,sharp,.12+.6*pud);
        } else rf=envAt(vW,normalize(R+vec3((hash(floor(vW.xz*9.))-.5)*.12,0.,0.)),.35,lm.a);
        float F=.05+.95*pow(1.-nv,3.2); F*=1.-.62*uNight*smoothstep(45.,170.,dist); /* far ahead the road would only be a mirror of the lights behind it: there it stays darker than its edges */ rf=rf/(1.+max(rf.r,max(rf.g,rf.b))*.5); rf=mix(vec3(dot(rf,vec3(.3,.55,.15))),rf,.8); col=col*(1.-F*w*.35)+rf*F*w*.62;
        if(uRain>.05&&dist<38.){ vec2 rc=floor(vW.xz*2.6); float ph=fract(uTime*1.7+hash(rc)*7.); vec2 o=fract(vW.xz*2.6)-.5-(vec2(hash(rc+3.),hash(rc+9.))-.5)*.5; float ring=smoothstep(.05,.0,abs(length(o)-ph*.38))*(1.-ph); col+=(uSkyHor+lamp*.7)*ring*uRain*.35*smoothstep(38.,8.,dist); }
      }
    #else
      if(gloss>.05&&uMirror<.5){
        vec3 F=mix(vec3(fr),alb*1.6+.04,metal); F=mix(F,vec3(.42+.4*fr),pane*day); F*=gloss*gloss*(metal>.5?1.3:1.)*(vAo*.6+.4);
        if(max(F.r,max(F.g,F.b))>.0016) col+=envAt(vW,R,1.-gloss,lm.a)*F; /* rough walls seen from the front would add less than the eye can tell from nothing: most of the city */
        vec3 H=normalize(uSunDir+V); spec+=uSunCol*sh*pow(max(0.,dot(N,H)),mix(20.,220.,gloss))*gloss*2.2; col+=spec*(f0*4.+metal);
      }
    #endif
    col+=emit;
    /* haze, tinted by the city and by the lamps you look through */
    float fog=1.-exp(-pow(dist*uFogDen,1.25)*exp(-max(0.,vW.y-uMirrorY)*uFogH));
    vec3 fc=mix(uSkyHor,uSkyTop,smoothstep(.0,mix(.27,.6,uNight),-V.y))+uGlowCol*exp(-max(0.,-V.y)*7.)*.42*uNight+uMist*pow(max(0.,-dot(V,uSunDir)),6.)+uFlash*.4;
    col=mix(col,fc,clamp(fog,0.,.97));
    gl_FragColor=vec4(max(col,0.),1.);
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
  world: { DETAIL: 1, CLIPY: 1 }, road: { DETAIL: 1, ROAD: 1 }, terrain: { DETAIL: 1, CLIPY: 1, TERRAIN: 1 }, prop: { DETAIL: 1, PROP: 1, CLIPY: 1 }, pod: { POD: 1 }, car: { CAR: 1 },
};
const cache = new Map<string, THREE.ShaderMaterial>();

/** Shared material for a variant. 'car' (and 'pod', which needs wheel pivots) return a fresh one each call because they own uniforms.
 *  opts: { ifx: true } for props with an `iFx` instanced attribute; { side: THREE.DoubleSide }; { see: true } = the city's own copy, which always turns see-through in front of the player's
 *  car (powerups/art.ts switches that off on the shared one, and with it every fallen tree and far prop stayed solid). The matching shadow material is material.userData.depth. */
export function midnight(variant: Variant, opts: { ifx?: boolean; side?: THREE.Side; see?: boolean } = {}): THREE.ShaderMaterial {
  const key = `${variant}|${!!opts.ifx}|${opts.side ?? 0}${opts.see ? '|see' : ''}`, own = variant === 'car' || variant === 'pod';
  if (!own && cache.has(key)) return cache.get(key)!;
  const extra: Record<string, THREE.IUniform> = variant === 'car' ? {
    uPart: { value: identityParts() }, uPaintA: { value: new THREE.Color(0xff3b2f) }, uPaintB: { value: new THREE.Color(0xf4f7ff) }, uState: { value: new THREE.Vector4(1, 0, 0, 0) }, uChar: { value: new THREE.Vector3() },
  } : variant === 'pod' ? { uPiv: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } } : {};
  const uniforms = { ...U, ...extra } as Record<string, THREE.IUniform>, defines = { ...DEF[variant], ...(opts.ifx ? { IFX: 1 } : {}) };
  const m = new THREE.ShaderMaterial({ name: 'midnight-' + key, vertexShader: VERT, fragmentShader: FRAG, uniforms, defines, side: opts.side ?? THREE.FrontSide });
  const d = new THREE.ShaderMaterial({ name: 'depth-' + key, vertexShader: VERT, fragmentShader: DEPTH_FRAG, uniforms, defines, side: THREE.DoubleSide, colorWrite: false });
  d.polygonOffset = true; d.polygonOffsetFactor = 2; d.polygonOffsetUnits = 4;
  m.userData.depth = d; if (!own) cache.set(key, m);
  return m;
}
export function identityParts(): Float32Array { const a = new Float32Array(PARTS * 16); for (let i = 0; i < PARTS; i++) a[i * 16] = a[i * 16 + 5] = a[i * 16 + 10] = a[i * 16 + 15] = 1; return a; }
