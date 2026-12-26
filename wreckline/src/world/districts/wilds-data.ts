/** What the wild tracks offer the rules: finds and named places. Metres along each track, so they follow it if it moves. */
import type { Collectible, DistrictData, Landmark } from './data';
import { lengthOf } from '../roads';
import { spot } from './ring-kit';
import { WILDS } from './wilds-road';

/** [track, gate at, billboard at, its offset, jump at, direction of the jump, names of gate and jump, names of the way in and out]. */
const PLAN: [string, number, number, number, number, 1 | -1, string, string, string][] = [
  ['wild-scarecrow', 24, 118, 12.5, 66, 1, 'Field Gate', 'Scare Tactics', 'Pumpkin Corner'],
  ['wild-smugglers', 258, 134, 10.4, 224, 1, 'Nothing To Declare', 'Contraband', 'Shipwreck Camp'],
  ['wild-drain', 200, 150, 9, 40, 1, 'Drain Pipe', 'Down The Plughole', 'The Big Pipe'],
  ['wild-derby', 236, 238, 13, 266, 1, 'Barn Door', 'Last Straw', 'The Hay Barn'],
  ['wild-goat', 382, 262, 7.6, 364, -1, 'Summit Fence', 'Silly Goat', 'Goat Camp'],
  ['wild-back', 150, 284, -9.4, 456, 1, 'Back Gate', 'Over And Out', 'Behind The Blocks'],
  ['wild-owl', 182, 280, 8, 205, 1, 'Do Not Feed The Owls', 'Hoot', 'Radio Mast'],
  ['wild-firefly', 200, 212, -9, 250, 1, 'Meadow Gate', 'Bright Idea', 'Glow Worm Camp'],
  ['wild-keeper', 20, 262, 10, 334, 1, 'Night Gate', 'Lights Out', 'Behind The Lighthouse'],
];
const PLACE: Record<string, number> = { 'wild-scarecrow': 126, 'wild-smugglers': 118, 'wild-drain': 88, 'wild-derby': 236, 'wild-goat': 128, 'wild-back': 190, 'wild-owl': 440, 'wild-firefly': 158, 'wild-keeper': 196 };
const at = (id: string, s: number, off = 0) => { const p = WILDS.find((w) => w.id === id)!.pts, c = spot(p, Math.min(s, lengthOf(p) - 1), off); return { pos: { x: +c.x.toFixed(1), y: +c.y.toFixed(2), z: +c.z.toFixed(1) }, heading: c.h }; };

export const wildsData: DistrictData = {
  sites: [], races: [],
  collectibles: PLAN.flatMap(([id, gate, bb, off, jump, dir, g, j]): Collectible[] => { const w = WILDS.find((q) => q.id === id)!, n = id.slice(5), J = at(id, jump), district = w.district; return [{ id: `gate-${n}`, kind: 'gate', ...at(id, gate), width: 9, name: g, district }, { id: `bb-${n}`, kind: 'billboard', pos: at(id, bb, off).pos, radius: 12, district }, { id: `jump-${n}`, kind: 'jump', pos: J.pos, heading: dir > 0 ? J.heading : J.heading + Math.PI, radius: 13, air: 0.6, name: j, district }]; }),
  landmarks: PLAN.flatMap(([id, , , , , , , , name]): Landmark[] => { const w = WILDS.find((q) => q.id === id)!, c = at(id, PLACE[id]).pos, a = at(id, 24).pos; return [{ id, name: w.name, at: { x: a.x, z: a.z } }, { id: id + '-heart', name, at: { x: c.x, z: c.z }, secret: true }]; }),
};
