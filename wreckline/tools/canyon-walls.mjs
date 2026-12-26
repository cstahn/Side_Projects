#!/usr/bin/env node
/* Writes the big shape of the canyon walls (wallShape in src/world/districts/redrock-land.ts), cut every 2 m, for tools/blender/map_canyon.py, which carves the rock you see from it.
   node tools/canyon-walls.mjs out.json      Run both again after a change to WALLS, wallShape or the land in front of the walls. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.resolve(process.argv[2]); process.chdir(root);
const srv = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { buildMap } = await srv.ssrLoadModule('/src/world/world.ts'), L = await srv.ssrLoadModule('/src/world/districts/redrock-land.ts'), { redrock } = await srv.ssrLoadModule('/src/world/districts/redrock.ts'), only = process.argv.includes('--alone'), { b } = only ? buildMap(1203, [redrock]) : buildMap(), r = (x) => Math.round(x * 1000) / 1000;
  const walls = L.WALLS.map((w) => { const { C, rows, calm, cut } = L.wallShape(b, w, cut0(w) ? 1.5 : 2), coarse = L.wallShape(b, w); return { id: w.id, cut, cols: C.map((c, i) => ({ s: r(c.s), n: [r(c.nx), r(c.nz)], calm: r(calm[i]), g: r(Math.min(b.terrain.groundY(c.x - c.nx * 1.5, c.z - c.nz * 1.5), b.terrain.groundY(c.x, c.z))) })), rows: rows.map((q) => q.map((p) => [r(p.x), r(p.y), r(p.z)])), ss: coarse.C.map((c) => r(c.s)), solid: coarse.rows.map((q) => q.map((p) => [r(p.x), r(p.y), r(p.z)])) }; });
  fs.writeFileSync(out, JSON.stringify({ strata: L.STRATA, walls })); console.log(walls.map((w) => `${w.id} ${w.cols.length} columns, ${w.cols.at(-1).s.toFixed(0)} m`).join('; '));
} catch (e) { console.error(e); process.exitCode = 1; }
function cut0(w) { return w.id.startsWith('bench'); }
await srv.close(); process.exit();
