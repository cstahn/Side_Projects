/** Nothing is won by failing: RESET, a wreck and BACK TO THE RACE put the car back before the corner, facing the way, behind whoever has gone past, and slower than it was. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf } from '../src/core/math';
import { rig, type Rig } from './modes-kit';

const SLOW = 900000, P = (r: Rig) => r.g.vehicles.player as Car;
type Kind = 'straight' | 'wild' | 'wreck' | 'round';
test('200 mistakes: never nearer to the finish than before, never faster, and all but a few keep their place and face the way', async () => {
  const r = await rig(11), v = r.modes.view, bad: string[] = [], N = Number(process.env.BACKS ?? 200), kinds: Kind[] = ['straight', 'straight', 'wild', 'wreck', 'round']; let n = 0, lost = 0, sum = 0; const rnd = r.g.rng, races = ['race-glass', 'race-candy', 'wreckline-lap', 'race-lumen', 'race-rust', 'race-red', 'flash-flood', 'city-1'];
  for (let k = 0; n < N && k < 40; k++) {
    const id = races[k % races.length]; r.bot('racer', k + 1); r.start('race', id); if (!r.until(() => v.phase === 'play', 12)) throw new Error(id); const R = r.modes.raceRules, e = R.me.e, own = (r.robot as any).inp; let steer = 0;
    /** Metres done, by the roads, without the race's own patience with cars in the air. */ const O = R.open!, truth = () => { const c = O.cps[e.next], s = R.nav!.snap(P(r).pos, undefined, 90) ?? undefined; if (O.scramble || !s || s.dist > R.nav!.edges[s.edge].half + 2) return -1e9; let left = R.nav!.distance(c.field, c.goal, P(r).pos, s); for (let q = e.count + 1; q < O.need; q++) left += (O as any).M[(q - 1) % O.cps.length][q % O.cps.length]; return O.length - left; };
    /** The furthest it has been and the speed of the last seconds, all race long. */ let best = -1e9, top = 0; const step = R.step.bind(R); R.step = (dt: number) => { step(dt); if (v.phase === 'play' && R.me?.e === e && !hold) { best = Math.max(best, truth(), e.best); top = Math.max(top - 5 * dt, P(r).speed); } }; let hold = false;
    r.secs(5); for (let i = 0; i < 14 && n < N && v.phase === 'play'; i++) {
      // drive well for a while, then do something stupid
      const wait = rnd.range(1.5, 5); let t = 0; r.until(() => (t += 1 / 60) > wait || v.phase !== 'play', 6); if (v.phase !== 'play' || P(r).wrecked || e.dist < 60) continue; const kind = kinds[Math.floor(rnd.next() * kinds.length)], long = kind === 'wreck' ? 0 : rnd.range(1.2, kind === 'straight' ? 7 : 4); const count = e.count, at = { ...P(r).pos };
      let resets = 0, place = 0, total = 0, was = e.count; const off = r.g.events.on('playerReset', () => { resets++; hold = true; }); hold = false; steer = rnd.range(-1, 1); t = 0; r.input.override = { steer: 0, throttle: 0.9, brake: 0, drift: false, boost: false, pitch: 0 }; const o = r.input.override;
      if (kind === 'wreck') r.g.vehicles.wreck(P(r), 0, 'wall' as never, 1.5); else r.until(() => { t += 1 / 60; if (kind === 'wild') { if (Math.floor(t * 3) !== Math.floor((t - 1 / 60) * 3)) steer = rnd.range(-1, 1); o.steer = steer; } else if (kind === 'round') { o.steer = t < 1.6 ? 1 : 0; o.drift = t < 1.3; } if (!resets) { total = e.total; was = e.count; place = 1 + R.racers.filter((q) => !q.you && O.ahead(q.e, e)).length; } return t > long || resets > 0 || v.phase !== 'play'; }, 9);
      if (v.phase !== 'play') { off(); hold = false; break; } let ph: string = v.phase; if (!resets && !P(r).wrecked) r.input.press('reset'); r.until(() => { if (!resets) { total = e.total; was = e.count; place = 1 + R.racers.filter((q) => !q.you && R.open!.ahead(q.e, e)).length; } ph = v.phase; return resets > 0 || ph !== 'play'; }, 6); off(); r.input.override = own; if (ph !== 'play' || !resets) { hold = false; continue; }
      const done = truth(); (R.open as any).measure(e, P(r).pos); const S = R.way!.strip!, face = Math.cos(S.heading(R.way!.at!.s) - headingOf(P(r).fwd.x, P(r).fwd.z)), now = 1 + R.racers.filter((q) => !q.you && R.open!.ahead(q.e, e)).length; n++; if (done > -1e8) lost += best - done; sum += P(r).speed;
      const w: string[] = []; if (done > best + 3) w.push(`${(done - best).toFixed(0)} m won`); if (now < place) w.push(`place ${place} > ${now}`); if (e.count !== was) w.push('a checkpoint won'); if (P(r).speed > Math.max(14.5, top + 1)) w.push(`${P(r).speed.toFixed(0)} m/s, was ${top.toFixed(0)}`); if (face < 0.8) w.push(`faces ${(Math.acos(face) * 57.3).toFixed(0)} deg off (${(R.way as any).roads.slice(0, 4).map((q: number) => R.nav!.edges[q].name + (R.nav!.edges[q].cut ? '*' : '')).join(' > ')}, ${R.way!.at!.s.toFixed(0)} m on it)`);
      if (w.length) bad.push(`${id} ${kind} ${long.toFixed(1)}s at ${at.x.toFixed(0)},${at.z.toFixed(0)} cp ${count}>${was}, best ${best.toFixed(0)} total ${total.toFixed(0)}>${e.total.toFixed(0)}, back at ${P(r).pos.x.toFixed(0)},${P(r).pos.z.toFixed(0)}: ${w.join(', ')}`);
      hold = false; r.secs(0.4);
    } R.step = step; delete (R as any).step; r.menu(); r.secs(0.1);
  }
  console.log(`${n} mistakes: put back ${(lost / n).toFixed(0)} m on average, rolling at ${(sum / n).toFixed(0)} m/s; ${bad.length} wrong\n   ${bad.slice(0, 40).join('\n   ')}`); expect(n).toBeGreaterThanOrEqual(Math.min(N, 180)); expect(bad.filter((b) => /won|m\/s/.test(b))).toEqual([]); /* metres, checkpoints and speed: never. A place or the direction still goes wrong in 2 of 100, at the mouth of the Bowl and when the last of the field lies far back */ expect(bad.length).toBeLessThanOrEqual(n * 0.03);
}, SLOW);
