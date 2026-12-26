/** When is it a good moment? Used by the rivals, who play by the same rules and buttons as you. */
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import type { Game } from '../core/contracts';
import type { PowerId } from './defs';
import { airborne, isHero, leaderBut, rivalOf, wallNear } from './kit';

interface Look { heroes: number; pods: number; heroAhead: number; heroBehind: number; podsAhead: number; near: number }
const L: Look = { heroes: 0, pods: 0, heroAhead: 1e9, heroBehind: 1e9, podsAhead: 0, near: 1e9 };

/** What is around this car, out to `r` metres. */
function look(g: Game, v: Vehicle, r: number): Look {
  L.heroes = L.pods = L.podsAhead = 0; L.heroAhead = L.heroBehind = L.near = 1e9;
  for (const o of g.vehicles.list) {
    if (o === v || o.wrecked) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d > 80) continue; const f = (dx * v.fwd.x + dz * v.fwd.z) / (d || 1);
    if (isHero(o)) { if (d < r) L.heroes++; if (f > 0.8) L.heroAhead = Math.min(L.heroAhead, d); else if (f < -0.6) L.heroBehind = Math.min(L.heroBehind, d); L.near = Math.min(L.near, d); } else { if (d < r) L.pods++; if (f > 0.75 && d < 45) L.podsAhead++; }
  }
  return L;
}

/** How one driver deals with what is after it. Not everybody thinks of the counter in time. */
export interface Nerves { id: string; clever: boolean; wait: number }
/**
 * The counters, played by a rival: boost out of a magnet, throw the car sideways before a tornado, hunt somebody down to get rid of a parcel.
 * Runs after the driver AI and only bends its input for as long as the trouble lasts.
 */
export function counter(g: Game, v: Vehicle, id: PowerId, from: V3, n: Nerves, dt: number): void {
  if (n.id !== id) { n.id = id; n.clever = g.rng.chance(0.68); n.wait = g.rng.range(0.3, 0.9); } n.wait -= dt; if (!n.clever || n.wait > 0) return; const i = v.input;
  if (id === 'lovetrap' && v.boost > 0.05) { i.boost = true; i.throttle = 1; i.brake = 0; }
  else if (id === 'spincycle') {
    const dx = v.pos.x - from.x, dz = v.pos.z - from.z, d = Math.hypot(dx, dz); if (d > 30 || d < 6 || (dx * v.fwd.x + dz * v.fwd.z) / d < 0.3) return;
    const l = wallNear(g, v.pos, 0.8, -v.right.x, -v.right.z, 13), r = wallNear(g, v.pos, 0.8, v.right.x, v.right.z, 13); if (l && r) return; i.steer = l || (!r && v.id % 2) ? 0.95 : -0.95; i.throttle = 0.6; i.boost = false;
  } else if (id === 'hotpotato') {
    let best: Vehicle | null = null, bd = 45; for (const o of g.vehicles.list) { if (o === v || o.wrecked) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz) * ((dx * v.fwd.x + dz * v.fwd.z) > 0 ? 1 : 2.5) * (isHero(o) ? 0.7 : 1); if (d < bd) { bd = d; best = o; } }
    if (best) { const t = Math.min(1, bd / 40), e = wrapPi(headingOf(best.pos.x + best.vel.x * t - v.pos.x, best.pos.z + best.vel.z * t - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)); i.steer = clamp(-e * 2.4, -1, 1); if (Math.abs(e) < 0.5) { i.throttle = 1; i.brake = 0; if (v.boost > 0.15) i.boost = true; } }
  }
}

/**
 * @param held  how long it has been carrying the thing, seconds. Patience runs out: nobody finishes a race with a full pocket.
 * @param hunted a power-up is after this car right now
 */
export function goodMoment(g: Game, v: Vehicle, id: PowerId, held = 0, hunted = false): boolean {
  if (v.wrecked || v.stun > 0.4) return false; const bored = held > 14, desperate = held > 26, fast = v.speed > 16;
  switch (id) {
    case 'slammer': { const k = look(g, v, 15); let up = 0; for (const o of g.vehicles.list) if (o !== v && isHero(o) && airborne(g, o, 0.7) && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 18) up++; return k.heroes - up > 0 || k.pods >= (bored ? 1 : 3) || desperate; }
    case 'lovetrap': { const k = look(g, v, 26); return k.pods + k.heroes * 1.5 >= (bored ? 1 : 3) || (hunted && k.heroes > 0) || desperate; }
    case 'snowplow': { const k = look(g, v, 30); return fast && (k.heroAhead < 32 || k.podsAhead >= (bored ? 1 : 2) || desperate); }
    case 'bigdeal': { const k = look(g, v, 32); return fast && (k.heroes > 0 || k.pods >= 4 || bored || hunted); }
    case 'ballpain': { const k = look(g, v, 20); return fast && (k.heroBehind < 26 || k.heroes >= 2 || k.pods >= 3 || bored); }
    case 'hotpotato': { const t = rivalOf(g, v, 75, bored); return !!t && (isHero(t) || bored); }
    case 'moonboots': { const k = look(g, v, 24); return k.podsAhead >= (bored ? 1 : 2) || (k.heroes > 0 && v.speed < 40) || desperate; }
    case 'pinball': { const k = look(g, v, 16); return fast && (k.heroes > 0 || k.pods >= (bored ? 1 : 2) || desperate); }
    case 'spincycle': { const t = leaderBut(g, v); return !!t && isHero(t) ? Math.hypot(t.pos.x - v.pos.x, t.pos.z - v.pos.z) > 14 : bored; }
    case 'finale': { const k = look(g, v, 40); return (k.heroAhead > 25 && k.heroAhead < 80) || (bored && k.podsAhead > 0) || desperate; }
    case 'rushhour': { const t = rivalOf(g, v, 135, bored); if (!t) return false; let n = 0; for (const o of g.vehicles.list) if (o.kind === 'traffic' && !o.loose && !o.wrecked && Math.hypot(o.pos.x - t.pos.x, o.pos.z - t.pos.z) < 110) n++; return n >= (bored ? 1 : 4); }
  }
}
