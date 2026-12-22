/**
 * Test page for the power-ups (powerups-dev.html). Not part of the game build. It runs the REAL game with this module plugged in.
 *   Keys 1..0 = hand yourself one of the ten and use it. T = same, but a rival uses it on you.
 *   __stage(id, opts)  sets a scene: your car rolling, rivals and pods around it, the item in your pocket. __wl.step() moves time.
 */
import { WreckGame } from '../game';
import { installDebug } from '../debug/api';
import type { Vehicle } from '../core/types';
import '../style.css';
import { IDS, type PowerId } from './defs';
import { createPowerups, type Powerups } from './powerups';

const w = window as any; w.__ready = false;
const g = new WreckGame();
g.init(document.getElementById('view') as HTMLCanvasElement, () => {}).then(() => {
  const G = g as any, old = G.powerups; let p: Powerups;
  if (old?.pickups) p = old; else { p = createPowerups(g); const i = G.systems.indexOf(old); G.systems[i] = p; G.powerups = p; } // the lead may have wired it in already
  installDebug(g); w.__p = p; g.start(); g.startRun('roam', 'free'); let foe: Vehicle | null = null;
  const at = (v: Vehicle, dist: number, side: number) => { const x = v.pos.x + v.fwd.x * dist + v.right.x * side, z = v.pos.z + v.fwd.z * dist + v.right.z * side; return { x, y: g.world.groundY(x, z) + 0.1, z }; };
  /** While the car pack is still growing. */ const have = (d: string, hero: boolean) => (g.assets.has(d) ? d : hero ? 'rivet' : ['sedan', 'taxi', 'van', 'hatch', 'bus'].find((q) => g.assets.has(q)) ?? 'rivet');
  const head = (v: Vehicle) => Math.atan2(-v.fwd.x, -v.fwd.z);
  /** Extra cars drive straight on by themselves. */ const cruise = new Map<Vehicle, number>();
  G.systems.unshift({ id: 'devcruise', fixedUpdate() { for (const [v, s] of cruise) { if (g.vehicles.byId(v.id) !== v || v.wrecked) { cruise.delete(v); continue; } v.input.throttle = v.fwdSpeed < s ? 1 : 0; v.input.brake = 0; const n = g.world.nearestLane(v.pos, 20); if (n) { const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; g.world.laneAt(n.lane, n.s, o); const sg = Math.sign(o.dir.x * v.fwd.x + o.dir.z * v.fwd.z) || 1, e = (o.dir.x * v.right.x + o.dir.z * v.right.z) * sg; v.input.steer = Math.max(-1, Math.min(1, e * 2)); } } } });
  w.__cruise = cruise;
  w.__stage = (id: PowerId, o: { x?: number; z?: number; h?: number; speed?: number; pods?: [string, number, number, number?][]; rivals?: [string, number, number, number?][]; by?: 'rival'; live?: boolean; wait?: number } = {}) => {
    g.manual = true; g.startRun('roam', 'free'); g.traffic.density = o.live ? 1 : 0; if (!o.live) { (g.traffic as any).setEnabled(false); } else (g.traffic as any).setEnabled(true); const s = g.world.spawn('start'), P = g.vehicles.player; cruise.clear(); p.pickups.enabled = false;
    const x = o.x ?? s.pos.x, z = o.z ?? s.pos.z; g.vehicles.place(P, { x, y: g.world.groundY(x, z) + 0.1, z }, o.h ?? s.heading, o.speed ?? 0, true); g.camera.cut(); P.boost = 1; const all: Vehicle[] = []; let k = 2;
    for (const [def, d, side, sp] of o.pods ?? []) { const v = g.vehicles.spawn(have(def, false), 'traffic', at(P, d, side), head(P), { speed: sp ?? 0, paint: [0xc9ced8, 0x2a3a8c, 0x8c1226, 0xd9b13b, 0x3f8fd2][all.length % 5] }); all.push(v); if (sp) cruise.set(v, sp); }
    for (const [def, d, side, sp] of o.rivals ?? []) { const v = g.vehicles.spawn(have(def, true), 'rival', at(P, d, side), head(P), { id: k++, speed: sp ?? 0, paint: 0xff2e9a, glow: 0xff2e9a }); all.push(v); foe = foe && g.vehicles.byId(foe.id) === foe ? foe : v; if (k === 3) foe = v; if (sp) cruise.set(v, sp); }
    if (o.speed) cruise.set(P, o.speed); w.__wl.step(2 + (o.wait ?? 0), 'none'); const who = o.by === 'rival' && foe ? foe : P; p.give(who, id); return p.use(who);
  };
  addEventListener('keydown', (e) => { const n = '1234567890'.indexOf(e.key); if (n >= 0) { p.give(g.vehicles.player, IDS[n]); p.use(g.vehicles.player); } });
  w.__ready = true;
}).catch((e) => { console.error(e); w.__ready = true; throw e; });
