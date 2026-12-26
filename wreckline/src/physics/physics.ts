import RAPIER from '@dimforge/rapier3d-compat';
import type { ActorId, V3 } from '../core/types';
import { rotate } from '../core/math';
import type { ColliderRef, Contact, IEvents, IPhysics, RayHit, BlastMore } from '../core/contracts';

const isMesh = (c: RAPIER.Collider) => { const t = c.shapeType(); return t === RAPIER.ShapeType.TriMesh || t === RAPIER.ShapeType.HeightField; };

let ready: Promise<void> | null = null;
export const initRapier = () => (ready ??= RAPIER.init());

/** Thin layer over Rapier: tags, rays, and contacts measured with the speeds from BEFORE the step. */
const LIVE = (c: RAPIER.Collider): boolean => c.isEnabled() && c.parent()?.isEnabled() !== false;
export class Physics implements IPhysics {
  readonly R = RAPIER;
  readonly world: RAPIER.World;
  readonly gravity = 19;
  readonly stats = { ms: 0, bodies: 0, colliders: 0 };
  private refs = new Map<number, ColliderRef>();
  private queue = new RAPIER.EventQueue(true);
  private listeners: ((c: Contact) => void)[] = [];
  private rayObj = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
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

  ray(o: V3, d: V3, max: number, filter: number, ignore?: RAPIER.RigidBody): RayHit | null {
    const r = this.rayObj; r.origin.x = o.x; r.origin.y = o.y; r.origin.z = o.z; r.dir.x = d.x; r.dir.y = d.y; r.dir.z = d.z;
    let h = this.world.castRayAndGetNormal(r, max, true, undefined, this.groups(0xffff, filter), undefined, ignore);
    // what was switched off a moment ago (a set piece that stands again) stays in the search tree until the next step
    if (h && !LIVE(h.collider)) h = this.world.castRayAndGetNormal(r, max, true, undefined, this.groups(0xffff, filter), undefined, ignore, LIVE);
    if (!h) return null;
    const t = h.timeOfImpact, out = this.hit;
    out.dist = t; out.point.x = o.x + d.x * t; out.point.y = o.y + d.y * t; out.point.z = o.z + d.z * t;
    out.normal.x = h.normal.x; out.normal.y = h.normal.y; out.normal.z = h.normal.z;
    out.ref = this.refs.get(h.collider.handle);
    return out;
  }
  onContact(f: (c: Contact) => void): void { this.listeners.push(f); }

  explode(pos: V3, radius: number, power: number, instigator: ActorId, more?: BlastMore): void {
    const spared = more?.spare?.body.handle;
    this.world.forEachActiveRigidBody(() => {}); // keep islands fresh before waking bodies
    this.world.bodies.forEach((b) => {
      if (!b.isDynamic() || b.handle === spared) return;
      const p = b.translation(this.tv), dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z, d = Math.hypot(dx, dy, dz);
      if (d > radius) return;
      const k = (1 - d / radius) * power * b.mass(), l = d || 1;
      b.applyImpulse({ x: (dx / l) * k, y: (dy / l) * k + k * 0.55, z: (dz / l) * k }, true);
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
    const t0 = performance.now(), w = this.world;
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
