import { test } from 'vitest';
import { buildMap } from '../src/world/world';
import { candy } from '../src/world/districts/candy';
import { DISTRICTS } from '../src/world/districts/index';
import { buildLaneGraph } from '../src/world/lanes';
import { candyWays } from '../src/world/districts/candy-plan';
test('g', () => {
  const D = DISTRICTS.includes(candy) ? DISTRICTS : [...DISTRICTS, candy]; const m = buildMap(1203, D); console.log('loop all', m.graph.problems, 'sky', m.skyway.problems, 'tris', m.b.triangles, 'props', m.b.props.length, 'ms', m.ms.toFixed(0));
  console.log('loop ways', buildLaneGraph(candyWays()).problems); for (const n of ['rS', 'rSE', 'rSW', 'bHillCoast', 'bDocksCoast']) { const j = m.graph.junctions.find((q) => q.node === n)!; console.log('loop', n, j.kind, j.arms.map((a) => m.graph.segments[a.segment].road + ' y' + a.pos.y.toFixed(1) + ' trim ' + a.trim.toFixed(0)).join(', ')); }
}, 120000);
