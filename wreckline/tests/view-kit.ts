/**
 * WHAT THE PLAYER SEES OF IT. The whole city of modes-kit.ts with the real camera behind the car, the real harm.ts, the houses and the weapons; robots drive.
 * A bang counts as seen when it goes off in the picture (inside the frame of a phone that lies across), in front of the lens and nearer than 90 m. "Near" = nearer than 90 m to the player, wherever.
 */
import * as THREE from 'three';
import type { EventMap, V3 } from '../src/core/types';
import { Layer } from '../src/core/contracts';
import { CameraRig } from '../src/render/camera';
import { Harm } from '../src/world/harm';
import { Weapons } from '../src/weapons/weapons';
import type { BotStyle } from '../src/debug/bot';
import { rig, type Rig } from './modes-kit';

export const NEAR = 90;
export interface Bang { t: number; kind: string; r: number; by: number; chain: number; /** Metres from the player, ahead (+) and to the right (+). */ far: number; on: number; side: number; sp: number; /** Metres from the lens, place in the picture (-1..1). */ d: number; x: number; y: number; seen: boolean; /** Still in the picture a quarter of a second later. */ stays: boolean; /** No wall of the city before it. */ free: boolean; /** Share of the height of the picture its fire fills. */ size: number }
export interface Fell { name: string; kind: string; size: string; by: number; far: number; seen: boolean; /** How often it was in the picture while it came down, 0..1. */ watched: number; pos: V3; t: number }
export interface Watch { r: Rig; harm: Harm; cam: CameraRig; lens: THREE.PerspectiveCamera; bangs: Bang[]; fell: Fell[]; wrecks: (EventMap['wreck'] & { on: number; side: number; t: number; sp: number })[]; hits: Map<number, { name: string; n: number; t: number; left: number; down: boolean }>; run(mode: string, id: string, style: BotStyle, seed: number, secs: number): Take; frame(): void; look(p: V3, r: number): { d: number; x: number; y: number; ahead: number; in: boolean; free: boolean } }
export interface Take { min: number; near: number; seen: number; stays: number; free: number; own: number; ownSeen: number; cars: number; carsSeen: number; houses: number; housesSeen: number; total: number; mph: number }

const P = new THREE.Vector3(), O = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 };
let one: Watch | null = null;
export async function watch(seed = 5): Promise<Watch> {
  if (one) return one; const r = await rig(seed, true), g = r.g, G = g as any, lens = new THREE.PerspectiveCamera(50, 844 / 390, 0.15, 2700), scene = new THREE.Scene(); void scene;
  G.gfx = { post: { fade: 0, wreck: 0 }, camera: lens, pipe: {} }; G.settings.v.shake = 0; G.settings.v.rivalsShoot = true; G.sky.night = 1; G.assets ??= { has: () => false, add() {}, names: () => [] }; const cam = new CameraRig(g); G.camera = cam; G.fx.slowmo = (s: number, t: number, e?: number) => r.warp.request(s, t, e);
  const sea = (g.world as any).horizon?.under; if (sea) sea.build = () => {}; /* nobody draws the sea bed */ const harm = new Harm(g), W = new Weapons(g); G.harm = harm; G.weapons = W; const V = g.vehicles as any, S = g.score as any, fix = V.fixedUpdate.bind(V), post = V.postPhysics.bind(V), sf = S.fixedUpdate.bind(S), vr = V.reset?.bind(V);
  V.fixedUpdate = (dt: number) => { if (r.input.pressed('powerup')) W.fire(g.vehicles.player); /* powerups.ts reads FIRE in the game */ W.fixedUpdate(dt); fix(dt); }; V.postPhysics = (dt: number) => { W.postPhysics(dt); post(dt); }; S.fixedUpdate = (dt: number) => { harm.fixedUpdate(dt); sf(dt); }; V.reset = () => { vr?.(); W.reset(); harm.reset(); cam.reset(); };
  const late: { b: Bang; p: V3; t: number }[] = [], down: { f: Fell; t: number; n: number; m: number }[] = [];
  const w: Watch = {
    r, harm, cam, lens, bangs: [], fell: [], wrecks: [], hits: new Map(),
    look(p, rad) {
      lens.updateMatrixWorld(true); P.set(p.x, p.y + Math.min(2, rad * 0.25), p.z).applyMatrix4(lens.matrixWorldInverse); const d = P.length(), ahead = -P.z; P.applyMatrix4(lens.projectionMatrix); const q = { d, x: P.x, y: P.y, ahead, in: ahead > 1 && Math.abs(P.x) < 1 && Math.abs(P.y) < 1, free: false }; if (!q.in) return q;
      const c = lens.position, e = lens.matrixWorld.elements; for (const [a, h] of [[0, 1.5], [0, rad * 0.6], [-rad * 0.5, 2], [rad * 0.5, 2]]) { D.x = p.x + e[0] * a - c.x; D.y = p.y + h - c.y; D.z = p.z + e[2] * a - c.z; const l = Math.hypot(D.x, D.y, D.z); D.x /= l; D.y /= l; D.z /= l; O.x = c.x; O.y = c.y; O.z = c.z; if (!g.physics.ray(O, D, Math.max(0.1, l - 1.5), Layer.WORLD)) { q.free = true; break; } } return q;
    },
    frame() {
      r.frame(1); cam.update(g.time.scale / 60, 1 / 60, 1); const t = g.time.now; while (late.length && late[0].t <= t) { const q = late.shift()!, k = w.look(q.p, q.b.r); q.b.stays = q.b.seen && k.in; } for (let i = down.length - 1; i >= 0; i--) { const q = down[i]; q.n++; if (t - q.t > 0.3 && w.look(q.f.pos, 6).in) q.m++; q.f.watched = q.m / Math.max(1, q.n); if (t - q.t > 1.6) down.splice(i, 1); }
    },
    run(mode, id, style, sd, secs) {
      w.bangs.length = w.fell.length = w.wrecks.length = late.length = down.length = 0; w.hits.clear(); (r as unknown as { renew(n: number): void }).renew(sd); G.settings.v.rivalsShoot = true; r.start(mode as never, id); r.bot(style, sd); cam.cut(); let n = 0, play = 0, m = 0; while (n++ < secs * 60 && g.playing) { w.frame(); if (g.modes.view.phase === 'play') { play++; m += g.vehicles.player.speed; } } const score = g.score as any; score.bank(true);
      const B = w.bangs.filter((b) => b.far < NEAR), own = B.filter((b) => b.kind !== 'rocket' && b.kind !== 'finale'), cars = B.filter((b) => b.kind === 'car' || b.kind === 'tanker'), c = (L: Bang[]) => L.filter((b) => b.seen).length; return { min: play / 3600, near: B.length, seen: c(B), stays: B.filter((b) => b.stays).length, free: B.filter((b) => b.seen && b.free).length, own: own.length, ownSeen: c(own), cars: cars.length, carsSeen: c(cars), houses: w.fell.length, housesSeen: w.fell.filter((f) => f.watched > 0.4).length, total: score.total, mph: (m / play) * 2.237 };
    },
  };
  const rel = (p: V3) => { const v = g.vehicles.player, x = p.x - v.pos.x, z = p.z - v.pos.z; return { far: Math.hypot(x, z), on: x * v.fwd.x + z * v.fwd.z, side: x * v.right.x + z * v.right.z, sp: v.speed }; };
  g.events.on('explosion', (e) => { const q = w.look(e.pos, e.radius), b: Bang = { t: g.time.now, kind: e.kind ?? '-', r: e.radius, by: e.instigator, chain: e.chain ?? 0, ...rel(e.pos), d: q.d, x: q.x, y: q.y, seen: q.in && q.d < NEAR, stays: false, free: q.free, size: (e.radius * 0.8) / (Math.max(1, q.d) * Math.tan((lens.fov * Math.PI) / 360)) }; w.bangs.push(b); late.push({ b, p: { ...e.pos }, t: g.time.now + 0.25 }); });
  g.events.on('wreck', (e) => { if (e.victim !== g.vehicles.player) w.wrecks.push({ ...e, ...rel(e.victim.pos), t: g.time.now }); });
  g.events.on('houseHit', (e) => { const h = w.hits.get(e.id); if (h) { h.n++; h.left = e.left; h.t = g.time.now; } else w.hits.set(e.id, { name: e.name, n: 1, t: g.time.now, left: e.left, down: false }); });
  g.events.on('houseDown', (e) => { const f: Fell = { name: e.name, kind: e.kind, size: e.size, by: e.by, far: rel(e.pos).far, seen: w.look(e.pos, 6).in, watched: 0, pos: { ...e.pos }, t: g.time.now }; w.fell.push(f); down.push({ f, t: g.time.now, n: 0, m: 0 }); const h = w.hits.get(e.id); if (h) h.down = true; });
  return (one = w);
}
export const sum = (L: Take[]): Take => L.reduce((a, b) => { for (const k in a) (a as any)[k] += (b as any)[k]; return a; }, { min: 0, near: 0, seen: 0, stays: 0, free: 0, own: 0, ownSeen: 0, cars: 0, carsSeen: 0, houses: 0, housesSeen: 0, total: 0, mph: 0 });
export const say = (n: string, T: Take, k = 1): string => { const m = (x: number) => (x / T.min).toFixed(1), p = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(0)} %`; return `${n.padEnd(22)} near ${m(T.near)} a minute, seen ${m(T.seen)} (${p(T.seen, T.near)}), still there after 0.25 s ${m(T.stays)}, nothing before it ${m(T.free)}; without shots ${m(T.ownSeen)} of ${m(T.own)} (${p(T.ownSeen, T.own)}); cars ${T.carsSeen} of ${T.cars}; houses watched ${T.housesSeen} of ${T.houses}; ${Math.round(T.total / k)} points, ${(T.mph / k).toFixed(0)} mph`; };
