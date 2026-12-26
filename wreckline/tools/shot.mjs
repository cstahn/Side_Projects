#!/usr/bin/env node
/* Take screenshots of a page of this project in headless Chromium (software 3D, so slow but correct).
   node tools/shot.mjs --page "viewer.html#rivet" --out /path/a.png [options]
     --size 844x390      CSS pixels (iPhone landscape is the default)
     --scale 1           device pixel ratio (2 for pictures a person will look at)
     --eval "js"         run in the page before each shot; may be async; may be repeated: --eval a --out a.png --eval b --out b.png
     --ready "js expr"   wait until truthy (default: window.__ready !== false, page load)
     --wait 300          extra milliseconds before the first shot
     --seq 6 --every "js"  take a sequence: a_00.png .. running the js between frames
     --sheet 3           join a sequence into one contact sheet with that many columns
     --touch             emulate a touch phone
     --timeout 90        seconds for the whole run
     --log               print the page console
     --print "js expr"   print JSON of an expression at the end
   A page error makes the exit code 1 and is printed. */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const A = process.argv.slice(2); if (!A.length || A.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
const o = { page: 'index.html', size: '844x390', scale: 1, wait: 200, seq: 1, timeout: 90, ready: 'window.__ready !== false' }, steps = []; let cur = { eval: [] };
for (let i = 0; i < A.length; i++) { const k = A[i].replace(/^--/, ''); if (k === 'touch' || k === 'log') { o[k] = true; continue; } const v = A[++i]; if (k === 'eval') cur.eval.push(v); else if (k === 'out') { cur.out = v; steps.push(cur); cur = { eval: [] }; } else o[k] = v; }
if (cur.eval.length) steps.push(cur);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const [w, h] = o.size.split('x').map(Number);
const killer = setTimeout(() => { console.error('TIMEOUT'); process.exit(2); }, o.timeout * 1000);
const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: path.join('/tmp/wl-vite-cache', String(process.pid)), server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } });
await srv.listen(); const url = srv.resolvedUrls.local[0]; let bad = 0;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +o.scale, hasTouch: !!o.touch, isMobile: !!o.touch }); const p = await ctx.newPage(); p.setDefaultTimeout(o.timeout * 1000);
p.on('pageerror', (e) => { bad = 1; console.error('PAGE ERROR', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
p.on('console', (m) => { if (o.log || m.type() === 'error') console.error(`[${m.type()}]`, m.text().slice(0, 1500)); });
await p.goto(url + o.page); await p.waitForFunction(o.ready, null, { polling: 100 }); await p.waitForTimeout(+o.wait);
const run = (js) => p.evaluate(`(async()=>{ ${/\breturn\b|;/.test(js) ? js : 'return (' + js + ')'} })()`);
for (const s of steps) {
  for (const e of s.eval) { const r = await run(e); if (r !== undefined && r !== null) console.log(typeof r === 'string' ? r : JSON.stringify(r)); }
  if (!s.out) continue; fs.mkdirSync(path.dirname(path.resolve(s.out)), { recursive: true });
  if (+o.seq > 1) {
    const fsx = []; for (let i = 0; i < +o.seq; i++) { if (i && o.every) await run(o.every); const f = s.out.replace(/\.png$/, `_${String(i).padStart(2, '0')}.png`); await p.screenshot({ path: f }); fsx.push(f); }
    if (o.sheet) { execFileSync('/opt/bvenv/bin/python', ['-c', `import sys;from PIL import Image;c=int(sys.argv[2]);I=[Image.open(f) for f in sys.argv[3:]];w,h=I[0].size;r=-(-len(I)//c);S=Image.new('RGB',(w*c,h*r));[S.paste(im,((i%c)*w,(i//c)*h)) for i,im in enumerate(I)];S.save(sys.argv[1])`, s.out, String(o.sheet), ...fsx]); fsx.forEach((f) => fs.unlinkSync(f)); }
  } else await p.screenshot({ path: s.out });
  console.log('saved', s.out);
}
if (o.print) console.log(JSON.stringify(await run(o.print), null, 1));
await b.close(); await srv.close(); fs.rmSync(path.join('/tmp/wl-vite-cache', String(process.pid)), { recursive: true, force: true }); clearTimeout(killer); process.exit(bad);
