/**
 * CRUISE: free roam. Rivals drive about the city like people with nowhere to be, and now and then one of them flashes the lights:
 * be in front of me in thirty seconds. Prudence stops at red lights. Nobody else does.
 */
import type { Lane, V3 } from '../core/types';
import { Strip, Ruler, type CoursePoint } from './course';
import type { Rival } from './rival';

const RULER = new Ruler();
export class Cruise {
  /** Seconds left of a challenge, 0 = just driving. */ dare = 0; cool = 20; private lanes: Lane[] = []; private left = 0; private want = 24; private redT = 0; private lost = 0;
  constructor(private r: Rival) {}
  reset(): void { this.dare = 0; this.cool = this.r.f.g.rng.range(12, 30); this.lanes.length = 0; this.want = this.r.f.g.rng.range(21, 28) * (0.8 + this.r.d.skill.corner * 0.2); this.lost = 0; }

  /** Several hundred metres of lane ahead, chosen at random at every junction. */
  private pave(): boolean {
    const r = this.r, w = r.f.g.world, v = r.vehicle, L = w.lanes, n = w.nearestLane(v.pos, 60); if (!n) return false; let lane = n.lane, s = n.s; const a = lane.pts[0], b = lane.pts[lane.pts.length - 1], q = { pos: { x: 0, y: 0, z: 0 } as V3, dir: { x: 0, y: 0, z: 0 } as V3 };
    w.laneAt(lane, s, q); if (q.dir.x * v.fwd.x + q.dir.z * v.fwd.z < -0.2) { // facing the oncoming lane: find ours
      const m = w.nearestLane({ x: v.pos.x + v.right.x * 7, y: v.pos.y, z: v.pos.z + v.right.z * 7 }, 40); if (m) { lane = m.lane; s = m.s; } }
    void a; void b; const pts: CoursePoint[] = []; let len = 0; this.lanes.length = 0; const half = this.dare > 0 ? 7 : 4.6;
    for (let guard = 0; guard < 24 && len < 460; guard++) {
      this.lanes.push(lane); for (let i = 0; i < lane.pts.length; i++) { if (lane.cum[i] < s - 4) continue; const p = lane.pts[i], l = pts[pts.length - 1]; const d = l ? Math.hypot(p.x - l.x, p.z - l.z) : 9; if (d < 2.5) continue; pts.push({ x: p.x, y: p.y, z: p.z, half }); len += l ? d : 0; }
      if (!lane.next.length) break; let nx = L[lane.next[Math.floor(r.f.g.rng.next() * lane.next.length)]]; for (let k = 0; k < 3; k++) { const e = lane.pts[lane.pts.length - 1], z = nx.pts[nx.pts.length - 1]; if (nx.len < 40 && Math.hypot(e.x - z.x, e.z - z.z) < 14) nx = L[lane.next[Math.floor(r.f.g.rng.next() * lane.next.length)]]; } lane = nx; s = -10;
    }
    if (pts.length < 4) return false; const S = new Strip(pts, false, null, 0, -9, true), p = RULER.scan(S, v.pos.x, v.pos.z, 0, 60); r.at = { strip: S, s: p.s, side: p.side, d: p.s, lap: 0, total: p.s, best: p.s, off: false, offT: 0, ver: 0, look: 0 }; r.take(S); r.pilot.shift = p.side; this.left = S.len; return true;
  }

  step(dt: number, think: boolean): void {
    const r = this.r, v = r.vehicle, f = r.f; if (!r.at || !r.at.strip || r.at.strip.key !== -9 || r.at.s > this.left - 150 || this.lost > 1) { this.lost = 0; if (!this.pave()) { v.input.throttle = 0; v.input.brake = 1; return; } }
    const W = r.at, S = W.strip, q = RULER.project(S, v.pos.x, v.pos.z, W.s); W.s = W.d = W.total = q.s; W.side = q.side; this.lost = Math.abs(q.side) > 13 || q.err > 3 ? this.lost + dt : 0;
    if (think) this.talk(dt * 5); let cap = this.dare > 0 ? 1e3 : this.want;
    if (r.d.lawful && this.dare <= 0 && this.red(W.s)) cap = Math.min(cap, this.redT); r.along(dt, think, cap);
  }
  /** Sets a speed that stops at the line when the light ahead is red. */
  private red(s: number): boolean {
    if (this.r.key !== 'prudence') return false; let at = -this.lanes[0].len + (this.lanes[0].len - 0); const w = this.r.f.g.world, n = w.nearestLane(this.r.vehicle.pos, 12); if (!n || n.lane.signal < 0) return false; at = n.lane.len - n.s; void s;
    if (at < 2 || at > 70 || w.signal(n.lane.signal, n.lane.signalPhase) === 'go') return false; this.redT = Math.sqrt(Math.max(0, 2 * 9 * (at - 5))); return true;
  }

  private talk(dt: number): void {
    const r = this.r, f = r.f, p = f.g.vehicles.player, v = r.vehicle, far = f.near(v), dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z;
    if (this.dare > 0) {
      this.dare -= dt; if (far > 190 || p.wrecked) { const mine = dx * v.fwd.x + dz * v.fwd.z < 0; this.end(); if (mine && !p.wrecked) f.voices.say(r.d, 'unbeaten', 0); return; }
      if (this.dare <= 0) { const won = dx * v.fwd.x + dz * v.fwd.z > 0; this.end(); f.settled(r, won); f.voices.say(r.d, won ? 'beaten' : 'unbeaten', 0, won ? `YOU BEAT ${r.d.name.toUpperCase()}` : undefined, won ? 'good' : 'info'); }
      return;
    }
    if (this.cool > 0) { this.cool -= dt; return; } if (far > 42 || p.speed < 13 || p.wrecked || p.fwd.x * v.fwd.x + p.fwd.z * v.fwd.z < 0.6 || f.racers.some((c) => !!c.rival && c.rival.cruise.dare > 0)) return;
    if (!f.g.rng.chance(0.25 + r.d.aggression * 0.3 + r.d.show * 0.3)) { this.cool = 6; return; } this.dare = 30; this.lanes.length = 0; if (r.at) r.at.strip = null as never; r.honk(); f.voices.say(r.d, 'challenge', 0, `${r.d.name.toUpperCase()}: BE IN FRONT IN 30 S`);
  }
  private end(): void { this.dare = 0; this.cool = this.r.f.g.rng.range(45, 90); this.lanes.length = 0; if (this.r.at) this.r.at.strip = null as never; }
}
