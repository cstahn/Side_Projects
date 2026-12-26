/** Drives a real car straight from the road into every house that falls: it gets there, a wall gives way, and nobody is wrecked by it. */
import { expect, test } from 'vitest';
import { HOUSES } from '../src/world/houses-list';
import { survey } from '../tools/lib/lots';
import { buildMap } from '../src/world/world';
import { rig } from './modes-kit';

test('from the road into each of them at 25 m/s: inside within four seconds, not wrecked', async () => {
  const S = survey(buildMap()), r = await rig(4, true), g = r.g, v = g.vehicles.player, bad: string[] = [], keep: number[] = []; let hit = -1; g.events.on('houseHit', (e) => { if (e.by === 1) hit = e.id; }); r.start('roam', 'free'); g.traffic.setEnabled?.(false); 
  HOUSES.forEach((s, i) => {
    g.props.restore(); g.houses!.restore(); const id = `${i} ${s.kind} ${s.name ?? ''} (${s.x}, ${s.z})`, w = S.reach(s, s.kind === 'petrol' || s.kind === 'scaffold' ? 70 : undefined) ?? (s.kind === 'scaffold' ? { x: s.x - Math.sin(s.h) * 9 + Math.cos(s.h) * 12, z: s.z - Math.cos(s.h) * 9 - Math.sin(s.h) * 12, tx: s.x, tz: s.z, dist: 15, turn: 0 } : null); if (!w) { bad.push(id + ': no way in'); return; }
    const h = Math.atan2(-(w.tx - w.x), -(w.tz - w.z)); hit = -1; r.drive(() => { r.input.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 } as never; }); g.vehicles.place(v, { x: w.x, y: g.world.groundY(w.x, w.z) + .1, z: w.z }, h, 25, true); let low = 99; const ok = r.until(() => { low = Math.min(low, v.speed); return hit === i || v.wrecked; }, 4); if (!ok || hit !== i) bad.push(`${id}: ${v.wrecked ? 'wrecked before it' : `not reached, stopped ${Math.hypot(v.pos.x - s.x, v.pos.z - s.z).toFixed(0)} m away at ${v.speed.toFixed(0)} m/s`}`); else { const a = v.speed; r.secs(.8); keep.push(v.speed / Math.max(1, a)); if (v.wrecked) bad.push(id + ': wrecked in it'); }
  }); r.drive(null); keep.sort((a, b) => a - b); console.log(`${HOUSES.length} houses, ${bad.length} not good, speed kept 0.8 s after the first wall: middle ${keep[keep.length >> 1]?.toFixed(2)}, least ${keep[0]?.toFixed(2)}\n${bad.join('\n')}`); expect(bad).toEqual([]);
}, 600_000);
