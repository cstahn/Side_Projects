/**
 * RESERVOIR HILL set pieces. Importing this file adds the maker for anchors called
 *   damgate   the three gates of the dam go up, a wall of water runs down the spillway, over the ford of Floodgate Lane and out
 *             under the Write-Off, and takes everything that stands in it along
 */
import * as THREE from 'three';
import type { Game } from '../../core/contracts';
import type { ActorId, V3 } from '../../core/types';
import { clamp01, smooth, v3 } from '../../core/math';
import { Kind } from '../../render/kinds';
import { MAKERS, SetPiece, type Anchor } from '../setpieces';
import { DAM, SPILL, SPILL_W } from '../districts/hill-road';

/** Metres per second of the front, seconds it runs, seconds until it is dry again. speed = how fast it carries cars. */
export const FLOOD = { front: 27, hold: 9, fall: 5, speed: 21, depth: 1.9, grip: 2.6 } as const;
const ROW = 4, COLS = 6, A = v3(), B = v3(), F = v3();

class DamGate extends SetPiece {
  private path: { p: V3; d: V3; s: number }[] = []; private L = 0; private front = 0; private clock = 0; private hit = new Map<ActorId, number>(); private sprayT = 0; private said = false;
  private root: THREE.Group | null = null; private water: THREE.Mesh | null = null; private gates: THREE.Mesh | null = null; private mark: THREE.Mesh | null = null; private pos: THREE.BufferAttribute | null = null; private rowOf = new Int16Array(0);
  constructor(g: Game, a: Anchor) {
    super(g, { id: a.id, name: a.name ?? 'Dam Gate', pos: { x: 646, y: 26, z: -213 }, radius: 215, cost: 1, armed: false, fired: false, routeBreaker: false });
    // from the gates down the face, then along the spillway
    const line: V3[] = [{ x: DAM.x - 13.4, y: 47.5, z: -197 }, { x: DAM.x - 17.5, y: 44, z: -197 }, { x: DAM.x - 27, y: 32.6, z: -197 }, ...SPILL.slice(1)]; let s = 0;
    for (let i = 0; i + 1 < line.length; i++) { const p = line[i], q = line[i + 1], l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), n = Math.max(1, Math.round(l / ROW)); for (let k = 0; k < n; k++) { const t = k / n; this.path.push({ p: { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }, d: { x: (q.x - p.x) / l, y: (q.y - p.y) / l, z: (q.z - p.z) / l }, s: s + l * t }); } s += l; }
    const e = line[line.length - 1], last = this.path[this.path.length - 1]; this.path.push({ p: { ...e }, d: { ...last.d }, s }); this.L = s; this.build();
  }
  private build(): void {
    const g = this.g; if (!g.gfx?.scene) return; const n = this.path.length, V = n * COLS, P = new Float32Array(V * 3), N = new Int8Array(V * 4), C = new Uint8Array(V * 4), M = new Uint8Array(V * 4), U = new Float32Array(V * 2), D = new Uint8Array(V * 4), I: number[] = []; this.rowOf = new Int16Array(V);
    for (let i = 0; i < n; i++) for (let k = 0; k < COLS; k++) { const v = i * COLS + k, { p, d } = this.path[i], h = Math.hypot(d.x, d.z) || 1, o = ((k / (COLS - 1)) * 2 - 1) * (SPILL_W - 0.9), edge = k === 0 || k === COLS - 1; P[v * 3] = p.x - (d.z / h) * o; P[v * 3 + 1] = p.y - 0.4; P[v * 3 + 2] = p.z + (d.x / h) * o; N[v * 4 + 1] = 127; C.set([255, 255, 255, 255], v * 4); /* white water: foam at both banks, torn all over (WATER in midnight.ts, third number = how much foam) */ M.set([Kind.WATER, 235, edge ? 255 : 176, 0], v * 4); U[v * 2] = k * 0.7; U[v * 2 + 1] = this.path[i].s / 6; D.set([210, 232, 240, 14], v * 4); this.rowOf[v] = i; if (i && k) I.push(v - COLS - 1, v - COLS, v, v - COLS - 1, v, v - 1); }
    const geo = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute; geo.setAttribute('position', this.pos); geo.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); geo.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); geo.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('aCol2', new THREE.BufferAttribute(D, 4)); geo.setIndex(I);
    const root = (this.root = new THREE.Group()), mat = g.gfx.material('world'); this.water = new THREE.Mesh(geo, mat); this.water.frustumCulled = false; this.water.visible = false; root.add(this.water);
    // three steel gates that slide up between the towers, and the pink edge that says "you can set this off"
    const box = (l: [number, number, number, number, number, number, number, number, number][]): THREE.BufferGeometry => { const p: number[] = [], nn: number[] = [], c: number[] = [], m: number[] = [], ix: number[] = []; for (const [x, y, z, w, h, d, col, kind, glow] of l) { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(), q = b.attributes.position, r = b.attributes.normal; for (let i = 0; i < q.count; i++) { ix.push(ix.length); p.push(q.getX(i) + x, q.getY(i) + y, q.getZ(i) + z); nn.push(r.getX(i), r.getY(i), r.getZ(i)); c.push(col >> 16, (col >> 8) & 255, col & 255, 255); m.push(kind, 120, glow, 0); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); o.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(c), 4, true)); o.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(m), 4)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); o.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array((p.length / 3) * 4), 4)); o.setIndex(ix); return o; };
    const x = DAM.x - 15.2, gz: Parameters<typeof box>[0] = []; for (const z of [-204, -197, -190]) { gz.push([x, 50.6, z, 0.5, 7.4, 6.4, 0x5f6668, Kind.MATTE, 0]); for (const y of [48.4, 50.6, 52.8]) gz.push([x - 0.4, y, z, 0.4, 0.5, 6.4, 0x7a5a40, Kind.MATTE, 0]); gz.push([x - 0.35, 47.2, z, 0.2, 0.3, 6.2, 0xffb52e, Kind.GLOW, 150]); }
    this.gates = new THREE.Mesh(box(gz), mat); root.add(this.gates); const pk: Parameters<typeof box>[0] = [], pink = 0xff2e9a; for (const z of [-207.6, -186.4]) pk.push([x - 0.9, 50.6, z, 0.3, 8, 0.3, pink, Kind.GLOW, 240]); for (const y of [46.7, 54.6]) pk.push([x - 0.9, y, -197, 0.3, 0.3, 21, pink, Kind.GLOW, 240]); for (const zz of [-1, 1]) pk.push([646 + 0, 25.7, -213 + zz * 13, 14, 0.25, 0.3, pink, Kind.GLOW, 220]);
    this.mark = new THREE.Mesh(box(pk), mat); this.mark.visible = false; root.add(this.mark); g.gfx.castShadow(this.gates); root.name = 'damgate'; g.gfx.scene.add(root);
  }
  /** Water height above the channel floor at s metres. */
  private depthAt(s: number): number { const back = this.front - s; if (back < -1) return 0; const surge = FLOOD.depth * (1 + 0.75 * Math.exp(-back / 9)), rise = smooth(-1, 4, back), dry = 1 - smooth(FLOOD.hold, FLOOD.hold + FLOOD.fall, this.clock - s / FLOOD.front); return surge * rise * dry * (s < 24 ? 0.75 : 1); }
  protected onWarn(): void { const g = this.g; g.audio?.play('alarm', { pos: this.path[0].p, vol: 1 }); g.fx?.shake(0.12, this.info.pos); A.x = this.path[0].p.x; A.y = 50; A.z = -197; g.fx?.burst('sparks', A, { power: 1.4 }); }
  protected onAction(): void { this.front = 0; this.clock = 0; this.hit.clear(); this.said = false; if (this.water) this.water.visible = true; this.g.audio?.play('splash', { pos: this.path[0].p, vol: 1 }); this.g.fx?.shake(0.4, this.path[2].p); }
  protected move(dt: number): void {
    if (this.phase !== 'action' && this.phase !== 'landed') return; if (this.clock > FLOOD.hold + FLOOD.fall + this.L / FLOOD.front) return; this.clock += dt; const was = this.front; this.front = Math.min(this.L + 40, this.clock * FLOOD.front);
    // everything loose in the way of the front goes
    for (const r of this.path) if (r.s > was && r.s <= this.front) for (const o of [-6, 0, 6]) { const h = Math.hypot(r.d.x, r.d.z) || 1; A.x = r.p.x - (r.d.z / h) * o; A.y = r.p.y + 0.5; A.z = r.p.z + (r.d.x / h) * o; this.g.props?.smashInRadius(A, 4, 15, this.by); }
    if ((this.sprayT -= dt) <= 0 && this.front < this.L) { this.sprayT = 0.07; const r = this.at(this.front), o = (this.g.rng?.range(-1, 1) ?? 0) * SPILL_W * 0.8, h = Math.hypot(r.d.x, r.d.z) || 1; A.x = r.p.x - (r.d.z / h) * o; A.y = r.p.y + 1.6; A.z = r.p.z + (r.d.x / h) * o; B.x = r.d.x * 14; B.y = 7; B.z = r.d.z * 14; this.g.fx?.burst('water', A, { vel: B, power: 1.8, count: 16 }); this.g.fx?.burst('splash', A, { vel: B, power: 1.5 }); if (this.g.rng?.chance(0.2)) this.g.fx?.shake(0.12, A); }
    if (!this.said && this.front > this.L * 0.45) { this.said = true; this.land(this.info.pos, 1.6); this.g.audio?.play('splash', { pos: this.info.pos, vol: 1 }); }
    this.sweep(dt);
  }
  private at(s: number) { return this.path[Math.min(this.path.length - 1, Math.max(0, Math.round((s / this.L) * (this.path.length - 1))))]; }
  /** Takes cars along: speed is pulled towards the stream, they float a little, and the first blow wrecks traffic. */
  private sweep(dt: number): void {
    const list = this.g.vehicles?.list; if (!list) return; const first = this.path[0].p, end = this.path[this.path.length - 1].p;
    for (const v of list) {
      if (v.pos.x > first.x + 4 || v.pos.x < end.x - 12 || v.pos.z > -180 || v.pos.z < -236) continue; let r = this.path[0], best = 1e9; for (const q of this.path) { const d = (q.p.x - v.pos.x) ** 2 + (q.p.z - v.pos.z) ** 2; if (d < best) { best = d; r = q; } }
      const deep = this.depthAt(r.s), h = Math.hypot(r.d.x, r.d.z) || 1, off = Math.abs((v.pos.x - r.p.x) * (-r.d.z / h) + (v.pos.z - r.p.z) * (r.d.x / h)), low = v.pos.y - r.p.y; if (deep < 0.35 || off > SPILL_W + 0.6 || low > deep + 0.5) continue;
      const wet = clamp01(deep / FLOOD.depth), kg = v.def.handling.mass * v.mods.mass, k = FLOOD.grip * wet * dt, tx = r.d.x * FLOOD.speed, tz = r.d.z * FLOOD.speed; F.x = (tx - v.vel.x) * kg * k; F.y = kg * dt * 12 * wet + Math.max(0, -v.vel.y) * kg * k * 0.5; F.z = (tz - v.vel.z) * kg * k; A.x = v.pos.x; A.y = v.pos.y + 0.25; A.z = v.pos.z; this.g.vehicles.kick(v, F, A); this.g.vehicles.credit(v, this.by);
      if (!this.hit.has(v.id)) { this.hit.set(v.id, this.clock); B.x = r.d.x; B.y = 0; B.z = r.d.z; this.g.fx?.burst('splash', A, { power: 2 }); if (v.kind === 'traffic' && !v.wrecked) this.g.vehicles.wreck(v, this.by, 'setpiece', 1.6); else if (v.id !== this.by) this.g.vehicles.damage(v, A, B, 0.8); }
    }
  }
  protected onRestore(): void { this.front = this.clock = 0; this.hit.clear(); if (this.water) this.water.visible = false; if (this.gates) this.gates.position.y = 0; }
  draw(): void {
    if (this.mark) this.mark.visible = this.info.armed && Math.sin(performance.now() * 0.009) > -0.35; const lift = this.phase === 'idle' ? 0 : this.phase === 'warning' ? this.t * 2 : 6.4 * smooth(0, 1.1, this.phase === 'action' ? this.t + 0.1 : 9); if (this.gates) this.gates.position.y = lift;
    if (!this.water?.visible || !this.pos) return; const P = this.pos.array as Float32Array, uv = this.water.geometry.attributes.uv as THREE.BufferAttribute, T = this.clock; for (let i = 0; i < this.rowOf.length; i++) { const r = this.path[this.rowOf[i]], k = i % COLS, d = this.depthAt(r.s); P[i * 3 + 1] = r.p.y - 0.45 + d + (d > 0.3 ? Math.sin(r.s * 0.9 - T * 17 + k * 1.9) * 0.24 + Math.sin(r.s * 0.31 - T * 9) * 0.3 : 0) - (k === 0 || k === COLS - 1 ? 0.35 : 0); uv.setY(i, r.s / 6 - T * 3.4); } this.pos.needsUpdate = true; uv.needsUpdate = true;
  }
}
MAKERS.damgate = (a) => (g) => new DamGate(g, a);
