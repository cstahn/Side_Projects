/**
 * THE HALL: where the garage shows a car, lit as for an advert. A dark workshop with long lamps under the roof and a polished floor that mirrors the car.
 * What lights the car is a studio nobody sees: a big soft panel above it, soft walls to both sides, in front and behind (`rig`, only in the picture of the surroundings, probe.ts), and one key light
 * that comes from beside the camera, wherever that goes, and throws the car's shadow. Exposure and materials are those of a clear noon, so paint has the colour it has in the street.
 * It is built round the car, wherever that stands, when the garage is opened for the first time. While it is there the camera sees only the hall and the player's car (their own layers), nothing of the city:
 * the garage is the cheapest picture of the game. The light comes from the lamps themselves: the picture of the surroundings (probe.ts) is taken inside the hall.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { V3 } from '../core/types';
import { oneProgram } from './one';
import { mat, WorldBuilder } from '../world/builder';
import { Kind } from './kinds';
import { midnight, U } from './midnight';

/** Layers of the camera and of the mirror in the floor while the hall is open. */ export const HALL = 1 << 5, HALL_MIRROR = 1 << 6; /** Only the player's car, for the shadow of the key light. */ export const HALL_SHADOW = 1 << 7; /** Exposure in there. */ export const HALL_EV = 1.12;
const W = 19, D = 17, H = 6; // half width, half depth, height
/** The light in there. Night 0: the shader treats it as day. Lit: how much lamps count, also those of the car: enough to see their drawing, not so much that they hide it. */
export const LIGHT: Record<string, number> = { uNight: 0, uLit: .22, uFogDen: 0, uWet: .1, uRain: 0, uLampK: 0, uInside: .85 }, TONE: Record<string, [number, number, number]> = { uSunCol: [1.5, 1.42, 1.31], /* only what has no picture of the surroundings reads these two: the car in the mirror of the floor, and every car on slow phones */ uAmbUp: [.95, .93, .90], uAmbDn: [.55, .55, .56], uGlowCol: [0, 0, 0], uMist: [0, 0, 0], uSkyTop: [.03, .031, .034], uSkyHor: [.05, .051, .054] };
/** The room itself stays dark, whatever shines on the car: it has its own, weaker light, and loses itself in grey air after a few metres. The floor is polished: wet, for the shader, and it mirrors sharply. */
const DIM = { uSunCol: { value: new THREE.Color(.66, .62, .58) }, uAmbUp: { value: new THREE.Color(.26, .27, .30) }, uAmbDn: { value: new THREE.Color(.10, .10, .11) }, /* the air in there: the far wall is a slow gradient, light at the floor and dark under the roof, so that a black car has an outline */ uSkyHor: { value: new THREE.Color(.058, .060, .067) }, uSkyTop: { value: new THREE.Color(.004, .0045, .006) }, uFogDen: { value: .052 }, uFogH: { value: 0 } }, FLOOR = { ...DIM, uWet: { value: 1.3 }, uReflB: U.uRefl };
const own = (variant: 'world' | 'road' | 'prop', over: Record<string, THREE.IUniform>): THREE.ShaderMaterial => { const m = midnight(variant); return oneProgram(new THREE.ShaderMaterial({ name: m.name, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, defines: m.defines, side: m.side, uniforms: { ...m.uniforms, ...over } }), m); };
/** The lamps of the studio are drawn this much too dark, because a lamp in the shader has a limit. */ const STUDIO = 7;
const NUMBERS = Object.keys(LIGHT), COPIES = [...Object.keys(TONE), 'uSunDir', 'uShMB']; /** Key light: how far round from the camera, and how high, in radians. */ const KEY = [-.85, .82];
const lamp = (col: number, glow: number): ReturnType<typeof mat> => mat(col, { kind: Kind.GLOW, glow });

export class Hall {
  readonly root = new THREE.Group(); private rig = new THREE.Group(); on = false; private built = false; private keep: Record<string, number | THREE.Color | THREE.Vector3 | THREE.Matrix4> = {}; private lent = false;
  constructor(private g: Game) { this.root.visible = false; this.root.name = 'hall'; g.gfx.scene.add(this.root); }

  /** Once per picture. open = the garage is on the screen. True = it has just opened or closed. */
  update(open: boolean): boolean {
    const v = this.g.vehicles.player; if (!v) open = false; if (open === this.on && !open) return false; if (open && !this.built) this.build();
    if (open) { const y = this.g.world.groundY(v.pos.x, v.pos.z), h = Math.atan2(-v.fwd.x, -v.fwd.z), moved = Math.hypot(v.pos.x - this.root.position.x, v.pos.z - this.root.position.z) > .02; if (moved || !this.on) { this.root.position.set(v.pos.x, y, v.pos.z); this.root.rotation.y = h; this.root.updateMatrixWorld(true); } }
    const was = this.on; this.on = this.root.visible = open; return was !== open;
  }
  /** The light of the hall instead of the light of the hour; and back. */
  light(on: boolean): void {
    const k = this.keep, B = U as unknown as Record<string, { value: number }>, C = U as unknown as Record<string, { value: THREE.Color & THREE.Vector3 & THREE.Matrix4 }>;
    if (on) {
      if (!this.lent) { this.lent = true; for (const n of NUMBERS) k[n] = B[n].value; for (const n of COPIES) k[n] = C[n].value.clone(); k.envP = U.uEnvP.value.w; k.envK = U.uEnvK.value.w; }
      for (const n of Object.keys(LIGHT)) B[n].value = LIGHT[n]; for (const n of Object.keys(TONE)) { const t = TONE[n]; C[n].value.setRGB(t[0], t[1], t[2]); } U.uEnvP.value.w = 12; U.uEnvK.value.w = STUDIO; U.uShMB.value.set(0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 1); /* the far shadows of the city do not reach in here */
      const c = this.g.gfx.camera.position, a = Math.atan2(c.x - this.root.position.x, c.z - this.root.position.z) + KEY[0]; U.uSunDir.value.set(Math.sin(a) * Math.cos(KEY[1]), Math.sin(KEY[1]), Math.cos(a) * Math.cos(KEY[1]));
    } else if (this.lent) { this.lent = false; for (const n of NUMBERS) B[n].value = k[n] as number; for (const n of COPIES) C[n].value.copy(k[n] as never); U.uEnvP.value.w = k.envP as number; U.uEnvK.value.w = k.envK as number; }
  }

  private build(): void {
    this.built = true; const b = new WorldBuilder(), p = (x: number, y: number, z: number): V3 => ({ x, y, z });
    const floor = mat(0x3d3e40, { layer: 3, m: 5, col2: 0x2c2d2f, gloss: .5, variant: 'road' }), wall = mat(0x55585c, { layer: 32, m: 4, col2: 0x3c3f43, gloss: .1 }), low = mat(0x23262a, { layer: 3, m: 4, col2: 0x191b1e, gloss: .3 }), steel = mat(0x303439, { layer: 35, m: 4, col2: 0x17191c, gloss: .5 }), roof = mat(0x1d1f22, { layer: 11, m: 3, col2: 0x131416, gloss: .2 }), dark = mat(0x141518, { gloss: .4 }), line = mat(0x8a6a1c, { gloss: .3, variant: 'road' }), red = mat(0x7c1f16, { gloss: .5 }), wood = mat(0x6f5a41, { layer: 16, m: 2, col2: 0x4b3d2d, gloss: .15 });
    b.quad(p(-W, 0, D), p(W, 0, D), p(W, 0, -D), p(-W, 0, -D), floor, 0, 0, W * 2 / 5, D * 2 / 5); b.quad(p(-W, H, -D), p(W, H, -D), p(W, H, D), p(-W, H, D), roof, 0, 0, W * 2 / 3, D * 2 / 3);
    // walls look inward: a dark skirting, plaster above, a steel rail between them
    for (const [ax, az, bx, bz] of [[-W, D, -W, -D], [-W, -D, W, -D], [W, -D, W, D], [W, D, -W, D]] as const) { const i = Math.hypot(bx - ax, bz - az); void i; b.wall(ax, az, bx, bz, 0, 1.25, low, 0, .55, 1); b.wall(ax, az, bx, bz, 1.25, H, wall, 0, 1, .7); }
    for (const [x0, z0, dx, dz, n] of [[-W, -D, 1, 0, 6], [-W, D, 1, 0, 6], [-W, -D, 0, 1, 5], [W, -D, 0, 1, 5]] as const) for (let i = 0; i <= n; i++) { const x = x0 + dx * i * (2 * W / n), z = z0 + dz * i * (2 * D / n); b.box(x + (x < 0 ? .16 : -.16) * (dz ? 1 : 0), 0, z + (z < 0 ? .16 : -.16) * (dx ? 1 : 0), dz ? .3 : .36, H, dz ? .36 : .3, steel, { bevel: .02 }); }
    for (let i = -4; i <= 4; i++) b.box(0, H - .42, i * 3.9, W * 2, .36, .22, dark, { bottom: true });
    // roller doors behind the car and a bench with shelves along one side
    for (const x of [-7.4, 7.4]) { b.box(x, 0, D - .10, 5.2, 4.1, .12, steel); for (let y = .3; y < 4; y += .34) b.box(x, y, D - .19, 5.0, .05, .05, dark); b.box(x, 4.1, D - .3, 5.6, .5, .5, dark, { bottom: true }); }
    b.box(-W + .8, 0, -1, 1.0, .92, 9, dark, { top: steel }); for (let k = 0; k < 4; k++) { b.box(-W + .55, 1.55 + k * .55, -1, .5, .04, 8.6, steel, { bottom: true }); for (let i = 0; i < 9; i++) { const h = .16 + ((i * 7 + k * 5) % 5) * .05; b.box(-W + .55, 1.59 + k * .55, -4.9 + i * .95 + (k % 2) * .2, .34, h, .42 + ((i + k) % 3) * .12, [red, dark, wood, steel, line][(i * 3 + k * 2) % 5]); } }
    b.box(W - .7, 0, 3.4, .9, 1.05, 1.5, red, { bevel: .03, top: dark }); for (let y = .16; y < 1; y += .2) b.box(W - 1.16, y, 3.4, .02, .03, 1.2, steel);
    // the lamps: three long bright lines over the car, two soft panels, one at each side, and a cool one behind
    for (const x of [-2.35, 0, 2.35]) { b.box(x, H - .78, 0, .34, .10, 11.4, dark); b.box(x, H - .80, 0, .22, .03, 11.2, lamp(0xfff2e2, x ? .74 : .86), { bottom: true }); }
    // two tall windows with a low sun and a cold evening behind them, a narrow light over the doors, a weak one behind the camera
    for (const [x, z, n, col, k] of [[-W + .24, 5.6, 4, 0xffc48a, .26], [W - .24, -3.6, 4, 0xcfe0ff, .34]] as const) { const s = x < 0 ? 1 : -1, w = n * 1.5; b.box(x, 1.7, z, .06, 2.7, w, lamp(col, k)); for (let i = 0; i <= n; i++) b.box(x + s * .06, 1.66, z - w / 2 + i * 1.5, .10, 2.78, i % n ? .05 : .12, dark); for (let i = 0; i <= 3; i++) b.box(x + s * .06, 1.66 + i * .9, z, .10, i % 3 ? .05 : .10, w, dark, { bottom: true }); }
    for (const s of [-1, 1]) { b.box(0, 1.24, s * (D - .06), W * 2, .05, .06, lamp(0xf2f5ff, .34)); b.box(s * (W - .06), 1.24, 0, .06, .05, D * 2, lamp(0xf2f5ff, .34)); } // a thin line of light all round: the horizon in paint and floor
    b.box(0, 4.6, D - .30, 6.0, .16, .08, lamp(0xe8f0ff, .8));
    for (const c of b.finish()) { const m = new THREE.Mesh(c.geometry, own(c.variant as 'world', c.variant === 'road' ? FLOOR : DIM)); m.matrixAutoUpdate = false; m.userData.floor = c.variant === 'road'; this.root.add(m); }
    const q = new WorldBuilder(), soft = (x: number, y: number, z: number, w: number, h: number, d: number, k: number, col = 0xffffff): void => q.box(x, y, z, w, h, d, lamp(col, k), { bottom: true });
    // the studio: a soft ceiling a little narrower than the car is long, edged by two bright lines that run over roof, bonnet and shoulders; walls that are dim with a bright line at head height
    soft(0, 4.7, 0, 3.0, .1, 8.8, .07, 0xfffaf2); for (const s of [-1, 1]) { soft(s * 1.72, 4.6, 0, .24, .1, 9.4, 1, 0xfff8ee); /* two long narrow lamps on each side with the dark between them: two sharp lines along the body */ for (const y of [.95, 2.55]) soft(s * 6.8, y, 0, .1, y < 2 ? .30 : .42, 10.4, 1, s < 0 ? 0xfff4e6 : 0xeaf2ff); /* the lens looks down a little, so the flanks mirror the floor: there lies a third one */ soft(s * 3.5, .02, 0, .26, .03, 9.6, .8, s < 0 ? 0xfff4e6 : 0xeaf2ff); soft(s * 6.9, .1, 0, .1, .7, 10.5, .03); soft(0, 2.05, s * 8.6, 6.4, .30, .1, .92, 0xfbfaff); soft(0, .25, s * 8.7, 7.6, 1.6, .1, .05); }
    for (const c of q.finish()) { const m = new THREE.Mesh(c.geometry, midnight(c.variant)); m.matrixAutoUpdate = false; this.rig.add(m); } this.root.add(this.rig);
    const A = this.g.assets, prop = own('prop', DIM), put = (name: string, x: number, z: number, h: number, y = 0, s = 1): void => { if (!A.has(name)) return; const m = new THREE.Mesh(A.mesh(name).geometry, prop); m.position.set(x, y, z); m.rotation.y = h; m.scale.setScalar(s); this.root.add(m); };
    // along the walls, further from the car than the camera ever stands: nothing passes in front of the lens
    put('p_tyre_stack', 11.8, 14.2, .3); put('p_tyre_stack', 13.4, 13.4, 1.2); put('p_crate', 16.4, 10.4, .2); put('p_pallet', 16.2, -12.4, .1); put('p_vending_machine', 4.4, D - .8, Math.PI);
    this.root.traverse((o) => { o.layers.mask = 1 | HALL | (o.userData.floor ? 0 /* it reads the mirror picture: it must not be drawn into it */ : HALL_MIRROR); }); this.rig.traverse((o) => { o.layers.mask = 1; }); // the probe looks at layer 0, camera and mirror do not
  }
}
