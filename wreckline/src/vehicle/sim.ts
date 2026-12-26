/**
 * The driving model. One rigid body per car; four rays hold it up; the tyres are controlled velocity changes on the
 * ground plane, worked out here and written to Rapier once per step. Rapier owns every collision: after a hit `stun`
 * switches the tyres off and they blend back in over the last 0.4 s, so hits really throw cars about.
 *
 * All forces below are per kilogram (accelerations), so mass only matters in collisions.
 * Signs: steer +1 = right. Yaw about up is + to the LEFT (three.js), driftAngle is + when sliding through a RIGHT turn.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import type { ActorId, DriveInput, HandlingDef, Q4, V3, Vehicle, VehicleDef, VehicleRig } from '../core/types';
import { Layer, type IEvents, type IPhysics, type IRng, type ITime, type SurfaceKind } from '../core/contracts';
import { approach, clamp, clamp01, copy, lerp, rotate, smooth, wrapPi } from '../core/math';
import { apexOf, cornerSpeed, HAND, lean, noCorner, PERFECT, rolls, slows, type Corner } from './corner';
import { GEOM, type Geom } from './defs';
import { FEEL, sheetOf, type Feel } from './feel';
import { FLAT, has, HOT, OVER } from './talents';
import { PART, PART_COUNT, makeRig, partsOf } from './damage';

export interface SimEnv { physics: IPhysics; events: IEvents; rng: IRng; time: ITime; /** The profile of the mode being played (feel.ts). */ feel: Feel }

export const GRAVITY = 19;
const v3 = (): V3 => ({ x: 0, y: 0, z: 0 });
export const noInput = (): DriveInput => ({ steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 });

/** Air presses the car down: up to a fifth more grip at motorway speed (k times that), so the long bends of the ring can be held with the boost burning. */
export const downforce = (sp: number, k = 1): number => 1 + 0.2 * k * clamp01((sp - 50) / 35);
/** Tyre grip by surface, and how much it drags. */
const SURF: Record<SurfaceKind, [number, number]> = {
  asphalt: [1, 0], concrete: [1, 0], dirt: [0.8, 0.6], sand: [0.68, 2.2], grass: [0.7, 1.4], wood: [0.95, 0], metal: [0.86, 0], water: [0.5, 9], wall: [0.9, 0],
};

/** The full state of one car. Everything after "sim only" is private to src/vehicle. */
export class Car implements Vehicle {
  readonly rig: VehicleRig = makeRig();
  paint = 0xa8200f; paint2 = 0xd9d5cb; glow = 0;
  id: ActorId = 0; kind: Vehicle['kind'] = 'traffic'; def!: VehicleDef;
  body!: RAPIER.RigidBody; collider!: RAPIER.Collider;
  input: DriveInput = noInput();
  pos = v3(); rot: Q4 = { x: 0, y: 0, z: 0, w: 1 }; vel = v3(); ang = v3();
  prevPos = v3(); prevRot: Q4 = { x: 0, y: 0, z: 0, w: 1 }; preVel = v3(); preAng = v3();
  fwd: V3 = { x: 0, y: 0, z: -1 }; right: V3 = { x: 1, y: 0, z: 0 }; up: V3 = { x: 0, y: 1, z: 0 };
  speed = 0; fwdSpeed = 0; latSpeed = 0; grounded = 0; airTime = 0;
  drifting = false; driftAngle = 0; driftTime = 0;
  boosting = false; boost = 0; boostMax = 1; wetGrip = 1;
  health = 1; wrecked = false; wreckTime = 0; loose = false;
  instigator: ActorId = 0; instigatorUntil = 0;
  mods = { mass: 1, scale: 1, ram: 1, bounce: 1, gravity: 1 };
  parts = new Uint8Array(PART_COUNT); heavy = false; sinceHit = 99; stun = 0; /** Just put back on the road (modes/respawn.ts): dents yes, a wreck no. */ safe = false;

  // ---- sim only
  /** The data sheet as defs.ts has it. `def` and `h` are that sheet under the profile `feel`. */ stock!: VehicleDef; feel: Feel = FEEL.plain; h!: HandlingDef; geom!: Geom; partMask = 0;
  /** Garage upgrades, 1 = stock. */ up_engine = 1; up_armour = 1; up_nitro = 1;
  /** 0..1 slipstream behind another car: adds a little speed. */ draft = 0;
  /** Races: the bar is cut into shots. A press fires one, nothing stops it. Outside races boost burns while the button is held. */ shotMode = false;
  /** Seconds left of the burning shot, and how long it was. */ shotT = 0; shotLen = 1; boostHeld = false;
  /** Slipstream turbo (only with shots): 0..1 charging, then seconds the free burst stays ready. */ slip = 0; slipReady = 0; /** Shots fired and free bursts used in this run. */ shotsFired = 0; slipsUsed = 0;
  invI = v3();                       // inverse inertia per kg about right, up, fwd
  /** 0 = whole, 1 = flattened by a monster truck. */ flat = 0; flatNow = 0; /** Seconds of nitro that cost nothing (HOT START). */ freeShot = 0;
  /** What this car's talent has done, for its goals: cars flattened, sent over the nose, items taken off rivals, dropped items picked up. */ readonly did = { flat: 0, nose: 0, loot: 0, treat: 0 }; /** Seconds in which the inner edges of its tyres look for a car to stand on (UPSTAIRS). */ ride = 0;
  scaleNow = 0; scaleSeen = 1; massNow = 0; bounceNow = 1; gravNow = 1; fricNow = -1; ccdNow = false;
  mountY = 1; droop = 0.127; travel = 0.34;
  plane = new Float32Array(16); surf = new Array<SurfaceKind>(4).fill('asphalt'); hit = new Uint8Array(4); comp = new Float32Array(4);
  gn: V3 = { x: 0, y: 1, z: 0 }; surfGrip = 1; surfDrag = 0;
  clock = 0; steerS = 0; /** Below the ground, and the mode has not put it back yet (modes/respawn.ts). */ fallen = false; pivotT = 0; /** HANDS ON, 0 or 1: the driver has the pedals and takes the corners. Nothing here brakes, gives gas or turns in for him ("Automatic driving" off). Set by vehicles.ts for the player. */ hand = 0; /** Seconds left of the stop between braking and reverse. */ halt = 0; /** Steering help 0 or 1, and the heading of the road here (NaN = none). Set by vehicles.ts for the player. */ help = 0; roadH = NaN; easeT = 0; /** The sign asks for a turn, the thumb points there, and the corner is too far away to be found: on along this road, 0 or 1. */ holdOn = 0; /** How far the car leans to that side while it waits, radians: a lane over, never off the road. */ leanIn = 0.05; /** See corner.ts. */ readonly corner: Corner = noCorner(); /** Turning round for the arrow: the way it wants to point, NaN = not now. Set by vehicles.ts. */ aboutH = NaN; /** Which way round: 1 = left. */ aboutS = 1; /** Seconds of sliding on the roof. */ roofT = 0; yawRate = 0; accF = 0; accR = 0; joltY = 0; pull = 0;
  driftDir = 0; driftMax = 0; driftSum = 0; driftHold = 0; recover = 0; kickT = 0; kickA = 0; spinTurn = false; driftHeld = false; brakeT = 0;
  airY = 0; airMinV = 0; airSpin = 0; jumped = false; landT = 0; wasGrounded = 4;
  wallT = 0; wallN = v3(); wallSide = 0; /** By hand: how far the nose pointed into the wall when they met, radians, and when they last touched. */ wallIn = 0; wallAt = -9; touching = 0; scrapeT = 0; worldHitT = 0;
  /** Getting free by itself (vehicles.ts unstick): seconds left, where the nose wants to go, room behind; seconds blocked, seconds pushing something. */ freeT = 0; freeH = 0; freeBack = true; blockT = 0; pushT = 0;
  stuckT = 0; flipT = 0; restT = 0; settleT = 0; settleLim = 2.2; asleep = false; hitMark = -1; hitTime = -9; killer = -1;
  aimX = 0; aimZ = -1; steps = 0; spawned = false;
  wear = new Float32Array(PART_COUNT); partTimer = new Float32Array(PART_COUNT); hingeVel = new Float32Array(PART_COUNT); anyLoose = false;

  /** Driven = the engine and tyres obey the input. */
  get driven(): boolean { return !this.wrecked && !this.loose; }
  get hero(): boolean { return this.kind !== 'traffic'; }
}

// ------------------------------------------------------------------ body, collider, mods
const pts: number[] = [];
function hull(d: VehicleDef, g: Geom, s: number, low = 1): Float32Array {
  const { x: hx, y: hy, z: hz } = d.half, y0 = g.clear, H = 2 * hy, yb = y0 + H * g.belt, yt = y0 + H, nw = hx * g.noseW, B = yb - y0; pts.length = 0;
  const p = (x: number, y: number, z: number) => pts.push(x * s, y * s * low, z * s, -x * s, y * s * low, z * s);
  p(0.88 * hx, y0, -0.70 * hz); p(0.88 * hx, y0, 0.72 * hz);                                                 // floor, short of the ends so ramps do not catch
  p(0.94 * nw, y0 + B * g.nose, -hz); p(0.94 * nw, y0 + B * (g.nose < 0.08 ? 0.38 : 0.86), -0.985 * hz);         // nose
  p(0.94 * nw, y0 + B * 0.35, hz); p(0.94 * nw, y0 + B * 0.95, 0.99 * hz);                                      // tail
  p(hx, y0 + B * 0.32, -0.70 * hz); p(hx, y0 + B * (g.nose < 0.08 ? 0.6 : 0.88), -0.66 * hz); p(hx, y0 + B * 0.32, 0.74 * hz); p(hx, y0 + B * 0.88, 0.72 * hz); // sides
  p(0.93 * hx, yb, Math.max(-0.62, g.roof[1] - 0.25) * hz); p(0.93 * hx, yb, Math.min(0.9, g.roof[2] + 0.25) * hz);   // shoulders
  p(g.roof[0] * hx, yt, g.roof[1] * hz); p(g.roof[0] * hx, yt, g.roof[2] * hz);                                  // roof
  return new Float32Array(pts);
}
const ID: Q4 = { x: 0, y: 0, z: 0, w: 1 };

function applyBody(v: Car): void {
  const s = v.mods.scale, { x: hx, y: hy, z: hz } = v.def.half, m = v.h.mass * v.mods.mass, b = v.body;
  if (s !== v.scaleNow || v.flat !== v.flatNow) {
    const pts = hull(v.def, v.geom, s, 1 - FLAT.squash * v.flat), desc = RAPIER.ColliderDesc.convexHull(pts);
    v.collider.setShape(desc ? desc.shape : new RAPIER.Cuboid(hx * s, hy * s, hz * s));
  }
  const k = 1 / 3 * s * s, Ix = (hz * hz + hy * hy) * k * 0.9, Iy = (hz * hz + hx * hx) * k * 0.9, Iz = (hx * hx + hy * hy) * k * 1.25;
  v.invI.x = 1 / Ix; v.invI.y = 1 / Iy; v.invI.z = 1 / Iz;
  b.setAdditionalMassProperties(m, { x: 0, y: v.h.comY * s, z: 0 }, { x: Ix * m, y: Iy * m, z: Iz * m }, ID, true); b.recomputeMassPropertiesFromColliders();   // now, not at the next step: a fresh car can be kicked at once
  v.scaleNow = s; v.massNow = v.mods.mass; v.flatNow = v.flat;
  v.droop = Math.min(GRAVITY / v.h.suspStiff, v.h.suspRest * 0.7) * s;
  v.travel = Math.min(v.h.suspRest * s, v.droop + v.geom.clear * 0.85 * s);
  v.mountY = (v.def.wheelRadius + 0.55) * s;
}

/** The car under a mode's profile. Racers' data sheets change with it; everybody follows its rules for crashing. */
function sheet(v: Car, f: Feel): void { v.feel = f; v.def = v.hero ? sheetOf(v.stock, f, v.kind === 'rival') : v.stock; v.h = { ...v.def.handling }; }

/** Give a pooled car a new identity. Creates the Rapier body the first time. */
export function setupCar(v: Car, def: VehicleDef, e: SimEnv): void {
  const R = e.physics.R, w = e.physics.world;
  v.stock = def; sheet(v, e.feel); v.geom = GEOM[def.id]; v.partMask = partsOf(def.id); v.heavy = def.role === 'heavy';
  if (!v.body) {
    v.body = w.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(true).setLinearDamping(0).setAngularDamping(0));
    const shape = R.ColliderDesc.convexHull(hull(def, v.geom, 1)) ?? R.ColliderDesc.cuboid(def.half.x, def.half.y, def.half.z);
    shape.setDensity(0).setFriction(0.05).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0.12).setRestitutionCombineRule(R.CoefficientCombineRule.Max)
      .setCollisionGroups(e.physics.groups(Layer.VEHICLE, Layer.ALL)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    v.collider = w.createCollider(shape, v.body);
    e.physics.tag(v.collider, { kind: 'vehicle', vehicle: v });
  }
  v.collider.setCollisionGroups(e.physics.groups(Layer.VEHICLE, Layer.ALL)); v.flat = v.rig.flat = 0;   // cars are pooled: whoever had this body may have been flat, or a ghost
  v.scaleNow = 0; applyBody(v); v.scaleSeen = v.mods.scale;
}

/** Follow power-up modifiers and wreck state. Only touches Rapier when something changed. */
function syncBody(v: Car): void {
  const m = v.mods;
  if (m.scale !== v.scaleNow && (Math.abs(m.scale - v.scaleNow) > 0.03 || m.scale === v.scaleSeen)) applyBody(v);
  else if (m.mass !== v.massNow || v.flat !== v.flatNow) applyBody(v);
  v.scaleSeen = m.scale;
  const F = v.feel, live = v.driven, bo = live ? m.bounce : m.bounce * F.bounce, gr = m.gravity * (!live ? F.gravity : v.hero && v.grounded === 0 ? F.float : 1);
  if (bo !== v.bounceNow) { v.bounceNow = bo; v.collider.setRestitution(clamp(0.12 * bo + (bo > 1 ? 0.25 * (bo - 1) : 0), 0, 1.4)); }
  if (gr !== v.gravNow) { v.gravNow = gr; v.body.setGravityScale(gr, true); }
  const fr = live ? 0.05 : (v.kind === 'player' ? 0.22 : 0.42) * F.drag;
  if (fr !== v.fricNow) { v.fricNow = fr; v.collider.setFriction(fr); }
  const ccd = v.speed > 22 && (v.hero || v.grounded === 0);
  if (ccd !== v.ccdNow) { v.ccdNow = ccd; v.body.enableCcd(ccd); }
}

// ------------------------------------------------------------------ before the physics step
const LV = v3(), AV = v3(), O = v3(), D = v3(), AIM = v3();
const GF = [0, 0.4, 0.85, 1, 1];
/** Where a monster tyre is felt for: inner edge and middle, as a share of the way out. */ const TYRE = [0.62, 1] as const;

/** Add an angular velocity change given as a torque impulse per kg (world vector), through the car's inertia. */
function spinBy(v: Car, tx: number, ty: number, tz: number): void {
  const r = v.right, u = v.up, f = v.fwd, I = v.invI;
  const a = (tx * r.x + ty * r.y + tz * r.z) * I.x, b = (tx * u.x + ty * u.y + tz * u.z) * I.y, c = (tx * f.x + ty * f.y + tz * f.z) * I.z;
  AV.x += r.x * a + u.x * b + f.x * c; AV.y += r.y * a + u.y * b + f.y * c; AV.z += r.z * a + u.z * b + f.z * c;
}
const turn = (ax: V3, w: number) => { AV.x += ax.x * w; AV.y += ax.y * w; AV.z += ax.z * w; };

export function stepCar(v: Car, e: SimEnv, dt: number): void {
  const b = v.body, inp = v.input;
  if (v.feel !== e.feel) { sheet(v, e.feel); if (v.hero) applyBody(v); }                          // another mode began or ended
  if (b.isSleeping()) {
    if (!(v.driven && (inp.throttle > 0.02 || v.hero))) { v.asleep = true; if (v.wrecked) v.wreckTime += dt; v.sinceHit += dt; copy(v.preVel, v.vel); return; }
    b.wakeUp();
  }
  v.asleep = false; v.clock += dt; v.steps++; v.sinceHit += dt; if (v.wrecked) v.wreckTime += dt;
  if (v.stun > 0) v.stun = Math.max(0, v.stun - dt);
  if (v.wallT > 0) v.wallT -= dt;
  if (v.landT > 0) v.landT -= dt;
  if (v.ride > 0) v.ride -= dt;
  syncBody(v);
  b.linvel(LV); b.angvel(AV);

  const h = v.h, s = v.scaleNow, P = v.pos, u = v.up, f = v.fwd, r = v.right, g = GRAVITY * v.gravNow;
  const comX = P.x + u.x * h.comY * s, comY = P.y + u.y * h.comY * s, comZ = P.z + u.z * h.comY * s;

  // ---- springs: four rays
  const K = h.suspStiff / s, C = h.suspDamp / Math.sqrt(s), droop = v.droop, travel = v.travel, my = v.mountY, hx = v.def.track / 2 * s, reach = 0.45 * s;
  const cheap = v.kind === 'traffic' && v.steps > 8 && ((v.steps + v.id) & 3) !== 0 && (v.driven ? v.stun <= 0 : v.speed < 6);
  const goat = has(v, 'goat');
  const lean = v.driven ? 0.35 : 0.72;                                          // tipped-over wrecks lie on their bodywork, not on their springs
  let n4 = 0, nx = 0, ny = 0, nz = 0, slam = 0, grip = 0, drag = 0;
  D.x = -u.x; D.y = -u.y; D.z = -u.z;
  const swap = v.hand > 0 ? v.steps & 1 : 0; /* one wheel after the other, each feels what the one before has done: with the left ones always first the car crept 1 to 5 m to the right on 240 m of straight road. By hand the sides take turns */
  for (let k4 = 0; k4 < 4; k4++) {
    const i = k4 ^ swap, lx = i & 1 ? hx : -hx, lz = -(i < 2 ? v.geom.zF : v.geom.zR) * s;       // lz along fwd
    O.x = P.x + r.x * lx + u.x * my + f.x * lz; O.y = P.y + r.y * lx + u.y * my + f.y * lz; O.z = P.z + r.z * lx + u.z * my + f.z * lz;
    const q = i * 4, pl = v.plane; let t = -1;
    if (cheap && v.hit[i]) {
      const nu = pl[q] * u.x + pl[q + 1] * u.y + pl[q + 2] * u.z;
      if (nu > lean) t = (O.x * pl[q] + O.y * pl[q + 1] + O.z * pl[q + 2] - pl[q + 3]) / nu;
    } else if (!cheap || v.steps < 8) {
      const hit = u.y > -0.2 || v.grounded > 0 ? e.physics.ray(O, D, my + droop + reach, Layer.WORLD | Layer.SETPIECE, b) : null;
      v.hit[i] = 0;
      if (hit) {
        const n = hit.normal;
        if (n.x * u.x + n.y * u.y + n.z * u.z > lean && n.y > 0.2) {
          t = hit.dist; v.hit[i] = 1; pl[q] = n.x; pl[q + 1] = n.y; pl[q + 2] = n.z; pl[q + 3] = hit.point.x * n.x + hit.point.y * n.y + hit.point.z * n.z;
          const ref = hit.ref; v.surf[i] = ref && ref.kind === 'world' ? ref.surface : ref ? 'metal' : 'asphalt';
        }
      }
      if (v.ride > 0) for (const k of TYRE) {                                  // a monster tyre is half a metre wide: its inner edge finds the roof that its middle drives past
        const w = lx * (k - 1); O.x += r.x * w; O.y += r.y * w; O.z += r.z * w; const h2 = e.physics.ray(O, D, my + droop + reach, OVER, b); O.x -= r.x * w; O.y -= r.y * w; O.z -= r.z * w;
        if (!h2 || (t >= 0 && h2.dist >= t)) continue; t = Math.min(t < 0 ? 99 : t, Math.max(h2.dist, my + droop - travel * 0.72)); v.hit[i] = 1; v.surf[i] = 'metal'; v.ride = Math.max(v.ride, 0.3);
        pl[q] = u.x; pl[q + 1] = u.y; pl[q + 2] = u.z; pl[q + 3] = 0;           // straight up, and never on the bump stop: it rolls over them, it is not thrown over them
      }
    }
    const yc = t < 0 ? -9 : my - t;
    // x = how far the spring is pressed. Wrecks sag on their springs, a missing wheel drops its corner.
    const x = droop + yc - (v.wrecked ? (v.parts[10 + i] === 2 ? 0.26 : 0.055) * s : 0);
    let show = -droop;
    if (x > 0) {
      const ax = pl[q], ay = pl[q + 1], az = pl[q + 2];
      const px = O.x - u.x * t - comX, py = O.y - u.y * t - comY, pz = O.z - u.z * t - comZ;
      const vn = (LV.x + AV.y * pz - AV.z * py) * ax + (LV.y + AV.z * px - AV.x * pz) * ay + (LV.z + AV.x * py - AV.y * px) * az;
      const cx = py * az - pz * ay, cy = pz * ax - px * az, cz = px * ay - py * ax;                 // r x n
      let j = clamp(K * Math.min(x, travel * 1.2) - C * vn, 0, 260) * dt * 0.25;
      // Bump stop: the closer to the end of the travel, the slower the wheel may still approach the ground.
      const allowed = x < travel ? -(travel - x) * 22 : Math.min(4, (x - travel) * 12);
      if (vn < allowed) {
        const a = cx * r.x + cy * r.y + cz * r.z, c1 = cx * u.x + cy * u.y + cz * u.z, c2 = cx * f.x + cy * f.y + cz * f.z;
        const eff = 1 + a * a * v.invI.x + c1 * c1 * v.invI.y + c2 * c2 * v.invI.z;
        j = Math.max(j, (allowed - vn) / eff * 0.55);
      }
      if (-vn > slam) slam = -vn;
      LV.x += ax * j; LV.y += ay * j; LV.z += az * j; spinBy(v, cx * j, cy * j, cz * j);
      n4++; nx += ax; ny += ay; nz += az; show = Math.min(yc, travel - droop);
      const sf = SURF[v.surf[i]], home = goat && (v.surf[i] === 'dirt' || v.surf[i] === 'sand'); grip += home ? 1 : sf[0]; drag += home ? 0 : sf[1];
    } else if (x > -reach && v.wasGrounded > 0 && v.driven && v.speed > 8 && !v.jumped) {
      // Just off the ground over a small crest: a gentle pull keeps the wheels down. Real jumps leave this range at once.
      const j = 8 * v.feel.downforce * dt * 0.25; LV.x -= pl[q] * j; LV.y -= pl[q + 1] * j; LV.z -= pl[q + 2] * j;
    }
    v.comp[i] = x; v.rig.susp[i] += (show / s - v.rig.susp[i]) * Math.min(1, 22 * dt);
  }
  v.grounded = n4; const gn = v.gn;
  if (n4) { const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), k = v.wasGrounded ? 0.5 : 1; gn.x += (nx * l - gn.x) * k; gn.y += (ny * l - gn.y) * k; gn.z += (nz * l - gn.z) * k; v.surfGrip = grip / n4; v.surfDrag = drag / n4; }

  if (n4 === 0) air(v, e, dt, g); else ground(v, e, dt, g, n4, slam);
  if (!v.driven) wreckage(v, dt, n4);
  boostMeter(v, e, dt);

  // ---- safety: never NaN, never absurd
  const lim = v.wrecked ? 85 : 115, sp2 = LV.x * LV.x + LV.y * LV.y + LV.z * LV.z, w2 = AV.x * AV.x + AV.y * AV.y + AV.z * AV.z, wl = v.driven ? 9 : 13;
  if (!(sp2 < 1e9) || !(w2 < 1e9)) { LV.x = LV.y = LV.z = 0; AV.x = AV.y = AV.z = 0; }
  else {
    if (sp2 > lim * lim) { const k = lim / Math.sqrt(sp2); LV.x *= k; LV.y *= k; LV.z *= k; }
    if (w2 > wl * wl) { const k = wl / Math.sqrt(w2); AV.x *= k; AV.y *= k; AV.z *= k; }
  }
  // ---- let quiet cars sleep
  const still = sp2 < 0.09 && w2 < 0.06 && v.stun <= 0 && !(v.driven && v.hero) && (!v.driven || inp.throttle < 0.02) && !(v.kind === 'player');
  v.restT = still ? v.restT + dt : 0; v.settleT = !v.driven && v.kind !== 'player' && sp2 < 5 ? v.settleT + (v.touching + n4 > 0 ? dt : 0) : 0;   // piles may rock for ever: stop them
  if (!v.driven && (sp2 > 6 || v.sinceHit < 0.05)) v.settleLim = 2.2;
  if (v.restT > 0.5 || v.settleT > v.settleLim) {
    v.settleLim = 0.25;                                                        // nudged awake by a neighbour: back to sleep quickly
    LV.x = LV.y = LV.z = AV.x = AV.y = AV.z = 0; b.setLinvel(LV, false); b.setAngvel(AV, false); b.sleep(); v.restT = v.settleT = 0; copy(v.preVel, LV); return; }
  b.setLinvel(LV, true); b.setAngvel(AV, true);
  copy(v.preVel, LV); copy(v.preAng, AV); v.wasGrounded = n4;
}

// ------------------------------------------------------------------ wheels on the ground
function ground(v: Car, e: SimEnv, dt: number, g: number, n4: number, slam: number): void {
  const h = v.h, inp = v.input, n = v.gn, F = v.feel, hurt = 1 - v.health;
  if (v.airTime > 0) landed(v, e, slam);
  // Ground-plane axes: F forward, R right.
  let d = v.fwd.x * n.x + v.fwd.y * n.y + v.fwd.z * n.z, fx = v.fwd.x - n.x * d, fy = v.fwd.y - n.y * d, fz = v.fwd.z - n.z * d;
  const fl = Math.sqrt(fx * fx + fy * fy + fz * fz); if (fl < 0.25) return; fx /= fl; fy /= fl; fz /= fl;
  const rx = fy * n.z - fz * n.y, ry = fz * n.x - fx * n.z, rz = fx * n.y - fy * n.x;
  let vF = LV.x * fx + LV.y * fy + LV.z * fz, vL = LV.x * rx + LV.y * ry + LV.z * rz; const vF0 = vF, vL0 = vL;
  const w0 = AV.x * n.x + AV.y * n.y + AV.z * n.z; let w = w0;
  if (!v.driven) {                                                             // engine off: tyres only drag
    if (v.wrecked) {                                                           // a wreck grinds along in whatever direction it was thrown, turning
      const sp = Math.sqrt(vF * vF + vL * vL), k = sp > 0.01 ? Math.max(0, sp - (v.kind === 'player' ? 5 : 12) * v.feel.drag * v.surfGrip * dt) / sp : 0; vF *= k; vL *= k;
      w += (Math.sign(w || (v.id & 1) - 0.5) * Math.min(3.2, sp * 0.16) - w) * Math.min(1, (sp > 5 ? 1.6 : 3) * dt);
    } else { vF = approach(vF, 0, 4 * dt); vL = approach(vL, 0, 9 * dt); w -= w * Math.min(1, 1.5 * dt); }
    LV.x += fx * (vF - vF0) + rx * (vL - vL0); LV.y += fy * (vF - vF0) + ry * (vL - vL0); LV.z += fz * (vF - vF0) + rz * (vL - vL0); turn(n, w - w0);
    v.yawRate = w; v.accF = 0; v.accR = 0; return;
  }
  const sp = Math.sqrt(vF * vF + vL * vL), town = (v.hand > 0 ? 1 : v.help) * clamp01((66 - sp) / 26); // tyres that forgive, and catch a slide: full up to 40 m/s, gone at 66. With Automatic driving they belong to steering help, by hand everybody has them
  const ctl = 1 - 0.88 * clamp01(v.stun / 0.4), wf = GF[n4] * ctl, wet0 = v.surfDrag > 0.3 ? 0.5 + 0.5 * v.wetGrip : v.wetGrip, wet = wet0 + (1 - wet0) * 0.5 * town;
  const grip = h.grip * v.surfGrip * wet * downforce(sp, F.downforce) * wheels(v) * (1 + 0.45 * town);
  const boosting = v.boosting;

  // Steering wheel: quick to turn in, quicker to let go. A bent car pulls a little, but never one that is driven by hand: thumb in the middle is straight on.
  const hand = v.hand > 0; let st = clamp(inp.steer, -1, 1); if (!hand) st = clamp(st + v.pull * hurt * 0.1, -1, 1);
  v.steerS = approach(v.steerS, st, (Math.abs(st) < Math.abs(v.steerS) || st * v.steerS < 0 ? 13 : 8.5) * dt); st = v.steerS;

  // ---- corner help: how much of the corner is left, seen from the way the car is moving
  const C = v.corner, early = C.on && C.wait && v.stun <= 0.1 && !hand, taken = C.on && !C.wait && vF > 6 && v.stun <= 0.1 && (!hand || Math.abs(inp.steer) > 0.3), path = taken || C.settle > 0 ? Math.atan2(-LV.x, -LV.z) : 0, left = taken ? wrapPi(C.h - path) * C.side : 0, round = taken && left > 0.07 && C.caught === 0, lim = arcSpeed(v); if (taken && !round) C.caught++;

  // ---- engine and brakes
  const pow = v.up_engine * engine(v), top = (h.topSpeed + v.draft * 5) * pow * (1 - 0.12 * F.limp * hurt), shot = v.shotT > 0, topB = (h.boostSpeed + v.draft * 3 + (shot ? SHOT.speed : 0)) * pow * (1 - 0.06 * F.limp * hurt), cap = boosting ? topB : top;
  if (!inp.drift) v.driftHeld = false; else if (v.drifting || v.spinTurn) v.driftHeld = true;
  // The drift button is also the brake when going straight (one-thumb touch layout), but not when it is still held from a drift.
  const brakeIn = inp.drift && !hand && !v.drifting && !v.driftHeld && Math.abs(inp.steer) < 0.25 ? Math.max(inp.brake, 0.8) : inp.brake;
  const gf = -g * fy, gr = -g * ry, bank = hand && Math.abs(gf) > 5 && Math.abs(vF) < 6; /* by hand no car stays standing on a bank of 15 degrees: it rolls down by itself */
  let a = 0, reverse = false; if (inp.brake < 0.1) v.halt = 0; else if (hand && vF > 1.5) v.halt = F.brakes.rest; else if (v.halt > F.brakes.free && (v.sinceHit < 0.4 || (v.wallT > 0 && fx * v.wallN.x + fz * v.wallN.z < -0.5))) v.halt = F.brakes.free; /* it has just run into something: reverse is what one wants now */
  if (brakeIn > 0.1 && vF < 1.5 && v.halt > 0) { v.halt -= dt; a = -(Math.sign(vF) || 1) * slows(Math.abs(vF), brakeIn, F.brakes.bite, h.brake, F.roll); } /* by hand it stands for a moment before a held brake means reverse */
  else if (brakeIn > 0.1 && vF < 1.5 && inp.brake > 0.1 && v.kind !== 'traffic') {
    reverse = true; a = vF > -14 * F.reverse ? -13 * F.reverse * (hand ? Math.min(1, inp.brake * 1.1) : inp.brake) : 0;
  } else if (brakeIn > 0.1 && !v.drifting) { const all = h.brake * Math.min(1, v.surfGrip * (0.45 + 0.55 * wet) + 0.05); a = -(Math.sign(vF) || 1) * (hand ? slows(Math.abs(vF), brakeIn, F.brakes.bite, all, F.roll) : all * brakeIn); }
  else if (inp.throttle > 0.02 || boosting) {
    const k = vF / cap, th = boosting ? 1 : inp.throttle;
    if (vF < cap) a = (boosting ? h.boostAccel * (shot ? SHOT.accel : 1) : h.accel * (1 + v.draft * 0.25)) * pow * th * (vF <= 0 ? 1.5 : 1 - k * k * (0.75 + 0.25 * k)) * (0.55 + 0.45 * Math.min(1, v.surfGrip * wet));
    if (vF > cap * th + 0.5) a = -(1.5 + (vF - cap * th) * 0.3);
  } else a = -Math.sign(vF) * Math.min(Math.abs(vF) / dt, hand ? rolls(Math.abs(vF)) * F.roll * (bank ? 0.25 : 1) : 2.4 + Math.abs(vF) * 0.035);
  if (v.surfDrag > 0) a -= Math.sign(vF) * v.surfDrag * Math.min(1, Math.abs(vF) / 18);
  if (v.kickT > 0) { v.kickT -= dt; if (vF < topB) a += v.kickA; }
  // Hills: sideways slope is held by the tyres, up and down is only half felt.
  let extra = -gf * 0.5 * wf - (Math.abs(vF) < 0.6 && !bank && inp.throttle < 0.05 && inp.brake < 0.1 ? gf * 0.5 : 0);

  let aL = 0;                                                                // sideways acceleration, for body roll
  const bide = early || (v.holdOn > 0 && v.stun <= 0.1), straight = early ? (v.roadH === v.roadH && C.ahead > 25 ? v.roadH : C.base) : v.roadH, skew = bide && vF > 9 && Math.abs(wrapPi(straight - Math.atan2(-LV.x, -LV.z))) > 0.2; /* still coming out of the last corner: first of all along the street */ if (bide && v.drifting && C.slide < 2) { if (v.driftTime < 0.5) v.drifting = v.driftHeld = false; else endDrift(v, e, sp); }     // the drift comes when the corner does
  const about = v.aboutH === v.aboutH && v.stun <= 0.1 && n4 > 0; if (about) { v.drifting = v.driftHeld = false; v.spinTurn = true; v.pivotT = 0; }
  // A drift that belongs to a booked corner: the perfect one swings its tail out while the car is still on its street, an ordinary one begins with the arc.
  const slides = C.slide > 0 && v.help > 0 && !hand && (round || (early && C.slide === 2)) && vF > 12; if (slides && !v.drifting && n4 >= 3 && !about) { startDrift(v, -C.side); turn(n, C.side * 0.9 * F.snap); w = AV.x * n.x + AV.y * n.y + AV.z * n.z; }
  if (!v.drifting && !bide && !about) tryDrift(v, inp, st, vF, n4, sp);
  if (v.freeT > 0) {
    v.freeT -= dt; const d = wrapPi(v.freeH - Math.atan2(-fx, -fz)); w += (clamp(d * 6, -3.2, 3.2) - w) * Math.min(1, 10 * dt * wf); vL *= 1 - 6 * dt; if (v.freeBack) vF = Math.max(-9, vF - 26 * dt * wf); else vF = approach(vF, 0, 20 * dt); if (v.freeT <= 0 || (Math.abs(d) < 0.2 && v.freeT < 0.45)) { v.freeT = 0; v.kickT = 0.4; v.kickA = 16; } a = 0; v.drifting = v.driftHeld = false; v.easeT = 0;
  } else if (about) {
    // ---- turning round: the nose whips about while the car slides on down its own lane, then the engine throws it back the way it came. About 1.2 s from 90 mph.
    const dir = v.aboutS, rest = wrapPi(v.aboutH - Math.atan2(-fx, -fz)) * dir, to = rest < -0.6 ? rest + Math.PI * 2 : rest, away = Math.abs(Math.atan2(vL, vF)), sp1 = Math.max(away < 1.7 ? 3 : 0, sp - 42 * v.surfGrip * dt * wf);
    w += (dir * clamp(to * 7, 1.4, 5) - w) * Math.min(1, 11 * dt * wf); if (sp > 0.5) { vF *= sp1 / sp; vL *= sp1 / sp; } if (away > 1.9 || sp < 6) { vF += 24 * dt * wf; vL *= 1 - 5 * dt; } a = 0; v.driftAngle = 0; v.easeT = 0;
  } else if (v.drifting) {
    // ---- drift: the car points into the turn, its path follows. We steer the slip angle directly.
    const dir = v.driftDir; let beta = Math.atan2(-vL * dir, Math.max(0.01, vF)); const s = slides ? 0.9 : st * dir, own = C.slide === 2 && (v.help <= 0 || hand); /* the right moment without help: the tyres bite and hardly scrub */
    v.driftTime += dt; v.driftHold = s > 0.12 ? 0 : v.driftHold + dt;
    const hold = inp.drift || slides ? 0.12 : 0;
    let want = s > 0.12 ? 0.42 + v.geom.tail + F.tail + s * 0.36 + hold : s > -0.12 ? 0.40 - v.driftHold * 1.3 : 0.12 + s * 0.3 - v.driftHold * 0.6;
    want = clamp(want, -0.1, 0.98); if (inp.throttle < 0.1 && !boosting) want *= 0.75;
    // With help the path keeps up with the nose, and letting go sends the car where it points.
    const caught = town > 0 && s < 0.12 && s > -0.4 && beta > 0; if (town > 0) want = Math.min(want, 0.98 + F.tail - 0.34 * town); if (slides && C.slide === 1 && C.ox * C.ox + C.oz * C.oz < 9) want = Math.min(want, 0.42); /* into a street of two lanes an ordinary drift keeps its tail in: there is a shop behind it */
    const ac = h.driftGrip * v.surfGrip * (0.35 + 0.65 * wet) * clamp(beta / (0.42 - 0.12 * town) * F.snap, -0.4, 1.08) * clamp(0.80 + 0.34 * s, 0.35, 1.15) * wf * (1 + 0.55 * town) * (own ? 1.3 : 1);
    const down = caught && C.settle > 0;                                         // let go after a corner: straighten out along the new street
    const turnV = slides && early ? clamp(wrapPi((v.roadH === v.roadH && C.ahead > 25 ? v.roadH : C.base) + C.side * v.leanIn * 0.5 - Math.atan2(-LV.x, -LV.z)) * C.side * 5, -1.2, 1.2) : round ? Math.min(clamp(sp / C.r, 0.4, 2.7), hand ? (HAND.slide * h.driftGrip * v.surfGrip * (0.35 + 0.65 * wet) * wf) / Math.max(9, sp) : 9) /* by hand no faster than sliding tyres can: too fast runs wide */ * Math.min(1, 0.3 + left * 3) : taken ? clamp(left * 7, -2, 2) : down ? clamp(wrapPi(C.h - path) * dir * -7, -3, 3) : ac / Math.max(9, sp) + (caught ? 3.4 * town : 0); // how fast the path bends
    const rate = down ? clamp(wrapPi(C.h - Math.atan2(-fx, -fz)) * dir * -7, -3.6, 3.6) : caught ? 0.25 : clamp(turnV + (want - beta) * 5 * F.snap, -2.6 * F.snap, 3.3 * F.snap);
    w += (-dir * rate - w) * Math.min(1, 9 * dt * wf);
    // Speed: tyres scrub, the engine makes most of it back.
    const eng = boosting ? h.boostAccel * 0.6 : inp.throttle * h.accel * 0.42, scrub = (1.4 + sp * 0.08) * (own ? 0.3 : 1) * F.scrub * clamp(beta / 0.6, 0.25, 1.3) + brakeIn * (v.driftTime > 0.3 ? 11 : 2) + v.surfDrag;
    let as = eng * (sp < cap ? 1 : 0.2) - scrub + Math.max(0, sp - cap) * -0.3 + (inp.throttle < 0.05 && !boosting ? -3 : 0); if (v.kickT > 0) as += v.kickA; if (round && !hand && sp > lim * 1.1) as = Math.min(as, -Math.min(22, (sp - lim * 1.1) * 5));
    if (slides) { const ok = early ? Math.sqrt(lim * lim + 2 * 22 * C.ahead) : lim; as = clamp((ok - sp) * 6, -28, boosting ? eng : early ? 3 : 9); } // the arc sets the speed, not the angle of the car
    const sp1 = Math.max(0, sp + as * dt * wf), b1 = beta - turnV * dt;
    vF = sp1 * Math.cos(b1); vL = -dir * sp1 * Math.sin(b1); aL = dir * ac * 0.8; a = as; extra = -gf * 0.8;
    v.driftAngle = dir * beta; v.driftMax = Math.max(v.driftMax, beta); v.driftSum += beta * dt;
    if ((beta < 0.14 && v.driftTime > 0.3 && s < 0.35) || beta < -0.25 || sp < 7 || vF < 0 || v.stun > 0.25 || beta > 1.5) endDrift(v, e, sp);
  } else {
    // ---- grip driving
    v.driftAngle = sp > 4 ? Math.atan2(-vL, Math.abs(vF)) : 0;
    const av = Math.abs(vF), rMin = (v.geom.zR - v.geom.zF) * 1.9 * v.scaleNow, handbrake = v.spinTurn;
    let yawMax = Math.min(h.steerRate, av / rMin, Math.max(h.steerHigh * 0.8 * wet * v.surfGrip, 1.04 * F.oversteer * grip / Math.max(6, av)));
    if (handbrake) yawMax = 3.3;
    let want = -st * yawMax * (vF < -0.3 ? -1 : 1);
    if (inp.brake > 0.1 && av > 12) want *= 0.8;
    // Automatic driving, hands off the wheel: the car lines up with the street it is on. Any steering switches this off at once.
    v.easeT = Math.abs(inp.steer) < 0.1 ? v.easeT + dt : 0;
    if (v.help > 0 && !hand && v.easeT > 0.06 && vF > 9 && n4 >= 3 && v.stun <= 0 && v.roadH === v.roadH) { let d = v.roadH - Math.atan2(-fx, -fz); d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); if (Math.abs(d) < (C.settle > 0 ? 0.95 : 0.62)) want += clamp(d * 2.6, -0.75, 0.75) * Math.min(1, v.easeT * 5) * v.help; }
    if (v.holdOn && !early && v.roadH === v.roadH && v.stun <= 0.1) want = skew ? clamp(wrapPi(v.roadH - Math.atan2(-fx, -fz)) * 5, -1.6, 1.6) : clamp(wrapPi(v.roadH + C.side * v.leanIn - Math.atan2(-fx, -fz)) * 3.2, -0.9, 0.9);
    const held = clamp((Math.abs(st) - 0.3) / 0.35, 0, 1); /* by hand the arc comes and goes with the thumb */
    if (early) { const h = v.roadH === v.roadH && C.ahead > 25 ? v.roadH : C.base, ok = Math.sqrt(lim * lim + 2 * 22 * C.ahead); want = clamp(wrapPi(h + C.side * lean(C, v.pos, v.leanIn, av) /* it leans that way: the thumb is heard */ - Math.atan2(-fx, -fz)) * 3.2, -0.8, 0.8); if (skew) want = clamp(wrapPi(h - Math.atan2(-fx, -fz)) * 5, -1.6, 1.6); if (vF > ok) a = Math.min(a, -Math.min(28, (vF - ok) * 6)); }
    else if (round) { const arc = C.side * clamp(av / C.r, 0.3, 2.6) * Math.min(1, 0.3 + left * 3); if (hand) { const most = (1.04 * F.oversteer * HAND.arc * h.grip * wet * v.surfGrip) / Math.max(6, av); want += (clamp(arc, -most, most) - want) * held; } /* the nose turns no faster than the tyres can follow: too fast runs wide, it does not spin */ else want = arc; if (vF > lim && !hand) a = Math.min(a, -Math.min(32, (vF - lim) * 7)); } else if (taken) { const on = clamp(wrapPi(C.h - Math.atan2(-fx, -fz)) * 5, -1.6, 1.6); want = hand ? want + (on - want) * held : on; }
    if (v.wallT > 0) { want = alongWall(v, want, fx, fy, fz, n, av); if (hand && vF > 3) a -= 26 * Math.max(0, -(fx * v.wallN.x + fz * v.wallN.z)) * idle(v); /* bodywork on brickwork: it does not get faster along a wall that it leans on */ }
    w += (want - w) * Math.min(1, (handbrake ? 5 : v.wallT > 0 ? 26 : taken ? 14 : 9.5 * F.turnIn / Math.sqrt(Math.max(1, v.massNow * (F.car.mass ?? 1)))) * dt * wf);
    // Sideways slip is eaten by the tyres up to the grip limit. Most of the speed it costs is given back: forgiving.
    const rec = v.recover > 0 ? 1.9 : 1; if (v.recover > 0) v.recover -= dt;
    const cut = Math.min(Math.abs(vL), (handbrake ? 9 : Math.max(grip, round ? Math.min(hand ? HAND.arc * h.grip * wet : 50, (av * av) / C.r * 1.2) * v.surfGrip : taken || skew ? 34 * v.surfGrip : 0) * rec) * dt * wf); const sg = Math.sign(vL); aL = -sg * cut / dt; vL -= sg * cut;
    if (vF > 4) { const keep = Math.sqrt(vF * vF + vL * vL), lost = sp - keep; if (lost > 0) vF += lost * (v.recover > 0 || v.landT > 0 ? 0.92 : 0.6); }
    if (handbrake) a = v.pivotT > 0 ? -vF * 3 : -5.5; else if (a > 0 && !boosting) a -= Math.abs(st) * 1.6 * Math.min(1, sp / top);
    const vF1 = vF + a * dt * wf; vF = brakeIn > 0.1 && !reverse && vF * vF1 <= 0 ? 0 : vF1;
    if (inp.brake < 0.1 && inp.throttle < 0.05 && Math.abs(vF) < 0.4 && !v.boosting && !bank) vF = approach(vF, 0, 6 * dt);
  }
  // Write the velocity back, plus slope help.
  const df = vF - vF0 + extra * dt, dr = vL - vL0 - gr * dt * wf;
  LV.x += fx * df + rx * dr; LV.y += fy * df + ry * dr; LV.z += fz * df + rz * dr; turn(n, w - w0);
  // Press it onto the road at speed.
  const press = 5 * F.downforce * Math.min(1, sp / 50) * GF[n4] * dt; LV.x -= n.x * press; LV.y -= n.y * press; LV.z -= n.z * press;

  // ---- weight: the body squats, dives and leans because the tyre force acts below its centre of mass
  const af = clamp(v.drifting ? a : (vF - vF0) / dt, -32, 32); v.accF += (af - v.accF) * Math.min(1, 14 * dt); v.accR += (clamp(aL, -30, 30) - v.accR) * Math.min(1, 12 * dt);
  const roll = -v.accR * (0.42 - 0.12 * town) * v.geom.leanRoll * F.lean * dt * wf, pitch = v.accF * 0.95 * v.geom.leanPitch * F.lean * dt * wf;
  turn(v.fwd, roll * v.invI.z); turn(v.right, pitch * v.invI.x);
  // Extra calm in pitch and roll, more right after a landing, so it never porpoises.
  const calm = Math.min(1, (v.landT > 0 ? 5 : 1.6) * dt * ctl), wp = AV.x * v.right.x + AV.y * v.right.y + AV.z * v.right.z, wr = AV.x * v.fwd.x + AV.y * v.fwd.y + AV.z * v.fwd.z;
  turn(v.right, -wp * calm); turn(v.fwd, -wr * calm);
  // Tipping over on a kerb or a bank: push the high side down.
  if (n4 < 4) { const tip = v.right.x * n.x + v.right.y * n.y + v.right.z * n.z; turn(v.fwd, tip * 14 * dt * ctl); }

  v.yawRate = w; const rig = v.rig; rig.brakeLight = brakeIn > 0.1 && !reverse; rig.reverse = reverse && vF < -0.2;
}

/** Where part damage counts (feel.parts): the front end carries the engine, a wheel hanging loose does not hold the road. 1 = whole. Every part has a state 0, 1, 2. */
const engine = (v: Car): number => 1 - v.feel.parts * 0.05 * (v.parts[PART.bumperF] + v.parts[PART.hood] + v.parts[PART.lights]);
const wheels = (v: Car): number => { const p = v.parts, w = PART.wheelFL; return 1 - v.feel.parts * 0.06 * (p[w] + p[w + 1] + p[w + 2] + p[w + 3]); };

/** What the arc of the corner on order is driven at: the help's own limit, less with automatic gas (which lifts for corners), a bit more than that for an ordinary drift or BOOST, and the most for the perfect drift. */
export function arcSpeed(v: Car): number {
  const C = v.corner, lim = arcLimit(v); if (C.booked && C.push && C.slide !== 2 && C.on && !C.wait && Math.abs(wrapPi(C.h - Math.atan2(-v.vel.x, -v.vel.z))) < apexOf(C)) return lim * PERFECT.burn; // BOOST on the way out
  return C.slide === 2 ? lim * PERFECT.speed : C.calm > 0 && (C.slide === 1 || C.push) ? Math.min(lim, C.calm * PERFECT.plain) : lim;
}
/** The help's own limit, whatever anybody else would like. */
export function arcLimit(v: Car): number { const C = v.corner, F = v.feel; return cornerSpeed(C.wait ? C.go : C.booked && C.r0 > 0 ? C.r0 : C.r, F.corner * F.corner) * (1 - clamp((1.5 - v.h.steerRate) * 0.8, 0, 0.25)); /* a bus goes round as well, only slower */ }
function startDrift(v: Car, dir: number): void { v.drifting = true; v.driftDir = dir; v.driftTime = 0; v.driftMax = 0; v.driftSum = 0; v.driftHold = 0; v.recover = 0; }

function tryDrift(v: Car, inp: DriveInput, st: number, vF: number, n4: number, sp: number): void {
  // Button, or a tap on the brake while the wheel is well over. A brake that was already down when the steering came is just a brake.
  v.brakeT = inp.brake > 0.5 ? v.brakeT + 1 : 0;
  const tap = v.kind === 'player' && !v.hand /* there DRIFT is the only button for it: BRAKE comes on slowly and would pass the half in the middle of a corner */ && !v.corner.booked /* there the DRIFT button says when */ && v.brakeT > 0 && v.brakeT < 8 && Math.abs(st) > 0.5 && vF > 18, button = inp.drift && !v.driftHeld;
  v.spinTurn = false;
  // Brake and full lock at walking pace: the car turns round on the spot. The quick way back in a street.
  if (inp.brake < 0.1 || Math.abs(inp.steer) < 0.3) v.pivotT = 0;
  if (v.kind === 'player' && inp.brake > 0.5 && Math.abs(st) > 0.55 && !inp.drift && vF < 11 && vF > -1.2 && (vF > 2 || v.pivotT > 0 || (v.hand > 0 && v.halt > 0)) && v.pivotT < 1.5 && v.stun < 0.2 && n4 >= (v.hand > 0 ? 2 : 3)) { /* by hand also with a wheel in the air, and in the moment the car stands: a soft taxi that dives on its nose missed it, and took 5.8 s instead of 2 */ v.pivotT += 1 / 60; v.spinTurn = true; return; }
  if (!(button || tap || (inp.drift && vF < 14)) || Math.abs(inp.steer) < 0.28 || v.stun > 0.2 || v.kind === 'traffic') return;
  if (vF < 14) { v.spinTurn = inp.drift && vF > 3; return; }
  if (n4 < 3 || st * inp.steer < 0) return;
  const cur = Math.atan2(-v.latSpeed, vF);
  startDrift(v, Math.sign(inp.steer));
  if (cur * v.driftDir < 0.2) turn(v.gn, -v.driftDir * 1.1 * v.feel.snap);                                // the flick that starts it
}

export function endDrift(v: Car, e: SimEnv, sp: number): void {
  if (!v.drifting) return;
  v.drifting = false; v.recover = 0.45; const t = v.driftTime;
  if (t > 0.6 && v.stun <= 0 && v.input.throttle > 0.1) { v.kickT = 0.3; v.kickA = clamp(3 + t * 3.2, 0, 13) * v.feel.kick; }
  if (t > 0.35) e.events.emit('driftEnd', { v, time: t, angle: v.driftSum / t });
}

/** By hand: 1 = the thumb is in the middle, 0 = it says something. */ export const idle = (v: Car): number => 1 - clamp01((Math.abs(v.input.steer) - 0.05) / 0.12);
/** ... and 1 = it is in the middle and the nose has come round along the wall by half: that is as far as a wall turns a car that nobody steers. */ export const bent = (v: Car): number => idle(v) * (1 - clamp01((noseIn(v) - v.wallIn / 2) / 0.12)); /** Radians between the nose and the wall. */ export const noseIn = (v: Car): number => Math.asin(clamp01(-(v.fwd.x * v.wallN.x + v.fwd.z * v.wallN.z)));
/** Nose against a wall: turn along it, toward whichever way the car already leans. Even square on it works itself free. */
function alongWall(v: Car, want: number, fx: number, fy: number, fz: number, n: V3, av: number): number {
  const wn = v.wallN, into = -(fx * wn.x + fz * wn.z);
  if (into < -0.05) return want;
  const cr = (fz * wn.x - fx * wn.z) * n.y;                                          // up . (f x wallN)
  let side = Math.sign(cr) || 1;                                                    // turn toward the wall normal
  if (into > 0.93) side = v.wallSide || (v.wallSide = Math.abs(v.input.steer) > 0.2 ? -Math.sign(v.input.steer) : side); else v.wallSide = side;
  // A wall that is met at an angle turns the nose along it, as any wall does. By hand a car that stands square to one stays as it stands until the thumb says which way: it does not drive off along the house by itself.
  const own = v.hand > 0 ? 1 - clamp01((into - 0.6) / 0.2) * idle(v) : 1;
  // ... and with the thumb in the middle it only comes round half as far: the wall costs speed, and the rest of the turn is up to the driver
  const rest = v.hand > 0 ? 1 - bent(v) : 1;
  const push = side * own * rest * Math.min(av > 14 ? 3.4 : 1.9, 0.12 + Math.max(0, into) * (av > 14 ? 8 : 2.2));
  if (v.hand > 0 && into < 0.93) want -= side * idle(v) * clamp((v.wallIn / 2 - noseIn(v)) * 10, 0, 3); // ... and the wheels, which stand straight, keep it there against the push of the bricks
  return want * side > 0 ? side * Math.max(Math.abs(want), Math.abs(push)) : push + want * (1 - rest * 0.85);
}

// ------------------------------------------------------------------ in the air
function air(v: Car, e: SimEnv, dt: number, g: number): void {
  if (v.airTime === 0) {
    v.airY = v.pos.y; v.airSpin = 0; v.jumped = false;
    if (v.driven) { const wp = AV.x * v.right.x + AV.y * v.right.y + AV.z * v.right.z; turn(v.right, -wp * 0.55); }        // do not nose-dive off every ramp
  }
  v.airTime += dt; v.airY = Math.max(v.airY, v.pos.y); v.accF *= 0.9; v.accR *= 0.9; v.yawRate = AV.y;
  v.airSpin += Math.sqrt(AV.x * AV.x + AV.y * AV.y + AV.z * AV.z) * dt; v.spinTurn = false;
  if (!v.driven) return;
  if (v.drifting && v.airTime > 0.35) endDrift(v, e, v.speed);
  if (!v.jumped && v.airTime > 0.22) { v.jumped = true; if (v.hero) e.events.emit('jumpStart', { v }); }
  const inp = v.input, hold = v.feel.steady, k = v.h.airControl * dt, f = v.fwd, r = v.right, u = v.up;
  const wr = AV.x * r.x + AV.y * r.y + AV.z * r.z, wu = AV.x * u.x + AV.y * u.y + AV.z * u.z, wf = AV.x * f.x + AV.y * f.y + AV.z * f.z;
  const st = clamp(inp.steer, -1, 1), pi = clamp(inp.pitch, -1, 1), trick = inp.drift ? 1.9 : 1;
  if (v.stun < 0.3) {
    turn(r, pi * k * trick - wr * Math.min(1, (pi ? 0.8 : 1.8 * hold) * dt));
    turn(u, -st * k * 0.62 * trick - wu * Math.min(1, (st ? 0.8 : 1.5 * hold) * dt));
    turn(f, st * k * (inp.drift ? 1.3 : 0.16) - wf * Math.min(1, (inp.drift && st ? 0.4 : 1.9) * dt));
    // Gentle self-righting: roll level, nose toward the flight path. Off while the player is doing tricks.
    if (!(inp.drift && st)) turn(f, (u.y < 0 ? Math.sign(r.y || 1) * 6 : r.y * 8) * dt);
    // Some modes help: the nose comes back to the flight path when the stick is let go, and the stick bends the path itself.
    if ((hold > 1 || v.feel.glide > 0) && !inp.drift && u.y > 0.5) {
      const hs = Math.sqrt(LV.x * LV.x + LV.z * LV.z); if (hs > 8) {
        const px = LV.x / hs, pz = LV.z / hs, on = f.x * px + f.z * pz; if (!st && hold > 1 && on > -0.3) turn(u, Math.atan2(f.x * pz - f.z * px, on) * (1 - hold) * 5 * dt); // who jumps in reverse lands in reverse
        const side = st * v.feel.glide * dt; LV.x -= pz * side; LV.z += px * side;
      }
    }
    if (!pi) { const sl = clamp(LV.y / Math.max(12, Math.sqrt(LV.x * LV.x + LV.z * LV.z)), -0.7, 0.5) * 0.55; turn(r, (sl - f.y) * 6.5 * dt); }
  }
  if (v.boosting) { const a = v.h.boostAccel * 0.3 * dt; if (v.fwdSpeed < v.h.boostSpeed) { LV.x += f.x * a; LV.y += Math.max(0, f.y) * a; LV.z += f.z * a; } }
}

function landed(v: Car, e: SimEnv, slam: number): void {
  const t = v.airTime; v.airTime = 0; v.joltY += slam;
  if (t > 0.35 && v.driven) {
    v.landT = 0.45; v.recover = Math.max(v.recover, 0.4); v.jumped = false;
    const slip = Math.abs(Math.atan2(v.latSpeed, Math.max(0.1, v.fwdSpeed)));
    if (v.hero) e.events.emit('land', { v, airTime: t, height: Math.max(0, v.airY - v.pos.y), impact: slam, spin: v.airSpin, clean: v.up.y > 0.86 && slip < 0.45 && v.stun <= 0 });
  }
  v.jumped = false;
}

// ------------------------------------------------------------------ wrecks and boost
/** Loose and wrecked cars: calm down over time. The player's own wreck can be steered ("aftertouch"). */
function wreckage(v: Car, dt: number, n4: number): void {
  if (v.kind === 'player' && v.wrecked) {
    const inp = v.input, fade = clamp(1.25 - v.wreckTime / 5, 0.25, 1), hs = Math.sqrt(LV.x * LV.x + LV.z * LV.z);
    // "Forward" is the way the wreck was travelling; it follows the path slowly so the aim stays readable.
    if (hs > 5) { const k = Math.min(1, 3 * dt); v.aimX += (LV.x / hs - v.aimX) * k; v.aimZ += (LV.z / hs - v.aimZ) * k; const l = Math.hypot(v.aimX, v.aimZ) || 1; v.aimX /= l; v.aimZ /= l; }
    // Throttle only keeps it sliding (on touch it is always on, game.ts); the stick is what aims it.
    const fwd = inp.brake > 0.1 ? -18 * inp.brake * fade : hs > 6 ? inp.throttle * 3.5 * fade : 0, side = clamp(inp.steer, -1, 1) * 27 * fade, lim = 34;
    let ax = v.aimX * fwd - v.aimZ * side, az = v.aimZ * fwd + v.aimX * side;
    if (hs > lim) { const al = (ax * LV.x + az * LV.z) / hs; if (al > 0) { ax -= LV.x / hs * al; az -= LV.z / hs * al; } }        // may turn, not speed up
    LV.x += ax * dt; LV.z += az * dt;
    if (Math.abs(inp.steer) > 0.1) { AV.y -= inp.steer * 2.5 * dt; AIM.x = v.aimX; AIM.z = v.aimZ; turn(AIM, inp.steer * 5 * dt); }
    return;
  }
  // Settle: spinning on the ground dies out; in the air it keeps its drama.
  const touching = n4 > 0 || v.touching > 0, k = Math.min(1, (touching ? 1.1 : 0.12) * v.feel.settle * dt); AV.x -= AV.x * k; AV.y -= AV.y * k; AV.z -= AV.z * k;
  if (touching && v.speed < 2.5) { const q = Math.min(1, 3.5 * dt); LV.x -= LV.x * q; LV.z -= LV.z * q; AV.x -= AV.x * q; AV.y -= AV.y * q; AV.z -= AV.z * q; }
}

/** Nitro shots in races. cost = share of the bar, kick = m/s at once. */
export const SHOT = { cost: 1 / 3, seconds: 2.4, accel: 1.3, speed: 6, kick: 4, slipSeconds: 1.5, slipCharge: 2, slipKeep: 4 } as const;
function shots(v: Car, dt: number): boolean {
  const press = v.input.boost && !v.boostHeld; v.boostHeld = v.input.boost; if (v.slipReady > 0) v.slipReady = Math.max(0, v.slipReady - dt); if (v.shotT > 0) v.shotT = v.driven ? Math.max(0, v.shotT - dt) : 0;
  if (press && v.shotT <= 0 && v.driven && v.stun < 0.3) {
    const free = v.slipReady > 0; if (free) { v.slipReady = 0; v.shotT = v.shotLen = SHOT.slipSeconds; v.slipsUsed++; } else if (v.boost >= SHOT.cost - 0.004) { v.boost = Math.max(0, v.boost - SHOT.cost); v.shotT = v.shotLen = SHOT.seconds * v.up_nitro; v.shotsFired++; }
    if (v.shotT > 0 && v.grounded > 1 && v.fwdSpeed > 2 && v.fwdSpeed < v.h.boostSpeed) { LV.x += v.fwd.x * SHOT.kick; LV.z += v.fwd.z * SHOT.kick; }
  }
  if (v.shotT <= 0 && v.kind === 'rival') v.boostHeld = false; return v.shotT > 0; // a driver who leans on the button gets the next one by itself
}
/** Seconds of boost in a full bar (boost = 1). */
export const BOOST_SECONDS = 3.4;
/** How fast the bar empties. */ export const burn = (v: Car): number => (has(v, 'hotstart') ? HOT.burn : 1);
function boostMeter(v: Car, e: SimEnv, dt: number): void {
  if (!v.hero) return;
  const want = v.shotMode ? shots(v, dt) : v.input.boost && v.driven && v.boost > (v.boosting ? 0 : 0.05) && v.stun < 0.3;
  if (want && !v.shotMode) v.boost = Math.max(0, v.boost - (dt * burn(v)) / (BOOST_SECONDS * v.up_nitro));
  if (want !== v.boosting) { v.boosting = want; e.events.emit(want ? 'boostStart' : 'boostEnd', { v }); }
}

// ------------------------------------------------------------------ after the physics step
const X: V3 = { x: 1, y: 0, z: 0 }, Y: V3 = { x: 0, y: 1, z: 0 }, Zf: V3 = { x: 0, y: 0, z: -1 };

/** Refresh the public pose from Rapier. */
export function readCar(v: Car, dt: number): void {
  copy(v.prevPos, v.pos); const q = v.prevRot, r = v.rot; q.x = r.x; q.y = r.y; q.z = r.z; q.w = r.w;
  if (v.asleep && v.body.isSleeping()) { v.speed = 0; v.vel.x = v.vel.y = v.vel.z = 0; v.fwdSpeed = v.latSpeed = 0; return; }
  const b = v.body; b.translation(v.pos); b.rotation(v.rot); const oy = v.vel.y; b.linvel(v.vel); b.angvel(v.ang);
  axes(v);
  const vel = v.vel; v.speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z);
  v.fwdSpeed = vel.x * v.fwd.x + vel.y * v.fwd.y + vel.z * v.fwd.z; v.latSpeed = vel.x * v.right.x + vel.y * v.right.y + vel.z * v.right.z;
  v.joltY = v.joltY * 0.75 + (vel.y - oy);
  // What the wheels show.
  const rig = v.rig, wr = v.def.wheelRadius * v.scaleNow, lock = v.wrecked || (v.input.drift && !v.drifting && v.driven) || (v.driven && v.input.brake > 0.9 && v.fwdSpeed > 6);
  const roll = v.fwdSpeed / wr * dt, spinUp = v.driven && v.boosting && v.fwdSpeed < 18 ? 40 * dt : 0;
  for (let i = 0; i < 4; i++) rig.spin[i] = (rig.spin[i] + (lock && (i > 1 || v.wrecked) ? roll * 0.15 : roll) + (i > 1 ? spinUp : 0)) % (Math.PI * 200);
  const high = 0.62 - 0.42 * smooth(8, 50, v.speed), counter = v.drifting ? -v.driftAngle * 0.75 : 0;
  const aim = v.driven ? clamp(-v.steerS * high - counter, -0.7, 0.7) : rig.steer; rig.steer = lerp(rig.steer, aim, Math.min(1, 16 * dt));
}
export function axes(v: Car): void { rotate(v.right, v.rot, X); rotate(v.up, v.rot, Y); rotate(v.fwd, v.rot, Zf); }
