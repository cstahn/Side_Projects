#!/usr/bin/env node
/* Draws the iOS launch screen pictures from the game's own boot screen (index.html + src/style.css), so the two match.
   node tools/store/launch.mjs            writes into ios/App/App/Assets.xcassets
   node tools/store/launch.mjs --preview out.png 844x390    also shows what the launch screen and the boot screen look like
   Run again whenever #boot changes in src/style.css. */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), cat = path.join(root, 'ios/App/App/Assets.xcassets'), P = process.argv.indexOf('--preview');
const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8'), b64 = (f) => fs.readFileSync(path.join(root, 'node_modules/@fontsource', f)).toString('base64');
const font = `@font-face{font-family:Anton;src:url(data:font/woff2;base64,${b64('anton/files/anton-latin-400-normal.woff2')})}`;
const boot = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<div id="boot">.*?<\/div>\s*<\/div>|<div id="boot">.*<\/div>/s)[0];
const page0 = (extra) => `<!doctype html><style>${font}${css}#boot b{opacity:1}${extra}</style>${boot}`;
const LOGO = { w: 360, h: 140 };   // points; the text block sits in the middle, the glow needs the margin
const b = await chromium.launch(); const shoot = async (html, w, h, scale, file, clear) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale }), p = await c.newPage(); await p.setContent(html); await p.evaluate(() => document.fonts.ready.then(() => document.fonts.load('44px Anton'))); await p.screenshot({ path: file, omitBackground: clear }); await c.close(); };
const set = (name, images) => { const d = path.join(cat, name + '.imageset'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'Contents.json'), JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n'); return d; };
let d = set('LaunchBackground', [{ filename: 'background.png', idiom: 'universal' }]);
await shoot(page0('#boot>*{visibility:hidden}'), 1366, 1024, 1, path.join(d, 'background.png'), false);
d = set('LaunchLogo', [1, 2, 3].map((s) => ({ filename: `logo@${s}x.png`, idiom: 'universal', scale: `${s}x` })));
for (const s of [1, 2, 3]) await shoot(page0('html,body,#boot{background:none!important}'), LOGO.w, LOGO.h, s, path.join(d, `logo@${s}x.png`), true);
if (P > 0) {   // left: storyboard rebuilt from the two pictures. right: the real boot screen.
  const [w, h] = (process.argv[P + 2] ?? '844x390').split('x').map(Number), uri = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(cat, f)).toString('base64');
  const left = `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden"><img src="${uri('LaunchBackground.imageset/background.png')}" style="position:absolute;width:100%;height:100%"><img src="${uri('LaunchLogo.imageset/logo@2x.png')}" style="position:absolute;width:${LOGO.w}px;left:${(w - LOGO.w) / 2}px;top:${(h - LOGO.h) / 2}px"></div>`;
  await shoot(`<style>body{margin:0;display:flex;gap:6px;background:#fff}iframe{border:0;width:${w}px;height:${h}px}</style>${left}<iframe srcdoc="${page0('').replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"></iframe>`, w * 2 + 6, h, 1, process.argv[P + 1], false);
}
await b.close(); console.log('launch screen pictures written to', path.relative(root, cat));
