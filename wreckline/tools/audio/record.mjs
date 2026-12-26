#!/usr/bin/env node
/* Record what the REAL GAME sounds like while it is played, without speakers: one browser, one start, many scenes (list in record-page.js).
     node tools/audio/record.mjs OUTDIR start drift near hits crash:four-way race:race-glass:45 arena roam menu rain tunnel pause ...
   Writes NAME.wav (what the player hears), NAME.stems.wav (6 channels at a quarter of the level: effects, own engine, traffic, air, interface, music) and NAME.json
   (every sound and buzz with its time, voices, slow motion, speed, music energy). Then: python tools/audio/listen.py OUTDIR
   WL_ROOT=/other/copy records another checkout with the same scenes. WL_QUERY='?phone' records what a phone plays (src/audio/plan.ts). */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(process.env.WL_ROOT ?? path.join(here, '../..')), [out, ...list] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright'), cache = path.join('/tmp/wl-vite-cache', 'r' + process.pid);
const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: cache, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } }); await srv.listen();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 420, height: 194 } }); p.setDefaultTimeout(0); let bad = 0;
p.on('pageerror', (e) => { bad = 1; console.error('PAGE ERROR', e.message); }); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|favicon/.test(m.text())) console.error(`[${m.type()}]`, m.text().slice(0, 300)); });
const wav = (f, pcm, ch, rate) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * ch * 2, 28); h.writeUInt16LE(ch * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.writeFileSync(f, Buffer.concat([h, pcm])); };
try {
  await p.goto(srv.resolvedUrls.local[0] + 'index.html' + (process.env.WL_QUERY ?? '')); await p.waitForFunction('window.__ready === true && window.__wl');
  await p.addScriptTag({ type: 'module', content: fs.readFileSync(path.join(here, 'record-page.js'), 'utf8') }); await p.waitForFunction('window.__record');
  for (const s of list) {
    const [name, ...args] = s.split(':'), t = Date.now(), r = await p.evaluate(([n, a]) => window.__record(n, ...a), [name, args]), f = path.join(out, s.replace(/[:@]/g, '_'));
    wav(f + '.wav', Buffer.from(r.mix, 'base64'), 2, r.rate); if (!process.env.NO_STEMS) wav(f + '.stems.wav', Buffer.from(r.stems, 'base64'), 6, r.rate); fs.writeFileSync(f + '.json', JSON.stringify(r.log)); console.log(path.basename(f), JSON.stringify(r.info), `${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
} catch (e) { bad = 1; console.error(e.message); }
await b.close(); await srv.close(); fs.rmSync(cache, { recursive: true, force: true }); process.exit(bad);
