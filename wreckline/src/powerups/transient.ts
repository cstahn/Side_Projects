/** Short visuals that nobody has to look after: rings that roll out over the road and comic-book stars. Fixed number, oldest reused. */
import * as THREE from 'three';
import type { V3, Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import { Art, dials } from './art';

interface One { m: THREE.Mesh; t: number; dur: number; size: number; k: number; kind: 'wave' | 'star' }
interface Flying { m: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; t: number; floor: number; s: THREE.Vector3 }
const MAX = { wave: 6, star: 8 };

export class Transients {
  readonly list: One[] = []; private flying: Flying[] = [];
  constructor(private art: Art, private g: Game) {}
  private add(kind: 'wave' | 'star', dur: number, size: number, k: number, color: number): One {
    let n = 0; for (const o of this.list) if (o.kind === kind) n++;
    if (n >= MAX[kind]) { const i = this.list.findIndex((o) => o.kind === kind); this.art.put(this.list[i].m); this.list.splice(i, 1); }
    const o: One = { m: this.art.take(kind), t: 0, dur, size, k, kind }, u = dials(o.m); u.uCol.value.set(color); u.uK.value = this.g.settings.v.flashes === false ? k * 0.4 : k; u.uAge.value = 0; u.uSeed.value = Math.random() * 6.28; o.m.scale.setScalar(0.01); this.list.push(o); return o;
  }
  /** A wave of light along the road, reaching `r` metres after `dur` seconds. `up` tilts it with the ground. */
  ring(p: V3, r: number, dur: number, color: number, k = 1, up?: V3): void {
    const o = this.add('wave', dur, r, k, color); o.m.position.set(p.x, p.y + 0.12, p.z); if (up) o.m.quaternion.setFromUnitVectors(UP, T.set(up.x, up.y, up.z).normalize()); else o.m.quaternion.identity();
  }
  star(p: V3, size: number, color: number, k = 1): void { const o = this.add('star', 0.34, size, k, color); o.m.position.set(p.x, p.y, p.z); }
  /** Something fell off: throw the mesh itself away, tumbling. It gives itself back. */
  fling(m: THREE.Object3D, v: Vehicle, by: Vehicle | null): void {
    const side = by ? Math.sign((v.pos.x - by.pos.x) * v.right.x + (v.pos.z - by.pos.z) * v.right.z) || 1 : Math.random() < 0.5 ? -1 : 1, k = by ? 9 : 3; if (this.flying.length > 5) this.art.put(this.flying.shift()!.m);
    this.flying.push({ m, t: 0, floor: v.pos.y, s: m.scale.clone(), v: new THREE.Vector3(v.vel.x * 0.85 + v.right.x * side * k + v.fwd.x * 4, 7 + (by ? 3 : 0), v.vel.z * 0.85 + v.right.z * side * k + v.fwd.z * 4), w: new THREE.Vector3(6 + Math.random() * 5, (Math.random() - 0.5) * 14, side * 7) });
  }
  update(dt: number): void {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt; if (f.t > 2) { this.art.put(f.m); this.flying.splice(i, 1); continue; } f.v.y -= 19 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotateX(f.w.x * dt); f.m.rotateY(f.w.y * dt); f.m.rotateZ(f.w.z * dt);
      if (f.m.position.y < f.floor + 0.1 && f.v.y < 0) { f.v.y *= -0.42; f.v.x *= 0.7; f.v.z *= 0.7; f.w.multiplyScalar(0.6); f.m.position.y = f.floor + 0.1; } f.m.scale.copy(f.s).multiplyScalar(f.t > 1.6 ? (2 - f.t) / 0.4 : 1);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i]; o.t += dt; const a = o.t / o.dur; if (a >= 1) { this.art.put(o.m); this.list.splice(i, 1); continue; }
      dials(o.m).uAge.value = a; if (o.kind === 'wave') { const r = Math.max(0.01, o.size * a); o.m.scale.set(r, 1, r); } else o.m.scale.setScalar(o.size);
    }
  }
  clear(): void { for (const f of this.flying) this.art.put(f.m); this.flying.length = 0; for (const o of this.list) this.art.put(o.m); this.list.length = 0; }
}
const UP = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3();
