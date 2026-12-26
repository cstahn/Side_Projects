#!/usr/bin/env node
/* Record what the game really sounds like, without speakers: runs scenes from scenes.js in headless Chromium and saves WAV files.
   tools/lock.sh node tools/audio/render.mjs OUTDIR drive:rivet sweep:muscle:1 mayhem effects ...   (scene[:argument[:argument]])
   WL_ROOT=/other/copy draws another checkout, WL_QUERY='?phone' what a phone plays. */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'); const [out, ...list] = process.argv.slice(2), root = path.resolve(process.env.WL_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')); fs.mkdirSync(out, { recursive: true });
const cache = path.join('/tmp/wl-vite-cache', 'a' + process.pid), srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: cache, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } }); await srv.listen();
const b = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage(); p.setDefaultTimeout(0); let bad = 0;
p.on('pageerror', (e) => { bad = 1; console.error('PAGE ERROR', e.message); }); p.on('console', (m) => { if (m.type() !== 'debug' && m.type() !== 'log' && m.type() !== 'info') console.error(`[${m.type()}]`, m.text().slice(0, 400)); });
await p.goto(srv.resolvedUrls.local[0] + 'audio-dev.html' + (process.env.WL_QUERY ?? '')); await p.evaluate('window.__hold = true'); await p.addScriptTag({ type: 'module', url: '/tools/audio/scenes.js' }); await p.waitForFunction('window.__scenesReady');
for (const s of list) {
  const [name, ...args] = s.split(':'), t = Date.now(), r = await p.evaluate(([n, a]) => window.__scene(n, ...a), [name, args]), pcm = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44), f = path.join(out, s.replace(/[:@]/g, '_') + '.wav');
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.rate, 24); h.writeUInt32LE(r.rate * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.writeFileSync(f, Buffer.concat([h, pcm]));
  fs.writeFileSync(f.replace('.wav', '.json'), JSON.stringify(r.log)); const { trace, at, ...l } = r.log; console.log(path.basename(f), 'peak', r.peak.toFixed(3), JSON.stringify(l), `${((Date.now() - t) / 1000).toFixed(1)} s`);
}
await b.close(); await srv.close(); fs.rmSync(cache, { recursive: true, force: true }); process.exit(bad);
