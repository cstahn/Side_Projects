/**
 * CRUISE: free roam. Rivals drive about the city like people with nowhere to be. Come up behind one and flash your lights
 * (src/modes/challenge.ts): they race you from there, or lead the way to a start line. Prudence stops at red lights. Nobody else does.
 */
import type { Lane, V3 } from '../core/types';
import { headingOf } from '../core/math';
import { Strip, Ruler, type CoursePoint } from './course';
import { navOf } from './nav';
import { guided } from './open';
import type { Rival } from './rival';
import { tasteOf } from './taste';

const RULER = new Ruler(), GUIDE = tasteOf('guide', 1);
export class Cruise {
  /** How fast it likes to go when nobody is racing. */ want = 24;
  /** "Follow me": where it leads the player to, and whether it is there. */ to: V3 | null = null; arrived = false;
  private cool = 20; private lanes: Lane[] = []; private left = 0; private redT = 0; private lost = 0; private anew = true;
  constructor(private r: Rival) {}
  reset(): void { this.cool = this.r.f.g.rng.range(12, 30); this.to = null; this.arrived = false; this.stray(); this.want = this.r.f.g.rng.range(21, 28) * (0.8 + this.r.d.skill.corner * 0.2); this.lost = 0; }
  /** Put somewhere else, or in another mood: look for a new way at the next step. */
  stray(): void { this.anew = true; }
  lead(to: V3 | null): void { this.to = to ? { ...to } : null; this.arrived = false; this.stray(); }

  private onto(pts: CoursePoint[], plain: boolean): boolean {
    if (pts.length < 4) return false; const r = this.r, v = r.vehicle, S = new Strip(pts, false, null, 0, -9, plain, 0.34), p = RULER.scan(S, v.pos.x, v.pos.z, 0, 60); r.at = { strip: S, s: p.s, side: p.side, d: p.s, lap: 0, total: p.s, best: p.s, off: false, offT: 0, ver: 0, look: 0 }; r.take(S); r.pilot.shift = p.side - S.read(r.pilot.line.side, p.s); this.left = S.len; return true;
  }
  /** The quickest way to the place it is leading to. */
  private guide(): boolean {
    const r = this.r, v = r.vehicle, nav = navOf(r.f.g.world as never), s = nav?.snap(v.pos, headingOf(v.fwd.x, v.fwd.z), 60), way = s && guided(nav!, s, nav!.goal(this.to!), GUIDE, v.speed); /* streets, the way the sign shows it to whoever follows */ if (!way) return false; way.s0 = Math.max(0, way.s0 - 12); return this.onto(nav!.trace(way, []), false);
  }
  /** Several hundred metres of lane ahead, chosen at random at every junction. */
  private pave(): boolean {
    if (this.to && this.guide()) return true;
    const r = this.r, w = r.f.g.world, v = r.vehicle, L = w.lanes, n = w.nearestLane(v.pos, 60); if (!n) return false; let lane = n.lane, s = n.s; const q = { pos: { x: 0, y: 0, z: 0 } as V3, dir: { x: 0, y: 0, z: 0 } as V3 };
    w.laneAt(lane, s, q); if (q.dir.x * v.fwd.x + q.dir.z * v.fwd.z < -0.2) { // facing the oncoming lane: find ours
      const m = w.nearestLane({ x: v.pos.x + v.right.x * 7, y: v.pos.y, z: v.pos.z + v.right.z * 7 }, 40); if (m) { lane = m.lane; s = m.s; } }
    const pts: CoursePoint[] = []; let len = 0; this.lanes.length = 0; const half = 4.6;
    for (let guard = 0; guard < 24 && len < 460; guard++) {
      this.lanes.push(lane); for (let i = 0; i < lane.pts.length; i++) { if (lane.cum[i] < s - 4) continue; const p = lane.pts[i], l = pts[pts.length - 1]; const d = l ? Math.hypot(p.x - l.x, p.z - l.z) : 9; if (d < 2.5) continue; pts.push({ x: p.x, y: p.y, z: p.z, half }); len += l ? d : 0; }
      if (!lane.next.length) break; let nx = L[lane.next[Math.floor(r.f.g.rng.next() * lane.next.length)]]; for (let k = 0; k < 3; k++) { const e = lane.pts[lane.pts.length - 1], z = nx.pts[nx.pts.length - 1]; if (nx.len < 40 && Math.hypot(e.x - z.x, e.z - z.z) < 14) nx = L[lane.next[Math.floor(r.f.g.rng.next() * lane.next.length)]]; } lane = nx; s = -10;
    }
    return this.onto(pts, true);
  }

  step(dt: number, think: boolean): void {
    const r = this.r, v = r.vehicle, f = r.f, I = v.input; if (this.arrived) { I.steer = 0; I.throttle = 0; I.boost = I.drift = false; I.brake = v.fwdSpeed > 0.8 ? 1 : 0; return; }
    if (this.anew || !r.at || r.at.strip.key !== -9 || (!this.to && r.at.s > this.left - 150) || this.lost > 1) { this.lost = 0; this.anew = false; if (!this.pave()) { I.throttle = 0; I.brake = v.fwdSpeed > 0.8 ? 1 : 0; this.anew = true; return; } }
    const W = r.at, S = W.strip, q = RULER.project(S, v.pos.x, v.pos.z, W.s); W.s = W.d = W.total = q.s; W.side = q.side; this.lost = Math.abs(q.side) > 13 || q.err > 3 ? this.lost + dt : 0; let cap = this.want;
    if (this.to) { // showing the way: fast, but never out of sight
      const far = f.near(v), left = S.len - W.s; cap = far > 125 ? 2 /* waits */ : far > 90 ? 13 : far > 60 ? 22 : far > 35 ? 32 : 42; cap = Math.min(cap, Math.sqrt(16 * Math.max(0, left - 5)) + 1.5); if (left < 8 || Math.hypot(v.pos.x - this.to.x, v.pos.z - this.to.z) < 7) { this.arrived = true; return; }
    } else { if (think) this.talk(dt * 5); if (r.d.lawful && this.red()) cap = Math.min(cap, this.redT); }
    r.along(dt, think, cap);
  }
  /** Sets a speed that stops at the line when the light ahead is red. */
  private red(): boolean {
    if (this.r.key !== 'prudence') return false; const w = this.r.f.g.world, n = w.nearestLane(this.r.vehicle.pos, 12); if (!n || n.lane.signal < 0) return false; const at = n.lane.len - n.s;
    if (at < 2 || at > 70 || w.signal(n.lane.signal, n.lane.signalPhase) === 'go') return false; this.redT = Math.sqrt(Math.max(0, 2 * 9 * (at - 5))); return true;
  }
  /** Somebody fast is behind: an invitation, now and then. */
  private talk(dt: number): void {
    const r = this.r, f = r.f, p = f.g.vehicles.player, v = r.vehicle; if (this.cool > 0) { this.cool -= dt; return; } if (f.near(v) > 40 || p.speed < 13 || p.wrecked || p.fwd.x * v.fwd.x + p.fwd.z * v.fwd.z < 0.6) return;
    this.cool = f.g.rng.range(50, 90); f.voices.say(r.d, 'challenge', 0);
  }
}
