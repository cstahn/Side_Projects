/**
 * AUTO camera of the replay. The whole film is cut once, when the replay opens; after that every moment of the tape has its place for the camera, forwards, backwards and standing still.
 *   run-up      low beside the car                     first hit   from the side, in slow motion
 *   after it    behind and above the wreck             the biggest blast   from above, in slow motion
 *   something huge comes down   from far enough away   the end     a slow walk round the pile-up, which goes on when the tape is over
 */
import type { V3 } from '../core/types';
import { clamp, lerp, smooth } from '../core/math';

export type ShotKind = 'run' | 'hit' | 'follow' | 'blast' | 'giant' | 'orbit';
/** One piece of film, in notes of the tape. at = what it looks at when that does not move, yaw = from where. */
export interface Shot { kind: ShotKind; from: number; to: number; at: V3; yaw: number; dist: number; high: number; fov: number }
export interface Moment { f: number; p: V3; k: number }
export interface Story { start: number; end: number; hz: number; /** First hard hit of the player, biggest blast, the fall of something huge (let go, landed). */ hit: Moment | null; blast: Moment | null; /** Other hard hits on the way there. */ more?: Moment[]; giant: { from: number; to: number; p: V3 } | null; /** Middle of the wrecks at the end. */ pile: V3; spread: number; /** Where the player's car is at a note. */ car(f: number, o: V3): V3; /** The way it goes there, radians, as (sin, cos) looks along it. */ way(f: number): number; /** Share of the way from a place in this direction that is open, 0..1. */ open(p: V3, yaw: number, dist: number, high: number): number }
export interface Pose { p: V3; at: V3; fov: number }

const V = (): V3 => ({ x: 0, y: 0, z: 0 }), A = V(), B = V();
/** The direction with the freest view, the wanted one first. */
function side(S: Story, p: V3, want: number, dist: number, high: number, also?: V3): number { let best = -9, yaw = want; for (const o of [0, Math.PI, .5, -.5, Math.PI + .5, Math.PI - .5, 1.1, -1.1]) { const y = want + o, k = Math.min(S.open(p, y, dist, high), also ? S.open(also, y, dist, high) : 1) - Math.abs(Math.sin(o / 2)) * .06; if (k > best + .03) { best = k; yaw = y; } if (best > .93) break; } return yaw; }

export function cut(S: Story): Shot[] {
  const s = S.hz, list: Shot[] = [], add = (kind: ShotKind, from: number, to: number, at: V3, yaw: number, dist: number, high: number, fov: number): void => {
    from = Math.max(S.start, from); to = Math.min(S.end, to); if (to - from < s * .45) return; for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; if (q.to <= from || q.from >= to) continue; if (q.from < from && q.to > to) { list.push({ ...q, from: to }); q.to = from; } else if (q.from < from) q.to = from; else if (q.to > to) q.from = to; else list.splice(i, 1); } list.push({ kind, from, to, at: { ...at }, yaw, dist, high, fov });
  };
  const h = S.hit, first = h ? h.f : S.end; S.car((S.start + S.end) / 2, A); add('follow', S.start, S.end, A, 0, 8.5, 3, 44);
  { const from = Math.max(S.start, Math.min(first, S.end) - s * 5), f = Math.min(first, from + s * 2); S.car(f, A); const w = S.way(f); add('run', from, first, A, w, S.open(A, w + Math.PI / 2, 5, .9) >= S.open(A, w - Math.PI / 2, 5, .9) ? 1 : -1, 0, 46); }
  const far = clamp(6 + S.spread * .9, 9, 26), round = side(S, S.pile, S.way(S.end) + 2.4, far, .42), calm = Math.max(S.end - s * 2.2, (h?.f ?? 0) + s * 1.25); add('orbit', calm, S.end + 1, S.pile, round, far, .36, 42);
  for (const m of S.more ?? []) { S.car(m.f + s * .3, B); add('hit', m.f - s * .7, m.f + s * 1.1, m.p, side(S, m.p, S.way(m.f - 3) + Math.PI / 2, 9.5, .2, B), 9.5, .22, 44); }
  if (S.giant) { const g = S.giant, d = clamp(Math.hypot(g.p.x - S.pile.x, g.p.z - S.pile.z) + 34, 44, 74); add('giant', g.from - s * .2, g.to + s * 1.3, g.p, side(S, g.p, Math.atan2(S.pile.x - g.p.x, S.pile.z - g.p.z), d, .3), d, .26, 48); }
  if (S.blast && (!h || Math.abs(S.blast.f - h.f) > s * .8)) add('blast', S.blast.f - s * .55, S.blast.f + s * 1.5, S.blast.p, side(S, S.blast.p, S.way(S.blast.f) + 2.6, 24, 1), 24, .82, 46);
  if (h) { S.car(h.f - s * .35, B); const fire = !!S.blast && Math.abs(S.blast.f - h.f) < s * 1.3 && Math.hypot(S.blast.p.x - h.p.x, S.blast.p.z - h.p.z) < 16, d = fire ? 13 : 8.5; /* not inside the fireball */ add('hit', h.f - s * .6, h.f + s * 1.25, h.p, side(S, h.p, S.way(h.f - 3) + Math.PI / 2, d, .18, B), d, .2, fire ? 42 : 40); }
  list.sort((a, b) => a.from - b.from); // a snippet that was left over between two shots goes to the one before it
  for (let i = list.length - 1; i > 0; i--) if (list[i].to - list[i].from < s * .5) { list[i - 1].to = list[i].to; list.splice(i, 1); } else if (list[i].kind === list[i - 1].kind && list[i].kind === 'follow') { list[i - 1].to = list[i].to; list.splice(i, 1); }
  if (list.length > 1 && list[0].to - list[0].from < s * .5) { list[1].from = list[0].from; list.shift(); }
  if (list[list.length - 1]?.kind !== 'orbit') { list[list.length - 1].to = S.end; list.push({ kind: 'orbit', from: S.end, to: S.end + 1, at: { ...S.pile }, yaw: round, dist: far, high: .36, fov: 42 }); } /* and when the tape is over, round what is left */ return list;
}
export const shotAt = (L: readonly Shot[], f: number): Shot | null => { for (const q of L) if (f < q.to) return q; return L[L.length - 1] ?? null; };
/** How fast time runs at a note when AUTO decides: a quarter at the first hit and at the blast. */
export function pace(S: Story, f: number): number { const s = S.hz, slow = (m: Moment | null, a: number, b: number): number => (m ? smooth(m.f - s * a - 5, m.f - s * a, f) * (1 - smooth(m.f + s * b, m.f + s * b + 8, f)) : 0); return lerp(1, .22, Math.max(slow(S.hit, .10, .55), slow(S.blast, .05, .6))); }
/** How steep the way is there. */
export function slope(S: Story, f: number): number { S.car(f - 4, B); const x = B.x, y = B.y, z = B.z; S.car(f + 4, B); const l = Math.hypot(B.x - x, B.z - z); return l < 1 ? 0 : clamp((B.y - y) / l, -.6, .6); }
/** Where the camera stands. extra = seconds since the tape stood still at its end, for the walk round the pile-up. */
export function frameOf(S: Story, q: Shot, f: number, extra: number, o: Pose): Pose {
  const t = (f - q.from) / S.hz; o.fov = q.fov; S.car(f, A);
  if (q.kind === 'run') { const w = S.way(f), k = smooth(0, 1, (f - q.from) / Math.max(1, q.to - q.from)), a = q.dist, sx = Math.sin(w), cz = Math.cos(w); /* beside the front wheel, and slowly along the car to its nose */ const l = lerp(-1.6, 3.4, k), d = a * lerp(5.6, 4.6, k); o.p.x = A.x + sx * l + cz * d; o.p.z = A.z + cz * l - sx * d; const up = slope(S, f); /* on a ramp the camera climbs with the car, or it would look at the ramp from below */ o.p.y = A.y + .72 + up * l; o.at.x = A.x + sx * lerp(.9, .2, k); o.at.y = A.y + .66 + up * lerp(.9, .2, k); o.at.z = A.z + cz * lerp(.9, .2, k); return o; }
  if (q.kind === 'follow') { const w = S.way(f) + .55 + Math.sin(t * .25) * .25; o.p.x = A.x - Math.sin(w) * q.dist; o.p.z = A.z - Math.cos(w) * q.dist; o.p.y = A.y + q.high + Math.max(0, -slope(S, f)) * q.dist; o.at.x = A.x; o.at.y = A.y + .7; o.at.z = A.z; return o; }
  const c = Math.cos(q.high), y = q.yaw + (q.kind === 'orbit' ? (t + extra) * .13 : q.kind === 'blast' ? t * .06 : 0), d = q.kind === 'blast' ? q.dist * (1 + .06 * t) : q.dist, at = q.at;
  o.at.x = at.x; o.at.y = at.y + (q.kind === 'giant' ? 9 : .6); o.at.z = at.z; o.p.x = at.x + Math.sin(y) * c * d; o.p.y = at.y + .5 + Math.sin(q.high) * d; o.p.z = at.z + Math.cos(y) * c * d;
  if (q.kind === 'hit') { /* a camera on a stand that turns with the car */ const far = Math.hypot(A.x - at.x, A.z - at.z), k = clamp(1.4 - far / 26, .55, 1); o.at.x = lerp(at.x, A.x, k); o.at.y = lerp(at.y, A.y, k) + .6; o.at.z = lerp(at.z, A.z, k); o.fov = clamp(q.fov - far * .25, 30, 46); }
  return o;
}
