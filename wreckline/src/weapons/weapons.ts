/**
 * WEAPONS: what sits on the roof and what FIRE does with it (contract in core/contracts.ts, numbers in defs.ts).
 * Still a stand-in: nothing is loaded, FIRE uses the item from the road as before.
 */
import type { Game, IWeapons, Mark, WeaponDef, WeaponLook } from '../core/contracts';
import type { Vehicle } from '../core/types';
import { WEAPONS, weaponDef } from './defs';

export class Weapons implements IWeapons {
  readonly id = 'weapons'; readonly kinds: readonly WeaponDef[] = WEAPONS; readonly target: Mark | null = null;
  constructor(private g: Game) {}
  get gear(): string { return weaponDef(this.g.save?.d?.gear ?? '').id; }
  open(_id: string): boolean { return false; }
  look(): WeaponLook | null { return null; }
  fire(_v: Vehicle): boolean { return false; }
  reload(_v: Vehicle, _n?: number): void { /* nothing to load yet */ }
  reset(): void { /* nothing in the air yet */ }
}
export const createWeapons = (g: Game): Weapons => new Weapons(g);
