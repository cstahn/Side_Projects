/** Drives a real car straight from the road into every house that falls: it gets there, a wall gives way, nobody is wrecked by it, and behind the house there is room: 18 m on the car still rolls. */
import { expect, test } from 'vitest';
import { HOUSES } from '../src/world/houses-list';
import { footOf } from '../src/world/houses-kinds';
import { RULE, survey } from '../tools/lib/lots';
import { buildMap } from '../src/world/world';
import { rig } from './modes-kit';

test('from the road into each of them at 25 m/s: inside within four seconds, not wrecked', async () => {
  const S = survey(buildMap()), r = await rig(4, true), g = r.g, v = g.vehicles.player, bad: string[] = [], keep: number[] = [], after: number[] = []; let hit = -1; g.events.on('houseHit', (e) => { if (e.by === 1) hit = e.id; }); r.start('roam', 'free'); g.traffic.setEnabled?.(false); 
  HOUSES.forEach((s, i) => {
    g.props.restore(); g.houses!.restore(); const id = `${i} ${s.kind} ${s.name ?? ''} (${s.x}, ${s.z})`, w = S.reach(s, s.kind === 'petrol' || s.kind === 'scaffold' ? 70 : undefined) ?? (s.kind === 'scaffold' ? { x: s.x - Math.sin(s.h) * 9 + Math.cos(s.h) * 12, z: s.z - Math.cos(s.h) * 9 - Math.sin(s.h) * 12, tx: s.x, tz: s.z, dist: 15, turn: 0 } : null); if (!w) { bad.push(id + ': no way in'); return; }
    const h = Math.atan2(-(w.tx - w.x), -(w.tz - w.z)); hit = -1; r.drive(() => { r.input.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 } as never; }); g.vehicles.place(v, { x: w.x, y: g.world.groundY(w.x, w.z) + .1, z: w.z }, h, 25, true); let low = 99; const ok = r.until(() => { low = Math.min(low, v.speed); return hit === i || v.wrecked; }, 4); if (!ok || hit !== i) bad.push(`${id}: ${v.wrecked ? 'wrecked before it' : `not reached, stopped ${Math.hypot(v.pos.x - s.x, v.pos.z - s.z).toFixed(0)} m away at ${v.speed.toFixed(0)} m/s`}`); else {
      const a = v.speed; r.secs(.8); keep.push(v.speed / Math.max(1, a)); if (v.wrecked) { bad.push(id + ': wrecked in it'); return; }
      // straight on, out at the back: how fast is it RULE.out metres behind the house? LAST GASP has its tower there, and a scaffold leans on a wall
      if (s.kind === 'scaffold' || (s.kind === 'petrol' && s.z < -600)) return; const dx = (w.tx - w.x) / w.dist, dz = (w.tz - w.z) / w.dist, R = Math.hypot(...footOf(s.kind)), at = (): number => (v.pos.x - s.x) * dx + (v.pos.z - s.z) * dz; let least = 99; const out = r.until(() => { least = Math.min(least, v.speed); return at() > R + RULE.out - 3 || v.wrecked; }, 3); after.push(v.speed); if (!out || v.wrecked) bad.push(`${id}: stuck ${(at() - R).toFixed(0)} m behind it, ${v.speed.toFixed(0)} m/s, slowest ${least.toFixed(0)}${v.wrecked ? ', wrecked' : ''}`);
    }
  }); r.drive(null); keep.sort((a, b) => a - b); console.log(`${HOUSES.length} houses, ${bad.length} not good, speed kept 0.8 s after the first wall: middle ${keep[keep.length >> 1]?.toFixed(2)}, least ${keep[0]?.toFixed(2)}; ${RULE.out} m behind it: middle ${after.sort((a, b) => a - b)[after.length >> 1]?.toFixed(0)} m/s, slowest ${after[0]?.toFixed(0)}\n${bad.join('\n')}`); expect(bad).toEqual([]);
}, 600_000);
