/**
 * What to go for: where the target of a plan step is right now (the marker during the crash), and the one thing worth trying next time
 * (the hint on the bill). Reads the game, changes nothing.
 */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import type { At, CrashSite } from '../../world/districts/data';
import type { Bill } from './bill';
import { BILL, PRICE } from './prices';

type Step = CrashSite['plan'][number];
/** $250K, $1.5M, $20M. */
export const brief = (n: number): string => (n >= 1e6 ? `$${n >= 1e7 ? Math.round(n / 1e6) : Math.round(n / 1e5) / 10}M` : `$${Math.round(n / 1e3)}K`);
/** An estimate should not look like an invoice. */
const about = (n: number): string => brief(n >= 2e7 ? Math.round(n / 5e6) * 5e6 : n >= 1e6 ? Math.round(n / 1e6) * 1e6 : Math.round(n / 1e5) * 1e5);
export const plain = (name: string): string => name.replace(/^the /i, '').toUpperCase();
const were = (name: string): string => (/s$/i.test(name) && !/bus$/i.test(name) ? 'were' : 'was'), cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** The target of a step: a car of that kind that still drives or waits, or the place where the thing stands. */
export function stepPlace(g: Game, s: CrashSite, p: Step, me: V3, out: V3, waits: (id: number) => boolean = () => true): V3 {
  const put = (a: At): V3 => { out.x = a.x; out.z = a.z; out.y = a.y ?? g.world.groundY(a.x, a.z) + 2.5; return out; }; if (p.mark) return put(p.mark);
  if (p.ref && g.vehicles.defs[p.ref]) {
    // whole ones first; a wreck will do as well: it can still be hit
    let best = 1e9, F = s.focus, to: V3 | null = null, up = 0; for (const v of g.vehicles.list) { if (v.def.id !== p.ref || (p.queue && !waits(v.id)) || v === g.vehicles.player || Math.hypot(v.pos.x - F.x, v.pos.z - F.z) > s.radius + 45) continue; const d = Math.hypot(v.pos.x - me.x, v.pos.z - me.z) + (v.wrecked ? 1000 : 0); if (d < best) { best = d; to = v.pos; up = v.def.half.y * 2 + 0.8; } }
    if (to) { out.x = to.x; out.y = to.y + up; out.z = to.z; return out; }
  }
  const t = p.ref ? s.targets.find((q) => q.ref === p.ref) : undefined; return put(t?.at ?? p.at ?? s.focus);
}

/** What one more thing would have been worth: its price and the multiplier it brings, on top of this bill. */
const worth = (b: Bill, price: number, mult: number, bonus = 0): number => (b.raw + price) * Math.min(BILL.multMax, b.mult + mult) + bonus - b.raw * b.mult;

/** One concrete thing for the next run, with what it would have been worth. At most 60 letters. */
export function nextTime(g: Game, s: CrashSite, b: Bill, done: readonly boolean[], picks: readonly { kind: string; gone: boolean }[], missed: boolean): string {
  if (missed) return 'Stay on the arrows, full gas. The middle is worth millions'; let best = 0, say = ''; const offer = (n: number, text: string) => { if (n > best) { best = n; say = text; } }, left = done.filter((d) => !d).length;
  s.plan.forEach((p, i) => {
    if (done[i]) return; const def = p.ref ? PRICE[p.ref] : undefined, big = p.kind === 'setpiece', heavy = (def ?? 0) > 1_500_000, n = worth(b, big ? BILL.piece : def ?? 400_000, (left === 1 ? 2 : 1) + (big || heavy ? 1 : 0), p.bonus);
    offer(left === 1 ? Math.max(n, s.medals[1] - b.total) : n, big ? (g.setpieces.list.some((q) => q.id === p.ref && q.fired) ? `${cap(p.name)} came down without you` : `${cap(p.name)} ${were(p.name)} still standing`) : p.land ? `You never landed on ${p.name}` : p.kind === 'hit' ? `You never hit ${p.name}` : `You never got to ${p.name}`);
  });
  if (!left) {
    for (const q of g.setpieces.list) if (!q.fired && (s.targets.some((t) => t.ref === q.id) || Math.hypot(q.pos.x - s.focus.x, q.pos.z - s.focus.z) < s.radius + 60)) offer(worth(b, BILL.piece, BILL.pieceMult), `${q.name} was still standing`);
    for (const p of picks) if (!p.gone && (p.kind === 'x2' || p.kind === 'x3')) offer(worth(b, 0, p.kind === 'x2' ? 1 : 2), `The ${p.kind} sign was still up`);
    for (const v of g.vehicles.list) if (v.heavy && !v.wrecked && Math.hypot(v.pos.x - s.focus.x, v.pos.z - s.focus.z) < s.radius + 25) offer(worth(b, PRICE[v.def.id] ?? 0, BILL.heavyMult), `A ${v.def.id === 'mixer' ? 'cement mixer' : v.def.id} got away in one piece`);
    if (!say) offer(worth(b, 0, 1), 'Steer into two more cars');
  }
  return say && `${say}: about +${about(best)}`;
}
