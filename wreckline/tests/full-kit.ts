/** The mode tests' game (modes-kit.ts) with everything that shoots: harm, the launchers, the power-ups and houses that fall. Still no picture. `shots` = everything of somebody else's that hit the player, and how long before it the screen had said so. */
import * as THREE from 'three';
import type { V3, Vehicle } from '../src/core/types';
import { PLAYER } from '../src/core/types';
import { nameOf } from '../src/powerups/kit';
import { createPowerups } from '../src/powerups/powerups';
import { Weapons } from '../src/weapons/weapons';
import { Harm } from '../src/world/harm';
import { rig, type Rig } from './modes-kit';

export interface Hit { t: number; what: string; from: string; /** Seconds since the warning about it came up, -1 = there was none. */ warned: number }
export interface Full extends Rig { w: Weapons; harm: Harm; shots: Hit[]; /** Seconds of the run in which the player was warned. */ said: number; renew(seed: number): void }
let one: Full | null = null;
export async function full(seed = 5): Promise<Full> {
  if (one) return one; const r = (await rig(seed, true)) as Full, g = r.g, G = g as any, scene = new THREE.Scene(), cam = G.gfx.camera, noop = (): void => {};
  G.gfx = { post: { fade: 0, wreck: 0 }, camera: cam, scene, renderer: {}, quality: 'high', pipe: {}, material: () => new THREE.MeshBasicMaterial(), castShadow: noop, reflect: noop, light: () => ({ pos: { x: 0, y: 0, z: 0 }, intensity: 1, radius: 1, kill: noop }) }; G.assets ??= { has: () => false, add() {}, names: () => [] }; G.settings.v.rivalsShoot = true; G.sky.night = 1; G.camera.kick ??= noop;
  const sea = G.world.horizon?.under; if (sea) sea.build = noop; const harm = new Harm(g), W = new Weapons(g), P = createPowerups(g) as any; G.harm = harm; G.weapons = W; G.powerups = P; const V = G.vehicles, S = G.score, fix = V.fixedUpdate.bind(V), post = V.postPhysics.bind(V), sf = S.fixedUpdate.bind(S), vr = V.reset?.bind(V), shots: Hit[] = [];
  let since = { rocket: -1, power: -1 }; const now = (): number => g.time.now, note = (what: string, by: number, from: 'rocket' | 'power'): void => { shots.push({ t: now(), what, from: nameOf(g, by), warned: since[from] < 0 ? -1 : now() - since[from] }); };
  V.fixedUpdate = (dt: number) => { P.fixedUpdate(dt); W.fixedUpdate(dt); fix(dt); const rocket = !!W.foes.warning, power = !!P.threat(V.player); if (rocket || power) r.said += dt; if (rocket && since.rocket < 0) since.rocket = now(); if (power && since.power < 0) since.power = now(); if (!rocket) since.rocket = -1; if (!power) since.power = -1; };
  V.postPhysics = (dt: number) => { P.postPhysics(dt); W.postPhysics(dt); post(dt); }; S.fixedUpdate = (dt: number) => { harm.fixedUpdate(dt); sf(dt); }; V.reset = () => { vr?.(); P.reset?.(); W.reset(); harm.reset(); since = { rocket: -1, power: -1 }; };
  const hit = W.rockets.onHit; W.rockets.onHit = (s, v: Vehicle) => { if (v.kind === 'player') note('rocket', s.by, 'rocket'); hit(s, v); }; const blow = P.blow.bind(P); P.blow = (by: number, dv: number): boolean => { const ok = blow(by, dv); if (ok && dv > 2 && by !== PLAYER && now() - shots.reduce((t, q) => (q.what !== 'rocket' ? q.t : t), -9) > 1) note(P.busy ? P.busy.id : 'something', by, 'power'); return ok; };
  const old = r.renew.bind(r); return (one = Object.assign(r, { w: W, harm, shots, said: 0, renew: (sd: number) => { old(sd); shots.length = 0; r.said = 0; G.settings.v.rivalsShoot = true; } }));
}
export type { V3 };
