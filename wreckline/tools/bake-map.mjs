#!/usr/bin/env node
/* Builds the island headless and packs it into public/assets/map.bin (see src/world/bake.ts).
   node tools/bake-map.mjs [--out public/assets/map.bin] [--check]     --check: only say whether the file is up to date (exit code 1 = stale) */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { createServer } from 'vite'; import { mapHash } from './lib/map-hash.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), A = process.argv.slice(2), k = A.indexOf('--out'), out = path.resolve(root, k < 0 ? 'public/assets/map.bin' : A[k + 1]), hash = mapHash(root);
process.chdir(root); const srv = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } }), cpu = () => { const b = process.cpuUsage(); return (b.user + b.system) / 1000; };
let code = 0; try {
  const B = await srv.ssrLoadModule('/src/world/bake.ts'); if (A.includes('--check')) { const old = fs.existsSync(out) ? B.mapHashOf(new Uint8Array(fs.readFileSync(out))) : null; console.log(old === hash ? 'map.bin is up to date' : `map.bin is ${old ? 'stale' : 'missing'}: run node tools/bake-map.mjs`); code = old === hash ? 0 : 1; }
  else {
    const W = await srv.ssrLoadModule('/src/world/world.ts'), c0 = cpu(), m = W.buildMap(), c1 = cpu(), bytes = B.encodeMap(m, hash), c2 = cpu(); fs.writeFileSync(out, bytes); const back = B.decodeMap(bytes); let n = 0, v = 0; for (const c of back.b.finishSteps()) { n++; v += c.geometry.attributes.position.count; } const c3 = cpu();
    // a model that is in no pack would leave a solid box nobody can see (the subway train did)
    const known = new Set(fs.readdirSync(path.join(root, 'public/assets')).filter((f) => /^(cars|props|map_\w+)\.bin$/.test(f)).flatMap((f) => { const d = fs.readFileSync(path.join(root, 'public/assets', f)); return Object.keys(JSON.parse(d.toString('utf8', 8, 8 + d.readUInt32LE(4))).meshes); })), lost = [...new Set(m.b.models.map((x) => x.name))].filter((x) => !known.has(x)); if (lost.length) { console.error(`these models stand on the map but are in no pack: ${lost.join(', ')}`); code = 1; }
    console.log(`map.bin ${(bytes.length / 1e6).toFixed(2)} MB, zipped ${(zlib.gzipSync(bytes, { level: 9 }).length / 1e6).toFixed(2)} MB, hash ${hash}`); console.log(`build ${(c1 - c0).toFixed(0)} ms, pack ${(c2 - c1).toFixed(0)} ms, unpack ${(c3 - c2).toFixed(0)} ms of processor time; ${n} chunks, ${v} vertices, ${Math.round(back.b.triangles)} triangles, ${back.b.props.length} props, ${back.b.lamps.length} lamps, ${back.b.colliderDefs.length} colliders`);
  }
} catch (e) { console.error(e); code = 1; } await srv.close(); process.exit(code);
