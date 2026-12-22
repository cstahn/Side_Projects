/**
 * Light-only shaders for the power-ups: rings, bubbles, funnels, hearts. They add light to the picture (and may cover a little),
 * use the shared clock, and fade into the same haze as the world.
 */
import * as THREE from 'three';
import { U } from '../render/midnight';

export type Neon = 'wave' | 'hearts' | 'bubble' | 'funnel' | 'bulbs' | 'star' | 'mark' | 'eyes' | 'motes';

const HEAD = /* glsl */`
  uniform float uTime, uFogDen, uK, uAge, uSeed; uniform vec3 uCol, uCol2; varying vec2 vQ; varying vec3 vW, vN;
  float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y); }
  /* haze far away, and never a white-out right in front of the lens */
  float clearAir(vec3 w){ float r=distance(w,cameraPosition); return exp(-pow(r*uFogDen,1.25))*mix(.06,1.,smoothstep(1.5,8.,r)); }
  float d2(vec2 v){ return dot(v,v); }
  /* heart, tip at 0,0, about 1.2 tall */
  float heart(vec2 p){ p.x=abs(p.x); if(p.y+p.x>1.) return sqrt(d2(p-vec2(.25,.75)))-.35355; return sqrt(min(d2(p-vec2(0.,1.)),d2(p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y); }
`;
const VERT: Partial<Record<Neon, string>> = {
  /* a disc (y=0) and a wall (y>0) that share the leading edge. uAge 0..1, scaled by the mesh */
  wave: `void main(){ vQ=vec2(length(position.xz),position.y); vec3 p=position; p.y*=(1.-uAge)*3.6; vec4 w=modelMatrix*vec4(p.x,0.,p.z,1.); w.y+=p.y; vW=w.xyz; vN=vec3(position.x,position.z,0.); gl_Position=projectionMatrix*viewMatrix*w; }`,
  funnel: `void main(){ float y=position.y; vec3 p=position; float s=y*.075; p.x+=sin(uTime*2.6+y*.42)*s*1.5; p.z+=cos(uTime*2.1+y*.36)*s*1.5; p.xz*=1.+.07*sin(uTime*9.+y*2.); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vQ=vec2(atan(position.z,position.x)/6.28318,y); gl_Position=projectionMatrix*viewMatrix*w; }`,
  star: `void main(){ vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.); float s=length(modelMatrix[0].xyz); vQ=position.xy*2.; vW=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vN=vec3(0.); c.xy+=position.xy*2.*s; c.z+=1.2; gl_Position=projectionMatrix*c; }`,
  eyes: `void main(){ vQ=position.xy*2.; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vN=vec3(0.); gl_Position=projectionMatrix*viewMatrix*w; }`,
  /* loose specks: position = random 0..1 cube. uCol2.x = radius, uCol2.y = height, uCol2.z = kind (0 heart pulled in, 1 moon dust rising, 2 suds in a spin) */
  motes: `attribute float aSeed; varying float vS; void main(){ vec3 r=position; float R=uCol2.x, H=uCol2.y, t=uTime*(.35+.5*aSeed)+aSeed*17.; float f=fract(t); vec3 p; float a=r.x*6.28318, sz=1.; vS=aSeed;
      if(uCol2.z<.5){ float d=pow(1.-f,1.4)*R+.6; a+=f*3.5; p=vec3(cos(a)*d,.5+r.y*2.4+f*1.6,sin(a)*d); sz=.30*smoothstep(0.,.15,f)*smoothstep(1.,.85,f)*(1.+d*.02); }
      else if(uCol2.z<1.5){ float d=sqrt(r.y)*R*.94; f=fract(t*.32); p=vec3(cos(a)*d,f*H,sin(a)*d); sz=.26*(.6+aSeed)*smoothstep(0.,.1,f)*smoothstep(1.,.7,f); }
      else { f=fract(t*.55); float y=f*H; float d=1.+pow(y/12.,1.5)*4.6+r.y*1.2; a+=uTime*(7.-y*.3); p=vec3(cos(a)*d,y,sin(a)*d); sz=(.16+.3*r.z)*smoothstep(1.,.6,f); }
      vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=vec3(0.); vQ=vec2(0.); vec4 c=viewMatrix*w; gl_Position=projectionMatrix*c; gl_PointSize=min(90.,sz*projectionMatrix[1][1]*uSeed/max(.5,-c.z)); }`,
};
const VERT_STD = `void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vQ=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG: Record<Neon, string> = {
  wave: `void main(){ float r=vQ.x, y=vQ.y, a=atan(vN.y,vN.x); vec3 c; if(y<=.0001){ float b=1.-r; float n=vn(vec2(a*14.,r*9.-uTime*3.)); float e=exp(-b*22.)*1.5+exp(-b*5.)*.16*n+smoothstep(.92,1.,sin(b*62.))*exp(-b*5.)*.45; c=mix(uCol,vec3(1.,.93,.75),exp(-b*26.))*e*step(.04,r); }
      else { float n=vn(vec2(a*26.,y*3.-uTime*7.)); c=mix(uCol,vec3(1.,.95,.8),pow(1.-y,3.))*pow(1.-y,1.8)*(.12+.8*n)*.75; } gl_FragColor=vec4(c*uK*pow(1.-uAge,.8)*clearAir(vW),0.); }`,
  hearts: `void main(){ vec2 p=vQ; float e=length(p), s=0.; for(int i=0;i<4;i++){ float f=1.-fract(uTime*.55+float(i)*.25); float z=.08+f*.86; float d=abs(heart(p/z*.62+vec2(0.,.56)))*z; s+=smoothstep(.022,.004,d)*(1.-f*.7)*smoothstep(0.,.12,f)+exp(-d*34.)*.10*(1.-f)*smoothstep(0.,.2,f); } gl_FragColor=vec4(uCol*s*.85*uK*smoothstep(1.,.8,e)*clearAir(vW),0.); }`,
  bubble: `void main(){ vec3 V=normalize(cameraPosition-vW); float nv=abs(dot(normalize(vN),V)); float rim=pow(1.-nv,2.6); float h=vW.y-uSeed; float band=.5+.5*sin(nv*17.+vW.y*.5+uTime*.9); vec3 film=mix(uCol,uCol2,band); float foot=exp(-max(0.,h)*1.5)*step(-.4,h);
      vec2 g=vec2(atan(vN.z,vN.x)*9.,vN.y*13.); vec2 ce=floor(g); float tw=h1(ce); float st=smoothstep(.13,.0,length(fract(g)-.5+(tw-.5)*.5))*step(.72,tw)*(.5+.5*sin(uTime*3.+tw*40.)); bool out1=gl_FrontFacing; float inside=out1?1.:.5; vec2 ll=vec2(g.x/9.*3.8197,asin(clamp(vN.y,-1.,1.))*7.6394); ll.x+=mod(floor(ll.y),2.)*.5; vec2 lf=abs(fract(ll)-.5); float wire=smoothstep(.485,.5,max(lf.x*cos(vN.y*1.2),lf.y)); float wave1=.35+.65*smoothstep(.55,1.,sin(h*.42-uTime*2.2)*.5+.5);
      
      vec3 c=film*(rim*.95+.022)*inside+film*wire*wave1*(out1?.22:.42)*exp(-max(0.,h)*.05)+uCol*foot*.75+vec3(.9,.95,1.)*st*.8; if(h<-.4) c=vec3(0.); gl_FragColor=vec4(c*uK*clearAir(vW),rim*.10*uK); }`,
  funnel: `void main(){ float u=vQ.x, y=vQ.y, f=y/13.; vec3 V=normalize(cameraPosition-vW); float nv=abs(dot(normalize(vN),V)); float sp=u*3.+y*.16-uTime*1.7; float n=vn(vec2(fract(sp)*9.,y*1.1+uTime*2.)), n2=vn(vec2(fract(sp*2.+.3)*14.,y*2.4-uTime*3.)); float line=smoothstep(.75,.98,sin(sp*18.849)*.5+.5);
      float body=(.30+.55*n)*(.45+.55*n2)*mix(.55,1.,1.-nv); float fade=smoothstep(1.,.62,f)*smoothstep(-.02,.05,f); vec3 grey=vec3(.17,.22,.30)+uCol*.12; float a=clamp(body*fade*.95,0.,.86)*uK; vec3 c=grey*a+(uCol*line*.7+uCol2*smoothstep(.8,1.,sin(sp*12.566+2.)*.5+.5)*.45)*fade*(.3+.9*n)*uK; c+=uCol*exp(-y*1.4)*.45*uK; gl_FragColor=vec4(c*clearAir(vW),a); }`,
  bulbs: `void main(){ float n=32., x=(vQ.x*.5+.5)*n, i=floor(x), ph=mod(i-floor(uTime*8.),3.); vec2 q=vec2(fract(x)-.5,vQ.y*.70); float d=length(q); vec3 col=ph<.5?vec3(1.,.93,.72):(ph<1.5?uCol:uCol2); float on=ph<.5?1.:.28; float b=smoothstep(.30,.16,d)*1.9+exp(-d*7.)*.8; float rail=smoothstep(.16,.0,abs(abs(vQ.y)-.84))*.5; gl_FragColor=vec4((col*b*on*1.05+uCol*rail*.6)*uK*(1.+uAge*1.6)*clearAir(vW),smoothstep(1.,.7,abs(vQ.y))*.55*uK); }`,
  star: `void main(){ float r=length(vQ), a=atan(vQ.y,vQ.x)+uSeed; float sp=.62+.30*abs(fract(a*1.9099)*2.-1.); float R=sp*(.35+.65*pow(uAge,.45)); float d=r-R; float fill=smoothstep(.03,-.02,d)*smoothstep(-.30,-.06,d+ -uAge*.22), edge=smoothstep(.06,.0,abs(d)); float k=1.-uAge; gl_FragColor=vec4((uCol*edge*1.5+mix(uCol,vec3(1.),.4)*fill*.55+vec3(1.)*exp(-r*r*30.)*1.2*k)*k*uK*clearAir(vW),0.); }`,
  mark: `void main(){ float r=length(vQ), a=atan(vQ.y,vQ.x); float ring=smoothstep(.035,.0,abs(r-.70))*(.35+.65*step(.18,fract(a*1.909+uTime*.4))); float th=mod(a-uTime*1.3,2.0944)-1.0472; float x=r-.80, w=(x)*.95; float ch=step(0.,x)*step(x,.17)*smoothstep(.02,.0,abs(th*r)-w*.8-.015); float in2=smoothstep(.02,.0,abs(r-.52-.05*sin(uTime*9.)))*.7; gl_FragColor=vec4(uCol*(ring*.95+ch*1.5+in2*.55)*uK*clearAir(vW),0.); }`,
  /* furious eyes: slanted lids, glowing slits */
  eyes: `void main(){ vec2 q=vQ; q.x=abs(q.x); vec2 p=(q-vec2(.50,-.10))*vec2(1.9,1.); float eye=length(p*vec2(1.,1.15))-.62; float lid=(q.y-.28)-(q.x-.42)*.95; float in1=max(eye,lid); float brow=max(abs(lid-.20)-.10,abs(q.x-.50)-.44); float g=smoothstep(.05,-.05,in1), b=smoothstep(.04,-.04,brow); float pup=smoothstep(.20,.12,length((q-vec2(.42,-.14))*vec2(1.9,1.))); vec3 c=mix(vec3(1.,.55,.15),uCol,.5)*g*1.5*(1.-pup)+uCol*b*1.7; c+=uCol*exp(-max(0.,in1)*9.)*.12; float al=max(g,b); gl_FragColor=vec4(c*uK*clearAir(vW),al*.9*uK); }`,
  motes: `varying float vS; void main(){ vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float a=0.; vec3 c=uCol; if(uCol2.z<.5){ float d=heart(p*.62+vec2(0.,.56)); a=smoothstep(.05,.0,abs(d+.03))+smoothstep(.03,-.03,d)*.22; c=mix(uCol,vec3(1.),vS*.25)*.8; } else if(uCol2.z<1.5){ float r=length(p); a=exp(-r*r*7.)*1.4+exp(-abs(p.x)*18.)*exp(-abs(p.y)*4.)*.8+exp(-abs(p.y)*18.)*exp(-abs(p.x)*4.)*.8; c=mix(uCol,vec3(1.),.4)*.6; } else { float r=length(p); a=smoothstep(1.,.86,r)*(.16+.9*smoothstep(.55,.95,r))+smoothstep(.22,.0,length(p-vec2(-.35,.38)))*1.2; c=mix(vec3(.85,.95,1.),mix(uCol,vec3(1.,.5,.9),vS),.5)*.5; } if(a<.004) discard; gl_FragColor=vec4(c*a*uK*clearAir(vW),0.); }`,
};

const cache = new Map<Neon, THREE.ShaderMaterial>();
/** A fresh material (own colours and dials), sharing one compiled program per kind. */
export function neon(kind: Neon, col: number, col2: number | THREE.Vector3 = 0xffffff): THREE.ShaderMaterial {
  let base = cache.get(kind);
  if (!base) {
    base = new THREE.ShaderMaterial({ name: 'neon-' + kind, vertexShader: HEAD + (VERT[kind] ?? VERT_STD), fragmentShader: 'precision highp float;\n' + HEAD + FRAG[kind], transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    cache.set(kind, base);
  }
  const m = base.clone(), c2 = typeof col2 === 'number' ? new THREE.Color(col2) : col2.clone();
  m.uniforms = { uTime: U.uTime, uFogDen: U.uFogDen, uK: { value: 1 }, uAge: { value: 0 }, uSeed: { value: 0 }, uCol: { value: new THREE.Color(col) }, uCol2: { value: c2 } }; return m;
}
