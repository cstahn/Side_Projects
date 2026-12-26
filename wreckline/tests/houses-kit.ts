/** A flat piece of ground with real cars, real physics, props and houses. For the houses tests. */
import { DT, drive, lab, type Lab } from '../tools/telemetry/harness';
import { Props } from '../src/world/props';
import { Houses, type House } from '../src/world/houses';
import type { HouseKind } from '../src/world/houses-kinds';
import type { EventMap } from '../src/core/types';

export interface Yard extends Lab { props: Props; houses: Houses; said: { k: keyof EventMap; e: any; t: number }[]; fx: string[]; run(s: number, each?: () => boolean | void): void }
export async function yard(o: { car?: string; mode?: string } = {}): Promise<Yard> {
  const L = (await lab({ car: o.car })) as Yard, g = L.g as any; L.fx = []; L.said = []; const say = (k: string) => (): void => { L.fx.push(k); };
  Object.assign(g, { playing: true, modes: { view: { mode: o.mode ?? 'roam' } }, fx: { burst: (k: string) => L.fx.push(k), shake() {}, slowmo: say('slowmo'), impactFrame() {} }, audio: { play() {} }, haptics: { pulse() {} }, sky: { w: { storm: 0, wind: 0 } }, traffic: { panic() {} } }); g.world.lanes = [];
  L.props = g.props = new Props(L.g); L.houses = g.houses = new Houses(L.g); for (const k of ['houseHit', 'houseDown', 'smash', 'wreck', 'explosion'] as const) L.ev.on(k, (e: any) => { L.said.push({ k, e, t: g.time.now }); if (k === 'explosion') L.houses.strike(e.pos, { x: 0, y: 0, z: 0 }, e.radius, e.power, e.instigator, 'blast'); });
  L.run = (s, each) => { for (let i = 0; i < Math.round(s / DT); i++) { L.vs.fixedUpdate!(DT); L.props.fixedUpdate(DT); L.houses.fixedUpdate(DT); L.p.step(DT); L.vs.postPhysics!(DT); L.props.postPhysics(DT); (g.time as any).now += DT; g.time.real += DT; if (each?.() === true) return; } };
  return L;
}
/** Stands at the origin with its front to -Z. */
export const build = (L: Yard, kind: HouseKind, x = 0, z = 0, h = 0): House => { const H = L.houses.place({ kind, x, z, h, y: 0 }); L.p.step(DT); return L.houses.open(H); };
/** Straight at it with so many m/s, from the front (-Z) or whatever side `from` says (heading of the car), through the point (px, pz). Gives the speed before and after and how far it got. */
export function ram(L: Yard, H: House, speed: number, o: { from?: number; px?: number; pz?: number; gas?: boolean; s?: number } = {}) {
  const h = o.from ?? Math.PI, fx = -Math.sin(h), fz = -Math.cos(h), v = L.car, back = 24, x = (o.px ?? 1.7) - fx * back, z = (o.pz ?? 0) - fz * back; L.vs.place(v, { x, y: 0, z }, h, speed, true); let least = speed; const n = L.said.length;
  L.run(o.s ?? Math.min(6, (back * 2 + 4) / speed + 1), () => { drive(v, { throttle: o.gas === undefined ? .35 : o.gas ? 1 : 0 }); least = Math.min(least, v.speed); return (v.pos.x - x) * fx + (v.pos.z - z) * fz > back * 2; }); void H;
  return { keep: least / speed, through: (v.pos.x - x) * fx + (v.pos.z - z) * fz > back + 6, wrecked: v.wrecked, y: v.pos.y, said: L.said.slice(n) };
}
