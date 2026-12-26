/**
 * TOTAL LOSS CLUB shared contracts.
 * Systems talk to each other only through these types, the event bus and the Game context.
 * Units: metres, seconds, kilograms, radians. +Y up. A vehicle's local forward is -Z, right is +X.
 */
import type RAPIER from '@dimforge/rapier3d-compat';

// ---------------------------------------------------------------- basics
export interface V3 { x: number; y: number; z: number }
export interface Q4 { x: number; y: number; z: number; w: number }

/** 0 = nobody (the world itself). 1 = the player. Rivals 2..9. Everything else 100+. */
export type ActorId = number;
export const NOBODY: ActorId = 0;
export const PLAYER: ActorId = 1;

export type DistrictId = 'glasshouse' | 'rustwater' | 'redrock' | 'candy';
export type ModeId = 'race' | 'arena' | 'pileup' | 'roam';

/** Every system implements this. The Game calls the hooks in registration order. */
export interface GameSystem {
  readonly id: string;
  /** Before the physics step, at a fixed 60 Hz of game time (so slow motion slows it). */
  fixedUpdate?(dt: number): void;
  /** After the physics step, when poses and contacts are fresh. */
  postPhysics?(dt: number): void;
  /** Once per drawn frame. dt is game time, realDt ignores slow motion and pause. */
  update?(dt: number, realDt: number, alpha: number): void;
  /** A new run starts: forget everything temporary. Must be fast (under 100 ms in total). */
  reset?(): void;
}

// ---------------------------------------------------------------- driving
export interface DriveInput {
  steer: number;      // -1 left .. +1 right
  throttle: number;   // 0..1
  brake: number;      // 0..1 (also reverse when stopped)
  drift: boolean;     // handbrake / drift button
  boost: boolean;
  pitch: number;      // -1 nose down .. +1 nose up (air only)
}

export type PartName =
  | 'shell' | 'bumperF' | 'bumperR' | 'hood' | 'trunk' | 'doorL' | 'doorR'
  | 'mirrorL' | 'mirrorR' | 'spoiler' | 'wheelFL' | 'wheelFR' | 'wheelRL' | 'wheelRR'
  | 'glassF' | 'glassR' | 'glassL' | 'glassRt' | 'lights' | 'extra';

export const enum PartState { Solid = 0, Loose = 1, Gone = 2 }

export interface HandlingDef {
  mass: number;
  topSpeed: number;        // m/s without boost
  boostSpeed: number;      // m/s with boost
  accel: number;           // m/s^2 from standstill
  boostAccel: number;
  brake: number;           // m/s^2
  grip: number;            // max sideways m/s^2 before sliding
  driftGrip: number;       // same, while drifting
  steerRate: number;       // max yaw rad/s at low speed
  steerHigh: number;       // max yaw rad/s near top speed
  airControl: number;      // rad/s^2
  suspStiff: number; suspDamp: number; suspRest: number; // spring per unit mass
  comY: number;            // centre of mass height offset from body origin
  armour: number;          // 1 = normal; higher takes less damage
  shunt: number;           // 1 = normal; higher loses less speed when ramming
}

export interface VehicleDef {
  id: string;
  name: string;
  model: string;           // key in the car asset pack
  role: 'hero' | 'traffic' | 'heavy';
  half: V3;                // collider half size
  wheelbase: number; track: number; wheelRadius: number;
  value: number;           // base points for wrecking it
  handling: HandlingDef;
  blurb?: string;
  stats?: { speed: number; accel: number; grip: number; weight: number };
  /** The one rule only this vehicle has (src/vehicle/talents.ts), and the kind of event it is made for, in words. */
  talent?: { id: string; name: string; text: string }; best?: string;
}

/** One dent in vehicle space. The view bends that car's mesh; the sim only records it. */
export interface Dent { x: number; y: number; z: number; dx: number; dy: number; dz: number; r: number; depth: number }
/** Everything the drawing code needs besides the pose. Written by the sim. */
export interface VehicleRig {
  spin: Float32Array;      // wheel roll angle FL FR RL RR
  steer: number;           // front wheel angle, radians
  susp: Float32Array;      // wheel offset from rest, + = pushed up, metres
  /** Per part 0..19: hinge opening angle in radians (loose parts flap). */
  hinge: Float32Array;
  dents: Dent[];           // ring of the newest dents
  dentCount: number;       // total so far; the view applies the ones it has not seen
  scratch: number;         // 0..1 overall wear
  /** 0 = its normal height, up to 1 = driven over by a monster truck. */ flat?: number;
  glass: number;           // 0..1 how much glass is gone
  brakeLight: boolean; reverse: boolean; indicator: -1 | 0 | 1 | 2; // 2 = hazards
  repaired: number;        // counter: when it changes the view restores the mesh
  whole: number;           // dentCount when it was last made whole: every dent before this one is history
}

export interface Vehicle {
  readonly rig: VehicleRig;
  paint: number; paint2: number; glow: number; // colours as 0xrrggbb, glow 0 = no underglow
  readonly id: ActorId;
  readonly kind: 'player' | 'rival' | 'traffic';
  readonly def: VehicleDef;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  input: DriveInput;
  // pose, refreshed after every physics step
  pos: V3; rot: Q4; vel: V3; ang: V3;
  prevPos: V3; prevRot: Q4;
  /** Velocity just before the last physics step. Use it for impact maths. */
  preVel: V3;
  fwd: V3; right: V3; up: V3;
  speed: number;           // length of vel
  fwdSpeed: number; latSpeed: number;
  grounded: number;        // wheels touching, 0..4
  airTime: number;
  drifting: boolean; driftAngle: number; driftTime: number;
  boosting: boolean; boost: number; boostMax: number;
  wetGrip: number;         // 1 dry .. 0.6 soaked
  health: number;          // 1..0
  wrecked: boolean; wreckTime: number;
  /** Lane-following traffic is 'live'; after a real hit it is 'loose' and purely physical. */
  loose: boolean;
  /** Who set this in motion most recently, for chain-reaction credit. */
  instigator: ActorId; instigatorUntil: number;
  /** Mass multiplier, size multiplier and one-way toughness from power-ups. */
  mods: { mass: number; scale: number; ram: number; bounce: number; gravity: number };
  parts: Uint8Array;       // PartState by part index
  heavy: boolean;
  /** Seconds since last strong hit (AI and camera use it). */
  sinceHit: number;
  /** Seconds of reduced tyre control after a hit. */
  stun: number;
}

// ---------------------------------------------------------------- events
export type ActionKind =
  | 'smash' | 'wreck' | 'nearmiss' | 'drift' | 'air' | 'draft' | 'oncoming' | 'shunt'
  | 'setpiece' | 'heavy' | 'chainreaction' | 'payback' | 'billboard' | 'gate' | 'jump'
  | 'powerup' | 'task' | 'grind' | 'spin' | 'weapon' | 'demolition';

/** Four sizes of a blast (fx/bursts.ts): pop, bang, blast, inferno. Radius up to 5, 9, 15 and beyond. */ export type BlastSize = 'S' | 'M' | 'L' | 'XL';
/** What it looks like. 'none' = somebody else draws it. */ export type BlastLook = 'fire' | 'firework' | 'arc' | 'none';
/** Who made it, for points, replay and what others do about it. */ export type HarmKind = 'prop' | 'car' | 'tanker' | 'setpiece' | 'house' | 'rocket' | 'ball' | 'finale' | 'item' | 'crash';

export interface ImpactEvent {
  a: Vehicle; b: Vehicle | null;     // b null = world or debris
  point: V3; normal: V3;             // normal points from b into a
  speed: number;                     // closing speed along the normal, m/s
  force: number;                     // 0..3 scoring force
  instigator: ActorId;
}
export interface SmashEvent {
  type: string; value: number; force: number; pos: V3; vel: V3;
  material: PropMaterial; big: boolean; instigator: ActorId;
}
export interface WreckEvent {
  victim: Vehicle; by: ActorId; cause: 'ram' | 'wall' | 'pileup' | 'setpiece' | 'powerup' | 'payback' | 'fall' | 'weapon' | 'blast';
  force: number; pos: V3;
}
export interface EventMap {
  impact: ImpactEvent;
  scrape: { v: Vehicle; point: V3; speed: number };
  smash: SmashEvent;
  wreck: WreckEvent;
  partLoose: { v: Vehicle; part: number };
  partGone: { v: Vehicle; part: number; pos: V3; vel: V3 };
  glass: { pos: V3; vel: V3; amount: number };
  explosion: { pos: V3; radius: number; power: number; instigator: ActorId; /** By radius when missing. */ size?: BlastSize; look?: BlastLook; kind?: HarmKind; /** Number in a chain, from 1. */ chain?: number; /** Its own weapon: this car feels nothing. */ spare?: ActorId };
  /** A weapon was fired. */ shot: { v: Vehicle; id: string; pos: V3; dir: V3 };
  /** The third bang of a chain and every one after it. */ chainBang: { n: number; pos: V3; by: ActorId };
  /** A wall of a house gave way; `left` = carriers that still stand, 0..1. */ houseHit: { id: number; kind: string; name: string; pos: V3; by: ActorId; left: number };
  /** It comes down. size S, M, L; XL = a petrol station. */ houseDown: { id: number; kind: string; name: string; size: BlastSize; pos: V3; power: number; by: ActorId };
  nearMiss: { v: Vehicle; other: Vehicle; gap: number; oncoming: boolean };
  driftEnd: { v: Vehicle; time: number; angle: number }; /** DRIFT at the right moment before a corner: seconds won over the steering help alone. */ perfectDrift: { v: Vehicle; won: number };
  jumpStart: { v: Vehicle };
  land: { v: Vehicle; airTime: number; height: number; impact: number; spin: number; clean: boolean };
  boostStart: { v: Vehicle }; boostEnd: { v: Vehicle };
  setPieceArmed: { id: string; name: string } | null;
  setPieceFired: { id: string; name: string; by: ActorId; pos: V3; routeBreaker: boolean };
  setPieceLanded: { id: string; pos: V3; power: number; by: ActorId };
  chainAction: { kind: ActionKind; label: string; points: number; mult: number; pot: number; fresh: boolean };
  chainBank: { total: number; pot: number; mult: number; auto: boolean; /** Banked by hand in the last moments of the clock: 25% on top, already in `total`. */ nice?: boolean };
  chainLost: { pot: number; mult: number; /** Points that were banked all the same: a wreck costs the multiplier, not the points. */ kept: number };
  chainSaved: { pot: number; mult: number };
  /** TOTAL LOSS in Midnight Rush: the player's own wreck has paid out. Already in the score, never multiplied. */ insured: { sum: number; word: string; cars: number; speed: number };
  streak: { count: number; label: string };
  mayhem: { cells: number };
  powerupGet: { v: Vehicle; id: string }; powerupUse: { v: Vehicle; id: string }; powerupEnd: { v: Vehicle; id: string };
  playerWrecked: { by: ActorId }; playerReset: { instant: boolean };
  taskStart: { id: string; title: string; hint: string; time: number };
  taskEnd: { id: string; title: string; won: boolean; reward: number; /** The player just drove off: nobody lost anything. */ quiet?: boolean };
  record: { road: string; kind: 'time' | 'damage'; value: number; old: number };
  raceLap: { v: Vehicle; lap: number }; raceFinish: { v: Vehicle; place: number };
  /** The start of a race or arena was judged. */ raceStart: { how: 'none' | 'perfect' | 'good' | 'early' };
  /** A crash was booked, medal and all. */ crashBill: { site: string; medal: number; bill: number };
  runStart: { mode: ModeId }; runEnd: { mode: ModeId };
  district: { id: DistrictId; name: string };
  toast: { text: string; sub?: string; tone?: 'good' | 'bad' | 'info' };
  thunder: { pos: V3; dist: number };
  honk: { v: Vehicle };
}

// ---------------------------------------------------------------- world
export type PropMaterial = 'wood' | 'metal' | 'glass' | 'plastic' | 'concrete' | 'fabric' | 'plant' | 'water' | 'cardboard';

export interface PropDef {
  id: string;
  mesh: string;                // key in the props asset pack
  pieces: string[];            // piece meshes used once it breaks (empty = the whole thing flies)
  half: V3;                    // collider half size
  mass: number;                // how much speed it steals
  /** Closing speed in m/s for a 1400 kg car above which it breaks. */
  breakSpeed: number;
  value: number;               // points
  boost: number;               // boost gift 0..1
  material: PropMaterial;
  effect?: 'hydrant' | 'explode' | 'papers' | 'fruit' | 'sparks' | 'leaves' | 'confetti';
  cullDist?: number;
  windTopple?: number;         // storm strength 0..1 that knocks it over
}

export interface Lane {
  id: number; road: string;
  pts: V3[];                   // centre line, in driving direction
  len: number; cum: number[];
  speed: number;               // m/s limit
  next: number[];              // lane ids reachable at the end
  left: number; right: number; // neighbour lanes going the same way, or -1
  signal: number;              // traffic light group at its end, or -1
  signalPhase: number;
}
export interface RoadInfo { id: string; name: string; district: DistrictId; length: number; start: V3; end: V3 }

export interface SetPieceInfo {
  id: string; name: string; pos: V3; radius: number;
  cost: 1 | 3; armed: boolean; fired: boolean; routeBreaker: boolean;
}

// ---------------------------------------------------------------- services used by everybody
export type FxKind =
  | 'sparks' | 'dust' | 'smoke' | 'fire' | 'glass' | 'splinters' | 'chunks' | 'leaves' | 'papers'
  | 'confetti' | 'water' | 'firework' | 'arc' | 'gasjet' | 'explosion' | 'shockwave' | 'skidsmoke' | 'boostflame' | 'splash' | 'fruit' | 'metal';

export interface IFx {
  burst(kind: FxKind, pos: V3, opts?: { dir?: V3; vel?: V3; power?: number; color?: number; count?: number; size?: number }): void;
  shake(amount: number, at?: V3): void;
  /** Slow the game to `scale` for `seconds` of real time. Ignored when the player turned slow motion off. */
  slowmo(scale: number, seconds: number, ease?: number): void;
  /** Fast forward: the game runs `scale` times as fast for `seconds` of real time. */
  rush?(scale: number, seconds: number): void;
  impactFrame(strength: number): void;
}
export interface PlayOpts { pos?: V3; vol?: number; rate?: number; bus?: 'sfx' | 'ui' | 'music' }
export interface IAudio {
  play(name: string, opts?: PlayOpts): void;
  setMusicEnergy(e: number): void;      // 0 calm .. 1 mayhem
  unlock(): void;
}
export interface IHaptics { pulse(strength: number, ms: number): void }

export interface WeatherState {
  hour: number;          // 0..24
  cloud: number; rain: number; fog: number; storm: number; wet: number; wind: number; // all 0..1
}

export interface Settings {
  steering: 'thumb' | 'tilt' | 'buttons';
  tiltSense: number; steerSense: number;
  /** Automatic driving, off by default: the car gives gas, brakes and takes the corners the thumb points at, as in v0.3. */ autoDrive: boolean; leftHanded: boolean;
  /** The small map in the corner: turns with the car like a GPS, or north stays up. */ cornerMap: 'turns' | 'north';
  /** Rivals use rockets too. */ rivalsShoot: boolean;
  /** Grips harder in town corners, catches drifts and straightens the car along the road. */ steerHelp: boolean;
  /** Strength of lamp and neon glow, 0..1, 0.5 = as designed. */ glow: number;
  /** Time of day in free roam. 'cycle' = day and night in turn, equally long. */ roamLight: 'cycle' | 'day' | 'sunset' | 'night';
  /** Arrows on the road that suggest a route: 'auto' = first three races. */ routeHelp: 'auto' | 'on' | 'off';
  shake: number; slowmo: boolean; flashes: boolean; motionBlur: boolean;
  /** Night brightness: own headlights, reflectors, light on road and land. 0..1, 0.5 = as designed (nightLight in settings.ts). */ night: number;
  music: number; sfx: number; haptics: boolean;
  colour: 'normal' | 'redgreen' | 'blueyellow' | 'highcontrast';
  quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra';
  fps: boolean; units: 'kmh' | 'mph';
  /** In a page that stays upright the game lies on its side: where the top of the phone points (ui/stage.ts). */ hold: 'left' | 'right';
}
