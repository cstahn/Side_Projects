/** A tool, not a check: writes down the two seconds before every hit of the robot with two thumbs (src/debug/bot.ts). TRACE=1 (2 = only the time lost) R=race-lumen S=11 TR=0.5 RI=1 npx vitest run tests/zz-car-trace.test.ts --silent=false */
import { test } from 'vitest';
import { lap } from './corner-kit';
import { rig } from './modes-kit';
test.skipIf(!process.env.TRACE)('every hit', async () => {
  const r = await rig(4), v = r.modes.view; for (const id of (process.env.R ?? 'race-lumen').split(',')) {
    const B: string[] = []; let last = 0, T = 0, quiet = 0, lostAt = 0, how = '', calm = 0; const lost: string[] = []; const L = await lap(r, id, 'letgo', { max: 300, by: { sig: 0.12, seed: +(process.env.S ?? 11), turbo: !!process.env.TU }, traffic: +(process.env.TR ?? 0), rivals: !!process.env.RI, form: 0.18, watch: () => {
      const p = r.g.vehicles.player as any, t = v.turn as any, C = p.corner, R = v.road; if (v.phase !== 'play') return; T += 1 / 60; quiet--;
      if (r.g.time.frame % 6 === 0) { B.push(`${T.toFixed(1)} v${p.speed.toFixed(0)} thumb ${p.input.steer.toFixed(2)} gas ${p.input.throttle} brake ${p.input.brake.toFixed(1)} yaw ${p.yawRate.toFixed(2)}  sign ${t ? `${t.dist.toFixed(0)} m ${t.angle.toFixed(2)} vc ${t.vc.toFixed(0)}` : v.compass ? 'needle' : '-'}  arc ${C.on ? (C.wait ? 'not yet' : C.r.toFixed(0)) : '-'}  side ${R ? `${R.side.toFixed(1)}/${R.half.toFixed(1)}` : '-'}  at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`); if (process.env.FROM && T >= +process.env.FROM && T < +(process.env.TO ?? 999)) console.log(B.at(-1) + ` h ${Math.atan2(-p.vel.x, -p.vel.z).toFixed(2)} ${v.around ? 'ROUND' : ''} ${r.modes.raceRules.way?.why}`); if (B.length > 20) B.shift(); }
      if (v.compass || v.around || p.wrecked || p.speed < 8) { if (!lostAt) { lostAt = T; how = `${v.compass ? 'needle' : v.around ? 'round' : p.wrecked ? 'wreck' : 'slow'} at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`; } calm = 0; } else if (lostAt && (calm += 1 / 60) > 1.5) { if (T - lostAt > 3) lost.push(`${how}: ${(T - lostAt - 1.5).toFixed(1)} s`); lostAt = 0; }
      if (process.env.TRACE === '1' && ((p.stun > 0.1 && last <= 0.1) || (p.touching > 0 && p.speed > 20)) && quiet < 0) { quiet = 150; console.log(`== ${id}\n${B.join('\n')}`); B.length = 0; } last = p.stun;
    } }); console.log(id, L.time.toFixed(0), 's, place', L.place, ' longer than 1.5 s lost, slow or wrecked:', lost.join('; '), ' metres', L.thumbs!.n.metres.toFixed(0), ' missed:', L.took.filter((q) => !q.ok).map((q) => `${q.key} ${q.angle.toFixed(1)} ${q.why}${q.hit ? ' hit' : ''}`).join('; '));
  }
}, 900000);
