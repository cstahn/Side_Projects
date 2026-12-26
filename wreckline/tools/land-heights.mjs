#!/usr/bin/env node
/* Writes the finished land for tools/blender/map_range.py: heights of the 4 m grid as 32 bit floats (land.bin) and beside it land.json with the grid, the end of the map (districts/edge.ts) and the roads near the carved slopes.
   node tools/land-heights.mjs out.bin      Run both again after a change to the land in the north or east, or beside the slopes listed in map_range.py. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.resolve(process.argv[2]); process.chdir(root);
const srv = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { buildMap } = await srv.ssrLoadModule('/src/world/world.ts'), { edgeOut } = await srv.ssrLoadModule('/src/world/districts/edge.ts'), W = await srv.ssrLoadModule('/src/world/terrain.ts'), { b, graph } = buildMap(), T = b.terrain, r = (x) => Math.round(x * 100) / 100, n = T.side;
  const edge = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) edge[j * n + i] = edgeOut(W.T0 + i * W.CELL, W.T0 + j * W.CELL);
  fs.writeFileSync(out, Buffer.concat([Buffer.from(T.H.buffer, T.H.byteOffset, T.H.byteLength), Buffer.from(edge.buffer), Buffer.from(T.roadGap.buffer, T.roadGap.byteOffset, T.roadGap.byteLength), Buffer.from(T.kind.buffer, T.kind.byteOffset, T.kind.byteLength)]));
  const g = graph ?? T.graph; fs.writeFileSync(out.replace(/\.bin$/, '') + '.json', JSON.stringify({ side: n, cell: W.CELL, t0: W.T0, roads: g.segments.map((s) => ({ road: s.road, hw: s.halfWidth, pts: s.pts.map((p) => [r(p.x), r(p.y), r(p.z)]) })), props: b.props.map((p) => [p.type, r(p.x), r(p.y), r(p.z), r(p.scale ?? 1)]), models: b.models.map((p) => [p.name, r(p.x), r(p.y), r(p.z), r(p.scale)]) })); console.log(n, 'points a side,', b.props.length, 'props');
} catch (e) { console.error(e); process.exitCode = 1; }
await srv.close(); process.exit();
