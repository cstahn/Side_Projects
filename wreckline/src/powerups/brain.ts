/** When is it a good moment? Used by the rivals, who play by the same rules and buttons as you. */
import type { Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import type { PowerId } from './defs';
import { airborne, isHero, leaderBut, rivalOf } from './kit';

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
    case 'rushhour': { const t = rivalOf(g, v, 135, bored); if (!t) return false; let n = 0; for (const o of g.vehicles.list) if (o.kind === 'traffic' && !o.loose && !o.wrecked && Math.hypot(o.pos.x - t.pos.x, o.pos.z - t.pos.z) < 110) n++; return n >= (bored ? 1 : 4); }
  }
}
