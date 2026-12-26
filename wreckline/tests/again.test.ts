/** ONE MORE TRY (src/tasks/again.ts): after a missed find the car stands where it has a clear run at it. A robot tries every find of the city from there. */
import { describe, expect, test } from 'vitest';
import { rig, type Rig } from './modes-kit';
import { RunUp } from '../src/tasks/again';
import type { Collect, Collectible } from '../src/tasks/collect';

const SLOW = 600_000, finds = (r: Rig): Collect => (r.g.tasks as any).collect;
async function quiet(seed: number): Promise<Rig> { const r = await rig(seed), g = r.g; (g as any).respawn = r.respawn; g.save.d.found = ['x']; r.start('roam', 'roam'); g.traffic.density = 0; (r.rivals as any).visitors = 0; g.rivals.clear(); (g.tasks as any).enabled = false; r.secs(0.3); g.traffic.reset?.(); return r; }
const seek = (r: Rig, c: Collectible, came = c.heading ?? 0): RunUp => { const S = new RunUp(r.g, c, came); while (!S.done) S.step(); return S; };

describe('one more try', () => {
  test('from the place it gives, full gas and small corrections reach nearly every gate, ramp and billboard', async () => {
    const r = await quiet(3), g = r.g, P = g.vehicles.player, n: Record<string, number> = { all: 0, there: 0, gates: 0, gatesThere: 0 }, not: string[] = [];
    for (const c of finds(r).list) {
      n.all++; const gate = c.kind !== 'billboard'; if (gate) n.gates++; const B = seek(r, c).best; if (!B) { not.push(`${c.id}: no place`); continue; }
      const dx = c.pos.x - B.pos.x, dz = c.pos.z - B.pos.z, far = Math.hypot(dx, dz); expect(far, c.id).toBeGreaterThan(17); expect(far, c.id).toBeLessThan(150); expect((-Math.sin(B.heading) * dx - Math.cos(B.heading) * dz) / far, `${c.id} lies ahead`).toBeGreaterThan(0.6);
      g.save.d.found = ['x']; g.events.emit('runStart', { mode: 'roam' }); g.props.restore(); g.vehicles.place(P, B.pos, B.heading, B.speed, true); r.frame(2); expect(P.pos.y - B.pos.y, `${c.id} stands on the ground`).toBeLessThan(0.6); let near = 1e9, i = 0; const way: [number, number][] = [];
      for (let h = B.heading, x = B.pos.x, z = B.pos.z, m = B.len; m > 0; m -= 2.5) { way.push([x, z]); if (B.bend && m > (Math.abs(B.bend) > 0.02 ? 17.6 : 32)) h -= B.bend * 2.5; x -= Math.sin(h) * 2.5; z -= Math.cos(h) * 2.5; } way.push([c.pos.x, c.pos.z]);
      r.drive(() => { while (i < way.length - 1 && Math.hypot(way[i][0] - P.pos.x, way[i][1] - P.pos.z) < 14) i++; const x = way[i][0] - P.pos.x, z = way[i][1] - P.pos.z, a = Math.atan2(x * P.right.x + z * P.right.z, x * P.fwd.x + z * P.fwd.z); r.input.override = { steer: Math.max(-0.6, Math.min(0.6, a * 2.2)), throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 } as never; });
      for (let t = 0; t < 60 * 9 && !finds(r).found(c.id); t++) { r.frame(1); const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); near = Math.min(near, d); if (P.wrecked || (near < 12 && d > near + 40)) break; }
      r.drive(null); if (finds(r).found(c.id) || near < 4) { n.there++; if (gate) n.gatesThere++; } else not.push(`${c.id}: ${near.toFixed(0)} m past`);
    }
    expect(n.all).toBeGreaterThan(120); expect(n.gatesThere / n.gates, not.join('; ')).toBeGreaterThanOrEqual(0.9); expect(n.there / n.all, not.join('; ')).toBeGreaterThanOrEqual(0.9); r.menu();
  }, SLOW);

  /** Drives past a find of its own making beside Lumen Street, `side` metres off the line of the car. */
  const pass = async (item: Partial<Collectible>, side: number, goal = false) => {
    const r = await quiet(4), g = r.g, P = g.vehicles.player, s = g.world.resetPoint({ x: -290, y: 0, z: 31 }, -Math.PI / 2); g.vehicles.place(P, s.pos, s.heading, 25, true); const F = { x: P.fwd.x, z: P.fwd.z }, pos = { x: s.pos.x + F.x * 190 - F.z * side, y: 0, z: s.pos.z + F.z * 190 + F.x * side }, id = `try-${side}-${goal}-${item.kind}`; finds(r).register([{ id, pos, heading: s.heading, ...item } as Collectible]); if (goal) r.modes.setGoal({ kind: 'find', id, name: 'Test', pos });
    r.drive(() => { const x = P.pos.x - s.pos.x, z = P.pos.z - s.pos.z, off = -x * F.z + z * F.x, turn = P.fwd.x * -F.z + P.fwd.z * F.x; r.input.override = { steer: Math.max(-0.5, Math.min(0.5, -off * 0.08 - turn * 1.5)), throttle: 0.6, brake: 0, drift: false, boost: false, pitch: 0 } as never; }); const asked = r.until(() => r.modes.offer?.id === 'again-' + id, 11); r.drive(null); return { r, asked, id, pos };
  };
  test('a billboard passed closely is offered too; one far beside the road only when it is the goal, and the same one not again and again', async () => {
    const a = await pass({ kind: 'billboard' }, 6); expect(a.asked).toBe(true); a.r.input.press('confirm'); a.r.frame(3); expect(a.r.modes.goal, 'the sign means the one that is tried').toMatchObject({ kind: 'find', id: a.id }); const P = a.r.g.vehicles.player, d = Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z); expect(d).toBeGreaterThan(40); expect(((a.pos.x - P.pos.x) * P.fwd.x + (a.pos.z - P.pos.z) * P.fwd.z) / d).toBeGreaterThan(0.6); a.r.menu();
    const b = await pass({ kind: 'billboard' }, 10.5); expect(b.asked).toBe(false); b.r.menu(); const c = await pass({ kind: 'billboard' }, 10.5, true); expect(c.asked).toBe(true); c.r.menu();
  }, SLOW);
});
