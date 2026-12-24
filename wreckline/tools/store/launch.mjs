#!/usr/bin/env node
/* Draws the iOS launch screen pictures from the game's own boot screen, so that the phone's picture and the first picture of the game are the same.
   It opens the real index.html with the real src/ui/boot.ts and src/style.css, only without the game behind it, and photographs the wordmark and the empty loading line. The dry sentence is left out: it is another one every time.
   tools/lock.sh node tools/store/launch.mjs                         writes into ios/App/App/Assets.xcassets
   tools/lock.sh node tools/store/launch.mjs --preview out.png       also puts the launch screen (left, rebuilt from the storyboard) beside the boot screen (right): iPhone and iPad, and says how far they are apart
     --only-preview                                                  writes nothing into the app
   Run again whenever index.html, src/ui/boot.ts or src/ui/logo.ts change. */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright'), A = process.argv, P = A.indexOf('--preview');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), app = path.join(root, 'ios/App/App'), cat = path.join(app, 'Assets.xcassets'), WRITE = !A.includes('--only-preview');
const cache = path.join('/tmp/wl-vite-cache', 'launch-' + process.pid), srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.ts'), cacheDir: cache, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' } }); await srv.listen(); const url = srv.resolvedUrls.local[0], b = await chromium.launch();
/** The boot screen as the game shows it, `scale` pixels to a point. */
async function boot(w, h, scale, extra = '') {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale }), p = await c.newPage(); await p.route('**/src/main.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: "import '/src/style.css'; import '/src/ui/boot.ts'; window.__boot = true;" }));
  await p.goto(url); await p.waitForFunction('window.__boot && document.querySelector("#boot svg")'); await p.addStyleTag({ content: '#boot p,#msg{visibility:hidden!important}' + extra }); await p.evaluate(() => document.fonts.ready); return p;
}
const box = (p) => p.evaluate(() => { const r = (q) => { const a = document.querySelector(q).getBoundingClientRect(); return { x: a.x, y: a.y, w: a.width, h: a.height }; }; return { logo: r('#boot svg'), line: r('#boot > i'), bg: getComputedStyle(document.getElementById('boot')).backgroundColor }; });
/* The picture is as wide as the wordmark on a big phone and on every iPad (520 points) and stands in the middle of the screen, so it is as high above the middle as below. */
const BIG = { w: 956, h: 440 }, p0 = await boot(BIG.w, BIG.h, 1), m = await box(p0); await p0.context().close();
const LOGO = { w: Math.ceil(m.logo.w), h: 2 * Math.ceil(Math.max(BIG.h / 2 - m.logo.y, m.line.y + m.line.h - BIG.h / 2) + 3) }, clip = { x: (BIG.w - LOGO.w) / 2, y: (BIG.h - LOGO.h) / 2, width: LOGO.w, height: LOGO.h };
const set = (name, images) => { const d = path.join(cat, name + '.imageset'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'Contents.json'), JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n'); return d; };
if (WRITE) {
  let d = set('LaunchBackground', [{ filename: 'background.png', idiom: 'universal' }]), p = await boot(1366, 1024, 1, '#boot>*{visibility:hidden}'); await p.screenshot({ path: path.join(d, 'background.png') }); await p.context().close();
  d = set('LaunchLogo', [1, 2, 3].map((s) => ({ filename: `logo@${s}x.png`, idiom: 'universal', scale: `${s}x` })));
  for (const s of [1, 2, 3]) { p = await boot(BIG.w, BIG.h, s, 'html,body,body #boot{background:none!important}'); await p.screenshot({ path: path.join(d, `logo@${s}x.png`), omitBackground: true, clip }); await p.context().close(); }
  console.log(`launch screen pictures written to ${path.relative(root, cat)}: logo ${LOGO.w} x ${LOGO.h} points, background ${m.bg}`);
}
/* What iOS makes of the storyboard: the picture box is `width` (or the share of the screen) wide, at most `most`, and the picture is fitted into it. */
const sb = fs.readFileSync(path.join(app, 'Base.lproj/LaunchScreen.storyboard'), 'utf8'), view = sb.match(/<imageView[^>]*image="LaunchLogo"[\s\S]*?<\/imageView>/)[0], num = (re, s = sb) => +(s.match(re)?.[1] ?? NaN), id = view.match(/ id="([^"]+)"/)[1];
const fixed = num(/firstAttribute="width" constant="(\d+)"/, view), high = num(/firstAttribute="height" constant="(\d+)"/, view), most = num(/firstAttribute="width" relation="lessThanOrEqual" constant="(\d+)"/, view), share = num(new RegExp(`firstItem="${id}" firstAttribute="width"[^>]*multiplier="([\\d.]+)"`));
const boxAt = (w) => { const bw = Number.isNaN(share) ? fixed : Math.min(share * w, Number.isNaN(most) ? 1e9 : most), k = Math.min(bw / LOGO.w, Number.isNaN(high) ? 1e9 : high / LOGO.h); return { w: LOGO.w * k, h: LOGO.h * k }; };
let far = 0; for (const [w, h] of [[844, 390], [956, 440], [1376, 1032]]) { const p = await boot(w, h, 1), q = await box(p), l = boxAt(w), d = Math.abs(l.w - q.logo.w); far = Math.max(far, d); console.log(`  ${w} x ${h}: wordmark ${q.logo.w.toFixed(0)} points wide on the boot screen, ${l.w.toFixed(0)} on the launch screen`); await p.context().close(); }
if (far > 12) console.log(`  The storyboard holds the picture smaller than the boot screen draws it: set the box of LaunchLogo to 56 % of the width, at most ${LOGO.w}, proportions ${LOGO.w}:${LOGO.h}.`);
if (P > 0) {
  const out = path.resolve(A[P + 1]), uri = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(cat, f)).toString('base64'), rows = [];
  for (const [w, h] of [[844, 390], [1376, 1032]]) { const p = await boot(w, h, 1), real = (await p.screenshot()).toString('base64'); await p.context().close(); const l = boxAt(w), at = `position:absolute;width:${l.w}px;height:${l.h}px;left:${(w - l.w) / 2}px;top:${(h - l.h) / 2}px`; rows.push(`<div style="display:flex;gap:6px;margin-bottom:6px"><div style="position:relative;width:${w}px;height:${h}px;overflow:hidden"><img src="${uri('LaunchBackground.imageset/background.png')}" style="position:absolute;width:100%;height:100%"><img src="${uri('LaunchLogo.imageset/logo@3x.png')}" style="${at}"></div><img src="data:image/png;base64,${real}" style="width:${w}px;height:${h}px"></div>`); }
  const c = await b.newContext({ viewport: { width: 1376 * 2 + 6, height: 390 + 1032 + 6 } }), p = await c.newPage(); await p.setContent(`<style>body{margin:0;background:#fff}</style>${rows.join('')}`); await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await p.screenshot({ path: out }); console.log('preview', out);
}
await b.close(); await srv.close(); fs.rmSync(cache, { recursive: true, force: true });
