/** Things every effect shares: shader chunks that match the Midnight look, detail scaling, and the flash limiter. */
import type { Game } from '../core/contracts';
import type { V3 } from '../core/types';
import { MAX_LIGHTS, U } from '../render/midnight';

/** Uniforms the effect shaders read. They are the same objects as the world shader's, so effects sit in the same light. */
export const LIT = {
  uGlowK: U.uGlowK, uTime: U.uTime, uFogDen: U.uFogDen, uFogH: U.uFogH, uMist: U.uMist, uNight: U.uNight, uFlash: U.uFlash, uLampK: U.uLampK, uMirrorY: U.uMirrorY, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmbUp: U.uAmbUp, uAmbDn: U.uAmbDn,
  uSkyTop: U.uSkyTop, uSkyHor: U.uSkyHor, uGlowCol: U.uGlowCol, uLamp: U.uLamp, uLampRect: U.uLampRect, uPLn: U.uPLn, uPLp: U.uPLp, uPLc: U.uPLc, uHeadP: U.uHeadP, uHeadD: U.uHeadD, uHeadC: U.uHeadC,
};

export const GLSL_BASE = /* glsl */`
  uniform float uGlowK, uTime, uFogDen, uFogH, uNight, uFlash, uLampK, uMirrorY; uniform vec3 uSunDir, uSunCol, uAmbUp, uAmbDn, uSkyTop, uSkyHor, uGlowCol, uMist;
  uniform sampler2D uLamp; uniform vec4 uLampRect; uniform int uPLn; uniform vec4 uPLp[${MAX_LIGHTS}]; uniform vec3 uPLc[${MAX_LIGHTS}]; uniform vec4 uHeadP; uniform vec3 uHeadD, uHeadC;
  float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
  vec4 lampAt(vec2 xz){ return texture2D(uLamp,(xz-uLampRect.xy)*uLampRect.zw); }
  /* same haze as the world shader: rgb = haze colour, a = how much of it */
  vec4 hazeAt(vec3 w){ vec3 d=w-cameraPosition; float r=length(d); vec3 v=d/max(r,.01);
    float f=1.-exp(-pow(r*uFogDen,1.25)*exp(-max(0.,w.y-uMirrorY)*uFogH));
    return vec4(mix(uSkyHor,uSkyTop,smoothstep(0.,mix(.27,.6,uNight),v.y))+uGlowCol*exp(-max(0.,v.y)*7.)*.42*uNight+uMist*pow(max(0.,dot(v,uSunDir)),6.)+uFlash*.4,clamp(f,0.,.97)); }
  /* light arriving at a small thing in the air. dir = where most of it comes from (length = how one-sided it is) */
  vec3 lightAt(vec3 w, out vec3 dir){
    vec4 lm=lampAt(w.xz); float h=max(0.,w.y-lm.a); vec3 L=lm.rgb*uLampK*uNight*(h<7.?1.:exp(-(h-7.)*.16));
    vec3 s=L; dir=vec3(0.,lum(L),0.); s+=uSunCol*.7; dir+=uSunDir*lum(uSunCol)*.7;
    for(int i=0;i<uPLn;i++){ vec3 d=uPLp[i].xyz-w; float r=length(d), a=max(0.,1.-r/uPLp[i].w); a*=a; vec3 c=uPLc[i]*a; s+=c; dir+=d/max(r,.05)*lum(c); }
    vec3 hd=w-uHeadP.xyz; float hr=length(hd); if(uHeadP.w>0.&&hr<60.){ vec3 l=hd/max(hr,.1); float cone=smoothstep(.86,.99,dot(l,uHeadD)); vec3 c=uHeadC*uHeadP.w*cone*uNight*.55/(1.+hr*hr*.006); s+=c; dir-=l*lum(c); }
    vec3 f=vec3(.75,.8,1.)*uFlash; s+=f; dir+=vec3(.2,.9,.1)*lum(f); dir/=max(lum(s),.02); return s; }
`;

const K = { low: 0.4, medium: 0.7, high: 1 } as const;
/** How many particles to make, 0.4..1. */
export const detail = (g: Game): number => K[g.gfx.quality] ?? 1;

/**
 * Comfort rule for the whole game: never more than three bright flashes inside any one second.
 * Impact frames, explosions that whiten the screen and lightning all ask here first.
 */
export class FlashBudget {
  private t = [-9, -9, -9]; private i = 0;
  /** real = seconds of real time. Returns false when this flash would be the fourth. */
  ask(real: number): boolean {
    if (real < this.t[(this.i + 2) % 3]) this.t.fill(-9);           // the clock was restarted
    if (real - this.t[this.i] < 1) return false;
    this.t[this.i] = real; this.i = (this.i + 1) % 3; return true;
  }
}
export const flashBudget = new FlashBudget();

/** Height of the sea or a lake if something at p lies in it, else null. A pier or a bridge above the water is dry. */
export function seaAt(g: Game, p: V3): number | null { const y = (g.world as unknown as { horizon?: { waterAt?(x: number, z: number): number | null } }).horizon?.waterAt?.(p.x, p.z) ?? null; return y !== null && p.y < y + 0.9 ? y : null; }

/** Cheap visual-only random numbers. Never use for anything that changes the game. */
export const rnd = (): number => Math.random();
export const rr = (a: number, b: number): number => a + (b - a) * Math.random();
export const sgn = (): number => Math.random() * 2 - 1;
