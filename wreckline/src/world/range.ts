/**
 * THE RED RANGE: the mountains north and east of the end of the map. In nearly every picture of the game, and nobody ever gets there.
 *
 * Made by tools/blender/map_range.py (rg_range_0..2 in map_range.bin): two chains with gaps between them, cut by water, hard beds as cliffs. Three draw calls at most, 9,000 triangles together, a shader of its own:
 *  - colour from the pile of beds: three kinds of rock that follow the shape, so a dark band is a cliff and a pale one a slope; rubble where it is flat enough to lie; the photo of the canyon rock as grain
 *  - every corner knows how high the land stands before the sun in the morning, at noon and in the evening: gullies and the lee of a ridge lie in shade that moves with the day
 *  - the same haze as the land, and more of it towards the foot, so that one chain stands off from the next
 * The land of the game (terrain.ts) stops being drawn where the range begins, in the north on the shoulder of the cliff that ends the map: rangeStands(). In the east roads come near: there the land goes on to the
 * edge of its grid and the range begins behind it.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import { U } from '../render/midnight';
import { COVERED } from './districts/carved';
import { edgeOut } from './districts/edge';

/** Metres outside the end of the map where the range takes over from the land. */
const FROM = 30;
/** Is this place drawn as part of the range? Only asked for land in the outer squares of the map. */
export const rangeStands = (x: number, z: number): boolean => (z < -800 || (x > 930 && z < -560) || (x < -930 && z < -460)) && edgeOut(x, z) > FROM;
/** Boxes round the banks that carry carved rock (districts/carved.ts). */
const BOX = COVERED.map((p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))]);
/**
 * Which cells of one square of land are not drawn, because something better stands there: 1 = the range, 2 = rock carved into a bank. null = all are. The land under both stays solid.
 * x, z = its corner, n = cells a side, c = metres a cell.
 */
export function hidden(x: number, z: number, n: number, c: number): Uint8Array | null {
  const S = n * c, far = z < -460 && (z < -800 || x + S > 930 || x < -930), near = BOX.flatMap((q, i) => (q[0] < x + S && q[1] > x && q[2] < z + S && q[3] > z ? [i] : [])); if (!far && !near.length) return null;
  const out = new Uint8Array(n * n); let any = 0; const inside = (p: (typeof COVERED)[number], px: number, pz: number): boolean => { let k = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > pz !== b[1] > pz && px < ((b[0] - a[0]) * (pz - a[1])) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = x + i * c, b = z + j * c; if (far && rangeStands(a + c / 2, b + c / 2)) out[j * n + i] = 1; else if (near.some((q) => { const p = COVERED[q], o = BOX[q]; return a > o[0] && a + c < o[1] && b > o[2] && b + c < o[3] && inside(p, a, b) && inside(p, a + c, b) && inside(p, a, b + c) && inside(p, a + c, b + c); })) out[j * n + i] = 2; else continue; any++; } return any ? out : null;
}
export const RANGE = ['rg_range_0', 'rg_range_1', 'rg_range_2'] as const;

const V = /* glsl */`attribute vec4 aCol, aMat, aCol2; uniform vec3 uSunDir; varying vec3 vW, vN, vSoil, vRock; varying vec4 vS; varying vec2 vBed;
  vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
  void main(){ vW=position; vN=normal; vSoil=lin(aCol.rgb); vRock=lin(aCol2.rgb/255.); vBed=uv; float t=clamp((atan(uSunDir.x,-uSunDir.z)-1.95)/1.2,0.,2.); /* the sun goes from east by south to west */
    vS=vec4(mix(mix(aMat.x,aMat.y,min(t,1.)),aMat.z,max(0.,t-1.))/255.,aCol.a,aMat.w/255.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const F = /* glsl */`precision highp float; precision mediump sampler2DArray; varying vec3 vW, vN, vSoil, vRock; varying vec4 vS; varying vec2 vBed;
  uniform vec3 uSunDir,uSunCol,uAmbUp,uAmbDn,uSkyTop,uSkyHor,uGlowCol,uMist; uniform float uFogDen,uFogH,uNight,uNightK,uFlash,uMirrorY; uniform sampler2DArray uAlb,uNrm;
  /* the pile of beds as in map_range.py (BEDS): 0 = soft and pale, 1 = hard and dark. soft edges as wide as a dot of the picture */
  float band(float y, float a, float b, float e){ return smoothstep(a-e,a+e,y)*smoothstep(b+e,b-e,y); }
  void main(){
    vec3 v=vW-cameraPosition; float dist=length(v); vec3 V=v/dist, N=normalize(vN); vec2 a=abs(N.xz); float k=smoothstep(.40,.60,a.x/(a.x+a.y+.001)), red=vS.z;
    vec2 q=vW.xz; float n2=texture(uAlb,vec3(q.yx/293.+.37,37.)).a, n1=texture(uAlb,vec3(q/67.,37.)).a, far=smoothstep(250.,900.,dist);
    vec2 us=vec2(mix(vW.x,vW.z,k),vBed.x); vec4 g1=texture(uAlb,vec3(us/61.,13.)); vec3 g2=texture(uAlb,vec3(us/19.+.4,13.)).rgb; float grain=dot(g1.rgb,vec3(.6,.8,.6));
    /* beds */
    float y=vBed.x+(n1-.5)*7.+(n2-.5)*9.; y=y-145.*floor(y/145.); float e=1.2+dist*.0016, hard=band(y,24.,43.,e)+.75*band(y,70.,78.,e)+band(y,103.,129.,e), pale=band(y,46.,58.,e*1.6)+.8*band(y,129.,138.,e*1.4);
    vec3 rock=vRock*mix(1.06,.66,hard)*mix(vec3(1.),vec3(1.15,1.24,1.32),pale*.8)*mix(vec3(1.),vec3(.93,1.02,1.10),smoothstep(.45,.75,n2)); rock*=mix(vec3(1.),g1.rgb*2.,.85)*mix(vec3(1.),g2*2.,.75*(1.-far));
    /* what has come down lies on everything flat enough: rubble, sand, a little scrub */
    vec3 soil=vSoil*(.86+.30*n2)*mix(1.,.72+.56*n1,.7); soil=mix(soil,vec3(.150,.150,.062)*(.8+.5*n1),(1.-red)*.75*smoothstep(.40,.62,n1*.5+n2*.5)); /* grass in the east */ float grow=smoothstep(.52,.78,n1*.55+n2*.62)*smoothstep(.72,.86,N.y); soil=mix(soil,mix(vec3(.105,.100,.052),vec3(.120,.098,.062),red),grow*mix(.75,.45,red));
    float lie=smoothstep(.70,.86,N.y+(grain-1.)*.10+(n1-.5)*.14-.05*hard); vec3 alb=mix(rock,soil,lie); alb*=mix(1.,.90+.10*n2,far);
    /* bumps: the photo leans the rock, runnels lean the slopes */
    vec2 b=texture(uNrm,vec3(us/61.,13.)).xy*2.-1., c=texture(uNrm,vec3(q/67.,37.)).xy*2.-1.; N=normalize(N+(1.-lie)*.9*vec3(b.x*(1.-k),b.y,b.x*k)+lie*.7*vec3(c.x,0.,c.y));
    float ao=vS.y*mix(1.,.55+.45*min(1.,grain),1.-lie), sun=max(0.,dot(N,uSunDir))*mix(smoothstep(vS.x-.05,vS.x+.09,uSunDir.y),1.,uNight);
    vec3 light=uSunCol*sun+mix(uAmbDn,uAmbUp,N.y*.5+.5)*(ao*.94+.06)+uSunCol*vRock*(.20*(1.-ao)*(1.-uNight)); /* what one flank throws onto the next is warm */
    light+=(uSunCol*.24+vec3(.125,.135,.165)*uNightK)*((.35+.65*N.y)*ao*uNight*.34); if(uFlash>0.) light+=vec3(.78,.84,1.)*uFlash*(.25+.75*max(0.,dot(N,normalize(vec3(.3,.9,.2)))));
    vec3 col=alb*light;
    /* haze: that of the land (midnight.ts), and dust and heat over the plain in front of the mountains */
    float up=max(0.,vW.y-uMirrorY), clear=exp(-pow(dist*uFogDen,1.25)*exp(-up*uFogH))*exp(-dist*(.00012+.00062*exp(-up/62.))*(1.-.45*uNight)), up1=max(0.,V.y);
    vec3 air=mix(uSkyHor,uSkyTop,smoothstep(0.,mix(.27,.6,uNight),V.y))+uGlowCol*exp(-up1*7.)*.42*uNight+uMist*pow(max(0.,dot(V,uSunDir)),6.)+uFlash*.4;
    gl_FragColor=vec4(max(mix(air,col,clear),0.),1.); }`;

/** Adds the range to `root`. Returns the highest points, for the red lamps on them. */
export function buildRange(g: Partial<Game>, root: THREE.Group): readonly (readonly [number, number, number])[] {
  const A = g.assets; if (!A?.has(RANGE[0])) return []; let peaks: [number, number, number][] = [];
  const u = Object.fromEntries((['uSunDir', 'uSunCol', 'uAmbUp', 'uAmbDn', 'uSkyTop', 'uSkyHor', 'uGlowCol', 'uMist', 'uFogDen', 'uFogH', 'uNight', 'uNightK', 'uFlash', 'uMirrorY', 'uAlb', 'uNrm'] as const).map((k) => [k, (U as unknown as Record<string, THREE.IUniform>)[k]]));
  const mat = new THREE.ShaderMaterial({ name: 'range', vertexShader: V, fragmentShader: F, uniforms: u, side: THREE.DoubleSide }); // thinning has bent a few triangles over: from one side only they would be holes in the mountain
  for (const n of RANGE) if (A.has(n)) { const p = A.mesh(n), m = new THREE.Mesh(p.geometry, mat); m.name = n; m.matrixAutoUpdate = false; m.updateMatrix(); root.add(m); peaks = (p.meta as { peaks?: [number, number, number][] } | undefined)?.peaks ?? peaks; }
  return peaks;
}
