/**
 * THE FEED: pods that drive through the focus of a crash site and do not brake. Paths find themselves: every traffic lane that passes
 * near the focus, followed backwards for the run-up and forwards for the way out, plus hand-drawn `feeders` of the site.
 *
 * Before the crash only lanes that do not cross each other run (the cross traffic of a junction), so the scene is still whole when the
 * player arrives. After the crash everything runs, one car after the other into the pile, and a rush from every side when the show asks for it.
 */
import type { Game } from '../../core/contracts';
import type { V3, Vehicle } from '../../core/types';
import { clamp, headingOf, wrapPi } from '../../core/math';
import { graphLanes, type GraphLane } from '../../world/lanes';
import type { CrashSite } from '../../world/districts/data';
import { RUN } from './prices';

export interface Way { x: Float32Array; y: Float32Array; z: Float32Array; cum: Float32Array; len: number; /** Where it passes the focus. */ mid: number; h: number; /** Runs before the crash too. */ early: boolean; /** Laid by hand. */ made: boolean }
interface Pod { v: Vehicle; id: number; w: Way; s: number; want: number; off: number; to: number; honk: boolean; special: boolean; aim: number }
const DEFS = ['sedan', 'hatch', 'taxi', 'sedan', 'van', 'hatch', 'boxtruck', 'taxi', 'sedan', 'hatch'] as const, HEAVY = ['mixer', 'bus', 'tanker', 'bus'] as const;
const PAINT = [0xc9ced8, 0x2a3a8c, 0x8c1226, 0x12646b, 0x5a2a86, 0xb8472a, 0x2f6b46, 0xd9b13b, 0x3f8fd2, 0xe8ecf5];
export const paintFor = (def: string, pick: (a: readonly number[]) => number): { paint: number; paint2: number } =>
  def === 'taxi' ? { paint: 0xffb21e, paint2: 0x14141c } : def === 'bus' ? { paint: 0x12646b, paint2: 0xffb21e } : def === 'mixer' || def === 'tanker' ? { paint: 0xe8ecf5, paint2: 0xffb21e } : { paint: pick(PAINT), paint2: 0xf4f7ff };

/** Until every model is in the pack: something that can be drawn. */
export const drawable = (g: Game, def: string): string => (!g.assets?.has || g.assets.has(def) ? def : ['boxtruck', 'van', 'sedan'].find((d) => g.assets.has(d)) ?? def);

function makeWay(pts: V3[], fx: number, fz: number, made: boolean): Way {
  const n = pts.length, w: Way = { x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), cum: new Float32Array(n), len: 0, mid: 0, h: 0, early: false, made }; let best = 1e9;
  for (let i = 0; i < n; i++) { w.x[i] = pts[i].x; w.y[i] = pts[i].y; w.z[i] = pts[i].z; if (i) w.cum[i] = w.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); const d = Math.hypot(pts[i].x - fx, pts[i].z - fz); if (d < best) { best = d; w.mid = w.cum[i]; } }
  w.len = w.cum[n - 1]; for (let s = Math.max(0, w.mid - 20); s < Math.min(w.len, w.mid + 20); s += 1) { at(w, s, P); const d = Math.hypot(P.x - fx, P.z - fz); if (d < best) { best = d; w.mid = s; } } at(w, w.mid, P); w.h = headingOf(P.dx, P.dz); return w;
}
const P = { x: 0, y: 0, z: 0, dx: 0, dz: -1 };
export function at(w: Way, s: number, o: typeof P): typeof P {
  const n = w.cum.length; let i = 1; while (i < n - 1 && w.cum[i] < s) i++; const a = i - 1, l = w.cum[i] - w.cum[a] || 1, t = (s - w.cum[a]) / l; o.dx = (w.x[i] - w.x[a]) / l; o.dz = (w.z[i] - w.z[a]) / l; o.x = w.x[a] + o.dx * t * l; o.z = w.z[a] + o.dz * t * l; o.y = w.y[a] + (w.y[i] - w.y[a]) * clamp(t, 0, 1); return o;
}

/** All ways through a site, best run-ups first. Pure: used by the site checker too. */
export function findWays(world: Game['world'], site: CrashSite): Way[] {
  const L = graphLanes(world.lanes as GraphLane[]), fx = site.focus.x, fz = site.focus.z, R = site.radius * 0.7, used = new Set<number>(), out: Way[] = [], near: { l: GraphLane; d: number }[] = [];
  for (const l of L) { if (l.kind === 'turn' && l.turn !== 'straight') continue; let d = 1e9; for (let i = 0; i + 1 < l.pts.length; i++) { const a = l.pts[i], b = l.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((fx - a.x) * dx + (fz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(a.x + dx * t - fx, a.z + dz * t - fz)); } if (d < R) near.push({ l, d }); }
  near.sort((a, b) => a.d - b.d);
  for (const { l } of near) {
    if (used.has(l.id)) continue; const chain = [l]; used.add(l.id); let before = 0, after = 0;
    for (let u = l, k = 0; k < 8 && before < 170; k++) { const c = u.prev.map((i) => L[i]).filter((q) => q.turn !== 'uturn' && !chain.includes(q)); if (!c.length) break; const q = c.find((a) => a.turn === 'straight') ?? c[0]; if (used.has(q.id) && q.turn === 'straight') break; chain.unshift(q); used.add(q.id); before += q.len; u = q; }
    for (let u = l, k = 0; k < 8 && after < 110; k++) { const c = u.next.map((i) => L[i]).filter((q) => q.turn !== 'uturn' && !chain.includes(q)); if (!c.length) break; const q = c.find((a) => a.turn === 'straight') ?? c[0]; chain.push(q); if (after < 40) used.add(q.id); after += q.len; u = q; }
    const pts: V3[] = []; for (const q of chain) for (const p of q.pts) { const e = pts[pts.length - 1]; if (!e || Math.hypot(e.x - p.x, e.z - p.z) > 0.8) pts.push({ x: p.x, y: p.y, z: p.z }); } if (pts.length < 2) continue; const w = makeWay(pts, fx, fz, false); if (w.mid > 34) out.push(w);
  }
  for (const f of site.feeders ?? []) { // smooth the corners a little
    const pts: V3[] = [], y = (p: { x: number; z: number; y?: number }) => p.y ?? world.groundY(p.x, p.z); for (let i = 0; i + 1 < f.length; i++) { const a = f[Math.max(0, i - 1)], b = f[i], c = f[i + 1], d = f[Math.min(f.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / 5)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, q = (p: number, r: number, s: number, u: number) => 0.5 * (2 * r + (s - p) * t + (2 * p - 5 * r + 4 * s - u) * t2 + (3 * r - p - 3 * s + u) * t3); pts.push({ x: q(a.x, b.x, c.x, d.x), y: y(b) + (y(c) - y(b)) * t, z: q(a.z, b.z, c.z, d.z) }); } }
    const e = f[f.length - 1]; pts.push({ x: e.x, y: y(e), z: e.z }); out.push(makeWay(pts, fx, fz, true));
  }
  // which of them may run together before the crash: the ones that cross the player's way, else all that run along it
  const hs = site.launch, lx = site.line[site.line.length - 1], h0 = headingOf(fx - hs.x, fz - hs.z); void lx; const across = out.filter((w) => !w.made && Math.abs(Math.sin(wrapPi(w.h - h0))) > 0.6), along = out.filter((w) => !w.made), group = across.length ? across : along.length ? along : out;
  for (const w of group) { w.early = !group.some((q) => q !== w && Math.abs(Math.sin(wrapPi(q.h - w.h))) > 0.5 && group.indexOf(q) < group.indexOf(w)); if (w.early) for (const p of site.parked) if (dist(w, p.x, p.z) < 3.4) { w.early = false; break; } }
  // ... nor through the rest of a queue, unless every way leads through it
  const through = (w: Way): boolean => site.parked.some((p) => { const n = p.count ?? 1, L = (n - 1) * (/bus|tanker|mixer|boxtruck/.test(p.def) ? 10 : 6); for (let q = 0; n > 1 && q <= L; q += 3) if (dist(w, p.x + Math.sin(p.heading) * q, p.z + Math.cos(p.heading) * q) < 3.2) return true; return false; }), past = group.filter((w) => w.early && !through(w)); if (past.length) for (const w of group) if (w.early && !past.includes(w)) w.early = false;
  // nobody dawdles on the run-up in the player's own lane: the first thing to hit is at the end of the arrows
  const free = group.filter((w) => w.early && !onRunUp(w, site)); if (free.length) for (const w of group) if (w.early && !free.includes(w)) w.early = false;
  if (!out.some((w) => w.early)) { const w = out.find((q) => q.made); if (w) w.early = true; } // every lane is parked full: then the first feeder keeps the place moving
  return out;
}
function onRunUp(w: Way, s: CrashSite): boolean {
  const L = s.line; for (let i = 0; i + 1 < L.length; i++) for (let k = 0; k < 4; k++) { const x = L[i].x + ((L[i + 1].x - L[i].x) * k) / 4, z = L[i].z + ((L[i + 1].z - L[i].z) * k) / 4; if (Math.hypot(x - s.focus.x, z - s.focus.z) < s.radius * 0.8) continue; for (let q = 0; q < w.len; q += 3) { at(w, q, P); if (Math.hypot(P.x - x, P.z - z) < 2.8 && Math.abs(P.y - (L[i].y ?? P.y)) < 4) return true; } } return false;
}
function dist(w: Way, x: number, z: number): number { let d = 1e9; for (let s = Math.max(0, w.mid - 60); s < Math.min(w.len, w.mid + 30); s += 2) { at(w, s, P); d = Math.min(d, Math.hypot(P.x - x, P.z - z)); } return d; }

export class Feed {
  ways: Way[] = []; readonly pods: Pod[] = []; /** Sent since the launch. */ sent = 0; /** Everything runs. */ open = false; /** Nothing broke for a moment: drivers get careless and find something to hit. */ hungry = false; on = false; /** The player has not set off: everybody waits where they are, nobody new comes. */ hold = false; density = 1; heavies = 0.1;
  private t = 0; private turn = 0; private site: CrashSite | null = null; private src: unknown = null; private o = { ...P };
  constructor(private g: Game) {}
  load(site: CrashSite): void { if (this.site === site && this.src === this.g.world.lanes) return; this.site = site; this.src = this.g.world.lanes; this.ways = findWays(this.g.world, site); }
  /** Streets are already busy when the car starts rolling. */
  begin(site: CrashSite): void {
    this.load(site); this.clear(); this.on = true; this.open = this.hungry = this.hold = false; this.sent = 0; this.t = 0.4; this.turn = 0; this.density = site.feed; this.heavies = site.heavies;
    const gap = clamp(30 / Math.max(0.4, site.feed), 20, 44); for (const w of this.ways) if (w.early) for (let s = w.mid - 118 + this.g.rng.range(0, 14); s < w.mid + 30; s += gap * this.g.rng.range(0.8, 1.3)) this.spawn(w, s, 17);
  }
  /** The crash has happened: every lane, at once. */
  unleash(): void { this.open = true; this.t = 0.1; this.rush(); }
  /** One car on every way that has none on its last stretch, not all at the same distance. */
  rush(): void { for (const w of this.ways) { let busy = false; for (const p of this.pods) if (p.w === w && !p.v.wrecked && w.mid - p.s > 10 && w.mid - p.s < 90) busy = true; if (busy) continue; const back = this.g.rng.range(56, 90); this.spawn(w, w.mid - (this.shown(w, back) ? 104 : back), 24); } }
  /** Metres that a car still has to go to the middle of the site, below zero when it is past it. */
  left(v: Vehicle): number { for (const p of this.pods) if (p.v === v) return p.w.mid - p.s; return 0; }
  /** Would a car that appears here appear on the screen? */
  private shown(w: Way, back: number): boolean {
    const c = this.g.gfx?.camera as unknown as { matrixWorld: { elements: number[] }; fov: number; aspect: number } | undefined; if (!c?.fov) return false; at(w, w.mid - back, this.o); const e = c.matrixWorld.elements, x = this.o.x - e[12], y = this.o.y + 1 - e[13], z = this.o.z - e[14], d = -(x * e[8] + y * e[9] + z * e[10]); if (d < 1 || d > 120) return false; const t = Math.tan((c.fov * Math.PI) / 360) * d * 1.06;
    return Math.abs(x * e[0] + y * e[1] + z * e[2]) < t * c.aspect && Math.abs(x * e[4] + y * e[5] + z * e[6]) < t;
  }
  clear(): void { const V = this.g.vehicles; for (const p of this.pods) if (V.byId(p.id) === p.v) V.despawn(p.v); this.pods.length = 0; this.on = false; }
  /** Something special for the encore, from the emptiest side. Returns the vehicle or null. */
  encore(def: string): Vehicle | null {
    const free = this.ways.filter((w) => w.mid > 50).map((w) => ({ w, k: this.g.rng.next() + (this.clearRun(w) ? 2 : 0) })).sort((a, b) => b.k - a.k); for (const { w } of free) { const v = this.spawn(w, Math.max(6, w.mid - (this.shown(w, 78) ? 100 : 78)), 27, def, true); if (v) return v; } return null;
  }
  /** No wreck on the last 50 m before the focus. */
  private clearRun(w: Way): boolean { for (const v of this.g.vehicles.list) if (v.wrecked && v.kind === 'traffic') for (let s = Math.max(0, w.mid - 60); s < w.mid - 12; s += 6) { at(w, s, this.o); if (Math.hypot(this.o.x - v.pos.x, this.o.z - v.pos.z) < 3.4) return false; } return true; }
  private spawn(w: Way, s: number, want: number, def?: string, special = false): Vehicle | null {
    const g = this.g, rng = g.rng; if (s < 5 || s > w.len - 5) return null; const id = drawable(g, def ?? (rng.chance(this.heavies) ? rng.pick(HEAVY) : rng.pick(DEFS))), d = g.vehicles.defs[id]; if (!d || g.vehicles.list.length >= RUN.cars + (special ? 3 : 0)) return null; if (w.made && !def && d.half.z > 3.6) return null;
    at(w, s, this.o); const o = this.o; for (const q of g.vehicles.list) if (Math.hypot(q.pos.x - o.x, q.pos.z - o.z) < q.def.half.z + d.half.z + 5) return null;
    const v = g.vehicles.spawn(id, 'traffic', { x: o.x, y: Math.max(o.y, g.world.groundY(o.x, o.z)) + 0.05, z: o.z }, headingOf(o.dx, o.dz), { speed: want, ...paintFor(id, (a) => rng.pick(a)) });
    this.pods.push({ v, id: v.id, w, s, want: want + rng.range(-1.5, 2.5) - (d.half.z > 3 ? 2 : 0), off: 0, to: 0, honk: rng.chance(0.5), special, aim: rng.next() * 0.3 }); this.sent++; return v;
  }

  step(dt: number): void {
    const g = this.g, V = g.vehicles, S = this.site; if (!S) return;
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const p = this.pods[i], v = p.v; if (V.byId(p.id) !== v) { this.pods.splice(i, 1); continue; } if (v.wrecked || v.loose) continue;
      // where on the way am I
      for (let k = 0; k < 3; k++) { at(p.w, p.s, this.o); const a = (v.pos.x - this.o.x) * this.o.dx + (v.pos.z - this.o.z) * this.o.dz; p.s += a; if (Math.abs(a) < 0.5) break; }
      if (p.s > p.w.len - 7) { if (this.far(v)) { V.despawn(v); this.pods.splice(i, 1); } else { v.input.throttle = 0; v.input.brake = 0.4; } continue; }
      const left = p.w.mid - p.s; if (this.hold && left > 4) { v.input.throttle = v.input.steer = 0; v.input.brake = v.speed > 0.5 ? 1 : 0; continue; } if (p.honk && left < 38 && left > 0) { p.honk = false; g.events.emit('honk', { v }); if (this.open && g.rng.chance(0.4)) p.to = g.rng.range(-3.4, 3.4); }
      let quick = 3; if (this.open && (this.hungry || p.special)) { quick = 9; if ((p.aim -= dt) <= 0) { p.aim = 0.3; const to = this.prey(v); if (to !== null) p.to = to; } }
      p.off += clamp(p.to - p.off, -quick * dt, quick * dt); at(p.w, Math.min(p.w.len, p.s + 6 + v.speed * 0.5), this.o); const tx = this.o.x - this.o.dz * p.off, tz = this.o.z + this.o.dx * p.off, e = wrapPi(headingOf(tx - v.pos.x, tz - v.pos.z) - headingOf(v.fwd.x, v.fwd.z));
      const I = v.input, slow = Math.abs(e) > 0.35 ? 11 : p.want; I.steer = clamp(-e * 2.2, -1, 1); I.throttle = v.speed < slow ? 1 : 0; I.brake = v.speed > slow + 6 ? 0.5 : 0;
    }
    if (!this.on || this.hold || (this.t -= dt) > 0) return;
    const base = (this.open ? 0.6 : 0.85) / Math.max(0.3, this.density); this.t = base * g.rng.range(0.6, 1.25); if (V.list.length >= RUN.cars) this.trim(); const n = this.ways.length; if (!n) return;
    for (let k = 0; k < n; k++) { const w = this.ways[(this.turn = (this.turn + 1 + (g.rng.chance(0.4) ? 1 : 0)) % n)]; if (!this.open && !w.early) continue; let back = Math.min(w.mid - 6, this.open ? 80 : 118); if (back < 26) continue; if (this.open && this.shown(w, back)) back = Math.min(w.mid - 6, 108); if (this.spawn(w, w.mid - back, this.open ? 25 : 17)) break; }
  }
  /** Sideways distance (from the middle of the lane) to the best thing ahead to run into, or null. The player's wreck first, then other wrecks, then whoever comes the other way. `o` = the place on the way. */
  private prey(me: Vehicle): number | null {
    const o = this.o, V = this.g.vehicles, H = this.hungry; let best = 1e9, to: number | null = null;
    for (const q of V.list) {
      if (q === me) continue; const dx = q.pos.x - o.x, dz = q.pos.z - o.z, ahead = dx * o.dx + dz * o.dz; if (ahead < 6 || ahead > 52) continue; const mine = q === V.player, t = q.wrecked ? 0 : Math.min(1.5, ahead / Math.max(12, me.speed + 8)), lat = -(dx + q.vel.x * t) * o.dz + (dz + q.vel.z * t) * o.dx; if (Math.abs(lat) > (mine ? 13 : 8)) continue;
      const along = q.vel.x * o.dx + q.vel.z * o.dz; if (!q.wrecked && along > 6) continue; if (!mine && !H) continue; const k = ahead + Math.abs(lat) * 3 - (mine ? 30 : 0); if (k < best) { best = k; to = lat; }
    } return to;
  }
  private far(v: Vehicle): boolean { const c = this.g.gfx?.camera; if (!c) return true; const e = c.matrixWorld.elements, x = v.pos.x - e[12], z = v.pos.z - e[14], d = Math.hypot(x, z) || 1; return d > 75 || (x * -e[8] + z * -e[10]) / d < 0.35; }
  /** Too many cars: tow away the one that is missed least (old wrecks at the edge, out of the picture). */
  private trim(): void {
    const g = this.g, S = this.site!; let worst: Vehicle | null = null, k = 0; for (const v of g.vehicles.list) { if (v.kind !== 'traffic' || !(v.wrecked || v.loose) || v.speed > 1 || v.wreckTime < 5) continue; const d = Math.hypot(v.pos.x - S.focus.x, v.pos.z - S.focus.z) + (this.far(v) ? 60 : 0) + v.wreckTime; if (d > k && (this.far(v) || d > S.radius + 30)) { k = d; worst = v; } } if (worst) g.vehicles.despawn(worst);
  }
}
