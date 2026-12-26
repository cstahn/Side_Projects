/** A tool, skipped unless MODES is set: free roam (with a place to go to), Midnight Rush, the arenas and the six duels driven by hand from start to end. MODES=1 CAR=rivet S=11 npx vitest run --silent=false tests/zz-driver-modes.test.ts */
import { expect, test } from 'vitest';
import { Hands } from '../src/debug/bot';
import type { Car } from '../src/vehicle/sim';
import { rig } from './modes-kit';
const E = process.env;
test.runIf(!!E.MODES)('other modes by hand', async () => {
  const r = await rig(5), v = r.modes.view, S = +(E.S ?? 11); Object.assign(r.g.settings.v, { autoDrive: false, steerHelp: true }); (r.input as any).device = 'touch'; if (E.CAR) (r.g.vehicles as any).setPlayerCar(E.CAR);
  const run = (name: string, go: () => void, secs: number, o = {}, each?: () => void) => {
    const H = new Hands(r.g, { sig: 0.14, turbo: true, seed: S, ...o }); r.input.override = null; let slow = 0, long = 0, still = 0, wrecks = 0, was = false, walls = 0, other = 0, sum = 0, n = 0; const w = new Map<string, number>(); r.drive((dt) => H.step(dt)); go(); r.until(() => v.phase === 'play', 14);
    const off = r.g.events.on('impact', (x: any) => { if (x.a.kind === 'player' && !x.b && x.speed > 8 && Math.abs(x.normal.y) < 0.6) walls++; }) as unknown as () => void;
    r.until(() => { const p = r.g.vehicles.player as Car; if (v.phase !== 'play') return true; each?.(); if (p.wrecked && !was) wrecks++; was = p.wrecked; if (!p.wrecked) { sum += p.speed; n++; if (p.speed < 4) { slow += 1 / 60; still += 1 / 60; long = Math.max(long, still); if (still > 1.5) { const k = `${Math.round(p.pos.x / 10) * 10},${Math.round(p.pos.z / 10) * 10}`; w.set(k, (w.get(k) ?? 0) + 1 / 60); } } else still = 0; const I = r.input.drive, i = p.input; if (p.hand && i.steer !== I.steer && !(v.mode === 'arena' && p.fwdSpeed < 0)) other++; } return false; }, secs);
    off?.(); console.log(`MODE ${name}: ${v.timeUsed.toFixed(0)} s, mean ${((sum / Math.max(1, n)) * 2.237).toFixed(0)} mph, wrecks ${wrecks}, resets ${H.n.resets}, walls ${walls}, slow ${slow.toFixed(0)} s (longest ${long.toFixed(1)}) ${[...w].map(([k, t]) => `${k}: ${t.toFixed(1)} s`).slice(0, 6).join(', ')}, place ${v.place}/${v.racers}, score ${Math.round((r.g.score as any).total ?? 0)}, somebody else steered in ${other} steps`); expect(other).toBe(0); r.until(() => v.phase !== 'play', 1); r.menu(); r.secs(0.2);
  };
  run('free roam', () => r.start('roam', 'free'), 120); const G = [{ x: 60, z: 600 }, { x: -600, z: 100 }, { x: 700, z: -300 }, { x: -300, z: -550 }]; let gi = 0;
  run('free roam, four places', () => { r.start('roam', 'free'); }, 260, {}, () => { const p = r.g.vehicles.player.pos; if (!r.modes.goal || Math.hypot(p.x - G[gi % 4].x, p.z - G[gi % 4].z) < 45) { gi++; const q = G[gi % 4]; r.modes.setGoal({ kind: 'place', id: 'g' + gi, name: 'Place ' + gi, pos: { x: q.x, y: r.g.world.groundY(q.x, q.z), z: q.z } }); } }); console.log(`MODE places reached: ${gi - 1}`); r.modes.setGoal(null);
  run('rush', () => r.start('roam', 'rush'), 140); for (const a of ['arena-bowl', 'arena-heavy', 'arena-storm', 'arena-last']) run(a, () => r.start('arena', a), 200);
  for (const k of ['nana', 'dex', 'moose', 'prudence', 'kid', 'accountant']) { (r.modes.challenge as any).duels.clear(); run(`duel ${k}`, () => r.start('race', `duel-${k}`), 200); console.log('   result', r.modes.result?.place); }
}, 5000000);
