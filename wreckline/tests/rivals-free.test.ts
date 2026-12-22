import { describe, expect, test } from 'vitest';
import { bench } from '../src/rivals/bench';
import { RIVAL_KEYS } from '../src/rivals/drivers';
import { createRivals } from '../src/rivals/rivals';

describe('without a road: the arena', () => {
  test('a minute in a walled bowl: plenty of contact, everybody stays inside, nobody parks', async () => {
    const b = await bench({ blocks: false, density: 0, seed: 5, course: { id: 'x', name: 'x', via: ['n0_0', 'n0_3', 'n3_3', 'n3_0'] } }); (b.g.modes.view as any).mode = 'arena'; const R = createRivals(b.g); (b.g as any).rivals = R; b.add(R); const C = { x: 255, y: 0, z: 255 }, rad = 62, P = b.g.physics;
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, c = P.world.createCollider(P.R.ColliderDesc.cuboid(1, 4, 5.4).setTranslation(C.x + Math.cos(a) * rad, 4, C.z + Math.sin(a) * rad).setRotation({ x: 0, y: Math.sin(-a / 2), z: 0, w: Math.cos(-a / 2) })); P.tag(c, { kind: 'world', surface: 'wall' }); }
    R.spawnGrid(RIVAL_KEYS, RIVAL_KEYS.map((_, i) => { const a = (i / 6) * Math.PI * 2; return { pos: { x: C.x + Math.cos(a) * 45, y: 0, z: C.z + Math.sin(a) * 45 }, heading: Math.atan2(Math.cos(a), Math.sin(a)) }; })); R.setArena(C, rad - 3); expect(R.arena.streets).toBe(false);
    let hits = 0, wrecks = 0, out = 0, still = 0, longest = 0; b.events.on('impact', (e) => { if (e.b && e.a.kind === 'rival' && e.b.kind === 'rival') hits++; }); b.events.on('wreck', () => wrecks++); const slow = new Map<number, number>(); b.ms.each.length = 0;
    for (let i = 0; i < 3600; i++) { b.step(1); for (const r of R.list) { const v = r.vehicle; if (Math.hypot(v.pos.x - C.x, v.pos.z - C.z) > rad + 3) out++; still = v.speed < 2 && !v.wrecked ? (slow.get(r.id) ?? 0) + 1 / 60 : 0; slow.set(r.id, still); longest = Math.max(longest, still); } }
    expect(hits).toBeGreaterThan(25); expect(wrecks).toBeGreaterThan(3); expect(out).toBe(0); expect(longest).toBeLessThan(5); const n = (k: string) => R.list.find((r) => r.key === k)!; expect(n('moose').stats.attacks).toBeGreaterThan(n('prudence').stats.attacks); expect(R.list.every((r) => r.vehicle.up.y > -1)).toBe(true); expect(b.ms.each.sort((x, y) => x - y)[1800]).toBeLessThan(0.25);
  }, 90000);
});

describe('free roam', () => {
  test('two of them turn up by themselves, out of sight, and drive about like people', async () => {
    const b = await bench({ density: 0, seed: 5 }); (b.g.modes as any).view = { mode: 'roam', phase: 'play', timeLeft: null }; const R = createRivals(b.g); (b.g as any).rivals = R; b.add(R); b.vehicles.place(b.player, { x: 174, y: 0, z: 300 }, Math.PI, 0, true); b.step(60 * 7); expect(R.list.length).toBe(2);
    for (const r of R.list) expect(Math.hypot(r.vehicle.pos.x - 174, r.vehicle.pos.z - 300)).toBeGreaterThan(20); const off: number[] = []; let km = 0;
    for (let i = 0; i < 60 * 40; i++) { b.step(1); for (const r of R.list) { off.push(b.graph.nearestLane(r.vehicle.pos, 60, Math.atan2(-r.vehicle.fwd.x, -r.vehicle.fwd.z))?.dist ?? 60); km += r.vehicle.speed / 60000; } } off.sort((x, y) => x - y); expect(off[off.length >> 1]).toBeLessThan(2.5); expect(off[Math.floor(off.length * 0.97)]).toBeLessThan(6); expect(km).toBeGreaterThan(1);
    R.clear(); expect(b.vehicles.list.filter((v) => v.kind === 'rival').length).toBe(0); R.visitors = 0; b.step(60 * 8); expect(R.list.length).toBe(0);
  }, 90000);
  test('drive next to one and you get a challenge; be in front at the end and you win it', async () => {
    const b = await bench({ density: 0, seed: 7 }), said: string[] = [], paid: string[] = []; (b.g.modes as any).view = { mode: 'roam', phase: 'play', timeLeft: null }; const R = createRivals(b.g); (b.g as any).rivals = R; b.add(R); R.visitors = 0; b.events.on('toast', (t) => said.push(t.text)); b.events.on('chainAction', (e) => paid.push(e.label));
    R.spawnGrid(['dex'], [{ pos: { x: 174, y: 0, z: 500 }, heading: 0 }]); const r = R.list[0], P = b.player; r.cruise.cool = 0; const lead = (d: number) => { const v = r.vehicle; b.vehicles.place(P, { x: v.pos.x + v.fwd.x * d + v.right.x * 4, y: 0, z: v.pos.z + v.fwd.z * d + v.right.z * 4 }, Math.atan2(-v.fwd.x, -v.fwd.z), Math.max(16, v.speed), true); };
    for (let i = 0; i < 40 && r.cruise.dare <= 0; i++) { r.cruise.cool = 0; lead(-12); b.step(30); } expect(r.cruise.dare).toBeGreaterThan(0); expect(said.some((t) => t.startsWith('DEX OVERDRAFT: BE IN FRONT'))).toBe(true);
    for (let i = 0; i < 100 && r.cruise.dare > 0; i++) { lead(20); b.step(20); } expect(said).toContain('YOU BEAT DEX OVERDRAFT'); expect(paid).toContain('BEAT DEX');
  }, 90000);
});
