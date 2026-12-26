import RAPIER from '@dimforge/rapier3d-compat';
import type { ActorId, V3, Vehicle } from '../core/types';
import { rotate } from '../core/math';
import type { ColliderRef, Contact, IEvents, IPhysics, RayHit, BlastMore } from '../core/contracts';

const isMesh = (c: RAPIER.Collider) => { const t = c.shapeType(); return t === RAPIER.ShapeType.TriMesh || t === RAPIER.ShapeType.HeightField; };

let ready: Promise<void> | null = null;
export const initRapier = () => (ready ??= RAPIER.init());
/** Makes a vector on Rapier's side. */ const fresh = RAPIER.VectorOps.intoRaw;

/** Thin layer over Rapier: tags, rays, and contacts measured with the speeds from BEFORE the step. */
const LIVE = (c: RAPIER.Collider): boolean => c.isEnabled() && c.parent()?.isEnabled() !== false;
/** The most a blast may do to a car somebody drives, m/s within a second. */ export const NUDGE = { side: 3, up: 1.5 } as const;
export class Physics implements IPhysics {
  readonly R = RAPIER;
  readonly world: RAPIER.World;
  readonly gravity = 19;
  readonly stats = { ms: 0, bodies: 0, colliders: 0 };
  private refs = new Map<number, ColliderRef>();
  private queue = new RAPIER.EventQueue(true);
  private listeners: ((c: Contact) => void)[] = [];
  private rayObj = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }); private from = fresh({ x: 0, y: 0, z: 0 }); private to = fresh({ x: 0, y: -1, z: 0 });
  private hit: RayHit = { dist: 0, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, ref: undefined };
  private pre = new Map<number, Float32Array>(); // body handle -> [vx vy vz wx wy wz px py pz]
  private pairs: number[] = [];
  private tv = { x: 0, y: 0, z: 0 }; private tq = { x: 0, y: 0, z: 0 };
  private contact: Contact = { a: null!, b: null!, ca: null!, cb: null!, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, speed: 0, started: true };

  constructor(private events: IEvents) {
    this.world = new RAPIER.World({ x: 0, y: -this.gravity, z: 0 });
    this.world.timestep = 1 / 60;
    this.world.numSolverIterations = 4;
    // Rapier 0.21 looks through every collider after each step to find soft bodies. We have none, and in a city with 3500 colliders
    // that search costs 20 times more than the physics itself (tools/bench.mjs, tests/physics.test.ts).
    (this.world as any).mapNewSoftBodies = () => {};
  }
  groups(member: number, filter: number): number { return ((member & 0xffff) << 16) | (filter & 0xffff); }
  /** Rapier keeps a second copy of every shape in the page. Land and houses never change theirs, and it would be fetched again if somebody asked. */
  tag(c: RAPIER.Collider, ref: ColliderRef): void { this.refs.set(c.handle, ref); if (ref.kind === 'world') (c as unknown as { _shape: unknown })._shape = null; }
  /** Call before removing a collider or its body, so a recycled handle never points at the old owner. */
  untag(c: RAPIER.Collider): void { this.refs.delete(c.handle); }
  ref(handle: number): ColliderRef | undefined { return this.refs.get(handle); }

  /**
   * Every wheel asks once a step, and there are 120 of them. World.castRayAndGetNormal() makes ten objects for one question and calls back into the page for every shape near the ray, although nobody wants to choose between them.
   * So the question goes to Rapier itself, with two places that are used again and nobody to call back.
   */
  ray(o: V3, d: V3, max: number, filter: number, ignore?: RAPIER.RigidBody): RayHit | null {
    const w = this.world, a = this.from, b = this.to, q = this.groups(0xffff, filter); a.x = o.x; a.y = o.y; a.z = o.z; b.x = d.x; b.y = d.y; b.z = d.z;
    const h = w.broadPhase.raw.castRayAndGetNormal(w.narrowPhase.raw, w.bodies.raw, w.colliders.raw, a, b, max, true, undefined as never, q, undefined, ignore?.handle, undefined as never); if (!h) return null;
    const n = RAPIER.scratchBuffer, out = this.hit; let id = h.colliderHandle(), t = h.time_of_impact(); h.normal(n); h.free(); out.normal.x = n[0]; out.normal.y = n[1]; out.normal.z = n[2];
    if (!LIVE(w.getCollider(id))) { // what was switched off a moment ago (a set piece that stands again) stays in the search tree until the next step
      const r = this.rayObj; r.origin.x = o.x; r.origin.y = o.y; r.origin.z = o.z; r.dir.x = d.x; r.dir.y = d.y; r.dir.z = d.z; const l = w.castRayAndGetNormal(r, max, true, undefined, q, undefined, ignore, LIVE); if (!l) return null; id = l.collider.handle; t = l.timeOfImpact; out.normal.x = l.normal.x; out.normal.y = l.normal.y; out.normal.z = l.normal.z;
    }
    out.dist = t; out.point.x = o.x + d.x * t; out.point.y = o.y + d.y * t; out.point.z = o.z + d.z * t; out.ref = this.refs.get(id); return out;
  }
  onContact(f: (c: Contact) => void): void { this.listeners.push(f); }

  /** Who is only nudged by a blast while driving: 1 = the player, 2 = every racer (races), 0 = nobody (Crash Mode, which has rules of its own). Set by world/harm.ts. */ gentle: 0 | 1 | 2 = 0;
  /** Is this car one of them right now? */ spares(v: Vehicle): boolean { return !v.wrecked && (v.kind === 'player' ? this.gentle > 0 : v.kind === 'rival' && this.gentle > 1); }
  /** What blasts have pushed a driven car lately, per body: many small ones do not add up to a big one. */ private nudged = new Map<number, { side: number; up: number; at: number }>(); private steps = 0;
  /** A blast and a car somebody drives: at most NUDGE.side metres a second sideways and NUDGE.up upwards within a second, and no spin at all. The wheel stays in their hands. */
  private nudge(b: RAPIER.RigidBody, dx: number, dz: number, k: number): void {
    let n = this.nudged.get(b.handle); if (!n) this.nudged.set(b.handle, (n = { side: 0, up: 0, at: this.steps })); const gone = (this.steps - n.at) / 60; n.at = this.steps; n.side = Math.max(0, n.side - gone * NUDGE.side); n.up = Math.max(0, n.up - gone * NUDGE.up);
    const l = Math.hypot(dx, dz) || 1, s = Math.max(0, Math.min(NUDGE.side - n.side, k * 0.35)), u = Math.max(0, Math.min(NUDGE.up - n.up, k * 0.12)), v = b.linvel(this.tv); n.side += s; n.up += u; b.setLinvel({ x: v.x + (dx / l) * s, y: v.y + u, z: v.z + (dz / l) * s }, true);
  }
  explode(pos: V3, radius: number, power: number, instigator: ActorId, more?: BlastMore): void {
    const spared = more?.spare?.body.handle, away = more?.away;
    this.world.forEachActiveRigidBody(() => {}); // keep islands fresh before waking bodies
    this.world.bodies.forEach((b) => {
      if (!b.isDynamic() || b.handle === spared || !b.isEnabled()) return;
      const p = b.translation(this.tv), dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z, d = Math.hypot(dx, dy, dz);
      if (d > radius) return;
      const f = (1 - d / radius) * power, k = f * b.mass(), l = d || 1, r = (this.gentle || away) && b.numColliders() ? this.refs.get(b.collider(0).handle) : undefined, car = r?.kind === 'vehicle' ? r.vehicle : null;
      if (car && this.spares(car)) { this.nudge(b, dx, dz, f); return; }
      if (away && car) { const q = Math.hypot(away.x, away.z) || 1; b.applyImpulse({ x: (away.x / q) * k, y: k * 0.75, z: (away.z / q) * k }, true); } // out of the lane, not back into it
      else b.applyImpulse({ x: (dx / l) * k, y: (dy / l) * k + k * 0.55, z: (dz / l) * k }, true);
      const s = k * 0.35; b.applyTorqueImpulse({ x: (dz / l) * s, y: s * 0.2, z: (-dx / l) * s }, true);
    });
    this.events.emit('explosion', { pos: { x: pos.x, y: pos.y, z: pos.z }, radius, power, instigator, ...(more && { size: more.size, look: more.look, kind: more.kind, chain: more.chain, spare: more.spare?.id }) });
  }

  private velAt(b: RAPIER.RigidBody | null, p: V3, out: V3): V3 {
    const s = b ? this.pre.get(b.handle) : undefined;
    if (!s) { out.x = out.y = out.z = 0; return out; }
    const rx = p.x - s[6], ry = p.y - s[7], rz = p.z - s[8];
    out.x = s[0] + s[4] * rz - s[5] * ry; out.y = s[1] + s[5] * rx - s[3] * rz; out.z = s[2] + s[3] * ry - s[4] * rx;
    return out;
  }
  private va = { x: 0, y: 0, z: 0 }; private vb = { x: 0, y: 0, z: 0 };

  step(dt: number): void {
    const t0 = performance.now(), w = this.world; this.steps++;
    w.timestep = dt;
    let n = 0;
    w.forEachActiveRigidBody((b) => {
      n++;
      let s = this.pre.get(b.handle); if (!s) this.pre.set(b.handle, (s = new Float32Array(9)));
      const v = b.linvel(this.tv); s[0] = v.x; s[1] = v.y; s[2] = v.z;
      const a = b.angvel(this.tv); s[3] = a.x; s[4] = a.y; s[5] = a.z;
      const p = b.worldCom(this.tv as any) ?? b.translation(); s[6] = p.x; s[7] = p.y; s[8] = p.z;
    });
    w.step(this.queue);
    this.pairs.length = 0;
    this.queue.drainCollisionEvents((h1, h2, started) => { if (started) this.pairs.push(h1, h2); });
    for (let i = 0; i < this.pairs.length; i += 2) this.dispatch(this.pairs[i], this.pairs[i + 1]);
    this.stats.ms = performance.now() - t0; this.stats.bodies = n; this.stats.colliders = w.colliders.len();
    if (this.pre.size > 600) this.pre.clear();
  }

  private dispatch(h1: number, h2: number): void {
    const a = this.refs.get(h1), b = this.refs.get(h2); if (!a || !b) return;
    const ca = this.world.getCollider(h1), cb = this.world.getCollider(h2); if (!ca || !cb) return;
    const c = this.contact; let found = false;
    this.world.contactPair(ca, cb, (m, flipped) => {
      if (found) return;
      const nrm = m.normal(this.tv as any); // from collider1 to collider2 of the manifold
      const k = flipped ? 1 : -1;            // we want b -> a
      c.normal.x = nrm.x * k; c.normal.y = nrm.y * k; c.normal.z = nrm.z * k;
      let cnt = m.numSolverContacts(), x = 0, y = 0, z = 0;
      for (let i = 0; i < cnt; i++) { const p = m.solverContactPoint(i); if (p) { x += p.x; y += p.y; z += p.z; } }
      if (!cnt) { // triangle meshes report no solver contacts: use the points on whichever side is not the mesh
        const mesh1 = isMesh(ca), side = mesh1 ? cb : ca, first = mesh1 === flipped, r = side.rotation(), t = side.translation(); let n = 0;
        for (let i = 0; i < m.numContacts(); i++) { if (m.contactDist(i) > 0.06) continue; const p = first ? m.localContactPoint1(i) : m.localContactPoint2(i); if (!p) continue; rotate(this.tq, r, p); x += this.tq.x + t.x; y += this.tq.y + t.y; z += this.tq.z + t.z; n++; }
        cnt = n;
      }
      if (cnt) { c.point.x = x / cnt; c.point.y = y / cnt; c.point.z = z / cnt; found = true; }
    });
    if (!found) return;
    const ba = ca.parent(), bb = cb.parent(), va = this.velAt(ba, c.point, this.va), vb = this.velAt(bb, c.point, this.vb);
    c.speed = Math.max(0, -((va.x - vb.x) * c.normal.x + (va.y - vb.y) * c.normal.y + (va.z - vb.z) * c.normal.z));
    c.a = a; c.b = b; c.ca = ca; c.cb = cb; c.started = true;
    for (const f of this.listeners) f(c);
  }
}
