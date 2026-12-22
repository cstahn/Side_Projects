/**
 * Every car in the game: size, weight, handling, price tag.
 *
 * Conventions
 *  - Mesh name in the car pack === def id. Forward is -Z, right is +X.
 *  - The body origin sits ON THE GROUND under the middle of the car (same origin as the mesh), so a car at rest on flat
 *    ground at height h has pos.y === h.
 *  - `half` is the collider half size; the box starts at GEOM.clear above the ground.
 *  - Racing v0.2 made every hero car faster, grippier and quicker to change lanes (about 10% speed, 13% grip and brakes); pods are unchanged.
 *  - Speeds are m/s (64 = 230 km/h), accelerations m/s^2. World gravity is 19, about 2 g.
 */
import type { HandlingDef, VehicleDef } from '../core/types';
import { TALENTS, type TalentId } from './talents';

/** Shape facts the sim needs that are not part of the shared contract. All metres, vehicle space. */
export interface Geom {
  zF: number; zR: number;        // axle positions
  clear: number;                 // underside of the collider above the ground
  belt: number;                  // 0..1 of collider height where the cabin starts
  roof: [number, number, number]; // roof half width (x of half.x), front z, rear z (x of half.z)
  nose: number;                  // 0..1 height of the nose edge (low = wedge that scoops)
  noseW: number;                 // width of the nose and tail relative to half.x
  leanRoll: number; leanPitch: number; // how much the body moves, 1 = normal
  tail: number;                  // how loose the rear feels: extra drift angle, radians
}

const H = (h: Partial<HandlingDef>): HandlingDef => ({
  mass: 1400, topSpeed: 63.8, boostSpeed: 88, accel: 13, boostAccel: 23.9, brake: 30.5, grip: 26, driftGrip: 27.7, steerRate: 1.95, steerHigh: 0.5,
  airControl: 5.6, suspStiff: 150, suspDamp: 15, suspRest: 0.34, comY: 0.44, armour: 1, shunt: 1, ...h,
});

export const GEOM: Record<string, Geom> = {};
export const DEFS: Record<string, VehicleDef> = {};

type Spec = Omit<VehicleDef, 'model' | 'wheelbase' | 'handling' | 'talent'> & { talent?: TalentId; handling: Partial<HandlingDef>; geom: Partial<Geom> & { zF: number; zR: number; clear: number } };
function def(s: Spec): void {
  const { geom, handling, talent, ...rest } = s;
  GEOM[s.id] = { belt: 0.55, roof: [0.68, -0.10, 0.50], nose: 0.30, noseW: 0.84, leanRoll: 1, leanPitch: 1, tail: 0, ...geom };
  DEFS[s.id] = { ...rest, ...(talent ? { talent: TALENTS[talent] } : {}), model: s.id, wheelbase: geom.zR - geom.zF, handling: H(handling) };
}

// ------------------------------------------------------------------ hero cars
def({
  id: 'rivet', name: 'RIVET', role: 'hero', talent: 'secondwind', best: 'Anything', blurb: 'Honest muscle. Does everything, complains about nothing.',
  half: { x: 0.95, y: 0.55, z: 2.3 }, track: 1.6, wheelRadius: 0.395, value: 2000, stats: { speed: 6, accel: 7, grip: 6, weight: 6 },
  handling: {}, geom: { zF: -1.40, zR: 1.38, clear: 0.28 },
});
def({
  id: 'pico', name: 'PICO', role: 'hero', talent: 'sideways', best: 'City circuits', blurb: 'Small, furious, fits through gaps that are not there.',
  half: { x: 0.84, y: 0.58, z: 1.78 }, track: 1.46, wheelRadius: 0.33, value: 1800, stats: { speed: 5, accel: 8, grip: 9, weight: 3 },
  handling: { mass: 940, topSpeed: 60.5, boostSpeed: 83.6, accel: 15.4, boostAccel: 26.2, brake: 35, grip: 32.8, driftGrip: 32.8, steerRate: 2.35, steerHigh: 0.64, airControl: 6.2, suspStiff: 210, suspDamp: 18, comY: 0.42, armour: 0.85, shunt: 0.75 },
  geom: { zF: -1.10, zR: 1.12, clear: 0.26, roof: [0.74, -0.28, 0.80], leanRoll: 0.7, leanPitch: 0.8, tail: -0.06 },
});
def({
  id: 'tusk', name: 'TUSK', role: 'hero', talent: 'bulldozer', best: 'Midnight Rush', blurb: 'A lifted pickup. Traffic is a suggestion.',
  half: { x: 1.02, y: 0.72, z: 2.5 }, track: 1.72, wheelRadius: 0.50, value: 2400, stats: { speed: 5, accel: 6, grip: 6, weight: 9 },
  handling: { mass: 2350, topSpeed: 60.5, boostSpeed: 83.6, accel: 11.8, boostAccel: 21.7, brake: 26, grip: 24.9, driftGrip: 24.9, steerRate: 1.55, steerHigh: 0.41, airControl: 4.3, suspStiff: 95, suspDamp: 11, suspRest: 0.5, comY: 0.62, armour: 1.45, shunt: 1.9 },
  geom: { zF: -1.55, zR: 1.55, clear: 0.50, roof: [0.74, -0.16, 0.24], leanRoll: 0.92, leanPitch: 1 },
});
def({
  id: 'vesper', name: 'VESPER', role: 'hero', talent: 'slipstream', best: 'Ring road races', blurb: 'Long, sleek, fastest thing in the bay. Do not breathe on it.',
  half: { x: 0.97, y: 0.48, z: 2.42 }, track: 1.64, wheelRadius: 0.37, value: 2600, stats: { speed: 9, accel: 7, grip: 6, weight: 5 },
  handling: { mass: 1260, topSpeed: 72.6, boostSpeed: 99, accel: 13.6, boostAccel: 26.2, brake: 31.6, grip: 26, driftGrip: 25.4, steerRate: 1.8, steerHigh: 0.45, airControl: 4.7, suspStiff: 190, suspDamp: 17, comY: 0.38, armour: 0.68, shunt: 0.8 },
  geom: { zF: -1.42, zR: 1.40, clear: 0.20, roof: [0.64, -0.02, 0.50], nose: 0.24, leanRoll: 0.75, leanPitch: 0.8, tail: 0.05 },
});
def({
  id: 'dunerat', name: 'DUNE RAT', role: 'hero', talent: 'goat', best: 'Dirt tracks', blurb: 'A roll cage with opinions. Happiest off the ground.',
  half: { x: 0.94, y: 0.62, z: 1.95 }, track: 1.68, wheelRadius: 0.45, value: 1900, stats: { speed: 6, accel: 8, grip: 7, weight: 4 },
  handling: { mass: 1000, topSpeed: 63.8, boostSpeed: 88, accel: 14.9, boostAccel: 25.1, brake: 29.4, grip: 28.2, driftGrip: 25.4, steerRate: 2.1, steerHigh: 0.53, airControl: 11.2, suspStiff: 80, suspDamp: 9.5, suspRest: 0.55, comY: 0.46, armour: 0.9, shunt: 0.8 },
  geom: { zF: -1.25, zR: 1.25, clear: 0.40, roof: [0.60, -0.18, 0.42], nose: 0.42, noseW: 0.6, leanRoll: 0.8, leanPitch: 0.6, tail: 0.12 },
});
def({
  id: 'ballast', name: 'BALLAST', role: 'hero', talent: 'vault', best: 'Demolition Arena', blurb: 'An armoured bank van. Buildings should be careful.',
  half: { x: 1.10, y: 1.00, z: 2.75 }, track: 1.84, wheelRadius: 0.46, value: 3000, stats: { speed: 4, accel: 4, grip: 5, weight: 10 },
  handling: { mass: 3800, topSpeed: 57.2, boostSpeed: 79.2, accel: 9.9, boostAccel: 18.8, brake: 23.7, grip: 23.2, driftGrip: 23.2, steerRate: 1.4, steerHigh: 0.39, airControl: 3.4, suspStiff: 125, suspDamp: 14, comY: 0.66, armour: 2.3, shunt: 3 },
  geom: { zF: -1.72, zR: 1.68, clear: 0.40, belt: 0.72, roof: [0.88, -0.40, 0.94], noseW: 0.92, leanRoll: 0.9, leanPitch: 0.8 },
});
def({
  id: 'switchblade', name: 'SWITCHBLADE', role: 'hero', talent: 'scoop', best: 'Three-star hunting', blurb: 'A flat wedge. Traffic goes over, not into.',
  half: { x: 0.98, y: 0.40, z: 2.38 }, track: 1.66, wheelRadius: 0.36, value: 2800, stats: { speed: 9, accel: 9, grip: 7, weight: 4 },
  handling: { mass: 1080, topSpeed: 71.5, boostSpeed: 96.8, accel: 16.5, boostAccel: 27.4, brake: 33.9, grip: 28.8, driftGrip: 26.6, steerRate: 2.05, steerHigh: 0.5, airControl: 5.2, suspStiff: 230, suspDamp: 19, comY: 0.32, armour: 0.8, shunt: 1.5 },
  geom: { zF: -1.36, zR: 1.40, clear: 0.22, nose: 0.05, noseW: 0.92, roof: [0.62, 0.02, 0.46], leanRoll: 0.55, leanPitch: 0.6 },
});
def({
  id: 'lastsupper', name: 'LAST SUPPER', role: 'hero', talent: 'sprinkles', best: 'Free Roam', blurb: 'An ice-cream truck. It has seen things.',
  half: { x: 1.05, y: 1.12, z: 2.6 }, track: 1.74, wheelRadius: 0.40, value: 2700, stats: { speed: 5, accel: 5, grip: 4, weight: 8 },
  handling: { mass: 2700, topSpeed: 60.5, boostSpeed: 82.5, accel: 11, boostAccel: 20.5, brake: 22.6, grip: 21.5, driftGrip: 23.7, steerRate: 1.65, steerHigh: 0.4, airControl: 3.8, suspStiff: 85, suspDamp: 8.5, suspRest: 0.42, comY: 0.62, armour: 1.5, shunt: 1.8 },
  geom: { zF: -1.55, zR: 1.50, clear: 0.34, belt: 0.62, roof: [0.90, -0.42, 0.96], noseW: 0.9, leanRoll: 1.05, leanPitch: 1, tail: 0.17 },
});
def({
  id: 'oldflame', name: 'OLD FLAME', role: 'hero', talent: 'hotstart', best: 'Duels and sprints', blurb: 'The engine is outside. So is the noise.',
  half: { x: 0.92, y: 0.55, z: 2.05 }, track: 1.44, wheelRadius: 0.40, value: 2300, stats: { speed: 8, accel: 10, grip: 4, weight: 3 },
  // a loose rocket: the hardest boost of all, thin tyres, and a tail that would like to lead
  handling: { mass: 1050, topSpeed: 66, boostSpeed: 97, accel: 16.8, boostAccel: 33, brake: 28, grip: 24.2, driftGrip: 23.6, steerRate: 2.1, steerHigh: 0.47, airControl: 5.2, suspStiff: 135, suspDamp: 12.5, comY: 0.44, armour: 0.75, shunt: 0.8 },
  geom: { zF: -1.35, zR: 1.30, clear: 0.26, roof: [0.62, 0.02, 0.52], nose: 0.45, noseW: 0.62, leanRoll: 0.95, leanPitch: 1.2, tail: 0.15 },
});
def({
  id: 'meter', name: 'FARE ENOUGH', role: 'hero', talent: 'rightofway', best: 'Side tasks', blurb: 'A taxi that has had enough.',
  half: { x: 0.92, y: 0.60, z: 2.35 }, track: 1.58, wheelRadius: 0.37, value: 2100, stats: { speed: 6, accel: 7, grip: 7, weight: 6 },
  // the turning circle of a cab, the brakes of somebody who has seen the fare
  handling: { mass: 1500, topSpeed: 62.7, boostSpeed: 86.5, accel: 13.6, boostAccel: 23.5, brake: 34, grip: 27.6, driftGrip: 28.4, steerRate: 2.3, steerHigh: 0.52, airControl: 5, suspStiff: 128, suspDamp: 13.5, comY: 0.46, armour: 1.15, shunt: 1.15 },
  geom: { zF: -1.36, zR: 1.36, clear: 0.28, leanRoll: 1.05, leanPitch: 1, tail: 0.04 },
});
def({
  id: 'towtruck', name: 'FINAL NOTICE', role: 'hero', talent: 'repossessed', best: 'Rivals and pursuit', blurb: 'It has come for your car. And for theirs.',
  half: { x: 1.06, y: 0.95, z: 2.95 }, track: 1.76, wheelRadius: 0.46, value: 2900, stats: { speed: 5, accel: 6, grip: 5, weight: 9 },
  // the crane sits behind the rear axle: heavy in the nose of others, a pendulum in the bend
  handling: { mass: 3100, topSpeed: 60.5, boostSpeed: 85, accel: 11.6, boostAccel: 22.5, brake: 25, grip: 24, driftGrip: 25, steerRate: 1.55, steerHigh: 0.4, airControl: 3.8, suspStiff: 105, suspDamp: 12, suspRest: 0.42, comY: 0.6, armour: 1.75, shunt: 2.4 },
  geom: { zF: -1.80, zR: 1.55, clear: 0.40, belt: 0.55, roof: [0.80, -0.44, 0.04], noseW: 0.9, leanRoll: 0.95, leanPitch: 1, tail: 0.10 },
});
def({
  id: 'highchair', name: 'HIGH CHAIR', role: 'hero', talent: 'upstairs', best: 'Arena, dirt tracks', blurb: 'You will not see them. You will feel them.',
  half: { x: 1.25, y: 1.05, z: 2.45 }, track: 1.90, wheelRadius: 0.85, value: 3100, stats: { speed: 4, accel: 6, grip: 5, weight: 10 },
  // soft and tall: it bounces, it climbs, it leans, and it lands on its feet
  handling: { mass: 4200, topSpeed: 58.8, boostSpeed: 81.5, accel: 12.2, boostAccel: 22, brake: 23, grip: 23, driftGrip: 23.4, steerRate: 1.6, steerHigh: 0.41, airControl: 6.8, suspStiff: 48, suspDamp: 5.8, suspRest: 0.95, comY: 0.95, armour: 1.9, shunt: 2.6 },
  geom: { zF: -1.55, zR: 1.55, clear: 0.75, belt: 0.60, roof: [0.72, -0.20, 0.30], nose: 0.45, noseW: 0.8, leanRoll: 0.52, leanPitch: 0.8, tail: 0.08 },
});
def({
  id: 'nightbus', name: 'NIGHT SERVICE', role: 'hero', talent: 'longvehicle', best: 'Crash Mode crossings', blurb: 'Eleven metres. Request stop.',
  half: { x: 1.25, y: 1.35, z: 5.20 }, track: 2.02, wheelRadius: 0.48, value: 3600, stats: { speed: 4, accel: 3, grip: 3, weight: 10 },
  // slow to turn, slower to stop, and nothing on wheels makes it do either
  handling: { mass: 8500, topSpeed: 56.5, boostSpeed: 78.5, accel: 9.4, boostAccel: 18.4, brake: 21, grip: 21.2, driftGrip: 21.6, steerRate: 1.25, steerHigh: 0.35, airControl: 2.2, suspStiff: 115, suspDamp: 13.5, suspRest: 0.36, comY: 0.8, armour: 2.8, shunt: 5 },
  geom: { zF: -3.55, zR: 2.80, clear: 0.32, belt: 0.7, roof: [0.92, -0.97, 0.97], nose: 0.10, noseW: 0.95, leanRoll: 0.85, leanPitch: 0.7, tail: 0.12 },
});
def({
  id: 'premium', name: 'PREMIUM', role: 'hero', talent: 'donotsmoke', best: 'Crash Mode gold', blurb: 'Ten metres of unleaded. Please do not smoke.',
  half: { x: 1.22, y: 1.40, z: 4.60 }, track: 2.02, wheelRadius: 0.54, value: 3800, stats: { speed: 4, accel: 3, grip: 3, weight: 10 },
  // full to the brim: the load arrives in the corner a moment after the lorry does
  handling: { mass: 9000, topSpeed: 57.2, boostSpeed: 80.5, accel: 9.1, boostAccel: 19, brake: 19.5, grip: 20.8, driftGrip: 21.2, steerRate: 1.2, steerHigh: 0.34, airControl: 2, suspStiff: 95, suspDamp: 10.5, suspRest: 0.38, comY: 0.88, armour: 2.4, shunt: 5 },
  geom: { zF: -3.30, zR: 2.60, clear: 0.36, belt: 0.6, roof: [0.72, -0.92, 0.95], nose: 0.10, noseW: 0.93, leanRoll: 0.95, leanPitch: 0.85, tail: 0.10 },
});

// ------------------------------------------------------------------ traffic pods (driverless)
const POD: Partial<HandlingDef> = { topSpeed: 30, boostSpeed: 30, accel: 6, boostAccel: 6, brake: 16, grip: 15, driftGrip: 8, steerRate: 1.5, steerHigh: 0.4, airControl: 0, suspStiff: 130, suspDamp: 14, suspRest: 0.3 };
const BIG: Partial<HandlingDef> = { ...POD, topSpeed: 25, boostSpeed: 25, accel: 3.6, boostAccel: 3.6, brake: 12, grip: 11, driftGrip: 7, steerRate: 0.9, steerHigh: 0.3, suspStiff: 140, suspDamp: 15 };
def({
  id: 'sedan', name: 'Sedan pod', role: 'traffic', half: { x: 0.89, y: 0.57, z: 2.25 }, track: 1.52, wheelRadius: 0.345, value: 500,
  handling: { ...POD, mass: 1300 }, geom: { zF: -1.32, zR: 1.32, clear: 0.28 },
});
def({
  id: 'hatch', name: 'City pod', role: 'traffic', half: { x: 0.85, y: 0.62, z: 1.80 }, track: 1.45, wheelRadius: 0.33, value: 400,
  handling: { ...POD, mass: 980, armour: 0.85 }, geom: { zF: -1.10, zR: 1.12, clear: 0.28, roof: [0.74, -0.20, 0.80] },
});
def({
  id: 'taxi', name: 'Cab pod', role: 'traffic', half: { x: 0.89, y: 0.57, z: 2.25 }, track: 1.52, wheelRadius: 0.345, value: 600,
  handling: { ...POD, mass: 1350, topSpeed: 33, boostSpeed: 33, accel: 7 }, geom: { zF: -1.32, zR: 1.32, clear: 0.28 },
});
def({
  id: 'van', name: 'Parcel van', role: 'traffic', half: { x: 0.96, y: 0.88, z: 2.5 }, track: 1.63, wheelRadius: 0.365, value: 800,
  handling: { ...POD, mass: 1950, comY: 0.6, armour: 1.1 }, geom: { zF: -1.62, zR: 1.55, clear: 0.32, belt: 0.55, roof: [0.84, -0.44, 0.97] },
});
def({
  id: 'boxtruck', name: 'Box truck', role: 'traffic', half: { x: 1.18, y: 1.40, z: 3.38 }, track: 1.90, wheelRadius: 0.46, value: 1500,
  handling: { ...BIG, mass: 5200, comY: 0.95, armour: 0.85 }, geom: { zF: -2.35, zR: 2.00, clear: 0.36, belt: 0.7, roof: [0.96, -0.36, 0.98], nose: 0.12, noseW: 0.93 },
});
def({
  id: 'bus', name: 'Night bus', role: 'traffic', half: { x: 1.25, y: 1.29, z: 5.2 }, track: 2.02, wheelRadius: 0.48, value: 2500,
  handling: { ...BIG, mass: 9000, comY: 0.9, armour: 0.75, steerRate: 0.7 }, geom: { zF: -3.60, zR: 2.90, clear: 0.32, belt: 0.7, roof: [0.92, -0.97, 0.97], nose: 0.10, noseW: 0.95 },
});
// ------------------------------------------------------------------ heavies: rare, gold-striped, +3 multiplier
def({
  id: 'mixer', name: 'Cement mixer', role: 'heavy', half: { x: 1.18, y: 1.48, z: 4.05 }, track: 2.02, wheelRadius: 0.54, value: 5000,
  handling: { ...BIG, mass: 13000, comY: 1.1, armour: 0.62 }, geom: { zF: -2.90, zR: 1.90, clear: 0.36, belt: 0.66, roof: [0.84, -0.72, 0.66], nose: 0.10, noseW: 0.93 },
});
def({
  id: 'tanker', name: 'Fuel tanker', role: 'heavy', half: { x: 1.22, y: 1.43, z: 4.9 }, track: 2.02, wheelRadius: 0.54, value: 6000,
  handling: { ...BIG, mass: 14500, comY: 1.1, armour: 0.6 }, geom: { zF: -3.60, zR: 2.90, clear: 0.36, belt: 0.6, roof: [0.72, -0.92, 0.95], nose: 0.10, noseW: 0.93 },
});

/** Everything the player can own. */
export const HERO_IDS = ['rivet', 'pico', 'tusk', 'vesper', 'dunerat', 'ballast', 'switchblade', 'lastsupper', 'oldflame', 'meter', 'towtruck', 'highchair', 'nightbus', 'premium'] as const;
export const TRAFFIC_IDS = ['sedan', 'hatch', 'taxi', 'van', 'boxtruck', 'bus'] as const;
export const HEAVY_IDS = ['mixer', 'tanker'] as const;
