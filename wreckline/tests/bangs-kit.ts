/** A flat street with real physics, real cars, real props and the real harm.ts; no drawing, no sound. The player's car stands for the camera. */
import fs from 'node:fs';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { Layer, type Game } from '../src/core/contracts';
import type { EventMap, Vehicle } from '../src/core/types';
import { v3 } from '../src/core/math';
import { initRapier, Physics } from '../src/physics/physics';
import { Assets } from '../src/render/assets';
import { createVehicles, type Vehicles } from '../src/vehicle/vehicles';
import type { Car } from '../src/vehicle/sim';
import { Props } from '../src/world/props';
import '../src/world/propdefs-street';
import '../src/world/propdefs-more';
import { Harm } from '../src/world/harm';

const packs: ArrayBuffer[] = [];
const pack = (f: string): ArrayBuffer => { const b = fs.readFileSync('public/assets/' + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
export interface Kit { g: Game; events: Events; physics: Physics; vs: Vehicles; props: Props; harm: Harm; me: Car; view: any; fx: string[]; booms: (EventMap['explosion'] & { t: number })[]; said: number[]; lamps: number[]; car(id: string, x: number, z: number, h?: number, speed?: number, kind?: Vehicle['kind']): Car; run(s: number, each?: () => void): void }
export async function kit(seed = 7, car = 'rivet'): Promise<Kit> {
  await initRapier(); if (!packs.length) for (const f of ['props.bin', 'map_street.bin', 'map_more.bin']) packs.push(pack(f)); const assets = new Assets(); for (const p of packs) assets.addPack(p);
  const events = new Events(), physics = new Physics(events), rng = new Rng(seed), time = { now: 0, real: 0, scale: 1, frame: 0 }, R = physics.R, fx: string[] = [], lamps: number[] = [], view: any = { mode: 'roam', phase: 'play' };
  const floor = physics.world.createCollider(R.ColliderDesc.cuboid(900, 1, 900).setTranslation(0, -1, 0).setCollisionGroups(physics.groups(Layer.WORLD, 0xffff)).setFriction(0.8)); physics.tag(floor, { kind: 'world', surface: 'asphalt' });
  const g = { events, physics, rng, time, assets, playing: true, settings: { v: { steerHelp: false } }, save: { d: { car, upgrades: {} } }, sky: { w: { wet: 0, storm: 0 } }, modes: { view }, audio: { play: (n: string) => fx.push('snd ' + n) }, fx: { burst: (k: string) => fx.push(k), shake() {}, slowmo() {}, impactFrame() {} }, world: { groundY: () => 0, lanes: [], nearestLane: () => null, resetPoint: (p: any, h = 0) => ({ pos: { ...p, y: 0 }, heading: h }) } } as unknown as Game, G = g as any;
  const vs = createVehicles(g); G.vehicles = vs; vs.autoReset = false; const props = new Props(g); G.props = props; const harm = new Harm(g); G.harm = harm; G.gfx = { lampsOff: (i: number) => lamps.push(i) }; const booms: Kit['booms'] = [], said: number[] = []; events.on('explosion', (e) => booms.push({ ...e, t: time.now })); events.on('chainBang', (e) => said.push(e.n)); vs.place(vs.player, v3(0, 0, 0), 0, 0, true);
  const run = (s: number, each?: () => void): void => { for (let i = 0; i < Math.round(s * 60); i++) { vs.fixedUpdate!(1 / 60); props.fixedUpdate(1 / 60); harm.fixedUpdate(1 / 60); physics.step(1 / 60); vs.postPhysics!(1 / 60); props.postPhysics(1 / 60); time.now += 1 / 60; each?.(); } };
  return { g, events, physics, vs, props, harm, get me() { return vs.player as Car; }, view, fx, booms, said, lamps, run, car: (id, x, z, h = 0, speed = 0, kind = 'traffic') => vs.spawn(id, kind, v3(x, 0, z), h, { speed }) as Car };
}
