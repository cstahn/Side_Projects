import * as THREE from 'three';

/** Lets go of this list of numbers as soon as the graphics chip has it. Reading it afterwards gives nothing, and sending it again fails loudly: only for shapes that never change. After a lost context the page starts over (main.ts), nobody needs them then. */
export function freeAfter(a: THREE.BufferAttribute): void { a.onUpload(function (this: THREE.BufferAttribute) { this.array = new (this.array.constructor as new (n: number) => THREE.TypedArray)(0); }); }
/** The same for a whole shape. Its size is worked out before. `keep` = names of attributes ('index' too) somebody reads later. */
export function letGo<T extends THREE.BufferGeometry>(g: T, keep: readonly string[] = []): T {
  if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); for (const [n, a] of [...Object.entries(g.attributes), ['index', g.index]] as [string, THREE.BufferAttribute | null][]) if (a && !keep.includes(n)) freeAfter(a); return g;
}
/** For a shape that was sent piece by piece and is now complete: the next picture sends what is missing, and then ours goes. */
export function letGoSoon(g: THREE.BufferGeometry): void { for (const a of [...Object.values(g.attributes), g.index] as (THREE.BufferAttribute | null)[]) if (a) { freeAfter(a); a.addUpdateRange(0, a.itemSize); a.needsUpdate = true; } }
