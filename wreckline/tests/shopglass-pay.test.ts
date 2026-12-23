/** What a broken shop window is worth, in the real rules: points and boost on the road, progress in LIGHTS OUT, a price on the crash bill, all back after a restart. */
import { expect, test, vi } from 'vitest';
import { PANE, type ShopGlass } from '../src/world/shopglass';
import { crashRig } from './crash-kit';
import { rig } from './modes-kit';

vi.setConfig({ testTimeout: 120_000 });
const glassOf = (g: any): ShopGlass => g.world.glass;
/** Windows round a place that are whole, the nearest first. */
const near = (G: ShopGlass, x: number, z: number): number[] => G.panes.map((p, i) => [Math.hypot(p.x - x, p.z - z), i]).filter(([, i]) => !G.isBroken(i)).sort((a, b) => a[0] - b[0]).map(([, i]) => i);

test('on the road: points under their own name, boost, and the window is one lamp less in LIGHTS OUT', async () => {
  const r = await rig(4), G = glassOf(r.g), T = r.g.tasks as any, P = r.g.vehicles.player; r.start('roam', 'free'); r.secs(1); T.offer('lightsout'); expect(T.current?.id).toBe('lightsout'); r.frame(2);
  const i = near(G, P.pos.x, P.pos.z)[0], q = G.panes[i], out = { x: -Math.sin(q.heading), z: -Math.cos(q.heading) }; expect(Math.hypot(q.x - P.pos.x, q.z - P.pos.z)).toBeLessThan(200);
  r.g.vehicles.place(P, { x: q.x + out.x * 3, y: q.y + 0.2, z: q.z + out.z * 3 }, q.heading, 0, false); P.boost = 0.2; const was = { pot: r.g.score.chain.pot, done: T.current.progress, n: r.modes.tally.smashes };
  G.smash(i, { x: 9, y: 0, z: 9 }, 14, 1); expect(r.g.score.chain.last).toBe('WINDOW SHOPPING'); expect(r.g.score.chain.pot).toBeGreaterThan(was.pot + 20); expect(P.boost).toBeGreaterThan(0.2); expect(r.modes.tally.smashes).toBe(was.n + 1); r.frame(2); expect(T.current.progress).toBe(was.done + 1);
  const pot = r.g.score.chain.pot; G.smash(near(G, P.pos.x, P.pos.z)[0], { x: 9, y: 0, z: 9 }, 14, 0); expect(r.g.score.chain.pot).toBe(pot); // nobody's fault, nobody's points
  r.start('race', 'race-glass'); expect(G.gone.length).toBe(0);
});
test('at a crash site: a price per pane on the bill, and a restart starts with whole windows', async () => {
  const r = await crashRig(), G = glassOf(r.g); r.start('window-shopping', 2, true); expect(r.until(() => r.crash.phase === 'launch', 20)).toBe(true);
  const line = (): { n: number; amount: number } => { const L = (r.crash as any).bill.rows.get('glass'); return L ? { n: L.n, amount: L.amount } : { n: 0, amount: 0 }; }, a = line();
  for (const i of near(G, -40, -95).slice(0, 4)) G.smash(i, { x: 5, y: 0, z: 5 }, 15, 1); const b = line(); expect(b.n - a.n).toBe(4); console.log(`four windows: $${b.amount - a.amount}`);
  // the same price as the loose shop windows of this site, whatever the site charges
  const p = r.g.vehicles.player.pos; r.g.events.emit('smash', { type: PANE.type, value: r.g.props.defs[PANE.type].value, force: 0.4 + 15 / 25, pos: { x: p.x, y: 1, z: p.z + 30 }, vel: { x: 5, y: 0, z: 5 }, material: 'glass', big: true, instigator: 1 }); const c = line(); expect(c.amount - b.amount).toBeGreaterThan(15_000); expect((b.amount - a.amount) / 4).toBeCloseTo(c.amount - b.amount, -1);
  r.start('window-shopping', 3, true); r.until(() => r.crash.phase === 'launch', 20); expect(G.gone.length).toBe(0); expect(line().n).toBe(0);
});
