/**
 * THE HALL: where the garage shows a car. A dark workshop with long lamps under the roof, so that light runs along every edge of the body, and a polished floor that mirrors it.
 * It is built round the car, wherever that stands, when the garage is opened for the first time. While it is there the camera sees only the hall and the player's car (their own layers), nothing of the city:
 * the garage is the cheapest picture of the game. The light comes from the lamps themselves: the picture of the surroundings (probe.ts) is taken inside the hall.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { V3 } from '../core/types';
import { mat, WorldBuilder } from '../world/builder';
import { Kind } from './kinds';
import { midnight, U } from './midnight';

/** Layers of the camera and of the mirror in the floor while the hall is open. */ export const HALL = 1 << 5, HALL_MIRROR = 1 << 6; /** Exposure in there. */ export const HALL_EV = 1.4;
const W = 15, D = 13, H = 5.4; // half width, half depth, height
const lamp = (col: number, glow: number): ReturnType<typeof mat> => mat(col, { kind: Kind.GLOW, glow });

export class Hall {
  readonly root = new THREE.Group(); on = false; private built = false; private keep = { sun: new THREE.Color(), up: new THREE.Color(), dn: new THREE.Color(), night: 0, lit: 0, fog: 0, wet: 0, rain: 0, lamps: 1, glow: new THREE.Color(), top: new THREE.Color(), hor: new THREE.Color() }; private lent = false;
  constructor(private g: Game) { this.root.visible = false; this.root.name = 'hall'; g.gfx.scene.add(this.root); }

  /** Once per picture. open = the garage is on the screen. True = it has just opened or closed. */
  update(open: boolean): boolean {
    const v = this.g.vehicles.player; if (!v) open = false; if (open === this.on && !open) return false; if (open && !this.built) this.build();
    if (open) { const y = this.g.world.groundY(v.pos.x, v.pos.z), h = Math.atan2(-v.fwd.x, -v.fwd.z), moved = Math.hypot(v.pos.x - this.root.position.x, v.pos.z - this.root.position.z) > .02; if (moved || !this.on) { this.root.position.set(v.pos.x, y, v.pos.z); this.root.rotation.y = h; this.root.updateMatrixWorld(true); } }
    const was = this.on; this.on = this.root.visible = open; return was !== open;
  }
  /** The light of the hall instead of the light of the hour; and back. */
  light(on: boolean): void {
    const k = this.keep, B = U as unknown as Record<string, { value: number }>, C = U as unknown as Record<string, { value: THREE.Color }>;
    if (on) {
      if (!this.lent) { this.lent = true; k.night = B.uNight.value; k.lit = B.uLit.value; k.fog = B.uFogDen.value; k.wet = B.uWet.value; k.rain = B.uRain.value; k.lamps = B.uLampK.value; k.sun.copy(C.uSunCol.value); k.up.copy(C.uAmbUp.value); k.dn.copy(C.uAmbDn.value); k.glow.copy(C.uGlowCol.value); k.top.copy(C.uSkyTop.value); k.hor.copy(C.uSkyHor.value); }
      B.uNight.value = B.uLit.value = 1; B.uFogDen.value = 0; B.uWet.value = .34; B.uRain.value = 0; B.uLampK.value = 0; C.uSunCol.value.setRGB(0, 0, 0); C.uAmbUp.value.setRGB(.07, .072, .078); C.uAmbDn.value.setRGB(.05, .048, .045); C.uGlowCol.value.setRGB(0, 0, 0); C.uSkyTop.value.setRGB(.03, .031, .034); C.uSkyHor.value.setRGB(.05, .05, .052);
    } else if (this.lent) { this.lent = false; B.uNight.value = k.night; B.uLit.value = k.lit; B.uFogDen.value = k.fog; B.uWet.value = k.wet; B.uRain.value = k.rain; B.uLampK.value = k.lamps; C.uSunCol.value.copy(k.sun); C.uAmbUp.value.copy(k.up); C.uAmbDn.value.copy(k.dn); C.uGlowCol.value.copy(k.glow); C.uSkyTop.value.copy(k.top); C.uSkyHor.value.copy(k.hor); }
  }

  private build(): void {
    this.built = true; const b = new WorldBuilder(), p = (x: number, y: number, z: number): V3 => ({ x, y, z });
    const floor = mat(0x3d3e40, { layer: 3, m: 5, col2: 0x2c2d2f, gloss: .5, variant: 'road' }), wall = mat(0x55585c, { layer: 32, m: 4, col2: 0x3c3f43, gloss: .1 }), low = mat(0x23262a, { layer: 3, m: 4, col2: 0x191b1e, gloss: .3 }), steel = mat(0x303439, { layer: 35, m: 4, col2: 0x17191c, gloss: .5 }), roof = mat(0x1d1f22, { layer: 11, m: 3, col2: 0x131416, gloss: .2 }), dark = mat(0x141518, { gloss: .4 }), line = mat(0x8a6a1c, { gloss: .3, variant: 'road' }), red = mat(0x7c1f16, { gloss: .5 }), wood = mat(0x6f5a41, { layer: 16, m: 2, col2: 0x4b3d2d, gloss: .15 });
    b.quad(p(-W, 0, D), p(W, 0, D), p(W, 0, -D), p(-W, 0, -D), floor, 0, 0, W * 2 / 5, D * 2 / 5); b.quad(p(-W, H, -D), p(W, H, -D), p(W, H, D), p(-W, H, D), roof, 0, 0, W * 2 / 3, D * 2 / 3);
    // a painted bay round the car
    for (const s of [-1, 1]) { b.quad(p(s * 2.1 - .05, .006, 3.6), p(s * 2.1 + .05, .006, 3.6), p(s * 2.1 + .05, .006, -3.6), p(s * 2.1 - .05, .006, -3.6), line); b.quad(p(-2.15, .006, s * 3.65 + .05), p(2.15, .006, s * 3.65 + .05), p(2.15, .006, s * 3.65 - .05), p(-2.15, .006, s * 3.65 - .05), line); }
    // walls look inward: a dark skirting, plaster above, a steel rail between them
    for (const [ax, az, bx, bz] of [[-W, D, -W, -D], [-W, -D, W, -D], [W, -D, W, D], [W, D, -W, D]] as const) { const i = Math.hypot(bx - ax, bz - az); void i; b.wall(ax, az, bx, bz, 0, 1.25, low, 0, .55, 1); b.wall(ax, az, bx, bz, 1.25, H, wall, 0, 1, .7); }
    for (const [x0, z0, dx, dz, n] of [[-W, -D, 1, 0, 6], [-W, D, 1, 0, 6], [-W, -D, 0, 1, 5], [W, -D, 0, 1, 5]] as const) for (let i = 0; i <= n; i++) { const x = x0 + dx * i * (2 * W / n), z = z0 + dz * i * (2 * D / n); b.box(x + (x < 0 ? .16 : -.16) * (dz ? 1 : 0), 0, z + (z < 0 ? .16 : -.16) * (dx ? 1 : 0), dz ? .3 : .36, H, dz ? .36 : .3, steel, { bevel: .02 }); }
    for (let i = -3; i <= 3; i++) b.box(0, H - .42, i * 3.7, W * 2, .36, .22, dark, { bottom: true });
    // roller doors behind the car and a bench with shelves along one side
    for (const x of [-7.4, 7.4]) { b.box(x, 0, D - .10, 5.2, 4.1, .12, steel); for (let y = .3; y < 4; y += .34) b.box(x, y, D - .19, 5.0, .05, .05, dark); b.box(x, 4.1, D - .3, 5.6, .5, .5, dark, { bottom: true }); }
    b.box(-W + .8, 0, -1, 1.0, .92, 9, dark, { top: steel }); for (let k = 0; k < 4; k++) { b.box(-W + .55, 1.55 + k * .55, -1, .5, .04, 8.6, steel, { bottom: true }); for (let i = 0; i < 9; i++) { const h = .16 + ((i * 7 + k * 5) % 5) * .05; b.box(-W + .55, 1.59 + k * .55, -4.9 + i * .95 + (k % 2) * .2, .34, h, .42 + ((i + k) % 3) * .12, [red, dark, wood, steel, line][(i * 3 + k * 2) % 5]); } }
    b.box(W - .7, 0, 3.4, .9, 1.05, 1.5, red, { bevel: .03, top: dark }); for (let y = .16; y < 1; y += .2) b.box(W - 1.16, y, 3.4, .02, .03, 1.2, steel);
    // the lamps: three long bright lines over the car, two soft panels, one at each side, and a cool one behind
    for (const x of [-2.35, 0, 2.35]) { b.box(x, H - .78, 0, .34, .10, 11.4, dark); b.box(x, H - .80, 0, .22, .03, 11.2, lamp(0xfff2e2, x ? .74 : .86), { bottom: true }); }
    // two tall windows with a low sun and a cold evening behind them, a narrow light over the doors, a weak one behind the camera
    for (const [x, z, n, col, k] of [[-W + .24, 5.6, 4, 0xffc48a, .26], [W - .24, -3.6, 4, 0xcfe0ff, .34]] as const) { const s = x < 0 ? 1 : -1, w = n * 1.5; b.box(x, 1.7, z, .06, 2.7, w, lamp(col, k)); for (let i = 0; i <= n; i++) b.box(x + s * .06, 1.66, z - w / 2 + i * 1.5, .10, 2.78, i % n ? .05 : .12, dark); for (let i = 0; i <= 3; i++) b.box(x + s * .06, 1.66 + i * .9, z, .10, i % 3 ? .05 : .10, w, dark, { bottom: true }); }
    b.box(0, 4.2, D - .30, 6.0, .16, .08, lamp(0xe8f0ff, .8)); b.box(0, 3.3, -D + .30, 9.0, .5, .08, lamp(0xfff4e6, .4));
    for (const c of b.finish()) { const m = new THREE.Mesh(c.geometry, midnight(c.variant)); m.matrixAutoUpdate = false; this.root.add(m); }
    const A = this.g.assets, put = (name: string, x: number, z: number, h: number, y = 0, s = 1): void => { if (!A.has(name)) return; const m = new THREE.Mesh(A.mesh(name).geometry, midnight('prop')); m.position.set(x, y, z); m.rotation.y = h; m.scale.setScalar(s); this.root.add(m); };
    put('p_tyre_stack', 9.2, 10.6, .3); put('p_tyre_stack', 10.6, 9.9, 1.2); put('p_barrel', -11.8, 10.4, 0); put('p_barrel', -12.7, 9.5, 1); put('p_barrel', -11.6, 9.2, 2); put('p_crate', 12.6, 8.2, .2); put('p_pallet', 12.4, -9.6, .1); put('p_generator', 11.4, -7.2, 1.7); put('p_cone', -3.4, 5.2, 0); put('p_cone', 3.5, 5.0, .6); put('p_floodlight', -9.4, 7.4, 2.4); put('p_vending_machine', 3.6, 12.2, Math.PI);
    this.root.traverse((o) => { o.layers.mask = 1 | HALL | HALL_MIRROR; });
  }
}
