import { test } from 'vitest';
import { arms } from './weapons-kit';
test.skipIf(!process.env.COST)('cost: 60 cars, eight rockets in the air, aim', async () => {
  const r = await arms(30, { city: true }); for (let i = 0; i < 60; i++) r.car('sedan', 'traffic', (i % 6) * 5 - 12, 270 - Math.floor(i / 6) * 14); r.run(0.2); const T = { fix: [] as number[], post: [] as number[], blast: [] as number[] }; const f = r.w.fixedUpdate.bind(r.w), p = r.w.postPhysics.bind(r.w), b = r.harm.blast.bind(r.harm); r.w.fixedUpdate = (d) => { const t = performance.now(); f(d); T.fix.push(performance.now() - t); }; r.w.postPhysics = (d) => { const t = performance.now(); p(d); T.post.push(performance.now() - t); }; (r.harm as any).blast = (...a: any[]) => { const t = performance.now(); const x = (b as any)(...a); T.blast.push(performance.now() - t); return x; };
  for (let i = 0; i < 40; i++) { r.w.reload(r.me); r.w.fire(r.me); r.run(0.16); } const q = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)]?.toFixed(3); for (const [k, a] of Object.entries(T)) console.log(k, 'middle', q(a, 0.5), '95 %', q(a, 0.95), 'worst', q(a, 1), 'ms', a.length);
});
