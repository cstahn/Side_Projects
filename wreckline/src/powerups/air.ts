/**
 * What hangs in the air or lies on the road while a power-up works: dust rolling out over the road, a dust devil, leaves and papers in it, a thin ring, warm bulbs, a glint.
 * Everything that is not a lamp takes the light of its place (sun with shadows, sky, street lamps, headlights), with the same code as smoke and sparks (fx/shared.ts), and fades into the same haze.
 * Nothing stands between the lens and the player's car: `clearView` thins it out there.
 */
import * as THREE from 'three';
import { GLSL_BASE, GLSL_SUNNY, LIT, SHADE } from '../fx/shared';

export type Air = 'wave' | 'field' | 'dome' | 'devil' | 'litter' | 'bulbs' | 'glint' | 'mark';

const HEAD = /* glsl */`
  uniform float uK, uAge, uSeed; uniform vec3 uCol, uCol2; uniform vec4 uMine; /* the player's car, 1 = there is one */
  float h1(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
  float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1.,0.,0.)),f.x),mix(h1(i+vec3(0.,1.,0.)),h1(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(h1(i+vec3(0.,0.,1.)),h1(i+vec3(1.,0.,1.)),f.x),mix(h1(i+vec3(0.,1.,1.)),h1(i+vec3(1.,1.,1.)),f.x),f.y),f.z); }
  float hazeK(vec3 w){ return exp(-pow(distance(w,cameraPosition)*uFogDen,1.25)); }
  /* 1, but next to nothing right in front of the lens and between the lens and the player's car */
  float clearView(vec3 w){ vec3 d=w-cameraPosition; float r=length(d), k=smoothstep(2.,9.,r); if(uMine.w>.5){ vec3 c=uMine.xyz-cameraPosition; float l=length(c); vec3 u=c/max(l,.1); float t=dot(d,u), s=length(d-u*t)*l/max(t,1.); k*=1.-.90*step(0.,t)*smoothstep(l+1.,l-1.,t)*smoothstep(3.4,1.5,s); } return k; }
`;
/** Light on a cloud at w that is thickest where n points away from it: sky from above, sun and lamps wrapped round. */
const SOFT = /* glsl */`
  vec3 softLight(vec3 w, vec3 n){ gSun=sunny(w); vec3 d, L=lightAt(w,d); return L*(.42+.36*dot(d,n))+(uAmbUp*.62+uAmbDn*.38)*.62+uGlowCol*.05*uNight; }`;
const VERT: Record<Air, string> = {
  /* a disc (y=0) and a wall (y>0) that share the leading edge. uAge 0..1, scaled by the mesh; uSeed = radius it will reach */
  wave: `varying vec3 vP, vL; varying vec4 vHz; void main(){ vec3 p=position; float r=length(p.xz), up=p.y; float in1=up>0.?.93-.09*up*up:1.; vec4 w=modelMatrix*vec4(p.x*in1,0.,p.z*in1,1.); float a=atan(p.z,p.x), rag=1.+(vn(vec3(cos(a)*4.,sin(a)*4.,uSeed))-.5)*.16*smoothstep(.5,1.,r); w.xz+=(modelMatrix*vec4(p.x,0.,p.z,0.)).xz*(rag-1.); /* no perfect circle */ w.y+=up*(1.3+1.7*vn(vec3(cos(a)*7.,sin(a)*7.,uSeed+uAge*2.)))*min(1.,.35+uSeed*.03)*smoothstep(0.,.22,uAge); vW=w.xyz; vP=vec3(r,up,a); vec3 n=normalize(vec3(p.x,.6,p.z)); vL=softLight(vW+vec3(0.,.4,0.),n); vHz=hazeAt(vW); gl_Position=projectionMatrix*viewMatrix*w; }`,
  field: `void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vQ=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*w; }`,
  mark: `void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vQ=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*w; }`,
  dome: `varying vec3 vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(position); gl_Position=projectionMatrix*viewMatrix*w; }`,
  /* two sleeves of dust, one in the other; position = turn (x), height 0..1 (y), sleeve (z). uCol2 = foot radius, top radius, height */
  devil: `varying vec3 vN, vP, vL; varying vec4 vHz; void main(){ float a=position.x*6.28318, f=position.y, sl=position.z, H=uCol2.z, y=f*H; float r=(uCol2.x+(uCol2.y-uCol2.x)*pow(f,1.45))*mix(1.,.52,sl); r*=1.+.10*sin(a*3.-uTime*6.+f*9.)+.07*sin(a*2.+uTime*4.-f*14.); vec2 lean=vec2(sin(uTime*1.7+f*4.2),cos(uTime*1.35+f*3.6))*f*f*1.15;
      vec4 w=modelMatrix*vec4(cos(a)*r+lean.x,y,sin(a)*r+lean.y,1.); vW=w.xyz; vN=vec3(cos(a),0.,sin(a)); vP=vec3(position.xy,sl); vL=softLight(vW,vN); vHz=hazeAt(vW); gl_Position=projectionMatrix*viewMatrix*w; }`,
  /* small flat things, one instance each: iA = four random numbers. uSeed 0: round and up in a dust devil, 1: rising slowly off the road, 2: nuts and screws on their way to a magnet. uCol2 = radius, height, how fast */
  litter: `attribute vec4 iA; varying vec3 vL, vC; flat varying float vS; void main(){ vec4 r=iA; float t=uTime*uCol2.z, H=uCol2.y, R=uCol2.x, a=r.x*6.28318, sz=1., f; vec3 c; vS=r.w; bool leaf=r.w<.62, paper=r.w>.80;
      if(uSeed<.5){ f=fract(r.y+t*(.10+.10*r.z)); float y=f*H; a-=t*(4.6-2.6*f+r.z); float d=(.9+(R-.9)*pow(f,1.45))*(.75+.55*r.z); c=vec3(cos(a)*d+sin(uTime*1.7+f*4.2)*f*f*1.15,y+.15,sin(a)*d+cos(uTime*1.35+f*3.6)*f*f*1.15); sz=smoothstep(0.,.06,f)*smoothstep(1.,.86,f); }
      else if(uSeed<1.5){ f=fract(r.y+t*(.03+.03*r.z)); float d=sqrt(fract(r.x*7.31))*R; a+=t*.05*(r.z-.5); c=vec3(cos(a)*d,.1+f*H,sin(a)*d); sz=1.25*smoothstep(0.,.08,f)*smoothstep(1.,.72,f); leaf=r.w<.4; paper=false; }
      else { f=fract(r.y+t*(.35+.35*r.z)); float k=1.-f*f; c=vec3(cos(a+f*.9)*(.35+R*k),mix(.12+.35*r.z,H,pow(f,2.4)),sin(a+f*.9)*(.35+R*k)); sz=smoothstep(0.,.12,f)*smoothstep(1.,.93,f); leaf=paper=false; }
      vec2 q=position.xy*(uSeed>1.5?vec2(.016,.062)*(.7+.6*r.z):leaf?vec2(.055,.10)*(.8+.7*r.z):paper?vec2(.105,.148):vec2(.05,.05)*(.5+.8*r.z))*2.*sz; float u=uTime*(uSeed<.5?5.:uSeed<1.5?.8:3.)*(.5+r.z)+r.x*40., v=uTime*(uSeed<.5?3.6:uSeed<1.5?.6:9.)*(.6+r.y)+r.z*30.;
      vec3 x=vec3(cos(u),sin(u)*.5,sin(u)*.866), n0=vec3(-sin(u),cos(u)*.5,cos(u)*.866), y0=cross(n0,x), y1=y0*cos(v)+n0*sin(v), n=n0*cos(v)-y0*sin(v); float bend=(position.y*position.y-.08)*(leaf?.05:paper?.10:0.)*sz;
      vec4 w=modelMatrix*vec4(c,1.); w.xyz+=x*q.x+y1*q.y+n*bend; vW=w.xyz; vQ=position.xy*2.; vec3 d, L; gSun=sunny(modelMatrix[3].xyz+c); L=lightAt(vW,d); vec3 V=cameraPosition-vW; n*=sign(dot(n,V)+1e-5); vL=L*(.30+.70*max(0.,dot(d,n))+.18*max(0.,-dot(d,n)))+(uAmbUp*(.5+.5*n.y)+uAmbDn*(.5-.5*n.y))*.85;
      if(uSeed>1.5) vL+=L*pow(max(0.,dot(normalize(d+normalize(V)*max(length(d),.01)),n)),24.)*2.2; vC=uSeed>1.5?vec3(.34,.35,.36):leaf?mix(mix(vec3(.10,.125,.035),vec3(.19,.105,.040),smoothstep(.2,.7,r.z)),vec3(.25,.17,.06),step(.8,r.y)):paper?vec3(.70,.68,.62):uSeed>.5?vec3(.20,.18,.16):vec3(.10,.075,.05);
      if(clearView(modelMatrix[3].xyz+c)<.45) sz=0.; gl_Position=sz<.02?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*w; vS=leaf?0.:paper?1.:2.; if(uSeed>1.5) vS=3.; }`,
  /* a little glass ball with a glowing wire. aSeed = its number in the row */
  bulbs: `attribute float aSeed; varying vec3 vN; varying float vS; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vS=aSeed; gl_Position=projectionMatrix*viewMatrix*w; }`,
  glint: `void main(){ vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.); float s=length(modelMatrix[0].xyz); vQ=position.xy*2.; vW=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; c.xy+=position.xy*2.*s; c.z+=.5; gl_Position=projectionMatrix*c; }`,
};
const FRAG: Record<Air, string> = {
  wave: `varying vec3 vP, vL; varying vec4 vHz; void main(){ float r=vP.x, y=vP.y, a=vP.z, old=1.-uAge; vec3 c=vec3(cos(a),sin(a),0.); float hh=vW.y*.9+r*uSeed*.35, n=vn(vec3(c.xy*(9.+r*5.),hh-uAge*6.))*.6+vn(vec3(c.xy*(26.+r*14.),hh*2.7-uAge*13.))*.4, k;
      if(y<=.0001) k=(exp(-(1.-r)*7.)*1.3+exp(-(1.-r)*2.2)*.40)*smoothstep(.18,.72,n+.22*exp(-(1.-r)*20.))*smoothstep(.0,.3,r)*smoothstep(1.,.80,r+(n-.5)*.30)*smoothstep(1.,.95,r); /* it ends in rags, not in a line */ else k=smoothstep(-.03,.30,y)*pow(1.-y,1.15)*smoothstep(.20,.74,n+.30*(1.-y))*2.2; k=1.-exp(-k);
      k*=uK*smoothstep(0.,.55,old)*clearView(vW); vec3 col=mix(uCol*vL*1.15,vHz.rgb,vHz.a); gl_FragColor=vec4(col*k,k); }`,
  field: `void main(){ float r=length(vQ), s=0.; for(int i=0;i<2;i++){ float f=1.-fract(uTime*.62+float(i)*.5), z=.16+f*.82, w=max(fwidth(r)*1.1,.0030); s+=smoothstep(w*1.8,w*.4,abs(r-z))*smoothstep(0.,.22,f)*smoothstep(1.,.70,f); } float d=distance(vW,cameraPosition); s*=uK*mix(.30,.13,uNight)*smoothstep(60.,14.,d)*hazeK(vW); gl_FragColor=vec4(uCol*s,s*.35); }`,
  mark: `void main(){ float r=length(vQ), a=atan(vQ.y,vQ.x), w=max(fwidth(r)*1.1,.006); float ring=smoothstep(w*1.6,w*.4,abs(r-.86))*step(.45,fract(a*.47746+uTime*.22)); float s=ring*uK*mix(.42,.18,uNight)*hazeK(vW); gl_FragColor=vec4(uCol*s,s*.35); }`,
  dome: `varying vec3 vN; void main(){ vec3 V=normalize(cameraPosition-vW); float nv=abs(dot(normalize(vN),V)), h=vW.y-uSeed; if(h<-.4) discard; float edge=exp(-max(0.,h)*2.6), wide=exp(-max(0.,h)*.30), n=vn(vec3(vN.xz*11.,h*.5-uTime*.5)); vec3 L=(uAmbUp*.7+uAmbDn*.3)*.8+uSunCol*.18+lampAt(vW.xz).rgb*uLampK*uNight*.30;
      float k=min(1.,edge*.85*(.55+.45*n)+wide*.22*smoothstep(.25,.85,n)+pow(1.-nv,3.6)*.12)*uK*clearView(vW)*hazeK(vW); gl_FragColor=vec4((uCol*L*1.15+uCol2*mix(.30,.05,uNight)*edge)*k,k*.9); }`,
  devil: `varying vec3 vN, vP, vL; varying vec4 vHz; void main(){ float f=vP.y, sl=vP.z, a=vP.x*6.28318, H=uCol2.z; vec3 V=normalize(cameraPosition-vW); float nv=abs(dot(normalize(vN),normalize(vec3(V.x,0.,V.z)))); /* thick in the middle, nothing at the rim: a body of dust, not a shell */
      float t=a+uTime*mix(4.6,7.5,sl)*(1.-.35*f)+f*mix(7.,10.,sl); vec2 q=vec2(cos(t),sin(t)); float n=vn(vec3(q*2.3,f*H*.62-uTime*1.5))*.50+vn(vec3(q*5.6,f*H*1.7-uTime*2.7+9.))*.30+vn(vec3(q*13.,f*H*3.9-uTime*4.))*.20;
      float d=pow(nv,1.15)*smoothstep(.20,.74,n+.10*sl-.16*f)*mix(1.5,.62,smoothstep(0.,.75,f))*smoothstep(1.,.50,f)*smoothstep(-.01,.03,f); float k=(1.-exp(-d*mix(.95,1.25,sl)))*uK*clearView(vW); vec3 col=uCol*vL*mix(1.12,.80,sl)*(.80+.40*n); gl_FragColor=vec4(mix(col,vHz.rgb,vHz.a)*k,k); }`,
  litter: `varying vec3 vL, vC; flat varying float vS; uniform float uOwn; void main(){ vec2 p=vQ; vec3 c=vC; if(vS<.5){ float w=.78*(1.-pow(abs(p.y),1.7))*(.75+.25*sin(p.y*2.+1.)); if(abs(p.x)>w) discard; c*=1.-.35*smoothstep(.10,.0,abs(p.x))+.12*sin(p.y*22.+abs(p.x)*9.); } else if(vS<1.5){ if(abs(p.x)<.74&&abs(p.y)<.8&&fract(p.y*7.)<.34) c*=.72; } else if(vS<2.5){ if(length(p*vec2(1.,1.2))>.9) discard; } else { float hd=step(.66,p.y); if(abs(p.x)>mix(.42,1.,hd)) discard; c*=mix(.7+.3*step(.5,fract(p.y*9.)),1.2,hd); }
      vec4 hz=hazeAt(vW); gl_FragColor=vec4(mix(c*vL,hz.rgb,hz.a),uOwn); }`,
  bulbs: `varying vec3 vN; varying float vS; uniform float uOwn; void main(){ vec3 V=normalize(cameraPosition-vW); float nv=max(0.,dot(normalize(vN),V)), ph=mod(vS-floor(uTime*5.),3.), on=max(ph<.5?1.:.20,min(1.,uAge*1.6))*uK; /* three groups in turn, all of them for a moment when something is hit */
      vec3 glass=vec3(.30,.24,.16)*(uAmbUp*.5+uSunCol*.35*max(0.,dot(vN,uSunDir))+lampAt(vW.xz).rgb*uLampK*uNight*.4)+pow(max(0.,dot(reflect(-V,vN),uSunDir)),60.)*uSunCol*.6; vec3 hot=mix(uCol,uCol2,pow(nv,2.5))*(.35+1.1*nv*nv);
      gl_FragColor=vec4(mix(glass+hot*on*mix(5.2,3.4,uNight)*(1.+uAge*.7),uSkyHor*.5,1.-hazeK(vW)),uOwn); }`,
  glint: `void main(){ float r=length(vQ), k=1.-uAge; vec2 q=abs(vQ); float s=exp(-r*r*34.)*1.3+exp(-r*7.)*.10+(exp(-q.y*60.)*exp(-q.x*4.4)+exp(-q.x*60.)*exp(-q.y*6.5)*.6)*.55; gl_FragColor=vec4(uCol*s*smoothstep(1.,.6,r)*k*k*uK*hazeK(vW)*smoothstep(1.,4.,distance(vW,cameraPosition)),0.); }`,
};
/** These are little solid things with their own depth, the others are laid over the picture. */
const SOLID = new Set<Air>(['litter', 'bulbs']);

const cache = new Map<Air, THREE.ShaderMaterial>();
/** Where the player's car is drawn, shared by all of them (Art.view). */ export const MINE = { value: new THREE.Vector4(0, 0, 0, 0) };
/** A fresh material (own colours and dials), sharing one compiled program per kind. */
export function air(kind: Air, col: number, col2: number | THREE.Vector3 = 0xffffff): THREE.ShaderMaterial {
  let base = cache.get(kind);
  if (!base) {
    const head = `precision highp float;\n${GLSL_BASE}${HEAD}varying vec2 vQ; varying vec3 vW;\n`, solid = SOLID.has(kind);
    base = new THREE.ShaderMaterial({ name: 'air-' + kind, vertexShader: head + GLSL_SUNNY + SOFT + VERT[kind], fragmentShader: head + FRAG[kind], transparent: !solid, depthWrite: solid, side: kind === 'bulbs' ? THREE.FrontSide : THREE.DoubleSide, ...(solid ? {} : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }) });
    cache.set(kind, base);
  }
  const m = base.clone(), c2 = typeof col2 === 'number' ? new THREE.Color(col2) : col2.clone();
  m.uniforms = { ...LIT, ...SHADE, uMine: MINE, uK: { value: 1 }, uAge: { value: 0 }, uSeed: { value: 0 }, uOwn: { value: 0.5 }, uCol: { value: new THREE.Color(col) }, uCol2: { value: c2 } }; return m;
}
