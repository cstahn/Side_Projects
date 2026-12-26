/**
 * What to go for: where the target of a plan step is right now (the marker during the crash), the way there with nothing but left and right
 * (Lead), and the one thing worth trying next time (the hint on the bill). Reads the game, changes nothing.
 */
import type { Game, HouseInfo } from '../../core/contracts';
import type { V3 } from '../../core/types';
import type { At, CrashSite } from '../../world/districts/data';
import { clamp, wrapPi } from '../../core/math';
import type { Bill } from './bill';
import { BILL, LEAD, PILE, pileWorth, PRICE } from './prices';

type Step = CrashSite['plan'][number];
/** $250K, $1.5M, $20M. */
export const brief = (n: number): string => (n >= 1e6 ? `$${n >= 1e7 ? Math.round(n / 1e6) : Math.round(n / 1e5) / 10}M` : `$${Math.round(n / 1e3)}K`);
/** An estimate should not look like an invoice. */
const about = (n: number): string => brief(n >= 2e7 ? Math.round(n / 5e6) * 5e6 : n >= 1e6 ? Math.round(n / 1e6) * 1e6 : Math.round(n / 1e5) * 1e5);
export const plain = (name: string): string => name.replace(/^the /i, '').toUpperCase();
const were = (name: string): string => (/s$/i.test(name) && !/bus$/i.test(name) ? 'were' : 'was'); export const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** The target of a step: a car of that kind that still drives or waits, or the place where the thing stands. */
export function stepPlace(g: Game, s: CrashSite, p: Step, me: V3, out: V3, waits: (id: number) => boolean = () => true): V3 {
  const put = (a: At): V3 => { out.x = a.x; out.z = a.z; out.y = a.y ?? g.world.groundY(a.x, a.z) + 2.5; return out; }; if (p.kind === 'hit' && p.ref && !g.vehicles.defs[p.ref]) { const w = whole(g, s, p, me, out); if (w) return put(w); } if (p.mark) return put(p.mark);
  if (p.ref && g.vehicles.defs[p.ref]) {
    // whole ones first; a wreck will do as well, it can still be hit: one close by is better than a whole one at the other end of the street. And the marker does not hop to a car that is only a step nearer
    let best = 1e9, F = s.focus, to: V3 | null = null, up = 0; for (const v of g.vehicles.list) { if (v.def.id !== p.ref || (p.queue && !waits(v.id)) || v === g.vehicles.player || Math.hypot(v.pos.x - F.x, v.pos.z - F.z) > s.radius + 45) continue; const d = Math.hypot(v.pos.x - me.x, v.pos.z - me.z) + (v.wrecked ? LEAD.wreck : 0) - (Math.hypot(v.pos.x - out.x, v.pos.z - out.z) < 3 ? LEAD.stay : 0); if (d < best) { best = d; to = v.pos; up = v.def.half.y * 2 + 0.8; } }
    if (to) { out.x = to.x; out.y = to.y + up; out.z = to.z; return out; }
  }
  const t = p.ref ? s.targets.find((q) => q.ref === p.ref) : undefined; return put(t?.at ?? p.at ?? s.focus);
}

/** Something that breaks and stands still: shop windows in houses and loose ones, once per site. */
interface Thing { x: number; y: number; z: number; ok(): boolean }
const known = new WeakMap<object, Map<string, Thing[]>>();
function things(g: Game, s: CrashSite, ref: string): Thing[] {
  const P = g.props as unknown as { n?: number; kinds: { def: { id: string } }[]; type: ArrayLike<number>; pos: ArrayLike<number>; state: ArrayLike<number>; glass?: { panes: readonly { x: number; y: number; z: number }[]; isBroken(i: number): boolean } | null }; let m = known.get(P); if (!m) known.set(P, (m = new Map())); const key = `${s.id} ${ref} ${P.n ?? 0}`; let L = m.get(key); if (L) return L; m.set(key, (L = []));
  const near = (x: number, z: number): boolean => Math.hypot(x - s.focus.x, z - s.focus.z) < s.radius + 30; if (ref === 'shop_window') P.glass?.panes.forEach((p, i) => { if (near(p.x, p.z)) L.push({ x: p.x, y: p.y + 3, z: p.z, ok: () => !P.glass!.isBroken(i) }); });
  for (let i = 0; i < (P.n ?? 0); i++) if (P.kinds[P.type[i]].def.id === ref && near(P.pos[i * 4], P.pos[i * 4 + 2])) L.push({ x: P.pos[i * 4], y: P.pos[i * 4 + 1] + 3, z: P.pos[i * 4 + 2], ok: () => P.state[i] === 0 }); return L;
}
/** Where the marker of a step about such things stands: at its mark for as long as one there is whole, else at the whole one where it stands already, else at the nearest. Null: there are none left, or none at all. */
function whole(g: Game, s: CrashSite, p: Step, me: V3, was: V3): At | null {
  let best = 1e9, to: Thing | null = null; const M = p.mark; for (const q of things(g, s, p.ref!)) { if (!q.ok()) continue; const m = M ? Math.hypot(q.x - M.x, q.z - M.z) : 1e9; if (m < 3) return M!; const d = m < 10 ? m - 1000 : Math.hypot(q.x - was.x, q.z - was.z) < 0.5 ? -1 : Math.hypot(q.x - me.x, q.z - me.z); if (d < best) { best = d; to = q; } } return to;
}
/** Does the road leave the way that the car looks at the start, by more than its own lane, before the site? Then nobody should be told to go straight on. */
export function bends(s: CrashSite): boolean { const L = s.launch, x = -Math.sin(L.heading), z = -Math.cos(L.heading), R = Math.hypot(s.focus.x - L.x, s.focus.z - L.z) - s.radius; return s.line.some((q) => Math.hypot(q.x - L.x, q.z - L.z) < R && Math.abs((q.x - L.x) * z - (q.z - L.z) * x) > 7); }

/** Houses that can fall (world/houses.ts) and belong to this site: the briefing names them, and with the plan done they are what is left to go for. Read from the city, so a house may come, go or move without a word here. */
export const shopsOf = (g: Game, s: CrashSite): HouseInfo[] => (g.houses?.list ?? []).filter((h) => h.stage < 2 && Math.hypot(h.pos.x - s.focus.x, h.pos.z - s.focus.z) < s.radius + 10);
/** NEARLY FRESH, as somebody would write it. */ export const called = (name: string): string => name.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
/** What one more thing would have been worth: its price and the multiplier it brings, on top of this bill. */
const worth = (b: Bill, price: number, mult: number, bonus = 0): number => (b.raw + price) * Math.min(BILL.multMax, b.mult + mult) + bonus - b.raw * b.mult;

/** One concrete thing for the next run, with what it would have been worth. At most 60 letters. */
export function nextTime(g: Game, s: CrashSite, b: Bill, done: readonly boolean[], picks: readonly { kind: string; gone: boolean }[], missed: boolean, /** Steps for which the screen has said "Now!": only those can have been missed by a moment. */ chance: ReadonlySet<number> = new Set()): string {
  if (missed) return 'Stay on the arrows, full gas. The middle is worth millions'; let best = 0, say = ''; const offer = (n: number, text: string) => { if (n > best) { best = n; say = text; } }, left = done.filter((d) => !d).length;
  s.plan.forEach((p, i) => {
    if (done[i]) return; const def = p.ref ? PRICE[p.ref] : undefined, big = p.kind === 'setpiece', heavy = (def ?? 0) > 1_500_000, n = worth(b, big ? BILL.piece : def ?? 400_000, (left === 1 ? 2 : 1) + (big || heavy ? 1 : 0), p.bonus);
    offer(left === 1 ? Math.max(n, s.medals[1] - b.total) : n, big ? (g.setpieces.list.some((q) => q.id === p.ref && q.fired) ? (chance.has(i) ? `Too late for ${p.name}` : `Go for ${p.name} sooner`) : `${cap(p.name)} ${were(p.name)} still standing`) : p.land ? `You never landed on ${p.name}` : p.kind === 'hit' ? `You never hit ${p.name}` : `You never got to ${p.name}`);
  });
  if (!left) {
    for (const q of g.setpieces.list) if (!q.fired && (s.targets.some((t) => t.ref === q.id) || Math.hypot(q.pos.x - s.focus.x, q.pos.z - s.focus.z) < s.radius + 60)) offer(worth(b, BILL.piece, BILL.pieceMult), `${q.name} was still standing`);
    for (const h of shopsOf(g, s)) offer(worth(b, BILL.house[h.size], b.houses < BILL.houses ? 1 : 0), `${called(h.name)} was still standing`);
    for (const p of picks) if (!p.gone && (p.kind === 'x2' || p.kind === 'x3')) offer(worth(b, 0, p.kind === 'x2' ? 1 : 2), `The +x${p.kind === 'x2' ? 1 : 2} sign was still up`);
    for (const v of g.vehicles.list) if (v.heavy && !v.wrecked && Math.hypot(v.pos.x - s.focus.x, v.pos.z - s.focus.z) < s.radius + 25) offer(worth(b, PRICE[v.def.id] ?? 0, BILL.heavyMult), `A ${v.def.id === 'mixer' ? 'cement mixer' : v.def.id} got away in one piece`);
    if (!say) offer(worth(b, 0, 1), 'Steer into two more cars');
  }
  { const n = PILE.step - (b.wrecks % PILE.step), to = b.wrecks + n; if (b.wrecks && n <= 2 && to <= PILE.step * PILE.top) offer(worth(b, 0, 1) + pileWorth(to) - b.pile, n === 1 ? `One more car makes ${to}` : `Two more cars make ${to}`); }
  return say && `${say}: about +${about(best)}`;
}

/**
 * THE WAY TO THE MARKER WITH LEFT AND RIGHT ALONE. A phone has no stick for up and down in a crash, so two things work together:
 *   side     the edge of the picture at which the arrow stands while the marker is out of view. Left or right of the wreck that is plain. Behind it both ways round are about the same, and a target
 *            that swings from one side to the other must not pull the arrow with it: the side stays for as long as the thumb is held that way, until the other way is clearly the shorter one.
 *   course   where a held thumb pushes: sideways as always, and by itself away from the lens or towards it as well, the more the marker lies above or below the wreck in the picture. With the arrow
 *            the way bends round to the marker like a U-turn, also when the marker has passed behind the wreck to the other side. Steering away from it gets none of that, and no thumb no push.
 */
export class Lead {
  side: -1 | 1 = 1; private name = ''; private yaw = 0; private out = { x: 0, z: 0 };
  reset(): void { this.name = ''; }
  /** Once per picture. yaw = which way the picture looks, thumb = the stick, -1 to 1. */
  look(name: string, me: V3, to: V3, yaw: number, thumb: number): -1 | 1 {
    const x = to.x - me.x, z = to.z - me.z, sy = Math.sin(yaw), cy = Math.cos(yaw), a = Math.atan2(x * cy - z * sy, -x * sy - z * cy), past = Math.PI - Math.abs(a), held = Math.abs(thumb) > 0.1 ? (thumb < 0 ? -1 : 1) : 0, fresh = name !== this.name; this.yaw = yaw; this.name = name;
    if (fresh) return (this.side = held && past < LEAD.free ? held : a < 0 ? -1 : 1); // straight behind: the way the thumb is held already
    if (a * this.side < 0 && past > (held === this.side ? (Math.hypot(x, z) < LEAD.close ? LEAD.past : LEAD.held) : held ? 0 : LEAD.free)) this.side = this.side > 0 ? -1 : 1; return this.side;
  }
  /** Which way a thumb pushes, flat, at most 1 long. yaw = what the stick is read against, up = the part away from the lens that it has without a marker. */
  course(steer: number, up: number, yaw: number, me: V3, to: V3 | null): { x: number; z: number } {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), S = steer < 0 ? -1 : 1, m = Math.abs(steer); let f = up, r = steer; if (to && m) {
      const x = to.x - me.x, z = to.z - me.z, d = Math.hypot(x, z) || 1, ahead = (-x * sy - z * cy) / d, to_ = (S * (x * cy - z * sy)) / d; /* how much of the way lies on the side of the thumb */
      const round = ahead < 0.2 && S === this.side && Math.abs(wrapPi(yaw - this.yaw)) < 0.5 /* the thumb is where the arrow stands */, fair = to_ >= 0 || round, w = (fair ? 1 : clamp(1 + to_ / LEAD.away, 0, 1)) * clamp((d - 2) / 6, 0, 1);
      const side = fair && ahead < 0.2 ? clamp(LEAD.back + (to_ < 0 ? 3 : 0.6) * to_, -1, 1) : clamp(LEAD.across + (to_ < 0 ? 2 : 0.8) * to_, 0, 1); f = up * (1 - w) + ahead * w * m; r = steer * (1 - w * (1 - side));
    }
    const o = this.out; o.x = -sy * f + cy * r; o.z = -cy * f - sy * r; const l = Math.hypot(o.x, o.z); if (l > 1) { o.x /= l; o.z /= l; } return o;
  }
}
