/**
 * HARM: one door for everything that does harm at a place (contract in core/contracts.ts).
 *   blast()   now: cars, props, glass, houses, set pieces, and everybody hears of it ('explosion')
 *   hit()     something solid meets one point: whatever stands there gets it
 *   later()   in its turn: the conductor (chain.ts) lets one after the other go off
 * It also owns what goes up by itself (vehicle/cookoff.ts), what the things of the street do (propboom.ts), the flames of whatever waits, and the amber lamp on everything that goes boom.
 *
 * Whoever drives keeps the wheel: a blast nudges them (physics.ts) and singes them (vehicles.ts), it never wrecks them. For the player in every mode, for rivals in races. Crash Mode keeps its old rules, its own fire and its own beat.
 */
import * as THREE from 'three';
import type { Bang, BlastMore, Game, IHarm } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { clamp } from '../core/math';
import type { Physics } from '../physics/physics';
import { Cookoff, isBottles, isTanker } from '../vehicle/cookoff';
import { CHAIN, Conductor, sizeOf, type Host, type Slot } from './chain';
import { TOOLS } from '../score/tuning';
import { PropBoom } from './propboom';
import type { ShopGlass } from './shopglass';

/** Metres before the finish of a race within which a fuse only makes a picture. */ const CALM_END = 150;
const O: V3 = { x: 0, y: 0, z: 0 }, D: V3 = { x: 0, y: 0, z: 0 }, NONE: V3 = { x: 0, y: 0, z: 0 };

export class Harm implements IHarm, Host {
  readonly id = 'harm'; readonly chain = new Conductor(this); readonly cook: Cookoff; readonly things: PropBoom;
  /** Set while a blast of our own is under way: it is counted already. */ private own = false; private houses = 0; /** Number in its chain of the bang that goes off in this moment, 0 = none, or too far away to count. The score asks. */ nth = 0; private flame = 0; private turn = 0; private near: Slot[] = [];
  constructor(private g: Game) {
    this.cook = new Cookoff(g, this.chain); this.things = new PropBoom(g, this.chain, this.cook);
    if (g.gfx?.scene) for (const [n, is] of [['sign_tanker', isTanker], ['sign_lorry', isBottles]] as const) if (g.assets.has(n)) { const mesh = new THREE.Mesh(g.assets.mesh(n).geometry, g.gfx.material('prop', { see: true })); mesh.name = n; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.frustumCulled = true; g.gfx.scene.add(mesh); this.plates.push({ mesh, is }); }
    g.events.on('explosion', (e) => { // also those of set pieces, power-ups and Crash Mode, which do not come through this door
      if (!this.own) this.count(e.pos, e.instigator); this.things.inBlast = false; if (g.houses?.strike?.(e.pos, NONE, e.radius, e.power, e.instigator, 'blast')) this.houses++;
    });
  }
  get waiting(): number { return this.chain.waiting; }
  /** What does harm in this very moment (HarmKind, '' = nothing of ours): a wreck, a broken wall or a fallen house hears it while its event runs. The score pays weapons less than bumpers. */ tool = '';
  /** What goes off now goes back to a shot, directly or through what the shot has lit. In a race such a bang closes no course (setpieces.ts). */ get shot(): boolean { return this.deep || TOOLS.has(this.tool); } private deep = false;
  private get crash(): boolean { return this.g.modes?.view?.mode === 'pileup'; }

  // ---------------------------------------------------------------- the host of the conductor
  eye(): V3 { return this.g.gfx?.camera?.position ?? this.g.vehicles.player.pos; }
  beat(): number { return this.crash ? 0 : CHAIN.beat; }
  /** Before the lens, and inside the frame of a picture as wide as this one. */
  sees(p: V3): boolean { const c = this.g.gfx?.camera; if (!c?.fov) return true; const e = c.matrixWorld.elements, x = p.x - c.position.x, y = p.y - c.position.y, z = p.z - c.position.z, on = -(x * e[8] + y * e[9] + z * e[10]); return on > 2 && Math.abs(x * e[0] + y * e[1] + z * e[2]) < on * Math.tan((c.fov * Math.PI) / 360) * (c.aspect || 1.8); }
  /** Between the bumper and twelve metres further on, as wide as the car will be: whoever is about to drive into it. What they are hitting this very moment is their own doing. */
  ahead(p: V3): boolean {
    const v = this.g.vehicles?.player; if (!v || v.wrecked || v.speed < 4) return false; const x = p.x - v.pos.x, z = p.z - v.pos.z, l = Math.hypot(v.vel.x, v.vel.z) || 1, on = (x * v.vel.x + z * v.vel.z) / l, side = Math.abs(x * v.vel.z - z * v.vel.x) / l; return on > v.def.half.z + 1 && on < 12 && side < 6 && Math.abs(p.y - v.pos.y) < 5;
  }
  fire(b: Slot): void {
    b.then?.(); let power = b.power; const m = this.g.modes?.view, F = m?.mode === 'race' ? m.race?.checkpoints?.at(-1)?.pos : null; if (F && (b.kind === 'car' || b.kind === 'prop' || b.kind === 'tanker') && Math.hypot(F.x - b.pos.x, F.z - b.pos.z) < CALM_END) power = Math.min(power, 1.4); // the last metres of a race are decided by driving
    this.blast(b.pos, b.radius, power, b.by, b);
  }
  /** Counts the chain; from the third one on everybody hears of it. */
  private count(p: V3, by: ActorId): number { const n = this.chain.heard(p); this.nth = n; if (n >= CHAIN.say && !this.crash && this.g.playing) this.g.events.emit('chainBang', { n, pos: { x: p.x, y: p.y, z: p.z }, by }); return n; }

  // ---------------------------------------------------------------- the door
  blast(pos: V3, radius: number, power: number, by: ActorId, more?: BlastMore): { cars: number; props: number; houses: number } {
    const g = this.g, P = g.props as unknown as { smashed?: number; boom?: unknown }, was = P?.smashed ?? 0, lit = this.things.burning.size, h = this.houses, n = more?.kind === 'rocket' || more?.kind === 'finale' ? this.chain.hold(pos) : this.chain.heard(pos) /* a shot is no link of a chain: what it sets off is the first */; this.nth = n; let cars = 0; for (const v of g.vehicles?.list ?? []) if (v !== more?.spare && Math.hypot(v.pos.x - pos.x, v.pos.y - pos.y, v.pos.z - pos.z) < radius) cars++;
    const tool = this.tool, deep = this.deep; this.tool = more?.kind ?? ''; this.deep = !!more?.shot; this.own = this.things.inBlast = true; g.physics.explode(pos, radius, power, by, { ...more, size: more?.size ?? sizeOf(radius), chain: more?.chain ?? (n || undefined) }); this.own = this.things.inBlast = false; this.tool = tool; this.deep = deep;
    if (n >= CHAIN.say && !this.crash && g.playing) g.events.emit('chainBang', { n, pos: { x: pos.x, y: pos.y, z: pos.z }, by }); return { cars, props: (P?.smashed ?? 0) - was + Math.max(0, this.things.burning.size - lit), houses: this.houses - h };
  }
  hit(pos: V3, dir: V3, power: number, by: ActorId, more?: BlastMore): 'car' | 'prop' | 'house' | 'wall' | 'none' { const was = this.tool; this.tool = more?.kind ?? ''; const what = this.meet(pos, dir, power, by, more); this.tool = was; return what; }
  private meet(pos: V3, dir: V3, power: number, by: ActorId, more?: BlastMore): 'car' | 'prop' | 'house' | 'wall' | 'none' {
    const g = this.g, l = Math.hypot(dir.x, dir.y, dir.z) || 1; D.x = dir.x / l; D.y = dir.y / l; D.z = dir.z / l; O.x = pos.x - D.x * 1.2; O.y = pos.y - D.y * 1.2; O.z = pos.z - D.z * 1.2; const r = g.physics.ray(O, D, 2.8, Layer.WORLD | Layer.VEHICLE | Layer.PROP | Layer.SETPIECE, more?.spare?.body), k = r?.ref;
    if (k?.kind === 'vehicle') { this.car(k.vehicle, r!.point, D, power, by, more); return 'car'; }
    if (g.houses?.strike?.(pos, D, 1.2, power, by, 'shot')) return 'house';
    if (k?.kind === 'prop') { const s = clamp(power, 4, 24); g.props.smash(k.index, { x: D.x * s, y: 2, z: D.z * s }, power / 16, by); return 'prop'; }
    if (!r) for (const v of g.vehicles?.list ?? []) if (v !== more?.spare && Math.hypot(v.pos.x - pos.x, v.pos.y + 0.6 - pos.y, v.pos.z - pos.z) < v.def.half.z + 0.6) { this.car(v, pos, D, power, by, more); return 'car'; } // it went through between two steps
    const wall = k?.kind === 'world' && power >= 5 ? { x: r!.point.x, y: r!.point.y, z: r!.point.z } : null, some = g.props?.smashInRadius?.(pos, 1.6, power, by) ?? 0; if (wall) (g.world as unknown as { glass?: ShopGlass } | undefined)?.glass?.hole(wall, D, power >= 12 ? 1 : 0, power, { x: D.x * power, y: 2, z: D.z * power }, by); return k ? 'wall' : some ? 'prop' : 'none'; // a shop window breaks and the wall behind it stands; the wall of a house gets a hole (shopglass.ts)
  }
  /** One car takes a blow at one point. Traffic is written off from its usual limit on and leaves the lane; who drives is singed and shoved, no more than by a blast. */
  private car(v: Vehicle, at: V3, d: V3, power: number, by: ActorId, more?: BlastMore): void {
    const V = this.g.vehicles, soft = (this.g.physics as Physics).spares?.(v) ?? false, m = v.def.handling.mass * v.mods.mass, a = more?.away ?? d, q = Math.hypot(a.x, a.z) || 1, lim = v.kind === 'traffic' ? 6 * v.def.handling.armour : 17 * Math.sqrt(v.def.handling.armour); if (by && by !== v.id) V.credit(v, by);
    V.damage(v, at, d, clamp(power / 7, 0, soft ? 0.9 : 2.5)); if (soft) { const s = Math.min(3, power * 0.25) * m; V.kick(v, { x: (a.x / q) * s, y: 0, z: (a.z / q) * s }); return; } if (power > lim && !v.wrecked) V.wreck(v, by, more?.kind ? 'weapon' : 'blast', power / 9);
    const light = clamp(1500 / m, 0.15, 1.2), s = power * 0.7 * light * m; V.kick(v, { x: (a.x / q) * s, y: power * 0.6 * light * m, z: (a.z / q) * s });
  }
  later(b: Bang): void { this.chain.add(b); }

  // ---------------------------------------------------------------- time
  fixedUpdate(dt: number): void {
    const m = this.g.modes?.view?.mode; (this.g.physics as Physics).gentle = m === 'pileup' ? 0 : m === 'race' ? 2 : 1;
    this.cook.step(dt); this.things.step(dt); this.chain.step(dt); this.cook.after(); this.show(dt);
  }
  /** Whatever waits burns, so that nothing goes off without a word: the nearest six, in turn. The wrecks do that themselves (cookoff.ts). */
  private show(dt: number): void {
    if ((this.flame -= dt) > 0) return; this.flame = 0.05; const B = this.things.burning, N = this.near; N.length = 0; if (!B.size) return; const e = this.eye(); for (const s of B.values()) if (s.on && Math.hypot(s.pos.x - e.x, s.pos.z - e.z) < 90) N.push(s); if (!N.length) return;
    N.sort((a, b) => Math.hypot(a.pos.x - e.x, a.pos.z - e.z) - Math.hypot(b.pos.x - e.x, b.pos.z - e.z)); const s = N[this.turn++ % Math.min(6, N.length)]; this.g.fx?.burst('fire', { x: s.pos.x, y: s.pos.y + 0.2, z: s.pos.z }, { power: 0.6 + Math.min(1, s.age), count: 2, size: 0.8 });
  }
  /** The amber lamp, once a second, on whatever goes boom: drums, pumps, tankers, the lorry with the bottles. Only at night, only a glow, no light. */
  update(_dt = 0, _real = 0, alpha = 1): void {
    this.cook.update(); this.boards(alpha); const g = this.g, G = g.gfx?.glow, night = g.sky?.night ?? 0; if (!G || night < 0.25) return; const t = g.time.now % 1, k = night * (t < 0.42 ? 1 - Math.abs(t / 0.21 - 1) * 0.45 : 0); if (k <= 0) return; const e = this.eye();
    for (const s of this.things.list()) { const x = s.x - e.x, z = s.z - e.z; if (x * x + z * z < 6400 && g.props && (g.props as unknown as { isStanding(i: number): boolean }).isStanding(s.i)) G.halo(s.x, s.y + g.props.defs[s.id].half.y * 2 + 0.08, s.z, 0xffa01e, 0.42, 0.75 * k); }
    for (const v of g.vehicles.list) if ((isTanker(v) || isBottles(v)) && !v.wrecked) { const h = v.def.half; for (const f of [-0.75, 0.96]) G.halo(v.pos.x + v.up.x * (h.y * 2 + 0.55) + v.fwd.x * h.z * -f, v.pos.y + v.up.y * (h.y * 2 + 0.55) + v.fwd.y * h.z * -f, v.pos.z + v.up.z * (h.y * 2 + 0.55) + v.fwd.z * h.z * -f, 0xffa01e, 0.8, k); }
  }
  /** The orange diamond on the nearest tanker and the nearest lorry with bottles, as long as they are whole: one plain mesh each, in the material of the props. */
  private plates: { mesh: THREE.Mesh; is: (v: Vehicle) => boolean }[] = [];
  private boards(alpha: number): void {
    const g = this.g, e = this.eye(), view = (g as unknown as { view?: { pose(v: Vehicle, a: number, p: THREE.Vector3, q: THREE.Quaternion): void } }).view; for (const p of this.plates) { let best: Vehicle | null = null, bd = 130; for (const v of g.vehicles.list) if (p.is(v) && !this.cook.spent(v) && !(this.crash && v.wrecked) /* there the fuse belongs to crash/run.ts */) { const d = Math.hypot(v.pos.x - e.x, v.pos.z - e.z); if (d < bd) { bd = d; best = v; } } p.mesh.visible = !!best && !!view; if (best && view) { view.pose(best, alpha, p.mesh.position, p.mesh.quaternion); p.mesh.scale.setScalar(best.mods.scale); p.mesh.updateMatrix(); } }
  }
  reset(): void { this.chain.reset(); this.cook.reset(); this.things.reset(); this.near.length = 0; this.own = this.deep = false; this.tool = ''; }
}
export const createHarm = (g: Game): Harm => new Harm(g);
