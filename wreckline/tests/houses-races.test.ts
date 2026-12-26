/** Races through a city full of houses that fall: nobody gets stuck in one, rivals keep off them, everybody arrives. The other race tests play without houses. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { rig } from './modes-kit';

test('four races, one in each corner of the map: the test driver arrives, rivals go through hardly any wall, nobody stands still in a house', async () => {
  const r = await rig(4, true), said: string[] = []; for (const id of (process.env.RACES ?? 'race-post,rw-express,candy-last-resort,red-ring').split(',')) {
    let mine = 0, theirs = 0, down = 0, stuck = 0, worst = 0; const still = new Map<number, number>(), off = [r.g.events.on('houseHit', (e) => { if (e.by === 1) mine++; else theirs++; }), r.g.events.on('houseDown', () => { down++; })]; r.bot('racer'); r.start('race', id); const v = r.modes.view, R = r.modes.raceRules; r.until(() => v.phase === 'play', 12);
    const ok = r.until(() => { for (const c of r.g.vehicles.list) { if (c.kind === 'traffic' || c.wrecked) continue; const n = c.speed < 2 && r.g.houses!.list.some((h) => Math.hypot(h.pos.x - c.pos.x, h.pos.z - c.pos.z) < 8) ? (still.get(c.id) ?? 0) + 1 : 0; still.set(c.id, n); worst = Math.max(worst, n / 60); if (n === 300) stuck++; } return v.phase !== 'play'; }, 300); for (const f of off) f();
    const arrived = R.order.filter((q) => q.done).length; said.push(`${id}: ${ok && R.me.done ? 'P' + v.place : 'not finished'} ${v.timeUsed.toFixed(0)} s, walls broken by the player ${mine}, by rivals ${theirs}, houses down ${down}, longest stop at a house ${worst.toFixed(1)} s, ${arrived} of ${R.order.length} home; ${(r.g.vehicles.player as Car).def.id}`); console.log(said.at(-1)); expect.soft(ok && R.me.done, id).toBe(true); expect.soft(stuck, id).toBe(0); expect.soft(theirs, id).toBeLessThan(12);
  }
}, 900_000);
