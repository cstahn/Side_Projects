/** What a driver may know about the event it is in. The rivals system implements it. */
import type { Game } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import type { Track, Where } from './course';
import type { OpenRace } from './open';
import type { TIERS } from './drivers';
import type { Rival } from './rival';
import type { Voices } from './voice';

export interface Racer { readonly v: Vehicle; at: Where; finished: boolean; /** seconds of truce after coming back */ fresh: number; /** null = the player */ readonly rival: Rival | null }
/** Something big is coming down here. */
export interface Hazard { x: number; z: number; r: number; t: number }
export type FieldMode = 'race' | 'arena' | 'roam';
export interface Field {
  readonly g: Game; /** Open-city race: checkpoints only, everybody finds their own way. */ readonly open: OpenRace | null; /** May somebody plan a new way in this step? One at a time. */ readonly mayPlan: boolean; readonly track: Track | null; readonly mode: FieldMode; /** How well everybody drives today. */ readonly level: (typeof TIERS)['normal'];
  readonly racers: readonly Racer[]; readonly voices: Voices; readonly hazards: Hazard[]; /** Wreckage of set pieces that lies on a road for the rest of the race. */ readonly debris: Hazard[];
  /** Seconds since the start. */ readonly clock: number; /** Nobody attacks before this. */ readonly truce: number;
  /** The lights are green. */ readonly running: boolean; /** On the grid, waiting for them. */ readonly waiting: boolean;
  /** `streets`: no real bowl, just the roads round a junction with houses in between. */ readonly arena: { x: number; z: number; r: number; walled: boolean; streets: boolean; lure: boolean };
  /** Shared ray buffers. */ readonly ray: { o: V3; d: V3 };
  racerOf(v: Vehicle | undefined): Racer | null;
  /** How many drivers other than r are busy attacking this car. */ hunters(o: Vehicle, r: Rival): number;
  /** Unbanked points somebody is carrying. */ worth(c: Racer): number;
  /** Metres from a car to the player. */ near(v: Vehicle): number;
  /** This one cannot free itself: put it back on the road, out of sight if possible. */ hopeless(r: Rival): void;
  byId(id: ActorId): Vehicle | undefined;
}
