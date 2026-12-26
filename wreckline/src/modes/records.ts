/**
 * ROAD RECORDS: every road remembers its best time and its biggest damage bill, whatever you are doing while you drive on it.
 *  - Time: the clock runs between the first and the last junction of a road, in either direction, as long as you stay on it.
 *    It is stored as "seconds for the whole road" (the same yardstick as the Road Boss job), so part of a road compares fairly.
 *  - Damage: points of everything you broke on the road in one visit.
 * A record is only announced when it beats a sensible house record, so the first drive through town is not a string of trophies.
 */
import type { EventMap, RoadInfo, V3 } from '../core/types';
import type { Game } from '../core/contracts';
import { clamp } from '../core/math';
import { Line } from './line';
import { network } from './courses';
import { HOUSE, PAY, share } from '../score/tuning';

interface Road { info: RoadInfo; line: Line; a: number; b: number; half: number }
const MARGIN = 26, AWAY = 1.6;

export class RoadRecords {
  /** Announced in this run, for the results screen. */ readonly won: string[] = [];
  private roads: Road[] = []; private src: unknown = null; private now: Road | null = null; private s = 0; private away = 0; private bill = 0; private n = 0;
  private fromA = -1; private fromB = -1; // seconds since it passed that end, -1 = clock not running
  constructor(private g: Game) {
    g.events.on('smash', (e) => { if (e.instigator === 1) this.add(e.value * clamp(e.force, 0.5, 3) * share(g)); });
    g.events.on('wreck', (e: EventMap['wreck']) => { if (e.by === 1 && e.victim.kind !== 'player') this.add(e.victim.def.value * clamp(e.force, 0.6, 3) * (e.cause === 'weapon' ? PAY.weapon : 1)); });
    g.events.on('houseDown', (e) => { if (e.by === 1) this.add((HOUSE[e.size].pay / PAY.smash) * share(g)); }); // in the money of the things that break: a house is worth a dozen kiosks
    g.events.on('playerReset', () => { this.fromA = this.fromB = -1; }); // no records by tow truck
  }
  private add(p: number): void { if (this.now) this.bill += p; }
  reset(): void { this.won.length = 0; this.now = null; this.bill = this.away = this.s = 0; this.fromA = this.fromB = -1; }

  private learn(): void {
    const w = this.g.world, S = network(w).segs; this.src = w.lanes; this.roads.length = 0;
    for (const info of w.roads) {
      // chain the forward stretches from the start of the road to its end
      const left = S.filter((s) => s.road === info.id), pts: V3[] = []; let half = 8, end = info.start, a = 0, b = 0, first = true;
      for (;;) {
        let k = -1, bd = 70; left.forEach((s, i) => { const d = Math.hypot(s.pts[0].x - end.x, s.pts[0].z - end.z); if (d < bd) { bd = d; k = i; } }); if (k < 0) break;
        const s = left.splice(k, 1)[0], t = left.findIndex((q) => q.id === s.back); if (t >= 0) left.splice(t, 1);
        const len = () => new Line(pts.length > 1 ? pts : [...pts, ...pts], false).len, stub = first && s.back >= 0 && S[s.back].exits === 0; pts.push(...s.pts); if (first) a = stub ? len() : 0; first = false; half = s.half; end = s.pts[s.pts.length - 1]; if (s.exits > 0) b = len(); else if (b === 0) b = len();
      }
      if (pts.length > 1) { const line = new Line(pts, false); this.roads.push({ info, line, a: a + MARGIN, b: Math.max(a + MARGIN, Math.min(b, line.len) - MARGIN), half }); }
    }
  }

  step(dt: number): void {
    if (this.src !== this.g.world.lanes) this.learn();
    const v = this.g.vehicles.player, p = v.pos, r = this.now; if (this.fromA >= 0) this.fromA += dt; if (this.fromB >= 0) this.fromB += dt;
    if (r) {
      const on = r.line.project(p, this.s - 40, this.s + 40) && r.line.hit.dist < r.half + 5;
      if (on) { const was = this.s; this.s = r.line.hit.s; this.away = 0; this.timing(r, was, this.s, dt); return; }
      this.away += dt; if (this.away < AWAY) return; this.leave();
    }
    if (++this.n % 10) return; let best: Road | null = null, bd = 11, bs = 0;
    for (const q of this.roads) { const s = q.info.start, e = q.info.end, m = q.line.len; if (Math.hypot(p.x - s.x, p.z - s.z) > m + 20 && Math.hypot(p.x - e.x, p.z - e.z) > m + 20) continue; if (q.line.project(p) && q.line.hit.dist < bd && Math.abs(v.vel.x * q.line.hit.dx + v.vel.z * q.line.hit.dz) > 0.75 * v.speed) { bd = q.line.hit.dist; best = q; bs = q.line.hit.s; } }
    if (best) { this.now = best; this.s = bs; this.away = 0; this.bill = 0; this.fromA = this.fromB = -1; }
  }
  private timing(r: Road, was: number, s: number, dt: number): void {
    const ds = s - was; if (r.b - r.a < 90) return; const over = (line: number) => (ds !== 0 ? ((s - line) / ds) * dt : 0); // time since the line was crossed within this step
    if (was < r.a && s >= r.a) this.fromA = over(r.a); else if (was > r.b && s <= r.b) this.fromB = over(r.b);
    if (was < r.b && s >= r.b) { if (this.fromA >= 0) this.time(r, this.fromA - over(r.b)); this.fromA = -1; }
    if (was > r.a && s <= r.a) { if (this.fromB >= 0) this.time(r, this.fromB - over(r.a)); this.fromB = -1; }
  }
  private time(r: Road, t: number): void {
    const part = r.b - r.a, whole = (t * r.info.length) / part; if (!(t > 0.5) || part / t > 110) return; const d = this.g.save.d.roads, old = d[r.info.id]?.time ?? 0, house = r.info.length / 44;
    if (old && whole >= old) return; d[r.info.id] = { ...d[r.info.id], time: Math.round(whole * 100) / 100 }; this.g.save.touch();
    if (whole < house && (!old || whole < old * 0.985)) this.tell(r, 'time', whole, old || house);
  }
  /** Books the damage bill of the road you are on. Called when you leave it and when the run ends. */
  leave(): void {
    const r = this.now; this.now = null; this.fromA = this.fromB = -1; if (!r) return; const value = Math.round(this.bill), d = this.g.save.d.roads, old = d[r.info.id]?.damage ?? 0, house = 4000 + r.info.length * 12; this.bill = 0; if (value <= old) return;
    d[r.info.id] = { ...d[r.info.id], damage: value }; this.g.save.touch(); if (value > house && value > old * 1.02) this.tell(r, 'damage', value, old || Math.round(house));
  }
  private tell(r: Road, kind: 'time' | 'damage', value: number, old: number): void {
    if ((this.g.tasks as unknown as { bossRoad?: string } | undefined)?.bossRoad === r.info.id) return; // a Road Boss job on this road tells its own number
    const line = `${r.info.name} ${kind}`; if (!this.won.includes(line)) this.won.push(line); this.g.events.emit('record', { road: r.info.name, kind, value, old });
  }
}
