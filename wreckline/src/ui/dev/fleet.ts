/** Fourteen vehicles for ui-dev.html, after docs/VEHICLES-v0.1.md. Never part of the game. */
import type { VehicleDef } from '../../core/types';
import type { CarCard, FleetSource } from '../fleet';

type Row = [id: string, name: string, blurb: string, level: number, talent: string, line: string, best: string, task: string, have: number, need: number, half: [number, number], stats: [number, number, number, number]];
const ROWS: Row[] = [
  ['rivet', 'RIVET', 'Honest muscle. Does everything, complains about nothing.', 1, 'SECOND WIND', 'Chains last a second longer', 'Anything', '', 0, 0, [0.55, 2.3], [6, 7, 6, 6]],
  ['pico', 'PICO', 'Small, furious, fits through gaps that are not there.', 3, 'SIDEWAYS', 'Drifts fill the boost twice as fast', 'City circuits', 'Reach level 3', 1, 1, [0.58, 1.78], [5, 8, 9, 3]],
  ['tusk', 'TUSK', 'A lifted pickup. Traffic is a suggestion.', 7, 'BULLDOZER', 'Hardly slows down when it rams traffic', 'Midnight Rush', 'Wreck 60 cars in traffic', 60, 60, [0.72, 2.5], [5, 6, 6, 9]],
  ['dunerat', 'DUNE RAT', 'A roll cage with opinions.', 11, 'MOUNTAIN GOAT', 'Dirt and sand cost no grip, jumps pay double', 'Dirt tracks', 'Land 8 big jumps', 8, 8, [0.6, 1.9], [6, 8, 7, 4]],
  ['oldflame', 'OLD FLAME', 'The engine is outside. So is the noise.', 13, 'HOT START', 'A perfect start adds a free shot', 'Duels and sprints', 'Win 5 duels', 3, 5, [0.55, 2.05], [8, 9, 5, 3]],
  ['meter', 'FARE ENOUGH', 'A taxi that has had enough.', 15, 'RIGHT OF WAY', 'Side tasks come more often and pay double', 'Side tasks', 'Finish 10 side tasks', 6, 10, [0.6, 2.35], [6, 6, 6, 6]],
  ['vesper', 'VESPER', 'Long, sleek, fastest thing in the bay. Do not breathe on it.', 17, 'SLIPSTREAM', 'Drafting charges twice as fast', 'Ring road races', 'Win 5 races', 2, 5, [0.5, 2.4], [10, 7, 7, 4]],
  ['towtruck', 'FINAL NOTICE', 'It has come for your car. And for theirs.', 19, 'REPOSSESSED', 'A rival you wreck hands over boost and item', 'Rivals and pursuit', 'Win the Repo Men job 3 times', 0, 3, [0.95, 2.95], [5, 5, 5, 9]],
  ['ballast', 'BALLAST', 'An armoured bank van. The money is gone.', 22, 'BANK VAULT', 'Walls never wreck it', 'Demolition Arena', '2 stars in 2 arena events', 1, 2, [0.95, 2.7], [4, 4, 5, 10]],
  ['highchair', 'HIGH CHAIR', 'You will not see them. You will feel them.', 24, 'UPSTAIRS', 'Drives over cars and flattens them', 'Arena, dirt tracks', 'Take the gate on all six dirt tracks', 2, 6, [1.05, 2.45], [5, 6, 5, 10]],
  ['lastsupper', 'LAST SUPPER', 'Two scoops. No survivors.', 26, 'SPRINKLES', 'Every fifth wreck drops an item', 'Free Roam', 'Find 45 hidden things', 17, 45, [1, 2.6], [5, 5, 5, 8]],
  ['nightbus', 'NIGHT SERVICE', 'Eleven metres. Request stop.', 28, 'LONG VEHICLE', 'Cars you wreck in one sweep pay half as much again', 'Crash Mode crossings', 'Silver at 4 crash sites', 1, 4, [1.35, 5.2], [4, 3, 3, 10]],
  ['switchblade', 'SWITCHBLADE', 'Flat. Very flat. They land behind you.', 30, 'SCOOP', 'Traffic goes over the nose and does not stop you', 'Three-star hunting', '3 stars in 12 events', 4, 12, [0.42, 2.3], [9, 9, 8, 3]],
  ['premium', 'PREMIUM', 'Ten metres of unleaded. Please do not smoke.', 32, 'DO NOT SMOKE', 'Its own wreck blows up, twice the size, without waiting', 'Crash Mode gold', 'Gold at 5 crash sites', 0, 5, [1.4, 4.6], [4, 3, 3, 10]],
];
const GOALS: Record<string, [string, number, number][]> = { rivet: [['Bank a chain of 25,000', 25000, 25000], ['Finish 5 races on the podium', 3, 5], ['Bank 100,000 in one run', 61400, 100000]], pico: [['Drift for 30 seconds in one race', 30, 30], ['Win 3 city circuits', 3, 3], ['Win a circuit without a wreck', 1, 1]] };

export function fakeDefs(defs: Record<string, VehicleDef>): Record<string, VehicleDef> {
  const out = { ...defs }; for (const [id, name, blurb, , , , , , , , [y, z], [speed, accel, grip, weight]] of ROWS) if (!out[id]) out[id] = { ...defs.rivet, id, name, blurb, half: { x: 1, y, z }, stats: { speed, accel, grip, weight } }; return out;
}
export function fakeFleet(owned: () => string[]): FleetSource & { bump(car: string, goal: number, n: number): void; key(car: string, n: number): void } {
  const L: CarCard[] = ROWS.map(([id, name, blurb, level, t, line, best, task, have, need]) => ({ id, name, blurb, level, owned: false, talent: { name: t, line }, best, unlock: task ? { text: task, have, need } : null, paint: { id: 'own-' + id, name: name + ' Gold', a: '#ffb719', b: '#14142a', glow: '#ffb52e', earned: false },
    goals: (GOALS[id] ?? [['Wreck 20 cars in one run', 7, 20], ['Win 3 events it is made for', 1, 3], ['Bank 80,000 in one run', 0, 80000]]).map(([text, h, n], i) => ({ id: 'g' + i, text: text as string, have: h as number, need: n as number, done: (h as number) >= (n as number), scrap: [150, 400, 0][i] })) }));
  const list = () => { const o = owned(); for (const c of L) { c.owned = o.includes(c.id); for (const q of c.goals) q.done = q.have >= q.need; c.paint!.earned = c.goals.every((q) => q.done); } return L; };
  return { list, bestFor: (e) => (/rust|sprint|duel/.test(e) ? 'dunerat' : /crash|arena/.test(e) ? 'tusk' : /circuit|glass|candy/.test(e) ? 'pico' : null), bump(car, goal, n) { const q = L.find((c) => c.id === car)!.goals[goal]; q.have = Math.min(q.need, q.have + n); }, key(car, n) { const u = L.find((c) => c.id === car)!.unlock!; u.have = Math.min(u.need, u.have + n); if (u.have >= u.need && !owned().includes(car)) owned().push(car); } };
}
