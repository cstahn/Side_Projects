/** The way for the map in the corner (ModeView.path). Always there when there is a goal; the arrows on the road are `route` and have their own switch. */
import type { ModeView } from '../core/contracts';
import type { V3 } from '../core/types';

type Path = NonNullable<ModeView['path']>;
/** What it needs of a strip (rivals/course.ts). */ interface Line { readonly len: number; place(s: number, side: number, out: V3): V3 }
let keys = 0; const Q: V3 = { x: 0, y: 0, z: 0 };

/** Leaves out every point that is less than `tol` metres beside the line without it. Points are x, z in turn; the two ends stay. */
export function thin(p: readonly number[], tol: number): number[] {
  const n = p.length >> 1; if (n < 3) return [...p]; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const todo = [0, n - 1];
  while (todo.length) {
    const b = todo.pop()!, a = todo.pop()!, ax = p[a * 2], az = p[a * 2 + 1], dx = p[b * 2] - ax, dz = p[b * 2 + 1] - az, l2 = dx * dx + dz * dz; let far = tol, k = -1;
    for (let i = a + 1; i < b; i++) { const x = p[i * 2] - ax, z = p[i * 2 + 1] - az, t = l2 > 1e-6 ? Math.min(1, Math.max(0, (x * dx + z * dz) / l2)) : 0, d = Math.hypot(x - dx * t, z - dz * t); if (d > far) { far = d; k = i; } } // to the piece, not to the endless line: a way that turns round keeps its far end
    if (k > 0) { keep[k] = 1; todo.push(a, k, k, b); }
  }
  const o: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]); return o;
}
/** From `from` over the goal at `goal` to `end`, metres on the strip. `to` = the place itself when it lies beside the road. */
export function pathOf(S: Line, from: number, goal: number, end: number, to?: V3): Path {
  const cut = (a: number, b: number): number[] => { const p: number[] = []; for (let s = a; s < b - 1; s += 5) { S.place(s, 0, Q); p.push(Q.x, Q.z); } S.place(b, 0, Q); p.push(Q.x, Q.z); return p; };
  return pathFrom(cut(Math.min(from, goal), goal), end > goal + 5 ? cut(goal, end) : [], to);
}
/** The same from ready points, x and z in turn: the way to the goal, and what follows it (beginning with the goal). */
export function pathFrom(a: number[], b: number[] = [], to?: V3): Path {
  if (to && Math.hypot(a[a.length - 2] - to.x, a[a.length - 1] - to.z) > 3) a.push(to.x, to.z); const A = thin(a, 0.8), B = b.length ? thin(b, 0.8) : []; return { key: ++keys, line: new Float32Array([...A, ...B.slice(2)]), next: (A.length >> 1) - 1 };
}
