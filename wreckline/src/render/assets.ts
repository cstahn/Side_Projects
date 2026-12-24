import * as THREE from 'three';
import type { IAssets, PackMesh } from '../core/contracts';
import { Kind } from './kinds';

declare module '../core/contracts' { interface PackMesh { /** An even coarser list of triangles than `mid` (about 12 %), for cars that are small in the picture, for shadows and for the wet road. */ far?: Uint16Array | Uint32Array } }

/** All triangles of a car body in one list, for every step of fineness the solid ones first and then what one can look through (panes, lamp covers): two draws near the camera, one everywhere else. */
export interface Lists { index: THREE.BufferAttribute; /** Full, middle, far: [first, how many solid, how many see-through]. A step the pack does not have is the one before. */ step: readonly (readonly [number, number, number])[] }
const made = new WeakMap<PackMesh, Lists>();
export function lists(m: PackMesh): Lists {
  let L = made.get(m); if (L) return L; const g = m.geometry, src = g.index!.array, kind = g.attributes.aMat.array, all = [src, m.mid, m.far], total = all.reduce((n, a) => n + (a?.length ?? 0), 0), I = g.attributes.position.count > 65535 ? new Uint32Array(total) : new Uint16Array(total), step: [number, number, number][] = []; let at = 0;
  for (const a of all) { if (!a) { step.push(step[step.length - 1]); continue; } const first = at, panes: number[] = []; for (let i = 0; i < a.length; i += 3) { const k = kind[a[i] * 4]; if (k === Kind.GLASS || k === Kind.LENS) panes.push(i); else { I[at++] = a[i]; I[at++] = a[i + 1]; I[at++] = a[i + 2]; } } const solid = at - first; for (const i of panes) { I[at++] = a[i]; I[at++] = a[i + 1]; I[at++] = a[i + 2]; } step.push([first, solid, at - first - solid]); }
  L = { index: new THREE.BufferAttribute(I, 1), step }; made.set(m, L); return L;
}

/** Loads a pack from a file or an inlined data: address (some web views refuse to fetch those), unzipping if needed. */
export async function grabPack(url: string): Promise<ArrayBuffer> {
  let b: Uint8Array<ArrayBuffer>;
  if (url.startsWith('data:')) { const s = atob(url.slice(url.indexOf(',') + 1)); b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); }
  else { const r = await fetch(url); if (!r.ok && r.status !== 0) throw new Error(`${r.status} ${url}`); b = new Uint8Array(await r.arrayBuffer()); }
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** The back of a bend sign is bare grey metal. In the pack it is as black as the front, and by day a row of them looked like holes in the picture. */
export function bareBack(g: THREE.BufferGeometry): void {
  if (!(g.attributes.normal.array instanceof Int8Array)) return; const N = g.attributes.normal.array, C = g.attributes.aCol.array as Uint8Array; for (let i = 0; i < C.length; i += 4) if (N[i + 2] > 90 && Math.max(C[i], C[i + 1], C[i + 2]) < 60) { C[i] = 104; C[i + 1] = 108; C[i + 2] = 118; } // the front looks along -z
}

/** Reads the .bin packs written by tools/blender/wl.py. */
export class Assets implements IAssets {
  private meshes = new Map<string, PackMesh>();
  private textures = new Map<string, THREE.Texture>();

  addPack(buf: ArrayBuffer): void {
    const dv = new DataView(buf), magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== 'WLP1') throw new Error('Not a model pack of this game');
    const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n;
    for (const [name, e] of Object.entries<any>(head.meshes)) {
      const vc = e.vc as number, q = new Uint16Array(buf, base + e.pos, vc * 4), P = new Float32Array(vc * 3);
      for (let i = 0; i < vc; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = (q[i * 4 + k] / 65535) * e.ext[k] + e.lo[k];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(e.n16 ? new Int16Array(buf, base + e.nrm, vc * 4) : new Int8Array(buf, base + e.nrm, vc * 4), 4, true)); // 16 bits: car paint mirrors the street, and eight would show as steps in it
      g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(buf, base + e.col, vc * 4), 4, true));
      g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(buf, base + e.mat, vc * 4), 4, false));
      g.setAttribute('uv', new THREE.BufferAttribute(e.uv !== undefined ? new Float32Array(buf, base + e.uv, vc * 2) : new Float32Array(vc * 2), 2));
      g.setAttribute('aCol2', new THREE.BufferAttribute(e.col2 !== undefined ? new Uint8Array(buf, base + e.col2, vc * 4) : new Uint8Array(vc * 4), 4, false));
      g.setIndex(new THREE.BufferAttribute(e.i32 ? new Uint32Array(buf, base + e.idx, e.ic) : new Uint16Array(buf, base + e.idx, e.ic), 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const b = g.boundingBox!;
      this.meshes.set(name, { name, geometry: g, meta: e.meta ?? {}, lo: { ...b.min }, hi: { ...b.max }, tris: e.ic / 3 });
      if (name.startsWith('p_sign_arrow')) { bareBack(g); this.mirror(name, name.replace('arrow', 'arrow_l')); }
    }
  }
  /** Coarser triangles for the car bodies and the crane (tools/car-mids.mjs); call it after their packs. Every entry: vc corners, sum of the full list, `at` and `n` = the middle list, and optionally `at2` and `n2` = the far one (about 12 %). A list that was made for another body is ignored: that one keeps its full body, and so does a body with an empty list, which does not look right with fewer triangles. */
  addMids(buf: ArrayBuffer): void {
    const dv = new DataView(buf), n = dv.getUint32(4, true), t = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Record<string, { vc: number; sum: number; at: number; n: number; at2?: number; n2?: number }>;
    for (const [name, e] of Object.entries(t)) { const m = this.meshes.get(name), I = m?.geometry.index?.array; if (!m || !I || m.geometry.attributes.position.count !== e.vc) continue; let h = 2166136261; for (let i = 0; i < I.length; i++) h = Math.imul(h ^ I[i], 16777619); if (h >>> 0 === e.sum) { if (e.n) m.mid = new Uint16Array(buf, 8 + n + e.at, e.n); if (e.n2) m.far = new Uint16Array(buf, 8 + n + e.at2!, e.n2); } else console.warn('cars_mid.bin does not fit ' + name + ': run node tools/car-mids.mjs'); }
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
