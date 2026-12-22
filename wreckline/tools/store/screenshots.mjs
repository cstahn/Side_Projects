#!/usr/bin/env node
/* Takes the App Store screenshots from the running game, at Apple's exact pixel sizes, with a caption strip.
   node tools/store/screenshots.mjs                              every scene, on every device marked "default"
     --scenes crash,crane     only these            --devices iphone-large,ipad-13   only these (or "all")
     --file store/scenes.json scene list            --out store/shots                output folder
     --draft                  quick look: 1x pixels, wrong size on purpose, files end in _draft
     --raw                    no captions           --timeout 240                     seconds per picture
     --release                refuse scenes that still carry a "verify" tag
   Everything about a picture is data: see the comments in store/scenes.json. Uses its own dev server and software 3D, like tools/shot.mjs.
   Heavy: run it through tools/lock.sh. Exit code 1 if a page error happened or a file has the wrong size or transparency. */
import { createServer } from 'vite'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), A = process.argv.slice(2), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (A.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
const opt = (k, d) => (A.includes('--' + k) ? A[A.indexOf('--' + k) + 1] : d), flag = (k) => A.includes('--' + k), list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const data = JSON.parse(fs.readFileSync(path.resolve(root, opt('file', 'store/scenes.json')), 'utf8')), out = path.resolve(root, opt('out', 'store/shots')), draft = flag('draft'), limit = +opt('timeout', 240) * 1000;
const pick = (all, want, what) => { if (!want) return all; const ids = list(want), miss = ids.filter((i) => !all.some((x) => x.id === i)); if (miss.length) { console.error(`Unknown ${what}: ${miss.join(', ')}. There are: ${all.map((x) => x.id).join(', ')}`); process.exit(2); } return all.filter((x) => ids.includes(x.id)); };
const devices = opt('devices', '') === 'all' ? data.devices : pick(data.devices, opt('devices', data.devices.filter((d) => d.default).map((d) => d.id).join(',')), 'device'), scenes = pick(data.scenes, opt('scenes', ''), 'scene');
if (flag('release') && scenes.some((s) => s.verify)) { console.error('Not released yet, still to verify in the game: ' + scenes.filter((s) => s.verify).map((s) => `${s.id} [${s.verify}]`).join(', ')); process.exit(1); }

const b64 = (f) => fs.readFileSync(path.join(root, 'node_modules/@fontsource', f)).toString('base64'), face = (n, w, s, f) => `@font-face{font-family:"${n}";font-weight:${w};font-style:${s};src:url(data:font/woff2;base64,${b64(f)})}`;
const FONTS = face('Anton', 400, 'normal', 'anton/files/anton-latin-400-normal.woff2') + face('Barlow Condensed', 700, 'italic', 'barlow-condensed/files/barlow-condensed-latin-700-italic.woff2'), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The caption: a slanted dark plate that fades into the picture, one neon tube under the words. Sizes follow the short side of the screen. */
function frame(img, s, d) {
  const c = data.accents[s.accent ?? 'magenta'] ?? s.accent, low = (s.caption ?? 'top-left').startsWith('bottom'), right = (s.caption ?? '').endsWith('right');
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${FONTS}*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden;background:#05060f}
  img{position:absolute;inset:0;width:100%;height:100%;display:block}
  .cap{--u:calc(100vh*${d.text ?? 1}/100);position:absolute;${low ? 'bottom' : 'top'}:calc(var(--u)*6);${right ? 'right' : 'left'}:0;padding:calc(var(--u)*2.6) calc(var(--u)*16) calc(var(--u)*3.2) calc(var(--u)*${d.inset ?? 9});color:#f4f7ff;${right ? 'text-align:right;padding-right:calc(var(--u)*' + (d.inset ?? 9) + ');padding-left:calc(var(--u)*16);' : ''}}
  .cap:before{content:"";position:absolute;inset:0 ${right ? 'calc(var(--u)*-6) 0 0' : '0 0 calc(var(--u)*-6)'};transform:skewX(-14deg);background:linear-gradient(${right ? 270 : 90}deg,#07081aee 0,#0a0a1cd9 55%,#0a0a1c00 100%)}
  .cap:after{content:"";position:absolute;height:calc(var(--u)*.7);${right ? 'right' : 'left'}:calc(var(--u)*-2);width:72%;bottom:0;transform:skewX(-14deg);border-radius:9px;background:linear-gradient(${right ? 270 : 90}deg,${c},${c} 60%,${c}00);box-shadow:0 0 calc(var(--u)*2.4) ${c}}
  h1{position:relative;font:400 calc(var(--u)*11.5)/1.04 Anton;letter-spacing:.01em;transform:skewX(-11deg);transform-origin:${right ? '100%' : '0'} 100%;text-transform:uppercase;white-space:nowrap;text-shadow:0 0 calc(var(--u)*2.2) ${c}aa,0 calc(var(--u)*.4) calc(var(--u)*.8) #000a}
  p{position:relative;margin-top:calc(var(--u)*1.1);font:italic 700 calc(var(--u)*5)/1.15 "Barlow Condensed";letter-spacing:.02em;white-space:nowrap;opacity:.94}</style>
  <img src="data:image/png;base64,${img.toString('base64')}">${s.title ? `<div class="cap"><h1>${esc(s.title)}</h1>${s.sub ? `<p>${esc(s.sub)}</p>` : ''}</div>` : ''}`;
}
const info = (b) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 4 || b[25] === 6 });

const cache = path.join('/tmp/wl-vite-cache', 'store-' + process.pid), srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: cache, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } });
await srv.listen(); const url = srv.resolvedUrls.local[0], b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }); let bad = 0;
const run = (p, js) => p.evaluate(`(async()=>{ ${/\breturn\b|;/.test(js) ? js : 'return (' + js + ')'} })()`);
/** Fast-forward the game until a condition on __wl.state() is true, without drawing. Tells you if it never was. */
const until = (p, u) => p.evaluate(async ({ when, max, every }) => { const ok = new Function('s', 'return (' + when + ')'); let s = window.__wl.state(), t = 0; while (t < max) { if (ok(s)) return { hit: true, t, s }; s = window.__wl.seconds(every, 'none'); t += every; } return { hit: ok(s), t, s }; }, { max: 60, every: .25, ...u });
try {
  fs.mkdirSync(out, { recursive: true });
  for (const d of devices) for (const [i, s] of scenes.entries()) {
    const dpr = draft ? 1 : d.dpr, vw = d.w / d.dpr, vh = d.h / d.dpr, name = `${d.id}_${String(data.scenes.indexOf(s) + 1).padStart(2, '0')}_${s.id}${draft ? '_draft' : ''}.png`, t0 = Date.now();
    if (!Number.isInteger(vw) || !Number.isInteger(vh)) throw new Error(`${d.id}: ${d.w}x${d.h} does not divide by ${d.dpr}`);
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p.setDefaultTimeout(limit);
    p.on('pageerror', (e) => { bad = 1; console.error(`  PAGE ERROR in ${s.id}:`, e.message); }); p.on('console', (m) => { if (m.type() === 'error') console.error('  [error]', m.text().slice(0, 400)); });
    try {
      await p.goto(url + (s.page ?? data.page ?? 'index.html')); await p.waitForFunction(s.ready ?? 'window.__ready !== false', null, { polling: 100 });
      for (const js of [...(s.page ? [] : data.setup ?? []), ...(s.setup ?? [])]) await run(p, js);
      if (s.until) { const r = await until(p, s.until); if (!r.hit) { bad = 1; console.error(`  ${s.id}: "${s.until.when}" never happened in ${r.t} s. Last state: ${JSON.stringify(r.s)}`); } }
      for (const js of s.then ?? []) await run(p, js); if (s.hide) await p.addStyleTag({ content: s.hide.join(',') + '{visibility:hidden!important}' }); await p.waitForTimeout(s.wait ?? 200);
      const shot = await p.screenshot({ type: 'png' }); let final = shot;
      if (!flag('raw')) { const q = await ctx.newPage(); await q.setContent(frame(shot, s, d)); await q.evaluate(() => Promise.all([document.fonts.load('40px Anton'), document.fonts.load('italic 700 20px "Barlow Condensed"'), ...[...document.images].map((im) => im.decode())])); const over = await q.evaluate((vw) => { return [...document.querySelectorAll('h1,p')].some((h) => { const r = document.createRange(); r.selectNodeContents(h); const b = r.getBoundingClientRect(); return b.right > vw || b.left < 0; }); }, vw); if (over) { bad = 1; console.error(`  ${s.id} on ${d.id}: the caption does not fit`); } final = await q.screenshot({ type: 'png' }); }
      const g = info(final), W = vw * dpr, H = vh * dpr; if (g.w !== W || g.h !== H || g.alpha) { bad = 1; console.error(`  ${name}: is ${g.w}x${g.h}${g.alpha ? ' with transparency' : ''}, should be ${W}x${H} without`); }
      fs.writeFileSync(path.join(out, name), final); console.log(`${name}  ${g.w}x${g.h}  ${(final.length / 1048576).toFixed(1)} MB  ${((Date.now() - t0) / 1000).toFixed(0)} s${s.verify ? `  (verify: ${s.verify})` : ''}`);
    } catch (e) { bad = 1; console.error(`  ${name} FAILED: ${String(e.message).split('\n')[0]}`); }
    await ctx.close();
  }
} finally { await b.close(); await srv.close(); fs.rmSync(cache, { recursive: true, force: true }); }
process.exit(bad);
