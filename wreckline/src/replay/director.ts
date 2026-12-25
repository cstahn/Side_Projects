/**
 * AUTO camera of the replay. The whole film is cut once, when the replay opens; after that every moment of the tape has its place for the camera, forwards, backwards and standing still.
 *   run-up      low beside the car                     first hit   from the side, in slow motion
 *   after it    behind and above the wreck             the biggest blast   from above, in slow motion
 *   something huge comes down   from far enough away   the end     a slow walk round the pile-up, which goes on when the tape is over
 * Then cover() goes through all cars that are wrecked on the tape. Where they are wrecked out of the picture it cuts to a camera above the place, half a second before.
 */
import type { V3 } from '../core/types';
import { clamp, lerp, smooth } from '../core/math';

export type ShotKind = 'run' | 'hit' | 'follow' | 'blast' | 'giant' | 'pile' | 'orbit';
/** One piece of film, in notes of the tape. at = what it looks at when that does not move, yaw = from where. */
export interface Shot { kind: ShotKind; from: number; to: number; at: V3; yaw: number; dist: number; high: number; fov: number }
export interface Moment { f: number; p: V3; k: number }
export interface Story { start: number; end: number; hz: number; /** First hard hit of the player, biggest blast, the fall of something huge (let go, landed). */ hit: Moment | null; blast: Moment | null; /** Other hard hits on the way there. */ more?: Moment[]; giant: { from: number; to: number; p: V3 } | null; /** Every car that is wrecked, in order. */ wrecks?: Moment[]; /** Is this place in the picture of a shot at a note, and nothing in front of it? */ sees?(q: Shot, f: number, p: V3): boolean; /** Where the wrecks lie at the end. */ rest?: readonly V3[]; /** Width of the picture / height. */ aspect?: number; /** Middle of the wrecks at the end. */ pile: V3; spread: number; /** Where the player's car is at a note. */ car(f: number, o: V3): V3; /** The way it goes there, radians, as (sin, cos) looks along it. */ way(f: number): number; /** Share of the way from a place in this direction that is open, 0..1. */ open(p: V3, yaw: number, dist: number, high: number): number }
export interface Pose { p: V3; at: V3; fov: number }

const V = (): V3 => ({ x: 0, y: 0, z: 0 }), A = V(), B = V();
/** The direction with the freest view, the wanted one first. */
function side(S: Story, p: V3, want: number, dist: number, high: number, also?: V3): number { let best = -9, yaw = want; for (const o of [0, Math.PI, .5, -.5, Math.PI + .5, Math.PI - .5, 1.1, -1.1]) { const y = want + o, k = Math.min(S.open(p, y, dist, high), also ? S.open(also, y, dist, high) : 1) - Math.abs(Math.sin(o / 2)) * .06; if (k > best + .03) { best = k; yaw = y; } if (best > .93) break; } return yaw; }

/** Lays a shot over what is there: the others end before it, begin after it or go. */
function lay(L: Shot[], n: Shot): void { for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (q.to <= n.from || q.from >= n.to) continue; if (q.from < n.from && q.to > n.to) { L.push({ ...q, from: n.to }); q.to = n.from; } else if (q.from < n.from) q.to = n.from; else if (q.to > n.to) q.from = n.to; else L.splice(i, 1); } L.push(n); }
/** In order, and a snippet that was left over between two shots goes to the one before it. */
function tidy(L: Shot[], least: number): Shot[] {
  L.sort((a, b) => a.from - b.from); for (let i = L.length - 1; i > 0; i--) if (L[i].to - L[i].from < least) { L[i - 1].to = L[i].to; L.splice(i, 1); } else if (L[i].kind === L[i - 1].kind && L[i].kind === 'follow') { L[i - 1].to = L[i].to; L.splice(i, 1); }
  if (L.length > 1 && L[0].to - L[0].from < least) { L[1].from = L[0].from; L.shift(); } return L;
}

/** A camera above the places where cars are wrecked one after the other: as near as it gets with all of them in the picture. */
function above(S: Story, P: readonly Moment[], from: number, to: number, yaw: number): Shot {
  const X = Math.cos(yaw), Z = Math.sin(yaw); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, y = 0; for (const { p } of P) { const a = p.x * X - p.z * Z, b = p.x * Z + p.z * X; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); y += p.y / P.length; }
  const wide = (a1 - a0) / 2 + 3, deep = (b1 - b0) / 2 + 2, k = Math.min(S.aspect ?? 2.1, 2.2) * .42; let d = 12, high = .4; for (; d < 50; d += 2) { high = lerp(.36, .8, (d - 12) / 38); const c = deep * Math.cos(high); if (wide < (d - c) * k * .86 && deep * Math.sin(high) < (d - c) * .42 * .7) break; }
  const a = (a0 + a1) / 2, b = (b0 + b1) / 2 + d * .05; /* the time bar lies over the lower edge */ return { kind: 'pile', from, to, at: { x: a * X + b * Z, y, z: -a * Z + b * X }, yaw, dist: d, high, fov: 45 };
}
/** What a film is worth: every wrecked car that is seen counts one (from far above a little less), the moments it is told for count more, every cut costs a little, and one from nearly the same place, which looks like a mistake, costs more. */
function worth(S: Story, L: readonly Shot[]): number {
  let n = -L.length * .2; for (const w of S.wrecks!) { const q = shotAt(L, w.f)!; if (S.sees!(q, w.f, w.p)) n += q.kind === 'pile' ? 1 - Math.max(0, q.dist - 26) * .008 : 1; } for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (a.kind === 'pile' && b.kind === 'pile' && Math.cos(a.yaw - b.yaw) > .8 && Math.abs(a.dist - b.dist) < b.dist * .35 && Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) < b.dist * .5) n -= 1.2; } const s = S.hz, is = (f: number, k: ShotKind): boolean => shotAt(L, f)?.kind === k; if (S.hit && is(S.hit.f - s * .2, 'hit') && is(S.hit.f + s * .55, 'hit')) n += 9; if (S.giant && is(S.giant.to - s * .7, 'giant') && is(S.giant.to + s * .2, 'giant')) n += 2.5;
  if (S.blast && S.sees!(shotAt(L, S.blast.f)!, S.blast.f, S.blast.p)) n += 1.5; return n;
}
/** Where cars are being wrecked outside the picture, the film goes there. The best cut first, until no other makes it better. */
function cover(S0: Story, L: Shot[]): Shot[] {
  const known = new Map<string, boolean>(), S: Story = { ...S0, sees: (q, f, p) => { const k = `${q.kind} ${q.from} ${q.yaw} ${q.dist} ${f} ${p.x}`; let v = known.get(k); if (v === undefined) known.set(k, (v = S0.sees!(q, f, p))); return v; } }; /* every look costs a few rays, and most are asked for again and again */
  const W = S.wrecks!, s = S.hz, lead = s * .4, least = s * .9, tries: { q: Shot; k: number[] }[] = []; let last = -99; for (let i = 0; i < W.length; i++) {
    if (W[i].f - last < s * .2) continue; last = W[i].f; const seen = new Set<string>(); for (const T of [.9, 1.8, 3]) for (const R of [14, 30, 60]) {
      const P = W.filter((w) => w.f >= last && w.f <= last + s * T && Math.hypot(w.p.x - W[i].p.x, w.p.z - W[i].p.z) < R), key = P.map((w) => w.f + ' ' + w.p.x).join(); if (seen.has(key)) continue; seen.add(key);
      const from = Math.max(S.start, last - lead), to = Math.min(S.end, Math.max(from + s * 1.3, P[P.length - 1].f + s * .5)); for (const o of [0, 1.57, 3.14, 4.71]) { const q = above(S, P, from, to, S.way(last) + .6 + o), k: number[] = []; W.forEach((w, j) => { if (w.f >= from && w.f < to && S.sees!(q, w.f, w.p)) k.push(j); }); if (k.length) tries.push({ q, k }); }
    }
  }
  let now = worth(S, L); for (let turn = 0; turn < 12; turn++) {
    const seen = W.map((w) => S.sees!(shotAt(L, w.f)!, w.f, w.p)), gain = (t: { q: Shot; k: number[] }): number => { let n = t.k.length; W.forEach((w, j) => { if (seen[j] && w.f >= t.q.from && w.f < t.q.to) n--; }); return n; };
    let best: Shot[] | null = null; for (const { t } of tries.map((t) => ({ t, g: gain(t) })).filter((x) => x.g > 0).sort((a, b) => b.g - a.g).slice(0, 14)) { const N = L.map((q) => ({ ...q })); lay(N, { ...t.q }); tidy(N, least); const v = worth(S, N); if (v > now + .05) { now = v; best = N; } } if (!best) break; L = best;
  } return L;
}

/** The walk round what is left starts where most of the wrecks can be seen now and three seconds later: the middle of them may lie under the roof of a filling station. */
function walk(S: Story, q: Shot): Shot {
  const R = S.rest; if (!R?.length || !S.sees) return q; const see = (o: Shot): number => { let n = 0; for (const y of [0, .4]) { const a = { ...o, yaw: o.yaw + y }; for (const p of R) if (S.sees!(a, S.end, p)) n++; } return n; }; let best = q, top = see(q) + 1;
  for (const at of [q.at, ...R.filter((_p, i) => i % Math.ceil(R.length / 4) === 0)]) for (const high of [.36, .62]) for (let k = 0; k < 8; k++) { if (top >= R.length * 2) return best; const o = { ...q, at: { ...at }, yaw: q.yaw + k * .785, high }, n = see(o); if (n > top) { top = n; best = o; } } return best;
}

export function cut(S: Story): Shot[] {
  const s = S.hz, list: Shot[] = [], add = (kind: ShotKind, from: number, to: number, at: V3, yaw: number, dist: number, high: number, fov: number): void => { from = Math.max(S.start, from); to = Math.min(S.end, to); if (to - from >= s * .45) lay(list, { kind, from, to, at: { ...at }, yaw, dist, high, fov }); };
  const h = S.hit, first = h ? h.f : S.end; S.car((S.start + S.end) / 2, A); add('follow', S.start, S.end, A, 0, 8.5, 3, 44);
  { const from = Math.max(S.start, Math.min(first, S.end) - s * 5), f = Math.min(first, from + s * 2); S.car(f, A); const w = S.way(f); add('run', from, first, A, w, S.open(A, w + Math.PI / 2, 5, .9) >= S.open(A, w - Math.PI / 2, 5, .9) ? 1 : -1, 0, 46); }
  const far = clamp(6 + S.spread * .9, 9, 26), last = walk(S, { kind: 'orbit', from: S.end, to: S.end + 1, at: { ...S.pile }, yaw: side(S, S.pile, S.way(S.end) + 2.4, far, .42), dist: far, high: .36, fov: 42 }), calm = Math.max(S.end - s * 2.2, (h?.f ?? 0) + s * 1.25); add('orbit', calm, S.end + 1, last.at, last.yaw, last.dist, last.high, last.fov);
  for (const m of S.more ?? []) { S.car(m.f + s * .3, B); add('hit', m.f - s * .7, m.f + s * 1.1, m.p, side(S, m.p, S.way(m.f - 3) + Math.PI / 2, 9.5, .2, B), 9.5, .22, 44); }
  if (S.giant) { const g = S.giant, d = clamp(Math.hypot(g.p.x - S.pile.x, g.p.z - S.pile.z) + 34, 44, 74); add('giant', g.from - s * .2, g.to + s * 1.3, g.p, side(S, g.p, Math.atan2(S.pile.x - g.p.x, S.pile.z - g.p.z), d, .3), d, .26, 48); }
  if (S.blast && (!h || Math.abs(S.blast.f - h.f) > s * .8)) add('blast', S.blast.f - s * .55, S.blast.f + s * 1.5, S.blast.p, side(S, S.blast.p, S.way(S.blast.f) + 2.6, 24, 1), 24, .82, 46);
  if (h) { S.car(h.f - s * .35, B); const fire = !!S.blast && Math.abs(S.blast.f - h.f) < s * 1.3 && Math.hypot(S.blast.p.x - h.p.x, S.blast.p.z - h.p.z) < 16, d = fire ? 13 : 8.5; /* not inside the fireball */ add('hit', h.f - s * .6, h.f + s * 1.25, h.p, side(S, h.p, S.way(h.f - 3) + Math.PI / 2, d, .18, B), d, .2, fire ? 42 : 40); }
  tidy(list, s * .5); const L = S.wrecks?.length && S.sees && list.length ? cover(S, list) : list;
  if (L[L.length - 1]?.kind !== 'orbit') { L[L.length - 1].to = S.end; L.push(last); } /* and when the tape is over, round what is left */ return L;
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
  const c = Math.cos(q.high), y = q.yaw + (q.kind === 'orbit' ? (t + extra) * .13 : q.kind === 'blast' || q.kind === 'pile' ? t * .06 : 0), d = q.kind === 'blast' ? q.dist * (1 + .06 * t) : q.dist, at = q.at;
  o.at.x = at.x; o.at.y = at.y + (q.kind === 'giant' ? 9 : .6); o.at.z = at.z; o.p.x = at.x + Math.sin(y) * c * d; o.p.y = at.y + .5 + Math.sin(q.high) * d; o.p.z = at.z + Math.cos(y) * c * d;
  if (q.kind === 'hit') { /* a camera on a stand that turns with the car */ const far = Math.hypot(A.x - at.x, A.z - at.z), k = clamp(1.4 - far / 26, .55, 1); o.at.x = lerp(at.x, A.x, k); o.at.y = lerp(at.y, A.y, k) + .6; o.at.z = lerp(at.z, A.z, k); o.fov = clamp(q.fov - far * .25, 30, 46); }
  return o;
}
