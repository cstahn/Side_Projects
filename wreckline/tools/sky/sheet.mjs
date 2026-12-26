#!/usr/bin/env node
/* Contact sheets of the running game: places x hours x weather, in one browser.  Judge the sky and the light with it.
   tools/lock.sh node tools/sky/sheet.mjs --out /path/sheet.png [options]
     --at lumen,haddock,rk_canyon,cblvd   roads (see SPOT), one row or block each
     --light 0,5.5,7.5,12,17.5,19.5       hours; add a weather with a dash: 12-rain,0-fog
     --size 480x222  --cols 6  --scale 1
     --up 4          degrees the camera looks up;  --high 3  metres above the road;  --turn 0  degrees it looks to the right;  --sun (look at the sun's or moon's side)
     --root <dir>    another copy of the project (for before and after)
     --full          smooth edges, as on a real phone    --keep   also keep the single pictures (next to the sheet)
     --eval "js"     run once before the pictures */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), A = process.argv.slice(2); if (!A.length || A.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
const o = { at: 'lumen,haddock,rk_canyon,cblvd', light: '0,5.5,7.5,12,17.5,19.5', size: '480x222', scale: 1, up: 4, turn: 0, high: 3, timeout: 110 }; for (let i = 0; i < A.length; i++) { const k = A[i].replace(/^--/, ''); if (['full', 'keep', 'sun', 'log'].includes(k)) o[k] = true; else o[k] = A[++i]; }
/** road, how far along it (0..1), direction */
const SPOT = { meridian: ['meridian', .2, 1], lumen: ['lumen', .5, -1], skyline: ['ring-skyline', .5, 1], south: ['ring-south', .4, 1], north: ['ring-north', .4, 1], toll: ['ring-toll', .45, 1], haddock: ['haddock', .4, 1], demurrage: ['demurrage', .5, 1], river: ['riverroad', .5, 1], rk_canyon: ['rk_canyon', .5, 1], rk_cliff: ['rk_cliff', .5, 1], rk_notch: ['rk_notch', .5, -1], cblvd: ['cblvd', .5, 1], cparade: ['cparade', .5, 1], ctaffy: ['ctaffy', .4, -1], dam: ['hill-dam', .35, -1], switch: ['hill-switch', .7, 1] };
/** eye and target by numbers */
const EYE = { beach: [0, 3, 760, 40, 6, 1200], beachw: [-60, 3, 760, -500, 12, 1000], harbour: [-900, 6, 330, -1500, 20, 420], hillsea: [760, 46, 420, 300, 20, 1200], bay: [-700, 8, 720, -250, 60, 1700], redwest: [-600, 40, -700, -1500, 110, -1100], lookout: [700, 60, -300, 0, 20, 100], northhill: [700, 60, -300, 1500, 90, -900], town: [40, 90, 500, -100, 30, 0] };
const root = path.resolve(o.root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), [w, h] = o.size.split('x').map(Number), killer = setTimeout(() => { console.error('TIMEOUT'); process.exit(2); }, o.timeout * 1000), cache = path.join('/tmp/wl-vite-cache', 'sky' + process.pid);
const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: cache, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1', fs: { strict: false } }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } }); await srv.listen();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +o.scale })).newPage(); let bad = 0; p.setDefaultTimeout(o.timeout * 1000);
p.on('pageerror', (e) => { bad = 1; console.error('PAGE ERROR', e.message, (e.stack || '').split('\n').slice(1, 3).join(' | ')); }); p.on('console', (m) => { if (o.log || m.type() === 'error') console.error(`[${m.type()}]`, m.text().slice(0, 1200)); });
const t0 = Date.now(); await p.goto(srv.resolvedUrls.local[0] + 'index.html' + (o.full ? '?full' : '')); await p.waitForFunction('window.__ready', null, { polling: 100 }); console.log('loaded', Date.now() - t0, 'ms');
await p.addStyleTag({ content: 'body>*:not(canvas){display:none!important}' });
await p.evaluate(() => { const W = window.__wl; W.play('roam'); W.manual(); W.ui(false); W.g.sky.clockSpeed = 0; W.g.sky.autoWeather = false; W.g.gfx.autoScale = false; }); if (o.eval) console.log(await p.evaluate(`(async()=>{${o.eval}})()`));
await p.waitForFunction(() => window.__wl.g.gfx.dome.userData.ready !== false, null, { polling: 50 });
const F = [], base = o.out.replace(/\.\w+$/, '');
for (const at of o.at.split(',')) for (const l of o.light.split(',')) {
  const [hr, we] = l.split('-'), s = EYE[at] ? ['', EYE[at]] : SPOT[at] ?? [at, .5, 1], f = `${base}_${at}_${l}.png`;
  const r = await p.evaluate(({ s, hr, we, up, turn, sun, high }) => { const W = window.__wl, g = W.g; if (!s[0]) { const e = s[1]; W.weather(we || 'clear', 0); if (window.__at !== e.join()) { window.__at = e.join(); W.teleport(e[0], e[2] > 700 ? 640 : e[2], 0, 0); W.cam(...e, 55); W.step(30, 'none'); } W.hour(hr); W.cam(...e, 55); W.step(3); g.gfx.render(.016); return ''; } const L = g.world.lanes.filter((k) => k.road === s[0] && k.kind === 'road' && (s[2] > 0) === k.forward).sort((a, b) => b.len - a.len)[0]; if (!L) return 'no road ' + s[0];
    const q = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; g.world.laneAt(L, L.len * s[1], q); W.weather(we || 'clear', 0); W.hour(hr); const key = s.join(); if (window.__at !== key) { window.__at = key; W.teleport(q.pos.x, q.pos.z, Math.atan2(-q.dir.x, -q.dir.z), 0); W.chase(); W.step(40, 'none'); }
    W.hour(hr); const c = g.gfx.camera, d = q.dir, u = up * Math.PI / 180, S = g.sky.sunDir; let a = (sun ? Math.atan2(S.x, -S.z) : Math.atan2(d.x, -d.z)) + turn * Math.PI / 180; const e = { x: q.pos.x - d.x * 7.5, y: q.pos.y + high, z: q.pos.z - d.z * 7.5 }; W.cam(e.x, e.y, e.z, e.x + Math.sin(a) * Math.cos(u) * 50, e.y + Math.sin(u) * 50, e.z - Math.cos(a) * Math.cos(u) * 50, 62); W.step(3); g.gfx.render(.016); return ''; }, { s, hr: +hr, we, up: +o.up, turn: +o.turn, sun: !!o.sun, high: +o.high });
  if (r) console.log(r); fs.mkdirSync(path.dirname(f), { recursive: true }); await p.screenshot({ path: f }); F.push([f, `${at} ${l}`]);
}
execFileSync('/opt/bvenv/bin/python', ['-I', '-c', `import sys;from PIL import Image,ImageDraw
c=int(sys.argv[2]);a=sys.argv[3:];I=[(Image.open(a[i]).convert('RGB'),a[i+1]) for i in range(0,len(a),2)];w,h=I[0][0].size;r=-(-len(I)//c);S=Image.new('RGB',(w*c+2*(c-1),h*r+2*(r-1)))
for i,(im,t) in enumerate(I):
    d=ImageDraw.Draw(im);d.rectangle((0,0,8+6*len(t),13),fill=(0,0,0));d.text((4,1),t,fill=(255,255,255));S.paste(im,((i%c)*(w+2),(i//c)*(h+2)))
S.save(sys.argv[1],quality=90)`, o.out, String(o.cols ?? o.light.split(',').length), ...F.flat()]); if (!o.keep) F.forEach(([f]) => fs.unlinkSync(f));
console.log('saved', o.out, Math.round((Date.now() - t0) / 1000), 's'); await b.close(); await srv.close(); fs.rmSync(cache, { recursive: true, force: true }); clearTimeout(killer); process.exit(bad);
