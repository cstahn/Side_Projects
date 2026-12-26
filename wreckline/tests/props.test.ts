import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { Layer, type Game } from '../src/core/contracts';
import type { SmashEvent, Vehicle } from '../src/core/types';
import { headingFwd, quatFromHeading, rotate, v3 } from '../src/core/math';
import { initRapier, Physics } from '../src/physics/physics';
import { Assets } from '../src/render/assets';
import { Props, RIGID } from '../src/world/props';
import { PROP_TYPES, PROPS, propLamps } from '../src/world/propdefs';
import '../src/world/propdefs-rustwater';
import { createSetPieces, crane, FALL, WARN, type SetPieces } from '../src/world/setpieces';

const STEP = 1 / 60;
const assets = new Assets();
beforeAll(async () => { await initRapier(); const b = fs.readFileSync('public/assets/props.bin'); assets.addPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); });

test('a bend sign is black and yellow in front and bare grey metal behind, whichever way it points', () => {
  for (const name of assets.names('p_sign_arrow')) {
    const a = assets.mesh(name).geometry.attributes, N = a.normal.array, C = a.aCol.array; let front = 0, back = 0, holes = 0;
    for (let i = 0; i < C.length; i += 4) { const l = Math.max(C[i], C[i + 1], C[i + 2]); if (l < 60 && N[i + 2] < -90) front++; if (l < 60 && N[i + 2] > 90) holes++; if (C[i] === 104 && N[i + 2] > 90) back++; } expect(holes, name).toBe(0); if (!/_k\d/.test(name)) { expect(front, name).toBeGreaterThan(0); expect(back, name).toBeGreaterThan(0); }
  }
});

/** A small city block with real physics and just enough of the other modules. */
function world(draw = false) {
  const events = new Events(), physics = new Physics(events), rng = new Rng(7), time = { now: 0, real: 0, scale: 1, frame: 0 }, list: Vehicle[] = [], R = physics.R, fx: string[] = [];
  const w = { hour: 0, cloud: 0, rain: 0, fog: 0, storm: 0, wet: 0, wind: 0 };
  physics.tag(physics.world.createCollider(R.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setCollisionGroups(physics.groups(Layer.WORLD, 0xffff))), { kind: 'world', surface: 'asphalt' });
  const g = {
    events, physics, rng, time, assets, sky: { w }, world: { groundY: () => 0, lanes: [] }, fx: { burst: (k: string) => fx.push(k), shake() {}, slowmo() {}, impactFrame() {} },
    vehicles: { list, get player() { return list[0]; }, kick(v: Vehicle, j: any, at?: any) { if (at) v.body.applyImpulseAtPoint(j, at, true); else v.body.applyImpulse(j, true); v.body.linvel(v.vel); } },
  } as unknown as Game;
  const camera = new THREE.PerspectiveCamera(60, 2, .1, 900), scene = new THREE.Scene(), mat = new THREE.MeshBasicMaterial(); if (draw) (g as any).gfx = { scene, camera, material: () => mat, castShadow() {}, reflect(o: THREE.Object3D) { o.layers.enable(3); } };
  const props = new Props(g); (g as any).props = props; const smashes: SmashEvent[] = []; events.on('smash', (e) => smashes.push(e));
  const car = (x: number, z: number, heading: number, speed: number, o: { mass?: number; kind?: Vehicle['kind']; id?: number } = {}): Vehicle => {
    const mass = o.mass ?? 1400, half = v3(.95, .5, 2.2), body = physics.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, 0.02, z).setRotation(quatFromHeading({ x: 0, y: 0, z: 0, w: 1 }, heading)).setCcdEnabled(true));
    const collider = physics.world.createCollider(R.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(0, .8, 0).setFriction(0).setMass(mass).setCollisionGroups(physics.groups(Layer.VEHICLE, 0xffff)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body); body.setEnabledTranslations(true, false, true, true); body.setEnabledRotations(false, true, false, true);
    const f = headingFwd(v3(), heading), v = { id: o.id ?? 1, kind: o.kind ?? 'player', def: { id: 't', half, handling: { mass, comY: .5 } }, body, collider, pos: v3(x, 0, z), rot: { x: 0, y: 0, z: 0, w: 1 }, vel: v3(f.x * speed, 0, f.z * speed), preVel: v3(), ang: v3(), fwd: f, right: v3(), up: v3(0, 1, 0), speed, boosting: false, loose: false, wrecked: false, instigator: 0, instigatorUntil: 0, mods: { mass: 1, scale: 1, ram: 1, bounce: 1, gravity: 1 } } as unknown as Vehicle;
    body.setLinvel(v.vel, true); physics.tag(collider, { kind: 'vehicle', vehicle: v }); list.push(v); return v;
  };
  const sync = () => { for (const v of list) { const b = v.body; Object.assign(v.preVel, v.vel); b.translation(v.pos); b.rotation(v.rot); b.linvel(v.vel); v.speed = Math.hypot(v.vel.x, v.vel.y, v.vel.z); rotate(v.fwd, v.rot, v3(0, 0, -1)); rotate(v.right, v.rot, v3(1, 0, 0)); rotate(v.up, v.rot, v3(0, 1, 0)); } }; sync();
  const run = (s: number, each?: () => void) => { for (let i = 0; i < Math.round(s / STEP); i++) { props.fixedUpdate(STEP); physics.step(STEP); sync(); props.postPhysics(STEP); time.now += STEP; each?.(); } };
  return { g, props, events, physics, rng, time, list, car, run, smashes, fx, w, sync, scene, camera };
}
let W: ReturnType<typeof world>; beforeEach(() => { W = world(); });

describe('art pack', () => {
  test('every type has a whole mesh, two or more pieces, and a sane size', () => {
    for (const t of PROP_TYPES) {
      const m = assets.mesh('p_' + t), d = PROPS[t]; expect(assets.names(`p_${t}_k`).length, t).toBeGreaterThanOrEqual(2);
      expect(Math.abs(m.lo.y), t + ' stands on the ground').toBeLessThan(.15); expect(m.tris, t).toBeGreaterThanOrEqual(60); expect(m.tris, t).toBeLessThanOrEqual(1100);
      expect(d.half.y * 2, t + ' collider height').toBeLessThanOrEqual((m.hi.y - m.lo.y) * 1.12 + .1); for (let k = 0; assets.has(`p_${t}_k${k}`); k++) expect(assets.mesh(`p_${t}_k${k}`).meta.off, t).toHaveLength(3);
    }
  });
  test('lamps follow the heading: heading 0 faces -z', () => { const [l] = propLamps('lamp', v3(10, 0, 10), 0, 1, 4); expect(l.z).toBeLessThan(8); expect(l.x).toBeCloseTo(10, 3); expect(l.prop).toBe(4); const [m] = propLamps('lamp', v3(0, 0, 0), Math.PI / 2); expect(m.x).toBeLessThan(-2); });
});

describe('driving through things', () => {
  test('a fast car breaks a row of props before touching them and keeps most of its speed', () => {
    const names = ['cone', 'crate', 'bench', 'bin', 'newsbox', 'fence_wood'], ids = names.map((n, i) => W.props.add(n, v3(0, 0, -14 - i * 7), 0)), v = W.car(0, 0, 0, 45); W.run(1.6);
    for (const [k, i] of ids.entries()) expect(W.props.isStanding(i), names[k]).toBe(false);
    expect(W.smashes.map((s) => s.type)).toEqual(names); expect(W.smashes.every((s) => s.instigator === 1)).toBe(true); expect(-v.vel.z).toBeGreaterThan(38); expect(Math.abs(v.pos.x)).toBeLessThan(.6); expect(Math.hypot(v.vel.x)).toBeLessThan(1.5);
  });
  test('works at boost speed, where the car covers 1.5 m per step', () => { const ids = [0, 1, 2, 3, 4, 5].map((i) => W.props.add('cone', v3(i % 2 ? .7 : -.7, 0, -10 - i * 9), 0)); W.car(0, 0, 0, 92); W.run(1); expect(ids.some((i) => W.props.isStanding(i))).toBe(false); });
  test('a slow car is stopped by a tree and does not break it', () => { const i = W.props.add('tree', v3(0, 0, -8), 0), v = W.car(0, 0, 0, 7); W.run(2); expect(W.props.isStanding(i)).toBe(true); expect(v.pos.z).toBeGreaterThan(-6.2); expect(Math.abs(v.vel.z)).toBeLessThan(2.5); });
  test('props beside the car are left alone', () => { const a = W.props.add('lamp', v3(1.6, 0, -20), 0), b = W.props.add('cone', v3(-1.5, 0, -20), 0); W.car(0, 0, 0, 50); W.run(1); expect(W.props.isStanding(a) && W.props.isStanding(b)).toBe(true); });
  test('a nudge shoves a dumpster loose without bursting it', () => { const i = W.props.add('dumpster', v3(0, 0, -7), 0); W.car(0, 0, 0, 7); W.run(1.2); expect(W.props.isStanding(i)).toBe(false); const l = W.props.loose.filter((r) => r.on); expect(l).toHaveLength(1); expect(l[0].kind).toBeGreaterThanOrEqual(0); expect(l[0].p.z).toBeLessThan(-7.2); });
  test('a wagon goes over wherever it is hit, pays, and is not shot across the yard; at walking pace it is a wall', () => {
    for (const id of ['wagon_tank', 'wagon_hopper']) for (const off of [-5.4, 0, 5.4]) {
      const w = world(); w.props.add(id, v3(0, 0, -12), 0); const v = w.car(off, 0, 0, 45); let far = 0; for (let k = 0; k < 20; k++) { w.run(.15); for (const r of w.props.loose) if (r.on && r.kind >= 0) far = Math.max(far, Math.hypot(r.p.x, r.p.z + 12)); }
      const e = w.smashes.filter((q) => q.type === id); expect(e, `${id} ${off}`).toHaveLength(1); expect(e[0].value).toBeGreaterThanOrEqual(900); expect(e[0].big).toBe(true); expect(far, `${id} ${off} slid`).toBeGreaterThan(2); expect(far).toBeLessThan(45); expect(v.vel.z).toBeLessThan(0);
    }
    const w = world(), i = w.props.add('wagon_tank', v3(0, 0, -12), 0); w.car(0, 0, 0, 8); w.run(2); expect(w.props.isStanding(i)).toBe(true);
  });
  test('heavy things cost more speed, a ram plate and boost cost less', () => {
    const lost = (type: string, f: (v: Vehicle) => void = () => {}) => { const w = world(); w.props.add(type, v3(0, 0, -8), 0); const v = w.car(0, 0, 0, 45); f(v); w.run(.6); return 45 + v.vel.z; };
    const cone = lost('cone'), lamp = lost('lamp'), statue = lost('statue'); expect(cone).toBeLessThan(.4); expect(lamp).toBeGreaterThan(1.5); expect(lamp).toBeLessThan(6); expect(statue).toBeGreaterThan(8); expect(statue).toBeLessThan(20);
    expect(lost('lamp', (v) => { v.mods.ram = 4; })).toBeLessThan(lamp * .6); expect(lost('lamp', (v) => { v.boosting = true; })).toBeLessThan(lamp * .7);
  });
});

describe('falling over and chain reactions', () => {
  test('a lamp topples along the hit direction and ends up lying down', () => {
    W.props.add('lamp', v3(0, 0, -8), 0); const v = W.car(0, 0, 0, 16); let top = 0; W.run(3, () => { if (W.smashes.length) v.body.setTranslation({ x: 40, y: 0, z: 0 }, true); const r = W.props.loose.find((q) => q.on && q.kind >= 0); if (r) top = r.p.y; });
    const r = W.props.loose.find((q) => q.on && q.kind >= 0)!; expect(r).toBeTruthy(); expect(top).toBeLessThan(1.2); expect(r.p.z).toBeLessThan(-9); expect(Math.hypot(r.vel.x, r.vel.y, r.vel.z)).toBeLessThan(2.5);
  });
  test('falling things break what they land on and the credit is kept', () => { W.props.add('lamp', v3(0, 0, -8), 0); for (let i = 0; i < 5; i++) W.props.add('glass_panel', v3(0, 0, -11.5 - i * 1.6), 0); const v = W.car(0, 0, 0, 13); W.run(3, () => { if (W.smashes.length) v.body.setTranslation({ x: 40, y: 0, z: 0 }, true); }); expect(W.smashes.length).toBeGreaterThan(1); expect(W.smashes.every((s) => s.instigator === 1)).toBe(true); });
  test('barrels set each other off and everything belongs to whoever hit the first one', () => {
    for (let i = 0; i < 5; i++) W.props.add('barrel', v3(0, 0, -10 - i * 4), 0); W.props.add('crate', v3(3, 0, -18), 0); let booms = 0; W.events.on('explosion', (e) => { booms++; expect(e.instigator).toBe(1); }); const v = W.car(0, 0, 0, 30); W.run(2, () => { if (W.smashes.length) v.body.setTranslation({ x: 60, y: 0, z: 0 }, true); });
    expect(booms).toBe(5); expect(W.smashes).toHaveLength(6); expect(W.smashes.every((s) => s.instigator === 1)).toBe(true);
  });
  test('a car somebody else launched passes on the credit', () => { W.props.add('phonebox', v3(0, 0, -8), 0); W.car(50, 50, 0, 0); const t = W.car(0, 0, 0, 25, { kind: 'traffic', id: 140 }); t.loose = true; t.instigator = 1; t.instigatorUntil = 9; W.run(.6); expect(W.smashes[0]?.instigator).toBe(1); });
  test('a hydrant makes a water jet that lifts cars', () => { W.props.add('hydrant', v3(0, 0, -8), 0); W.car(0, 0, 0, 25); W.run(.6); const o = W.car(0, -8, 0, 0, { id: 150, kind: 'traffic' }); o.body.setEnabledTranslations(true, true, true, true); let up = 0; W.run(1.2, () => { up = Math.max(up, o.pos.y); }); expect(up).toBeGreaterThan(.12); });
  test('storm wind blows light things over but not lamps', () => { const l = W.props.add('lamp', v3(20, 0, 0), 0); for (let i = 0; i < 12; i++) W.props.add('cone', v3(10 + i, 0, 9), 0); W.car(0, 0, 0, 0); W.w.storm = 1; W.w.wind = 1; W.run(12); expect(W.props.smashed).toBeGreaterThan(5); expect(W.props.isStanding(l)).toBe(true); expect(W.smashes[0].instigator).toBe(0); });
});

describe('limits', () => {
  test('a hundred smashes stay inside the body pool, stay finite, and restore puts everything back quickly', () => {
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) W.props.add(PROP_TYPES[(i * 7 + j * 3) % PROP_TYPES.length], v3(i * 6 - 120, 0, j * 6 - 120), (i * j) % 6); const n = W.props.standing; expect(n).toBe(1600);
    const colliders = W.physics.world.colliders.len(); W.car(0, 80, 0, 0); for (let k = 0; k < 8; k++) { W.props.smashInRadius(v3(k * 18 - 60, 0, 0), 14, 16, 1); W.run(.5); } expect(W.props.smashed).toBeGreaterThan(80); expect(W.props.standing).toBe(n - W.props.smashed);
    for (const r of W.props.loose) if (r.on) { expect(Number.isFinite(r.p.x + r.p.y + r.p.z)).toBe(true); expect(r.p.y).toBeGreaterThan(-3); expect(Math.hypot(r.p.x, r.p.z)).toBeLessThan(400); } expect(W.props.loose.length).toBe(RIGID);
    expect(W.physics.world.colliders.len()).toBe(colliders + 1); const t = process.cpuUsage(); W.props.restore(); expect(process.cpuUsage(t).user / 1000).toBeLessThan(25); expect(W.props.standing).toBe(n); expect(W.props.loose.some((r) => r.on)).toBe(false); W.run(.2); expect(W.props.smashed).toBe(0);
  }, 30000);
  test('debris goes away by itself and the numbers stay cheap', () => {
    for (let j = 0; j < 30; j++) W.props.add(PROP_TYPES[j % PROP_TYPES.length], v3(0, 0, -8 - j * 5), 0); W.car(0, 0, 0, 60); const T: number[] = []; W.run(4, () => { T.push(W.physics.stats.ms + W.props.stats.sweepMs); }); T.sort((a, b) => a - b); const mid = T[T.length >> 1], high = T[Math.floor(T.length * .75)]; // medians: other programs on this machine must not decide the result
    console.log(`plough through 30 props: median ${mid.toFixed(2)} ms, upper quarter ${high.toFixed(2)} ms, smashed ${W.props.smashed}`); expect(mid).toBeLessThan(5); W.run(12); expect(W.props.loose.filter((r) => r.on)).toHaveLength(0);
  }, 30000);
  test('same seed, same result', () => { const go = () => { const w = world(); for (let j = 0; j < 12; j++) w.props.add('crate', v3((j % 3) - 1, 0, -8 - j * 3), 0); w.car(0, 0, 0, 40); w.run(1.5); return w.props.loose.filter((r) => r.on).map((r) => [r.p.x.toFixed(3), r.p.z.toFixed(3)]); }; expect(go()).toEqual(go()); });
});

describe('tower crane', () => {
  /** Crane at the origin that falls along -z over a road running along x between z = -21 and z = -41. */
  function site(by: { x: number; speed: number } = { x: -120, speed: 0 }) {
    const w = world(), g = w.g as any, ev: string[] = [], wrecks: { id: number; by: number; cause: string }[] = []; let cells = 1; const pressed = { on: false };
    g.playing = true; g.score = { get mayhem() { return cells; }, spendMayhem: (n: number) => (cells >= n ? ((cells -= n), true) : false) }; g.input = { pressed: (a: string) => a === 'mayhem' && pressed.on }; g.vehicles.byId = (id: number) => w.list.find((v) => v.id === id); g.vehicles.damage = () => {};
    g.vehicles.wreck = (v: Vehicle, b: number, cause: string) => { if (v.wrecked) return; v.wrecked = true; wrecks.push({ id: v.id, by: b, cause }); };
    const sp = createSetPieces(g) as SetPieces; g.setpieces = sp; sp.register(crane({ id: 'crane', pos: v3(0, 0, 0), heading: 0, length: 47 })); w.events.on('setPieceArmed', (e) => ev.push(e ? 'armed' : 'off')); w.events.on('setPieceFired', () => ev.push('fired')); w.events.on('setPieceLanded', () => ev.push('landed'));
    const me = w.car(by.x, -31, -Math.PI / 2, by.speed); const run = (s: number, each?: () => void) => { for (let i = 0; i < Math.round(s * 60); i++) { w.props.fixedUpdate(STEP); sp.fixedUpdate(STEP); w.run(0); w.physics.step(STEP); (w as any).sync(); w.props.postPhysics(STEP); sp.postPhysics(); w.time.now += STEP; each?.(); } };
    return { ...w, sp, ev, wrecks, me, run, pressed, give: (n: number) => { cells = n; }, plan: () => (sp.find('crane') as any).plan };
  }
  test('arms when the player is near, facing it and can pay; the button fires it once and spends the cell', () => {
    const s = site(); s.run(.3); expect(s.sp.armed?.id).toBe('crane'); expect(s.sp.list[0].armed).toBe(true); s.pressed.on = true; s.run(1 / 60); s.pressed.on = false; expect(s.sp.list[0].fired).toBe(true); expect(s.sp.armed).toBeNull(); expect(s.ev).toEqual(['armed', 'fired', 'off']); expect(s.sp.fire('crane', 1)).toBe(false);
    const p = site(); p.give(0); p.run(.3); expect(p.sp.armed).toBeNull(); const far = site({ x: -260, speed: 0 }); far.run(.3); expect(far.sp.armed).toBeNull();
  });
  test('comes down in about two and a half seconds, faster and faster, and leaves a gate and a ramp', () => {
    const s = site(); s.sp.fire('crane', 1); let t = 0, landed = 0; const a: number[] = []; s.run(5, () => { t += STEP; a.push((s.sp.find('crane') as any).ang); if (!landed && s.ev.includes('landed')) landed = t; }); expect(landed).toBeGreaterThan(1.8); expect(landed).toBeLessThan(2.9);
    const n = Math.round(WARN * 60), v1 = a[n + 20] - a[n + 14], v2 = a[n + 80] - a[n + 74]; expect(v2).toBeGreaterThan(v1 * 2); const p = s.plan(); expect(p.under(24)).toBeGreaterThan(3.5); expect(p.under(31)).toBeGreaterThan(2.2); expect(p.under(39)).toBeLessThan(1.6); expect(FALL.pull).toBeGreaterThan(1);
    // the ramp faces the player (at -x): a ray down finds it rising towards the mast
    const y = (x: number) => { const r = s.physics.ray({ x, y: 9, z: -p.ramp.s }, { x: 0, y: -1, z: 0 }, 12, Layer.WORLD | Layer.SETPIECE)!; return 9 - r.dist; }; expect(y(-13)).toBeLessThan(1); expect(y(-8)).toBeGreaterThan(y(-13) + .7); expect(y(-3)).toBeGreaterThan(y(-8) + .7); expect(y(-3)).toBeLessThan(4.4); expect(p.jibSide).toBe(1);
  });
  test('wrecks what stands under it, throws it clear, and the credit goes to whoever fired', () => {
    const s = site(); const under = s.car(1, -30, 0, 0, { id: 101, kind: 'traffic' }), jib = s.car(20, -42.5, Math.PI / 2, 0, { id: 102, kind: 'traffic' }), safe = s.car(-30, -25, Math.PI / 2, 0, { id: 103, kind: 'traffic' }); const lamp = s.props.add('lamp', v3(12, 0, -43), 0), bench = s.props.add('bench', v3(30, 0, -43.5), 0); s.run(.05); s.sp.fire('crane', 1); s.run(4);
    // the mast is a gate over x = 0, z = -30: that car may live, the one below the jib may not
    expect(s.wrecks.find((w) => w.id === 102)).toEqual({ id: 102, by: 1, cause: 'setpiece' }); expect(s.wrecks.some((w) => w.id === 103)).toBe(false); expect(Math.abs(jib.pos.z + 43)).toBeGreaterThan(1); expect(safe.pos.x).toBeCloseTo(-30, 0); expect(s.props.isStanding(lamp) || s.props.isStanding(bench)).toBe(false); expect(s.smashes.filter((e) => e.instigator === 1).length).toBeGreaterThanOrEqual(2); for (const v of [under, jib]) { expect(Number.isFinite(v.pos.x + v.pos.z)).toBe(true); expect(Math.hypot(v.pos.x, v.pos.z)).toBeLessThan(120); }
  });
  test('a player who keeps driving passes under the mast after the fall', () => { const s = site({ x: -95, speed: 0 }); s.sp.fire('crane', 1); s.run(3.2); s.me.body.setTranslation({ x: -60, y: .02, z: -25 }, true); s.me.body.setLinvel({ x: 45, y: 0, z: 0 }, true); s.run(2.2); expect(s.me.wrecked).toBe(false); expect(s.me.pos.x).toBeGreaterThan(20); });
  test('the doughnut lands and really rolls away down the road', () => { const s = site(); s.sp.fire('crane', 1); let hit = 0; s.run(2.2); hit = (s.sp.find('crane') as any).load.x; s.run(2.5); const l = (s.sp.find('crane') as any).load; expect(l.x).toBeGreaterThan(hit + 14); expect(l.y).toBeGreaterThan(1.8); expect(l.y).toBeLessThan(4); });
  test('a very hard hit on the foot brings it down, a tap does not', () => { const s = site(); const v = s.car(0, 14, 0, 12, { id: 1 }); s.run(1.5); expect(s.sp.list[0].fired).toBe(false); v.body.setTranslation({ x: 0, y: .02, z: 14 }, true); v.body.setLinvel({ x: 0, y: 0, z: -40 }, true); (s as any).sync(); s.run(1); expect(s.sp.list[0].fired).toBe(true); });
  test('the ballast lands beyond the road and stays there, the ramp stays clear', () => { const s = site(); s.sp.fire('crane', 1); s.run(6); const c = s.sp.find('crane') as any, p = s.plan(); for (const b of c.blocks) { expect(b.p.z).toBeLessThan(-42); expect(b.p.y).toBeLessThan(3); } for (const x of [-20, -17, -15.5]) expect(s.physics.ray({ x, y: 6, z: -p.ramp.s }, { x: 0, y: -1, z: 0 }, 9, Layer.ALL)!.point.y).toBeLessThan(.6); });
  test('restore puts it back up at once', () => { const s = site(); s.sp.fire('crane', 1); s.run(3); const t = process.cpuUsage(); s.sp.restore(); expect(process.cpuUsage(t).user / 1000).toBeLessThan(25); expect(s.sp.list[0].fired).toBe(false); expect(s.physics.ray({ x: 0, y: 30, z: -39 }, { x: 0, y: -1, z: 0 }, 40, Layer.SETPIECE)).toBeNull(); s.run(.3); expect(s.sp.fire('crane', 2)).toBe(true); s.run(3); expect(s.ev.filter((e) => e === 'landed')).toHaveLength(2); });
});

describe('drawing', () => {
  const live = (m: THREE.Mesh, n = m.geometry.drawRange.count): number => { const a = m.geometry.index!.array; let c = 0; for (let i = 0; i < Math.min(n, a.length); i += 3) if (a[i] || a[i + 1] || a[i + 2]) c++; return c; };
  function city() {
    const w = world(true); for (let i = 0; i < 1200; i++) w.props.add(PROP_TYPES[i % PROP_TYPES.length], v3((i % 40) * 8 - 160, 0, Math.floor(i / 40) * 10 - 150), i % 6); w.camera.position.set(0, 2, 60); w.camera.lookAt(0, 2, -60); w.props.update(.016, .016, 1); const root = w.scene.getObjectByName('props')!, get = (n: string) => root.children.filter((c) => c.name.startsWith(n) && c.visible) as THREE.Mesh[]; return { ...w, root, get };
  }
  test('twelve hundred props take few draw calls', () => { const w = city(), cells = w.get('props-cell').length, near = w.get('near:').length; console.log(`draws: ${cells} cells (before frustum culling), ${near} near types, ${w.get('props-shade').length} shadow and mirror cells`); expect(cells).toBeLessThanOrEqual(30); expect(near).toBeLessThanOrEqual(30); });
  test('each prop is drawn once: simple far away, detailed close by, and gone when it breaks', () => {
    const w = world(true), i = w.props.add('hydrant', v3(0, 0, 0), 0), lo = assets.mesh('p_hydrant_lo').tris; const look = (z: number) => { w.camera.position.set(0, 2, z); w.camera.lookAt(0, 1, z - 10); w.props.update(.016, .016, 1); }, root = () => w.scene.getObjectByName('props')!, one = (n: string) => root().children.find((c) => c.name.startsWith(n)) as THREE.InstancedMesh;
    look(70); expect(live(one('props-cell'))).toBeGreaterThan(lo * .95); expect(one('near:')?.visible ?? false).toBe(false); look(10); expect(live(one('props-cell'))).toBe(0); expect(one('near:').count).toBe(1); expect(live(one('props-shade'))).toBeGreaterThan(lo * .95);
    w.props.smash(i, v3(0, 0, -20), 1, 1); w.props.update(.016, .016, 1); expect(one('near:').visible).toBe(false); expect(live(one('props-shade'))).toBe(0); expect(one('props-loose').visible).toBe(true); expect(live(one('props-loose'))).toBeGreaterThan(100); look(70); expect(live(one('props-cell'))).toBe(0);
    w.props.restore(); w.props.update(.016, .016, 1); expect(live(one('props-cell'))).toBeGreaterThan(lo * .95); expect(live(one('props-shade'))).toBeGreaterThan(lo * .95); expect(one('props-loose').visible).toBe(false);
  });
  test('a list that outgrows its room gets a new list in the same mesh', () => {
    const w = city(), P = w.props as unknown as { views: { mesh: THREE.Mesh; I: Uint32Array; n: number }[] }, v = P.views[0], g = v.mesh.geometry; expect(v.n).toBeGreaterThan(300);
    const n = v.n; v.I = v.I.slice(0, 60); w.camera.position.x += 3; for (let i = 0; i < 9; i++) w.props.update(.016, .016, 1); expect(v.n).toBeGreaterThan(n * .5); expect(v.I.length).toBeGreaterThanOrEqual(v.n); expect(v.mesh.geometry).toBe(g); expect(g.index!.array).toBe(v.I);
  });
  test('the shared debris mesh is cheap to refill', () => {
    const w = world(true); for (let j = 0; j < 40; j++) w.props.add(PROP_TYPES[j % PROP_TYPES.length], v3(0, 0, -8 - j * 6), 0); const v = w.car(0, 0, 0, 60), T: number[] = []; w.run(3, () => { w.camera.position.set(v.pos.x, 3, v.pos.z + 6); w.camera.lookAt(v.pos.x, 1, v.pos.z - 20); const t = performance.now(); w.props.update(.016, .016, .5); T.push(performance.now() - t); });
    T.sort((a, b) => a - b); console.log(`draw upkeep with debris: median ${T[T.length >> 1].toFixed(2)} ms`); expect(T[T.length >> 1]).toBeLessThan(5);
  });
  test('loose things: in full detail close by, simple far away and in shadows, and left out when nobody can see them', () => {
    const w = world(true), full = assets.mesh('p_dumpster').tris, lo = assets.mesh('p_dumpster_lo').tris, i = w.props.add('dumpster', v3(0, 0, 0), 0), P = w.props as any, body = P.whole(i, P.kinds[P.type[i]], 1, 60); expect(body).toBeTruthy();
    const m = () => w.scene.getObjectByName('props')!.children.find((c) => c.name === 'props-loose') as THREE.Mesh, tris = (mask: number): number => { m().onBeforeRender({} as any, w.scene, { layers: { mask } } as any, m().geometry, m().material as any, null as any); return m().visible ? m().geometry.drawRange.count / 3 : 0; }, look = (z: number, to: number) => { w.camera.position.set(0, 2, z); w.camera.lookAt(0, 1, to); w.props.update(.016, .016, 1); return [tris(1), tris(2), tris(8)]; };
    expect(P.rigid.filter((r: any) => r.on)).toHaveLength(1); expect(body.mesh.mesh.name).toBe('p_dumpster'); // one body: nothing but the bin itself
    expect(look(8, 0)).toEqual([full, lo, lo]); expect(look(45, 0)).toEqual([lo, lo, lo]); expect(look(7, 40)).toEqual([0, lo, lo]); expect(look(40, 90)).toEqual([0, 0, 0]); expect(look(120, 0)).toEqual([lo, 0, 0]); expect(look(8, 0)).toEqual([full, lo, lo]);
    // a slower phone changes to the simple version sooner
    (w.g.gfx as any).detail = 1.6; expect(look(8, 0)[0]).toBe(full); expect(look(19, 0)[0]).toBe(lo);
  });
  /** What the shader makes of a number in the lists (midnight.ts, STOCK), worked out here from the same two pictures. */
  const look = (S: any, line: Float32Array, book: Float32Array, id: number) => { const i = Math.floor(id / S.per), v = line[i * 8 + 3] + (id - i * S.per), o = v * 12, c = line[i * 8 + 4], s = line[i * 8 + 5], x = book[o], y = book[o + 1], z = book[o + 2], b3 = (n: number) => [n % 256, Math.floor(n / 256) % 256, Math.floor(n / 65536)]; return { p: [c * x + s * z + line[i * 8], Math.hypot(c, s) * y + line[i * 8 + 1], c * z - s * x + line[i * 8 + 2]], n: b3(book[o + 3]).map((k) => k - 128), uv: [book[o + 4], book[o + 5]], col: [...b3(book[o + 6]), b3(book[o + 8])[0]], mat: [...b3(book[o + 7]), b3(book[o + 8])[1]], col2: [...b3(book[o + 9]), b3(book[o + 8])[2]] }; };
  test('the whole city shares one set of corners: no buffers for them, and every number in the lists leads to the right corner in the right place', () => {
    const w = city(), P = w.props as any, S = P.stock, line = S.line as Float32Array, book = S.own.uStock.value.image.data as Float32Array, m = new THREE.Matrix4(), q = new THREE.Vector3(); for (const v of P.views) expect(Object.keys(v.mesh.geometry.attributes)).toHaveLength(0);
    let seen = 0; for (let k = 0; k < P.views[0].n; k += 97) { const id = P.views[0].I[k], i = Math.floor(id / S.per), at = id - i * S.per, A = P.kinds[P.type[i]].lo.geometry.attributes, r = look(S, line, book, id); m.fromArray(P.mats, i * 16); q.fromBufferAttribute(A.position, at).applyMatrix4(m); for (let e = 0; e < 3; e++) { expect(r.p[e]).toBeCloseTo(q.getComponent(e), 3); expect(r.n[e]).toBe(A.normal.array[at * 4 + e]); }
      expect(r.uv).toEqual([...A.uv.array.slice(at * 2, at * 2 + 2)]); for (const [n, l] of [['aCol', r.col], ['aMat', r.mat], ['aCol2', r.col2]] as const) expect(l, n).toEqual([...A[n].array.slice(at * 4, at * 4 + 4)]); expect((line[i * 8 + 7] % 1) * 2 /* its blue; above it stands how large a part of a house is */).toBeCloseTo(P.tint[i * 3 + 2], 3); expect(Math.floor(line[i * 8 + 6] / 4096) / 4095).toBeCloseTo(P.tint[i * 3], 3); seen++; } expect(seen).toBeGreaterThan(20);
    expect(book.byteLength + line.byteLength).toBeLessThan(4e6); const t = S.own.uStock.value; t.onUpdate(t); expect(t.image.data).toBe(null); // once the graphics chip has the corners the page keeps none
  });
  test('barriers that come later stand in the same lists, also when their shape is new', () => {
    const w = city(), P = w.props as any, n = P.views[0].n, was = P.stock.own.uStock.value; was.onUpdate(was); w.camera.position.set(0, 2, 60); const i = w.props.add('hydrant', v3(3, 0, -10), 0), has = () => { for (let k = 0; k < P.views[0].n; k++) if (Math.floor(P.views[0].I[k] / P.stock.per) === i) return true; return false; }; for (let k = 0; k < 3; k++) { w.camera.position.x += 3; w.props.update(.016, .016, 1); }
    expect(P.views).toHaveLength(3); expect(P.stock.own.uStock.value).toBe(was); /* a known shape: only its line is sent */ expect(P.views[0].n).toBeGreaterThan(n * .5); expect(has()).toBe(true); w.props.smash(i, v3(0, 0, -20), 1, 1); w.props.update(.016, .016, 1); expect(has()).toBe(false);
    const big = { geometry: new THREE.BoxGeometry(1, 1, 1, 20, 20, 20) }; big.geometry.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(big.geometry.attributes.position.count * 4), 4)); for (const k of ['aMat', 'aCol2', 'normal']) big.geometry.setAttribute(k, big.geometry.attributes.aCol); const per = P.stock.per; expect(P.stock.shape(big)).toBe(true); expect(P.stock.per).toBeGreaterThan(per); P.stock.flush(); expect(P.stock.own.uStockN.value).toBe(P.stock.per); expect(P.stock.own.uStock.value.image.data.length).toBeGreaterThan(0);
  });
  test('a camera high above a crossing gets the props in its picture and not the whole neighbourhood', () => {
    const w = city(), P = w.props as any, at = new THREE.Vector3(), pv = new THREE.Matrix4(); w.camera.position.set(0, 45, 30); w.camera.lookAt(0, 0, 0); w.props.update(.016, .016, 1); w.camera.updateMatrixWorld(); pv.multiplyMatrices(w.camera.projectionMatrix, w.camera.matrixWorldInverse);
    let seen = 0, all = 0; for (let i = 0; i < 1200; i++) { at.set(P.pos[i * 4], P.pos[i * 4 + 1] + .5, P.pos[i * 4 + 2]).applyMatrix4(pv); all++; if (Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && at.z < 1) seen++; } expect(seen).toBeGreaterThan(20); expect(P.stats.drawn).toBeGreaterThanOrEqual(seen); expect(P.stats.drawn).toBeLessThan(seen * 3); expect(P.stats.drawn).toBeLessThan(all * .5);
  });
  test('driving through the city keeps the lists right and cheap', () => {
    const w = city(); let sum = 0, n = 0; for (let z = 60; z > -140; z -= 1) { w.camera.position.set(Math.sin(z * .05) * 20, 2, z); w.camera.lookAt(0, 2, z - 40); const t = process.cpuUsage().user; w.props.update(.016, .016, 1); sum += process.cpuUsage().user - t; n++; } console.log(`list upkeep ${(sum / n / 1000).toFixed(3)} ms per frame at 60 m/s`); expect(sum / n / 1000).toBeLessThan(4);
    const close = (w.props as any).closeList as number[], c = w.camera.position; for (const i of close) { const o = i * 4; expect(Math.hypot((w.props as any).pos[o] - c.x, (w.props as any).pos[o + 2] - c.z)).toBeLessThan(46); } expect(close.length).toBeGreaterThan(5);
  });
});
