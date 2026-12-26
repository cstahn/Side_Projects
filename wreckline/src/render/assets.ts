import * as THREE from 'three';
import type { IAssets, PackMesh } from '../core/contracts';
import { Kind } from './kinds';
import { breath, feed, soon, whole } from './packs';
import { fold, unfold, type Part } from './fold';
import { magicOf, meshesFrom, meshesOf, midsFrom, midsOf, plainMeshesOf, type Entry, type Mid, type Raw } from './unpack';

declare module '../core/contracts' { interface PackMesh { /** An even coarser list of triangles than `mid` (about 12 %), for cars that are small in the picture, for shadows and for the wet road. */ far?: Uint16Array | Uint32Array } }

/** All triangles of a car body in one list, for every step of fineness the solid ones first and then what one can look through (panes, lamp covers): two draws near the camera, one everywhere else. */
export interface Lists { index: THREE.BufferAttribute; /** Full, middle, far: [first, how many solid, how many see-through]. A step the pack does not have is the one before. */ step: readonly (readonly [number, number, number])[] }
const made = new WeakMap<PackMesh, Lists>(); /** Nobody drives this body any more (vehicle/view.ts): its list is made again when somebody does. */ export const dropLists = (m: PackMesh): void => { made.delete(m); };
export function lists(m: PackMesh): Lists {
  let L = made.get(m); if (L) return L; const g = m.geometry, src = g.index!.array, kind = g.attributes.aMat.array, all = [src, m.mid, m.far], total = all.reduce((n, a) => n + (a?.length ?? 0), 0), I = g.attributes.position.count > 65535 ? new Uint32Array(total) : new Uint16Array(total), step: [number, number, number][] = []; let at = 0;
  for (const a of all) { if (!a) { step.push(step[step.length - 1]); continue; } const first = at, panes: number[] = []; for (let i = 0; i < a.length; i += 3) { const k = kind[a[i] * 4]; if (k === Kind.GLASS || k === Kind.LENS) panes.push(i); else { I[at++] = a[i]; I[at++] = a[i + 1]; I[at++] = a[i + 2]; } } const solid = at - first; for (const i of panes) { I[at++] = a[i]; I[at++] = a[i + 1]; I[at++] = a[i + 2]; } step.push([first, solid, at - first - solid]); }
  L = { index: new THREE.BufferAttribute(I, 1), step }; made.set(m, L); return L;
}

/** A whole pack, unzipped if needed. Dev pages, tools and small things. The game itself reads its big packs a mesh at a time (Assets.load). */
export async function grabPack(url: string): Promise<ArrayBuffer> { const b = await whole(url); return b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer; }

/** The back of a bend sign is bare grey metal. In the pack it is as black as the front, and by day a row of them looked like holes in the picture. */
export function bareBack(g: THREE.BufferGeometry): void {
  if (!(g.attributes.normal.array instanceof Int8Array)) return; const N = g.attributes.normal.array, C = g.attributes.aCol.array as Uint8Array; for (let i = 0; i < C.length; i += 4) if (N[i + 2] > 90 && Math.max(C[i], C[i + 1], C[i + 2]) < 60) { C[i] = 104; C[i + 1] = 108; C[i + 2] = 118; } // the front looks along -z
}

/** Zeros for meshes without texture places (all cars). They all look into the same ones: nobody writes there, and 14 cars would need 8 MB of them. */
let zeros = new ArrayBuffer(0); const nothing = (bytes: number): ArrayBuffer => (zeros.byteLength >= bytes ? zeros : (zeros = new ArrayBuffer(Math.max(bytes, 320000))));
/** Reads the .bin packs written by tools/blender/wl.py. */
export class Assets implements IAssets {
  private meshes = new Map<string, PackMesh>();
  private textures = new Map<string, THREE.Texture>();

  /** The packs of the game, one after the other, each a mesh at a time: at no moment is a whole pack in memory. The lists of coarser triangles must come after the bodies they belong to. */
  async load(urls: readonly string[], progress: (p: number) => void = () => {}): Promise<void> {
    for (let k = 0; k < urls.length; k++) {
      const f = feed(urls[k]), top = await f.take(8), magic = magicOf(top); let t = performance.now(); const step = async (): Promise<void> => { if (performance.now() - t < 30) return; progress((k + (f.size ? f.taken / f.size : .5)) / urls.length); await breath(); t = performance.now(); };
      if (magic === 'WLP2') { let next = false; for await (const [name, e, raw] of meshesFrom(f, top)) { this.put(name, e, raw); if (!next && f.taken > f.size * .5) { soon(urls[k + 1]); next = true; } await step(); } }
      else if (magic === 'WLC2') { soon(urls[k + 1]); for await (const [name, e] of midsFrom(f, top)) { this.putMid(name, e); await step(); } }
      else { const left = await f.rest(), b = new Uint8Array(8 + left.length); b.set(top); b.set(left, 8); if (magic === 'WLM1') this.addMids(b.buffer); else this.addPack(b.buffer); } // dev mode: the plain file
      progress((k + 1) / urls.length);
    }
  }
  // ---------------------------------------------------------------- cars nobody drives lie folded (fold.ts)
  /** The zipped numbers of a body, and the sizes of its two coarser lists. They stay when it is opened: closing it again is only letting go. */
  private folded = new Map<string, { z: Uint8Array; mid: number; far: number; open: boolean }>(); private grids = new WeakMap<THREE.BufferGeometry, { lo: number[]; ext: number[] }>(); private asked = new Set<string>();
  /** All its lists: `P` = the places in the steps of the pack, one of 65535 of the size of the body. */
  private static parts(P: Uint16Array, N: Int16Array, C: Uint8Array, M: Uint8Array, I: Uint16Array, mid: Uint16Array, far: Uint16Array): Part[] { return [{ a: P, w: 3 }, { a: N, w: 4 }, { a: C, w: 4 }, { a: M, w: 4 }, { a: I, w: 3 }, { a: mid, w: 3 }, { a: far, w: 3 }]; }
  /** Folds these bodies, one after the other, all but those somebody has asked for meanwhile. Where a browser cannot zip they stay as they are. */
  async fold(names: readonly string[]): Promise<void> {
    this.asked.clear(); for (const name of names) {
      const m = this.meshes.get(name), g = m?.geometry, A = g?.attributes, I = g?.index?.array, grid = g && this.grids.get(g), no = new Uint16Array(0); if (!m || !A || !grid || this.folded.has(name) || !(I instanceof Uint16Array) || !(A.normal.array instanceof Int16Array) || m.mid instanceof Uint32Array || m.far instanceof Uint32Array) continue;
      const F = A.position.array, P = new Uint16Array(F.length); for (let i = 0; i < F.length; i++) P[i] = Math.round(((F[i] - grid.lo[i % 3]) / (grid.ext[i % 3] || 1)) * 65535); const z = await fold(Assets.parts(P, A.normal.array, A.aCol.array as Uint8Array, A.aMat.array as Uint8Array, I, m.mid ?? no, m.far ?? no)); if (!z) return;
      this.folded.set(name, { z, mid: m.mid?.length ?? 0, far: m.far?.length ?? 0, open: true }); if (!this.asked.has(name)) this.close(name); await breath();
    }
  }
  /** Lets go of the open numbers of a body. Only when nothing draws or bends it any more (vehicle/view.ts, trim). */
  close(name: string): void { const f = this.folded.get(name), m = this.meshes.get(name); if (!f?.open || !m) return; f.open = false; const g = m.geometry, A = g.attributes as Record<string, THREE.BufferAttribute>; A.position.array = new Float32Array(0); A.normal.array = new Int16Array(0); A.aCol.array = new Uint8Array(0); A.aMat.array = new Uint8Array(0); g.index!.array = new Uint16Array(0); if (f.mid) m.mid = new Uint16Array(0); if (f.far) m.far = new Uint16Array(0); }
  /** Names of the bodies that are open now although they could be folded. */ get opened(): string[] { return [...this.folded].filter(([, f]) => f.open).map(([n]) => n); }
  private open(m: PackMesh, f: { z: Uint8Array; mid: number; far: number; open: boolean }): void {
    f.open = true; const g = m.geometry, A = g.attributes as Record<string, THREE.BufferAttribute>, n = A.position.count, { lo, ext } = this.grids.get(g)!, Q = new Uint16Array(n * 3), P = new Float32Array(n * 3), N = new Int16Array(n * 4), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), I = new Uint16Array(g.index!.count), mid = new Uint16Array(f.mid), far = new Uint16Array(f.far);
    unfold(f.z, Assets.parts(Q, N, C, M, I, mid, far)); for (let i = 0; i < Q.length; i++) P[i] = (Q[i] / 65535) * ext[i % 3] + lo[i % 3]; A.position.array = P; A.normal.array = N; A.aCol.array = C; A.aMat.array = M; g.index!.array = I; if (f.mid) m.mid = mid; if (f.far) m.far = far;
  }
  /** A plain pack from Blender, or a small one from a build (unpack.ts). */
  addPack(buf: ArrayBuffer): void { const magic = magicOf(buf); if (magic !== 'WLP1' && magic !== 'WLP2') throw new Error('Not a model pack of this game'); for (const [name, e, raw] of magic === 'WLP2' ? meshesOf(buf) : plainMeshesOf(buf)) this.put(name, e, raw); }
  private put(name: string, e: Entry, { P, N, C, M, U, D, I }: Raw): void {
    const vc = e.vc, g = new THREE.BufferGeometry(); this.grids.set(g, { lo: e.lo, ext: e.ext });
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); // 16 bits: car paint mirrors the street, and eight would show as steps in it
    g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(M, 4, false));
    g.setAttribute('uv', new THREE.BufferAttribute(U ?? new Float32Array(nothing(vc * 8), 0, vc * 2), 2));
    g.setAttribute('aCol2', new THREE.BufferAttribute(D ?? new Uint8Array(nothing(vc * 4), 0, vc * 4), 4, false));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const b = g.boundingBox!;
    this.meshes.set(name, { name, geometry: g, meta: (e.meta ?? {}) as PackMesh['meta'], lo: { ...b.min }, hi: { ...b.max }, tris: e.ic / 3 });
    if (name.startsWith('p_sign_arrow')) { bareBack(g); this.mirror(name, name.replace('arrow', 'arrow_l')); }
  }
  /** Coarser triangles for the car bodies and the crane (tools/car-mids.mjs); call it after their packs. Every entry: vc corners, sum of the full list, the middle list, and optionally the far one (about 12 %). A list that was made for another body is ignored: that one keeps its full body, and so does a body with an empty list, which does not look right with fewer triangles. */
  addMids(buf: ArrayBuffer): void { for (const [name, e] of midsOf(buf)) this.putMid(name, e); }
  private putMid(name: string, e: Mid): void { const m = this.meshes.get(name), I = m?.geometry.index?.array; if (!m || !I || m.geometry.attributes.position.count !== e.vc) return; let h = 2166136261; for (let i = 0; i < I.length; i++) h = Math.imul(h ^ I[i], 16777619); if (h >>> 0 === e.sum) { if (e.mid) m.mid = e.mid; if (e.far) m.far = e.far; } else console.warn('cars_mid.bin does not fit ' + name + ': run node tools/car-mids.mjs'); }
  /** A small shape that was drawn in code, in the same format (world/propdefs-boom.ts). */
  add(name: string, g: THREE.BufferGeometry, meta: Record<string, unknown> = {}): void { if (this.meshes.has(name)) return; g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingBox!; this.meshes.set(name, { name, geometry: g, meta: meta as PackMesh['meta'], lo: { x: b.min.x, y: b.min.y, z: b.min.z }, hi: { x: b.max.x, y: b.max.y, z: b.max.z }, tris: g.index!.count / 3 }); }
  /** The same mesh seen in a mirror (left and right swapped). */
  private mirror(from: string, to: string): void {
    const m = this.mesh(from), g = m.geometry.clone(), P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index!.array; for (let i = 0; i < P.length; i += 3) P[i] = -P[i]; for (let i = 0; i < N.length; i += 4) N[i] = -N[i]; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
    g.computeBoundingSphere(); g.computeBoundingBox(); const b = g.boundingBox!, meta = { ...m.meta } as PackMesh['meta'] & { off?: number[] }; if (meta.off) meta.off = [-meta.off[0], meta.off[1], meta.off[2]]; this.meshes.set(to, { name: to, geometry: g, meta, lo: { ...b.min }, hi: { ...b.max }, tris: m.tris });
  }
  mesh(name: string): PackMesh { const m = this.meshes.get(name); if (!m) throw new Error(`Missing mesh "${name}"`); this.asked.add(name); const f = this.folded.get(name); if (f && !f.open) this.open(m, f); return m; }
  has(name: string): boolean { return this.meshes.has(name); }
  names(prefix = ''): string[] { return [...this.meshes.keys()].filter((n) => n.startsWith(prefix)); }
  setTexture(name: string, t: THREE.Texture): void { this.textures.set(name, t); }
  texture(name: string): THREE.Texture { const t = this.textures.get(name); if (!t) throw new Error(`Missing texture "${name}"`); return t; }
}
