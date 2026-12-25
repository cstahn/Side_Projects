/**
 * What a district hands to the game besides its geometry: crash sites, races, collectibles, places. Plain data, shared contract
 * (owned by the lead). Rules read it through `world.data`. Heights: leave `y` out to use the ground at that spot.
 */
import type { DistrictId } from '../../core/types';

export interface At { x: number; z: number; y?: number }
export interface AtDir extends At { /** 0 = -Z, positive = left, like everywhere. */ heading: number }

/** One guided chaos crash (docs/RACE-AND-CRASH-v0.2.md section 2). */
export interface CrashSite {
  id: string; name: string; district: DistrictId | 'ring';
  /** One cheerful line from the safety officer. */ blurb: string;
  /** Where the marker stands in the open city: on a road, near the launch line. */ ring: At;
  /** Start of the run-up. speed in m/s at the start. */ launch: AtDir & { speed: number };
  /** Best line from the launch to the crash; drawn as arrows on the road. */ line: At[];
  /** Middle of the chaos and how far it reaches. Traffic is fed through here; wrecks inside count. */ focus: At; radius: number;
  /** Things worth pointing at in the fly-through, nearest first. `ref` = set piece id or prop type. */
  targets: { label: string; note?: string; at: At; kind: 'pods' | 'heavy' | 'setpiece' | 'props' | 'glass' | 'explosive'; ref?: string }[];
  /** 2 or 3 steps the guide suggests. Doing one pays `bonus`. Texts name landmarks, never left or right: the camera turns. */
  plan: { text: string; kind: 'jump' | 'hit' | 'steer' | 'setpiece' | 'detonate'; at?: At; radius?: number; ref?: string; bonus: number; /** `at` of a 'setpiece': where it stands, when that is far from where it comes down. A BOOM counts within 36 m of it. */ /** 'hit' only: it must be one of the cars that waited here when the run began (`parked`). */ queue?: true; /** 'hit' only: the car or the wreck itself has to do it, not a blast or something it threw. */ self?: true; /** ... with `self`: a BOOM of the player's will do as well. */ boom?: true; /** 'hit' only: the car or the wreck itself, straight out of the air, or later with somebody at the stick. */ land?: true; /** The thing it is about, with its article: "the generator". For the marker during the crash (22 letters without "the") and the hint on the bill. */ name: string; /** Where that stands, when it is not `at` or a target with the same `ref`. */ mark?: At }[];
  /** Camera moves of the fly-through, about 6 s in total. */ shots: { from: At & { y: number }; to: At & { y: number }; look: At & { y: number }; lookTo?: At & { y: number }; seconds: number }[];
  /** Pods waiting in place when the run starts (queues, parked lorries). def = sedan taxi hatch van boxtruck bus mixer tanker. */ parked: (AtDir & { def: string; count?: number; gap?: number })[];
  /** Floating pickups. */ pickups: { kind: 'cash' | 'x2' | 'x3' | 'boom' | 'traffic'; at: At & { up?: number } }[];
  /** Density of traffic fed through the focus, 0..2, and the share of heavies. */ feed: number; heavies: number;
  /** Extra pod paths for places without traffic lanes, in driving direction. */ feeders?: At[][];
  /** Medal bills in dollars. */ medals: [number, number, number];
  hour?: number; weather?: 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'fog' | 'storm'; level: number;
}

/** Open-city race (section 1). Checkpoints only; any route between them is allowed. */
export interface RaceDef {
  id: string; name: string; blurb: string; type: 'circuit' | 'sprint' | 'scramble'; district: DistrictId | 'city';
  laps: number; start: AtDir; checkpoints: (At & { name?: string; radius?: number })[];
  rivals: number; traffic: number; pursuit?: 0 | 1 | 2 | 3; hour: number; weather: 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'fog' | 'storm'; later?: { at: number; weather: RaceDef['weather'] };
  /** Set piece that opens or closes a way for the rest of the race. */ breaker?: { setPiece: string; name: string };
  level: number;
}
export interface Collectible { id: string; kind: 'billboard' | 'gate' | 'jump'; pos: { x: number; y: number; z: number }; heading?: number; width?: number; radius?: number; air?: number; name?: string; district?: DistrictId; /** One of the six secret places (secrets.ts): counts as a gate, and says its name when you find it. */ secret?: boolean }
/** A place with a name: used for checkpoints made on the fly, task targets, the map and "discovered" messages. */
export interface Landmark { id: string; name: string; at: At; secret?: boolean }

export interface DistrictData { sites: CrashSite[]; races: RaceDef[]; collectibles: Collectible[]; landmarks: Landmark[] }
export const noData = (): DistrictData => ({ sites: [], races: [], collectibles: [], landmarks: [] });

export const joinData = (list: (DistrictData | undefined)[]): DistrictData => { const o = noData(); for (const d of list) if (d) { o.sites.push(...d.sites); o.races.push(...d.races); o.collectibles.push(...d.collectibles); o.landmarks.push(...d.landmarks); } return o; };
