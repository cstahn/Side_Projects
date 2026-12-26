/**
 * A tool, skipped unless DRIVE is set: whole races by hand, one line each. DRIVE=beginner,decent R=all FORM=0.12,0.5 S=11 CAR=rivet npx vitest run --silent=false tests/zz-driver-races.test.ts
 * beginner: sees 0.3 s late, turns in with an error of 0.25 s, drives a little under what the sign says, no turbo. decent: 0.2 s, 0.12 s, uses turbo on straights.
 */
import { test } from 'vitest';
import type { HandsWay } from '../src/debug/bot';
import { lap } from './corner-kit';
import { rig } from './modes-kit';
const E = process.env, WAY: Record<string, HandsWay> = { beginner: { sig: 0.25, react: 18, nerve: 0.92 }, decent: { sig: 0.12, turbo: true }, good: { sig: 0.08, turbo: true, nerve: 1.06 } };
test.runIf(!!E.DRIVE)('races by hand', async () => {
  const r = await rig(4), all = r.modes.races, ids = !E.R || E.R === 'all' ? all.map((e) => e.id) : E.R.split(','), sum: Record<string, number[]> = {}; if (E.CAR) (r.g.vehicles as any).setPlayerCar(E.CAR);
  for (const id of ids) for (const form of (E.FORM ?? '0.12').split(',').map(Number)) for (const who of E.DRIVE!.split(',')) for (const seed of (E.S ?? '11').split(',').map(Number)) {
    const e = all.find((q) => q.id === id) ?? { traffic: 0.5 }; let slow = 0, walls = 0; const off = r.g.events.on('impact', (x: any) => { if (x.a.kind === 'player' && !x.b && x.speed > 8 && Math.abs(x.normal.y) < 0.6) walls++; }) as unknown as () => void;
    (r.g.rng as any).seed(seed); const l = await lap(r, id, 'letgo', { by: { ...WAY[who], seed }, traffic: E.EMPTY ? 0 : ((e as any).traffic ?? 0.5), rivals: !E.EMPTY, form, max: 420, watch: () => { const p = r.g.vehicles.player; if (p.speed < 9) slow += 1 / 60; } }); off?.();
    const n = l.thumbs!.n, miss = l.took.filter((q) => !q.ok && !q.hit).length, hit = l.took.filter((q) => !q.ok && q.hit).length, first = l.rel[0] ?? 0; (sum[`${who} ${form}`] ??= []).push(l.place);
    console.log(`RACE ${id} ${form} ${who} ${seed}: place ${l.place}/${l.racers} in ${l.time.toFixed(0)} s, winner ${first > 0 ? `${first} s sooner` : 'me'}; corners ${l.took.length} missed ${miss} +${hit} hit, wrecks ${l.wrecks} resets ${n.resets} walls ${walls}, slow ${slow.toFixed(0)} s, mean ${((n.metres / n.secs) * 2.237).toFixed(0)} mph, others ${l.rel.join(' ')}${E.BAD ? `; bad ${l.took.filter((q) => !q.ok).map((q) => `${q.key}${q.hit ? '!' : ''}/${q.into.toFixed(0)} a${q.angle.toFixed(1)} half ${q.half?.toFixed(1)} r ${q.r?.toFixed(0)} vc ${q.vc?.toFixed(0)} ${q.why};`).join(' ')}` : ''}`);
  }
  for (const k in sum) console.log(`PLACES ${k}: mean ${(sum[k].reduce((a, b) => a + b, 0) / sum[k].length).toFixed(2)}, wins ${sum[k].filter((x) => x === 1).length}/${sum[k].length}, last three ${sum[k].filter((x) => x > 4).length}`);
}, 9000000);
