import { test } from 'vitest';
import { buildMap } from '../src/world/world';
import { candy } from '../src/world/districts/candy';
import { traceEdges } from '../src/world/districts/candy-ground';
test('g', () => {
  const m = buildMap(1203, [candy]); console.log("loop tris", m.b.triangles, "props", m.b.props.length, "lamps", m.b.lamps.length);
  for (const e of traceEdges(m.graph)) { const X = e.pts.map((p) => p.x), Z = e.pts.map((p) => p.z); console.log('loop', e.closed, e.pts.length, 'x', Math.min(...X).toFixed(0), Math.max(...X).toFixed(0), 'z', Math.min(...Z).toFixed(0), Math.max(...Z).toFixed(0)); const near = e.pts.map((p, i) => [i, p.x, p.z]).filter(([, x, z]) => Math.abs(x + 84) < 4 && z > 650 && z < 676); if (near.length) console.log('loop   near', near.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' | ')); }
  const j = m.graph.junctions.find((q) => q.node === 'clN')!; console.log('loop', j.outline.map((p) => p.x.toFixed(1) + ',' + p.z.toFixed(1)).join(' ')); for (const a of j.arms) console.log('loop', m.graph.segments[a.segment].road, a.end, 'L', a.left.x.toFixed(1), a.left.z.toFixed(1), 'R', a.right.x.toFixed(1), a.right.z.toFixed(1));
}, 60000);
