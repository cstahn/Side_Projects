/** A pretend game without physics, for the director and the collectibles: fast enough to play an hour of game time in a blink. */
import type { Game } from '../src/core/contracts';
import type { EventMap, V3 } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { buildLaneGraph } from '../src/world/lanes';
import { car, drive } from './score-fake';
/** A player who has driven before: the first two runs have rules of their own. */
const seasoned = (s: ReturnType<typeof createSave>): ReturnType<typeof createSave> => { s.d.stats.runs = 9; return s; };

export const DT = 1 / 60;
export function fakeGame(seed = 3) {
  const events = new Events(), N = 5, GAP = 220, nodes = [], roads = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) nodes.push({ id: `n${i}_${k}`, x: i * GAP, z: k * GAP, signal: true });
  for (let i = 0; i < N; i++) { roads.push({ id: `av${i}`, name: `Avenue ${i}`, district: 'glasshouse' as const, lanes: 2, path: Array.from({ length: N }, (_, k) => `n${i}_${k}`) }); roads.push({ id: `st${i}`, name: `Street ${i}`, district: 'candy' as const, lanes: 2, path: Array.from({ length: N }, (_, k) => `n${k}_${i}`) }); }
  const graph = buildLaneGraph({ nodes, roads }), me = car(1, 'player', 'rivet', 4, GAP * 2), list = [me], said: { text: string; sub?: string }[] = [], toasts: EventMap['toast'][] = [], actions: { kind: string; label: string; points: number }[] = [], view: any = { mode: 'roam', phase: 'play', timeLeft: null };
  me.pos.x = 4 + 220; me.pos.z = 440; drive(me, 25); let id = 100;
  const g: any = {
    events, rng: new Rng(seed), time: { now: 0, real: 0, scale: 1, frame: 0 }, settings: { v: { flashes: true } }, save: seasoned(createSave(null)), playing: true, modes: { view }, setpieces: { list: [], armed: null }, rivals: { list: [] }, assets: { has: () => false },
    fx: { burst() {}, shake() {}, slowmo() {}, impactFrame() {} }, audio: { play() {} }, haptics: { pulse() {} }, props: { debris() {}, smashInRadius: () => 0 }, traffic: { count: 20 },
    ui: { callout: (text: string, sub?: string) => said.push({ text, sub }), tag() {} }, physics: { ray: () => null, explode() {}, world: {} },
    world: { lanes: graph.lanes, roads: graph.roads, bounds: graph.bounds, groundY: () => 0, districtAt: (x: number) => (x < 400 ? 'glasshouse' : 'candy'), nearestLane: (p: V3, m?: number) => graph.nearestLane(p, m), laneAt: (l: any, s: number, o: any) => graph.laneAt(l, s, o) },
    score: { chain: { active: false, mult: 1, timer: 0 }, streak: { count: 0, timer: 0 }, action: (kind: string, label: string, points: number) => actions.push({ kind, label, points }), addMayhem() {} },
    vehicles: { list, player: me, defs: { sedan: me.def, van: me.def, hatch: me.def }, byId: (i: number) => list.find((v) => v.id === i), spawn: (_d: string, kind: any, p: V3) => { const v = car(id++, kind, 'sedan', p.x, p.z); list.push(v); return v; }, despawn: (v: any) => { const i = list.indexOf(v); if (i > 0) list.splice(i, 1); }, kick() {}, wreck() {}, damage() {}, credit() {} },
  };
  events.on('toast', (e) => toasts.push(e));
  return { g: g as Game & { [k: string]: any }, me, list, said, toasts, actions, view, graph };
}
