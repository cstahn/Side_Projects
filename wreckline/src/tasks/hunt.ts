/**
 * THE HUNT: what makes the finds of collect.ts something one can look for on purpose.
 *
 *   near        the open find within 120 m that the display points at (name, metres, above or below). Free roam only, never during a job.
 *   markers     within 50 m small real things say "here": a painted arrow on the ground, a work lamp that blinks, a balloon on a string. No light columns.
 *   prizes      10, 20 and all of a district: a paint, a horn, and something silly and big that stands in the district and also rides on the roof.
 *   book()      the four districts for the page on the map screen (ui/screens/map.ts)
 *
 * What is won follows from save.found, so older saves have their prizes at once. The chosen horn and roof figure are kept in save.tally (`horn`, `roof`: 1 to 4, 0 = none).
 * Everything big is one draw call and is only there when it was won and is near enough.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Game } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { DistrictId, V3, Vehicle } from '../core/types';
import { headingFwd } from '../core/math';
import { SEA_Y } from '../world/districts/plan';
import { Kind } from '../render/kinds';
import type { Collect, CollectKind, Collectible } from './collect';
import { navOf, type Nav } from '../rivals/nav';
import { paintOf } from './economy';
import { dress, type Gear } from './gear';

export const DISTRICTS: readonly DistrictId[] = ['glasshouse', 'rustwater', 'redrock', 'candy'];
export const PLACE: Record<DistrictId, string> = { glasshouse: 'Glasshouse', rustwater: 'Rustwater', redrock: 'Redrock', candy: 'Candy Coast' };
/** Finds in one district for the paint and for the horn. The big one takes all of them. */
export const STEPS = [10, 20] as const;
/** Metres: the display begins to point, it lets go again, the markers in the world come up. */
export const SENSE = 120, LOSE = 135, SHOW = 50;

type Note = readonly [at: number, sound: string, rate: number, vol: number];
interface Loot { paint: { name: string; a: string; b: string }; horn: { name: string; tune: readonly Note[] }; big: { name: string; line: string; /** Where it stands: metres, and how high above the ground or the water. */ at: readonly [number, number, number]; size: number; turn: number } }
export const LOOT: Record<DistrictId, Loot> = {
  glasshouse: { paint: { name: 'Lift Music', a: '#2f4d59', b: '#d9d5cb' }, horn: { name: 'Doors Closing', tune: [[0, 'musicbox', 1.5, 1], [0.32, 'musicbox', 1.19, 1]] }, big: { name: 'Goldfish, Large', line: 'It swims over the towers now', at: [118, 62, -140], size: 7, turn: 0.7 } },
  rustwater: { paint: { name: 'Harbour Master', a: '#1f4a43', b: '#c87a22' }, horn: { name: "Ship's Horn", tune: [[0, 'horn_truck', 0.46, 1.3], [0.03, 'horn_truck', 0.55, 1]] }, big: { name: 'Duck, Harbour Size', line: 'It floats in the harbour now', at: [-955, -1.9, 330], size: 6, turn: -1.9 } },
  redrock: { paint: { name: 'Sunburn', a: '#8d3b20', b: '#d6c29b' }, horn: { name: 'Stubborn Mule', tune: [[0, 'horn_b', 1.62, 1], [0.24, 'horn_b', 0.8, 1.1]] }, big: { name: 'Cactus with a Hat', line: 'It watches the quarry now', at: [640, 0, -600], size: 6.5, turn: 2.4 } },
  candy: { paint: { name: 'Two Scoops', a: '#d9a9ab', b: '#7fb0a2' }, horn: { name: 'Ice Cream Van', tune: [[0, 'musicbox', 1.33, 1], [0.17, 'musicbox', 1.33, 1], [0.34, 'musicbox', 1.68, 1], [0.6, 'musicbox', 1.0, 1]] }, big: { name: 'Flamingo, Inflatable', line: 'It sits off the beach now', at: [210, -0.35, 925], size: 6, turn: 0.5 } },
};
export type PrizeKind = 'paint' | 'horn' | 'big';
export interface Prize { kind: PrizeKind; need: number; name: string; won: boolean; /** On the car right now. */ on: boolean }
export interface Page { id: DistrictId; name: string; found: number; total: number; /** Still open, by kind. Secret places are counted on their own. */ left: Record<CollectKind | 'secret', number>; prizes: Prize[] }
export interface Near { item: Collectible; name: string; dist: number; /** Metres it lies above (+) or below (-) the car. */ up: number }

const secret = (c: Collectible): boolean => !!(c as { secret?: boolean }).secret;
const WORD: Record<CollectKind, string> = { billboard: 'Billboard', gate: 'Gate', jump: 'Big jump' };
/** What it is called on the display. Most billboards have no name. */
export const nameOf = (c: Collectible): string => c.name ?? WORD[c.kind];

// ------------------------------------------------------------------ what it looks like
const V = (x: number, y: number, z: number): V3 => ({ x, y, z });
const ball = (x: number, y: number, z: number, a: number, b = a, c = a, turn = 0): THREE.BufferGeometry => new THREE.SphereGeometry(1, 16, 12).scale(a, b, c).rotateX(turn).translate(x, y, z);
const vinyl = (g: THREE.BufferGeometry, color: number, gloss = 170): THREE.BufferGeometry => dress(g, () => [color, Kind.PAINT, gloss, 0]);
const tube = (p: [number, number, number][], r: number): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), 14, r, 10);
/** Party things of soft vinyl, about two units long, nose to -Z, standing on y = 0. The big one and the one on the roof are the same model. */
const FIGURE: Record<DistrictId, () => THREE.BufferGeometry[]> = {
  rustwater: () => [vinyl(ball(0, 0.62, 0.1, 0.86, 0.62, 1.12), 0xf0b810), vinyl(ball(0, 0.98, 1.05, 0.34, 0.2, 0.42, 0.7), 0xf0b810), vinyl(ball(0, 1.52, -0.62, 0.55), 0xf0b810), vinyl(ball(0, 1.42, -1.2, 0.3, 0.09, 0.32), 0xe0641a), ...[-1, 1].flatMap((s) => [vinyl(ball(s * 0.84, 0.72, 0.2, 0.14, 0.34, 0.62, 0.15), 0xe3a90c), vinyl(ball(s * 0.27, 1.68, -1.06, 0.085), 0x101010, 230)])],
  glasshouse: () => [vinyl(ball(0, 1, 0, 0.56, 0.7, 1.12), 0xe2701a), vinyl(ball(0, 0.78, -0.12, 0.5, 0.52, 0.94), 0xf0c896), vinyl(ball(0, 1.72, 0.1, 0.06, 0.36, 0.56, -0.3), 0xd9581a), vinyl(ball(0, 1.42, 1.42, 0.07, 0.5, 0.3, -0.8), 0xd9581a), vinyl(ball(0, 0.58, 1.42, 0.07, 0.5, 0.3, 0.8), 0xd9581a), vinyl(new THREE.TorusGeometry(0.15, 0.06, 8, 14).translate(0, 0.92, -1.1), 0xd9581a), ...[-1, 1].flatMap((s) => [vinyl(ball(s * 0.44, 1.2, -0.66, 0.2), 0xf4f2ec, 220), vinyl(ball(s * 0.56, 1.2, -0.78, 0.1), 0x101010, 235), vinyl(ball(s * 0.66, 0.78, 0.05, 0.3, 0.05, 0.24, 0.3), 0xd9581a)])],
  redrock: () => [vinyl(new THREE.CapsuleGeometry(0.42, 1.7, 6, 14).translate(0, 1.2, 0), 0x3f7a42), vinyl(tube([[0.3, 1.0, 0], [0.8, 1.02, 0], [0.92, 1.4, 0], [0.92, 1.75, 0]], 0.2), 0x3f7a42), vinyl(ball(0.92, 1.76, 0, 0.2), 0x3f7a42), vinyl(tube([[-0.3, 1.35, 0], [-0.74, 1.36, 0], [-0.86, 1.7, 0], [-0.86, 1.95, 0]], 0.18), 0x3f7a42), vinyl(ball(-0.86, 1.96, 0, 0.18), 0x3f7a42), vinyl(ball(0, 2.36, 0, 1.02, 0.1, 1.02), 0xc9973f, 60), vinyl(new THREE.ConeGeometry(0.44, 0.62, 16).translate(0, 2.68, 0), 0xc9973f, 60), vinyl(new THREE.TorusGeometry(0.4, 0.06, 6, 18).rotateX(Math.PI / 2).translate(0, 2.46, 0), 0xa3281c), vinyl(ball(0, 1.56, -0.42, 0.24, 0.07, 0.08), 0x1c1410), ...[-1, 1].flatMap((s) => [vinyl(ball(s * 0.15, 1.86, -0.38, 0.09), 0xf4f2ec, 220), vinyl(ball(s * 0.15, 1.85, -0.45, 0.045), 0x101010, 235)])],
  candy: () => [vinyl(new THREE.TorusGeometry(0.92, 0.36, 12, 24).rotateX(Math.PI / 2).translate(0, 0.36, 0.2), 0xdd6a8e), vinyl(tube([[0, 0.4, -0.7], [0, 1.0, -1.05], [0, 1.6, -0.85], [0, 2.1, -0.72], [0, 2.3, -1.02]], 0.19), 0xdd6a8e), vinyl(ball(0, 2.26, -1.08, 0.28, 0.26, 0.32), 0xdd6a8e), vinyl(ball(0, 2.1, -1.42, 0.12, 0.13, 0.26, -0.5), 0xf0e2d2), vinyl(ball(0, 1.93, -1.56, 0.09, 0.14, 0.1), 0x17130f), vinyl(ball(0, 0.92, 1.2, 0.3, 0.36, 0.3, 0.5), 0xe58aa6), ...[-1, 1].map((s) => vinyl(ball(s * 0.24, 2.36, -1.14, 0.055), 0x101010, 235))],
};
/** Paint on the ground, 3.4 m long, head to -Z. */
function arrowPaint(): THREE.BufferGeometry {
  const s = new THREE.Shape(); ([[-0.24, -1.3], [0.24, -1.3], [0.24, 0.2], [0.72, 0.2], [0, 1.3], [-0.72, 0.2], [-0.24, 0.2]] as const).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return dress(new THREE.ShapeGeometry(s).scale(1.3, 1.3, 1).rotateX(-Math.PI / 2), () => [0xd8cfae, Kind.MATTE, 40, 0]);
}
/** The amber lamp from the edge of a building site. Its foot is nearly black, so that only the glass changes when the whole thing is dimmed. */
const workLamp = (): THREE.BufferGeometry => mergeGeometries([dress(new THREE.BoxGeometry(0.34, 0.26, 0.2).translate(0, 0.13, 0), () => [0x221d10, Kind.MATTE, 60, 0]), dress(new THREE.SphereGeometry(0.13, 12, 8).scale(1, 1.1, 0.7).translate(0, 0.38, 0), () => [0xffa21c, Kind.GLOW, 200, 110])])!;
/** A red balloon that somebody has tied to a brick. */
const balloon = (): THREE.BufferGeometry => mergeGeometries([vinyl(ball(0, 3.5, 0, 0.36, 0.45, 0.36), 0xc22318, 215), vinyl(new THREE.ConeGeometry(0.07, 0.12, 8).translate(0, 3.02, 0), 0xa01c12), dress(new THREE.BoxGeometry(0.018, 2.9, 0.018).translate(0, 1.5, 0), () => [0xe6e2d6, Kind.MATTE, 20, 0]), dress(new THREE.BoxGeometry(0.24, 0.12, 0.12).translate(0, 0.06, 0), () => [0x8a4a34, Kind.MATTE, 20, 0])])!;

type Mark = 'arrow' | 'lamp' | 'balloon'; const MANY: Record<Mark, number> = { arrow: 6, lamp: 6, balloon: 3 };
interface Spot { mark: Mark; p: V3; m: THREE.Matrix4 }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), DOWN = V(0, -1, 0);

export class Hunt {
  near: Near | null = null; private hint: Near = { item: null!, name: '', dist: 0, up: 0 }; private look = 0; private heard = new Map<string, number>(); private close: Collectible[] = [];
  private spots = new Map<string, Spot[]>(); private meshes = new Map<string, THREE.InstancedMesh>(); private t = 0; private hooked = false; private tune: { at: number; n: Note }[] = [];
  constructor(private g: Game, private finds: Collect) { g.events.on('honk', (e) => { if (e.v === g.vehicles.player) this.honk(); }); g.events.on('runStart', () => { this.near = null; this.heard.clear(); this.tune.length = 0; }); }

  // ---------------------------------------------------------------- prizes
  private pick(k: 'horn' | 'roof'): number { return this.g.save.d.tally?.[k] ?? 0; }
  private choose(k: 'horn' | 'roof', n: number): void { (this.g.save.d.tally ??= {})[k] = n; this.g.save.touch(); }
  private needs(total: number): number[] { return [Math.min(STEPS[0], total), Math.min(STEPS[1], total), total]; }
  /** Called once for every new find, when it is already counted: what it won, or null. The best prize only. */
  won(d: DistrictId, found: number, total: number): { name: string; line: string } | null {
    if (total < 1) return null; const n = this.needs(total), i = DISTRICTS.indexOf(d) + 1, L = LOOT[d];
    if (found === n[2] && total > STEPS[1]) { this.choose('roof', i); return { name: L.big.name.toUpperCase(), line: `${L.big.line}. A small one rides on your roof` }; }
    if (found === STEPS[1]) { this.choose('horn', i); return { name: L.horn.name.toUpperCase(), line: 'New horn. LIGHTS sounds it' }; }
    if (found === STEPS[0]) return { name: L.paint.name.toUpperCase(), line: 'New paint, and the map shows every find here' }; return null;
  }
  /** Ten found: from then on the map shows all the others of that district. Looked up again only when something was found. */
  shows(c: Collectible): boolean { const k = this.finds.list.length * 1000 + this.g.save.d.found.length; if (k !== this.knownAt) { this.knownAt = k; for (const d of DISTRICTS) this.known[d] = this.finds.byDistrict(d).found >= STEPS[0]; } return !!this.known[this.finds.home(c)]; }
  private knownAt = -1; private known: Partial<Record<DistrictId, boolean>> = {};
  /** The next open find of a district: the nearest by road from here, one at the end of a long detour comes later. */
  next(d: DistrictId, p: V3): Collectible | null {
    const nav = navOf(this.g.world as never), R = this.reach; if (nav && (R?.nav !== nav || Math.hypot(R.g.x - p.x, R.g.z - p.z) > 5)) { const g = nav.goal(p, 14); this.reach = { nav, g, F: nav.field(g) }; } /* one look at the roads serves all four cards of the page */
    const Q = nav ? this.reach : null; let best: Collectible | null = null, bd = 1e9; for (const c of this.finds.list) { if (this.finds.found(c.id) || this.finds.home(c) !== d) continue; const air = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (air >= bd) continue; const m = Q ? Q.nav.distance(Q.F, Q.g, c.pos) : air; if (m < bd) { bd = m; best = c; } } return best;
  }
  private reach: { nav: Nav; g: ReturnType<Nav['goal']>; F: Float32Array } | null = null;
  private pages: Page[] | null = null;
  /** The four districts, filled in anew each time. */
  book(): Page[] {
    const F = this.finds, save = this.g.save.d, car = save.car, now = paintOf(save, car), B = (this.pages ??= DISTRICTS.map((id) => ({ id, name: PLACE[id], found: 0, total: 0, left: { billboard: 0, gate: 0, jump: 0, secret: 0 }, prizes: [] })));
    for (const p of B) { p.found = p.total = p.left.billboard = p.left.gate = p.left.jump = p.left.secret = 0; }
    for (const c of F.list) { const p = B[DISTRICTS.indexOf(F.home(c))]; if (!p) continue; p.total++; if (F.found(c.id)) p.found++; else p.left[secret(c) ? 'secret' : c.kind]++; }
    B.forEach((p, i) => { const n = this.needs(p.total), L = LOOT[p.id], got = (k: number): boolean => p.total > 0 && p.found >= n[k]; p.prizes = [{ kind: 'paint', need: n[0], name: L.paint.name, won: got(0), on: got(0) && now.a === L.paint.a }, { kind: 'horn', need: n[1], name: L.horn.name, won: got(1), on: got(1) && this.pick('horn') === i + 1 }, { kind: 'big', need: n[2], name: L.big.name, won: got(2), on: got(2) && this.pick('roof') === i + 1 }]; });
    return B;
  }
  /** Put a prize on the car, or take it off again. The paint is a respray for the car that is chosen in the garage; its own colours are free there. */
  use(d: DistrictId, kind: PrizeKind): boolean {
    const p = this.book().find((q) => q.id === d)?.prizes.find((q) => q.kind === kind); if (!p?.won) return false; const i = DISTRICTS.indexOf(d) + 1, save = this.g.save.d;
    if (kind === 'paint') { const L = LOOT[d].paint, n = (h: string) => parseInt(h.slice(1), 16), v = this.g.vehicles.player; save.paint[save.car] = { ...paintOf(save, save.car), a: L.a, b: L.b }; this.g.save.touch(); if (v?.def.id === save.car) { v.paint = n(L.a); v.paint2 = n(L.b); } return true; }
    this.choose(kind === 'horn' ? 'horn' : 'roof', p.on ? 0 : i); if (kind === 'horn' && !p.on) this.honk(); return true;
  }
  /** Where the big one of a district stands. */ place(d: DistrictId): V3 { const [x, , z] = LOOT[d].big.at; return V(x, this.g.world.groundY(x, z), z); }
  private hornOf(): readonly Note[] | null { const i = this.pick('horn'); return i > 0 ? LOOT[DISTRICTS[i - 1]]?.horn.tune ?? null : null; }
  /** While driving the notes come with the steps of the game. In a menu nothing steps, so there they are played by the clock on the wall, at once. */
  private honk(): void { const T = this.hornOf(), g = this.g; if (!T) return; if (!g.playing || g.paused) { this.tune.length = 0; for (const [at, s, rate, vol] of T) setTimeout(() => g.audio?.play(s, { rate, vol }), at * 1000); return; } if (this.tune.length) return; for (const n of T) this.tune.push({ at: this.t + n[0], n }); }

  // ---------------------------------------------------------------- looking
  /** Free roam with nothing else to do. */
  private get free(): boolean { const g = this.g, v = g.modes?.view; return !!v && v.mode === 'roam' && v.timeLeft === null && v.phase === 'play' && !v.race && !v.crash && !g.tasks?.current; }
  step(): void {
    const g = this.g, me = g.vehicles.player; if ((this.look -= 1 / 60) > 0 || !me) return; this.look = 0.15; this.close.length = 0;
    if (!this.free || me.wrecked) { this.near = null; return; }
    let best: Collectible | null = null, bd = SENSE; const was = this.near?.item;
    for (const c of this.finds.list) {
      const x = Math.abs(c.pos.x - me.pos.x), z = Math.abs(c.pos.z - me.pos.z); if (x > LOSE || z > LOSE || this.finds.found(c.id)) continue; const d = Math.hypot(x, z, (c.pos.y - me.pos.y) * 1.5);
      if (d < SHOW + 15 && this.close.length < 3) this.close.push(c); const k = c === was ? d - 25 : d; /* two of them near each other: the sign does not jump to and fro */ if (d < (c === was ? LOSE : SENSE) && k < bd) { bd = k; best = c; }
    }
    if (!best) { this.near = null; return; } const n = this.hint; n.item = best; n.name = nameOf(best); n.dist = Math.hypot(best.pos.x - me.pos.x, best.pos.z - me.pos.z); n.up = best.pos.y - me.pos.y; this.near = n;
    if (best !== was) { const now = g.time.now, last = this.heard.get(best.id) ?? -999; if (now - last > 60) { g.audio?.play('musicbox', { vol: 0.45, rate: 1.78 }); this.tune.push({ at: this.t + 0.14, n: [0, 'musicbox', 2.37, 0.35] }); } this.heard.set(best.id, now); }
  }

  // ---------------------------------------------------------------- drawing
  /** Height of whatever lies there, looking down from just above the find: roofs, decks and tunnels count, not the land below them. */
  private floor(x: number, z: number, y: number): number { const g = this.g, h = g.physics?.ray(V(x, y + 3, z), DOWN, 9, Layer.WORLD); return h ? y + 3 - h.dist : Math.abs(g.world.groundY(x, z) - y) < 5 ? g.world.groundY(x, z) : y; }
  private lay(mark: Mark, c: Collectible, x: number, z: number, dir: V3): Spot {
    const y = this.floor(x, z, c.pos.y), p = V(x, y, z), m = new THREE.Matrix4(), rise = (ax: number, az: number): number => { const a = this.floor(x + ax, z + az, y), b = this.floor(x - ax, z - az, y), k = (a - b) / 2; return Math.abs(k) < 0.9 ? k : 0; };
    if (mark === 'arrow') { X.set(-dir.z, rise(-dir.z, dir.x), dir.x); Z.set(-dir.x, -rise(dir.x, dir.z), -dir.z); Y.crossVectors(Z, X).normalize(); Z.normalize(); X.crossVectors(Y, Z); m.makeBasis(X, Y, Z).setPosition(x, y + 0.05, z); } else m.makeRotationY(Math.atan2(-dir.x, -dir.z)).setPosition(x, y, z);
    return { mark, p, m };
  }
  /** Worked out once per find, the first time somebody comes near. */
  private spotsOf(c: Collectible): Spot[] {
    let L = this.spots.get(c.id); if (L) return L; L = []; this.spots.set(c.id, L); const f = headingFwd(V(0, 0, 0), c.heading ?? 0), at = (mark: Mark, a: number, s: number, back = false): void => { L!.push(this.lay(mark, c, c.pos.x + f.x * a - f.z * s, c.pos.z + f.z * a + f.x * s, back ? V(-f.x, 0, -f.z) : f)); };
    if (c.kind === 'billboard') at('balloon', 0.6, 2.6); else if (c.kind === 'jump') { if (c.heading !== undefined) { at('arrow', -8, 0); at('arrow', -13, 0); } at('lamp', -2, 3.4); at('lamp', -2, -3.4); }
    else { const w = (c.width ?? 7) / 2 + 0.5; at('lamp', 0, Math.min(w, 5)); at('lamp', 0, -Math.min(w, 5)); if (c.heading !== undefined) { at('arrow', -7, 0); at('arrow', 7, 0, true); } } return L;
  }
  private mesh(key: string, make: () => THREE.BufferGeometry, n: number, shadow = false): THREE.InstancedMesh {
    let m = this.meshes.get(key); if (m) return m; const g = this.g; m = new THREE.InstancedMesh(make(), g.gfx.material('prop'), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, C.set(0xffffff)); m.instanceColor!.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.name = 'hunt-' + key; g.gfx.scene.add(m); if (shadow) g.gfx.castShadow(m); this.meshes.set(key, m); return m;
  }
  private figure(key: string, d: DistrictId): THREE.InstancedMesh { return this.mesh(key, () => mergeGeometries(FIGURE[d]())!, 1, true); }
  private put(m: THREE.InstancedMesh, k = 1): void { m.setMatrixAt(m.count, M); m.setColorAt(m.count, C.setScalar(k)); m.count++; }
  /** Every picture, from the toolbox of the side jobs. */
  private draw(G: Gear, alpha: number): void {
    const g = this.g, me = g.vehicles.player; for (const m of this.meshes.values()) m.count = 0; const lit = this.t % 1.5 < 0.55;
    for (const c of this.close) { const d = Math.hypot(c.pos.x - me.pos.x, c.pos.z - me.pos.z), k = Math.min(1, (SHOW + 12 - d) / 10); if (k <= 0 || this.finds.found(c.id)) continue;
      for (const s of this.spotsOf(c)) { const m = this.mesh(s.mark, s.mark === 'arrow' ? arrowPaint : s.mark === 'lamp' ? workLamp : balloon, MANY[s.mark]); if (m.count >= MANY[s.mark]) continue; M.copy(s.m); if (s.mark === 'balloon') M.multiply(TILT.makeRotationFromEuler(SWAY.set(Math.sin(this.t * 0.9 + s.p.x) * 0.07, 0, Math.cos(this.t * 0.7 + s.p.z) * 0.09))); M.scale(S.setScalar(k)); this.put(m, s.mark === 'lamp' && !lit ? 0.12 : 1); if (s.mark === 'lamp' && lit) G.halo(s.p, 0xffa21c, 0.9, 0.5 * k, 0.38); } }
    // the big ones, for those who have found everything
    if (this.bigT <= this.t) { this.bigT = this.t + 1; for (const d of DISTRICTS) { const n = this.finds.byDistrict(d); this.have[d] = n.total > STEPS[1] && n.found >= n.total; } }
    for (const d of DISTRICTS) { if (!this.have[d]) continue; const [x, up, z] = LOOT[d].big.at, far = Math.hypot(x - me.pos.x, z - me.pos.z); if (far > 1100) continue; const b = LOOT[d].big, t = this.t, swim = d === 'glasshouse', wet = d === 'rustwater' || d === 'candy', y = (wet ? SEA_Y : this.ground(d, x, z)) + up; M.compose(P.set(x + (swim ? Math.sin(t * 0.05) * 60 : 0), y + Math.sin(t * 0.8) * (swim ? 1.4 : wet ? 0.16 : 0), z + (swim ? Math.cos(t * 0.05) * 60 : 0)), Q.setFromEuler(SWAY.set(Math.sin(t * 0.6) * 0.03, swim ? t * 0.05 - Math.PI / 2 + Math.sin(t * 1.6) * 0.1 : b.turn, Math.cos(t * 0.7) * 0.04)), S.setScalar(b.size)); this.put(this.figure('big-' + d, d)); }
    this.roof(me, alpha); for (const m of this.meshes.values()) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
  }
  private bigT = 0; private have: Partial<Record<DistrictId, boolean>> = {}; private yOf: Partial<Record<DistrictId, number>> = {};
  private ground(d: DistrictId, x: number, z: number): number { return (this.yOf[d] ??= this.g.world.groundY(x, z)); }
  /** The small one, held on by hope. It leans against every bend a little late, like a thing full of air. */
  private lean = 0; private nod = 0;
  private roof(v: Vehicle, alpha: number): void {
    const i = this.pick('roof'), d = DISTRICTS[i - 1]; if (!d || !v || !this.have[d]) return; const car = v as Vehicle & { geom?: { clear: number } }, h = v.def.half, k = v.mods.scale;
    Q.set(v.prevRot.x, v.prevRot.y, v.prevRot.z, v.prevRot.w).slerp(Q2.set(v.rot.x, v.rot.y, v.rot.z, v.rot.w), alpha); P.set(v.prevPos.x + (v.pos.x - v.prevPos.x) * alpha, v.prevPos.y + (v.pos.y - v.prevPos.y) * alpha, v.prevPos.z + (v.pos.z - v.prevPos.z) * alpha);
    this.lean += (Math.max(-0.3, Math.min(0.3, v.ang.y * 0.16)) - this.lean) * 0.12; this.nod += (Math.min(0.16, v.speed * 0.0035) - this.nod) * 0.06;
    P.add(S.set(0, ((car.geom?.clear ?? 0.2) + h.y * 2 - 0.05) * k, h.z * 0.08 * k).applyQuaternion(Q)); Q.multiply(Q2.setFromEuler(SWAY.set(this.nod + Math.sin(this.t * 9) * 0.02, 0, this.lean))); M.compose(P, Q, S.setScalar(0.2 * k)); this.put(this.figure('roof-' + d, d));
  }
  /** Once per step of the game. */
  tick(): void {
    this.t += 1 / 60; this.step(); for (let i = this.tune.length - 1; i >= 0; i--) if (this.tune[i].at <= this.t) { const [, s, rate, vol] = this.tune.splice(i, 1)[0].n; this.g.audio?.play(s, { rate, vol }); }
    if (!this.hooked) { const T = this.g.tasks as unknown as { guests?: ((G: Gear, alpha: number) => void)[]; gear?: Gear } | undefined; if (T?.guests) { this.hooked = true; if (T.gear?.on) T.guests.push((G, a) => this.draw(G, a)); } }
  }
}
const SWAY = new THREE.Euler(), TILT = new THREE.Matrix4();
