/**
 * AUTO camera of the replay. The whole film is cut once, when the replay opens; after that every moment of the tape has its place for the camera, forwards, backwards and standing still.
 *   run-up      low beside the car                     first hit   from the side, in slow motion
 *   after it    behind and above the wreck             the biggest blast   from above, in slow motion
 *   something huge comes down, or a house   from far enough away   the end     a slow walk round the pile-up, which goes on when the tape is over
 * Then cover() goes through all cars that are wrecked on the tape. Where they are wrecked out of the picture it cuts to a camera above the place, half a second before.
 * And clear() goes through what is left once more: where a roof, a big sign, a bus or something that falls stands before the lens, the same moment is filmed from another side.
 */
import type { V3 } from '../core/types';
import { clamp, lerp, smooth } from '../core/math';

export type ShotKind = 'run' | 'hit' | 'follow' | 'blast' | 'giant' | 'pile' | 'orbit';
/** One piece of film, in notes of the tape. at = what it looks at when that does not move, yaw = from where. */
export interface Shot { kind: ShotKind; from: number; to: number; at: V3; yaw: number; dist: number; high: number; fov: number; /** What falls in a shot of kind giant, when it is not the one of the story. */ on?: Fall }
/** Something huge on its way down: let go, landed, its middle (at = on the way), r = how big a picture has to be for all of it. */
export interface Fall { id: string; from: number; to: number; p: V3; r: number; /** A house (world/houses.ts): near by, and a little slower than life, because it takes only a second and a half. */ house?: boolean; at?(f: number, o: V3): V3 }
export interface Moment { f: number; p: V3; k: number; /** A blast: its radius, and for a chain of three and more the last one of it. */ r?: number; last?: number }
export interface Story { start: number; end: number; hz: number; /** First hard hit of the player, biggest blast, the fall of something huge (let go, landed). */ hit: Moment | null; blast: Moment | null; /** Other hard hits on the way there. */ more?: Moment[]; giant: Fall | null; /** Other houses that came down. */ falls?: Fall[]; /** Every car that is wrecked, in order. */ wrecks?: Moment[]; /** Is this place in the picture of a shot at a note, and nothing in front of it? */ sees?(q: Shot, f: number, p: V3, /** For something as big as a house. */ huge?: boolean): boolean; /** Share of the picture that something near stands in front of, 0..1; after the end of the tape the walk goes on. */ hid?(q: Shot, f: number): number; /** Where the wrecks lie at the end. */ rest?: readonly V3[]; /** Width of the picture / height. */ aspect?: number; /** Middle of the wrecks at the end. */ pile: V3; spread: number; /** Where the player's car is at a note. */ car(f: number, o: V3): V3; /** The way it goes there, radians, as (sin, cos) looks along it. */ way(f: number): number; /** Share of the way from a place in this direction that is open, 0..1. */ open(p: V3, yaw: number, dist: number, high: number): number }
export interface Pose { p: V3; at: V3; fov: number }

const V = (): V3 => ({ x: 0, y: 0, z: 0 }), A = V(), B = V(), C = V();
/** The direction with the freest view, the wanted one first. */
function side(S: Story, p: V3, want: number, dist: number, high: number, also?: V3): number { let best = -9, yaw = want; for (const o of [0, Math.PI, .5, -.5, Math.PI + .5, Math.PI - .5, 1.1, -1.1]) { const y = want + o, k = Math.min(S.open(p, y, dist, high), also ? S.open(also, y, dist, high) : 1) - Math.abs(Math.sin(o / 2)) * .06; if (k > best + .03) { best = k; yaw = y; } if (best > .93) break; } return yaw; }

/** Lays a shot over what is there: the others end before it, begin after it or go. */
export function lay(L: Shot[], n: Shot): void { for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (q.to <= n.from || q.from >= n.to) continue; if (q.from < n.from && q.to > n.to) { L.push({ ...q, from: n.to }); q.to = n.from; } else if (q.from < n.from) q.to = n.from; else if (q.to > n.to) q.from = n.to; else L.splice(i, 1); } L.push(n); }
/** In order, and a snippet that was left over between two shots goes to the one before it. */
export function tidy(L: Shot[], least: number): Shot[] {
  L.sort((a, b) => a.from - b.from); for (let i = L.length - 1; i > 0; i--) if (L[i].to - L[i].from < least) { L[i - 1].to = L[i].to; L.splice(i, 1); } else if (L[i].kind === L[i - 1].kind && L[i].kind === 'follow' && L[i].yaw === L[i - 1].yaw && L[i].dist === L[i - 1].dist) { L[i - 1].to = L[i].to; L.splice(i, 1); }
  if (L.length > 1 && L[0].to - L[0].from < least) { L[1].from = L[0].from; L.shift(); } return L;
}

/** A camera above the places where cars are wrecked one after the other: as near as it gets with all of them in the picture. */
export function above(S: Story, P: readonly Moment[], from: number, to: number, yaw: number): Shot {
  const X = Math.cos(yaw), Z = Math.sin(yaw); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, y = 0; for (const { p } of P) { const a = p.x * X - p.z * Z, b = p.x * Z + p.z * X; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); y += p.y / P.length; }
  const wide = (a1 - a0) / 2 + 3, deep = (b1 - b0) / 2 + 2, k = Math.min(S.aspect ?? 2.1, 2.2) * .42; let d = 12, high = .4; for (; d < 50; d += 2) { high = lerp(.36, .8, (d - 12) / 38); const c = deep * Math.cos(high); if (wide < (d - c) * k * .86 && deep * Math.sin(high) < (d - c) * .42 * .7) break; }
  const a = (a0 + a1) / 2, b = (b0 + b1) / 2 + d * .05; /* the time bar lies over the lower edge */ return { kind: 'pile', from, to, at: { x: a * X + b * Z, y, z: -a * Z + b * X }, yaw, dist: d, high, fov: 45 };
}
/** What a film is worth: every wrecked car that is seen counts one (from far above a little less), the moments it is told for count more, every cut costs a little, and one from nearly the same place, which looks like a mistake, costs more. */
function worth(S: Story, L: readonly Shot[]): number {
  let n = -L.length * .2; for (const w of S.wrecks ?? []) { const q = shotAt(L, w.f)!; if (S.sees!(q, w.f, w.p)) n += q.kind === 'pile' ? 1 - Math.max(0, q.dist - 26) * .008 : 1; } for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (a.kind === 'pile' && b.kind === 'pile' && Math.cos(a.yaw - b.yaw) > .8 && Math.abs(a.dist - b.dist) < b.dist * .35 && Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) < b.dist * .5) n -= 1.2; } const s = S.hz, is = (f: number, k: ShotKind): boolean => shotAt(L, f)?.kind === k; if (S.hit && is(S.hit.f - s * .2, 'hit') && is(S.hit.f + s * (S.giant ? .3 : .55), 'hit')) n += S.sees && !S.sees(shotAt(L, S.hit.f)!, S.hit.f, S.hit.p) ? 6 : 9;
  const G = S.giant; if (G && S.sees) for (const a of [-1.1, -.5, .1]) { const f = clamp(G.to + s * a, G.from + 1, S.end); if (is(f, 'giant') && S.sees(shotAt(L, f)!, f, G.at?.(f, C) ?? G.p, true)) n += 9; } /* the dearest thing of the whole crash: nobody may miss how it comes down */ for (const q of L) if (q.kind === 'giant') n -= 40 * Math.max(0, 1.4 - (q.to - q.from) / s); /* ... nor see only the end of it, because a car is wrecked somewhere else meanwhile */
  for (const F of S.falls ?? []) for (const a of [.3, .8]) { const f = Math.min(S.end, Math.round(F.from + s * a)), q = shotAt(L, f)!; if (q.on === F && S.sees!(q, f, F.p, true)) n += 3; }
  if (S.blast && S.sees!(shotAt(L, S.blast.f)!, S.blast.f, S.blast.p)) n += 1.5; return n;
}
/** Every look costs a few rays, and most are asked for again and again. */
function memo(S: Story): Story { const known = new Map<string, boolean>(), near = new Map<string, number>(), name = (q: Shot, f: number): string => `${q.kind} ${q.from} ${q.yaw} ${q.dist} ${q.high} ${q.at.x} ${f}`; return { ...S, sees: (q, f, p, huge) => { const k = `${name(q, f)} ${p.x}${huge ? '!' : ''}`; let v = known.get(k); if (v === undefined) known.set(k, (v = S.sees!(q, f, p, huge))); return v; }, hid: S.hid && ((q, f) => { const k = name(q, f); let v = near.get(k); if (v === undefined) near.set(k, (v = S.hid!(q, f))); return v; }) }; }

/** Share of the picture that may be covered, and every how many notes somebody looks. */ const LID = .27, LOOK = 8, /** So long the walk at the end is looked at after the tape has run out, seconds. */ WALK = 4;
/** The notes of a shot at which something near fills the picture, or stands between the lens and what the shot is about. */
export function foul(S: Story, q: Shot, end = false): number[] {
  const F: number[] = []; if (!S.hid || !S.sees) return F; for (let f = Math.ceil(q.from / LOOK) * LOOK, to = end ? S.end + S.hz * WALK : q.to; f < to; f += LOOK) { const g = Math.min(f, S.end), p = q.kind === 'run' || q.kind === 'follow' ? S.car(g, C) : q.kind === 'giant' ? (q.on ?? S.giant)?.at?.(g, C) ?? q.at : q.at; if (S.hid(q, f) > LID || (f <= S.end && q.kind !== 'hit' && q.kind !== 'pile' && !S.sees(q, f, p, q.kind === 'giant'))) F.push(f); } return F;
}
/** worth() less what cannot be seen, by the seconds somebody has to look at it: in slow motion they are long. */
export function value(S: Story, L: readonly Shot[]): number { let n = worth(S, L); L.forEach((q, i) => { for (const f of foul(S, q, i === L.length - 1)) n -= 2 * LOOK / S.hz / (f > S.end ? 1 : pace(S, f)); }); return n; }
/** The same moment from other places. */
function others(S: Story, q: Shot): Shot[] {
  const out: Shot[] = [], turn = [0, .45, -.45, .9, -.9, 1.5, -1.5, 2.3, -2.3, Math.PI]; if (q.kind === 'run') { out.push({ ...q, dist: -q.dist }); q = { ...q, kind: 'follow', yaw: 0, dist: 8.5, high: 3, fov: 44 }; }
  const high = q.kind === 'follow' ? [q.high, 1.7, 5.5] : q.kind === 'giant' ? [q.high, .12, .5] : [q.high, .2, .55, .95], dist = q.kind === 'follow' ? [q.dist, 5.8] : [q.dist, q.dist * .72, q.dist * 1.3]; for (const d of dist) for (const h of high) for (const y of turn) out.push({ ...q, at: { ...q.at }, yaw: q.yaw + y, high: h, dist: d }); return out;
}
/** The shots that are fixed to a moment (hit, blast, fall) from the side that shows most of what is wrecked meanwhile. */
function turned(S: Story, L: Shot[]): Shot[] {
  const W = S.wrecks ?? []; let now = value(S, L); for (let i = 0; i < L.length; i++) { const q = L[i]; if (q.kind !== 'hit' && q.kind !== 'blast' && q.kind !== 'giant') continue; const M = W.filter((w) => w.f >= q.from && w.f < q.to), n = (o: Shot): number => { let k = 0; for (const w of M) if (S.sees!(o, w.f, w.p)) k++; return k; }, was = n(q); if (was === M.length) continue;
    for (const { o } of others(S, q).map((o) => ({ o, k: n(o) })).filter((x) => x.k > was).sort((a, b) => b.k - a.k).slice(0, 4)) { const N = L.map((x, j) => (j === i ? o : x)), v = value(S, N); if (v > now + .3) { now = v; L = N; } } } return L;
}
/** Shots that look at the back of a roof are taken from somewhere else, whole or only for as long as it lasts. */
function clear(S: Story, L: Shot[]): Shot[] {
  const least = S.hz * .9, given = new Set<string>(); let now = value(S, L); for (let turn = 0; turn < 10; turn++) {
    let worst = -1, F: number[] = []; L.forEach((q, i) => { const f = foul(S, q, i === L.length - 1); if (f.length > F.length && !given.has(q.from + q.kind + q.yaw)) { F = f; worst = i; } }); if (worst < 0) return L; const q = L[worst], end = worst === L.length - 1, tries: { n: number; cut: () => Shot[] }[] = [];
    for (const o of others(S, q)) tries.push({ n: foul(S, o, end).length, cut: () => L.map((x, i) => ({ ...(i === worst ? o : x) })) });
    if (!end || F[0] < S.end - least) { // only the stretch where it is bad
      let a = 0, b = 0; for (let i = 0, j = 0; i < F.length; i++) { if (i && F[i] - F[i - 1] > LOOK * 2) j = i; if (i - j > b - a) { a = j; b = i; } } const mid = (F[a] + F[b]) / 2, from = Math.max(q.from, Math.min(F[a] - 3, mid - least / 2)), to = Math.min(q.to, S.end, Math.max(F[b] + LOOK, from + least)), m = Math.round(mid); S.car(Math.min(m, S.end), C); const own: Shot = { kind: 'follow', from, to, at: { ...C }, yaw: 0, dist: 8.5, high: 3, fov: 44 }, more = [{ ...q, from, to }, own, above(S, [{ f: m, p: { ...C }, k: 1 }], from, to, S.way(m) + .6)];
      if (to - from >= least * .95 && (from > q.from || to < q.to)) for (const w of more) if (w.kind !== 'orbit' && w.kind !== 'giant') for (const o of others(S, w)) tries.push({ n: foul(S, o).length, cut: () => { const N = L.map((x) => ({ ...x })); lay(N, { ...o }); return tidy(N, least); } });
    }
    let best: Shot[] | null = null; tries.sort((x, y) => x.n - y.n); for (const t of tries.slice(0, 14)) { if (t.n >= F.length) break; const N = t.cut(), v = value(S, N); if (v > now + .05) { now = v; best = N; } } if (best) L = best; else given.add(q.from + q.kind + q.yaw);
  } return L;
}

/** Where cars are being wrecked outside the picture, the film goes there. The best cut first, until no other makes it better. */
function cover(S: Story, L: Shot[]): Shot[] {
  const W = S.wrecks!, s = S.hz, lead = s * .4, least = s * .9, tries: { q: Shot; k: number[] }[] = [], falls = L.filter((q) => q.kind === 'giant').map((q) => q.from); let last = -99; for (let i = 0; i < W.length; i++) {
    if (W[i].f - last < s * .2) continue; last = W[i].f; const seen = new Set<string>(); for (const T of [.9, 1.8, 3]) for (const R of [14, 30, 60]) {
      const P = W.filter((w) => w.f >= last && w.f <= last + s * T && Math.hypot(w.p.x - W[i].p.x, w.p.z - W[i].p.z) < R), key = P.map((w) => w.f + ' ' + w.p.x).join(); if (seen.has(key)) continue; seen.add(key);
      const from = Math.max(S.start, last - lead), end = Math.min(S.end, Math.max(from + s * 1.3, P[P.length - 1].f + s * .5)), to = falls.find((g) => end > g && g - from >= least) ?? end; /* over when something huge begins to fall */ for (const o of [0, 1.05, 2.09, 3.14, 4.19, 5.24]) for (const up of [0, .3]) { /* steeper it sees over a bus */ const q = above(S, P, from, to, S.way(last) + .6 + o), k: number[] = []; q.high += up; W.forEach((w, j) => { if (w.f >= from && w.f < to && S.sees!(q, w.f, w.p)) k.push(j); }); if (k.length) tries.push({ q, k }); }
    }
  }
  const no = new Set<(typeof tries)[number]>(); /* Refused. Without this the same fourteen, which would cover the fall of a crane, were asked every time, and the next best never */ let now = value(S, L); for (let turn = 0, asked = 0; turn < 24 && asked < 200; turn++) {
    const seen = W.map((w) => S.sees!(shotAt(L, w.f)!, w.f, w.p)), gain = (t: { q: Shot; k: number[] }): number => { let n = t.k.length; W.forEach((w, j) => { if (seen[j] && w.f >= t.q.from && w.f < t.q.to) n--; }); return n; };
    let best: Shot[] | null = null; const P = tries.filter((t) => !no.has(t)).map((t) => ({ t, g: gain(t) })).filter((x) => x.g > 0).sort((a, b) => b.g - a.g).slice(0, 14); if (!P.length) break; asked += P.length; for (const { t } of P) { const N = L.map((q) => ({ ...q })); lay(N, { ...t.q }); tidy(N, least); const v = value(S, N); if (v > now + .05) { now = v; best = N; } else if (v < now - 1) no.add(t); } if (best) L = best; else for (const { t } of P) no.add(t);
  } return L;
}

/** The walk round what is left starts where most of the wrecks can be seen now and three seconds later: the middle of them may lie under the roof of a filling station. */
function walk(S: Story, q: Shot): Shot {
  const R = S.rest; if (!R?.length || !S.sees) return q; const see = (o: Shot): number => { let n = 0; for (const y of [0, .4]) { const a = { ...o, yaw: o.yaw + y }; for (const p of R) if (S.sees!(a, S.end, p)) n++; } return n; }; let best = q, top = see(q) + 1;
  for (const at of [q.at, ...R.filter((_p, i) => i % Math.ceil(R.length / 4) === 0)]) for (const high of [.36, .62]) for (let k = 0; k < 8; k++) { if (top >= R.length * 2) return best; const o = { ...q, at: { ...at }, yaw: q.yaw + k * .785, high }, n = see(o); if (n > top) { top = n; best = o; } } return best;
}

/** The fall of something huge: from so far away that all of it is in the picture, from where nothing stands before it, and the lens goes down with it. */
function fall(S: Story, G: Fall, from: number, to: number): Shot {
  const d = clamp(G.r / .42, G.house ? 15 : 26, 92), yaw = Math.atan2(S.pile.x - G.p.x, S.pile.z - G.p.z), q: Shot = { kind: 'giant', from, to, at: { ...G.p }, yaw, dist: d, high: .22, fov: 48, on: G }; if (!S.sees) return { ...q, yaw: side(S, G.p, yaw, d, .3) };
  let best = q, top = -9; for (const k of [1, .8, 1.25]) for (const high of [.22, .08, .45, .75]) for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.2, -2.2, 2.8, -2.8]) { const c = { ...q, yaw: yaw + o, dist: d * k, high }; let n = -Math.abs(o) * .02 - Math.abs(k - 1) * .3 - (high > .5 ? .1 : 0); for (const t of [.1, .4, .7, .9]) { const f = Math.round(lerp(from, to, t)); if (S.sees(c, f, G.at?.(f, C) ?? G.p, true)) n++; if (n > top - 3) n -= Math.max(0, (S.hid?.(c, f) ?? 0) - .1); } if (n > top - 2) for (const w of S.wrecks ?? []) if (w.f >= from && w.f < to && S.sees(c, w.f, w.p)) n += .5; /* and the cars that are wrecked meanwhile, if it can be had */ if (n > top + .01) { top = n; best = c; } } return best;
}

export function cut(S0: Story): Shot[] {
  const S = S0.sees ? memo(S0) : S0;
  const s = S.hz, list: Shot[] = [], add = (kind: ShotKind, from: number, to: number, at: V3, yaw: number, dist: number, high: number, fov: number): void => { from = Math.max(S.start, from); to = Math.min(S.end, to); if (to - from >= s * .45) lay(list, { kind, from, to, at: { ...at }, yaw, dist, high, fov }); };
  const h = S.hit, first = h ? h.f : S.end; S.car((S.start + S.end) / 2, A); add('follow', S.start, S.end, A, 0, 8.5, 3, 44);
  { const from = Math.max(S.start, Math.min(first, S.end) - s * 5), f = Math.min(first, from + s * 2); S.car(f, A); const w = S.way(f); add('run', from, first, A, w, S.open(A, w + Math.PI / 2, 5, .9) >= S.open(A, w - Math.PI / 2, 5, .9) ? 1 : -1, 0, 46); }
  const far = clamp(6 + S.spread * .9, 9, 26), last = walk(S, { kind: 'orbit', from: S.end, to: S.end + 1, at: { ...S.pile }, yaw: side(S, S.pile, S.way(S.end) + 2.4, far, .42), dist: far, high: .36, fov: 42 }), calm = Math.max(S.end - s * 2.2, (h?.f ?? 0) + s * 1.25); add('orbit', calm, S.end + 1, last.at, last.yaw, last.dist, last.high, last.fov);
  for (const m of S.more ?? []) { S.car(m.f + s * .3, B); add('hit', m.f - s * .7, m.f + s * 1.1, m.p, side(S, m.p, S.way(m.f - 3) + Math.PI / 2, 9.5, .2, B), 9.5, .22, 44); }
  if (S.blast && (!h || Math.abs(S.blast.f - h.f) > s * .8)) { const b = S.blast, d = clamp(24 + ((b.r ?? 8) - 10) * 2, 24, 38); /* never inside the ball of a tanker */ add('blast', b.f - s * .55, Math.min(b.f + s * 3.6, Math.max(b.f + s * 1.5, (b.last ?? 0) + s * .8)), b.p, side(S, b.p, S.way(b.f) + 2.6, d, 1), d, .82, 46); }
  const down = (q: Shot): void => { add('giant', q.from, q.to, q.at, q.yaw, q.dist, q.high, q.fov); const n = list.find((x) => x.kind === 'giant' && !x.on && x.yaw === q.yaw); if (n) n.on = q.on; }; for (const F of S.falls ?? []) down(fall(S, F, F.from - s * .15, F.to + s * .3));
  let hit0 = h ? h.f - s * .6 : 0, hit1 = h ? h.f + s * 1.25 : 0; if (S.giant) { /* two seconds of the fall, the landing in them. When it falls in the middle of the first hit, each of them gets its own half */
    const g = S.giant; let from = Math.max(g.from - s * .1, g.to - s * 1.6), to = Math.min(S.end, g.to + s * .4); if (h && from < hit1 && to > hit0) { const mid = h.f + s * .4; if (from < mid && to - mid > s * 1.1) from = mid; if (from >= mid) hit1 = Math.min(hit1, from); else if (g.to < h.f) hit0 = Math.max(hit0, Math.min(to, h.f - s * .25)); } down(fall(S, g, from, to)); }
  if (h) { S.car(h.f - s * .35, B); const fire = !!S.blast && Math.abs(S.blast.f - h.f) < s * 1.3 && Math.hypot(S.blast.p.x - h.p.x, S.blast.p.z - h.p.z) < 16, d = fire ? 13 : 8.5; /* not inside the fireball */ add('hit', hit0, hit1, h.p, side(S, h.p, S.way(h.f - 3) + Math.PI / 2, d, .18, B), d, .2, fire ? 42 : 40); }
  tidy(list, s * .87); let L = S.wrecks?.length && S.sees && list.length ? cover(S, list) : list;
  if (L[L.length - 1]?.kind !== 'orbit') { L[L.length - 1].to = S.end; L.push(last); } /* and when the tape is over, round what is left */ if (S.sees && S.hid) L = clear(S, turned(S, L)); return L;
}
export const shotAt = (L: readonly Shot[], f: number): Shot | null => { for (const q of L) if (f < q.to) return q; return L[L.length - 1] ?? null; };
/** How fast time runs at a note when AUTO decides: a quarter at the first hit and at the blast. */
export function pace(S: Story, f: number): number { const s = S.hz, slow = (m: Moment | null, a: number, b: number): number => (m ? smooth(m.f - s * a - 5, m.f - s * a, f) * (1 - smooth(m.f + s * b, m.f + s * b + 8, f)) : 0); return lerp(1, .22, Math.max(slow(S.hit, .10, .55), slow(S.blast, .05, .6), ...[S.giant, ...(S.falls ?? [])].map((F) => (F?.house ? .6 * slow({ f: F.from, p: F.p, k: 0 }, 0, 1.3) : 0)))); }
/** How steep the way is there. */
export function slope(S: Story, f: number): number { S.car(f - 4, B); const x = B.x, y = B.y, z = B.z; S.car(f + 4, B); const l = Math.hypot(B.x - x, B.z - z); return l < 1 ? 0 : clamp((B.y - y) / l, -.6, .6); }
/** Where the camera stands. extra = seconds since the tape stood still at its end, for the walk round the pile-up. */
export function frameOf(S: Story, q: Shot, f: number, extra: number, o: Pose): Pose {
  const t = (f - q.from) / S.hz; o.fov = q.fov; S.car(f, A);
  if (q.kind === 'run') { const w = S.way(f), k = smooth(0, 1, (f - q.from) / Math.max(1, q.to - q.from)), a = q.dist, sx = Math.sin(w), cz = Math.cos(w); /* beside the front wheel, and slowly along the car to its nose */ const l = lerp(-1.6, 3.4, k), d = a * lerp(5.6, 4.6, k); o.p.x = A.x + sx * l + cz * d; o.p.z = A.z + cz * l - sx * d; const up = slope(S, f); /* on a ramp the camera climbs with the car, or it would look at the ramp from below */ o.p.y = A.y + .72 + up * l; o.at.x = A.x + sx * lerp(.9, .2, k); o.at.y = A.y + .66 + up * lerp(.9, .2, k); o.at.z = A.z + cz * lerp(.9, .2, k); return o; }
  if (q.kind === 'follow') { const w = S.way(f) + q.yaw + .55 + Math.sin(t * .25) * .25; o.p.x = A.x - Math.sin(w) * q.dist; o.p.z = A.z - Math.cos(w) * q.dist; o.p.y = A.y + q.high + Math.max(0, -slope(S, f)) * q.dist; o.at.x = A.x; o.at.y = A.y + .7; o.at.z = A.z; return o; }
  const c = Math.cos(q.high), y = q.yaw + (q.kind === 'orbit' ? (t + extra) * .13 : q.kind === 'blast' || q.kind === 'pile' ? t * .06 : 0), d = q.kind === 'blast' ? q.dist * (1 + .06 * t) : q.dist, at = q.at;
  o.at.x = at.x; o.at.y = at.y + .6; o.at.z = at.z; if (q.kind === 'giant') (q.on ?? S.giant)?.at?.(f, o.at); o.p.x = at.x + Math.sin(y) * c * d; o.p.y = at.y + .5 + Math.sin(q.high) * d; o.p.z = at.z + Math.cos(y) * c * d;
  if (q.kind === 'hit') { /* a camera on a stand that turns with the car */ const far = Math.hypot(A.x - at.x, A.z - at.z), k = clamp(1.4 - far / 26, .55, 1); o.at.x = lerp(at.x, A.x, k); o.at.y = lerp(at.y, A.y, k) + .6; o.at.z = lerp(at.z, A.z, k); o.fov = clamp(q.fov - far * .25, 30, 46); }
  return o;
}
