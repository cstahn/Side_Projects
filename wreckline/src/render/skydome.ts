/**
 * The sky you see: gradient, city glow, stars, moon with halo, sun, two layers of moving clouds lit from below by the city,
 * far lightning inside the clouds and the bolt itself. One draw call (plus one in the wet-road mirror).
 * Driven by the shared uniforms U and the SKY ones here; src/render/sky.ts decides the values.
 */
import * as THREE from 'three';
import { clamp01 } from '../core/math';
import { Rng } from '../core/rng';
import { U } from './midnight';

const c = (h: number) => new THREE.Color(h);
export const BOLT_POINTS = 24;
export const SKY = {
  /** 0 clear .. 1 closed */ uCloud: { value: .35 }, uCloudCol: { value: c(0x4a3458) }, /** drift, in cloud units */ uCloudOff: { value: new THREE.Vector2(0, 0) },
  uMoonDir: { value: new THREE.Vector3(-.35, .30, -.88).normalize() }, uMoonK: { value: 1 }, uSunK: { value: 0 }, uStars: { value: 1 }, uSunDisc: { value: c(0xffc27a) }, uSunPos: { value: new THREE.Vector3(0, -1, 0) },
  /** Colour of the band where the sun is or was. */ uDusk: { value: c(0x000000) }, /** 0 = open sky .. 1 = lost in fog */ uHaze: { value: 0 }, /** Storm drama: contrast and swirl. */ uStorm: { value: 0 },
  /** Lightning far away, inside the clouds: direction, strength. */ uFar: { value: new THREE.Vector4(0, .2, -1, 0) },
  /** The bolt: xy pairs (side, height) in units of the view direction, x brightness of each piece in w. */ uBolt: { value: Array.from({ length: BOLT_POINTS }, () => new THREE.Vector4()) }, uBoltDir: { value: new THREE.Vector3(0, 0, -1) }, uBoltK: { value: 0 },
};

/** Tileable cloud noise. R big shapes, G medium billows, B fine wisps, A streaky high cloud. Made once, no download. */
function cloudNoise(): THREE.DataTexture {
  const N = 256, out = new Uint8Array(N * N * 4), P = new Float32Array(65536); let s = 99; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; P[i] = s / 4294967296; }
  const n = (x: number, y: number, w: number, o: number, wy = w): number => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const m = (a: number, b: number): number => P[(((a % w) + w) % w) + (((b % wy) + wy) % wy) * 256 + o & 65535]; const p = m(i, j), q = m(i + 1, j), r = m(i, j + 1), t = m(i + 1, j + 1); return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, o = (j * N + i) * 4; let a = 0, k = .5, w = 5; for (let q = 0; q < 5; q++) { a += k * n(x * w, y * w, w, q * 911); k *= .5; w *= 2; }
    let b = 0; k = .55; w = 9; for (let q = 0; q < 4; q++) { b += k * (1 - Math.abs(n(x * w, y * w, w, 7000 + q * 577) * 2 - 1)); k *= .5; w *= 2; }
    let d = 0; k = .5; w = 22; for (let q = 0; q < 3; q++) { d += k * n(x * w, y * w, w, 12000 + q * 331); k *= .5; w *= 2; }
    let e = 0; k = .5; w = 3; for (let q = 0; q < 5; q++) { e += k * n(x * w * 4, y * w, w * 4, 20000 + q * 419, w); k *= .5; w *= 2; }
    out[o] = Math.min(255, a * 262); out[o + 1] = Math.min(255, b * 262); out[o + 2] = Math.min(255, d * 290); out[o + 3] = Math.min(255, e * 262);
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Height of the strip of heaped clouds, in the shader's sky height (sine of the angle above the horizon). */
const HEAP_TOP = .30;
/** Heaped summer clouds, half way round the horizon (it repeats): balls of light and shade, piled up. RG = which way the surface faces, B = height inside the cloud, A = distance to the edge (.5 = on it). Made once, no download. */
export function cloudHeaps(): THREE.DataTexture {
  const W = 1024, H = 160, SOFT = 5, out = new Uint8Array(W * H * 4), Z = new Float32Array(W * H).fill(-1e9), A = new Float32Array(W * H), R = new Rng(2003); let N = new Float32Array(W * H * 3);
  const ball = (cx: number, cy: number, r: number, z: number, mx: number, w: number, base: number, tall: number): void => {
    for (let j = Math.max(0, Math.ceil(cy - r - SOFT)); j < Math.min(H, cy + r + SOFT); j++) for (let i = Math.ceil(cx - r - SOFT); i < cx + r + SOFT; i++) {
      const dx = (i - cx) / r, dy = (j - cy) / r, q = Math.sqrt(dx * dx + dy * dy), o = j * W + (((i % W) + W) % W), a = Math.min(1, .5 + ((1 - q) * r) / (2 * SOFT)) * Math.min(1, Math.max(0, (j - base) / 7 + .5)); if (a > A[o]) A[o] = a;
      const h = z + Math.sqrt(Math.max(0, 1 - q * q)) * r - (q > 1 ? 400 * (q - 1) : 0); if (h <= Z[o]) continue; Z[o] = h; const f = 1 / Math.max(1, q); // a ball's own roundness and that of the whole cloud
      N[o * 3] = dx * f * .62 + ((i - mx) / w) * .38; N[o * 3 + 1] = dy * f * .62 + (((j - base) / tall) * 2 - .8) * .38; N[o * 3 + 2] = clamp01((j - base) / tall);
    } };
  for (let x = 30; x < W - 40; ) { const w = R.range(34, 120), tall = Math.min(122, (16 + w * .95) * R.range(.62, 1.08)), base = R.range(3, 9), n = Math.round(40 + w * 1.5), p1 = R.range(-.5, .5), p2 = R.range(-.8, .8); x += w; // one or two towers on a broad foot
    for (let k = 0; k < n; k++) { const u = R.range(-1, 1), top = Math.max(.24, Math.exp(-(((u - p1) / .44) ** 2)), .74 * Math.exp(-(((u - p2) / .36) ** 2))) * (1 - Math.abs(u) ** 5 * .85), v = Math.pow(R.next(), .5), r = Math.min(24, tall * R.range(.10, .22)) * (1.25 - .62 * v); ball(x + u * (w - r * .5), base + top * v * (tall - r), r, R.range(-5, 5) - v * 6, x, w, base, tall); } x += w + R.range(-40, 60); }
  for (let pass = 0; pass < 2; pass++) { const M = new Float32Array(N.length); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let sx = 0, sy = 0, sb = 0, m = 0; for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = j + dj; if (jj < 0 || jj >= H) continue; const o = jj * W + ((i + di + W) % W); if (Z[o] < -1e8) continue; sx += N[o * 3]; sy += N[o * 3 + 1]; sb += N[o * 3 + 2]; m++; } const o = (j * W + i) * 3; if (m) { M[o] = sx / m; M[o + 1] = sy / m; M[o + 2] = sb / m; } } N = M; }
  for (let i = 0; i < W * H; i++) { out[i * 4] = 127.5 + 127 * Math.max(-1, Math.min(1, N[i * 3])); out[i * 4 + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, N[i * 3 + 1])); out[i * 4 + 2] = 255 * N[i * 3 + 2]; out[i * 4 + 3] = 255 * A[i]; }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const V = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
const F = /* glsl */`precision highp float; varying vec3 vD; uniform sampler2D tNoise, tHeap; uniform vec3 uSkyTop,uSkyHor,uGlowCol,uCloudCol,uMoonDir,uSunDisc,uSunPos,uDusk,uBoltDir,uMist,uSunDir; uniform vec2 uCloudOff; uniform vec4 uFar, uBolt[${BOLT_POINTS}];
  uniform float uCloud,uMoonK,uStars,uSunK,uTime,uNight,uFlash,uHaze,uStorm,uBoltK,uMirror;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  /* a layer of stars: few bright ones, many faint ones, each with its own tint and twinkle */
  vec3 stars(vec2 sp, float cut, float size, float bright){ vec2 id=floor(sp); float r=h(id); if(r<cut) return vec3(0.); float m=(r-cut)/(1.-cut); vec2 o=fract(sp)-.5-(vec2(h(id+7.),h(id+13.))-.5)*.7; float d=length(o); float tw=.72+.28*sin(uTime*(1.3+m*3.)+r*900.);
    vec3 tint=mix(vec3(.62,.76,1.),vec3(1.,.82,.62),step(.72,h(id+3.))); float e=smoothstep(size*(.5+m*.7),0.,d); return tint*e*(.25+m*m*bright)*tw; }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, e=b-a; return length(q-e*clamp(dot(q,e)/max(dot(e,e),1e-6),0.,1.)); }
  void main(){
    vec3 d=normalize(vD); float y=max(d.y,0.); vec2 fl=normalize(d.xz+vec2(1e-5));
    vec3 base=mix(uSkyHor,uSkyTop,smoothstep(0.,mix(.27,.6,uNight),y))+uGlowCol*exp(-y*7.)*.42*uNight;                      /* must match the haze in the world shader */
    float saz=dot(fl,normalize(uSunPos.xz+vec2(1e-4)))*.5+.5; vec3 band=uDusk*exp(-y*4.6)*(.10+.90*pow(saz,3.5)); vec3 c=base+band;
    vec3 mist=uMist*pow(max(0.,dot(d,uSunDir)),6.); /* as in the world shader */
    if(d.y<-.015){ gl_FragColor=vec4(max(uSkyHor+uGlowCol*.42*uNight+uFlash*.4+mist+band*.35*smoothstep(-.2,.02,d.y),0.),1.); return; } /* below the horizon there is only haze */
    float m=dot(d,uMoonDir), hz=clamp(uHaze*(exp(-y*2.6)*1.25+uHaze*.55),0.,1.); vec3 fogc=base+band*.45+vec3(.62,.74,1.)*pow(max(m,0.),24.)*uMoonK*.10*uHaze+uFlash*.4;
    if(hz<1.){ /* thick fog hides everything that follows */
    vec2 q=d.xz/(y+.13); float edge=smoothstep(.0,.10,d.y);
    /* clouds: low broken deck and thin high streaks */
    vec2 lo=q*.062+uCloudOff, wob=vec2(uCloudOff.y,-uCloudOff.x)*.35; vec4 n1=texture2D(tNoise,lo), n2=texture2D(tNoise,lo*2.63+wob+n1.r*.10*(1.+uStorm)), n3=texture2D(tNoise,lo*7.1-wob*2.);
    float n=n1.r*.56+n2.g*.30+n3.b*.14; float th=mix(.735,.235,uCloud); float day=1.-uNight, dens=smoothstep(th,th+mix(.20,.34,uCloud)*mix(1.,.55,day*(1.-uCloud)),n);
    vec2 toL=(uSunK>.05?uSunPos.xz:uMoonDir.xz); vec2 stp=normalize(toL-d.xz*.4+1e-4)*.013; float nb=texture2D(tNoise,lo+stp).r*.56+texture2D(tNoise,(lo+stp)*2.63+wob+n1.r*.10*(1.+uStorm)).g*.30+n3.b*.14; float relief=clamp((n-nb)*5.5+.5,0.,1.);
    float hi=smoothstep(.50,.86,texture2D(tNoise,q*vec2(.018,.05)+uCloudOff*.35).a)*(.20+.45*uCloud)*(1.-uStorm*.6);
    float open=(1.-dens*.96)*(1.-hi*.55);
    /* stars and moon only shine through the gaps */
    if(uStars>.01){ vec2 sp=d.xz/(1.+max(d.y,-.2)); vec3 st=vec3(0.); if(uMirror<.5) st=stars(sp*150.,.86,.17,.55)*.8+stars(sp*62.+9.,.93,.10,4.2); /* the blurred road shows the milky way, not single stars */ float milk=texture2D(tNoise,sp*.33+vec2(.2,.4)).r; float way=exp(-pow((sp.x*.8+sp.y*.45-.08+milk*.22)*3.4,2.)); st+=vec3(.20,.22,.36)*way*(.10+.30*texture2D(tNoise,sp*1.3).g)*.55; c+=st*uStars*smoothstep(.02,.22,y)*open; }
    if(uMoonK>.01&&m>.5){ float mu=clamp(uMoonK,0.,1.); vec3 mr=normalize(cross(vec3(0.,1.,0.),uMoonDir)), mup=cross(uMoonDir,mr); vec2 mp=vec2(dot(d,mr),dot(d,mup))/.042; float rr=length(mp); float disc=smoothstep(1.,.955,rr); float maria=texture2D(tNoise,mp*.085+.31).r*.65+texture2D(tNoise,mp*.21+.7).g*.35; vec3 mn=vec3(mp,sqrt(max(0.,1.-rr*rr))); float lit=smoothstep(-.12,.55,dot(mn,normalize(vec3(.55,.35,.62))));
      vec3 mo=vec3(1.,.96,.88)*disc*(.10+1.25*lit*(1.10-smoothstep(.42,.62,maria)*.66)); float ang=acos(clamp(m,-1.,1.)); float veil=.35+.9*dens*(1.-dens*.55)+hi*1.1;
      vec3 halo=vec3(.62,.74,1.)*(exp(-ang*17.)*.62+exp(-ang*5.)*.17)*veil+mix(vec3(1.,.72,.5),vec3(.5,.72,1.),smoothstep(.150,.178,ang))*smoothstep(.135,.163,ang)*smoothstep(.20,.168,ang)*.055*(veil+.3);
      c=mix(c,c*.12,disc*mu*open); c+=(mo*open*open+halo)*uMoonK; }
    float s=dot(d,normalize(uSunPos)); if(uSunK>.005){ float so=.25+.75*open; c+=uSunDisc*(smoothstep(.9990,.9994,s)*11.*so+pow(max(s,0.),420.)*2.2*so+pow(max(s,0.),38.)*.42+pow(max(s,0.),6.)*.22)*uSunK; }
    /* cloud colour: city light on the bellies (warm low down, neon patches higher), moon or sun on the edges */
    float thick=smoothstep(th+.05,th+.5,n); vec3 belly=uCloudCol*(.34+.95*relief)*(1.-.42*thick); vec3 city=mix(uGlowCol,vec3(uGlowCol.r*.62,uGlowCol.g*.42,uGlowCol.r*.80+uGlowCol.b*.4),smoothstep(.40,.64,n2.r)*.7); belly+=city*(exp(-y*3.1)*.80+.07)*(.30+1.0*(1.-relief))*uNight*(.55+.6*n2.g);
    float rim=pow(1.-dens,1.6)*dens*4.; belly+=vec3(.62,.74,1.)*rim*pow(max(m,0.),5.)*uMoonK*.55+uSunDisc*(rim*.9+.35*relief)*pow(max(s,0.),3.)*uSunK*.9+uDusk*(.25+.95*relief)*exp(-y*2.0)*(.25+.75*saz*saz);
    /* by day a cloud is white on top and wears the blue of the sky below, with a crisp step between the two */
    vec3 shade=mix(uSkyHor,uSkyTop,.30)*.55+uCloudCol*mix(.34,.16,uStorm), lit=uCloudCol*mix(1.08,.62,smoothstep(.45,1.,uCloud)); vec3 sunny=mix(lit,shade,smoothstep(.12,.62,thick*.75+(.5-relief)*.9))+uSunDisc*uSunK*(rim*.35*pow(max(s,0.),4.))+uDusk*exp(-y*2.2)*(.12+.5*saz*saz)*(.4+.6*relief); belly=mix(belly,sunny,smoothstep(0.,.75,day));
    belly*=1.-uStorm*.30*thick; float fk=uFar.w*pow(max(dot(d,normalize(uFar.xyz)),0.),16.); vec3 zap=vec3(.70,.78,1.)*(uFlash*(.35+2.1*relief)*(.35+.65*n2.g)*(.35+1.3*pow(max(dot(d,normalize(uBoltDir+vec3(0.,.25,0.))),0.),6.))+fk*(.5+2.2*relief*n2.g)*1.5); belly+=zap;
    vec3 hiCol=uCloudCol*1.25+uDusk*.9*exp(-y*1.4)*(.3+.7*saz)+uSunDisc*uSunK*.12+vec3(.5,.6,.9)*pow(max(m,0.),10.)*uMoonK*.25; c=mix(c,hiCol+zap*.4,hi*edge*.62); c=mix(c,belly,dens*edge*mix(.90,.97,uCloud));
    /* heaped clouds standing on the horizon, where a driver looks: two rows, lit from the side the sun is on, blue in their shade */
    if(day>.05&&y<.42){ float az=atan(d.x,-d.z)/3.14159265, sx=uSunPos.x*-fl.y+uSunPos.z*fl.x, sz=-dot(uSunPos.xz,fl); vec3 low=mix(uSkyHor,uSkyTop,.36)*.74+uCloudCol*.15, high=uCloudCol*1.10+uSunDisc*uSunK*.12*pow(max(s,0.),3.), warm=uDusk*exp(-y*3.)*(.08+.5*saz*saz); float show=smoothstep(.05,.6,day)*(1.-smoothstep(.55,.92,uCloud))*(1.-uStorm);
      for(int i=0;i<2;i++){ float k=i==0?1.9:1.; vec2 u=vec2((az+uCloudOff.x*.5)*(i==0?2.:1.)+(i==0?.31:0.),y*k/${HEAP_TOP}); if(u.y>.99) continue; vec4 q4=textureLod(tHeap,u,0.); float a=smoothstep(.46,.56,q4.a)*show; if(a<.004) continue;
        vec2 nn=q4.xy*2.-1.; float nz=sqrt(max(0.,1.-dot(nn,nn))), L=nn.x*sx+nn.y*(max(uSunPos.y,0.)*.8+.25)+nz*sz*.6; float lf=smoothstep(-.10,.34,L)*(.55+.45*smoothstep(.0,.55,q4.z)); vec3 hc=mix(low,high,lf)+warm; hc=mix(hc,uSkyHor+band,clamp(exp(-y*(i==0?22.:15.))*.9+(i==0?.22:0.),0.,1.)); c=mix(c,hc,a); } }
    c+=vec3(.10,.11,.16)*uFlash+vec3(.5,.55,.9)*fk*.10;
    if(uBoltK>.01){ vec3 br=normalize(cross(uBoltDir,vec3(0.,1.,0.))); vec2 bp=vec2(dot(d,br),d.y); if(dot(d,uBoltDir)>0.&&abs(bp.x)<.5){ float core=0., glow=0.; for(int i=0;i<${BOLT_POINTS - 1};i++){ vec4 a=uBolt[i], b=uBolt[i+1]; if(b.w<=0.) continue; float r=seg(bp,a.xy,b.xy); core=max(core,smoothstep(.0056*b.w,.0014*b.w,r)*min(1.,b.w)); glow=max(glow,exp(-r*30.)*b.w); }
      float under=smoothstep(.42,.24,d.y+(n-.5)*.35); c+=(vec3(9.,9.5,13.)*core+vec3(.75,.85,2.3)*glow*glow*1.1)*uBoltK*under; } }
    }
    /* fog swallows the sky from the bottom up; below the horizon is always haze */
    c=mix(c,fogc+mist,hz);
    if(d.y<0.02) c=mix(c,uSkyHor+uGlowCol*.42*uNight+uFlash*.4+mist+band*.35*smoothstep(-.2,.02,d.y),smoothstep(.02,-.015,d.y));
    gl_FragColor=vec4(max(c,0.),1.); }`;
export function createDome(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ name: 'sky-dome', vertexShader: V, fragmentShader: F, side: THREE.BackSide, depthWrite: false, uniforms: { ...SKY, tNoise: { value: cloudNoise() }, tHeap: { value: cloudHeaps() }, uSkyTop: U.uSkyTop, uSkyHor: U.uSkyHor, uGlowCol: U.uGlowCol, uMist: U.uMist, uSunDir: U.uSunDir, uTime: U.uTime, uNight: U.uNight, uFlash: U.uFlash, uMirror: U.uMirror } });
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), m); o.frustumCulled = false; o.renderOrder = 10; /* after everything solid: only the pixels that really show sky are worked out. See-through things come later still */ return o;
}
