import * as THREE from 'three';
import type { IAssets, PackMesh } from '../core/contracts';
import { bytesOf, inlined } from './inlined';
import { Kind } from './kinds';
import { magicOf, meshesOf, midsOf, plainMeshesOf } from './unpack';

declare module '../core/contracts' { interface PackMesh { /** An even coarser list of triangles than `mid` (about 12 %), for cars that are small in the picture, for shadows and for the wet road. */ far?: Uint16Array | Uint32Array } }

/** All triangles of a car body in one list, for every step of fineness the solid ones first and then what one can look through (panes, lamp covers): two draws near the camera, one everywhere else. */
export interface Lists { index: THREE.BufferAttribute; /** Full, middle, far: [first, how many solid, how many see-through]. A step the pack does not have is the one before. */ step: readonly (readonly [number, number, number])[] }
const made = new WeakMap<PackMesh, Lists>();
export function lists(m: PackMesh): Lists {
  let L = made.get(m); if (L) return L; const g = m.geometry, src = g.index!.array, kind = g.attributes.aMat.array, all = [src, m.mid, m.far], total = all.reduce((n, a) => n + (a?.length ?? 0), 0), I = g.attributes.position.count > 65535 ? new Uint32Array(total) : new Uint16Array(total), step: [number, number, number][] = []; let at = 0;
  for (const a of all) { if (!a) { step.push(step[step.length - 1]); continue; } const first = at, panes: number[] = []; for (let i = 0; i < a.length; i += 3) { const k = kind[a[i] * 4]; if (k === Kind.GLASS || k === Kind.LENS) panes.push(i); else { I[at++] = a[i]; I[at++] = a[i + 1]; I[at++] = a[i + 2]; } } const solid = at - first; for (const i of panes) { I[at++] = a[i]; I[at++] = a[i + 1]; I[at++] = a[i + 2]; } step.push([first, solid, at - first - solid]); }
  L = { index: new THREE.BufferAttribute(I, 1), step }; made.set(m, L); return L;
}

/** Loads a pack from a file or from inside the page (some web views refuse to fetch data: addresses), unzipping if needed. */
export async function grabPack(url: string): Promise<ArrayBuffer> {
  let b: Uint8Array<ArrayBuffer>; const text = inlined(url);
  if (text !== null) b = bytesOf(text);
  else { const r = await fetch(url); if (!r.ok && r.status !== 0) throw new Error(`${r.status} ${url}`); b = new Uint8Array(await r.arrayBuffer()); }
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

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

  /** A plain pack from Blender, or a small one from a build (unpack.ts). */
  addPack(buf: ArrayBuffer): void {
    const magic = magicOf(buf); if (magic !== 'WLP1' && magic !== 'WLP2') throw new Error('Not a model pack of this game');
    for (const [name, e, { P, N, C, M, U, D, I }] of magic === 'WLP2' ? meshesOf(buf) : plainMeshesOf(buf)) {
      const vc = e.vc, g = new THREE.BufferGeometry();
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
  }
  /** Coarser triangles for the car bodies and the crane (tools/car-mids.mjs); call it after their packs. Every entry: vc corners, sum of the full list, the middle list, and optionally the far one (about 12 %). A list that was made for another body is ignored: that one keeps its full body, and so does a body with an empty list, which does not look right with fewer triangles. */
  addMids(buf: ArrayBuffer): void {
    for (const [name, e] of midsOf(buf)) { const m = this.meshes.get(name), I = m?.geometry.index?.array; if (!m || !I || m.geometry.attributes.position.count !== e.vc) continue; let h = 2166136261; for (let i = 0; i < I.length; i++) h = Math.imul(h ^ I[i], 16777619); if (h >>> 0 === e.sum) { if (e.mid) m.mid = e.mid; if (e.far) m.far = e.far; } else console.warn('cars_mid.bin does not fit ' + name + ': run node tools/car-mids.mjs'); }
  }
  /** The same mesh seen in a mirror (left and right swapped). */
  private mirror(from: string, to: string): void {
    const m = this.mesh(from), g = m.geometry.clone(), P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index!.array; for (let i = 0; i < P.length; i += 3) P[i] = -P[i]; for (let i = 0; i < N.length; i += 4) N[i] = -N[i]; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
    g.computeBoundingSphere(); g.computeBoundingBox(); const b = g.boundingBox!, meta = { ...m.meta } as PackMesh['meta'] & { off?: number[] }; if (meta.off) meta.off = [-meta.off[0], meta.off[1], meta.off[2]]; this.meshes.set(to, { name: to, geometry: g, meta, lo: { ...b.min }, hi: { ...b.max }, tris: m.tris });
  }
  mesh(name: string): PackMesh { const m = this.meshes.get(name); if (!m) throw new Error(`Missing mesh "${name}"`); return m; }
  has(name: string): boolean { return this.meshes.has(name); }
  names(prefix = ''): string[] { return [...this.meshes.keys()].filter((n) => n.startsWith(prefix)); }
  setTexture(name: string, t: THREE.Texture): void { this.textures.set(name, t); }
  texture(name: string): THREE.Texture { const t = this.textures.get(name); if (!t) throw new Error(`Missing texture "${name}"`); return t; }
}
