/** The power-up rig (tests/powerups-rig.ts) with the real harm.ts and the real weapons on top, stepped in the order of src/game.ts. The player's car drives along -Z. */
import { Harm } from '../src/world/harm';
import { Weapons } from '../src/weapons/weapons';
import type { Vehicle } from '../src/core/types';
import { DT, rig, type Rig } from './powerups-rig';

export interface Arms extends Rig { w: Weapons; harm: Harm; view: any; /** Steps until it is true or the time is over. */ run(s: number, each?: () => unknown): boolean; put(v: Vehicle, x: number, z: number, speed: number, heading?: number): void }
export async function arms(speed = 40, opts: Parameters<typeof rig>[0] = {}): Promise<Arms> {
  const r = (await rig(opts)) as Arms, G = r.g as any; r.view = G.modes.view; Object.assign(r.view, { mode: 'roam', phase: 'play', timeUsed: 99 }); G.settings.v.rivalsShoot = true; G.sky.night = 1; G.assets ??= { has: () => false, add() {}, names: () => [] }; r.harm = G.harm = new Harm(r.g); r.w = G.weapons = new Weapons(r.g);
  const post = r.p.postPhysics!.bind(r.p), fix = r.p.fixedUpdate!.bind(r.p), up = r.p.update!.bind(r.p); r.p.fixedUpdate = (dt) => { fix(dt); r.w.fixedUpdate(dt); r.harm.fixedUpdate(dt); }; r.p.postPhysics = (dt) => { post(dt); r.w.postPhysics(dt); }; r.p.update = (a, b, c) => { up(a, b, c); r.w.update(a, b, c); };
  r.run = (s, each) => { for (let i = 0; i < Math.round(s / DT); i++) { r.step(); if (each?.()) return true; } return false; }; r.put = (v, x, z, sp, h = 0) => r.v.place(v, { x, y: 0, z }, h, sp, true);
  r.put(r.me, 0, 300, speed); r.cruise(r.me, speed); r.run(0.1); r.log.length = 0; return r;
}
