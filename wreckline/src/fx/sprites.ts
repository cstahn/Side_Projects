/**
 * Everything soft or streaky in the air, in ONE draw call: smoke, fireballs, sparks, flames, spray, beams and flashes.
 *
 * Blending is "premultiplied": a sprite may cover what is behind it (smoke), add light (sparks), or do both (a fireball that
 * cools into black smoke). That is why one draw call is enough, and why they can be sorted together.
 * Smoke, fire and water are flip-books of real gas (atlas.ts). Each corner of a sprite adds up the light that arrives there (sun with its shadows, sky, lamps, headlights, fires, blasts),
 * sorted by where it comes from as seen in the picture: right, left, above, below, the camera's side, behind. The book knows how the cloud looks in light from each of them.
 * Sprites melt into what is solid: into the ground by its height, into cars and walls by the depth of the last picture.
 */
import * as THREE from 'three';
import type { V3 } from '../core/types';
import { smooth } from '../core/math';
import { U } from '../render/midnight';
import { GLSL_BASE, GLSL_SUNNY, LIT, SHADE } from './shared';
import { BOOKS, PAGE, puffTexture } from './atlas';

export const T = {
  SMOKE: 0,   // lit, covers. rgb = its own colour. `heat` = how much a fire below it lights it up
  BALL: 1,    // burning gas in the air: `heat` 1.5 = white, 1 = orange, under .7 = black smoke with some fire left in it, 1 more than that (2 to 2.5) = a tongue of flame that is gone before it turns to soot. rgb = colour of the soot
  STREAK: 2,  // spark or drop, stretched along its speed, adds light. rgb = light. `heat` 1 = keeps its colour and is bright along all of it (a star, an electric arc)
  FLASH: 3,   // soft ball of light. rgb = light
  RING: 4,    // pressure wave in the air: a thin shell of dust and damp, lit. rgb = light it brings along, `heat` = how much stronger and thinner it is (a blast)
  JET: 5,     // boost flame along the axis. rgb = outer colour
  BEAM: 6,    // light cone in fog along the axis. rgb = light
  MIST: 7,    // fine spray and rain dust: lit, grainy
  DROP: 8,    // stretched water: lit, a little see-through
  LICK: 9,    // a fire that burns on something: the picture goes round for as long as it lives. Place = middle, axis = half its height. rgb unused
  BLAST: 10,  // fireball that stands on the road (its place is its foot): always upright. Like BALL
  SPLASH: 11, // water thrown up, side view: always upright, standing on its place. rgb = colour of the water
} as const;

const VERT = /* glsl */`
  attribute vec4 iP; /* place, half size */ attribute vec4 iC; /* colour, opacity */ attribute vec4 iA; /* axis (half length), kind */ attribute vec4 iM; /* age 0..1, turn, heat, seed */
  uniform mat4 uWas; uniform float uMirror;
  uniform vec2 uPx; uniform vec4 uCar; varying vec2 vQ, vUv; varying vec3 vW; varying vec4 vC, vHz, vM, vWas; varying vec3 vR, vT, vS, vF, vK; varying float vSoft; flat varying int vKind; flat varying vec4 vBook; /* page, cell now, next cell, how far between them */ flat varying float vLane; /* how much of it goes where the player is about to drive */ flat varying vec3 vGrid; /* cells across and down, glow setting */
  ${GLSL_BASE}${GLSL_SUNNY}
  vec3 aR, aU, aV; /* the picture's own axes in the world: right, up, towards the eye */ vec3 gR=vec3(0.), gL=vec3(0.), gT=vec3(0.), gD=vec3(0.), gF=vec3(0.), gB=vec3(0.);
  void shine(vec3 c, vec3 d){ vec3 k=vec3(dot(d,aR),dot(d,aU),dot(d,aV)), q=k*k; if(k.x>0.) gR+=c*q.x; else gL+=c*q.x; if(k.y>0.) gT+=c*q.y; else gD+=c*q.y; if(k.z>0.) gF+=c*q.z; else gB+=c*q.z; }
  void gather(vec3 w, vec3 c, float foot){
    vec3 m=(uAmbUp+uAmbDn)*.125+uGlowCol*.10*uNight; gR+=m; gL+=m; gF+=m; gB+=m; shine(uAmbUp*.42,vec3(0.,1.,0.)); shine(uAmbDn*.42,vec3(0.,-1.,0.));
    if(uNight<1.||uSunCol.b>.02) shine(uSunCol*sunny(c),uSunDir);
    if(uNight>0.){ vec4 lm=lampAt(w.xz); float h=max(0.,w.y-lm.a); vec3 L=lm.rgb*uLampK*uNight*(h<7.?1.:exp(-(h-7.)*.16))*(vKind==${T.MIST}?.55:1.); L=mix(vec3(lum(L)),L,.5); /* light that wanders about in a cloud loses its colour */ shine(L*.62,vec3(0.,1.,0.)); L*=.16; gR+=L; gL+=L; gF+=L; gB+=L; }
    for(int i=0;i<uPLn;i++){ vec3 d=uPLp[i].xyz-w; float r=length(d), a=max(0.,1.-r/uPLp[i].w); vec3 L=uPLc[i]*a*a*(vKind==${T.BALL}||vKind==${T.BLAST}?.16:.85); /* a fireball is lit by its own fire, and that is in the book */ shine(mix(vec3(lum(L)),L,.60),d/max(r,.05)); }
    vec3 hd=w-uHeadP.xyz; float hr=length(hd); if(uHeadP.w>0.&&uNight>0.&&hr<60.){ vec3 l=hd/max(hr,.1); float cone=smoothstep(.86,.99,dot(l,uHeadD)); shine(uHeadC*uHeadP.w*cone*uNight*.55/(1.+hr*hr*.006),-l); }
    shine(vec3(.75,.8,1.)*uFlash,vec3(0.,1.,0.)); }
  void main(){
    vec2 q=position.xy*2.; vQ=q; vKind=int(iA.w+.01); vLane=max(0.,iA.w-float(vKind))*1.25; vM=iM; vC=iC; float s=iP.w, k=1., age=iM.x; vec3 c=iP.xyz, w; vec4 vc=viewMatrix*vec4(c,1.); float depth=-vc.z;
    float al=length(iA.xyz); vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); aV=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    bool gas=vKind==${T.SMOKE}||vKind==${T.BALL}||vKind==${T.MIST}||vKind==${T.BLAST}, book=gas||vKind==${T.LICK}||vKind==${T.SPLASH};
    float flip=book&&fract(iM.w*7.31)<.5?-1.:1.;
    if(al>.001){
      vec3 ax=iA.xyz/al, tv=normalize(cameraPosition-c); vec3 sd=cross(ax,tv); float sl=length(sd); sd=sl>.02?sd/sl:rt; aR=sd; aU=ax;
      float mn=depth*uPx.x*(vKind==${T.STREAK}||vKind==${T.DROP}?.80:.0); if(mn>s){ k=s/mn; s=mn; }
      float wide=vKind==${T.BEAM}?mix(.10,1.,q.y*.5+.5):1.; float endOn=smoothstep(.0,.35,sl);
      w=c+iA.xyz*q.y+sd*q.x*s*wide; if(vKind==${T.JET}||vKind==${T.LICK}) w+=up*q.y*s*(1.-endOn)*.6; else if(gas) w+=up*q.y*s*(1.-endOn); if(vKind==${T.JET}) k*=mix(.4,1.,endOn); if(vKind==${T.BEAM}) k*=mix(.25,1.,endOn);
    } else { float a=vKind==${T.SMOKE}||vKind==${T.MIST}?iM.y:vKind==${T.BALL}?(fract(iM.y*.159)-.5)*1.1:0., cs=cos(a), sn=sin(a); aR=rt*cs+up*sn; aU=up*cs-rt*sn; w=c+(aR*q.x+aU*q.y)*s; }
    /* which two pictures of the book, and how far between them */
    vUv=vec2(.5+.5*q.x*flip,.5-.5*q.y); aR*=flip; vGrid=vec3(4.,4.,uGlowK); vBook=vec4(0.);
    if(book){ float f=0., first=0., last=15., pg=${PAGE.smoke}.;
      if(vKind==${T.SMOKE}||vKind==${T.MIST}) f=15.*pow(min((vKind==${T.MIST}?.30+.7*age:age)*1.02,1.),.77); else if(vKind==${T.LICK}){ f=fract(uTime*1.25+iM.w*3.7)*16.; pg=${PAGE.mixed}.; vGrid.x=8.; } else if(vKind==${T.SPLASH}){ pg=${PAGE.mixed}.; first=8.; last=7.; f=7.*pow(age,.74); }
      else { pg=vKind==${T.BLAST}?${PAGE.road}.:${PAGE.air}.; f=iM.z>1.9?2.+7.5*age:iM.z<.7?15.*pow(mix(.44,1.,age),.69):2.7+12.3*pow(age,.86); } /* a fireball begins where its folds show: the first pictures of the books are only a bright cloud */
      float i=floor(f); vBook=vec4(pg,first+i,first+(vKind==${T.LICK}?mod(i+1.,16.):min(i+1.,last)),f-i); }
    vec4 lm=lampAt(w.xz); vSoft=w.y-lm.a;
    /* readability comes first: nothing soft may sit on the lens, or between the lens and the player's car */
    if(vKind==${T.BALL}||vKind==${T.LICK}) k*=smoothstep(1.4,4.2+s*1.5,depth)*(1.-smoothstep(.15,.33,s/max(depth,.1))*smoothstep(.03,.13,age)*(vKind==${T.LICK}?.5:1.))*smoothstep(1.2,.7,s/max(depth,.1)); /* a blast in your face is gone after 0.3 s */
    else if(vKind==${T.BLAST}) k*=smoothstep(1.4,4.2+s*.9,depth)*(1.-smoothstep(.46,.75,s/max(depth,.1))*smoothstep(.03,.13,age))*smoothstep(1.3,.8,s/max(depth,.1));
    else if(vKind==${T.SMOKE}||vKind==${T.MIST}) k*=vKind==${T.MIST}?smoothstep(1.2,3.4+s,depth)*smoothstep(.40,.20,s/max(depth,.1)):smoothstep(1.6,5.+s*1.4,depth)*smoothstep(.72,.45,s/max(depth,.1)); /* a cloud that would fill the picture makes room */ else if(vKind==${T.SPLASH}) k*=smoothstep(.8,4.,depth)*smoothstep(1.35,.65,s/max(depth,.1)); /* a crown wider than the picture would be a white wall */ else if(vKind==${T.STREAK}) k*=smoothstep(.5,3.,depth); else k*=smoothstep(.15,.7,depth);
    if(uCar.w>0.&&gas){ vec3 tc=uCar.xyz-cameraPosition, ts=c-cameraPosition; float cd=length(tc); vec3 u=tc/max(cd,.1); float along=dot(ts,u), side=length(ts-u*along); k*=1.-uCar.w*(vKind==${T.MIST}?.25:.86)*smoothstep(cd+1.6,cd-.4,along)*step(0.,along)*smoothstep(2.4+s*.7,1.0,side*cd/max(along,1.)); }
    vR=vT=vS=vF=vK=vec3(0.);
    if(gas||vKind==${T.DROP}||vKind==${T.SPLASH}||vKind==${T.RING}){ gather(mix(c,w,.8),c,lm.a); if((vKind==${T.SMOKE}||vKind==${T.BALL})&&iM.z>0.&&iM.z<.7||vKind==${T.SMOKE}&&iM.z>0.) shine(vec3(1.,.36,.10)*iM.z*(vKind==${T.BALL}?(iM.z<.25?5.5:2.)*uNight:1.) /* smoke that stands over a fire: lit from below, or nobody would see it at night */*(1.-age)*(1.-age),vec3(0.,-1.,0.));
      /* what the book has no picture of is made from what it has: light from below, from the camera's side, and from behind (which shines through where the cloud is thin) */
      vec3 side=gD*.30+gF*.08+gB*.20; vR=gR+side; vS=gL+side; vT=gT-gD*.5+gB*.03; vF=gD*.50+gF*.60+gB*.20; vK=gD*.20+gF*.25+gB*(vKind==${T.MIST}||vKind==${T.SPLASH}||vKind==${T.DROP}?1.5:.70); /* numbers: a fit over all pictures of the books, tools/fx/books.py */ }
    vHz=hazeAt(w); vW=w; vC.a*=k; vWas=uWas*vec4(w,1.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
    if(vC.a<.006||depth<.12) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; precision highp sampler2DArray; uniform sampler2D tPuff; uniform highp sampler2D tDepth; uniform sampler2DArray tBook, tMove; uniform vec2 uBook; uniform vec4 uSolid; /* 1 = there is a depth picture, near, far, 1 = fine work */ uniform float uTime, uMirror;
  varying vec2 vQ, vUv; varying vec3 vW; varying vec4 vC, vHz, vM, vWas; varying vec3 vR, vT, vS, vF, vK; varying float vSoft; flat varying int vKind; flat varying vec4 vBook; flat varying float vLane; flat varying vec3 vGrid;
  uniform vec4 uCar, uCarF; /* the player's car: middle and strength; way it points and half its length */ uniform vec3 uCarS; /* half width, half height, how much wider than the car the clear view is: 1 while one drives, 2 round a wreck that is steered (Crash Mode) */
  /* nothing soft lies like a veil over the car you drive: where the eye looks at its body, a cloud in front of it thins out */
  float veil(){ if(uCar.w<=0.) return 1.; vec3 o=cameraPosition-uCar.xyz, d=vW-cameraPosition; float l=length(d); d/=max(l,.01); vec3 F=uCarF.xyz, R=vec3(-F.z,0.,F.x), k=1./vec3(uCarS.x,uCarS.y,uCarF.w); vec3 a=vec3(dot(o,R),o.y,dot(o,F))*k, b=vec3(dot(d,R),d.y,dot(d,F))*k; float t=-dot(a,b)/dot(b,b); if(t<=0.||l>t+.6) return 1.; return 1.-min(.90,.82*uCar.w)*smoothstep(1.30*uCarS.z,.16+.62*uCarS.z,length(a+b*t)); }
  uniform vec4 uLane, uLaneK; /* the player's car: place x z, way it goes x z; bend of its way, how much to clear, height of the road there, slope */ uniform float uHurry; /* 1 = a corner or an oncoming car behind it: the free way is twice as long, higher, and widens towards the crossing */
  /* the 45 metres in front of the car stay free to look through: 7 m wide and 3 m high, along the way it drives */
  float gate(){ vec2 d=vW.xz-uLane.xy; float al=dot(d,uLane.zw); float far=52.+48.*uHurry, wide=uHurry*(.8+al*.05); if(al<-1.||al>far) return 0.; float sd=d.y*uLane.z-d.x*uLane.w-uLaneK.x*al*al, y=vW.y-uLaneK.z-uLaneK.w*al; return smoothstep(4.9+wide,3.3+wide,abs(sd))*smoothstep(-1.,3.,al)*smoothstep(far,far-10.,al)*smoothstep(4.4+1.8*uHurry,2.8+1.4*uHurry,y); }
  float lum3(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
  /* burning petrol: soot that hardly glows, deep red, orange, gold, white. A steep curve, as glowing things have it: twice as hot is eight times as bright, and the film of render/post.ts turns the lower half to gold instead of salmon */
  vec3 fire(float h){ h=clamp(h,0.,1.2); float q=h*h*h*mix(.62,1.12,smoothstep(.40,.95,h)) /* the skin darker, the folds brighter: that is what makes it look hot */, r=min(h*h,1.), r4=r*r*r*r; /* past white only brighter, never bluer */ return vec3(5.,2.95*r,.36*r4*r)*q; }
  vec4 read(vec2 uv){
    if(uBook.x<.5){ vec4 t=texture2D(tPuff,vec2(.25)+(uv-.5)*.48); return vec4(.55,.75-uv.y*.35,.5,t.a*(1.-.6*vM.x)); }
    vec2 g=vGrid.xy, a=vec2(mod(vBook.y,g.x),floor(vBook.y/g.x)), b=vec2(mod(vBook.z,g.x),floor(vBook.z/g.x)), m=(texture(tMove,vec3((a+uv)/g,vBook.x)).rg-.50196)*2.*uBook.y;
    return mix(texture(tBook,vec3((a+clamp(uv-m*vBook.w,.008,.992))/g,vBook.x)),texture(tBook,vec3((b+clamp(uv+m*(1.-vBook.w),.008,.992))/g,vBook.x)),vBook.w); }
  vec3 lit(float r, float t, float l, float a){ float n=1.-a; return max(vR*r+vS*l+vT*t+vF+vK*n*(.35+.65*n),0.); } /* n: thin places */
  /* 0 where something solid begins, 1 a little in front of it. The depth is one picture old: a car has moved on since, so whatever lay well behind it then is drawn in full, and the depth test of this picture decides */
  float clear(float deep){ if(uSolid.x<.5||uMirror>.5) return 1.; vec2 u=vWas.xy/vWas.w*.5+.5; if(vWas.w<.2||u.x<0.||u.x>1.||u.y<0.||u.y>1.) return 1.; float d=texture2D(tDepth,u).r, z=uSolid.y*uSolid.z/(uSolid.z-d*(uSolid.z-uSolid.y)); z-=vWas.w; return z>0.?smoothstep(0.,deep,z):smoothstep(0.,.35,-z); }
  void main(){
    vec3 c=vec3(0.); float a=0., add=1.-vHz.a, age=vM.x;
    if(vKind==${T.STREAK}){ /* a hot grain drawn out by the shutter: brightest at its head, white at first, then yellow, then a dull orange */ float x=1.-abs(vQ.x), t=vQ.y*.5+.5; float e=vM.z>.5?x*x*(.35+.65*x):x*sqrt(x)*(.05+.95*t*t)*smoothstep(1.,.93,t); vec3 cool=vM.z>.5?vec3(1.):mix(vec3(1.),vec3(.85,.34,.10),smoothstep(.05,.95,age)); c=3.2*cool*(vC.rgb+lum3(vC.rgb)*vec3(1.,.92,.78)*(1.-age)*(1.-age)*.8)*e*vC.a*add; }
    else if(vKind==${T.DROP}){ float x=1.-abs(vQ.x), t=vQ.y*.5+.5; float e=x*smoothstep(0.,.45,t)*smoothstep(1.,.8,t)*vC.a; c=vC.rgb*(vR+vS+vT+vF+vK)*e*.55; a=e*.30; c=mix(c,vHz.rgb*a,vHz.a); }
    else if(vKind==${T.FLASH}){ float r=length(vQ); /* gas and vapour that glow for an instant: no star, a ragged ball */ float n=texture2D(tPuff,vQ*.11+vM.w*vec2(3.1,7.7)).b; float g=pow(max(0.,1.-r),3.2)*(.55+.9*n)+exp(-r*r*70.*(1.6-n))*1.9*step(.01,vM.z)+exp(-r*r*70.)*1.1; c=vC.rgb*g*vC.a*add*smoothstep(-.2,.6,vSoft); }
    else if(vKind==${T.RING}){ float r=length(vQ); float e=smoothstep(vM.z>0.?.80:.62,vM.z>0.?.965:.93,r)*smoothstep(1.,vM.z>0.?.975:.95,r); float n=texture2D(tPuff,vec2(vQ*.22+vM.w)).b; e*=(.25+1.2*n*n)*(1.+vM.z); a=e*.022*vC.a*smoothstep(0.,2.5,vSoft); c=(vR+vS+vT+vF+vK)*.42*a+vC.rgb*e*.012*vC.a*add*smoothstep(0.,2.5,vSoft); c=mix(c,vHz.rgb*a,vHz.a); }
    else if(vKind==${T.JET}){ /* burning gas shot out of a pipe: a thin clear blue mantle, a white-hot core with a few knots, torn at its end */ float t=vQ.y*.5+.5; float n=texture2D(tPuff,vec2(vQ.x*.09+vM.w,t*.22-uTime*3.4)).b-.45, n2=texture2D(tPuff,vec2(vQ.x*.21-vM.w,t*.5-uTime*5.3)).b-.45; float x=vQ.x+(n*.5+n2*.3)*t*t; float w=(1.-t*.82)*(.40+.55*smoothstep(0.,.18,t))*(1.+n*.6); float e=pow(clamp(1.-abs(x)/max(w,.02),0.,1.),1.35)*smoothstep(1.,.30,t+n*.35);
      float core=pow(clamp(1.-abs(x)/max(w*.42,.02),0.,1.),1.2)*smoothstep(.62,0.,t); float dia=.55+.9*pow(.5+.5*cos(t*27.-1.2),4.)*smoothstep(.55,.04,t); vec3 tip=mix(vC.rgb,vC.rgb*vec3(1.05,.74,.46)+vec3(.12,.05,.0),smoothstep(.2,.85,t)); c=(tip*e*1.7*(1.1-t)+(vC.b<vC.r*.5?vec3(3.6,2.3,.8):vec3(2.9,3.0,3.3))*core*dia)*vC.a*add; }
    else if(vKind==${T.BEAM}){ float t=vQ.y*.5+.5; float n=texture2D(tPuff,vec2(vQ.x*.13+uTime*.021+vM.w,t*.45-uTime*.05)).b; float e=pow(max(0.,1.-abs(vQ.x)),1.5)*exp(-t*2.1)*smoothstep(1.,.45,t)*smoothstep(0.,.02,t); c=vC.rgb*e*(.25+1.6*n)*vC.a*add*smoothstep(-.02,.5,vSoft); }
    else {
      vec4 t=read(vUv); if(t.a<.004) discard; float soft=vKind==${T.LICK}?smoothstep(-.10,.10,vSoft):vKind==${T.SPLASH}?smoothstep(1.,.86,vUv.y):vKind==${T.BLAST}?smoothstep(-.12,.45,vSoft):smoothstep(-.10,.60,vSoft);
      if(uSolid.w>.5&&vKind!=${T.LICK}&&vKind!=${T.SPLASH}){ /* close up: wisps finer than the pictures, only where the cloud is neither thick nor gone */ float n=texture2D(tPuff,vUv*.55+vM.w*vec2(5.3,9.1)).b-.5; t.a=clamp(t.a+n*.62*t.a*(1.-t.a)*1.6,0.,1.); }
      soft*=clear(vKind==${T.LICK}?.35:vKind==${T.SPLASH}?.5:.9); if(vKind==${T.SMOKE}||vKind==${T.MIST}||vKind==${T.SPLASH}||(uCarS.z>1.&&vKind!=${T.LICK})) soft*=veil(); /* round the wreck one steers there is a clear hole in the fireball too: from the side it is as big as ever */ if(vLane>.01&&uMirror<.5) soft*=1.-vLane*uLaneK.y*gate(); a=t.a*vC.a*soft;
      if(vKind==${T.BALL}||vKind==${T.BLAST}||vKind==${T.LICK}){
        float x=t.r-.50196, m=.42+.05*t.g, h=vKind==${T.LICK}?t.b*1.265*(.55+.45*vM.z):t.b*t.b*1.6*(vM.z<.7?vM.z*1.7:(.34+.42*(vM.z>1.9?vM.z-1.:vM.z))*mix(.92,1.,smoothstep(.03,.13,vM.x))); vec3 e=fire(h); /* where it glows is in the book: in the folds, not on the skin */
        if(vKind==${T.LICK}){ c=e*a*add; a*=.75*smoothstep(.02,.4,h); }
        else { c=(vC.rgb*lit(max(m+x,0.),t.g,max(m-x,0.),t.a)+e*(1.-vHz.a*.6))*a; c=mix(c,vHz.rgb*a,vHz.a*.8); }
      } else if(vKind==${T.MIST}){ float f=texture2D(tPuff,vUv*2.3+vM.w).b; a*=.52+.80*f*f; c=vC.rgb*lit(t.r,t.g,t.b,t.a)*a; c=mix(c,vHz.rgb*a,vHz.a); }
      else { c=vC.rgb*lit(t.r,t.g,t.b,t.a)*a; c=mix(c,vHz.rgb*a,vHz.a); }
    }
    if(vKind!=${T.SMOKE}&&vKind!=${T.MIST}&&vKind!=${T.DROP}&&vKind!=${T.SPLASH}) c*=.55+.45*min(vGrid.z,1.);
    float hot=max(c.r,max(c.g,c.b)); if(a<.002&&hot<.003) discard; if(vKind==${T.STREAK}||vKind==${T.FLASH}||vKind==${T.JET}) a=max(a,.85*smoothstep(.04,.5,hot)); /* a spark is drawn as long as it flies while the shutter is open: marked, so that the blur of speed leaves it alone (alpha of the picture, see below) */ gl_FragColor=vec4(max(c,0.),clamp(a,0.,1.));
  }`;

/** Kinds that cover the picture (what fill and ration count), and the burning ones among them. */ const GAS = new Uint8Array(16), HOT = new Uint8Array(16); for (const k of [T.SMOKE, T.BALL, T.MIST, T.BLAST]) GAS[k] = 1; for (const k of [T.BALL, T.BLAST]) HOT[k] = 1;
/** These stand on their place instead of floating round it: their foot is 3 % above the lower edge of the picture. */ const FOOT = new Uint8Array(16); FOOT[T.BLAST] = FOOT[T.SPLASH] = 1; const STAND = .94;
/** Where there is no depth to read. */ const NOTHING = new THREE.Texture();
/** What has to make room first when the list is full (see `rank`); BALL gets more for its heat. */ const RANK = new Uint8Array(16).fill(2); for (const k of [T.STREAK, T.DROP]) RANK[k] = 0; for (const k of [T.SMOKE, T.MIST, T.BALL]) RANK[k] = 1; for (const k of [T.FLASH, T.RING, T.BLAST]) RANK[k] = 3;
const BUCKETS = 256, ss = smooth;
/** In every mode, in layers over the whole picture: how much smoke, how much burning gas, and how much of everything soft together with flashes and shock rings, is drawn at most. First goes what nobody
 *  can see: puffs behind other puffs that already hide them (a coarse picture of GW x GH cells says which). Only what is still over the limit is thinned out: some puffs go, the others get denser
 *  (`denser`). Smoke gives way first, but keeps half of its share; fire always keeps most of its puffs, also while it cools, so a blast stays as big as it is. */ export const RATION = { soft: 2, hot: 2.1, all: 3.4, least: .16, fire: .65 };
const GW = 32, GH = 16;
/** A flash or a ring that is weaker than this only costs. */ const FAINT = .045;
/** Opacity of a puff that stands for 1/keep of them, two at most: in a thick cloud that is enough, and a lone puff over the street must not turn into a black ball. */ export const denser = (a: number, keep: number): number => (a <= 0 ? 0 : Math.max(a, Math.min(.94, 1 - Math.pow(1 - Math.min(.99, a), 1 / Math.max(.5, keep)))));
/** Share of the player's clock that flashes keep in slow motion, and the part of a fireball's life in which it is white. */ export const QUICK = .75, WHITE = .22; /** Seconds until a fireball that began white is golden. */ export const PALE = .18;
const P0 = new THREE.Vector3();
export class Sprites {
  readonly mesh: THREE.Mesh; live = 0; /** How many times the soft sprites cover the whole screen (what the graphics chip pays for). */ fill = 0; /** 0..1 how far that is over what a phone can take: then a part of the older smoke steps back. */ private crowd = 0;
  /** Smoke is rationed (RATION): fx.ts switches it on in every mode. It began in Crash Mode, where the camera stands 17 m from a burning wreck for ten seconds. */ ration = false; /** Layers over the picture before anything is thinned out, clipped to the picture: smoke and cooling fire, burning gas. */ readonly want = { soft: 0, hot: 0 }; /** Shares that are drawn now. */ readonly keep = { soft: 1, hot: 1 };
  /** Only while a crash is being shown: what is nearer to the lens than the wreck goes altogether. */ watch = true;
  /** 0..1: the last look of a crash. Black smoke rises faster and is thinner, so that one sees what has come down in it. Fire and bangs stay as they are. */ airy = 0;
  /** The way in front of the car one drives (set by fx.ts): place and direction; bend, 0..1 how much it is kept clear, height of the road, slope. */ readonly lane = { value: new THREE.Vector4(0, 0, 0, -1) }; readonly laneK = { value: new THREE.Vector4(0, 0, 0, 0) }; /** 0..1: behind what burns there one needs to see something soon: a corner nearer than 100 m, or a car that comes towards one (fx.ts). Then fire rises off the lane, and the lane is clear after half a second. */ readonly hurry = { value: 0 }; /** Tyre smoke of others: it never belongs to a blast, so it is out of the lane from its first moment. */ private soon: Uint8Array; /** How much of a puff goes there. */ private gone = .67; /** How thick everything in the free lane would be together: 0 = clear, 1 = one sees a third of what is behind. */ way = 0;
  readonly px: Float32Array; readonly py: Float32Array; readonly pz: Float32Array; readonly vx: Float32Array; readonly vy: Float32Array; readonly vz: Float32Array;
  readonly ax: Float32Array; readonly ay: Float32Array; readonly az: Float32Array;
  private t: Float32Array; private max: Float32Array; private s0: Float32Array; private s1: Float32Array; private rot: Float32Array; private spin: Float32Array; private drag: Float32Array; private grav: Float32Array;
  private cr: Float32Array; private cg: Float32Array; private cb: Float32Array; private ca: Float32Array; private heat: Float32Array; private seed: Float32Array; private floor: Float32Array; private len: Float32Array; private kind: Uint8Array; private flag: Uint8Array; /** Who has to go when the list is full: 0 sparks, 1 dust, 2 dark smoke, 3 never (fireballs, flashes, the column). */ private rank: Uint8Array;
  private order: Uint16Array; private key: Uint8Array; private count = new Uint16Array(BUCKETS + 1); private cur = 0; private top = 0;
  private iP: THREE.InstancedBufferAttribute; private iC: THREE.InstancedBufferAttribute; private iA: THREE.InstancedBufferAttribute; private iM: THREE.InstancedBufferAttribute; private all: THREE.InstancedBufferAttribute[]; private g = new THREE.InstancedBufferGeometry(); /** Player's car, w = how much to keep it clear of smoke. */ readonly car = { value: new THREE.Vector4(0, 0, 0, 0) }; /** Which way it points, w = half its length; half width and half height. */ readonly carF = { value: new THREE.Vector4(0, 0, -1, 2.3) }; readonly carS = { value: new THREE.Vector3(1, .7, 1) }; private px2 = { value: new THREE.Vector2(.002, 0) };
  /** Depth of the last picture, x = 1 when it may be used, near, far, w = 1 for wisps finer than the books. */ private solid = { value: new THREE.Texture() as THREE.Texture }; private solidK = { value: new THREE.Vector4(0, .15, 1800, 0) }; private was = { value: new THREE.Matrix4() }; private lastVP = new THREE.Matrix4(); private lastAt = new THREE.Vector3(1e9, 0, 0); private lastTo = new THREE.Vector3();
  /** Once per picture, before it is drawn. depth = the depth picture of the last one, or null (none is kept at quality low, or it is being drawn into right now). fine = wisps finer than the books. After a jump of the camera there is nothing to compare with. */
  behind(cam: THREE.PerspectiveCamera, depth: THREE.Texture | null, fine: boolean): void {
    const e = cam.matrixWorld.elements, d = this.lastAt.distanceToSquared(P0.set(e[12], e[13], e[14])), turn = -(e[8] * this.lastTo.x + e[9] * this.lastTo.y + e[10] * this.lastTo.z), K = this.solidK.value; this.lastAt.copy(P0); this.lastTo.set(-e[8], -e[9], -e[10]); this.solid.value = depth ?? NOTHING; /* never the last one: post.ts has thrown it away by then, and three.js would make it again for good */
    K.set(depth && d < 25 && turn > .9 ? 1 : 0, cam.near, cam.far, fine ? 1 : 0); this.was.value.copy(this.lastVP); this.lastVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }

  constructor(readonly cap: number, private ground: (x: number, z: number) => number) {
    const f = (): Float32Array => new Float32Array(cap + 1); /* the last place is never drawn: whoever finds no room writes there */ this.px = f(); this.py = f(); this.pz = f(); this.vx = f(); this.vy = f(); this.vz = f(); this.ax = f(); this.ay = f(); this.az = f();
    this.t = f(); this.max = f(); this.s0 = f(); this.s1 = f(); this.rot = f(); this.spin = f(); this.drag = f(); this.grav = f(); this.cr = f(); this.cg = f(); this.cb = f(); this.ca = f(); this.heat = f(); this.seed = f(); this.floor = f(); this.len = f();
    this.kind = new Uint8Array(cap + 1); this.front = f(); this.flag = new Uint8Array(cap + 1); this.rank = new Uint8Array(cap + 1); this.soon = new Uint8Array(cap + 1); this.order = new Uint16Array(cap); this.key = new Uint8Array(cap);
    const g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n: string): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.iP = at('iP'); this.iC = at('iC'); this.iA = at('iA'); this.iM = at('iM'); this.all = [this.iP, this.iC, this.iA, this.iM]; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ name: 'fx-sprites', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...LIT, ...BOOKS, tPuff: { value: puffTexture() }, uPx: this.px2, uCar: this.car, uCarF: this.carF, uCarS: this.carS, uMirror: U.uMirror, ...SHADE, tDepth: this.solid, uSolid: this.solidK, uWas: this.was, uLane: this.lane, uLaneK: this.laneK, uHurry: this.hurry }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(g, m); { /* gfx.ts closes the alpha channel after the sky; sparks may write into it */ this.mesh.onBeforeRender = (r) => { if (U.uMirror.value < .5) r.getContext().colorMask(true, true, true, true); }; this.mesh.onAfterRender = (r) => { if (U.uMirror.value < .5) r.getContext().colorMask(true, true, true, false); }; } this.mesh.frustumCulled = false; this.mesh.renderOrder = 20.5; /* smoke hides street-lamp halos (20) but not the lamps of cars (21) */ this.mesh.visible = false; this.mesh.name = 'fx-sprites';
  }
  /** Add one. Returns its slot so the caller can set axis, floor and so on with the helpers below. When the list is full the least important one near by goes (`rank`), or this one is not drawn at all: never a fireball for a spark. */
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, r: number, g: number, b: number, a: number, drag = 0, grav = 0, heat = 0): number {
    let i = this.cur; const n = this.cap, rank = RANK[kind] + (kind === T.BALL ? (heat > 1.9 ? 1 : heat < .7 ? 1 : 2) : 0);
    if (this.live < n) for (let k = 0; k < n && this.max[i] > 0; k++) i = i + 1 === n ? 0 : i + 1;
    else { let low = 9; for (let k = 0, j = i; k < 160 && low >= 1; k++, j = j + 1 === n ? 0 : j + 1) { const w = this.rank[j] + 1 - Math.min(1, this.t[j] / this.max[j]) * .999; if (w < low) { low = w; i = j; } } if (Math.floor(low) > rank || (rank === 3 && low > 3.4)) i = n; }
    if (i < n) { this.cur = i + 1 === n ? 0 : i + 1; if (i >= this.top) this.top = i + 1; if (this.max[i] <= 0) this.live++; } this.rank[i] = rank;
    this.kind[i] = kind; this.flag[i] = this.soon[i] = 0; this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.t[i] = 0; this.max[i] = Math.max(life, 1e-4); this.s0[i] = s0; this.s1[i] = s1; this.cr[i] = r; this.cg[i] = g; this.cb[i] = b; this.ca[i] = a;
    this.drag[i] = drag; this.grav[i] = grav; this.heat[i] = heat; this.seed[i] = Math.random() * .9999; this.rot[i] = Math.random() * 6.283; this.spin[i] = (Math.random() - .5) * 1.2; this.ax[i] = this.ay[i] = this.az[i] = 0; this.len[i] = 0; this.floor[i] = -1e9; return i;
  }
  /** This one stays, however full it gets. */ hold(i: number): void { this.rank[i] = 3; }
  /** This one is never in the way, not even for the first third of a second. */ yield(i: number): void { this.soon[i] = 1; }
  /** Stretched along its own speed: sec = shutter time. floor = ground height it bounces on. Smoke and fire are never shorter than wide, so a tongue that slows down becomes a ball. */
  streak(i: number, sec: number, floor: number): void { this.len[i] = sec; this.floor[i] = floor; }
  /** Fixed axis (half length vector) for jets, beams and flames. */
  axis(i: number, x: number, y: number, z: number): void { this.ax[i] = x; this.ay[i] = y; this.az[i] = z; }
  /** Drawn for one frame only, wherever the owner puts it. */
  once(i: number, age = .3, seed = -1): void { this.flag[i] = 1; this.t[i] = age; this.max[i] = 1; if (seed >= 0) this.seed[i] = seed; }
  clear(): void { this.max.fill(0); this.live = 0; this.top = 0; this.cur = 0; this.g.instanceCount = 0; this.mesh.visible = false; }

  /** wx, wz = wind in m/s. push = a car that drags smoke along with it. real = seconds on the player's clock: in slow motion a flash and the white
   *  start of a fireball go by at (nearly) full speed, otherwise the brightest 60 ms of a crash hide the car for a third of a second. */
  sim(game: number, wx: number, wz: number, push?: { p: V3; v: V3 }, real = game): void {
    const quick = game > 0 ? Math.max(game, real * QUICK) : 0, rush = this.hurry.value * this.laneK.value.y; let live = 0, top = 0; const n = this.top, px = push ? push.p.x : 0, py = push ? push.p.y + .7 : 0, pz = push ? push.p.z : 0, sp = push ? Math.hypot(push.v.x, push.v.z) : 0;
    for (let i = 0; i < n; i++) {
      if (this.max[i] <= 0) continue; if (this.flag[i]) { this.max[i] = 0; continue; }
      const k = this.kind[i], dt = k === T.FLASH || (HOT[k] && this.heat[i] > 1 && this.t[i] < Math.min(PALE, this.max[i] * WHITE)) ? quick : game;
      const t = (this.t[i] += dt); if (t >= this.max[i]) { this.max[i] = 0; continue; } live++; top = i + 1;
      const d = Math.exp(-this.drag[i] * dt); let vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
      if (GAS[k] || k === T.LICK) {
        vx = wx + (vx - wx) * d; vz = wz + (vz - wz) * d; vy = vy * d - this.grav[i] * dt; if (this.airy > 0 && this.black(i, k)) vy += this.airy * 5.5 * dt * this.drag[i]; if (rush > .02 && HOT[k] && t > .08 && t < .9 && this.over(this.px[i], this.pz[i])) vy += rush * (k === T.BLAST ? 26 : 34) * dt; /* up and away: one drives through under it */
        if (sp > 6 && GAS[k]) { const dx = this.px[i] - px, dy = this.py[i] - py, dz = this.pz[i] - pz, q = dx * dx + dy * dy + dz * dz; if (q < 7) { const f = (1 - q / 7) * Math.min(1, dt * 7); vx += (push!.v.x * .45 - vx) * f + dx * f * 3; vz += (push!.v.z * .45 - vz) * f + dz * f * 3; vy += f * 1.6; } }
      } else { vx *= d; vz *= d; vy = vy * d - this.grav[i] * dt; }
      let y = this.py[i] + vy * dt; const fl = this.floor[i];
      if (y < fl + .015 && vy < 0) {                                  // bounce: check the real ground once, then lose speed
        const real = this.ground(this.px[i], this.pz[i]); if (y < real + .015) { y = real + .02; if (k === T.DROP) { this.max[i] = 0; continue; } const b = .28 + Math.random() * .27; vy = -vy * b; const s = .62 + Math.random() * .25, j = Math.abs(vy) * .35; vx = vx * s + (Math.random() - .5) * j; vz = vz * s + (Math.random() - .5) * j; this.t[i] += this.max[i] * .06; } this.floor[i] = real;
      }
      this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.px[i] += vx * dt; this.py[i] = y; this.pz[i] += vz * dt; this.rot[i] += this.spin[i] * dt;
    }
    this.live = live; this.top = top;
  }
  /** Crash Mode: opacity of a puff after everything between the lens and the wreck has stepped aside. `shown` is what the vertex shader leaves of it (the same rules); on top of that big puffs that are
   *  nearer than the wreck go, and what would only be a faint veil over the picture is not drawn at all. */
  private aside(i: number, kind: number, s: number, u: number, a: number): number {
    const c = this.view, dx = this.px[i] - c[0], dy = this.py[i] + FOOT[kind] * s * STAND - c[1], dz = this.pz[i] - c[2], d = dx * c[3] + dy * c[4] + dz * c[5]; if (d < .3) return 0; const r = s / d, car = this.car.value;
    let shown = kind === T.BLAST ? ss(1.4, 4.2 + s * .9, d) * (1 - ss(.46, .75, r) * ss(.03, .13, u)) * (1 - ss(.8, 1.3, r)) : kind === T.BALL ? ss(1.4, 4.2 + s * 1.5, d) * (1 - ss(.15, .33, r) * ss(.03, .13, u)) * (1 - ss(.7, 1.2, r)) : kind === T.MIST ? ss(1.2, 3.4 + s, d) * (1 - ss(.26, .46, r)) : ss(1.6, 5 + s * 1.4, d) * (1 - ss(.45, .72, r)), stay = 1;
    if (car.w > 0) {
      const tx = car.x - c[0], ty = car.y - c[1], tz = car.z - c[2], cd = Math.max(.1, Math.hypot(tx, ty, tz)), along = (dx * tx + dy * ty + dz * tz) / cd, w = Math.min(1, car.w); stay = !this.watch ? 1 : 1 - .85 * w * ss(.10, .25, u) * ss(.13, .30, r) * (1 - ss(cd - 4, cd - .5, along));
      if (along > 0) shown *= 1 - .86 * w * (1 - ss(cd - .4, cd + 1.6, along)) * (1 - ss(1, 2.4 + s * .7, Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) * cd / Math.max(along, 1)));
    }
    const k = a * stay * ss(.012, .05, a * stay * shown); this.shown = k * shown; return k;
  }
  /** How large it is now. A fireball is thrown open within a tenth of a second and then swells slowly; everything else grows evenly. */
  private wide(i: number, k: number, u: number): number { const v = 1 - u, h = this.heat[i], g = 1 - v * v * v; return this.s0[i] + (this.s1[i] - this.s0[i]) * (HOT[k] && h >= .7 && h < 1.9 ? .66 * (1 - Math.exp(-this.t[i] * 15)) + .34 * g : g); }
  private shown = 0; private open = new Float32Array(GW * GH); private front: Float32Array;
  /** Opacity by age, without everything the camera has a say in. */
  private aged(k: number, u: number, heat: number): number { const inv = 1 - u; return HOT[k] ? Math.min(1, inv * (k === T.BLAST ? 3.6 : 2.4)) * (heat < .25 ? Math.min(1, u * 7) : heat < .7 ? Math.min(1, Math.max(0, (u - .15) * 6)) /* the black column shows when the fire goes out, not in front of it */ : Math.min(1, u * 30 + .5)) : Math.min(1, u * 9) * (k === T.MIST ? inv * Math.sqrt(inv) : inv); /* the pictures thin out by themselves */ }
  /** Crash Mode, near to far: which puffs are hidden behind others (`front`, 0 = nobody sees it), how many layers the rest would paint, and what share of them may stay. Quickly down, slowly up again. */
  private share(cam: THREE.PerspectiveCamera, m: number): void {
    const e = cam.matrixWorld.elements, c = this.view, lens = 1 / Math.tan(cam.fov * Math.PI / 360), side = lens / cam.aspect, open = this.open; c[0] = e[12]; c[1] = e[13]; c[2] = e[14]; c[3] = -e[8]; c[4] = -e[9]; c[5] = -e[10]; open.fill(1); let soft = 0, hot = 0, rest = 0;
    for (let j = m - 1; j >= 0; j--) {
      const i = this.order[j], k = this.kind[i], gas = GAS[k]; if (this.flag[i] || (!gas && k !== T.FLASH && k !== T.RING)) continue; const u = this.t[i] / this.max[i], inv = 1 - u, s = this.wide(i, k, u); this.front[i] = 1; if (gas ? this.aside(i, k, s, u, this.ca[i] * this.aged(k, u, this.heat[i])) < .004 : inv * inv * this.ca[i] < FAINT) continue;
      const dx = this.px[i] - c[0], dy = this.py[i] + FOOT[k] * s * STAND - c[1], dz = this.pz[i] - c[2], d = dx * c[3] + dy * c[4] + dz * c[5]; if (d < .3) continue; const x = (dx * e[0] + dy * e[1] + dz * e[2]) / d * side, y = (dx * e[4] + dy * e[5] + dz * e[6]) / d * lens, w = s / d * side, l = s / d * lens;
      let q = Math.max(0, Math.min(1, x + w) - Math.max(-1, x - w)) * Math.max(0, Math.min(1, y + l) - Math.max(-1, y - l)) / 4; if (!gas) { rest += q; continue; } if (q <= 0) continue;
      // the cells it lies on: how open is the view to it, and how much does it close for those behind? Its rim and what age has eaten hide nothing.
      const a = this.shown * (HOT[k] ? .9 * (1 - ss(.35, 1, u)) : .75 * (1 - .7 * u * u)), gx = (x * .5 + .5) * GW, gy = (y * .5 + .5) * GH, rx = Math.max(.8, w * .5 * GW), ry = Math.max(.8, l * .5 * GH) /* never between the middles of four cells */, x0 = Math.max(0, Math.floor(gx - rx)), x1 = Math.min(GW - 1, Math.floor(gx + rx)), y0 = Math.max(0, Math.floor(gy - ry)), y1 = Math.min(GH - 1, Math.floor(gy + ry)); let see = 0, all = 0;
      for (let v = y0; v <= y1; v++) for (let h = x0; h <= x1; h++) { const p = (h + .5 - gx) / rx, w = (v + .5 - gy) / ry, r = p * p + w * w; if (r > 1) continue; const f = 1 - Math.sqrt(r) * .5; see += open[v * GW + h] * f; all += f; }
      const vis = all > 0 ? ss(.05, .20, see / all) : 1; this.front[i] = vis; if (vis <= .01) continue; if (a * vis > .02 && w * GW > 1.4) for (let v = y0; v <= y1; v++) for (let h = x0; h <= x1; h++) { const p = (h + .5 - gx) / rx, y = (v + .5 - gy) / ry, r = Math.sqrt(p * p + y * y) /* not hypot: ten times slower, and this runs a few ten thousand times in a picture */, f = r < .55 ? 1 : (.9 - r) / .35; if (f > 0) open[v * GW + h] *= 1 - a * vis * f; }
      const h = HOT[k] && this.heat[i] >= .7 ? 1 - ss(.3, .55, u) : 0; hot += q * h; soft += q * (1 - h);
    }
    this.want.soft = soft; this.want.hot = hot; const K = this.keep, go = (now: number, sum: number, most: number, least: number, down: number): number => { const to = Math.min(1, Math.max(least, most / Math.max(sum, .01))); return now + (to - now) * (to < now ? down : .06); }; K.hot = go(K.hot, hot, RATION.hot, RATION.fire, .9); K.soft = go(K.soft, soft, Math.min(RATION.soft, Math.max(RATION.soft / 2, RATION.all - rest - hot * K.hot)), RATION.least, .5);
  }
  /** Dark smoke, also what a fireball leaves behind. */ private black(i: number, k: number): boolean { return (k === T.SMOKE && this.cr[i] < .3) || (HOT[k] === 1 && this.heat[i] < .7); }
  /** How much of the free lane a puff covers, 0..1: roughly, for adding up. The shader cuts out exactly the lane. */
  private inLane(i: number, k: number, s: number): number { const L = this.lane.value, K = this.laneK.value, x = this.px[i] - L.x, z = this.pz[i] - L.y, al = x * L.z + z * L.w; const far = 52 + 48 * this.hurry.value; if (al < -s || al > far + s) return 0; const sd = Math.abs(z * L.z - x * L.w - K.x * al * al), low = this.py[i] + (FOOT[k] ? 0 : -s * .8) - K.z - K.w * al; return low > 4 ? 0 : Math.max(0, Math.min(1, (3.5 + s * .8 - sd) / 3.5)); }
  /** Over the lane or right beside it, up to 100 m ahead: for fire that has to rise. */ private over(x: number, z: number): boolean { const L = this.lane.value, K = this.laneK.value; x -= L.x; z -= L.y; const al = x * L.z + z * L.w; return al > -2 && al < 100 && Math.abs(z * L.z - x * L.w - K.x * al * al) < 6.5; }
  /** 0..1: is this place on the piece of road one is about to take? For fires that burn there. */
  before(x: number, z: number): number { const L = this.lane.value, K = this.laneK.value; if (K.y < .01) return 0; x -= L.x; z -= L.y; const al = x * L.z + z * L.w; return al < -2 || al > 60 ? 0 : K.y * (1 - ss(3.2, 5, Math.abs(z * L.z - x * L.w - K.x * al * al))); }
  private view = new Float32Array(6);
  /** Sort far to near and write the instance buffers. */
  flush(cam: THREE.PerspectiveCamera, pixelH: number): void {
    const e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], cx = e[12], cy = e[13], cz = e[14], cnt = this.count, key = this.key, n = this.top; cnt.fill(0); let m = 0;
    this.px2.value.x = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, pixelH);
    for (let i = 0; i < n; i++) { if (this.max[i] <= 0) continue; const d = (this.px[i] - cx) * fx + (this.py[i] - cy) * fy + (this.pz[i] - cz) * fz, k = d <= 0 ? 0 : Math.min(BUCKETS - 1, Math.floor(Math.log2(1 + d) * 32)); key[i] = BUCKETS - 1 - k; cnt[key[i] + 1]++; m++; }
    for (let i = 0; i < BUCKETS; i++) cnt[i + 1] += cnt[i];
    for (let i = 0; i < n; i++) if (this.max[i] > 0) this.order[cnt[key[i]]++] = i; const ration = this.ration && (this.watch || this.fill > .5) /* a few puffs down the street are not worth the counting */; if (ration) this.share(cam, m); else this.keep.soft = this.keep.hot = 1; let w = 0, fill = 0, thick = 0; const clear = this.laneK.value.y > .01, lens = 1 / Math.tan(cam.fov * Math.PI / 360), over = ration ? 0 : Math.min(1, Math.max(0, (this.fill - 9) / 10)); this.crowd += (over - this.crowd) * .06; const crowd = this.crowd, from = .35 - .20 * this.hurry.value;
    const P = this.iP.array as Float32Array, C = this.iC.array as Float32Array, A = this.iA.array as Float32Array, M = this.iM.array as Float32Array;
    for (let j = 0; j < m; j++) {
      const i = this.order[j], o = w * 4, u = this.flag[i] ? this.t[i] : this.t[i] / this.max[i], k = this.kind[i], inv = 1 - u, s = this.wide(i, k, u); let a = this.ca[i], heat = this.heat[i], lane = 0;
      let ax = this.ax[i], ay = this.ay[i], az = this.az[i];
      if (!this.flag[i]) {
        if (k === T.STREAK) a *= inv * (2 - inv); else if (k === T.DROP) a *= Math.min(1, inv * 2);
        else if (k === T.FLASH || k === T.RING) { a *= inv * inv; if (ration && a < FAINT) continue; } else if (HOT[k]) a *= this.aged(k, u, this.heat[i]);
        else if (k === T.LICK) a *= Math.min(1, u * 5) * Math.min(1, inv * 2.6); else if (k === T.SPLASH) a *= Math.min(1, inv * 2.4); else a *= this.aged(k, u, this.heat[i]);
      }
      if (this.len[i] > 0 && GAS[k]) { const v = Math.sqrt(this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i] + this.vz[i] * this.vz[i]), q = Math.max(s, Math.min(s * 4.5, v * this.len[i])) / Math.max(v, .01); if (v > .5) { ax = this.vx[i] * q; ay = this.vy[i] * q; az = this.vz[i] * q; } }
      else if (this.len[i] > 0) { const l = this.len[i] * .5, v = Math.sqrt(this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i] + this.vz[i] * this.vz[i]), q = v * l < .03 ? .03 / Math.max(v, .01) : v * l > 1.1 ? 1.1 / v : l; ax = this.vx[i] * q; ay = this.vy[i] * q; az = this.vz[i] * q; }
      if (ration && !this.flag[i] && GAS[k]) { const fire = HOT[k] && this.heat[i] >= .7, h = fire ? 1 - ss(.3, .55, u) : 0, q = Math.max(fire ? RATION.fire * (1 - .5 * u) : 0, this.keep.soft + (this.keep.hot - this.keep.soft) * h), turn = (this.seed[i] * 61.7) % 1; a = this.aside(i, k, s, u, a) * this.front[i]; if (q < .99) a = (a + (denser(a, q) - a) * (1 - h)) * Math.min(1, Math.max(0, .5 + (q - turn) * 9)); if (a < .012) continue; }
      if (HOT[k] && heat >= .7) { const b = heat > 1.9 ? 1 : 0, h = heat - b; if (h > 1.05) heat = b + 1.05 + (h - 1.05) * Math.max(0, 1 - this.t[i] / PALE); }
      if (this.airy > 0 && !this.flag[i] && this.black(i, k)) a *= 1 - .62 * this.airy * ss(.2, .9, this.t[i]);
      if (clear && GAS[k] && k !== T.MIST && !this.flag[i] && (this.t[i] > from || this.soon[i] || (k === T.BALL && heat < .7))) { /* the first third of a second belongs to the blast; the black smoke of what burns on never may */ const w = this.inLane(i, k, s); if (w > 0) { lane = this.gone * (this.soon[i] || (k === T.BALL && heat < .7) ? 1 : ss(from, from + .3, this.t[i])); thick -= Math.log(1 - Math.min(.95, a * .85)) * w; } }
      if (GAS[k]) { if (crowd > .02 && u > .25 && (!HOT[k] || this.heat[i] < .7)) /* smoke, never the fireballs */ a *= Math.min(1, Math.max(0, 1 + (this.seed[i] - crowd * .7) * 5)); const d = (this.px[i] - cx) * fx + (this.py[i] - cy) * fy + (this.pz[i] - cz) * fz; if (d > 1.8 + s * .5 && s < d * (!HOT[k] ? (k === T.MIST ? .46 : .72) : u > .13 ? (k === T.BLAST ? .75 : .33) : 1.2)) /* the rest is not drawn: too close to the lens */ { const c = s * lens / d; fill += Math.min(2, c * c / cam.aspect) * (a > .02 ? 1 : 0); } }
      P[o] = this.px[i]; P[o + 1] = this.py[i] + FOOT[k] * s * STAND; P[o + 2] = this.pz[i]; P[o + 3] = s; C[o] = this.cr[i]; C[o + 1] = this.cg[i]; C[o + 2] = this.cb[i]; C[o + 3] = a; A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = k + lane * .8; M[o] = u; M[o + 1] = this.rot[i]; M[o + 2] = heat; M[o + 3] = this.seed[i]; w++;
    }
    this.gone = this.gone + (1 - Math.max(.05, Math.min(.33, .25 / Math.max(.01, thick))) - this.gone) * .25; this.way = thick; this.fill = fill; this.g.instanceCount = w; this.mesh.visible = w > 0; if (!w) return;
    for (let q = 0; q < 4; q++) { const b = this.all[q]; b.clearUpdateRanges(); b.addUpdateRange(0, w * 4); b.needsUpdate = true; }
  }
}
