import type { Bang, BlastMore, Game, IHarm } from '../core/contracts';
import type { ActorId, V3 } from '../core/types';

/** One door for everything that does harm at a place (contract in core/contracts.ts). First version: goes straight to what exists. */
export class Harm implements IHarm {
  readonly id = 'harm'; private list: Bang[] = [];
  constructor(private g: Game) {}
  get waiting(): number { return this.list.length; }
  blast(pos: V3, radius: number, power: number, by: ActorId, more?: BlastMore): { cars: number; props: number; houses: number } { const g = this.g; g.physics.explode(pos, radius, power, by, more); return { cars: 0, props: g.props.smashInRadius(pos, radius, power, by), houses: g.houses?.strike(pos, { x: 0, y: 0, z: 0 }, radius, power, by, 'blast') ? 1 : 0 }; }
  hit(pos: V3, dir: V3, power: number, by: ActorId, more?: BlastMore): 'car' | 'prop' | 'house' | 'wall' | 'none' { const g = this.g; if (g.houses?.strike(pos, dir, 1.2, power, by, 'shot')) return 'house'; void more; return g.props.smashInRadius(pos, 1.2, power, by) ? 'prop' : 'none'; }
  later(b: Bang): void { this.list.push({ ...b, wait: b.wait ?? 0 }); }
  fixedUpdate(dt: number): void { for (let i = this.list.length - 1; i >= 0; i--) { const b = this.list[i]; if ((b.wait! -= dt) > 0) continue; this.list.splice(i, 1); b.then?.(); this.blast(b.pos, b.radius, b.power, b.by, b); } }
  reset(): void { this.list.length = 0; }
}
export const createHarm = (g: Game): Harm => new Harm(g);
