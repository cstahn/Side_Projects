/**
 * Waiting must not pay. Every site, the same launch and the same first hit (the decent driver, same seed), then three players for the wreck:
 *   idle   gas and BOOST from the start line, never steers, lets go of everything at the first hit (a real hands-off run)
 *   none   hands off        boom   never steers, presses BOOM the moment it lights up        steer   the decent driver goes on        great   the great driver goes on        (best = great from the start)
 * Every line also says what became of the open steps: `taken` = the target went (set piece down, or nothing of it left) without the player while they could still act, `fuse` = what the marker stands on
 * was gone by then, `lucky` = when LUCKY came and whether the step could still be done, `end` = when the player's part was over, `fell` = set pieces that let go and landed.
 * Slow, so it only runs when asked: CRASH_BALANCE=1-3 [SITE=four-way,off-ramp] [WHO=none,steer] [OUT=/tmp/x.jsonl] npx vitest run --maxWorkers=1 tests/crash-balance.test.ts
 */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SITE_LIST } from '../src/modes/crash/list';
import type { CrashRig } from './crash-kit';
import { crashRig } from './crash-kit';
import { PROPS } from '../src/world/propdefs';

/** Whole ones of a kind of prop within r metres of a place. */
function whole(r: CrashRig, x: number, z: number, far: number, is: (id: string) => boolean): number { const P = r.g.props as any; let n = 0; for (let i = 0; i < P.n; i++) if (P.state[i] === 0 && Math.hypot(P.pos[i * 4] - x, P.pos[i * 4 + 2] - z) < far && is(P.kinds[P.type[i]].def.id)) n++; return n; }

const ask = process.env.CRASH_BALANCE, [a, b] = (ask ?? '1-1').split('-').map(Number), sites = process.env.SITE?.split(',') ?? SITE_LIST.map((r) => r[0]), kinds = (process.env.WHO ?? 'none,steer,great').split(',');
test.skipIf(!ask)('hands off is bronze at most, and less than half of what steering and BOOM make of the same hit', async () => {
  const bad: string[] = []; for (const id of sites) {
    const sum: Record<string, number> = {}; for (let seed = a; seed <= (b || a); seed++) for (const who of kinds) {
      const r = await crashRig(), c = r.crash, C = c.crash; r.pad.override = null; r.start(id, seed, true); if (who === 'idle') { r.bot.stop(); r.pad.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }; } else r.bot.start(who === 'best' ? 'great' : 'decent', seed * 31 + 5); r.until(() => C.phase !== 'launch', 30); const P = r.g.vehicles.player.pos, F = c.site!.focus, off = Math.round(Math.hypot(P.x - F.x, P.z - F.z));
      const pad = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0, actions: [] as 'detonate'[] }; if (who === 'none' || who === 'boom' || who === 'idle') { r.bot.stop(); r.pad.override = pad; } else if (who === 'great') r.bot.skill = 'great';
      let secs = 0, cars = 0; const plan = () => C.plan.map((p) => (p.done ? 'Y' : p.lucky ? 'l' : '-')).join(''), steps: string[] = []; let was = plan();
      // what happens to the open steps, seen from outside
      const S = c.site!, act = () => C.phase === 'crash' && !C.last, taken: string[] = [], fuse: string[] = [], lucky: string[] = [], fell: string[] = [], at: Record<string, number> = {}, out = new Set<number>(), dud = new Set<number>(), tip = new Set<number>(); let end = 0, boom = -99, blasts = 0, high = 0, act_ = 0, again = 0;
      const off1 = r.g.events.on('setPieceFired', (e) => { fell.push(`${e.id}/${e.by}@${secs.toFixed(1)}`); }) as unknown as () => void, off2 = r.g.events.on('setPieceLanded', (e) => { fell.push(`${e.id} down@${secs.toFixed(1)}`); }) as unknown as () => void, down = { x: 0, y: -1, z: 0 }, near = S.plan.map((p) => (p.kind === 'setpiece' && p.mark ? whole(r, p.mark.x, p.mark.z, 6, (k) => PROPS[k].effect === 'explode') : 0));
      const look = () => { if (who === 'boom') pad.actions = C.detonator.ready ? ['detonate'] : []; if (act()) { end = secs; act_++; if (C.again) again++; const h = r.g.physics.ray({ x: P.x, y: P.y - 0.2, z: P.z }, down, 60, 0xffff, r.g.vehicles.player.body); if (!h || h.dist > 6) high++; } if (C.detonator.blasts > blasts) { blasts = C.detonator.blasts; if (act()) boom = secs; } S.plan.forEach((p, i) => { const v = C.plan[i], q = p.kind === 'setpiece' ? r.g.setpieces.list.find((x) => x.id === p.ref) : undefined;
        if (v.lucky && !tip.has(i)) { tip.add(i); lucky.push(`${i + 1}${p.kind}@${secs.toFixed(1)}${q ? (q.fired ? '' : ' OPEN') : ' OPEN'}${act() ? ' ACT' : ''}${secs - boom < 3 ? ' BOOM' : ''}`); }
        if (v.done || out.has(i)) return; if (q?.fired) { at[i] ??= act() ? secs : -1; if (secs - Math.abs(at[i]) > 0.4 || at[i] < 0) { out.add(i); if (at[i] > 0) taken.push(`${i + 1}@${at[i].toFixed(1)}`); } }
        else if (act() && p.kind === 'hit' && p.ref && PROPS[p.ref] && Math.round(secs * 60) % 20 === 0 && !whole(r, S.focus.x, S.focus.z, S.radius + 30, (k) => k === p.ref)) { out.add(i); taken.push(`${i + 1}@${secs.toFixed(1)}`); }
        if (near[i] && !dud.has(i) && !q?.fired && act() && Math.round(secs * 60) % 20 === 0 && !whole(r, p.mark!.x, p.mark!.z, 6, (k) => PROPS[k].effect === 'explode')) { dud.add(i); fuse.push(`${i + 1}@${secs.toFixed(1)}`); } }); };
      r.until(() => { secs += 1 / 60; look(); cars = Math.max(cars, r.g.vehicles.list.length); const p = plan(); if (p !== was) { steps.push(`${p}@${secs.toFixed(1)}`); was = p; } return C.phase === 'bill' || C.phase === 'done'; }, 60);
      off1?.(); off2?.(); const B = c.bill, M = (n: number) => +(n / 1e6).toFixed(2), s = JSON.stringify({ id, seed, who, bill: M(B.total), medal: C.medal, medals: c.site!.medals.map(M), mult: B.mult, raw: M(B.raw), bonus: M(B.bonus), round: M(B.round), plan: plan(), steps, taken, fuse, lucky, high: +(high / Math.max(1, act_)).toFixed(3), again: +(again / 60).toFixed(1), end: +end.toFixed(1), fell, wrecks: B.wrecks, props: B.props, pieces: B.pieces, blasts: B.blasts, bangs: c.show.bangs, direct: c.log.direct, secs: +secs.toFixed(1), off, cars, missed: c.missed, lines: B.lines(99).map((l) => `${l.text}:${M(l.amount)}`) });
      r.bot.stop(); r.pad.override = null; console.log(s); if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n'); sum[who] = (sum[who] ?? 0) + B.total; if ((who === 'none' || who === 'idle') && C.medal > 1) bad.push(`${id} #${seed}: hands off is worth medal ${C.medal}`);
    }
    if (sum.none && sum.steer && sum.none > sum.steer * 0.5) bad.push(`${id}: hands off earns ${Math.round((100 * sum.none) / sum.steer)}% of a decent player`);
  } expect(bad).toEqual([]);
}, 7_200_000);
