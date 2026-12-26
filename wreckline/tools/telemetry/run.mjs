#!/usr/bin/env node
/** Runs a telemetry script: node tools/telemetry/run.mjs drive [args...]  (scripts are tools/telemetry/<name>.ts with a default export) */
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url)), [name = 'drive', ...args] = process.argv.slice(2);
const s = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: '/tmp/wreckline-telemetry-' + process.pid });
try { await (await s.ssrLoadModule(`/tools/telemetry/${name}.ts`)).default(args); } finally { await s.close(); }
process.exit(0);
