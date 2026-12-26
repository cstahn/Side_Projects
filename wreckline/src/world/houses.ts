import type { Game, HouseInfo, IHouses } from '../core/contracts';
import type { ActorId, V3 } from '../core/types';

/** Buildings that fall (contract in core/contracts.ts, plan in docs/PLAN-v0.4.md). Nothing stands here yet. */
export class Houses implements IHouses {
  readonly id = 'houses'; readonly list: HouseInfo[] = [];
  constructor(readonly g: Game) {}
  strike(_pos: V3, _dir: V3, _radius: number, _power: number, _by: ActorId, _how: 'car' | 'blast' | 'shot'): boolean { return false; }
  restore(): void { /* everything stands */ }
}
export const createHouses = (g: Game): Houses => new Houses(g);
