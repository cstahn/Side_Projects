/**
 * SHOP GLASS, AND HOLES IN HOUSES: the windows of the painted shop fronts break, and walls get holes.
 *
 *   b.pane(...)          the builder notes where each window is (kit.ts, glasshouse-shops.ts); the list travels in map.bin
 *   touching             a car or wreck that hits the wall there, or slides along it, and heavy debris: physics already tells us through 'impact',
 *                        'scrape' and contacts, so nothing is looked up while nothing is hit
 *   blast(...)           every explosion and falling giant, through props.smashInRadius
 *   restore() / clear()  together with the props: props.ts calls them
 *
 * A broken window is a 'smash' of a 'shop_window' like the loose ones in front of some shops: points, jobs, the crash bill, sound and sparks follow from that.
 * NOTHING here is solid. The house behind the glass is as solid as before, broken or not, so a window can never hold a car.
 *
 * HOLES. Ordinary houses are baked and stay solid, but a hard hit leaves its mark: a hole with a torn edge (brick by brick, plaster over brick, broken concrete with its steel, torn sheet metal) and a dark room behind it.
 *   impact               from HOLE.hit m/s straight into the wall: a small one, from HOLE.hard on a large one. What hangs over that place comes down (props.shake)
 *   blast(...)           a small one at the nearest wall; a big blast tears a large one at the street and two small ones higher up
 *   hole(...)            a weapon has hit a wall (harm.ts)
 * wall() makes sure that the wall is there: rays find one flat face of a house, high enough, thick enough, that knows what it is made of (`look`, builder.ts). So never on a kerb, a tree, a rail or in the air, and never where a window or a hole is already.
 * At most HOLE.most at a time: the oldest one far away makes room. A hole is a further entry of the same mesh and travels in the same list `gone`, so replay, restart and free roam know it already.
 *
 * Drawing: whole windows cost nothing, they are part of the painted street. The broken ones are one mesh for the whole city: a hole with teeth of
 * glass round it, a room worked out per pixel behind it, and splinters on the pavement. The room is one of four, by the number of the window: groceries, clothes, a bar, pictures. In half of them a shelf has come down, a quarter has a tube that cannot decide.
 * Everything in it is a clean shape with soft edges (goods, shard), never an enlarged picture: this is what one sees most often from two metres away.
 */
import * as THREE from 'three';
import { Layer, type Game, type LampDef } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { clamp } from '../core/math';
import { U, MAX_LIGHTS } from '../render/midnight';
import type { WallLook } from './builder';

/** One window: the middle of its foot at the building line, the way it looks (like a prop: front along -Z), width, top edge, which of the four shop pictures is behind it, and the colour of its light. */
export interface Pane { x: number; y: number; z: number; heading: number; w: number; h: number; shop: number; hue: number }

export const PANE = {
  /** What everybody else knows it as. */ type: 'shop_window', value: 190,
  /** Straight into the wall, m/s, that breaks it. */ hit: 3.4, /** Sliding along the wall at this speed does it too. */ slide: 8,
  /** Debris from this mass and speed on. */ debris: 35, thrown: 6,
  /** Glass goes this much further away than a blast knocks other things over. */ reach: 1.5,
} as const;
const CELL = 14, FOOT = 0.16, TYPE = PANE.type;

export const HOLE = {
  /** Straight into the wall, m/s: a small one, a large one. */ hit: 14, hard: 22,
  /** Width and height in metres. */ small: [2.4, 1.7], large: [3.4, 2.4], huge: [4.2, 3], high: [1.8, 1.5],
  /** Blasts: radius and power from which on a wall gives way, and those of a big one. */ radius: 6, power: 8, bigRadius: 11, bigPower: 12,
  /** At a time; older ones make room if they are further away than `far` metres. */ most: 96, far: 150, /** Nobody sees one from further away, metres. */ near: 190,
  /** What the score and the bill know it as. */ type: 'house_wall', value: 60,
} as const;
/** x, y, z = the middle of its lower edge on the wall, heading like a pane, w and h = the opening, up = in the wall over the street, all round it is wall. look = number in WorldBuilder.looks. */
export interface Hole { id: number; x: number; y: number; z: number; heading: number; w: number; h: number; up: boolean; look: number }
/** Wall that is left round the opening in the picture. */ const RIM = 0.55;

interface Due { t: number; i: number; vx: number; vz: number; k: number; by: ActorId }

export class ShopGlass {
  /** What is broken, as -1 - index, so that the list can travel among prop numbers (props.broken, modes.ts). */ readonly gone: number[] = [];
  private grid = new Map<number, number[]>(); private broke: Uint8Array; private due: Due[] = []; private found: number[] = []; private lamp: Int32Array; private V: V3 = { x: 0, y: 0, z: 0 };
  private mesh: THREE.Mesh | null = null; private A: THREE.InstancedBufferAttribute[] = []; private shown = 0;

  /** Every hole that somebody may still ask for, by number: also those of the free roam that was left for a race. */ private known = new Map<number, Hole>(); /** Those that are there now, in the order in which they came. */ readonly holes: Hole[] = []; private next = 0;
  constructor(private g: Partial<Game>, readonly panes: readonly Pane[], lamps: readonly LampDef[] = [], private looks: readonly WallLook[] = []) {
    this.broke = new Uint8Array(panes.length); this.lamp = new Int32Array(panes.length).fill(-1); if (!panes.length && !looks.length) return;
    panes.forEach((p, i) => { const k = this.key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)), l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]); });
    // the light a shop throws on the pavement stands 1.8 m before the middle of its window
    lamps.forEach((l, k) => { if (l.prop !== undefined) return; for (const i of this.around(l.x, l.z, 2)) { const p = panes[i]; if (Math.abs(l.y - p.y - 2.4) < 0.1 && Math.hypot(l.x - p.x + Math.sin(p.heading) * 1.8, l.z - p.z + Math.cos(p.heading) * 1.8) < 0.15) this.lamp[i] = k; } });
    const ev = g.events, ph = g.physics;
    ev?.on('impact', (e) => { if (!e.b && e.speed >= PANE.hit && Math.abs(e.normal.y) < 0.5) { this.touch(e.point, 1, e.speed, e.a.preVel, e.instigator, e.normal); this.ram(e.point, e.normal, e.speed, e.a.preVel, e.instigator); } });
    ev?.on('scrape', (e) => { if (e.speed >= PANE.slide) this.touch(e.point, 0.5, e.speed * 0.5, e.v.vel, author(e.v, g.time?.now ?? 0)); });
    ph?.onContact((c) => {
      const d = c.a.kind === 'debris' ? c.a : c.b.kind === 'debris' ? c.b : null, w = d === c.a ? c.b : c.a; if (!d || w.kind !== 'world' || c.speed < PANE.thrown || Math.abs(c.normal.y) > 0.5) return;
      const body = (d === c.a ? c.ca : c.cb).parent(); if (!body || body.mass() < PANE.debris) return; const k = d === c.a ? 1 : -1; this.touch(c.point, 0.3, c.speed, { x: -c.normal.x * c.speed * k, y: 0, z: -c.normal.z * c.speed * k }, d.until > (g.time?.now ?? 0) ? d.instigator : 0);
    });
    if (g.gfx?.scene) this.build(g.gfx);
  }
  private key(x: number, z: number): number { return (x + 512) * 1024 + z + 512; }
  /** Windows whose middle is at most about r + half a window away. The list is reused. */
  private around(x: number, z: number, r: number): number[] {
    const out = this.found; out.length = 0; const R = r + 6.4; for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) { const l = this.grid.get(this.key(i, j)); if (l) for (const k of l) if (!this.broke[k]) out.push(k); } return out;
  }
  isBroken(i: number): boolean { return this.broke[i] === 1; }
  /** Something is broken, or about to be: a restart has work to do. */ get busy(): boolean { return this.gone.length > 0 || this.due.length > 0; }

  // ---------------------------------------------------------------- what breaks them
  /** Something met the wall at p, `r` metres wide to either side. n = the way the wall pushed back. */
  private touch(p: V3, r: number, speed: number, vel: V3, by: ActorId, n?: V3): void {
    let hit: number[] | null = null; // first look, then break: whoever hears about it may ask for the list again
    for (const i of this.around(p.x, p.z, r)) {
      const q = this.panes[i], s = Math.sin(q.heading), c = Math.cos(q.heading), dx = p.x - q.x, dz = p.z - q.z, out = -dx * s - dz * c, along = dx * c - dz * s;
      if (out < -0.7 || out > 0.6 || Math.abs(along) > q.w / 2 + r || p.y < q.y - 0.3 || p.y > q.y + q.h + 0.5 || (n && -n.x * s - n.z * c < 0.5)) continue;
      (hit ??= []).push(i, clamp(along, -q.w / 2 + 0.6, q.w / 2 - 0.6));
    }
    if (hit) for (let k = 0; k < hit.length; k += 2) { this.V.x = vel.x; this.V.y = 1; this.V.z = vel.z; this.smash(hit[k], this.V, speed, by, hit[k + 1]); }
  }
  /** Every window on the side of the blast, the near ones first. Returns how many. */
  blast(p: V3, radius: number, power: number, by: ActorId): number {
    const R = radius * PANE.reach; if (R <= 0) return 0; let n = 0; if (radius >= HOLE.radius && power >= HOLE.power && this.looks.length) this.tear(p, radius, power, by); if (!this.panes.length) return 0;
    for (const i of this.around(p.x, p.z, R)) {
      const q = this.panes[i], s = Math.sin(q.heading), c = Math.cos(q.heading), dx = p.x - q.x, dz = p.z - q.z, out = -dx * s - dz * c, along = dx * c - dz * s; if (out < -1) continue; // it looks the other way
      const d = Math.hypot(Math.max(0, Math.abs(along) - q.w / 2), Math.max(0, out), Math.max(0, q.y - p.y, p.y - q.y - q.h)); if (d > R) continue; const near = 1 - d / R, k = power * (0.55 + 0.9 * near); if (k < PANE.hit * 0.7) continue;
      this.broke[i] = 1; n++; const l = Math.hypot(dx, dz) || 1, push = power * (0.3 + near) * 0.5; this.due.push({ t: 0.03 + d * 0.02, i, vx: (-dx / l) * push, vz: (-dz / l) * push, k, by });
    }
    return n;
  }
  /** Once per physics step. Almost always there is nothing to do. */
  fixedUpdate(dt: number): void {
    if (!this.due.length) return; for (const d of this.due) if ((d.t -= dt) <= 0) { this.V.x = d.vx; this.V.y = 2; this.V.z = d.vz; this.broke[d.i] = 0; this.smash(d.i, this.V, d.k, d.by); } this.due = this.due.filter((d) => d.t > 0);
  }
  /** Take one out. along = where it was hit, in metres to the viewer's left of its middle. */
  smash(i: number, vel: V3, speed: number, by: ActorId, along = 0): void {
    const g = this.g, q = this.panes[i]; if (!q || this.broke[i]) return; this.open(i, U.uTime.value);
    const s = Math.sin(q.heading), c = Math.cos(q.heading), at = (a: number, y: number): V3 => ({ x: q.x + a * c - s * 0.35, y: q.y + y, z: q.z - a * s - c * 0.35 }), force = clamp(0.4 + speed / 25, 0.5, 3);
    // most of it comes out over the pavement, whichever way it was hit
    const v: V3 = { x: vel.x * 0.55 - s * 2.5, y: Math.min(3, Math.abs(vel.y) + 0.6), z: vel.z * 0.55 - c * 2.5 };
    const cam = g.gfx?.camera?.position; if (g.fx && cam && Math.hypot(cam.x - q.x, cam.y - q.y, cam.z - q.z) < 70) for (const [a, y] of [[-0.32, 2.1], [0.32, 2.2], [0, 0.9]]) g.fx.burst('glass', at(q.w * a, y), { vel: v, power: 0.5 + force * 0.3 });
    g.events?.emit('smash', { type: TYPE, value: PANE.value, force, pos: at(along, 1.45), vel: { x: vel.x, y: vel.y, z: vel.z }, material: 'glass', big: true, instigator: by });
  }
  /** Free roam goes on after a race: this one was broken before. No noise, no points. i as in `gone`. */
  clear(code: number): void { const i = -1 - code; if (i >= this.panes.length) { const h = this.known.get(i - this.panes.length); if (h && !this.holes.includes(h)) this.put(h, U.uTime.value - 60); return; } if (i >= 0 && i < this.panes.length && !this.broke[i]) this.open(i, U.uTime.value - 60); }
  /** New panes everywhere. */
  restore(): void {
    this.due.length = 0; this.broke.fill(0); if (!this.gone.length) return; this.gone.length = this.shown = this.holes.length = 0; (this.g.gfx as { lampsRestore?(): void } | undefined)?.lampsRestore?.(); if (this.mesh) { (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0; this.mesh.visible = false; this.mesh.geometry.boundingSphere!.makeEmpty(); }
  }
  private open(i: number, t: number): void { this.broke[i] = 1; this.gone.push(-1 - i); this.dark(i); this.draw(i, t); }
  /** The light of the shop goes out with the window. It carries no prop number, or the LIGHTS OUT job would send people into walls. */
  private dark(i: number): void {
    const G = this.g.gfx as unknown as { lamps?: { prop?: number; off?: boolean }[]; lampsOff?(prop: number): void } | undefined, l = this.lamp[i] < 0 ? undefined : G?.lamps?.[this.lamp[i]]; if (!l || l.off || !G!.lampsOff) return; l.prop = -7; G!.lampsOff(-7); l.prop = undefined;
  }

  // ---------------------------------------------------------------- holes
  /** A car, a wreck or a lorry hits a wall. The car stops as it always did. */
  private ram(p: V3, n: V3, speed: number, vel: V3, by: ActorId): void {
    const l = Math.hypot(n.x, n.z); if (speed >= 9 && l > 0.5) (this.g.props as unknown as { shake?(p: V3, nx: number, nz: number, speed: number, by: ActorId): number } | undefined)?.shake?.(p, n.x / l, n.z / l, speed, by);
    if (speed >= HOLE.hit && l > 0.5) this.hole(p, { x: -n.x / l, y: 0, z: -n.z / l }, speed >= HOLE.hard ? 1 : 0, speed, vel, by);
  }
  /** Something solid meets the wall at p, flying along `into`. size: 0 small, 1 large. False = no wall of a house there, or it is open already. */
  hole(p: V3, into: V3, size: 0 | 1, speed: number, vel: V3, by: ActorId): boolean {
    const eye = this.g.gfx?.camera?.position ?? this.g.vehicles?.player?.pos; if (!this.looks.length || !this.g.physics || (eye && Math.hypot(eye.x - p.x, eye.z - p.z) > HOLE.near)) return false;
    const l = Math.hypot(into.x, into.z); if (l < 0.4) return false; const dx = into.x / l, dz = into.z / l, f = this.face(p.x - dx * 1.2, p.y + 0.3, p.z - dz * 1.2, dx, dz, 2.6); if (!f) return false; const up = p.y > f.foot + 3, h = this.fit(f, up ? (size ? [HOLE.small, HOLE.high] : [HOLE.high]) : size ? [HOLE.large, HOLE.small] : [HOLE.small], up ? p.y : -1); if (!h) return false; this.open_(h, speed, vel, by); return true;
  }
  /** What a blast does to the walls round it: the nearest one gives way. */
  private tear(p: V3, radius: number, power: number, by: ActorId): void {
    const ph = this.g.physics, eye = this.g.gfx?.camera?.position ?? this.g.vehicles?.player?.pos; if (!ph || (eye && Math.hypot(eye.x - p.x, eye.z - p.z) > HOLE.near)) return; const big = radius >= HOLE.bigRadius && power >= HOLE.bigPower, far = Math.min(big ? 9 : 5.5, radius * 0.75), y = Math.max(p.y, (this.g.world?.groundY?.(p.x, p.z) ?? p.y) + 1); let best: Face | null = null, bd = far;
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + 0.2, f = this.face(p.x, y, p.z, Math.sin(a), Math.cos(a), far); if (!f) continue; const d = (p.x - f.x) * f.nx + (p.z - f.z) * f.nz; if (d >= bd) continue; /* straight in front of the blast, not where the ray went */ bd = d; best = f; f.x = p.x - f.nx * d; f.z = p.z - f.nz * d; } if (!best) return;
    const f = this.face(best.x + best.nx * 0.8, y, best.z + best.nz * 0.8, -best.nx, -best.nz, 1.6) ?? best, h = this.fit(f, big ? [HOLE.huge, HOLE.large, HOLE.small] : [HOLE.small], y > f.foot + 3 ? y : -1), v = power * 0.5; if (h) this.open_(h, power, { x: f.nx * v, y: 2, z: f.nz * v }, by);
    if (big) for (const s of [1, -1]) { const u = s * (1.3 + 1.1 * mix(f.x + s, f.z)), q = this.fit({ ...f, x: f.x + f.nz * u, z: f.z - f.nx * u }, [HOLE.high], f.foot + (s > 0 ? 6.6 : 5.7)); if (q) this.open_(q, power, { x: f.nx * v * 0.5, y: 2, z: f.nz * v * 0.5 }, by); }
  }
  /** The wall of a house along a level ray, or null. */
  private face(x: number, y: number, z: number, dx: number, dz: number, far: number): Face | null {
    A0.x = x; A0.y = y; A0.z = z; B0.x = dx; B0.y = 0; B0.z = dz; const r = this.g.physics!.ray(A0, B0, far, Layer.WORLD), k = r?.ref; if (!r || r.dist < 0.01 || k?.kind !== 'world' || !k.look || Math.abs(r.normal.y) > 0.05) return null;
    const l = Math.hypot(r.normal.x, r.normal.z), nx = r.normal.x / l, nz = r.normal.z / l, X = r.point.x, Z = r.point.z; return { x: X, z: Z, nx, nz, look: k.look, foot: this.g.world?.groundY?.(X + nx * 0.5, Z + nz * 0.5) ?? 0 };
  }
  /** Is the wall there, flat, all the way round an opening of w x h whose lower edge is at y, `u` metres to the side? */
  private flat(f: Face, u: number, y: number, w: number, h: number, up: boolean): boolean {
    for (const e of [-1, 0, 1]) for (const Y of up ? [y - 0.3, y + h + 0.3] : [y + 0.5, y + h + 0.4]) {
      const s = u + e * (w / 2 + 0.3), x = f.x + f.nz * s, z = f.z - f.nx * s; A0.x = x + f.nx * 0.7; A0.y = Y; A0.z = z + f.nz * 0.7; B0.x = -f.nx; B0.y = 0; B0.z = -f.nz; const r = this.g.physics!.ray(A0, B0, 1.2, Layer.WORLD); if (!r || r.ref?.kind !== 'world' || !r.ref.look || Math.abs(r.dist - 0.7) > 0.05 || r.normal.x * f.nx + r.normal.z * f.nz < 0.99) return false;
      if (!up && Math.abs((this.g.world?.groundY?.(x + f.nx * 0.5, z + f.nz * 0.5) ?? f.foot) - f.foot) > 0.45) return false; }
    return true;
  }
  /** Finds the first size and place that fit: up to 1.5 m to either side. at = height of its middle, -1 = it stands on the street. */
  private fit(f: Face, sizes: readonly (readonly [number, number] | readonly number[])[], at: number): Hole | null {
    const heading = Math.atan2(-f.nx, -f.nz), up = at >= 0; for (const [w, h] of sizes) { const y = up ? at - h / 2 : f.foot; for (const u of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const x = f.x + f.nz * u, z = f.z - f.nx * u; if (this.taken(x, y, z, f, w, h) || !this.flat(f, u, y, w, h, up)) continue; return { id: 0, x, y, z, heading, w, h, up, look: f.look }; } } return null;
  }
  /** A window or a hole is there already. */
  private taken(x: number, y: number, z: number, f: Face, w: number, h: number): boolean {
    const hit = (q: { x: number; y: number; z: number; w: number; h: number }, room: number): boolean => { const dx = q.x - x, dz = q.z - z; return Math.abs(dx * f.nx + dz * f.nz) < 1.2 && Math.abs(dx * f.nz - dz * f.nx) < (w + q.w) / 2 + room && y < q.y + q.h + room && q.y < y + h + room; };
    const a = Math.floor((x - 9) / CELL), c = Math.floor((x + 9) / CELL), e = Math.floor((z - 9) / CELL), o = Math.floor((z + 9) / CELL); for (let i = a; i <= c; i++) for (let j = e; j <= o; j++) for (const k of this.grid.get(this.key(i, j)) ?? []) if (hit(this.panes[k], 0)) return true; return this.holes.some((q) => hit(q, 0.1));
  }
  /** The wall gives way: the picture, what flies out of it, and everybody hears of it. */
  private open_(h: Hole, speed: number, vel: V3, by: ActorId): void {
    h.id = this.next++; this.known.set(h.id, h); if (this.known.size > 600) for (const k of this.known.keys()) { if (!this.holes.some((q) => q.id === k)) { this.known.delete(k); break; } } // an old one that has made room long ago
    this.put(h, U.uTime.value); const g = this.g, s = Math.sin(h.heading), c = Math.cos(h.heading), k = this.looks[h.look - 1], at = (u: number, y: number, out: number): V3 => ({ x: h.x + u * c - s * out, y: h.y + y, z: h.z - u * s - c * out }), side = vel.x * c - vel.z * s, S = Math.sign(side || 1), force = clamp(0.4 + speed / 25, 0.5, 2.2), cam = g.gfx?.camera?.position;
    // it flies up and along the wall, on in the direction of the hit, and never far towards the road
    if (g.fx && cam && Math.hypot(cam.x - h.x, cam.z - h.z) < 120) { const v = (a: number, y: number, o: number): V3 => ({ x: a * c - s * o, y, z: -a * s - c * o }), col = k?.k === 0 ? k.col : k?.k === 3 ? 0x8d9294 : 0x9a9388; for (const e of [S, -S]) { g.fx.burst('chunks', at(e * h.w * 0.3, h.h * 0.55, 0.35), { vel: v(e * 2.4 + side * 0.12, 2.6, 0.7), power: 0.4 + force * 0.4, color: col }); } g.fx.burst('dust', at(-S * 0.4, h.h * 0.7, 0.2), { vel: v(S * 1.4, 1.5, 0.15), power: 0.3 + force * 0.3, size: h.w / 3 });
      if (g.props?.debris && Math.hypot(cam.x - h.x, cam.z - h.z) < 60) { // torn pieces of this wall: the ones that houses break into (houseparts.ts)
        const kit = ['h_brick_k', 'h_plain_k', 'h_plain_k', 'h_sheet_k'][k?.k ?? 2], paint = k ? k.col : col; for (let i = 0; i < (h.w > 3 ? 2 : 1); i++) { const e = i ? -S : S; g.props.debris(kit + (2 + (i % (k?.k === 3 ? 1 : 2))), at(e * h.w * 0.22, h.h * (0.5 + i * 0.2), 0.45), { x: 0, y: Math.sin(h.heading / 2), z: 0, w: Math.cos(h.heading / 2) }, v(e * 2.2 + side * 0.1, 2.2 + i * 0.6, 1.2), { x: 2.5 * e, y: 1, z: 2 * e }, by, { mass: 30, tint: paint, life: 7 }); } } }
    g.events?.emit('smash', { type: HOLE.type, value: HOLE.value, force, pos: at(0, h.h * 0.6, 0.3), vel: { x: c * S * 2 - s, y: 2, z: -s * S * 2 - c }, material: k?.k === 3 ? 'metal' : 'concrete', big: false, instigator: by });
  }
  /** Into the list and into the picture. */
  private put(h: Hole, t: number): void {
    if (this.holes.length >= HOLE.most) this.drop(); this.holes.push(h); this.gone.push(-1 - this.panes.length - h.id); if (!this.mesh) { this.shown++; return; } const L = this.looks[h.look - 1], s = Math.sin(h.heading), c = Math.cos(h.heading), w = h.w / 2 + 0.3, gy = (a: number, o: number): number => (h.up ? -999 : clamp(this.g.world?.groundY?.(h.x + a * c - s * o, h.z - a * s - c * o) ?? h.y, h.y - 0.6, h.y + 0.4));
    const seed = mix(h.x, h.z); this.write(t, h.x, h.y - (h.up ? RIM : 0), h.z, h.heading, h.w + RIM * 2, h.h + (h.up ? RIM * 2 : RIM), seed, L?.col ?? 0x8a8074, 100 + (L?.k ?? 2) + (h.up ? 0.5 : 0), gy(w, 0.1), gy(-w, 0.1), gy(w, 1.5), gy(-w, 1.5));
  }
  /** Room for a new one: the oldest one that is far away goes, or the oldest if all are near. */
  private drop(): void {
    const me = this.g.vehicles?.player?.pos ?? this.g.gfx?.camera?.position; let i = me ? this.holes.findIndex((h) => Math.hypot(h.x - me.x, h.z - me.z) > HOLE.far) : 0; if (i < 0) i = 0; const h = this.holes.splice(i, 1)[0], at = this.gone.indexOf(-1 - this.panes.length - h.id); if (at < 0) return; this.gone.splice(at, 1);
    // the entries behind it move up: the replay shows the first so many of them, in the order in which they came
    for (const a of this.A) { (a.array as Float32Array).copyWithin(at * 4, at * 4 + 4, this.shown * 4); a.addUpdateRange(at * 4, (this.shown - at) * 4); a.needsUpdate = true; } /* the stretch that moved: put() adds the new entry to it. Without a range only that new entry would go to the chip */ this.shown--; (this.g as { replay?: { tape?: { unglass?(i: number): void } } }).replay?.tape?.unglass?.(at); (this.g.props as unknown as { both?: number[] } | undefined && ((this.g.props as unknown as { both: number[] }).both = []));
  }

  // ---------------------------------------------------------------- drawing
  private build(gfx: Game['gfx']): void {
    // the opening, the bits on the pavement, and the low heap in front of a hole (z 2 = flat on the ground, 3 = its crest at the wall)
    const g = new THREE.InstancedBufferGeometry(), n = this.panes.length + HOLE.most; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0, 1, 0.04, 0, 2, 0.3, 0, 3, 0.72, 0, 3, 0.96, 0, 2, 0.24, 1, 2, 0.8, 1, 2]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 12, 9, 9, 12, 13, 9, 13, 10, 10, 13, 11]);
    for (const name of ['iA', 'iB', 'iC', 'iD']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute(name, a); this.A.push(a); }
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(); g.boundingSphere.makeEmpty();
    const pick = 'uTime uNight uLit uFogDen uFogH uMist uSunDir uLampK uSunCol uAmbUp uSkyTop uSkyHor uGlowCol uLamp uLampRect uPLn uPLp uPLc uHeadP uHeadD uHeadC uMirror uMirrorY uFlash'.split(' ') as (keyof typeof U)[];
    const m = (this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shop-glass', vertexShader: VERT, fragmentShader: FRAG, uniforms: Object.fromEntries(pick.map((k) => [k, U[k]])), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
    m.name = 'shop-glass'; m.visible = false; m.matrixAutoUpdate = false; gfx.scene.add(m); (gfx as { reflect?(o: THREE.Object3D): void }).reflect?.(m);
  }
  private draw(i: number, t: number): void {
    if (!this.mesh) { this.shown++; return; } const q = this.panes[i], s = Math.sin(q.heading), c = Math.cos(q.heading), gy = (a: number, o: number): number => clamp(this.g.world?.groundY?.(q.x + a * c - s * o, q.z - a * s - c * o) ?? q.y + 0.15, q.y - 0.8, q.y + 0.2), w = q.w / 2 + 0.4;
    this.write(t, q.x, q.y, q.z, q.heading, q.w, q.h - FOOT, (mix(q.x, q.z) * 997) % 1 /* all four rooms equally often */, q.hue, 19 + q.shop, gy(w, 0.1), gy(-w, 0.1), gy(w, 2.9), gy(-w, 2.9));
  }
  /** One more entry. */
  private write(t: number, x: number, y: number, z: number, heading: number, w: number, h: number, seed: number, col: number, what: number, g0: number, g1: number, g2: number, g3: number): void {
    const m = this.mesh!, k = this.shown++, [A, B, C, D] = this.A; A.setXYZW(k, x, y, z, heading); B.setXYZW(k, w, h, seed, t); COL.set(col); C.setXYZW(k, COL.r, COL.g, COL.b, what); D.setXYZW(k, g0, g1, g2, g3);
    for (const a of this.A) { a.addUpdateRange(k * 4, 4); a.needsUpdate = true; } const geo = m.geometry as THREE.InstancedBufferGeometry; geo.instanceCount = this.shown; m.visible = true; BALL.center.set(x, y + h / 2, z); BALL.radius = w / 2 + 3; if (this.shown === 1) geo.boundingSphere!.copy(BALL); else geo.boundingSphere!.union(BALL);
  }
}
interface Face { x: number; z: number; nx: number; nz: number; look: number; /** Height of the street before it. */ foot: number }
const COL = new THREE.Color(), BALL = new THREE.Sphere(), A0: V3 = { x: 0, y: 0, z: 0 }, B0: V3 = { x: 0, y: 0, z: 0 };
/** 0..1, the same for the same place. */ const mix = (x: number, z: number): number => Math.abs(Math.sin(x * 12.9898 + z * 78.233));
/** Who gets the credit when v slides along a wall: the same rule as for its bumps (vehicles.ts). */
const author = (v: Vehicle, now: number): ActorId => (v.kind === 'player' || (v.kind === 'rival' && !v.wrecked) ? v.id : v.instigatorUntil > now ? v.instigator : 0);

/* position = (across, up, 0 opening / 1 crumbs on the pavement). iA = foot and heading, iB = width, height, seed, when it broke, iC = colour of its light, number of its shop picture (only a hole asks for it), iD = ground under the four corners of the crumbs.
   A hole has 100 and more as its picture: + 0 brick, 1 plaster, 2 concrete, 3 sheet metal, + 0.5 = high up in the wall; iC is then the colour of the wall and iB the opening with RIM metres of wall round it. */
const VERT = /* glsl */`attribute vec4 iA, iB, iC, iD; varying vec3 vW; varying vec2 vP; flat varying vec4 vB, vC; flat varying vec3 vH;
  void main(){
    float s=sin(iA.w), c=cos(iA.w), W=iB.x, y, z; vH=vec3(s,c,position.z); vB=iB; vC=iC; vec2 q=position.xy;
    bool hole=iC.w>99.; float up=hole?step(.25,fract(iC.w)):0.;
    if(position.z<.5){ vP=q*iB.xy; y=iA.y+(hole?0.:${FOOT})+vP.y; z=hole?mix(-.16,-.28,up):-.07; } else if(position.z>1.5){ vP=vec2(q.x*(W-.6)+.3,q.y); float h=position.z-2.; y=mix(iD.x,iD.y,q.x)+.02+h*(.24+.16*iB.z); z=-.1-q.y*(.75+.4*iB.z); vH.z=2.; if(!hole||up>.5){ vP=vec2(0.); y=-999.; } } else { vP=vec2(q.x*(W+.8)-.4,q.y*2.8); y=mix(mix(iD.x,iD.y,q.x),mix(iD.z,iD.w,q.x),q.y)+.03; z=-.1-vP.y; }
    float x=W*.5-vP.x; vW=vec3(iA.x+x*c+z*s,y,iA.z-x*s+z*c); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
  }`;
const FRAG = /* glsl */`precision highp float; varying vec3 vW; varying vec2 vP; flat varying vec4 vB, vC; flat varying vec3 vH;
  uniform float uTime,uNight,uLit,uFogDen,uFogH,uLampK,uMirror,uMirrorY,uFlash; uniform vec3 uSunCol,uAmbUp,uSkyTop,uSkyHor,uGlowCol,uHeadD,uHeadC,uMist,uSunDir; uniform vec4 uHeadP,uLampRect; uniform sampler2D uLamp; uniform int uPLn; uniform vec4 uPLp[${MAX_LIGHTS}]; uniform vec3 uPLc[${MAX_LIGHTS}];
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 lampAt(vec2 xz){ vec3 l=texture2D(uLamp,(xz-uLampRect.xy)*uLampRect.zw).rgb*uLampK*uNight; return l/(1.+max(l.r,max(l.g,l.b))*.55); }
  vec3 blasts(vec3 w){ vec3 p=vec3(0.); for(int i=0;i<uPLn;i++){ float a=max(0.,1.-length(uPLp[i].xyz-w)/uPLp[i].w); p+=uPLc[i]*a*a*.7; } return p/(1.+max(p.r,max(p.g,p.b))*.42); }
  vec3 beams(vec3 w){ vec3 d=w-uHeadP.xyz; float r=length(d); return uHeadC*uHeadP.w*uLit*smoothstep(.80,.985,dot(d/max(r,.01),uHeadD))*smoothstep(95.,45.,r)*.55/(1.+r*r*.0028); }
  float bar(vec2 p, vec2 a, vec2 b, float t){ vec2 u=b-a; return length(p-a-u*clamp(dot(p-a,u)/dot(u,u),0.,1.))-t; }
  /* a row of splinters: how far they reach in at x */
  float teeth(float x, float s){ float k=floor(x), u=x-k, tip=.15+.7*hash(vec2(k,s)); return (.08+.92*hash(vec2(k+7.,s))*hash(vec2(k*.31,s+2.)))*(u<tip?u/tip:(1.-u)/(1.-tip)); }
  /* splinters of a pane lying flat, one to a cell, three-cornered, den = how many cells have one. x = how much of the dot is glass, y = its rim, z = how it catches the light: every one from another angle */
  vec3 shard(vec2 p, float den, float s, vec3 V, float w){ vec2 k=floor(p), f=p-k-.5; float a=hash(k+s*17.), b=hash(k*1.7+s*5.+4.); if(a>den) return vec3(0.); f-=(vec2(fract(a*37.),b)-.5)*.42; float t=b*6.283, r=.09+.20*fract(a*91.); f=mat2(cos(t),sin(t),-sin(t),cos(t))*f;
    float m=max(abs(f.y)*(.7+1.5*fract(b*7.))+f.x*.6,-f.x)-r; return vec3(smoothstep(w,-w,m),smoothstep(-.055-w,-.02,m),pow(.5+.5*sin(b*40.+dot(V,vec3(31.*b,23.,29.*a))),8.)); }
  /* a wall of shelves with things on them, as clean shapes. p = metres on the wall, w = size of a dot there */
  vec3 goods(vec2 p, vec3 wall, vec3 hue, float s, float w){ float r=floor(p.y/.47), y=p.y-r*.47, x=p.x/.21+hash(vec2(r,s))*9., c=floor(x), u=abs(x-c-.5)*.21, a=hash(vec2(c,r+s*31.)), b=fract(a*57.31), h=.17+.21*b, n=mix(.055+.05*fract(a*13.7),.022,step(.55,fract(a*5.3))*smoothstep(h*.5,h*.72,y)); /* a bottle has a neck */
    vec3 o=mix(mix(vec3(.46,.37,.25),vec3(.10,.15,.16),step(.5,b)),hue,step(.70,fract(a*91.7)))*(.55+.6*fract(a*23.1)); o=mix(o,vec3(.56,.53,.46),.75*step(abs(y/h-.30),.15)*step(.4,fract(a*7.9)))*(1.-.55*u*u/(n*n));
    return mix(mix(wall*(1.-.5*smoothstep(.16,.47,y)),o,smoothstep(w,-w,max(u-n,y-h))*step(.14,a)),vec3(.27,.21,.155)*(.6+.8*step(.018,y)),smoothstep(w,-w,y-.036)); }
  /* ---- holes in walls */
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
  /* metres from the edge of the opening, > 0 = open. p from the middle of its foot */
  float gap(vec2 p, vec2 o, float up, float k, float sd){
    vec2 c=p; float r=0.; if(k<.5){ float row=floor(p.y/.105), s=mod(row,2.)*.5, i=floor(p.x/.27+s); c=vec2((i+.5-s)*.27,(row+.5)*.105); r=(hash(vec2(i,row)+sd*37.)-.5)*.30+(vn(c*1.7+sd*50.)-.5)*.5; }
    else if(k<2.5) r=(vn(p*2.3+sd*50.)-.5)*.62+(vn(p*7.+sd*20.)-.5)*.20; else { float t=p.x*1.9+p.y*1.3+vn(p*1.3+sd*30.)*3.; r=(abs(fract(t)-.5)-.25)*.75+(vn(p*5.+sd*9.)-.5)*.22; }
    vec2 q=vec2(abs(p.x)/(o.x*.5),up>.5?abs(p.y/o.y*2.-1.):max(0.,p.y)/o.y); if(k<.5) q=vec2(abs(c.x)/(o.x*.5),up>.5?abs(c.y/o.y*2.-1.):max(0.,c.y)/o.y); q*=q; float f=(1.-sqrt(sqrt(q.x*q.x+q.y*q.y)))*min(o.x,o.y*(up>.5?1.:1.6))*.5; f=min(f+r,f+.24); /* no second little hole beside it */ if(f>0.&&f-r<-.22) f=-.01; return up>.5?f:min(f,c.y-.02-.30*vn(vec2(c.x*2.1,sd*70.))*smoothstep(0.,.5,abs(c.x)/o.x+.12));
  }
  vec3 bricks(vec2 p, vec3 c, vec3 m){ float row=floor(p.y/.105), s=mod(row,2.)*.5, x=p.x/.27+s; vec2 f=vec2(fract(x),fract(p.y/.105)); float h=hash(vec2(floor(x),row)+3.); return mix(c*(.62+.62*h),m,max(step(.93,f.x),step(.86,f.y))); }
  vec3 broken(vec3 V, vec3 N, vec3 air, float foot, float dist){
    float k=floor(vC.w-100.+.01), up=step(.25,fract(vC.w)), sd=vB.z; vec2 o=vec2(vB.x-${(RIM * 2).toFixed(2)},vB.y-(up>.5?${(RIM * 2).toFixed(2)}:${RIM})); vec3 wall=vC.rgb, col;
    vec3 sun=uSunCol*max(0.,dot(N,uSunDir))*(1.-uNight), lamp=lampAt(vW.xz+N.xz*.8), skin=air*.62+sun*.35+lamp*.85+vec3(.05,.055,.075)*uNight+blasts(vW)*.8+beams(vW)*.9;
    if(vH.z>.5){ /* what came out of it */
      if(uMirror>.5||dist>95.) discard; float heap=step(1.5,vH.z), den=heap>.5?.82-.75*smoothstep(.45,1.,vP.y)-.6*smoothstep(.8,1.,abs(vP.x/vB.x*2.-1.)):mix(.30,.02,sqrt(clamp(vP.y/2.8,0.,1.)))*smoothstep(0.,.6,min(vP.x+.4,vB.x+.4-vP.x)); vec2 p=heap>.5?vec2(vP.x*5.,vP.y*4.+vW.y*3.):vP*4.6, i=floor(p), f=fract(p)-.5; float h1=hash(i+sd*17.), h2=hash(i*1.7+sd*5.+4.); if(h1>den) discard;
      f-=(vec2(fract(h1*17.),h2)-.5)*(heap>.5?.1:.4); float a=h2*6.283; f=mat2(cos(a),sin(a),-sin(a),cos(a))*f; if(max(abs(f.x)*(k<.5?1.:1.4),abs(f.y)*(k<.5?1.9:1.2+h1))>(heap>.5?.62:.16+.22*h2)) discard;
      vec3 c=k<.5||(k<1.5&&h1<.35)?(k<.5?wall:vec3(.20,.085,.055)):k<2.5?mix(vec3(.24,.23,.21),wall,.3):mix(vec3(.10,.11,.12),wall,.5); return c*(.45+.8*h2)*(skin*(.75+.5*f.y)+sun*.25); }
    vec2 p=vec2(vP.x-vB.x*.5,vP.y-(up>.5?${RIM}:0.)); float g=gap(p,o,up,k,sd), px=max(foot,.004)*.6;
    if(g<=0.){ /* the torn edge, and past it the wall as it always was */
      float d=-g; vec3 mort=vec3(.20,.18,.155), clay=vec3(.24,.095,.06);
      if(k<.5){ vec2 b=vec2(p.x/.27+mod(floor(p.y/.105),2.)*.5,p.y/.105); if(d>.05+.17*hash(floor(b)+9.)) discard; col=bricks(p,wall*1.05,mort*.55)*(.45+.55*smoothstep(0.,.16,d)); }
      else if(k<1.5){ float w=.07+.30*vn(p*2.1+sd*11.)+.07*vn(p*8.+3.); if(d<w) col=bricks(p,clay,mort)*(.40+.60*smoothstep(0.,.12,d))*(1.-.45*smoothstep(w-.05,w,d)*step(0.,p.y-o.y*.35)); else if(d<w+.035) col=wall*1.25+.03; else { float a=atan(p.x,p.y-o.y*.45)*3.1+vn(p*3.)*1.1; if(abs(fract(a)-.5)>.012+px*.4||d>w+.22*hash(vec2(floor(a),sd))) discard; col=wall*.22; } }
      else if(k<2.5){ float w=.05+.20*vn(p*3.+sd*11.); if(d<w){ float s=vn(p*31.); col=mix(vec3(.21,.20,.185),wall,.25)*(.55+.6*s+.25*step(.72,vn(p*19.+7.)))*(.55+.45*smoothstep(0.,.1,d)); } else { float a=atan(p.x,p.y-o.y*.45)*2.7+vn(p*2.6)*1.2; if(abs(fract(a)-.5)>.011+px*.4||d>w+.32*hash(vec2(floor(a),sd))) discard; col=wall*.2; } }
      else { float w=.04+.07*vn(p*4.+sd*7.); if(d>w) discard; float t=d/w; col=mix(vec3(.36,.38,.40),mix(wall,vec3(.08),.5),smoothstep(.15,.8,t))*(t<.2?.35:1.); }
      return col*skin*(k<2.5?1.05:1.25);
    }
    /* through the wall, which is 0.3 m thick: its broken inside, the steel in it, the room */
    vec3 d=vec3(-V.x*vH.y+V.z*vH.x, V.y, max(.03,V.x*vH.x+V.z*vH.y)); d.x=abs(d.x)<1e-4?1e-4:d.x; d.y=abs(d.y)<1e-4?1e-4:d.y; vec2 s=d.xy/d.z; float hz=0.; vec2 q=p;
    if(dist<120.) for(int i=1;i<=6;i++){ float z=float(i)*.05; q=p+s*z; if(gap(q,o,up,k,sd)<-.015){ hz=z; break; } }
    if(k>1.5&&k<2.5){ vec2 b=p+s*.12, n=vec2(floor(b.x/.42),floor(b.y/.46)); float gb=gap(b,o,up,k,sd), th=.012+px*.5; b.x+=.05*sin(b.y*3.+n.x*2.); vec2 f=abs(fract(b/vec2(.42,.46))-.5)*vec2(.42,.46); bool on=(f.x<th&&gb<.12+.75*hash(vec2(n.x,sd)))||(f.y<th&&gb<.10+.55*hash(vec2(sd,n.y))); if(on&&(hz==0.||hz>.12)) return vec3(.13,.065,.035)*skin*1.1; }
    if(hz>0.){ vec3 c=k<1.5?bricks(q+vec2(hz*3.,0.),k<.5?wall*.8:vec3(.24,.095,.06),vec3(.20,.18,.155)):k<2.5?vec3(.20,.19,.175)*(.6+.7*vn(q*23.+hz*40.)):mix(vec3(.30,.27,.16),vec3(.12),step(.5,fract(hz*8.))); return c*skin*(.80-1.9*hz); }
    /* the room: across (from the viewer's left), up, into the house */
    float D=2.6+1.2*sd, X=o.x*.5+1.+sd, low=up>.5?-.55:.0, top=up>.5?2.15:2.7; vec3 a=vec3(p.x,p.y,0.), e=vec3(s,1.); float tb=D, tx=((e.x>0.?X:-X)-a.x)/e.x, ty=((e.y>0.?top:low)-a.y)/e.y, t=min(tb,min(tx,ty)); vec3 h=a+e*t, alb, emit=vec3(0.); float n1=hash(vec2(sd*91.,3.));
    vec3 paper=n1<.33?vec3(.24,.27,.20):n1<.66?vec3(.33,.24,.17):vec3(.20,.24,.30);
    if(t==tb){ alb=paper*(.85+.15*step(.5,fract(h.x*3.2)))*mix(1.,.55,step(h.y,low+.95)); vec2 w=vec2(h.x+X*.35*(n1-.5),h.y-low); if(abs(w.x)<.46&&w.y<2.02) alb=abs(w.x)>.40||w.y>1.96?vec3(.42,.38,.31):vec3(.16,.10,.065)*(1.+.35*step(.5,fract(w.y*1.02))); vec2 f=abs(vec2(h.x-X*.52,h.y-low-1.62)); if(max(f.x-.30,f.y-.22)<0.) alb=max(f.x-.25,f.y-.17)<0.?mix(vec3(.12,.20,.26),vec3(.42,.30,.12),step(h.y-low,1.58)):vec3(.30,.24,.12); }
    else if(t==ty) alb=e.y>0.?vec3(.30,.29,.27):mix(vec3(.17,.115,.075)*(.75+.5*hash(vec2(floor(h.x*7.),1.))),vec3(.30,.28,.25),step(.70,hash(floor(h.xz*8.)+sd))*step(h.z,1.5));
    else alb=paper*mix(.9,.5,step(h.y,low+.95));
    /* what stands in it, as flat shapes: a sofa or a bed, a table on its side, a lamp on a stand */
    float t1=1.55, t2=.95; vec2 p1=a.xy+e.xy*t1-vec2(0.,low), p2=a.xy+e.xy*t2-vec2(0.,low); float sx=(sd-.5)*1.6;
    if(t1<t){ vec2 c=vec2(abs(p1.x-sx),p1.y); float m=min(max(c.x-.92,abs(c.y-.36)-.26),min(max(c.x-.80,abs(c.y-.66)-.22),max(abs(c.x-.90)-.12,abs(c.y-.38)-.32))); if(m<0.){ t=t1; h=vec3(p1.x,p1.y+low,t1); alb=(n1<.5?vec3(.23,.075,.05):vec3(.075,.13,.15))*(.7+.4*step(.36,p1.y)+.25*step(.62,p1.y))*(abs(fract((p1.x-sx)*1.1)-.5)<.012?.5:1.); }
      float lx=sx+(sx>0.?-1.35:1.35); vec2 l=vec2(abs(p1.x-lx),p1.y); if(l.x<.018&&l.y<1.4){ t=t1; h.z=t1; alb=vec3(.05); } if(l.y>1.32&&l.y<1.62&&l.x<.23-(l.y-1.32)*.35){ t=t1; h.z=t1; alb=vec3(.55,.45,.28); emit=vec3(1.,.66,.30)*uNight*(.20+.25*step(.35,hash(vec2(floor(uTime*9.),sd))))*step(.45,sd); } }
    if(t2<t){ float m=min(bar(p2,vec2(-sx-.55,.04),vec2(-sx+.35,.62),.035),min(bar(p2,vec2(-sx+.35,.62),vec2(-sx+.62,.18),.022),bar(p2,vec2(-sx-.32,.20),vec2(-sx-.02,-.02),.022))); if(m<0.){ t=t2; h.z=t2; alb=vec3(.24,.15,.085); emit=vec3(0.); } }
    vec3 w=vW+V*(t/d.z); float in_=exp(-h.z*.62)*(.45+.55*smoothstep(top+1.,o.y*.4,h.y)), ember=uNight*step(.45,sd)*.16/(1.+dot(h.xz-vec2(sx+(sx>0.?-1.35:1.35),1.4),h.xz-vec2(sx+(sx>0.?-1.35:1.35),1.4)));
    vec3 L=(air*.36+sun*.07+lampAt(vW.xz+N.xz*2.)*.55+vec3(.05,.055,.085)*uNight)*in_+vec3(1.,.66,.32)*ember+blasts(w)*.8+beams(w); L*=1.-.35*smoothstep(.22,.0,g); /* dust still hangs in the edge */
    float fresh=1.-smoothstep(.3,3.5,uTime-vB.w); return mix(alb*L+emit,skin*vec3(.30,.27,.23),fresh*.45);
  }
  void main(){
    float foot=fwidth(vP.x)+fwidth(vP.y); /* metres per pixel, before any branch */
    vec3 to=vW-cameraPosition; float dist=length(to); vec3 V=to/dist, col, air=uAmbUp+uSunCol*.30*(1.-uNight)+vec3(.75,.8,1.)*uFlash*.4; vec3 N=vec3(-vH.x,0.,-vH.y);
    if(vC.w>99.){ col=broken(V,N,air,foot,dist); } else if(vH.z<.5){
      float W=vB.x, H=vB.y, sd=vB.z, px=max(foot,.004)*.6, age=uTime-vB.w; vec2 q=vP;
      /* the room: across, up, into the shop. K = which of four shops: groceries, clothes, a bar, pictures. Half of them have shelves that came down, half of the rest a tube that cannot decide */
      vec3 d=vec3(-V.x*vH.y+V.z*vH.x, V.y, max(.03,V.x*vH.x+V.z*vH.y)); d.x=abs(d.x)<1e-4?1e-4:d.x; d.y=abs(d.y)<1e-4?1e-4:d.y; float K=floor(sd*3.999), v=fract(sd*3.999), n=hash(vec2(sd*91.,5.)), D=2.5+v;
      float tb=D/d.z, tx=((d.x>0.?W+.2:-.2)-q.x)/d.x, ty=((d.y>0.?H+.3:-.03)-q.y)/d.y, t=min(tb,min(tx,ty)), ws=px*(1.+t/dist); vec3 h=vec3(q,0.)+d*t, alb, emit=vec3(0.), hue=vC.rgb*.8+.04, wall=mix(vec3(.235,.215,.19),vec3(.13,.165,.17),step(.5,v));
      float nook=min(min(t==tx?9.:min(h.x+.2,W+.2-h.x),t==ty?9.:min(h.y+.03,H+.3-h.y)),t==tb?9.:D-h.z); /* corners are darker */
      if(t==tb){ alb=wall*mix(1.,.62,step(h.y,.95)); float y0=K<.5?.08:K<1.5?1.94:1.12, y1=K<.5?2.4:K<1.5?2.41:2.05;
        if(K<2.5&&h.y>y0&&h.y<y1) alb=goods(vec2(h.x,h.y-y0),K<1.5?wall*.75:vec3(.30,.19,.10),hue,sd,ws);
        else if(K>.5&&K<1.5){ float x=h.x/.18, c=floor(x), u=abs(x-c-.5)*.18, a=hash(vec2(c,sd*77.)), m=max(max(.55+.6*a-h.y,h.y-1.72+u*.8),u-.04-.045*smoothstep(1.65,.9,h.y)); /* clothes on a rail */ alb=mix(alb,mix(mix(vec3(.38,.34,.29),vec3(.07,.085,.10),step(.55,a)),hue,step(.68,fract(a*17.)))*(.55+.45*smoothstep(.085,.0,u)),smoothstep(ws,-ws,m)*step(.18,fract(a*5.))); alb=mix(alb,vec3(.42),smoothstep(ws,-ws,abs(h.y-1.77)-.013)); }
        else if(K>2.5){ float x=h.x/1.55+v, c=floor(x); vec2 u=vec2((x-c-.5)*1.55,h.y-1.5); float a=hash(vec2(c,sd*77.)), m=max(abs(u.x)-.34-.2*a,abs(u.y)-.50); /* pictures: a sun or two over a hill */ vec3 o=mix(vec3(.50,.45,.36),hue,step(.5,a)); o=mix(o,vec3(.45,.17,.08),smoothstep(ws,-ws,length(u-vec2(.1-.2*a,.14))-.13-.05*a)); o=mix(o,vec3(.08,.13,.14),smoothstep(ws,-ws,u.y+.12+.35*u.x*(a-.4)+.05*sin(u.x*7.))); alb=mix(alb*(1.-.35*smoothstep(.22,0.,m)),mix(vec3(.045),o,smoothstep(ws,-ws,m+.04)),smoothstep(ws,-ws,m)); } }
      else if(t==ty){ if(d.y>0.) alb=vec3(.085,.085,.09); else { vec2 g=abs(fract(h.xz/vec2(.62,K<1.5?.62:.19))-.5); alb=mix(vec3(.13,.115,.10),vec3(.085,.095,.10),step(.5,n))*(1.-.35*smoothstep(.485-ws,.495,max(g.x*step(K,1.5),g.y)));
        float den=smoothstep(2.3,.0,h.z); vec3 a=shard(h.xz*3.6+sd*7.,den*.55,sd,V,ws*3.6), b=shard(h.xz*11.,den*.8,sd,V,ws*11.); a=a.x>.01?a:b*clamp(1.6-ws*45.,.25,1.); alb=mix(alb,alb*.7+vec3(.10,.15,.16),a.x); alb+=vec3(.55,.72,.76)*a.x*(a.y*.55+a.z*1.6); } }
      else alb=wall*mix(1.,.62,step(h.y,.95))*(1.-.4*smoothstep(ws*2.,0.,abs(h.y-.95)-.01));
      /* what stands in the middle of the room: a counter, busts for clothes, an armchair */
      float t1=1.5/d.z, t2=.85/d.z, m=1.; vec2 p=q+d.xy*t1; vec3 o=vec3(.16,.105,.07); if(t1<t){ float cx=W*(.36+.3*n);
        if(K<.5||(K>1.5&&K<2.5)){ float w=K<.5?.75:W*.27; m=min(max(abs(p.x-cx)-w,p.y-.98),max(abs(p.x-cx)-w-.07,abs(p.y-1.0)-.035)); o=p.y>.96?vec3(.40,.37,.32):o*(1.-.4*step(.93,fract((p.x-cx)*2.2)))*(.7+.5*p.y); }
        else if(K<1.5){ float x=abs(p.x-cx)-W*.17; vec2 u=vec2(x,p.y-1.18); m=min(min(length(u*vec2(1.5,1.))-.27,max(abs(x)-.15-.10*smoothstep(-.1,-.45,u.y),abs(u.y+.28)-.2)),min(max(abs(x)-.016,abs(p.y-.4)-.4),max(abs(x)-.17,p.y-.03))); o=mix(vec3(.36,.32,.27),hue,step(.5,v)*step(u.y,.12)); }
        else { vec2 u=vec2(abs(p.x-cx),p.y); m=min(max(u.x-.42,abs(u.y-.52)-.36),max(u.x-.52,abs(u.y-.34)-.22))-.05; o=mix(vec3(.24,.085,.05),vec3(.07,.13,.12),step(.5,v))*(.65+.5*step(.47,u.y)*step(u.x,.46)); }
        o*=.72+.4*smoothstep(.0,-.09,m); if(m<0.){ t=t1; h=vec3(p,1.5); alb=o; emit=vec3(0.); nook=9.; } }
      p=q+d.xy*t2; float fl=step(.42,hash(vec2(floor(uTime*13.),sd)))*step(.30,fract(uTime*.23+sd))*step(.4,age), bar_=step(1.5,K)*step(K,2.5), lit=uNight*mix(step(.5,n)*(.3+.7*fl),.8,bar_); vec3 lc=mix(vec3(.60,.76,1.),vec3(1.,.62,.32),bar_), at=vec3(W*.5,H-.6,.85);
      if(t2<t){ m=1.; if(n<.5){ /* a shelf that came down, leaning, its upper side lighter, and the rail it hung on */ vec2 u=vec2(v>.5?W-p.x:p.x,p.y), c=u-vec2(W*(.16+.4*fract(v*2.)*.5),H*.66), e=vec2(W*.34,.14-H*.66); float l=length(e); e/=l; float a=dot(c,e), b=c.y*e.x-c.x*e.y; m=max(abs(a-l*.5)-l*.5,abs(b)-.055); o=vec3(.27,.185,.12)*(b>.0?1.25:.55); float r=bar(u,vec2(W*.40,H*.95),vec2(W*.72,.5),.016); if(r<m){ m=r; o=vec3(.30); } } if(m<0.){ t=t2; h=vec3(p,.85); alb=o; emit=vec3(0.); nook=9.; }
        if(bar_>.5){ /* lamps over the counter */ float x=p.x/W*3., c=floor(x), u=abs(x-c-.5)*W/3., y=p.y-H+.75; if(c>-1.&&c<3.&&hash(vec2(c,sd*7.))>.25){ if(max(u-.05-.42*(.16-y),abs(y-.08)-.08)<0.||max(u-.007,-y)<0.){ t=t2; alb=vec3(.05); emit=vec3(0.); } if(max(u-.07,abs(y+.012)-.022)<0.){ t=t2; alb=vec3(.5); emit=lc*2.2*lit; } } }
        else if(n>.5){ vec2 c0=vec2(W*(.62+.12*v),H+.2), c1=c0+vec2(.18,-.75), c2=c1+vec2(-.95,-.34); at=vec3(c2+vec2(.4,.1),.85); if(bar(p,c0,c1,.012)<0.){ t=t2; alb=vec3(.03); emit=vec3(0.); } if(bar(p,c1,c2,.030)<0.){ t=t2; alb=vec3(.5); emit=lc*1.1*lit*fl; } } }
      vec3 w=vW+V*t, r=h-at, near=lampAt(vW.xz+N.xz*2.5); near=mix(vec3(dot(near,vec3(.3,.55,.15))),near,.45); if(bar_>.5) r.x*=.45; float in_=exp(-h.z*.36)*(.5+.5*smoothstep(-.2,.9,h.y)*smoothstep(H+1.4,H*.4,h.y));
      vec3 L=((air*.72+near*.8+vec3(.075,.08,.10)*uNight)*in_+lc*lit*.42/(1.+dot(r,r)*.8)+vec3(.030,.027,.024)*uNight)*(.5+.5*smoothstep(0.,.7,nook))+blasts(w)+beams(w);
      col=alb*L+emit;
      /* glass that stayed in the frame */
      float e=max(max(.85*teeth(q.x*1.35+sd*9.,sd)-(H-q.y),.46*teeth(q.x*1.7+sd*5.,sd+1.)-q.y),max(.62*teeth(q.y*1.15+sd*3.,sd+2.)-q.x,.62*teeth(q.y*1.25+sd,sd+3.)-(W-q.x))), g=smoothstep(-px,px,e);
      if(g>0.){ vec3 R=reflect(V,N); float f=.10+.90*pow(1.-max(0.,-dot(V,N)),3.); vec3 env=mix(uSkyHor,uSkyTop,smoothstep(0.,.55,max(R.y,0.)))*(1.+.8*(1.-uNight))+lampAt(vW.xz+R.xz*7./max(.15,abs(R.y)+.1))*.5; float rim=smoothstep(.030+px,.0,e), cr=smoothstep(px*1.2,0.,abs(fract((q.x*.8+q.y)*1.9+sd*7.)-.5)/1.9)*.35;
        vec3 edge=air*.65+lampAt(vW.xz+N.xz)*.75+vec3(.05,.07,.10)*uNight; edge=mix(vec3(dot(edge,vec3(.3,.55,.15))),edge,.4); col=mix(col,col*.62+env*f+vec3(.62,.90,1.)*edge*(.08+rim*.55+cr),g); }
      float b=min(min(q.x,W-q.x),min(q.y+.04,H-q.y)); col=mix(col,vec3(.05,.05,.07)*(air+lampAt(vW.xz+N.xz)),smoothstep(.055+px,.055-px,b)*.9);
    } else { /* splinters on the pavement: thick under the window, thinner towards the road */
      if(uMirror>.5||dist>70.) discard; float away=clamp(vP.y/2.8,0.,1.), end=smoothstep(0.,.5,min(vP.x+.4,vB.x+.4-vP.x)), w=foot*.5; vec3 a=shard(vP*4.4,mix(.34,.0,sqrt(away))*end,vB.z,V,w*4.4), b=shard(vP*(dist<26.?12.:4.),mix(.80,.03,sqrt(away))*end,vB.z,V,w*6.); a=a.x>.3?a:b; if(a.x<.3) discard;
      vec3 l=air*.55+lampAt(vW.xz)*.8+vec3(.05,.06,.09)*uNight+blasts(vW)*.5+beams(vW)*.4; col=mix(vec3(dot(l,vec3(.3,.55,.15))),l,.55)*vec3(.72,.88,.92)*(.32+.50*a.y+2.6*a.z); }
    float fog=1.-exp(-pow(dist*uFogDen,1.25)*exp(-max(0.,vW.y-uMirrorY)*uFogH)); vec3 fc=mix(uSkyHor,uSkyTop,smoothstep(.0,.6,V.y))+uGlowCol*exp(-max(0.,V.y)*7.)*.42*uNight+uMist*pow(max(0.,dot(V,uSunDir)),6.)+uFlash*.4; gl_FragColor=vec4(max(mix(col,fc,clamp(fog,0.,.97)),0.),1.);
  }`;
