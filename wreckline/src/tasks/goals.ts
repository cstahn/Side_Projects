/**
 * GOALS: three per vehicle, easy, medium and hard, in the thing it is best at. Counted only while driving it, kept in save.d.goals[id] as three
 * numbers. The first two pay scrap, all three together an exclusive paint. Plain data: src/tasks/garage.ts listens to the game and counts.
 *
 * `on` names what is counted. `best` = the goal wants it in one go, so the best try counts instead of the sum.
 * Goals may be made easier later (a finished one stays finished), never harder.
 */
export type Count =
  // driving, anywhere
  | 'bank' | 'drift' | 'traffic' | 'land' | 'air' | 'jump' | 'rival' | 'sweep' | 'blast'
  // what a talent did (the car keeps count itself, src/vehicle/sim.ts `did`)
  | 'flat' | 'flatrow' | 'nose' | 'loot' | 'treat' | 'slip'
  // races and duels
  | 'podium' | 'circuit' | 'cleancircuit' | 'hotsprint' | 'start' | 'duel' | 'ringpodium' | 'ringwin' | 'racerivals' | 'star3'
  // arena, crash mode, side tasks, free roam, Midnight Rush
  | 'arenawreck' | 'arenatop' | 'arenawin' | 'arenaclean' | 'silver' | 'gold' | 'task' | 'taskrow' | 'roamsmash' | 'roamchain' | 'rush';
export interface GoalDef { text: string; need: number; on: Count; best?: true }
const sum = (text: string, need: number, on: Count): GoalDef => ({ text, need, on }), once = (text: string, need: number, on: Count): GoalDef => ({ text, need, on, best: true });

export const GOALS: Record<string, readonly [GoalDef, GoalDef, GoalDef]> = {
  rivet: [sum('Bank 100,000 points', 100_000, 'bank'), sum('Finish 5 races on the podium', 5, 'podium'), once('Bank one chain of 150,000', 150_000, 'bank')],
  pico: [sum('Drift for 60 seconds', 60, 'drift'), sum('Win 2 circuits', 2, 'circuit'), sum('Win a circuit without being wrecked', 1, 'cleancircuit')],
  tusk: [sum('Wreck 30 cars in traffic', 30, 'traffic'), once('Bank 150,000 in one Midnight Rush', 150_000, 'rush'), once('Bank 350,000 in one Midnight Rush', 350_000, 'rush')],
  dunerat: [sum('Land 12 jumps', 12, 'land'), sum('Spend 60 seconds in the air', 60, 'air'), once('Land one clean jump of 2.5 seconds', 2.5, 'jump')],
  oldflame: [sum('Make 3 perfect starts', 3, 'start'), sum('Win 3 duels', 3, 'duel'), sum('Win a sprint after a perfect start', 1, 'hotsprint')],
  meter: [sum('Finish 4 side tasks', 4, 'task'), once('Finish 4 side tasks in a row', 4, 'taskrow'), sum('Finish 25 side tasks', 25, 'task')],
  vesper: [sum('Use 8 slipstreams in races', 8, 'slip'), sum('Take the podium twice on the ring road', 2, 'ringpodium'), sum('Win a race on the ring road', 1, 'ringwin')],
  towtruck: [sum('Wreck 8 rivals', 8, 'rival'), sum('Take 5 items off wrecked rivals', 5, 'loot'), once('Wreck 4 rivals in one race', 4, 'racerivals')],
  ballast: [sum('Wreck 12 rivals in the arena', 12, 'arenawreck'), sum('Finish in the top three of 3 arenas', 3, 'arenatop'), sum('Win an arena without being wrecked', 1, 'arenaclean')],
  highchair: [sum('Flatten 25 cars', 25, 'flat'), once('Flatten 4 cars within 10 seconds', 4, 'flatrow'), sum('Win 2 arena events', 2, 'arenawin')],
  lastsupper: [sum('Smash 150 things in Free Roam', 150, 'roamsmash'), sum('Pick up 10 dropped items', 10, 'treat'), once('Bank a chain of 80,000 in Free Roam', 80_000, 'roamchain')],
  nightbus: [once('Wreck 5 cars in one sweep', 5, 'sweep'), sum('Win silver 3 times in Crash Mode', 3, 'silver'), sum('Win gold 3 times in Crash Mode', 3, 'gold')],
  switchblade: [sum('Send 25 cars over the nose', 25, 'nose'), sum('Take 3 stars twice', 2, 'star3'), sum('Take 3 stars 6 times', 6, 'star3')],
  premium: [sum('Wreck 20 cars with your own explosions', 20, 'blast'), sum('Win gold in Crash Mode', 1, 'gold'), sum('Win gold 5 times in Crash Mode', 5, 'gold')],
};
/** What a goal is about in two or three words, where there is no room for its text: "Goal done: Clean circuit". */
const SHORT: Record<Count, string> = {
  bank: 'Points banked', drift: 'Drifting', traffic: 'Traffic wrecks', land: 'Jumps', air: 'Air time', jump: 'Clean jump', rival: 'Rivals wrecked', sweep: 'Big sweep', blast: 'Explosions', flat: 'Cars flattened', flatrow: 'Flat in a row', nose: 'Over the nose', loot: 'Items taken', treat: 'Items dropped', slip: 'Slipstreams',
  podium: 'Podiums', circuit: 'Circuits won', cleancircuit: 'Clean circuit', hotsprint: 'Perfect sprint', start: 'Perfect starts', duel: 'Duels won', ringpodium: 'Ring podiums', ringwin: 'Ring win', racerivals: 'Rivals in a race', star3: 'Three stars', arenawreck: 'Arena wrecks', arenatop: 'Arena top three', arenawin: 'Arena wins', arenaclean: 'Clean arena',
  silver: 'Silver', gold: 'Gold', task: 'Side tasks', taskrow: 'Tasks in a row', roamsmash: 'Smashing', roamchain: 'Big chain', rush: 'Big Rush',
};
export const goalShort = (text: string): string => { for (const L of Object.values(GOALS)) for (const q of L) if (q.text === text) return SHORT[q.on]; return text; };
/** Scrap for the easy, the medium and the hard one. The hard one is paid in paint. */
export const GOAL_PAY = [150, 400, 0] as const;

/** Not for sale: the paint for all three goals of a vehicle. Goes into save.d.paint[id] like any other. */
export const PRIZE_PAINT: Record<string, { name: string; a: string; b: string; glow: string }> = {
  rivet: { name: 'Second Coat', a: '#8a0c1c', b: '#cdb98c', glow: '#ff8a3c' }, pico: { name: 'Sideways Glance', a: '#c0607f', b: '#1f2a5e', glow: '#7af0ff' },
  tusk: { name: 'Diplomatic Dent', a: '#3b4530', b: '#c87a22', glow: '#ffd23a' }, dunerat: { name: 'Goat Cheese', a: '#d8ccaa', b: '#6d381d', glow: '#ffcf6b' },
  oldflame: { name: 'Still Burning', a: '#1c0a08', b: '#b8401a', glow: '#ff6a00' }, meter: { name: 'Off Duty', a: '#16263a', b: '#d3a62c', glow: '#8fd0ff' },
  vesper: { name: 'Evening Wear', a: '#0f1016', b: '#b7a474', glow: '#ffe2a0' }, towtruck: { name: 'Past Due', a: '#e2dfd6', b: '#a5131c', glow: '#ff4a4a' },
  ballast: { name: 'Old Money', a: '#12372b', b: '#b89a50', glow: '#9dffb8' }, highchair: { name: 'Nosebleed', a: '#4a2a78', b: '#b52a3c', glow: '#ff5ad0' },
  lastsupper: { name: 'Neapolitan', a: '#dcb0b8', b: '#573628', glow: '#fff0c4' }, nightbus: { name: 'Last Stop', a: '#141c33', b: '#b06a8c', glow: '#b59aff' },
  switchblade: { name: 'Cutting Edge', a: '#ccd2d6', b: '#16706c', glow: '#3affd6' }, premium: { name: 'Fully Leaded', a: '#121416', b: '#a3bd34', glow: '#d4ff5a' },
};
/** Progress kept in the save, and whether goal i is done. */
export const goalHave = (goals: Record<string, number[]> | undefined, id: string, i: number): number => goals?.[id]?.[i] ?? 0;
export const goalDone = (goals: Record<string, number[]> | undefined, id: string, i: number): boolean => goalHave(goals, id, i) >= (GOALS[id]?.[i].need ?? Infinity);
export const prizeWon = (goals: Record<string, number[]> | undefined, id: string): boolean => goalDone(goals, id, 0) && goalDone(goals, id, 1) && goalDone(goals, id, 2);
