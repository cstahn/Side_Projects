/* Opens the game (or any page) in headless Chromium for checks. */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
export async function open(page = 'index.html', { size = '844x390', scale = 1, touch = false, timeout = 120 } = {}) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [width, height] = size.split('x').map(Number), cacheDir = path.join('/tmp/wl-vite-cache', 'c' + process.pid);
  const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } }); await srv.listen();
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(), errors = []; p.setDefaultTimeout(timeout * 1000);
  p.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | '))); p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 400)); });
  await p.goto(srv.resolvedUrls.local[0] + page); await p.waitForFunction('window.__ready !== false', null, { polling: 100 });
  return { p, errors, ev: (js) => p.evaluate(js), close: async () => { await b.close(); await srv.close(); fs.rmSync(cacheDir, { recursive: true, force: true }); } };
}
