/**
 * All vehicles: spawning, driving, crashing, credit. `createVehicles(g)` is the only entry point.
 *
 * What others need to know
 *  - `v.pos` is the point on the ground under the middle of the car (the mesh origin), forward is -Z.
 *  - Drive ANY car, player, rival or traffic pod, by writing `v.input`. Pods use a cheaper version of the same model:
 *    steer/throttle/brake as usual; throttle 0 and brake > 0 holds them still. `loose` or `wrecked` cars ignore input.
 *  - `v.wetGrip` follows g.sky.w.wet by itself when there is a sky.
 *  - `v.boost` (0..boostMax) is drained here while boosting (1.0 lasts BOOST_SECONDS). Others only add to it.
 *  - Events sent from here: impact, scrape, wreck, partLoose, partGone, glass, land, jumpStart, driftEnd, boostStart,
 *    boostEnd, playerReset. In `impact`, `a` is the rammer (or the only car), `normal` points from b into a.
 *    The `scrape` payload is reused: copy what you keep.
 *  - `place(player)` always emits playerReset. { instant: false } means the automatic rescue (flipped, stuck, fell).
 */
import type { Lane, ActorId, EventMap, V3, Vehicle, VehicleDef } from '../core/types';
import type { ColliderRef, Contact, Game, IVehicles, SpawnOpts } from '../core/contracts';
import { Layer } from '../core/contracts';
import { clamp, clamp01, copy, lerp, quatFromHeading, rotate, set, smooth, unrotate, v3, wrapPi } from '../core/math';
import { DEFS } from './defs';
import { FEEL, feelNow } from './feel';
import { clearDamage, recordDent, recordHit, recordWear, stepParts, type DamageCtx } from './damage';
import { apexOf, arcNow, BOOK, cornerSpeed, ENOUGH, findCorner, fromBend, gone, good, HAND, isTurn, LEAST, noCorner, PERFECT, reachOf, ready, timeWon, WINDOW, type Bend, type Corner } from './corner';
import type { LaneGraph } from '../world/lanes';
import { DOZE, DRAFT, FLAT, has, HOT, OVER, OVER_NOSE, TANK } from './talents';
import { arcSpeed, bent, Car, SHOT, axes, burn, endDrift, idle, noInput, noseIn, readCar, setupCar, stepCar, type SimEnv } from './sim';

/** Extra knobs on top of the shared contract. */
export interface Vehicles extends IVehicles {
  /** The automatic rescue when the player is flipped or wedged. Modes such as Pile-Up may switch it off. */
  autoReset: boolean;
  /** JS time spent in here during the last step, ms, for the perf page. */
  readonly stats: { ms: number; awake: number; total: number };
}

const SOFT = new Set<string>(['grass', 'sand', 'dirt']);
const CREDIT_SECONDS = 8, POD_WRECK = 14, HERO_WRECK = 25, WALL_WRECK = 32;

export function createVehicles(g: Game): Vehicles {
  const phys = g.physics, ev = g.events, rng = g.rng, env: SimEnv = { physics: phys, events: ev, rng, time: g.time, feel: FEEL.plain }, dmg: DamageCtx = { events: ev, rng };
  const list: Car[] = [], pool = new Map<string, Car[]>(), ids = new Map<ActorId, Car>();
  const stats = { ms: 0, awake: 0, total: 0 };
  let nextId = 100, frame = 0, self: Vehicles;
  const now = () => g.time.now;

  // ------------------------------------------------------------------ life
  function create(defId: string, kind: Vehicle['kind'], pos: V3, heading: number, o: SpawnOpts = {}): Car {
    const def = DEFS[defId]; if (!def) throw new Error(`No such car: ${defId}`);
    const v = pool.get(defId)?.pop() ?? new Car(), fresh = !v.body;
    env.feel = feelNow(g); v.kind = kind; v.id = o.id ?? nextId++; v.mods.mass = v.mods.scale = v.mods.ram = v.mods.bounce = v.mods.gravity = 1;
    setupCar(v, def, env); if (!fresh) v.body.setEnabled(true);
    paint(v, o); v.boost = 0; v.boostMax = 1; v.wetGrip = 1; v.up_engine = v.up_armour = v.up_nitro = 1; v.draft = 0; v.shotMode = false; v.shotsFired = v.slipsUsed = 0;
    Object.assign(v.input, noInput()); v.rig.indicator = 0; v.rig.dentCount = 0; v.rig.spin.fill(0); v.airTime = 0; v.sinceHit = 99; v.freeShot = v.hand = v.help = v.holdOn = v.halt = v.pivotT = 0; v.roadH = v.aboutH = NaN; Object.assign(v.corner, noCorner()); /* it may have been the player's a moment ago: a rival gets none of that help */
    put(v, pos, heading, o.speed ?? 0, true); v.loose = !!o.loose;
    if (kind === 'player') list.unshift(v); else list.push(v); ids.set(v.id, v); return v;
  }
  function paint(v: Car, o: SpawnOpts): void {
    if (o.paint !== undefined) v.paint = o.paint; if (o.paint2 !== undefined) v.paint2 = o.paint2; v.glow = o.glow ?? (v.kind === 'traffic' ? 0 : v.glow);
  }

  const DOWN: V3 = { x: 0, y: -1, z: 0 }, from = v3(), up = v3(), fw = v3(), rt = v3();
  /** Clean slate: upright on the ground below pos, facing heading, rolling at speed. */
  function put(v: Car, pos: V3, heading: number, speed: number, repair: boolean): void {
    const b = v.body; set(from, pos.x, pos.y + 1.5, pos.z);
    const hit = phys.ray(from, DOWN, 9, Layer.WORLD | Layer.SETPIECE, b); let y = pos.y; set(up, 0, 1, 0);
    if (hit && hit.normal.y > 0.5) { y = hit.point.y; copy(up, hit.normal); }
    // Facing along the slope.
    const fx = -Math.sin(heading), fz = -Math.cos(heading), fy = -(fx * up.x + fz * up.z) / up.y, l = Math.hypot(fx, fy, fz); set(fw, fx / l, fy / l, fz / l);
    set(rt, fw.y * up.z - fw.z * up.y, fw.z * up.x - fw.x * up.z, fw.x * up.y - fw.y * up.x);
    basis(v, rt, up, fw);
    set(v.pos, pos.x, y, pos.z); copy(v.prevPos, v.pos); Object.assign(v.prevRot, v.rot);
    set(v.vel, fw.x * speed, fw.y * speed, fw.z * speed); set(v.ang, 0, 0, 0); copy(v.preVel, v.vel);
    b.setTranslation(v.pos, true); b.setRotation(v.rot, true); b.setLinvel(v.vel, true); b.setAngvel(v.ang, true);
    if (v.drifting) v.drifting = false; if (v.boosting) { v.boosting = false; ev.emit('boostEnd', { v }); }
    v.speed = v.fwdSpeed = speed; v.latSpeed = 0; v.grounded = 4; v.wasGrounded = 4; v.airTime = 0; v.driftAngle = v.driftTime = 0; v.recover = v.kickT = 0; v.spinTurn = v.driftHeld = false; v.brakeT = 0;
    v.wrecked = v.fallen = false; v.wreckTime = 0; v.loose = false; v.stun = 0; v.sinceHit = 99; v.instigator = 0; v.instigatorUntil = 0; v.hitMark = v.killer = -1; v.hitTime = -9;
    v.shotT = v.slip = v.slipReady = 0; v.boostHeld = v.input.boost; v.freeT = v.blockT = v.pushT = v.stuckT = v.flipT = v.restT = v.touching = v.wallT = v.wallSide = v.landT = v.scrapeT = v.worldHitT = 0; v.steerS = v.yawRate = v.accF = v.accR = v.joltY = 0; v.asleep = false; v.steps = 0; v.jumped = false;
    v.hit.fill(0); copy(v.gn, up); v.aimX = fw.x; v.aimZ = fw.z; v.rig.susp.fill(0); v.rig.steer = 0; v.rig.brakeLight = v.rig.reverse = false; if (v.kind !== 'traffic' || repair) v.rig.indicator = 0;
    if (v.flat) { v.flat = v.rig.flat = 0; solid(v); }
    if (repair) clearDamage(v); else v.health = Math.max(v.health, 0.35);
    v.anyLoose = !repair; if (v.kind === 'player') { Object.assign(v.corner, noCorner()); v.corner.free = v.hand > 0; v.aboutH = NaN; } // the corner it was in is somewhere else now. pivotT stays: BRAKE and full lock still held from the hole it was lifted out of would turn the car round again at once, away from the way it was put to face
  }
  /** Rotation from right, up, forward. */
  function basis(v: Car, r: V3, u: V3, f: V3): void {
    const m00 = r.x, m10 = r.y, m20 = r.z, m01 = u.x, m11 = u.y, m21 = u.z, m02 = -f.x, m12 = -f.y, m22 = -f.z, q = v.rot, t = m00 + m11 + m22;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q.w = s / 4; q.x = (m21 - m12) / s; q.y = (m02 - m20) / s; q.z = (m10 - m01) / s; }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q.w = (m21 - m12) / s; q.x = s / 4; q.y = (m01 + m10) / s; q.z = (m02 + m20) / s; }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q.w = (m02 - m20) / s; q.x = (m01 + m10) / s; q.y = s / 4; q.z = (m12 + m21) / s; }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q.w = (m10 - m01) / s; q.x = (m02 + m20) / s; q.y = (m12 + m21) / s; q.z = s / 4; }
    axes(v);
  }
  /** Garage upgrades only ever apply to the player. */
  function tune(v: Car): void {
    const u = v.kind === 'player' ? g.save?.d?.upgrades?.[v.def.id] : undefined;
    v.up_engine = 1 + 0.025 * (u?.engine ?? 0); v.up_armour = 1 + 0.15 * (u?.armour ?? 0); v.up_nitro = 1 + 0.12 * (u?.nitro ?? 0);
  }

  // ------------------------------------------------------------------ who did it
  function creditOf(v: Car): ActorId {
    const thrown = v.instigator && v.instigatorUntil > now();
    if (v.hero && v.driven) return v.id;
    if (v.kind === 'player') return v.id;                              // the player's own wreck still scores for the player
    return thrown ? v.instigator : v.hero ? v.id : 0;
  }
  function credit(v: Car, by: ActorId): void { if (by && by !== v.id) { v.instigator = by; v.instigatorUntil = now() + CREDIT_SECONDS; } }

  // ------------------------------------------------------------------ wrecking
  function wreck(v: Car, by: ActorId, cause: EventMap['wreck']['cause'], force: number): void {
    if (v.wrecked) return; if (v.safe && cause !== 'fall') { v.health = Math.max(v.health, 0.3); return; }
    if (by === v.id && v.kind !== 'player') by = 0;
    if (v.drifting) endDrift(v, env, 0);
    v.wrecked = true; v.wreckTime = 0; v.loose = v.kind === 'traffic'; v.health = 0; v.restT = 0; v.body.wakeUp(); credit(v, by);
    const l = Math.hypot(v.vel.x, v.vel.z); if (l > 2) { v.aimX = v.vel.x / l; v.aimZ = v.vel.z / l; } else { v.aimX = v.fwd.x; v.aimZ = v.fwd.z; }
    v.rig.indicator = v.hero ? 0 : 2; v.rig.brakeLight = false; v.rig.scratch = Math.max(v.rig.scratch, 0.6);
    const site = g.modes?.view?.crash?.phase; if (has(v, 'donotsmoke') && site !== 'launch' && site !== 'crash') fuse = { x: v.pos.x, y: v.pos.y + 1, z: v.pos.z };
    // A wreck always shows it: something hangs, some glass is gone, one wheel may leave.
    if (rng.chance(0.3 + 0.12 * force)) v.wear[10 + rng.int(0, 3)] = 2.2;
    const F = v.def.half.z, W = v.def.half.x, side = rng.chance(0.5) ? 1 : -1, top = v.geom.clear + v.def.half.y * 1.8;
    recordHit(v, side * W * 0.5, top, -F * 0.3, 0, -1, 0.2, 0.7 + force * 0.25, dmg);
    recordHit(v, side * W, v.geom.clear + 0.3, (rng.chance(0.5) ? 1 : -1) * F * 0.62, -side, 0, 0, 0.6 + force * 0.4, dmg);
    ev.emit('wreck', { victim: v, by, cause, force: clamp(force, 0, 3), pos: { x: v.pos.x, y: v.pos.y, z: v.pos.z } });
  }

  const lp = v3(), ld = v3(), rel = v3();
  /** World-space wrapper around recordHit. dir = the way the metal is pushed, INTO the car. `count` = how the blow counts on roof and lids: -1 where things that hit the car from above have never broken them (the rules are tuned to that). */
  function dentAt(v: Car, p: V3, dx: number, dy: number, dz: number, force: number, count = 1): void {
    const s = v.scaleNow || 1; set(rel, p.x - v.pos.x, p.y - v.pos.y, p.z - v.pos.z); unrotate(lp, v.rot, rel); set(rel, dx, dy, dz); unrotate(ld, v.rot, rel);
    const f = force / Math.sqrt(v.h.armour * v.up_armour), x = lp.x / s, y = lp.y / s, z = lp.z / s; recordDent(v, x, y, z, ld.x, ld.y, ld.z, f); recordWear(v, x, y, z, ld.y * count, f, dmg);
  }
  function hurt(v: Car, amount: number, floor: number): void { v.health = Math.max(v.wrecked ? 0 : floor, v.health - amount); }

  // ------------------------------------------------------------------ car against car
  const LVa = v3(), LVb = v3(), AVa = v3(), dir = v3();
  function impact(a: Car, b: Car | null, p: V3, nx: number, ny: number, nz: number, speed: number, force: number, by: ActorId): void {
    ev.emit('impact', { a, b, point: { x: p.x, y: p.y, z: p.z }, normal: { x: nx, y: ny, z: nz }, speed, force: clamp(force, 0, 3), instigator: by });
  }

  /** Weight and armour of a racer as other racers feel them: in the arena a bank van is a big car, not a lorry (feel.even). */
  const milder = (x: number, plain: number): number => { const k = env.feel.even; return k === 1 ? x : plain * Math.pow(x / plain, k); };
  const kilos = (v: Car): number => milder(v.h.mass, 1400 * (env.feel.car.mass ?? 1)), plate = (v: Car): number => milder(v.h.armour, env.feel.car.armour ?? 1);
  function hitCars(A: Car, B: Car, c: Contact): void {
    const n = c.normal; let closing = c.speed;
    const aIn = -(A.preVel.x * n.x + A.preVel.y * n.y + A.preVel.z * n.z), bIn = B.preVel.x * n.x + B.preVel.y * n.y + B.preVel.z * n.z;
    const flip = bIn > aIn, ram = flip ? B : A, vic = flip ? A : B;
    set(dir, flip ? n.x : -n.x, flip ? n.y : -n.y, flip ? n.z : -n.z);                                    // rammer -> victim
    let hx = dir.x, hz = dir.z; const hl = Math.hypot(hx, hz); if (hl > 0.2) { hx /= hl; hz /= hl; } else { const q = Math.hypot(ram.preVel.x, ram.preVel.z) || 1; hx = ram.preVel.x / q; hz = ram.preVel.z / q; }
    // A tilted contact (nose under a bumper) is still a full-speed hit; only real landings on a roof count as vertical.
    // Two cars standing on the same road are never a roof landing, even when their overlapping noses report a contact from above.
    if (Math.abs(n.y) < 0.85 || Math.abs(ram.pos.y - vic.pos.y) < 0.6) closing = Math.max(closing, 0.92 * ((ram.preVel.x - vic.preVel.x) * hx + (ram.preVel.z - vic.preVel.z) * hz));
    if (closing < 1.4) return;
    // Which end meets which: a car's nose holds its engine, its tail is a hammer. How much that matters is up to the mode (feel.ts).
    const F = env.feel, own = ram.fwd.x * hx + ram.fwd.z * hz, met = vic.fwd.x * hx + vic.fwd.z * hz, tail = ram.hero && ram.driven && own < -0.6;
    const peers = ram.hero && vic.hero, m1 = (peers ? kilos(ram) : ram.h.mass) * ram.mods.mass, m2 = (peers ? kilos(vic) : vic.h.mass) * vic.mods.mass, tough = Math.max(1, ram.mods.ram), r1 = 2 * m1 / (m1 + m2), r2 = 2 * m2 / (m1 + m2);
    const eff = closing * r1 * tough * (ram.hero && !ram.driven ? 1.35 : tail ? F.tailGive : 1), by = creditOf(ram), t = now();
    const again = vic.hitMark === ram.id && t - vic.hitTime < 0.25; ram.hitMark = vic.id; vic.hitMark = ram.id; ram.hitTime = vic.hitTime = t;
    const force = clamp(eff / 13, 0, 3), light = clamp(1500 / m2, 0.12, 1.4), wasDriven = vic.driven;
    ram.sinceHit = 0; vic.sinceHit = 0; ram.body.linvel(LVa); vic.body.linvel(LVb);

    // How the victim was lying across the rammer's path: from behind, from the side, or head-on.
    const rs = Math.hypot(ram.preVel.x, ram.preVel.z) || 1, along = (vic.fwd.x * ram.preVel.x + vic.fwd.z * ram.preVel.z) / rs, vicIn = vic.preVel.x * hx + vic.preVel.z * hz;
    const headOn = vicIn < -4 && along < -0.4, rear = along > 0.55 && vicIn > -2, bulk = m2 > 3000 * (vic.hero ? F.car.mass ?? 1 : 1);
    const ramAhead = Math.abs(own);                                              // 1 = hit with the nose

    // ---- talents of the player's car: what becomes of ordinary cars in front of it. Lorries and buses are still lorries and buses
    const pod = vic.kind === 'traffic', nosed = ramAhead > 0.6, speedy = Math.hypot(ram.preVel.x, ram.preVel.z);
    const under = !bulk && has(ram, 'upstairs') && speedy > 3 && (pod || vic.wrecked || eff > HERO_WRECK * vic.h.armour * vic.up_armour), leap = !bulk && pod && nosed && closing > 6 && ram.driven && has(ram, 'scoop');
    const ease = under && ram.driven ? FLAT.loss : !pod ? 1 : has(ram, 'bulldozer') ? (bulk ? DOZE.big : DOZE.car) : nosed && has(ram, 'scoop') ? (bulk ? OVER_NOSE.big : OVER_NOSE.loss) : 1;
    if (under && vic.flat < 0.9 && ram.driven) ram.did.flat++; if (leap && !again) ram.did.nose++;
    if (under) { vic.flat = vic.rig.flat = Math.max(vic.flat, ram.driven ? 1 : 0.6); vic.body.wakeUp(); }                          // said before the wreck is, so that everybody who hears of it can see how
    if ((under && ram.driven) || leap) pass(ram, vic, leap);

    // ---- the rammer keeps its speed
    if (ram.hero && ram.driven) {
      const kD = headOn ? 0.62 : rear ? 0.16 : 0.34, heavyK = m2 > m1 ? Math.pow(m2 / m1, 0.7) : 1;
      const loss = again ? 0 : Math.min(closing * r2 * 0.62, closing * (m2 / (m1 + m2)) * kD * heavyK / (ram.h.shunt * tough)) * (tail ? F.tailTake : 1) * ease;
      LVa.x = ram.preVel.x - hx * loss; LVa.z = ram.preVel.z - hz * loss; LVa.y = Math.min(Math.max(LVa.y, ram.preVel.y), ram.preVel.y + 1.2 + (bulk ? 2 : 0));
      ram.body.setLinvel(LVa, true); ram.body.angvel(AVa); const calm = bulk && headOn ? 0.8 : 0.3; AVa.x *= calm; AVa.z *= calm; AVa.y = clamp(AVa.y * 0.4, -2.2, 2.2); ram.body.setAngvel(AVa, true);
      ram.stun = Math.max(ram.stun, clamp(loss * 0.022, 0.03, 0.5) * F.shock);
      const dF = bulk ? (headOn ? 1 : rear ? 0.55 : 0.8) : headOn ? 0.45 : rear ? 0.12 : 0.28, selfHit = closing * r2 * dF / tough * (tail ? F.tailTake : own > 0.6 ? lerp(F.noseTake, F.runUp, smooth(10, 20, ram.preVel.x * hx + ram.preVel.z * hz)) : 1), lim = 34 * (peers ? plate(ram) : ram.h.armour) * ram.up_armour, last = lim * (1 - F.frail * (1 - ram.health));
      if (!again) { dentAt(ram, c.point, -dir.x, -dir.y, -dir.z, clamp(selfHit / 13, 0, 3)); hurt(ram, selfHit / lim * 0.3, 0.12); }
      if (selfHit > last && tough <= 1) { ram.killer = vic.id; wreck(ram, vic.hero ? vic.id : 0, vic.hero ? 'ram' : 'pileup', selfHit / 14); const q = ram.preVel.x * hx + ram.preVel.z * hz, keep = vicIn * (bulk ? 0.6 : 0.3) + q * (bulk ? 0.05 : 0.35); crash(ram, -hx, -hz, ram.preVel.x - hx * (q - keep), ram.preVel.z - hz * (q - keep), closing * 0.7); }
    } else if (!again) { dentAt(ram, c.point, -dir.x, -dir.y, -dir.z, clamp(closing * r2 / 18, 0, 3)); if (!ram.wrecked && ram.kind === 'traffic' && closing > 4) loosen(ram, closing); }

    // ---- the victim flies
    credit(vic, by);
    if (!again) {
      const zone = !vic.hero ? 1 : met > 0.6 ? F.tailTake : met < -0.6 ? F.noseTake : 1; dentAt(vic, c.point, dir.x, dir.y, dir.z, force * zone); vic.stun = Math.max(vic.stun, clamp(eff * 0.022, 0.08, 0.7) * (vic.hero ? F.shock : 1));
      const ramAlong = LVa.x * hx + LVa.z * hz, need = ramAlong * 1.02 + (closing > 6 ? 1.2 + Math.min(1.5, closing * 0.04) : 0.3), have = LVb.x * hx + LVb.z * hz;
      const nose = ram.driven && ramAhead > 0.6 ? 1 : 0.5, scoop = ram.geom.nose < 0.08 && ramAhead > 0.6 ? 1.6 : 1;
      if (under && ram.driven) { LVb.x = vic.preVel.x * 0.4 + hx * ramAlong * 0.25; LVb.z = vic.preVel.z * 0.4 + hz * ramAlong * 0.25; LVb.y = Math.min(0, vic.preVel.y); vic.body.setAngvel(set(AVa, 0, vic.preAng.y * 0.4, 0), true); }   // pressed to the road, four wheels go over it
      else if (leap) { LVb.x = vic.preVel.x * 0.35 + hx * ramAlong * 0.4; LVb.z = vic.preVel.z * 0.35 + hz * ramAlong * 0.4; LVb.y = OVER_NOSE.up * rng.range(0.9, 1.15); tumble(vic, hx, hz, 3.5, rng.range(-1.5, 1.5), 2); }                       // up the wedge and away over the roof
      else if (ram.hero && ram.driven && have < need && !(bulk && tough <= 1 && m2 > m1 * 3)) { LVb.x += hx * (need - have); LVb.z += hz * (need - have); }
      if ((under && ram.driven) || leap) { /* done */ } else if (vic.kind === 'traffic' && eff > 7) {
        // The fun part: up, over and round. Lighter cars fly higher. Rammers from behind lift the tail.
        const k = (eff - 6) * light * tough, high = F.lift * (ram.hero ? 1 : F.pile), lift = high * Math.min(ram.hero ? 12 : 6, k * (ram.hero ? 0.36 : 0.15) * nose * scoop * rng.range(0.75, 1.2));
        const off = ((c.point.x - vic.pos.x) * hz - (c.point.z - vic.pos.z) * hx) / vic.def.half.x;           // hit left or right of centre
        LVb.y = Math.max(LVb.y, 0) + lift;
        tumble(vic, hx, hz, Math.min(8, k * 0.27), clamp(off, -1.4, 1.4) * Math.min(7, k * 0.22) + rng.range(-1, 1) * Math.min(2.5, k * 0.09), Math.min(5, k * 0.15));
      } else if (vic.hero && vic.driven) {
        // A shove between racers: strong sideways, readable, never a random spin.
        const push = Math.min(9, eff * 0.32) * (vic.kind === 'player' ? 0.7 : 1) * F.shock; LVb.x += hx * push * light; LVb.z += hz * push * light; LVb.y = Math.min(LVb.y, vic.preVel.y + 1.5);
        vic.body.angvel(AVa); AVa.x *= 0.5; AVa.z *= 0.5; AVa.y = clamp(AVa.y, -3, 3); vic.body.setAngvel(AVa, true);
      }
      vic.body.setLinvel(LVb, true); if (vic.drifting) endDrift(vic, env, vic.speed);
    }

    // ---- wrecked, loose, or just bruised
    // (the car that wrecked you does not count as payback in the same crash)
    const payback = ram.kind === 'player' && ram.wrecked && (ram.wreckTime > 0.8 || vic.id !== ram.killer);
    let lim = vic.hero ? HERO_WRECK * (peers ? plate(vic) : vic.h.armour) * vic.up_armour * (vic.kind === 'player' ? F.thick : 1) : POD_WRECK * vic.h.armour;
    if (vic.hero) lim /= met > 0.6 ? F.tailTake : met < -0.6 ? F.noseTake : 1; const last = vic.hero ? 1 - F.frail * (1 - vic.health) : 1;
    if (payback) lim *= vic.hero ? 0.22 : 0.45;
    if (vic.mods.ram > 1 && ramAhead < 0.5) lim *= 3;
    if (!vic.wrecked) {
      if (eff > lim * last || (vic.kind === 'traffic' && vic.health - eff / lim * 0.6 <= 0)) { vic.killer = ram.id; wreck(vic, by, payback ? 'payback' : ram.hero ? 'ram' : 'pileup', force); }
      else { hurt(vic, eff / lim * 0.6, vic.hero ? 0.12 : 0.01); if (vic.kind === 'traffic' && eff > 3.5) loosen(vic, eff); }
    }
    if (closing > 2) impact(ram, vic, c.point, -dir.x, -dir.y, -dir.z, closing, force, by);
    // Traffic wedging a stopped racer: no lingering tyre lock.
    if (wasDriven && vic.driven && eff < 3) vic.stun = Math.min(vic.stun, 0.12);
  }
  /** From now on `ram` goes over or under `vic` without touching it again. A car thrown over the nose is solid again as soon as it has landed behind. */
  function pass(ram: Car, vic: Car, back: boolean): void {
    vic.collider.setCollisionGroups(phys.groups(OVER, Layer.ALL)); ram.collider.setCollisionGroups(phys.groups(Layer.VEHICLE, Layer.ALL & ~OVER)); if (back) flying.push({ v: vic, id: vic.id, t: OVER_NOSE.seconds }); else ram.ride = 1.5;
  }
  function solid(v: Car): void { v.collider.setCollisionGroups(phys.groups(Layer.VEHICLE, Layer.ALL)); }
  const flying: { v: Car; id: ActorId; t: number }[] = [];
  function landing(dt: number): void {
    for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i], v = f.v, here = ids.get(f.id) === v; if (here && ((f.t -= dt) > 0 || Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) < player.def.half.z + v.def.half.z + 1)) continue; flying.splice(i, 1); if (here && !v.flat) solid(v); }
  }
  /** DO NOT SMOKE: the player's tanker is gone, and so is everything near it. In the middle of a crash the detonator does this (modes/crash/run.ts). */
  let fuse: V3 | null = null;
  function bang(): void { const p = fuse!; fuse = null; if (g.harm) g.harm.blast(p, TANK.radius, TANK.power, player.id, { kind: 'tanker', size: 'XL' }); else phys.explode(p, TANK.radius, TANK.power, player.id); g.fx?.burst('shockwave', p, { power: 2 }); g.props?.smashInRadius?.(p, TANK.radius * 0.8, 18, player.id); }

  /** Throw a car about: tip = tail up over the nose along (hx, hz), yaw = spin, roll = random twist. rad/s. */
  function tumble(v: Car, hx: number, hz: number, tip: number, yaw: number, roll: number): void {
    const k = env.feel.spin; v.body.angvel(AVa); tip *= k * rng.range(0.6, 1.15); roll *= k * rng.range(-1, 1); yaw *= k;
    AVa.x += hz * tip + hx * roll; AVa.y += yaw; AVa.z += -hx * tip + hz * roll; v.body.setAngvel(AVa, true);
  }
  /** A racer that just wrecked against something solid: stops, climbs, goes over. */
  function crash(v: Car, nx: number, nz: number, tx: number, tz: number, hit: number): void {
    const big = clamp(1500 / v.h.mass, 0.4, 1.2), out = 1.5 + hit * 0.07; v.body.linvel(LVa);
    LVa.x = tx * 0.8 + nx * out; LVa.z = tz * 0.8 + nz * out; LVa.y = Math.max(LVa.y, 0) + clamp(hit * 0.16, 2.5, 8) * big * env.feel.lift; v.body.setLinvel(LVa, true); copy(v.vel, LVa);
    tumble(v, -nx, -nz, clamp(hit * 0.13, 2, 6.5) * big, rng.range(-1, 1) * 2.5, clamp(hit * 0.1, 1, 4) * big);
  }
  function loosen(v: Car, eff: number): void {
    if (v.loose) return; v.loose = true; v.stun = Math.max(v.stun, clamp(eff * 0.03, 0.2, 0.8)); v.rig.indicator = 2; v.rig.brakeLight = false; v.restT = 0;
  }

  // ------------------------------------------------------------------ car against everything else
  function hitOther(v: Car, o: ColliderRef, c: Contact, s: number): void {
    const n = c.normal, nx = n.x * s, ny = n.y * s, nz = n.z * s;                                          // from the thing into the car
    let k = 1, by: ActorId = 0, cause: EventMap['wreck']['cause'] = 'wall';
    if (o.kind === 'debris') { k = 0.16; by = o.until > now() ? o.instigator : 0; cause = 'pileup'; }
    else if (o.kind === 'setpiece') { by = o.instigator; cause = 'setpiece'; k = by && by !== v.id ? 1 : 0.6; }
    else if (o.kind === 'prop') k = 0.4;
    else return;                                                                                         // the world is measured in worldHit
    // A driven racer against something that stands still: hitWall deals with that, once.
    if (v.hero && v.driven && o.kind !== 'debris' && c.speed < 3 - (v.preVel.x * nx + v.preVel.y * ny + v.preVel.z * nz)) return;
    const eff = c.speed * k; if (eff < 2.5) return;
    if (by && by !== v.id) credit(v, by);
    if (o.kind === 'debris' || o.kind === 'setpiece') if (v.instigator && v.instigatorUntil > now()) o.instigator = o.instigator || creditOf(v);
    v.sinceHit = 0; dentAt(v, c.point, nx, ny, nz, clamp(eff / 13, 0, 3), -1); v.stun = Math.max(v.stun, clamp(eff * 0.012, 0, 0.4));
    impact(v, null, c.point, nx, ny, nz, c.speed, eff / 13, by || creditOf(v));
    if (v.wrecked) return;
    if (o.kind === 'setpiece' && ny < 0.6 && eff > (v.hero ? 24 * v.h.armour : 10)) wreck(v, by, cause, eff / 12);
    else { hurt(v, eff / 90, v.hero ? 0.12 : 0.01); if (v.kind === 'traffic' && eff > 4) loosen(v, eff); }
  }

  phys.onContact((c) => {
    const a = c.a, b = c.b;
    if (a.kind === 'vehicle') { if (b.kind === 'vehicle') hitCars(a.vehicle as Car, b.vehicle as Car, c); else hitOther(a.vehicle as Car, b, c, 1); }
    else if (b.kind === 'vehicle') hitOther(b.vehicle as Car, a, c, -1);
  });

  // ---- walls and ground. Contact START events are not enough (one big mesh can be floor and wall), so every step in
  // which the solver changed a car's speed we look at its contacts.
  const wall = { found: false, vn: 0, n: v3(), p: v3(), floor: 0 }, mn = v3(), mp = v3(), mw = v3(), scrape: EventMap['scrape'] = { v: null!, point: v3(), speed: 0 };
  let polled: Car = null!, polledOther: import('@dimforge/rapier3d-compat').Collider = null!;
  const onManifold = (m: any, flipped: boolean) => {
    // Not the solver contacts: Rapier reports none of those for triangle meshes. The car is always the convex shape, so its own points are safe to use.
    const cnt: number = m.numContacts(); if (!cnt) return;
    const q = m.normal(mn), k = flipped ? 1 : -1, nx = q.x * k, ny = q.y * k, nz = q.z * k; let x = 0, y = 0, z = 0, near = 0;
    for (let i = 0; i < cnt; i++) {
      if (m.contactDist(i) > 0.06) continue; const p = flipped ? m.localContactPoint2(i, mp) : m.localContactPoint1(i, mp); if (!p) continue;
      rotate(mw, polled.rot, p); x += mw.x + polled.pos.x; y += mw.y + polled.pos.y; z += mw.z + polled.pos.z; near++;
    }
    if (!near) return;
    const pv = polled.preVel, vn = -(pv.x * nx + pv.y * ny + pv.z * nz);
    // The road itself. Big meshes sometimes report a tilted normal for it, so anything as low as the floor pan counts too.
    const low = polled.driven && polled.grounded > 1 && ny > 0.12 && (x / near - polled.pos.x) * polled.up.x + (y / near - polled.pos.y) * polled.up.y + (z / near - polled.pos.z) * polled.up.z < (polled.geom.clear * 0.5 + 0.06) * polled.scaleNow;
    if (ny > 0.62 || low) { wall.floor = Math.max(wall.floor, vn); if (!polled.driven && vn > wall.vn && !wall.found) { wall.vn = vn; set(wall.n, nx, ny, nz); set(wall.p, x / near, y / near, z / near); } return; }
    if (!wall.found || vn > wall.vn) { wall.found = true; wall.vn = vn; set(wall.n, nx, ny, nz); set(wall.p, x / near, y / near, z / near); }
  };
  const onOther = (o: import('@dimforge/rapier3d-compat').Collider) => {
    const ref = phys.ref(o.handle); if (!ref || ref.kind === 'vehicle' || ref.kind === 'debris') return;
    polledOther = o; phys.world.contactPair(polled.collider, o, onManifold);
  };

  function worldHit(v: Car, dt: number): void {
    const pv = v.preVel, gy = phys.gravity * v.gravNow * dt, dx = v.vel.x - pv.x, dy = v.vel.y - pv.y + gy, dz = v.vel.z - pv.z, dv = dx * dx + dy * dy + dz * dz;
    if (v.touching > 0) v.touching -= dt;
    if (v.scrapeT > 0) v.scrapeT -= dt; if (v.worldHitT > 0) v.worldHitT -= dt;
    if (dv < 0.0009 || (!v.hero && dv < (v.driven ? 9 : 0.5))) return;
    wall.found = false; wall.vn = 0; wall.floor = 0; polled = v; phys.world.contactPairsWith(v.collider, onOther);
    if (wall.found || wall.floor > 0) v.touching = 0.12;
    if (!v.driven) {                                                                                      // tumbling: bangs and dents
      if (wall.vn > 4 && v.worldHitT <= 0) {
        const f = wall.vn / 15, n = wall.n; v.worldHitT = 0.16; dentAt(v, wall.p, n.x, n.y, n.z, Math.min(1.6, f * 0.8), -1); impact(v, null, wall.p, n.x, n.y, n.z, wall.vn, f, creditOf(v));
        if (!v.wrecked && wall.vn > POD_WRECK * 1.1) wreck(v, v.instigatorUntil > now() ? v.instigator : 0, 'wall', f);
      } else if (v.speed > 6 && v.scrapeT <= 0 && v.touching > 0) { v.scrapeT = 0.05; scrape.v = v; copy(scrape.point, wall.vn > 0 ? wall.p : v.pos); scrape.speed = v.speed; ev.emit('scrape', scrape); }
      return;
    }
    // Roof or door slammed into the ground hard: it counts as a crash, landing on the wheels does not.
    if (wall.floor > 17 && v.up.y < 0.3) { recordDent(v, 0, v.geom.clear + v.def.half.y * 2, v.def.half.z * 0.1, 0, -1, 0, 1 / Math.sqrt(v.h.armour * v.up_armour)); recordWear(v, 0, 0, 0, v.up.y, 1 / Math.sqrt(v.h.armour * v.up_armour), dmg); wreck(v, v.instigatorUntil > now() ? v.instigator : 0, 'fall', wall.floor / 14); return; }
    if (wall.floor > 0 && v.grounded > 1) floorScrape(v);
    if (!wall.found) return;
    if (!v.hero) { if (wall.vn > 7) { dentAt(v, wall.p, wall.n.x, 0, wall.n.z, wall.vn / 16, -1); impact(v, null, wall.p, wall.n.x, wall.n.y, wall.n.z, wall.vn, wall.vn / 14, creditOf(v)); loosen(v, wall.vn); } return; }
    hitWall(v, wall.vn, wall.n, wall.p);
  }

  /** The belly touched the road while the wheels carry the car: the springs own this, the collider must not kick or brake it. */
  function floorScrape(v: Car): void {
    const pv = v.preVel, pa = v.preAng, b = v.body;
    if (!wall.found) { v.vel.x = pv.x; v.vel.z = pv.z; } v.vel.y = clamp(v.vel.y, pv.y - 1, Math.max(pv.y, 0) + 0.6); b.setLinvel(v.vel, true);
    set(v.ang, pa.x * 0.8, wall.found ? v.ang.y : pa.y, pa.z * 0.8); b.setAngvel(v.ang, true);
  }
  /**
   * The blunt end of a rail, a pillar, the corner of a house: the car meets it with one shoulder and there is free road right beside it. Then it
   * glances off and keeps most of its speed, instead of standing still from 200 km/h. Not in the arena and not in the run-up to a crash.
   */
  function glance(v: Car, sp: number): boolean {
    const F = env.feel; if (!v.driven || F === FEEL.crash || F === FEEL.arena || v.grounded < 2 || (v.instigatorUntil > now() && v.sinceHit < 1.6)) return false; /* somebody pushed it in there: that is their point */ const pv = v.preVel, dx = pv.x / sp, dz = pv.z / sp, rx = -dz, rz = dx, hw = v.def.half.x + 0.12, free = (at: number): boolean => { for (const o of [-hw, 0, hw]) for (const y of [0.5, v.def.half.y * 1.6]) /* v.pos is on the ground */ { set(AH, v.pos.x + rx * (at + o), v.pos.y + y, v.pos.z + rz * (at + o)); set(RP.dir, dx, clamp(pv.y / sp, -0.3, 0.3), dz); const h = phys.ray(AH, RP.dir, 9, Layer.WORLD | Layer.SETPIECE); if (h && h.normal.y < 0.6) return false; /* a road that climbs is no obstacle */ } return true; };
    set(AH, v.pos.x, v.pos.y + 0.8, v.pos.z); set(RP.dir, dx, 0, dz); if (phys.ray(AH, RP.dir, 6, Layer.SETPIECE)) return false; // what has just come down is meant to be hit
    for (const d of [0.35, 0.7, 1.05, 1.4, 1.8, 2.2]) for (const s of [1, -1]) {
      if (!free(d * s)) continue; set(AH, v.pos.x, v.pos.y + 0.7, v.pos.z); set(RP.dir, rx * s, 0, rz * s); if (phys.ray(AH, RP.dir, hw + d + 0.1, Layer.WORLD | Layer.SETPIECE)) continue;
      const x = v.pos.x + rx * s * d, z = v.pos.z + rz * s * d; set(AH, x, v.pos.y + 1.4, z); set(RP.dir, 0, -1, 0); const floor = phys.ray(AH, RP.dir, 2.6, Layer.WORLD); if (!floor || floor.normal.y < 0.75 || Math.abs(1.4 - floor.dist) > 0.6) continue; // on the same road, not into the slope beside it
      v.body.setTranslation({ x, y: v.pos.y + 1.4 - floor.dist + 0.05, z }, true); v.body.setLinvel({ x: pv.x * 0.84 + rx * s * 2.5, y: Math.min(pv.y, 1), z: pv.z * 0.84 + rz * s * 2.5 }, true); v.body.setAngvel({ x: 0, y: v.preAng.y * 0.5, z: 0 }, true);
      v.vel.x = pv.x * 0.84; v.vel.z = pv.z * 0.84; v.stun = Math.max(v.stun, 0.08); return true;
    } return false;
  }
  /** A driven car meets something solid. Shallow: slide along it. Steep and fast: wreck. Never stick. */
  function hitWall(v: Car, vn: number, n: V3, p: V3): void {
    const hl = Math.hypot(n.x, n.z) || 1, nx = n.x / hl, nz = n.z / hl, pv = v.preVel, sp = Math.hypot(pv.x, pv.z), inx = -(pv.x * nx + pv.z * nz);
    copy(v.wallN, n); v.wallN.x = nx; v.wallN.y = 0; v.wallN.z = nz; if (v.wallT <= 0) v.wallSide = 0; v.wallT = 0.22; if (v.hand > 0) { if (v.clock - v.wallAt > 1) v.wallIn = noseIn(v); v.wallAt = v.clock; const b = bent(v); if (b > 0) { v.body.angvel(AVa); AVa.y *= 1 - b; v.body.setAngvel(AVa, true); } }
    const tx = pv.x + nx * inx, tz = pv.z + nz * inx, ts = Math.hypot(tx, tz);                                // speed along the wall
    const steep = sp > 1 ? inx / sp : 1, shoved = v.instigatorUntil > now() && v.sinceHit < 1.6, tough = Math.max(1, v.mods.ram);
    if (inx > 13 && steep > 0.6 && glance(v, sp)) { if (v.worldHitT <= 0) { v.worldHitT = 0.2; dentAt(v, p, nx, 0, nz, 0.9, -1); hurt(v, 0.08, 0.12); impact(v, null, p, nx, 0, nz, Math.min(inx, 14), 0.9, creditOf(v)); } v.wallT = 0; return; }
    if (inx > 2.2) {
      const lim = WALL_WRECK * env.feel.wall * v.h.armour * v.up_armour * tough * (shoved ? 0.62 : 1) * (v.kind === 'rival' ? 1.15 : v.kind === 'player' ? 1.2 : 1);
      const f = inx / 14 / tough;
      if (v.worldHitT <= 0) { v.worldHitT = 0.12; dentAt(v, p, nx, 0, nz, clamp(f * (0.35 + steep * 0.75), 0, 3), -1); hurt(v, inx * steep / (lim * 3.2), 0.12); impact(v, null, p, nx, 0, nz, inx, f, creditOf(v)); v.sinceHit = Math.min(v.sinceHit, inx > 8 ? 0 : 99); }
      if (inx > lim && steep > (shoved ? 0.3 : v.kind === 'player' ? 0.68 : 0.53) && !has(v, 'vault')) { wreck(v, shoved ? v.instigator : 0, 'wall', f); crash(v, nx, nz, tx, tz, inx); return; }
      if (v.drifting) endDrift(v, env, sp);
      // Redirect: keep what runs along the wall, give a small push off it.
      const keep = 1 - Math.min(0.35, 0.0045 * inx * (0.4 + steep) * (v.hand > 0 ? 1 + 2 * idle(v) : 1) /* by hand with the thumb in the middle the wall takes three times as much */) * env.feel.shock, out = Math.min(4.5, 0.6 + inx * 0.1) * Math.max(1, v.mods.bounce * 0.8);
      v.body.linvel(LVa); LVa.x = tx * keep + nx * out; LVa.z = tz * keep + nz * out; LVa.y = Math.min(LVa.y, pv.y + 1); v.body.setLinvel(LVa, true); copy(v.vel, LVa);
      v.body.angvel(AVa); AVa.x *= 0.4; AVa.z *= 0.4; AVa.y *= steep > 0.75 ? 0.6 : 0.25; v.body.setAngvel(AVa, true);
      v.stun = Math.max(v.stun, steep > 0.6 ? clamp(inx * 0.012, 0, 0.35) * env.feel.shock : 0);
    }
    if (ts > 5 && v.scrapeT <= 0) { v.scrapeT = 0.03; v.rig.scratch = Math.min(1, v.rig.scratch + 0.004); scrape.v = v; copy(scrape.point, p); scrape.speed = ts; ev.emit('scrape', scrape); }
  }

  // ------------------------------------------------------------------ explosions (physics already pushed the bodies)
  /** A blast never takes the car away from somebody who still drives it: so much of its health at once, so much in five seconds, and nothing below the last bit. In Crash Mode the old rules hold (physics.gentle). */
  const BLAST = { once: 0.12, all: 0.25, secs: 5, floor: 0.15, stun: 0.25, dent: 0.9 }, singed = new WeakMap<Car, { t: number; x: number }[]>();
  function singe(v: Car, x: number): void {
    let L = singed.get(v); if (!L) singed.set(v, (L = [])); const t = now(); let sum = 0, w = 0; for (const q of L) if (t - q.t < BLAST.secs && q.t <= t) { L[w++] = q; sum += q.x; } L.length = w;
    x = Math.min(x, BLAST.once, BLAST.all - sum, v.health - BLAST.floor); if (x > 0) { L.push({ t, x }); v.health -= x; }
  }
  ev.on('explosion', (e) => {
    const rough = !(phys as { gentle?: number }).gentle, cause = e.kind === 'rocket' || e.kind === 'ball' || e.kind === 'finale' ? 'weapon' /* also on the way to a crash site, where the old rules hold */ : rough || e.kind === 'setpiece' ? 'setpiece' : 'blast';
    for (const v of list) {
      if (v.id === e.spare) continue;
      const dx = v.pos.x - e.pos.x, dy = v.pos.y + 0.6 - e.pos.y, dz = v.pos.z - e.pos.z, d = Math.hypot(dx, dy, dz); if (d > e.radius) continue;
      const k = (1 - d / e.radius) * e.power, l = d || 1; if (k < 1.5) continue; const soft = !!(phys as { spares?(v: Vehicle): boolean }).spares?.(v), lim = v.hero ? 17 * Math.sqrt(v.h.armour) * (v.kind === 'player' ? 1.3 : 1) : 6 * v.h.armour;
      credit(v, e.instigator); v.sinceHit = 0; v.stun = Math.max(v.stun, clamp(k * (soft ? 0.02 : 0.05), 0.1, soft ? BLAST.stun : 0.8)); v.body.wakeUp(); v.asleep = false;
      set(rel, v.pos.x - dx / l, v.pos.y + 0.6 - dy / l, v.pos.z - dz / l); dentAt(v, rel, dx / l, dy / l, dz / l, clamp(k / 7, 0, soft ? BLAST.dent : 2.5));
      if (soft) { singe(v, k / lim * 0.4); continue; }
      if (k > lim) wreck(v, e.instigator, cause, k / 9); else { hurt(v, k / lim * 0.4, v.hero ? 0.12 : 0.01); if (v.kind === 'traffic' && k > 2.5) loosen(v, k); }
    }
  });

  // ------------------------------------------------------------------ rescue
  function rescue(v: Car): void {
    let p: V3 = { x: v.pos.x, y: v.pos.y + 0.3, z: v.pos.z }, head = Math.atan2(-v.aimX, -v.aimZ);
    if (v.up.y > 0.4) head = Math.atan2(-v.fwd.x, -v.fwd.z);
    try { const r = g.world?.resetPoint(v.pos, head); if (r) { p = r.pos; head = r.heading; } } catch { /* world not ready yet */ }
    if (v.kind === 'player') auto = true; self.place(v, p, head, 10, true); auto = false;
  }
  let auto = false;
  /** Steering help: which way does the street run a moment ahead of the player? */
  const RP = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, AH = { x: 0, y: 0, z: 0 };
  function guide(v: Car): void {
    v.help = g.settings?.v?.steerHelp ? 1 : 0; v.roadH = NaN; hands(v); if (v.hand) { follow(v); return; } if (v.help && v.grounded > 0 && v.grounded < 3 && !v.wrecked) return; /* two wheels up for a moment, over a kerb or on the brakes: nothing is called off */ if (!v.help || !g.world?.nearestLane || v.wrecked || v.grounded === 0) { v.aboutH = NaN; const C = v.corner; if (v.help && C.booked && !v.wrecked && v.airTime < 1.5) return; /* a hop, somebody's MOON BOOTS: the order stands */ if (C.booked) lose(C, C.tx, C.tz, C.side); C.on = C.wait = C.booked = C.asks = false; C.held = C.settle = C.order = C.lock = 0; if (!v.help || v.wrecked) C.wild = false; return; }
    if (leaves(v)) { v.holdOn = 0; v.aboutH = NaN; return; } cornering(v); if (v.corner.settle > 0) { v.roadH = v.corner.h; return; }
    // waiting for the corner on the sign: along the planned way, whatever crosses it, a lane towards the inside at most
    const W = g.modes?.view?.road, B = v.corner; if (W && ((B.on && B.wait) || v.holdOn)) { v.roadH = W.h; const err = 0.12 * W.half + W.side * B.side; /* metres still to go sideways; a second or so for them, never faster than six a second: no swinging from kerb to kerb */ v.leanIn = clamp((err * 0.9) / Math.max(12, v.speed), -6 / Math.max(25, v.speed), Math.min(0.05 + 0.09 * Math.min(1, Math.abs(v.input.steer)), 6 / Math.max(25, v.speed))); return; }
    const t = 0.35; AH.x = v.pos.x + v.vel.x * t; AH.y = v.pos.y; AH.z = v.pos.z + v.vel.z * t; const n = g.world.nearestLane(AH, 9); if (!n) return;
    g.world.laneAt(n.lane, n.s, RP); const s = RP.dir.x * v.fwd.x + RP.dir.z * v.fwd.z < 0 ? -1 : 1; v.roadH = Math.atan2(-RP.dir.x * s, -RP.dir.z * s);
    const off = ((AH.x - RP.pos.x) * RP.dir.z - (AH.z - RP.pos.z) * RP.dir.x) * s; { /* one lane over at most, never across the middle into the others, and back from there */ const S = v.corner.side || 1, over = off * S; v.leanIn = s < 0 ? (S > 0 ? -0.08 : 0.05) : over > 1 ? 0 : 0.05 + 0.09 * Math.min(1, Math.abs(v.input.steer)); } if (Math.abs(off) > 1.5) v.roadH -= clamp((off - Math.sign(off) * 1.5) * 0.06, -0.24, 0.24); // off the lanes, on the pavement after a wide corner: back onto the road
  }
  /** Who drives? HANDS ON for a player on any device unless "Automatic driving" is on; robots, tests that steer through `override` and the drive behind the results keep the old rules. A change drops everything that was on order. */
  function hands(v: Car): void {
    const on = g.settings?.v?.autoDrive === false && !g.input?.override && (!g.modes || (!!g.playing && g.modes.view.phase !== 'outro')) ? 1 : 0; if (on === v.hand) return; v.hand = on; const C = v.corner; C.free = !!on;
    C.on = C.wait = C.booked = C.spent = C.asks = C.wild = C.lift = C.push = C.cut = false; C.held = C.order = C.settle = C.nheld = C.lost = C.slide = C.lock = C.calm = C.early = 0; C.tx = C.tz = Infinity; v.holdOn = 0; v.aboutH = NaN;
  }
  /**
   * HANDS ON, races and duels only, every third step: near the mouth of a street a turn that the thumb is holding by a third or more follows the arc of that street. Which one: that of the turn on the sign, otherwise the one the
   * wheel is right over for. Until the arc fits the thumb steers freely, nothing waits. Thumb back = gone, and nothing is stored.
   */
  function follow(v: Car): void {
    const C = v.corner, M = g.modes?.view, st = v.input.steer, a = Math.abs(st), side = st > 0 ? -1 : 1, G = (g.world as unknown as { graph?: LaneGraph }).graph, h = Math.atan2(-v.vel.x, -v.vel.z);
    if (!HAND.races || M?.mode !== 'race' || !v.help || !G || v.wrecked || v.grounded === 0 || a < 0.3 || v.speed < 8) { C.on = C.wait = C.spent = false; C.held = 0; return; }
    if (side !== C.side) { C.on = C.wait = C.spent = false; C.held = 0; if (!C.slide) C.side = side; } if (a > 0.7) C.held += 3;
    if (C.on && !C.wait) { if (C.caught > 24) { C.on = false; C.spent = true; } else if (!C.caught) bow(v, C, h); return; } if (C.spent) return;
    const T = (!M.compass && !M.around && M.turn ? M.turn : null) as Bend | null, asks = !!T && T.angle * side > LEAST && T.dist < 12 + v.speed * 0.6; if (!C.on && !asks && !(a > 0.7 && C.held >= 9)) return;
    if (C.on) { wait(v, C, h); return; } /* found, but the arc does not fit yet */
    if (findCorner(G, v.pos, h, v.speed, side, C, asks ? T!.angle : NaN, asks ? T!.dist : NaN, asks ? T : null) || (asks && fromBend(T, v.pos, h, v.speed, side, C))) { C.on = true; C.caught = C.line = C.inA = C.inB = C.nA = C.nB = C.settle = 0; C.r0 = C.r; }
  }
  /** Nothing solid between the car and a find, at the height of the bumper, and no step in the ground: gates stand in the gaps between houses, so a look past them says nothing. */
  function sees(v: Car, F: V3, l: number): boolean {
    if (Math.abs(F.y - v.pos.y) > 6) return false; if (l < 6) return true; AH.x = v.pos.x; AH.y = v.pos.y + 0.8; AH.z = v.pos.z; RP.dir.x = (F.x - v.pos.x) / l; RP.dir.y = (g.world.groundY(F.x, F.z) + 0.8 - AH.y) / l; RP.dir.z = (F.z - v.pos.z) / l; if (!Number.isFinite(RP.dir.y) || Math.abs(RP.dir.y) > 0.3) return false;
    const n = Math.hypot(1, RP.dir.y); RP.dir.x /= n; RP.dir.y /= n; RP.dir.z /= n; const w = g.physics.ray(AH, RP.dir, l - 2.5, Layer.WORLD | Layer.SETPIECE); return !w || w.normal.y >= 0.6;
  }
  /**
   * Out into the field, on purpose. Full lock held a good moment longer than an order takes, no corner to that side close by, and open ground there: no wall, no drop, no street. A find on that side with
   * nothing in between is reason enough half a second in, three quarters when the corner on the sign lies the same way, unless that one is only 40 m off. Free roam; in a race only where the car stands on grass or sand already.
   */
  function leaves(v: Car): boolean {
    const C = v.corner, M = g.modes?.view, st = v.input.steer, side = st > 0 ? -1 : 1, road = !!g.world.nearestLane(v.pos, 5) /* some of them are of sand and gravel as well */, soft = !road && !M?.road /* the river bed is the course, not the field */ && SOFT.has(v.surf[0]) && SOFT.has(v.surf[1]); if (!M || g.input?.override || !(M.mode === 'roam' || (M.mode === 'race' && soft)) || M.around || v.aboutH === v.aboutH /* TURN ROUND asks for full lock itself */) { C.wild = false; C.lock = 0; return false; }
    if (C.wild) { const k = road && Math.abs(st) < 0.12; C.calmT = k ? C.calmT + 0.05 : 0; if (C.calmT < 0.4) return true; C.wild = false; C.lock = 0; return false; }
    C.lock = Math.abs(st) > 0.8 && !(C.on && !C.wait) && C.settle <= 0 && (C.lock === 0 || Math.sign(C.lock) === side) && v.speed > 6 ? C.lock + 3 * side : 0; const t = Math.abs(C.lock); if (t < 30) return false;
    const T = M.turn && !M.compass ? M.turn : null, that = !!T && T.angle * side > LEAST; const F = (g.tasks as unknown as { collect?: { hunt?: { near: { item: { pos: V3 } } | null } } } | undefined)?.collect?.hunt?.near?.item?.pos, fx = F ? F.x - v.pos.x : 0, fz = F ? F.z - v.pos.z : 0, fd = Math.hypot(fx, fz), aside = !!F && fd < 90 && (fx * v.fwd.z - fz * v.fwd.x) * side > Math.max(3, fd * 0.08) && fx * v.fwd.x + fz * v.fwd.z > -fd * 0.2, find = aside && !(that && (T!.dist < 40 || t < 45 /* the usual thumb lets go a third of a second after green: until then it means the corner */)) && sees(v, F!, fd); /* the same thumb orders that corner in 0.4 seconds and lets go at green: only one that stays well after that means the field */ if (!find && (t < (!that ? 33 : C.booked ? 54 /* half a second after green: a slow thumb is not an order */ : 72 /* not green yet: they are still waiting for that */) || (that && T!.dist < Math.max(45, v.speed * 1.6)))) return false;
    // is there somewhere to go? The find itself, or a look at where full lock takes the car: 16 metres to the side
    if (!find) { const h = Math.atan2(-v.fwd.x, -v.fwd.z) + side * 0.75, dx = -Math.sin(h), dz = -Math.cos(h); AH.x = v.pos.x; AH.y = v.pos.y + 1; AH.z = v.pos.z; RP.dir.x = dx; RP.dir.y = 0; RP.dir.z = dz; const wall = g.physics.ray(AH, RP.dir, 24, Layer.WORLD | Layer.SETPIECE); if (wall && wall.normal.y < 0.6) return false;
      AH.x += dx * 23; AH.z += dz * 23; AH.y = v.pos.y; const y = g.world.groundY(AH.x, AH.z); if (!Number.isFinite(y) || Math.abs(y - v.pos.y) > 5 || g.world.nearestLane(AH, 3)) return false; }
    C.on = C.wait = C.booked = C.spent = C.asks = false; C.held = C.order = C.settle = C.nheld = C.lost = C.slide = C.lock = 0; C.tx = C.tz = Infinity; C.calmT = 0; C.calm = 0; C.wild = true; return true;
  }
  /** Nose against something and the engine pulls: nobody has to find reverse. The car backs off by itself, swings its nose to the open side and drives on. Under a second. */
  function unstick(v: Car): void {
    if (v.freeT > 0 || v.hand) return; /* by hand BRAKE is reverse, and the nose slides along a wall by itself (sim.ts alongWall) */ const I = v.input, pull = (I.throttle > 0.3 || v.boosting) && I.brake < 0.1; if (!v.help || !pull || v.wrecked || v.grounded < 2 || v.speed > 3 || v.up.y < 0.6 || g.input?.override || (g.modes?.view && g.modes.view.phase !== 'play')) { v.blockT = 0; return; }
    const f = v.fwd, fl = Math.hypot(f.x, f.z) || 1, hx = f.x / fl, hz = f.z / fl, ray = (x: number, z: number, len: number): number => { let d = len; for (const y of [0.45, v.def.half.y * 1.6]) /* v.pos is on the ground */ { AH.x = v.pos.x; AH.y = v.pos.y + y; AH.z = v.pos.z; RP.dir.x = x; RP.dir.y = f.y; RP.dir.z = z; const h = g.physics.ray(AH, RP.dir, len, Layer.WORLD | Layer.SETPIECE); if (h) d = Math.min(d, h.dist); } return d; };
    const long = v.def.half.z, shut = ray(hx, hz, long + 1.6) < long + 1.5 || v.touching > 0 || v.wallT > 0; v.blockT = shut ? v.blockT + 0.05 : 0; if (v.blockT < 0.35) return;
    const aim = g.modes?.view?.aim, st = I.steer, nose = Math.atan2(-hx, -hz); let best = -1e9; for (const a of [0.6, -0.6, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2]) {
      const h = nose + a, x = -Math.sin(h), z = -Math.cos(h), l = aim ? Math.hypot(aim.x - v.pos.x, aim.z - v.pos.z) || 1 : 1, k = ray(x, z, 9) - Math.abs(a) * 3.2 + (st * a < -0.2 ? 3 : 0) + (aim ? (3 * ((aim.x - v.pos.x) * x + (aim.z - v.pos.z) * z)) / l : 0); if (k > best) { best = k; v.freeH = h; } }
    v.freeBack = ray(-hx, -hz, long + 2.4) > long + 2.2; v.freeT = 0.85; v.blockT = 0;
  }
  /** Leaning on something heavy with the engine pulling: it gives way, and with boost it goes up. A lorry is no parking brake. */
  function shove(v: Car): void {
    const I = v.input; if (v.wrecked || v.grounded < 2 || v.speed > 14 || !(I.throttle > 0.3 || v.boosting) || I.brake > 0.1) { v.pushT = 0; return; } let any = false;
    for (const o of list) {
      if (o === v || !(o.kind === 'traffic' || o.wrecked)) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, on = dx * v.fwd.x + dz * v.fwd.z; if (on < 0.5 || Math.abs(o.pos.y - v.pos.y) > 2.5) continue;
      const c = Math.abs(o.fwd.x * v.fwd.x + o.fwd.z * v.fwd.z), s = Math.sqrt(Math.max(0, 1 - c * c)), side = Math.abs(dx * v.fwd.z - dz * v.fwd.x); if (on > v.def.half.z + o.def.half.z * c + o.def.half.x * s + 0.7 || side > v.def.half.x + o.def.half.x * c + o.def.half.z * s) continue;
      any = true; const to = o.vel.x * v.fwd.x + o.vel.z * v.fwd.z; if (to < v.speed + 3) { const m = o.h.mass * o.mods.mass * (v.boosting ? 26 : 13) * 0.05; credit(o, v.id); self.kick(o, { x: v.fwd.x * m, y: 0, z: v.fwd.z * m }); }
      if (v.boosting && !o.wrecked && v.pushT > 0.5) { wreck(o, v.id, 'ram', 1.3); v.pushT = 0; }
    }
    v.pushT = any ? v.pushT + 0.05 : 0;
  }
  /** The arrow points backwards and the wheel is right over: brake, spin round where the car stands, go. One and a half seconds, on any street. */
  function about(v: Car, side: number): boolean {
    const C = v.corner, to = g.modes?.view?.aim, nose = Math.atan2(-v.fwd.x, -v.fwd.z); if (v.aboutH === v.aboutH) { if (Math.abs(wrapPi(v.aboutH - nose)) < 0.4) { C.h = v.aboutH; C.settle = 42; C.spent = true; C.held = 0; v.aboutH = NaN; v.spinTurn = false; v.kickT = 0.8; v.kickA = 22; } return true; }
    if (!to || C.spent || C.held < 9 || v.boosting || g.modes?.view?.phase !== 'play') return false; const dx = to.x - v.pos.x, dz = to.z - v.pos.z, l = Math.hypot(dx, dz); if (l < 12 || (dx * v.fwd.x + dz * v.fwd.z) / l > -0.55) return false; const T = g.modes?.view?.turn; if (T && T.dist < 45 && T.angle * side > 0.5 && Math.abs(T.angle) < 2.3) return false;
    const n = g.world.nearestLane(v.pos, 12); let h = Math.atan2(-dx, -dz); if (n) { g.world.laneAt(n.lane, n.s, RP); const s = RP.dir.x * dx + RP.dir.z * dz < 0 ? -1 : 1, r = Math.atan2(-RP.dir.x * s, -RP.dir.z * s); if (Math.abs(wrapPi(r - nose)) > 1.6) h = r; } v.aboutH = h; v.aboutS = side; return true;
  }
  /** Corner help: the wheel right over near a crossing means that street. Runs every third step. Robots plan their own corners. */
  function cornering(v: Car): void {
    const C = v.corner, M = g.modes?.view, T = (M && !M.compass && !M.around && M.turn ? M.turn : null) as Bend | null, was = C.booked && !(C.on && !C.wait), wx = C.tx, wz = C.tz, ws = C.side; if (C.settle > 0) C.settle -= 3; if (C.lost > 0) C.lost -= 3; v.holdOn = 0;
    // the sign is yellow for this turn: it stays yellow until the turn is another one, also when braking brings the car back out of reach
    C.asks = !!T && (T.dist < reachOf(v.speed) || (C.asks && isTurn(C.ax, C.az, Math.sign(T.angle), T))); if (C.asks) { C.ax = T!.x ?? Infinity; C.az = T!.z ?? Infinity; }
    next(v, C, T, (M?.turn2 ?? null) as Bend | null); thumb(v, C, T); C.booked = C.held >= BOOK && (C.on || C.order > 0) && C.tx !== Infinity; if (!C.booked && !C.on) C.slide = 0;
    if (was && !C.booked && !(v.input.steer * ws > 0.2) && (!T || isTurn(wx, wz, ws, T))) lose(C, wx, wz, ws); // it was promised, the turn is still ahead, and the driver has not taken it back
  }
  /** While the car goes round one corner the thumb may be held for the one after it. That order is noted here and becomes the order as soon as the first corner is done. */
  function next(v: Car, C: Corner, T: Bend | null, after: Bend | null): void {
    const st = v.input.steer, h = Math.atan2(-v.vel.x, -v.vel.z), round = C.on && !C.wait; if (!C.booked) C.fresh = false; else if (Math.abs(st) < 0.2) C.fresh = true; if (!round && C.settle <= 0 && !C.spent || C.tx === Infinity || g.input?.override) { C.nheld = 0; C.nx = Infinity; return; }
    const mine = !!T && isTurn(C.tx, C.tz, C.side, T), N = mine ? after : T; if (!N || N.x === undefined || N.z === undefined || Math.abs(N.angle) < LEAST || N.dist > 150) return; const side = Math.sign(N.angle);
    if (C.nx !== Infinity && !isTurn(C.nx, C.nz, C.ns, N)) { C.nheld = 0; C.nx = Infinity; }
    if (-st * side > ENOUGH && (side !== C.side || C.fresh)) { C.nx = N.x; C.nz = N.z; C.ns = side; C.nheld += 3; }
    if (mine || C.nheld <= 0 || C.slide || (round && !C.caught && Math.abs(wrapPi(C.h - h)) > 0.2)) return; // the first one first
    C.on = C.wait = C.spent = C.fresh = false; C.held = C.nheld; C.side = C.ns; C.tx = C.nx; C.tz = C.nz; C.caught = C.waited = C.settle = C.blind = C.nheld = 0; C.nx = Infinity; C.order = C.held >= BOOK ? 720 : 0; C.tau = 9; C.asks = true; C.ax = C.tx; C.az = C.tz;
  }
  /** The thumb in the arc of a booked corner: the line. Before the arc the other way takes the order back; in the arc it means the outside. */
  function steers(v: Car, C: Corner, h: number): void {
    const st = v.input.steer, rest = Math.abs(wrapPi(C.h - h)), to = C.nheld > 0 && C.ns !== C.side ? 0 : C.fresh ? clamp(-st * C.side * 1.2, -1, 1) : 0; C.line += (to - C.line) * 0.3; if (rest > apexOf(C)) { C.nA++; C.inA += Math.max(0, C.line); } else { C.nB++; C.inB += Math.max(0, C.line); }
  }
  function bow(v: Car, C: Corner, h: number): void { const r = arcNow(C, v.pos, h, v.speed), q = C.line ? arcNow(C, v.pos, h, v.speed, C.line) : r; if (r > 0) C.r0 = r; if (q > 0) C.r = q; }
  function lose(C: Corner, x: number, z: number, side: number): void { C.on = C.wait = C.booked = C.spent = false; C.held = C.order = C.slide = 0; C.tx = x; C.tz = z; C.side = side; C.lost = 54; }
  function thumb(v: Car, C: Corner, T: Bend | null): void {
    let st = v.input.steer; if (C.order > 0) { C.order -= 3; C.blind = T ? 0 : C.blind + 3; if (T ? !isTurn(C.tx, C.tz, C.side, T) : C.blind > 45) C.order = 0; /* a sign that is empty for a moment takes nothing back */ else if (Math.abs(st) < 0.2 && !C.on) st = -C.side * 0.5; } /* the thumb may go: the order stands */ if (C.nheld > 0 && C.on && !C.wait) st = 0; /* it is held for the next corner, not against this one */ const side = st > 0 ? -1 : 1, G = (g.world as unknown as { graph?: LaneGraph }).graph;
    /* the thumb points towards the turn on the sign: that is an order for that turn, however far it is, and half a thumb is meant as a whole one. Streets and alleys before it do not count, unless the driver brakes for one */
    const asks = !!T && T.angle * side > LEAST && T.dist < 330 && (C.asks || !!v.corner.order || !((g.input?.drive?.brake ?? 0) > 0.3)), lo = asks ? ENOUGH : 0.4;
    if (!G || g.input?.override) { C.on = C.wait = C.booked = false; C.order = 0; v.aboutH = NaN; return; }
    const h = Math.atan2(-v.vel.x, -v.vel.z), other = side !== C.side && Math.abs(st) > 0.2, arc = C.on && !C.wait && !C.caught && C.held >= BOOK, against = other && !arc; if (arc) steers(v, C, h); if (Math.abs(st) < lo || other) {
      if (v.aboutH === v.aboutH && Math.abs(wrapPi(v.aboutH - Math.atan2(-v.fwd.x, -v.fwd.z))) < 1 && Math.abs(st) < 0.4) { about(v, C.side); return; } // nearly round: it finishes that by itself
      // Held long enough towards the turn on the sign: that was an order. Letting go does not take it back, nor does BOOST: the car waits and turns by itself. Steering the other way does.
      if (C.on && !against && !C.caught && (C.held >= BOOK || C.nheld > 0) && v.fwdSpeed > 5 && (C.waited += 3) < 540) { if (C.wait) wait(v, C, h); else bow(v, C, h); return; }
      const rest = C.on ? Math.abs(wrapPi(C.h - h)) : 9;
      if (C.on && !against && !C.caught && rest < 1.2 && v.fwdSpeed > 5) { const r = arcNow(C, v.pos, h, v.speed); if (r > 0) C.r = r; return; } // let go half way round: it still wants that street
      if (C.on && rest < (against ? 0.6 : 1.2)) C.settle = 42; const kept = !C.on && !against && asks && C.held < BOOK ? ((C.slack += 3) < 36 ? C.held : Math.max(0, C.held - 3)) : 0; /* a thumb that was not over long enough does not begin at nothing: half a second long the plate stays as full as it was */ C.on = C.wait = C.spent = false; C.held = kept; C.caught = C.order = 0; C.side = side; v.aboutH = NaN; if (!C.booked) C.slide = 0; return;
    }
    if (C.spent && asks && T!.dist > 22 && Math.abs(wrapPi(C.h - h)) < 0.22) { C.spent = false; C.held = C.caught = C.waited = 0; } /* round the corner, and the thumb is held for the next one on the sign already: it counts from here */
    if (asks && !(C.on && !C.wait) && !isTurn(C.tx, C.tz, side, T!)) { if (C.on) { C.on = C.wait = false; C.held = 0; } C.order = 0; C.tx = T!.x ?? 0; C.tz = T!.z ?? 0; } /* another turn is on the sign: the order is for that one. A thumb that was over before the sign turned yellow has held already */
    if (!asks && !C.on) C.tx = C.tz = Infinity;
    if (Math.abs(st) > (asks ? ENOUGH : 0.7)) { C.held += 3; C.side = side; C.settle = 0; C.slack = 0; }
    if (C.on && (C.caught > (v.drifting ? 45 : 27) || (C.caught > 6 && v.boosting) || v.fwdSpeed < 5)) { C.on = C.wait = false; C.spent = true; C.settle = 24; }
    if (!C.on && about(v, side)) return;
    if (!C.on && !C.spent && C.held >= 6 && v.speed > 11 && v.speed < 85 && (findCorner(G, v.pos, h, v.speed, side, C, asks ? T!.angle : NaN, asks ? T!.dist : NaN, asks ? T : null) || (asks && fromBend(T, v.pos, h, v.speed, side, C)))) { C.on = true; C.caught = C.order = 0; C.line = C.inA = C.inB = C.nA = C.nB = 0; C.r0 = C.r; }
    if (!C.on && !C.spent && asks && C.held >= 6 && T!.dist > 14 && v.fwdSpeed > 9) { v.holdOn = 1; if (C.held >= BOOK && C.order <= 0) C.order = 720; } // the road bends before the crossing, or it is still too far: not into the shops, on along the road
    if (C.on && C.wait) { if ((C.waited += 3) > 540) { C.on = C.wait = false; C.spent = true; } else wait(v, C, h); }
    else if (C.on && !C.caught) bow(v, C, h);
  }
  /** On the way to the corner: is it time? Or is it too late, or does the car point there already? */
  function wait(v: Car, C: Corner, h: number): void { if (Math.abs(wrapPi(C.h - h)) < 0.3) { C.on = C.wait = false; C.held = 0; C.booked = false; } else if (ready(C, v.pos, h)) { if (gone(C, v.pos, h)) { C.on = C.wait = false; C.held = 0; } else C.wait = false; } }
  /**
   * Every step, before the tyres: DRIFT and BOOST on a booked corner. DRIFT in the window is the perfect drift, anywhere else an ordinary one; until then the button is
   * no brake. BOOST burns as long as the brakes can still make the corner, goes out by itself, and burns again on the way out.
   */
  /** By hand: seconds for which a press on DRIFT in the window still waits for the wheel. */ let slideT = 0;
  function pedals(v: Car, dt: number): void {
    const C = v.corner, I = v.input, down = I.drift, edge = down && !C.press; C.press = down; C.push = I.boost && I.brake < 0.1 && (v.boost > 0.03 || v.slipReady > 0 || v.freeShot > 0); if (v.wrecked || v.grounded === 0 && !C.booked) { C.slide = 0; return; }
    const M = g.modes?.view, T = (M && !M.compass && !M.around ? M.turn : null) as Bend | null;
    if (v.help && C.booked && v.stun <= 0.1) {
      const was = C.lift, narrow = C.ox * C.ox + C.oz * C.oz < 9, far = !C.on, sp = Math.max(8, v.speed); if (C.on && C.wait) { C.ahead = Math.max(0, C.ahead - v.speed * dt); C.tau = C.ahead / sp; } else if (far) C.tau = Math.max(2, (T?.dist ?? 99) / sp); else C.tau = Math.min(0, C.tau) - dt;
      if (C.early > 0) C.early--; if (edge && C.slide === 0 && C.caught === 0 && C.tau > WINDOW.from && Math.hypot(C.tx - C.ex, C.tz - C.ez) > 22) { C.early = 66; C.ex = C.tx; C.ez = C.tz; } /* the press was heard, but the ring was still wide: a word about it, once for each corner */ if (edge && C.slide === 0 && C.caught === 0) { C.slide = C.tau <= WINDOW.from && C.tau >= WINDOW.to && v.speed > 17 && v.grounded > 2 ? 2 : C.tau > 2.6 || C.tau < -0.5 || (C.tau < 0 && narrow) /* too late, and the street has two lanes: there is no room for a tail any more */ ? 0 : 1; if (C.slide) { C.v0 = v.speed; C.d0 = Math.max(0, C.ahead); C.t0 = 0; } }
      else if (I.drift && C.slide === 0 && C.on && C.caught === 0 && C.tau < 0.1 && C.tau > (narrow ? 0 : -0.3)) { C.slide = 1; C.v0 = v.speed; C.d0 = C.ahead; C.t0 = 0; } /* never let go of it: an ordinary one, every time */
      if (C.slide) C.t0 += dt; const rest = C.on ? wrapPi(C.h - Math.atan2(-v.vel.x, -v.vel.z)) * C.side : 9;
      C.lift = false; if (I.boost) { const ahead = far ? Math.max(0, (T?.dist ?? 0) - 12) : C.wait ? C.ahead : 0, lim = Math.sqrt((far ? C.calm || 27 : arcSpeed(v)) ** 2 + 2 * 20 * ahead); C.lift = C.on && !C.wait ? rest > apexOf(C) : v.speed > lim - (was ? 5 : 1.5); if (C.lift) I.boost = false; }
      if (C.slide === 2 && C.on && !C.wait && rest < 0.14) { paid(v, C, C.r * Math.abs(wrapPi(C.h - C.base))); C.slide = 0; } else if (C.slide === 1 && C.on && !C.wait && rest < 0.14) { v.kickT = 0.45; v.kickA = PERFECT.after; C.slide = 0; } else if (C.slide === 0 && C.on && !C.wait && C.nA && rest < 0.14) { const q = good(C); if (q > 0.15) { v.kickT = Math.max(v.kickT, 0.4); v.kickA = Math.max(PERFECT.line * q, v.kickT > 0.4 ? v.kickA : 0); } C.nA = 0; }
      if (C.wait || far || rest > 0.07) I.drift = false; // the slide is started by the corner, and the button is no brake here
      return;
    }
    C.lift = false; C.tau = 9; C.early = 0; if (T && Math.hypot((T.x ?? 0) - C.ex, (T.z ?? 0) - C.ez) > 22) C.ex = Infinity;
    { const t = T && T.dist > 0 ? T.dist / Math.max(8, v.speed) : 9; if (edge && t <= WINDOW.from && t >= WINDOW.to - 0.06) slideT = 0.4; else if (!down) slideT = 0; else if (slideT > 0) slideT -= dt; } // pressed in the window: it is the perfect one also when the thumb goes over a moment after it. DRIFT, THEN STEER is what the lesson says
    if (v.help && !v.hand && !g.input?.override && C.held > 0 && (v.holdOn > 0 || (C.on && C.wait))) { if (edge) C.held = Math.max(C.held, BOOK); I.drift = false; return; } // thumb and DRIFT together: there is no doubt what they want. And no brakes, no slide on the straight
    if (I.drift && !v.drifting && !v.driftHeld && Math.abs(I.steer) < 0.25 && I.brake < 0.1 && v.fwdSpeed > 14 && !g.input?.override) { I.drift = false; if (!I.boost && !v.hand) I.throttle = 0; return; } // DRIFT with the wheel straight and nothing booked: the car rolls until the wheel says where to. BRAKE is another button, and a press too much must not cost half the speed
    // Hands on, or steering without help: the same window, counted to the place where one turns in, for a press with the wheel over towards the turn
    if ((!v.help || v.hand) && C.slide) { C.t0 += dt; if (C.t0 > 0.5 && !v.drifting) { if (Math.abs(wrapPi(C.h - Math.atan2(-v.vel.x, -v.vel.z))) < 0.6) paid(v, C, 30); C.slide = 0; } else if (C.t0 > 4) C.slide = 0; return; }
    if ((v.help && !v.hand) || !T || g.input?.override) return; const side = Math.sign(T.angle);
    if (slideT > 0 && !v.drifting && Math.abs(T.angle) > 0.8 && I.steer * side < -0.28 && v.speed > 17) { slideT = 0; C.slide = 2; C.side = side; C.tx = T.x ?? 0; C.tz = T.z ?? 0; C.h = T.to ?? 0; C.v0 = v.speed; C.d0 = T.dist; C.t0 = 0; C.r = 16; /* what careful hands would make of it */ }
  }
  /** A perfect drift is through: a push, boost in the bar, and the word with the time it has won. */
  function paid(v: Car, C: Corner, arc: number): void {
    v.boost = Math.min(v.boostMax, v.boost + 0.12); v.kickT = 0.5; v.kickA = PERFECT.kick; const won = timeWon(C.v0, C.d0, arc, C.t0, v.speed, C.calm || cornerSpeed(C.r, env.feel.corner ** 2), v.h.accel, v.h.topSpeed, PERFECT.kick, cornerSpeed(C.r, env.feel.corner ** 2)); ev.emit('perfectDrift', { v, won: Math.max(0.1, won) });
  }
  /** "Hit any car to keep your multiplier" has to be possible: a wreck that is steered toward a car close by slides to it, also from a standstill. Not in Crash Mode, which has its own hand. */
  function lunge(v: Car, dt: number): void {
    const st = v.input.steer; if (!v.wrecked || v.wreckTime > 4 || Math.abs(st) < 0.3 || !(g.score as { chain?: { atRisk?: boolean } } | undefined)?.chain?.atRisk) return;
    const fx = v.aimX, fz = v.aimZ, sx = -fz * Math.sign(st), sz = fx * Math.sign(st); let best: Car | null = null, bd = 17;
    for (const o of list) { if (o === v || Math.abs(o.pos.y - v.pos.y) > 3) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d < bd && d > 1 && (dx * sx + dz * sz) / d > 0.2) { bd = d; best = o; } }
    if (!best) return; const dx = (best.pos.x - v.pos.x) / bd, dz = (best.pos.z - v.pos.z) / bd, to = v.vel.x * dx + v.vel.z * dz; if (to > 17) return; const m = v.h.mass * v.mods.mass * 26 * dt; self.kick(v, { x: dx * m, y: v.speed < 5 ? m * 0.35 : 0, z: dz * m });
  }
  function checkStuck(v: Car, dt: number): void {
    if (!v.hero) return;
    const bottom = floorY(v); if (v.pos.y < bottom) { if (v.kind === 'player' && !self.autoReset) { if (v.wrecked) return; const M = g.modes?.view?.mode; if (g.playing && M && M !== 'pileup') { v.fallen = true; return; } /* in a run the mode says where to: the nearest road may be a corner further on in a race, and outside the Bowl in the arena */ } rescue(v); return; }
    if (v.wrecked) return;
    const inp = v.input, wait = v.kind === 'player' ? 1.2 : 2.6;
    v.flipT = v.up.y < 0.4 && v.grounded < 2 && v.speed < 7 ? v.flipT + dt : 0;
    // On the roof, sliding or lying: after a good second of that it pops back onto its wheels and drives on. No reset, no repair.
    if (v.kind === 'player') { v.roofT = v.up.y < 0.25 && (v.touching > 0 || v.speed < 2) ? v.roofT + dt : 0; if (v.roofT > 1.1) { v.roofT = 0; const q = { x: 0, y: 0, z: 0, w: 1 }; quatFromHeading(q, Math.atan2(-v.vel.x, -v.vel.z)); v.body.setRotation(q, true); v.body.setTranslation({ x: v.pos.x, y: v.pos.y - v.def.half.y * (0.2 - v.up.y), z: v.pos.z }, true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true); v.body.setLinvel({ x: v.vel.x * 0.85, y: Math.max(1.5, v.vel.y), z: v.vel.z * 0.85 }, true); v.flipT = 0; return; } }
    const trying = inp.throttle > 0.3 || inp.brake > 0.3;
    v.stuckT = trying && v.speed < 1.4 && (v.touching > 0 || v.grounded < 3) ? v.stuckT + dt : Math.max(0, v.stuckT - dt * 2);
    if ((v.flipT > wait || v.stuckT > wait) && (v.kind !== 'player' || self.autoReset)) rescue(v);
  }
  const deep = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 } };
  /** Below this a car has fallen out of the world. */
  function floorY(v: Car): number {
    if ((frame + v.id) % 20) return v.pos.y < -400 ? 1e9 : -1e9;
    try {
      const y = g.world?.groundY(v.pos.x, v.pos.z); if (!Number.isFinite(y)) return -150; let floor = (y as number) - 12;
      if (v.pos.y < floor) { const w = g.world as unknown as { skyway?: { nearestLane(p: V3, d: number): { lane: Lane; s: number } | null; laneAt(l: Lane, s: number, o: { pos: V3; dir: V3 }): void } }, n = w.skyway?.nearestLane(v.pos, 14); if (n) { w.skyway!.laneAt(n.lane, n.s, deep); floor = Math.min(floor, deep.pos.y - 12); } } // tunnels and mines run far below the land
      return floor;
    } catch { return -150; }
  }

  /**
   * Nitro in races. HOLD = burn, let go = stop, and what is left stays in the bar. BRAKE and DRIFT put it out at once, but a BOOST pressed in the middle of a slide fires the car out of it, whether DRIFT is still held or not. The bar has three parts of
   * 2.4 s each; a full slipstream ring burns first and costs nothing. (sim.ts gives a burning car its extra push for as long as `shotT` runs, so all
   * this has to do is keep that alive for one more step at a time, and never let sim.ts see a fresh press of its own.)
   */
  const burst = new WeakMap<Car, { free: number; cold: number; /** BOOST came after DRIFT: it wins until one of them is let go. */ over: boolean; had: boolean }>();
  function nitro(v: Car, dt: number): void {
    let b = burst.get(v); if (!b) burst.set(v, (b = { free: 0, cold: 9, over: false, had: false })); const I = v.input, was = v.shotT > 0; if (!I.boost) b.over = false; else if (!b.had && (I.drift || v.drifting)) b.over = true; b.had = I.boost; if (!I.drift && !v.drifting) b.over = false; if (b.over && I.drift && v.boost > 0.03) { I.drift = false; v.driftHeld = true; } b.cold = was ? 0 : b.cold + dt;
    let on = I.boost && v.driven && v.stun < 0.3 && I.brake < 0.1 && !I.drift && (!v.drifting || b.over);
    if (on && !was && v.slipReady > 0) { v.slipReady = 0; b.free = SHOT.slipSeconds; v.slipsUsed++; } if (!on) b.free = 0;
    if (on && b.free > 0) b.free -= dt; else if (on && v.freeShot > 0) v.freeShot -= dt * burn(v); else if (on) { on = v.boost > (was ? 0 : 0.03); if (on) v.boost = Math.max(0, v.boost - (dt * SHOT.cost * burn(v)) / (SHOT.seconds * v.up_nitro)); }
    v.boostHeld = true; v.shotLen = 1; v.shotT = on ? dt * 2 : 0; if (!on || was) return; v.shotsFired++;
    if (b.cold > 1.2 && v.grounded > 1 && v.fwdSpeed > 2 && v.fwdSpeed < v.h.boostSpeed) { const kick = SHOT.kick * (has(v, 'hotstart') ? HOT.kick : 1); v.body.linvel(LVa); LVa.x += v.fwd.x * kick; LVa.z += v.fwd.z * kick; v.body.setLinvel(LVa, true); } // the kick in the back, but not for hammering the button
  }

  /** Slipstream for racers: works for everybody the same. */
  function drafting(): void {
    for (const v of list) {
      if (!v.hero) continue; let best = 0;
      if (v.driven && v.speed > 24) for (const o of list) {
        if (o === v || o.speed < 18) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, ahead = dx * v.fwd.x + dz * v.fwd.z; if (ahead < 4 || ahead > 32) continue;
        const side = Math.abs(dx * v.right.x + dz * v.right.z); if (side > 2.3 || Math.abs(o.pos.y - v.pos.y) > 2.5 || o.fwd.x * v.fwd.x + o.fwd.z * v.fwd.z < 0.8) continue;
        best = Math.max(best, (1 - (ahead - 4) / 30) * (1 - side / 3.1));
      }
      v.draft += (best - v.draft) * 0.3; if (!v.shotMode) continue;
      // in a race two seconds in somebody's wake load a free burst
      if (best > 0.12 && v.shotT <= 0 && v.slipReady <= 0) { v.slip += (0.1 / SHOT.slipCharge) * (0.75 + 0.6 * best) * (has(v, 'slipstream') ? DRAFT : 1); if (v.slip >= 1) { v.slip = 0; v.slipReady = SHOT.slipKeep; } } else v.slip = Math.max(0, v.slip - 0.06);
    }
  }

  // ------------------------------------------------------------------ the system
  function retire(v: Car): void {
    const i = list.indexOf(v); if (i < 0) return;
    list.splice(i, 1); ids.delete(v.id); v.boosting = false; v.drifting = false;
    v.body.setLinvel({ x: 0, y: 0, z: 0 }, false); v.body.setAngvel({ x: 0, y: 0, z: 0 }, false); v.body.setTranslation({ x: 0, y: -900, z: 0 }, false); v.body.setEnabled(false);
    let p = pool.get(v.def.id); if (!p) pool.set(v.def.id, (p = [])); p.push(v);
  }
  let player = create(g.save?.d?.car && DEFS[g.save.d.car] ? g.save.d.car : 'rivet', 'player', { x: 0, y: 0, z: 0 }, 0, { id: 1, glow: 0 });
  tune(player);

  self = {
    id: 'vehicles', list, get player() { return player; }, defs: DEFS, autoReset: true, stats,
    byId: (id) => ids.get(id),
    spawn: (defId, kind, pos, heading, opts) => create(defId, kind, pos, heading, opts),
    despawn(v) { if (v !== player) retire(v as Car); },
    /** The player's Vehicle OBJECT changes: always read `g.vehicles.player`, never keep it. */
    setPlayerCar(defId, o = {}) {
      if (!DEFS[defId]) return; const old = player, head = Math.atan2(-old.fwd.x, -old.fwd.z), look = { paint: old.paint, paint2: old.paint2, glow: old.glow, ...o };
      retire(old); player = create(defId, 'player', old.pos, head, { ...look, id: 1 }); player.boost = old.boost; player.boostMax = old.boostMax; player.wetGrip = old.wetGrip; tune(player);
    },
    place(v0, pos, heading, speed, repair) {
      if (![pos.x, pos.y, pos.z, heading, speed].every(Number.isFinite)) { console.warn('place: ignored a position that is not a number'); return; } // one bad number would poison the whole physics world
      const v = v0 as Car; tune(v); put(v, pos, heading, speed, repair); if (v.kind === 'player') ev.emit('playerReset', { instant: !auto });
    },
    wreck(v0, by, cause, force) {
      const v = v0 as Car; if (v.wrecked) return; wreck(v, by, cause, force); if (!v.wrecked) return; v.body.linvel(LVa);
      if (LVa.y < 1.5) { LVa.y = Math.max(LVa.y, 0) + (1.6 + force) * clamp(1500 / v.h.mass, 0.35, 1.2) * env.feel.lift; v.body.setLinvel(LVa, true); tumble(v, v.fwd.x, v.fwd.z, rng.range(-1.5, 2), rng.range(-2, 2), 2.5); }   // nobody hit it: it still has to look like something happened
    },
    damage(v0, point, d, force) {
      const v = v0 as Car; dentAt(v, point, d.x, d.y, d.z, force); hurt(v, force * 0.08 / (v.h.armour * v.up_armour), v.hero ? 0.12 : 0.01); v.body.wakeUp(); v.asleep = false;
    },
    repair(v0, amount) { const v = v0 as Car; if (v.wrecked) return; v.health = clamp01(v.health + amount); if (v.health > 0.98) clearDamage(v); },
    credit: (v, by) => credit(v as Car, by),
    kick(v0, j, at) {
      const v = v0 as Car; v.asleep = false; if (at) v.body.applyImpulseAtPoint(j, at, true); else v.body.applyImpulse(j, true);
      const dv = Math.hypot(j.x, j.y, j.z) / (v.h.mass * v.mods.mass); if (dv > 2) { v.stun = Math.max(v.stun, Math.min(0.5, dv * 0.03)); if (v.kind === 'traffic' && dv > 3) loosen(v, dv); }
    },
    nearby(pos, r, out) {
      out.length = 0; const r2 = r * r;
      for (const v of list) { const dx = v.pos.x - pos.x, dy = v.pos.y - pos.y, dz = v.pos.z - pos.z; if (dx * dx + dy * dy + dz * dz < r2) out.push(v); }
      return out;
    },
    fixedUpdate(dt) {
      const t0 = performance.now(); frame++; env.feel = feelNow(g); if (fuse) bang(); if (flying.length) landing(dt); if (frame % 6 === 0) { drafting(); const wet = g.sky?.w?.wet; if (wet !== undefined) for (const v of list) v.wetGrip = 1 - 0.35 * clamp01(wet); }
      if (frame % 3 === 0 && player) { guide(player); unstick(player); shove(player); } if (player?.wrecked) lunge(player, dt);
      for (let i = 0; i < list.length; i++) { const v = list[i]; if (v === player) pedals(v, dt); if (v.shotMode) nitro(v, dt); stepCar(v, env, dt); }
      stats.ms = performance.now() - t0;
    },
    postPhysics(dt) {
      const t0 = performance.now(); let awake = 0;
      for (let i = 0; i < list.length; i++) {
        const v = list[i]; readCar(v, dt); if (v.asleep) continue; awake++;
        if (v.hero || !v.driven) worldHit(v, dt);
        stepParts(v, dt, dmg);
      }
      for (let i = 0; i < list.length; i++) if (list[i].hero) checkStuck(list[i], dt);
      stats.awake = awake; stats.total = list.length; stats.ms += performance.now() - t0;
    },
    /** New run. Traffic and rivals are cleared by the modules that own them. */
    reset() {
      const m = player.mods; m.mass = m.scale = m.ram = m.bounce = m.gravity = 1; player.boost = 0; player.boostMax = 1; player.freeShot = 0; fuse = null; self.autoReset = true; tune(player);
    },
  };
  return self;
}
