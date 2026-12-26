/* Fingerprint of everything that decides what the island looks like: the sources of src/world and the few modules they use.
   Used by tools/bake-map.mjs and by vite.config.ts (define: { __MAP_HASH__: JSON.stringify(mapHash()) }). */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SKIP = /(-dev|\.test)\.ts$|world\/(world|eyes|horizon|models|props|setpieces|shopglass|stock|harm|chain|propboom|houses|houses-kinds|houseparts)\.ts$|world\/setpieces\//;
export function mapHash(root = ROOT) {
  const files = [], walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.ts') && !SKIP.test(f)) files.push(f); } };
  walk(path.join(root, 'src/world')); for (const f of ['src/core/math.ts', 'src/core/rng.ts', 'src/render/kinds.ts', 'src/render/layers.ts']) files.push(path.join(root, f));
  const h = crypto.createHash('sha1'); for (const f of files.sort()) h.update(path.relative(root, f)).update(fs.readFileSync(f)); return h.digest('hex').slice(0, 16);
}
