#!/usr/bin/env node
/* Takes the App Store screenshots from the running game, at Apple's exact pixel sizes, with a caption strip.
   node tools/store/screenshots.mjs                              every scene, on every device marked "default"
     --scenes crash,crane     only these            --devices iphone-large,ipad-13   only these (or "all")
     --file store/scenes.json scene list            --out store/shots                output folder
     --draft                  quick look: 1x pixels, wrong size on purpose, files end in _draft
     --raw                    no captions           --timeout 240                     seconds per picture
     --release                refuse scenes that still carry a "verify" tag
     --sheet file.jpg         also one picture with all of them side by side (of the first device)
   Everything about a picture is data: see the comments in store/scenes.json. The scenes place cars and camera with tools/store/stage.js (window.S).
   Uses its own dev server and software 3D. The page is opened with ?full: without it the game draws a cheap picture for automated browsers.
   Heavy: run it through tools/lock.sh. Exit code 1 if a page error happened or a file has the wrong size or transparency. */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), A = process.argv.slice(2), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (A.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
const opt = (k, d) => (A.includes('--' + k) ? A[A.indexOf('--' + k) + 1] : d), flag = (k) => A.includes('--' + k), list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const data = JSON.parse(fs.readFileSync(path.resolve(root, opt('file', 'store/scenes.json')), 'utf8')), out = path.resolve(root, opt('out', 'store/shots')), draft = flag('draft'), limit = +opt('timeout', 240) * 1000;
const pick = (all, want, what) => { if (!want) return all; const ids = list(want), miss = ids.filter((i) => !all.some((x) => x.id === i)); if (miss.length) { console.error(`Unknown ${what}: ${miss.join(', ')}. There are: ${all.map((x) => x.id).join(', ')}`); process.exit(2); } return all.filter((x) => ids.includes(x.id)); };
const devices = opt('devices', '') === 'all' ? data.devices : pick(data.devices, opt('devices', data.devices.filter((d) => d.default).map((d) => d.id).join(',')), 'device'), scenes = pick(data.scenes, opt('scenes', ''), 'scene');
if (flag('release') && scenes.some((s) => s.verify)) { console.error('Not released yet, still to verify in the game: ' + scenes.filter((s) => s.verify).map((s) => `${s.id} [${s.verify}]`).join(', ')); process.exit(1); }

const LETTERS = fs.readFileSync(path.join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2')).toString('base64'), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Archivo, the letters of the interface: one file with an axis for weight and one for width. Titles as wide and heavy as the wordmark. */
const FONT = `@font-face{font-family:Archivo;src:url(data:font/woff2;base64,${LETTERS}) format("woff2");font-weight:100 900;font-stretch:62% 125%}`;
/** The caption: big upright words on the shade of the picture itself, one hair of colour beside them. Sizes follow the short side of the screen, so a phone and an iPad look alike.
 *  shade (0..1, scene) = how dark the edge behind the words gets; it falls off softly to the middle and to the other side, and never has an edge of its own. */
function frame(img, s, d) {
  const c = data.accents[s.accent ?? 'white'] ?? s.accent, low = (s.caption ?? 'bottom-left').startsWith('bottom'), right = (s.caption ?? '').endsWith('right'), mid = (s.caption ?? '').endsWith('middle'), k = s.shade ?? .82, side = right ? 'right' : 'left', a = (x) => `rgba(8,9,12,${(k * x).toFixed(3)})`;
  /* an eased fall-off: a straight one shows where it ends */ const ease = [[0, 1], [18, .93], [34, .78], [50, .55], [66, .31], [82, .11], [100, 0]].map(([p, x]) => `${a(x)} ${p}%`).join(',');
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${FONT}*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden;background:#0c0e12;-webkit-font-smoothing:antialiased}
  body{--u:calc(100vh*${d.text ?? 1}/100)}img{position:absolute;inset:0;width:100%;height:100%;display:block}
  .shade{position:absolute;left:0;right:0;${low ? 'bottom' : 'top'}:0;height:calc(var(--u)*${s.sub ? 52 : 40});background:linear-gradient(${low ? 0 : 180}deg,${ease});${mid ? '' : `-webkit-mask-image:linear-gradient(${right ? 270 : 90}deg,#000 0,#000 36%,rgba(0,0,0,.30) 78%);mask-image:linear-gradient(${right ? 270 : 90}deg,#000 0,#000 36%,rgba(0,0,0,.30) 78%)`}}
  .cap{position:absolute;${low ? 'bottom' : 'top'}:calc(var(--u)*${low ? 7.5 : 7});${mid ? 'left:0;right:0;text-align:center' : `${side}:calc(var(--u)*${d.inset ?? 9});text-align:${side}`};color:#f5f6f8}
  h1{font:800 calc(var(--u)*${s.size ?? 11})/1 Archivo;font-stretch:118%;letter-spacing:-.028em;white-space:nowrap}
  p{margin-top:calc(var(--u)*2.6);font:500 calc(var(--u)*4.7)/1.2 Archivo;font-stretch:100%;letter-spacing:-.002em;color:#d9dde4;white-space:nowrap}
  p:before{content:"";display:inline-block;vertical-align:middle;width:calc(var(--u)*7);height:max(1px,calc(var(--u)*.55));margin:0 calc(var(--u)*2.4) calc(var(--u)*.5) 0;border-radius:9px;background:${c}}</style>
  <img src="data:image/png;base64,${img.toString('base64')}">${s.title ? `<div class="shade"></div><div class="cap"><h1>${esc(s.title)}</h1>${s.sub ? `<p>${esc(s.sub)}</p>` : ''}</div>` : ''}`;
}
const info = (b) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 4 || b[25] === 6 });

const cache = path.join('/tmp/wl-vite-cache', 'store-' + process.pid), srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: cache, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } });
await srv.listen(); const url = srv.resolvedUrls.local[0], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }); let bad = 0; const made = [];
const run = (p, js) => p.evaluate(`(async()=>{ ${/\breturn\b|;|^\s*(for|if|const|let)\b/.test(js) ? js : 'return (' + js + ')'} })()`);
/** Fast-forward the game until a condition on __wl.state() is true, without drawing. Tells you if it never was. */
const until = (p, u) => p.evaluate(async ({ when, max, every }) => { const ok = new Function('s', 'return (' + when + ')'); let s = window.__wl.state(), t = 0; while (t < max) { if (ok(s)) return { hit: true, t, s }; s = window.__wl.seconds(every, 'none'); t += every; } return { hit: ok(s), t, s }; }, { max: 60, every: .25, ...u });
try {
  fs.mkdirSync(out, { recursive: true });
  for (const d of devices) for (const s of scenes) {
    const dpr = draft ? 1 : d.dpr, vw = d.w / d.dpr, vh = d.h / d.dpr, name = `${d.id}_${String(data.scenes.indexOf(s) + 1).padStart(2, '0')}_${s.id}${draft ? '_draft' : ''}.png`, t0 = Date.now();
    if (!Number.isInteger(vw) || !Number.isInteger(vh)) throw new Error(`${d.id}: ${d.w}x${d.h} does not divide by ${d.dpr}`);
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p.setDefaultTimeout(limit);
    p.on('pageerror', (e) => { bad = 1; console.error(`  PAGE ERROR in ${s.id}:`, e.message); }); p.on('console', (m) => { if (m.type() === 'error') console.error('  [error]', m.text().slice(0, 400)); });
    try {
      await p.goto(url + (s.page ?? data.page ?? 'index.html?full')); await p.waitForFunction(s.ready ?? 'window.__ready !== false', null, { polling: 100 }); if (!s.page) await p.addScriptTag({ path: path.join(root, 'tools/store/stage.js') });
      for (const js of [...(s.page ? [] : data.setup ?? []), ...(s.setup ?? [])]) await run(p, js);
      if (s.until) { const r = await until(p, s.until); if (!r.hit) { bad = 1; console.error(`  ${s.id}: "${s.until.when}" never happened in ${r.t} s. Last state: ${JSON.stringify(r.s)}`); } }
      for (const js of s.then ?? []) await run(p, js); if (s.hide) await p.addStyleTag({ content: s.hide.join(',') + '{visibility:hidden!important}' }); await p.waitForTimeout(s.wait ?? 900);
      const shot = await p.screenshot({ type: 'png' }); let final = shot;
      if (!flag('raw')) { const q = await ctx.newPage(); await q.setContent(frame(shot, s, d)); await q.evaluate(() => Promise.all([document.fonts.load('800 40px Archivo'), document.fonts.load('500 20px Archivo'), ...[...document.images].map((im) => im.decode())])); const over = await q.evaluate((vw) => { return [...document.querySelectorAll('h1,p')].some((h) => { const r = document.createRange(); r.selectNodeContents(h); const b = r.getBoundingClientRect(); return b.right > vw || b.left < 0; }); }, vw); if (over) { bad = 1; console.error(`  ${s.id} on ${d.id}: the caption does not fit`); } final = await q.screenshot({ type: 'png' }); }
      const g = info(final), W = vw * dpr, H = vh * dpr; if (g.w !== W || g.h !== H || g.alpha) { bad = 1; console.error(`  ${name}: is ${g.w}x${g.h}${g.alpha ? ' with transparency' : ''}, should be ${W}x${H} without`); }
      fs.writeFileSync(path.join(out, name), final); if (d === devices[0]) made.push(final); console.log(`${name}  ${g.w}x${g.h}  ${(final.length / 1048576).toFixed(1)} MB  ${((Date.now() - t0) / 1000).toFixed(0)} s${s.verify ? `  (verify: ${s.verify})` : ''}`);
    } catch (e) { bad = 1; console.error(`  ${name} FAILED: ${String(e.message).split('\n')[0]}`); }
    await ctx.close();
  }
  if (opt('sheet') && made.length) { const q = await b.newPage({ viewport: { width: 1924, height: 900 } }), f = path.resolve(root, opt('sheet')); await q.setContent(`<style>body{margin:0;background:#e9eaec;display:grid;grid-template-columns:1fr 1fr;gap:4px}img{width:100%;display:block}</style>` + made.map((m) => `<img src="data:image/png;base64,${m.toString('base64')}">`).join('')); await q.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await q.screenshot({ path: f, type: 'jpeg', quality: 88, fullPage: true }); console.log('sheet', f); }
} finally { await b.close(); await srv.close(); fs.rmSync(cache, { recursive: true, force: true }); }
process.exit(bad);
