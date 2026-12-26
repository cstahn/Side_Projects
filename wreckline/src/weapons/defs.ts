/** What a car can carry (docs/PLAN-v0.4.md "Weapons"). Cartoon all through: cardboard, fireworks, bowling. Numbers live here, behaviour in rockets.ts and ball.ts. */
import type { WeaponDef } from '../core/contracts';

export const WEAPONS: readonly WeaponDef[] = [
  { id: 'rockets', name: 'NOISE COMPLAINT', blurb: 'Four rockets in a cardboard box. They find what is ahead.', color: 0xffb03a, icon: 'rocket', shots: 4, reload: 5, raceShots: 2, raceReload: 9, again: 0.35, level: 1 },
  { id: 'ball', name: 'GUTTER BALL', blurb: 'A bowling ball as wide as a car. The street is the lane.', color: 0xd2384a, icon: 'ball', shots: 2, reload: 11, raceShots: 1, raceReload: 14, again: 0, level: 4, task: { key: 'rocketed', need: 20, text: 'Wreck 20 cars with rockets' } },
];
export const weaponDef = (id: string): WeaponDef => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
