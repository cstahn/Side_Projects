/**
 * What each module offers to the others. Modules are created by `createX(g: Game)` and registered in src/game.ts.
 * Rule: talk to other modules only through these interfaces, `g.events`, and the data types in types.ts.
 */
import type * as THREE from 'three';
import type { DistrictData } from '../world/districts/data';
import type RAPIER from '@dimforge/rapier3d-compat';
import type {
  ActorId, ActionKind, DistrictId, DriveInput, EventMap, GameSystem, IFx, Lane, ModeId, PropDef, Q4, RoadInfo,
  SetPieceInfo, Settings, V3, Vehicle, VehicleDef, WeatherState, BlastLook, BlastSize, HarmKind,
} from './types';

// ------------------------------------------------------------------ the hub
export interface Game {
  readonly events: IEvents;
  readonly rng: IRng;
  readonly time: ITime;
  readonly settings: ISettings;
  readonly save: ISave;
  readonly assets: IAssets;
  readonly gfx: IGfx;
  readonly physics: IPhysics;
  readonly input: IInput;
  readonly world: IWorld;
  readonly vehicles: IVehicles;
  readonly props: IProps;
  readonly setpieces: ISetPieces;
  readonly traffic: ITraffic;
  readonly rivals: IRivals;
  readonly score: IScore;
  readonly powerups: IPowerups;
  /** One door for everything that does harm at a place: weapons, burning cars, props, houses. */ readonly harm: IHarm;
  /** Buildings that fall. */ readonly houses: IHouses;
  /** What sits on the roof, and FIRE. */ readonly weapons: IWeapons;
  readonly tasks: ITasks;
  readonly modes: IModes;
  readonly sky: ISky;
  readonly fx: IFxSystem;
  readonly audio: IAudio;
  readonly haptics: IHaptics;
  readonly camera: ICameraRig;
  readonly ui: IUi;
  /** True while a run is being played (not menu, not paused). */
  readonly playing: boolean;
  /** Start or restart. Must feel instant. */
  startRun(mode: ModeId, eventId?: string): void;
  endRun(): void;
  setPaused(p: boolean): void;
  readonly paused: boolean;
}

export interface IEvents {
  on<K extends keyof EventMap>(k: K, f: (e: EventMap[K]) => void): () => void;
  emit<K extends keyof EventMap>(k: K, e: EventMap[K]): void;
}
export interface IRng {
  seed(n: number): void;
  /** 0..1 */ next(): number;
  range(a: number, b: number): number;
  int(a: number, bInclusive: number): number;
  pick<T>(a: readonly T[]): T;
  chance(p: number): boolean;
}
export interface ITime {
  /** Seconds of game time since the run began (slows down in slow motion). */ now: number;
  /** Seconds of real time since boot. */ real: number;
  /** Current time scale (1 = normal). */ scale: number;
  frame: number;
}
export interface ISettings { readonly v: Settings; set(patch: Partial<Settings>): void; onChange(f: (s: Settings) => void): () => void }

/** Everything that is remembered between sessions. */
export interface SaveData {
  version: number;
  notoriety: number; level: number; scrap: number;
  car: string; owned: string[];
  paint: Record<string, { a: string; b: string; glow: string }>;
  upgrades: Record<string, { engine: number; armour: number; nitro: number }>;
  roads: Record<string, { time?: number; damage?: number }>;
  found: string[];                       // collectible ids
  events: Record<string, { stars: number; best: number; place?: number; /** Races: the best time in seconds. */ time?: number; /** Crash sites: the biggest pile-up, in cars. */ pile?: number }>;
  stats: { wrecks: number; smashes: number; bestChain: number; distance: number; airTime: number; runs: number; seconds: number };
  /** 0..1: how well the others drive against this player, from race to race (src/modes/form.ts). Missing in old saves. */ form?: number;
  /** The weapon on the roof (weapons/defs.ts), missing = rockets. */ gear?: string;
  tutorial: number;                      // bit flags of lessons already shown
  /** Lifetime counters behind the unlock tasks (src/tasks/economy.ts): traffic, duels, tasks, wins, repo. */ tally: Record<string, number>;
  /** Per vehicle: how far its three goals are (src/tasks/goals.ts). */ goals: Record<string, number[]>;
  /** v0.3. Level under the rules of v0.2: what was open then stays open. */ was?: number; /** Races, arenas and paints ('paint-x') that came before their level (economy.ts). */ early?: string[]; /** 1 = the card about the new rules is still to be shown. */ rules?: number; /** v0.4. 1 = the card "You drive now" is still to be shown: this save comes from the time when the car drove itself. */ drives?: number;
  /** Words that have been explained once (src/ui/words.ts). */ words?: string[];
  /** The club list (src/tasks/club.ts): three open orders, the stamps, how far each is, the plate on show. */ club?: { open: string[]; done: string[]; have: Record<string, number>; plate?: string };
}
export interface ISave { readonly d: SaveData; touch(): void; flush(): void; reset(): void }

// ------------------------------------------------------------------ input
export interface IInput extends GameSystem {
  readonly drive: DriveInput;
  /** One-shot actions, true for exactly one fixed step after the press. */
  pressed(a: InputAction): boolean;
  readonly device: 'touch' | 'keyboard' | 'gamepad';
  /** The bot and tests drive through this. null gives control back to the player. */
  override: (DriveInput & { actions?: InputAction[] }) | null;
  /** The touch layer in ui/ calls these. */
  touchSteer(v: number): void; touchHold(b: 'boost' | 'drift' | 'brake' | 'gas', down: boolean): void; press(a: InputAction): void;
  /** The big button. t = time stamp of the event in ms (not game time). slid = the thumb came from another button: gas, never half of a double tap. Press, let go, press again quickly and hold = turbo (core/pedals.ts). */ touchGas(down: boolean, t: number, slid?: boolean): void;
  /** What the big button does right now. */ readonly pedal: 'up' | 'gas' | 'turbo';
  /** The bar is empty: gas goes on, turbo needs a new double tap (or a new press of SHIFT, X). */ spent(): void;
  /** GAS, turbo or confirm went down since the last call that asked: skips talk and fly-overs. */ fresh(): boolean;
}
/** 'flash' = lights or horn: challenges rivals, asks traffic to move. */
export type InputAction = 'flash' | 'bank' | 'mayhem' | 'powerup' | 'reset' | 'pause' | 'camera' | 'horn' | 'detonate' | 'confirm' | 'back';

// ------------------------------------------------------------------ assets and drawing
export interface PartMeta { piv: Record<string, [number, number, number]>; wheelR: [number, number]; zF: number; zR: number; track: number; lo: number[]; hi: number[]; exhaust?: number[][]; lamps?: number[][]; /** Tail lamp centres. */ tails?: number[][]; /** Part numbers this model has. */ has?: number[] }
export interface PackMesh {
  name: string;
  /** position float32x3, normal, aCol (rgb + occlusion), aMat (kind, gloss, glow, part), optional uv and aCol2 (rgb + texture layer). */
  geometry: THREE.BufferGeometry;
  meta: any;
  lo: V3; hi: V3; tris: number; /** A coarser list of triangles between the same corners (tools/car-mids.mjs), for cars that are small in the picture and for the crane. */ mid?: Uint16Array;
}
export interface IAssets {
  mesh(name: string): PackMesh;          // throws if missing
  has(name: string): boolean;
  names(prefix?: string): string[];
  texture(name: string): THREE.Texture;
}

/** The one shared look. See src/render/midnight.ts for uniforms and variants. */
export interface IGfx extends GameSystem {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly uniforms: Record<string, THREE.IUniform>;
  /** variant 'world' = merged static, 'prop' = InstancedMesh (instanceColor tints PAINT), 'car' = one damageable car with part matrices. */
  material(variant: 'world' | 'prop' | 'car' | 'road' | 'terrain', opts?: Record<string, unknown>): THREE.ShaderMaterial;
  /** Register a mesh that should cast shadows / appear in wet-road reflections. */
  castShadow(o: THREE.Object3D, on?: boolean): void;
  reflect(o: THREE.Object3D, on?: boolean): void;
  /** Short-lived real light (explosions, sparks, headlights). The brightest few near the camera win. */
  light(pos: V3, color: number, intensity: number, radius: number, seconds?: number): LightHandle;
  /** All fixed lamps of the world, once after building. gfx bakes a lamp map (light on ground, cars and props) and halos from it. */
  setLamps(lamps: LampDef[], bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, groundY: (x: number, z: number) => number): void;
  /** Lamps that belong to a smashed prop go dark, and come back on a restart. */ lampsOff(prop: number): void; lampsRestore(): void;
  /** Height of the mirror plane for wet reflections (road level near the camera). */
  mirrorY: number; /** 0..1, how close the picture is to the triangle limit. */ readonly load?: number; /** Called just before each picture, when the camera is where it will be. */ readonly before?: (() => void)[];
  /** 0..1 dials for the final image. */
  readonly post: { boost: number; wreck: number; hit: number; flash: number; fade: number; desat: number };
  quality: 'low' | 'medium' | 'high';
  /** Sprites of light that live for one frame, and the player's head lamps (driven by fx only). */
  readonly glow: { halo(x: number, y: number, z: number, color: number, size: number, k?: number): void; pool(x: number, y: number, z: number, heading: number, hx: number, hz: number, color: number, k: number, type: 0 | 1 | 2, slope?: number): void };
  readonly head: { pos: V3; dir: V3; k: number };
  readonly stats: { drawCalls: number; triangles: number; frameMs: number; fps: number };
  resize(): void;
  render(realDt: number): void;
}
export interface LampDef {
  x: number; y: number; z: number; color: number;
  /** Brightness of the pool on the ground, about 0.5 (small sign) to 2 (street lamp). */ intensity: number;
  /** Reach on the ground in metres. */ radius: number;
  /** Halo size in metres, 0 = none. */ halo?: number;
  mode?: 'steady' | 'flicker' | 'blink' | 'chase'; phase?: number;
  /** Prop index this lamp belongs to; it goes dark when that prop is smashed. */ prop?: number;
}
export interface LightHandle { pos: V3; dir?: V3; intensity: number; radius: number; color: THREE.Color; alive: boolean; kill(): void }

// ------------------------------------------------------------------ physics
export type ColliderRef =
  | { kind: 'world'; surface: SurfaceKind; /** A house wall: 1 + number in WorldBuilder.looks (what it is made of). Without it a wall gets no holes. */ look?: number }
  | { kind: 'vehicle'; vehicle: Vehicle }
  | { kind: 'prop'; index: number }
  | { kind: 'debris'; index: number; instigator: ActorId; until: number }
  | { kind: 'setpiece'; id: string; instigator: ActorId };
export type SurfaceKind = 'asphalt' | 'concrete' | 'dirt' | 'sand' | 'grass' | 'wood' | 'metal' | 'water' | 'wall';
export interface RayHit { dist: number; point: V3; normal: V3; ref: ColliderRef | undefined }
export interface Contact { a: ColliderRef; b: ColliderRef; ca: RAPIER.Collider; cb: RAPIER.Collider; point: V3; normal: V3; speed: number; started: boolean }
/** Collision group bits. Use physics.groups(member, collidesWith). */
export const Layer = { WORLD: 1, VEHICLE: 2, PROP: 4, DEBRIS: 8, SETPIECE: 16, SENSOR: 32, ALL: 0xffff } as const;
/** See src/render/kinds.ts for the vertex format and surface kinds. */
export interface IPhysics {
  readonly R: typeof RAPIER;
  readonly world: RAPIER.World;
  readonly gravity: number;                         // positive, m/s^2
  groups(member: number, filter: number): number;
  tag(c: RAPIER.Collider, ref: ColliderRef): void;
  /** Call just before removing a tagged collider (or its body). */
  untag(c: RAPIER.Collider): void;
  ref(handle: number): ColliderRef | undefined;
  /** Nearest hit or null. The returned object is reused: copy what you keep. */
  ray(o: V3, d: V3, max: number, filter: number, ignore?: RAPIER.RigidBody): RayHit | null;
  /** Called once per new contact pair after each step. normal points from b into a. speed = closing speed before the step. */
  onContact(f: (c: Contact) => void): void;
  /** Push every dynamic body, and tell props/vehicles through the 'explosion' event. */
  explode(pos: V3, radius: number, power: number, instigator: ActorId, more?: BlastMore): void;
  step(dt: number): void;
  readonly stats: { ms: number; bodies: number; colliders: number };
}

// ------------------------------------------------------------------ harm and houses
/** `power` everywhere = metres per second of a car of 1,400 kg: props break at 5 to 20, traffic at 6, racers at 17, set pieces at 9 to 11. */
export interface BlastMore { size?: BlastSize; look?: BlastLook; kind?: HarmKind; /** Its own weapon: no push, no dent, no harm for this car. */ spare?: Vehicle | null; chain?: number; /** Throws cars this way instead of straight out (out of the lane). */ away?: V3; /** A weapon has lit it, however many bangs lie between. */ shot?: boolean }
export interface Bang extends BlastMore { pos: V3; radius: number; power: number; by: ActorId; /** Seconds from now, at the earliest. */ wait?: number; /** Runs in the step of the bang, just before it. */ then?: () => void }
export interface IHarm extends GameSystem {
  /** Now: pushes bodies, breaks props, glass and houses, tells everybody ('explosion'). */ blast(pos: V3, radius: number, power: number, by: ActorId, more?: BlastMore): { cars: number; props: number; houses: number };
  /** Something solid hits one point: car, prop, house or baked wall, whatever stands there. */ hit(pos: V3, dir: V3, power: number, by: ActorId, more?: BlastMore): 'car' | 'prop' | 'house' | 'wall' | 'none';
  /** In its turn: the conductor (world/chain.ts) lets one after the other go off, in a rhythm the eye can follow. */ later(b: Bang): void;
  /** Bangs that still wait. */ readonly waiting: number;
}
export interface HouseInfo { id: number; kind: string; name: string; pos: V3; size: BlastSize; /** 0 whole, 1 wounded, 2 coming down, 3 ruin. */ stage: 0 | 1 | 2 | 3; /** Half of the footprint, along and across its heading. */ hx: number; hz: number; heading: number }
export interface IHouses extends GameSystem {
  readonly list: readonly HouseInfo[];
  /** A car's nose, a blast or a shot meets a house. True when something gave way. */ strike(pos: V3, dir: V3, radius: number, power: number, by: ActorId, how: 'car' | 'blast' | 'shot'): boolean;
  /** Everything stands again. */ restore(): void;
}

// ------------------------------------------------------------------ weapons
export type WeaponId = 'rockets' | 'ball';
export interface WeaponDef { readonly id: WeaponId; name: string; blurb: string; color: number; /** ui/icons.ts */ icon: string; /** Shots on board, and seconds until one more is ready. */ shots: number; reload: number; /** The same in races, for everybody. */ raceShots: number; raceReload: number; /** FIRE held shoots again after so many seconds, 0 = once per press. */ again: number; /** Opens at this level, or by the task (a counter in save.d.tally). */ level: number; task?: { key: string; need: number; text: string } }
/** What an automatic aim has found. */ export interface Mark { pos: V3; v?: Vehicle; house?: number; prop?: number }
/** For the button. */ export interface WeaponLook { id: WeaponId; name: string; color: number; icon: string; shots: number; max: number; /** How full the next shot is, 0..1. */ fill: number; /** Something is marked. */ marked: boolean }
export interface IWeapons extends GameSystem {
  readonly kinds: readonly WeaponDef[]; /** What the player's car carries (save.d.gear), always one that is open. */ readonly gear: string; /** May the player choose it? */ open(id: string): boolean;
  /** null = no launcher here (duel, crash run, menu): FIRE is then only for items. */ look(): WeaponLook | null;
  /** The launcher of this car, player or rival. False when it is empty. An item from the road goes first: powerups.ts decides that. */ fire(v: Vehicle): boolean;
  /** So many more shots at once, all of them without a number. */ reload(v: Vehicle, n?: number): void;
  /** What the next shot would go for. */ readonly target: Mark | null;
}
/** One kind of launcher in the air: rockets.ts, ball.ts. weapons.ts counts the shots, aims and calls these. */
export interface Shooter { readonly id: WeaponId; /** From this car towards the mark, or straight along the road. */ fire(v: Vehicle, at: Mark | null): boolean; /** Once per fixed step, after the physics. */ step(dt: number): void; /** Once per picture. */ draw(dt: number, alpha: number): void; /** Everything out of the air. */ reset(): void }

// ------------------------------------------------------------------ vehicles
export interface SpawnOpts { id?: ActorId; paint?: number; paint2?: number; glow?: number; speed?: number; loose?: boolean }
export interface IVehicles extends GameSystem {
  readonly list: readonly Vehicle[];
  readonly player: Vehicle;
  readonly defs: Record<string, VehicleDef>;
  byId(id: ActorId): Vehicle | undefined;
  spawn(defId: string, kind: Vehicle['kind'], pos: V3, heading: number, opts?: SpawnOpts): Vehicle;
  despawn(v: Vehicle): void;
  /** Swap the player's car (garage). */
  setPlayerCar(defId: string, opts?: SpawnOpts): void;
  /** Put it down somewhere, upright, optionally rolling, with damage fixed. */
  place(v: Vehicle, pos: V3, heading: number, speed: number, repair: boolean): void;
  /** Mark as wrecked: engine off, smoke, credit to `by`. Emits 'wreck'. Safe to call twice. */
  wreck(v: Vehicle, by: ActorId, cause: EventMap['wreck']['cause'], force: number): void;
  /** Dent, loosen and shatter around a world point. force 0..3. */
  damage(v: Vehicle, point: V3, dir: V3, force: number): void;
  repair(v: Vehicle, amount: number): void;
  credit(v: Vehicle, by: ActorId): void;
  /** Impulse in kg m/s at a world point (or the centre). */
  kick(v: Vehicle, impulse: V3, at?: V3): void;
  nearby(pos: V3, r: number, out: Vehicle[]): Vehicle[];
}

// ------------------------------------------------------------------ world
export interface SpawnPoint { pos: V3; heading: number }
export interface IWorld extends GameSystem {
  /** Crash sites, races, collectibles and landmarks of all districts. */ readonly data: DistrictData;
  readonly lanes: Lane[];
  readonly roads: RoadInfo[];
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawn(name: string): SpawnPoint;
  groundY(x: number, z: number): number;
  districtAt(x: number, z: number): DistrictId;
  /** Nearest lane point. Uses a grid, cheap enough for every car every few steps. */
  nearestLane(p: V3, maxDist?: number): { lane: Lane; s: number; dist: number } | null;
  laneAt(lane: Lane, s: number, out: { pos: V3; dir: V3 }): void;
  /** Safe place on a road near p, facing along it (or `heading` if given). */
  resetPoint(p: V3, heading?: number): SpawnPoint;
  signal(group: number, phase: number): 'go' | 'slow' | 'stop';
}

export interface IProps extends GameSystem {
  readonly defs: Record<string, PropDef>;
  /** Used by the world builder. Returns the prop index. */
  add(type: string, pos: V3, heading: number, scale?: number, tint?: number): number;
  /** Break prop i. vel = velocity of whatever hit it. */
  smash(i: number, vel: V3, force: number, by: ActorId): void;
  smashInRadius(pos: V3, r: number, power: number, by: ActorId): number;
  /** Loose physical chunk from the shared pool, drawn with a pack mesh. */
  debris(mesh: string, pos: V3, rot: Q4, vel: V3, spin: V3, by: ActorId, opts?: { tint?: number; life?: number; mass?: number; half?: V3 }): void;
  restore(): void;                               // stand everything up again
  /** Parked cars within r metres that still stand: place, heading, half width, half length. */ parkedNear?(x: number, z: number, r: number, put: (x: number, y: number, z: number, heading: number, hx: number, hz: number) => void): void;
  readonly standing: number; readonly smashed: number;
}

export interface ISetPieces extends GameSystem {
  readonly list: readonly SetPieceInfo[];
  /** The one the player could fire right now, if any. */
  readonly armed: SetPieceInfo | null;
  /** toward = where the chaos is wanted, if the piece can choose. */ fire(id: string, by: ActorId, toward?: V3): boolean;
  restore(): void;
}

// ------------------------------------------------------------------ drivers
export interface ITraffic extends GameSystem {
  density: number;                               // 0..1.5
  setEnabled(on: boolean): void;
  /** Frighten drivers nearby: they swerve, brake, honk. */
  panic(pos: V3, radius: number): void;
  readonly count: number;
  /** Sends a pod after a vehicle for a while. False if it cannot. */ hunt(v: Vehicle, victim: Vehicle, seconds: number): boolean;
}
export interface RivalInfo { id: ActorId; key: string; name: string; tag: string; color: number; vehicle: Vehicle; place: number; lap: number; progress: number; grudge: number; finished: boolean }
export interface IRivals extends GameSystem {
  readonly list: readonly RivalInfo[];
  spawnGrid(keys: string[], grid: SpawnPoint[]): void;
  clear(): void;
}

// ------------------------------------------------------------------ rules
export interface ChainView { active: boolean; pot: number; mult: number; timer: number; timerMax: number; actions: number; last: string; atRisk: boolean; /** 0 safe .. 1 about to be lost. */ risk: number; /** Banking right now pays 25% extra. */ readonly late: boolean }
export interface IScore extends GameSystem {
  readonly total: number;                        // banked this run
  readonly chain: ChainView;
  readonly mayhem: number;                       // 0..3, whole cells = floor
  readonly streak: { count: number; timer: number };
  /** Add an action to the chain. points before multiplier. */
  action(kind: ActionKind, label: string, points: number, opts?: { pos?: V3; mult?: number }): void;
  bank(auto?: boolean): void;
  spendMayhem(cells: number): boolean;
  addMayhem(x: number): void;
}
export interface PowerupInfo { id: string; name: string; icon: string; color: number; seconds: number; counter: string }
export interface IPowerups extends GameSystem {
  readonly defs: Record<string, PowerupInfo>;
  held(v: Vehicle): PowerupInfo | null;
  active(v: Vehicle): { info: PowerupInfo; left: number } | null;
  give(v: Vehicle, id?: string): void;
  use(v: Vehicle): boolean;
}
export interface TaskView { id: string; title: string; hint: string; progress: number; goal: number; timeLeft: number; target?: V3; /** What the sign calls that place, when it is not the job itself: away from the tow trucks. */ way?: string }
export interface ITasks extends GameSystem { readonly current: TaskView | null; offer(id?: string): void; cancel(): void; enabled: boolean; readonly collect?: unknown;
  /** Free roam: a side job on offer, eight seconds long. It starts only with accept(). Shown through `modes.offer` (kind 'job'). */ readonly proposal?: { id: string; title: string; line: string; reward: string; left: number } | null; accept?(): boolean }
export interface Standing { id: ActorId; name: string; color: number; place: number; score: number; you: boolean; out: boolean; gap?: number; /** Races: checkpoints taken so far, for "2 OF 6" (`race.total` = 6). */ visited?: number }
export interface ModeView {
  mode: ModeId; title: string; phase: 'intro' | 'countdown' | 'play' | 'outro' | 'results';
  countdown: number; timeLeft: number | null; timeUsed: number;
  lap: number; laps: number; place: number; racers: number;
  standings: Standing[]; objective: string; next?: V3; route?: V3[]; /** The way for the map in the corner, always there when there is a goal (the arrows on the road are `route`). line = points along the streets, x and z in turn, from the car's last place over the next goal to the one after it; next = index of the point that is the next goal; key changes when the line does. */ path?: { key: number; line: Float32Array; next: number };
  /** Metres to `next` in a straight line: the number under its name. */ left?: number; /** What `next` is called, when the player did not choose it (a job). */ nextName?: string;
  /** Where the big arrow points: along the next street you can really drive, not through a building. Falls back to `next`. */ aim?: V3;
  /** The next corner (more than about 35 degrees) on the way there, also when it comes right after the checkpoint: metres until a normal car turns in (about the stop line of the crossing), counting down every frame and 0 in the corner itself, and its angle in radians, + = left. A corner driven past is replaced by the next one of the new way within half a second. null = none within 250 m. x, z = where the two streets cross, `to` = heading of the new one, `half` = half its width. */ turn?: { dist: number; angle: number; x?: number; z?: number; to?: number; half?: number; /** The speed it can be driven at, m/s. Bends in the road count as soon as they need less than 60 % of the speed now. */ vc?: number } | null;
  /** The corner after that one, metres counted from the car as well. */ turn2?: { dist: number; angle: number } | null;
  /** TURN ROUND: the way has begun by turning round for a second, and the car is not in a corner. The only reason to show it. `aim` is behind the car then. */ around?: boolean;
  /** The planned way right here: its heading a moment ahead (never beyond the next corner), metres the car is to the right of its middle, and half its width. Null = off it. For the steering help (vehicle/vehicles.ts). */ road?: { h: number; side: number; half: number } | null;
  /** Off course: no orders, only a needle straight to `next` (= `aim`), and `around` when that lies behind the car. See src/modes/steady.ts. */ compass?: boolean; /** The needle does not point at `next` but back to the road that leads there, because `next` is not in sight. `left` = metres to that road. */ via?: boolean;
  /** Races: off the roads (at once), or driving the wrong way for 2 seconds. Offer the way back (RESET). */ lost?: boolean;
  /** A checkpoint was driven past just now: seconds since, and the metres back to it. Null again after 2.5 s. */ missed?: { t: number; left: number } | null;
  /** Any-order races: the sign has just changed to another place, because the old one was passed or lies behind. For 1.5 seconds. */ newTarget?: { name: string; t: number } | null;
  /** The start: revved and let go before GO. Until GO, then false. */ tooEarly?: boolean;
  /** What to do on the start line, for beginners: only set during the countdown. */ startHint?: string;
  /** The same corner while the big arrow points round it: from 100 m or 2.5 s before it until the car is through. For THEN LEFT (angle > 0) / THEN RIGHT. */ then?: { dist: number; angle: number } | null;
  /** Open-city races (docs/RACE-AND-CRASH-v0.2.md section 1). */ race?: RaceView | null;
  /** Crash Mode (section 2). */ crash?: CrashView | null;
}
export interface CheckpointView { n: number; name?: string; pos: V3; state: 'next' | 'after' | 'todo' | 'done' | 'finish' }
export interface RaceView {
  type: 'circuit' | 'sprint' | 'scramble' | 'duel'; checkpoints: CheckpointView[]; left: number;
  /** Nitro shots: whole ones ready, how full the next one is, and how much of the burning one is left (0 = none burning). */ shots: number; shotsMax: number; shotFill: number; burning: number;
  /** Checkpoints taken and in all, for "3 OF 8". */ done?: number; total?: number;
  /** Slipstream: 0..1 charging, then seconds the free turbo stays ready. */ slip: number; slipReady: number;
  /** Burnout start, 0..1, only during the countdown. */ rev: number;
  /** Pursuit heat 0..3 and how close you are to losing them 0..1. */ heat: number; escape: number;
  /** Driving away from the next checkpoint for more than about 1.5 s: big TURN AROUND, red arrow. */ wrongWay?: boolean;
  /** The winner is in: seconds left to finish. Shown as FINISH IN 0:29, never instead of the race clock. null = not running. */ finishIn?: number | null;
  /** Area the race map should show. */ bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}
export interface CrashView {
  phase: 'cruise' | 'arrive' | 'guide' | 'launch' | 'crash' | 'bill' | 'done'; site?: { id: string; name: string; blurb: string };
  /** All sites for the map and the suggestion arrow. */ sites: { id: string; name: string; pos: V3; medal: 0 | 1 | 2 | 3; open: boolean }[]; suggest?: string;
  /** Fly-through labels to pin on the world right now. */ labels: { text: string; note?: string; pos: V3; kind: string }[]; caption: string;
  plan: { text: string; done: boolean; bonus: number; now: boolean; /** Dollars for a target that went up without the player: no tick. Only once their part is over. */ lucky?: number; /** The fire burns round its target: it goes with the last blast. */ hot?: boolean; /** Open, but nobody can do it any more: a ramp that was missed. */ gone?: boolean; /** ... because there is no time left to get there. */ far?: boolean }[];
  bill: number; /** Cars in the pile-up so far, and the most there ever were at this site before this run. */ cars?: number; most?: number; medals: [number, number, number]; medal: 0 | 1 | 2 | 3; best: number; /** The medal won here before, as on the map and in the list. */ won?: 0 | 1 | 2 | 3;
  detonator: { have: number; need: number; ready: boolean; blasts: number }; mult: number; quiet: number;
  /** What a loaded BOOM is for right now, undefined = not loaded. keep: for a step that comes after this one; steer: get to the target of the step first; now: it does the step from here; free: anywhere. Whoever talks about the button follows this. */ boom?: 'keep' | 'steer' | 'now' | 'free';
  /** Nothing much happens any more: FINISH asks to be pressed. */ over?: boolean; /** Show FINISH, the one button that ends a crash. It sends 'confirm'; the rest of the show then runs by fast and is counted in full. 'detonate' never ends anything. */ finish?: boolean; /** ... and now it does. */ fast?: boolean;
  /** Phases 'launch' and 'crash': this run is lost (stopped short, off the road, nothing left to hit). A big TRY AGAIN, which sends 'reset': back at the start at once. */ again?: boolean; /** The last blast has gone off and the player's part is over: nothing but the picture and the sum. */ last?: boolean;
  /** What the current step of the plan is about, in phases 'launch' and 'crash': stay on it, at the screen edge when it is out of view. */ mark?: { name: string; price: string; pos: V3; /** The fire is there: the share of the time that is left, 1 to 0. */ left?: number; /** Out of view: at which edge the arrow waits, -1 = left. Held that way the stick brings the wreck there. */ side?: -1 | 1 } | null;
  /** One thing to try next time and what it is worth, in phase 'done'. At most 60 letters. */ tip?: string;
  /** What this crash has earned, in scrap and on the way to the next level (booked already when phase 'bill' begins). */ paid?: { scrap: number; fame: number };
  /** What it has brought besides, from phase 'done' on: LEVEL n, NEW EVENT, NEW STAMP ... as in RunResult.unlocked. The bill shows it as cards: toasts are not seen in a crash. */ brought?: readonly string[];
  /** Till receipt, filled in phase 'bill'. */ lines: { text: string; amount: number }[];
}
/** Where the player chose to go (tapped on the map or in a list). Guided there by arrow and route line until arrival or cancel. */
export interface Goal { kind: 'site' | 'race' | 'place' | 'find' | 'rival' | 'point'; id: string; name: string; pos: V3; /** What to do there and what it pays, in place of "Drive to ...". While it stands nothing else is offered (modes/firstfind.ts). */ order?: string; /** A find: what to do and what it pays, worked out by modes/roam.ts. Such a goal ends when the thing is done, not when the car is near. */ task?: string; /** Chosen by hand on the map: nothing puts itself in its place. */ picked?: true }
export interface IModes extends GameSystem {
  readonly view: ModeView;
  /** The player's own goal in the open city. It survives crash runs, duels, resets and a trip through the pause menu. */
  readonly goal?: Goal | null; setGoal?(g: Goal | null): void;
  /** After an event or crash: back to the same free roam, with its score and place kept. */ driveOn?(): void;
  /** Results of a race: the id for a NEXT RACE button. The next race in ladder order that is open and not won yet, else simply the one after this. */ readonly nextRace?: string;
  start(mode: ModeId, eventId?: string): void;
  stop(): void;
  readonly result: RunResult | null;
}
export interface RunResult { mode: ModeId; title: string; place: number; score: number; bestChain: number; wrecks: number; smashes: number; scrap: number; notoriety: number; stars: number; records: string[]; unlocked: string[]; headline: string;
  /** Races: they switched the lights off before the player was home. Then `place` is no place. */ dnf?: true;
  /** Races: what cost the most, with a number, at most 60 letters. Shown under "What cost you". */ tip?: string; /** Duels: what this win has brought. Shown under "You won". */ note?: string;
  /** Free roam, left with QUIT: this is the summary of the whole drive. `found` = places and hidden things found in it, `level` = the level at its end. */ left?: true; found?: number; level?: number;
  /** Races: seconds this time (missing when not home), the best before this run, and whether it was beaten. */ time?: number; bestTime?: number; newBest?: boolean }

// ------------------------------------------------------------------ mood
export interface ISky extends GameSystem {
  readonly w: WeatherState;
  setHour(h: number): void;
  /** Drift toward a preset over `seconds`. */
  setWeather(p: 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'fog' | 'storm', seconds?: number): void;
  readonly preset: string;
  /** Game hours per real minute. 0 freezes the clock. */ clockSpeed: number;
  autoWeather: boolean;
  readonly sunDir: V3;
  readonly night: number;                         // 0 day .. 1 night
}
export interface IFxSystem extends GameSystem, IFx { /** Slow motion. game.ts multiplies time by `scale`. */ readonly warp: { scale: number } }
export interface EngineState { rpm: number; load: number; gear: number; speed: number; boost: number; skid: number; scrape: number; air: boolean; wet: number }
export interface IAudio extends GameSystem {
  unlock(): void;                                 // call from a tap
  play(name: string, opts?: { pos?: V3; vol?: number; rate?: number }): void;
  setMusic(track: 'menu' | 'race' | 'roam' | 'arena' | 'none'): void;
  setMusicEnergy(e: number): void;                // 0 calm .. 1 mayhem
  /** The player's car, every frame. null = silent. rpm and load are 0..1. */
  setEngine(s: EngineState | null, voice?: string): void;
  /** Other cars near the camera, every frame. The module keeps a few voices. */
  setOthers(list: { id: ActorId; pos: V3; vel: V3; rpm: number; load: number; big: boolean }[]): void;
  setListener(pos: V3, fwd: V3, vel: V3): void;
  setTimeScale(s: number): void;                  // slow motion lowers pitch
  duck(amount: number, seconds: number): void;
  readonly ready: boolean;
}
export interface IHaptics { pulse(strength: number, ms: number): void }
export interface ICameraRig extends GameSystem {
  mode: 'chase' | 'far' | 'hood' | 'wreck' | 'garage' | 'orbit' | 'menu' | 'free';
  addShake(x: number): void;
  kick(dir: V3): void;
  cut(): void;                                    // jump to target without smoothing
  look: { yaw: number; pitch: number; dist: number };
  focus: V3 | null;                               // glance at a set piece
}

// ------------------------------------------------------------------ interface
export type ScreenId = 'photo' | 'club' | 'crashsites' | 'title' | 'menu' | 'garage' | 'events' | 'settings' | 'pause' | 'results' | 'hud' | 'map' | 'none';
export interface IUi extends GameSystem {
  show(s: ScreenId): void;
  readonly screen: ScreenId;
  /** Big centre call-out, e.g. "DOUBLE WRECK". */
  callout(text: string, sub?: string, tone?: 'good' | 'bad' | 'hot' | 'cool' | 'gold'): void;
  /** Small score tag that flies from a world position to the pot. */
  tag(text: string, pos?: V3): void;
  hint(text: string | null, key?: string): void;
}
