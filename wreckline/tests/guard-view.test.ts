/**
 * What the game says after a phone has killed it (src/core/guard-view.ts): the line on the title lies on nothing, the plain page and the word about lost graphics fit on the smallest phone, five taps on the version open the panel
 * for testers, all of it also on a page that stays upright. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/guard-view.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';
describe.runIf(!!process.env.WL_BROWSER)('after a kill', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/guard' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });
  for (const [w, h] of [[844, 390], [667, 375], [568, 320], [390, 844], [320, 568]]) it(`${w}x${h}`, async () => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.goto(url + 'ui-dev.html?phone#title'); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(700);
    await p.evaluate(`import('/src/core/guard-view.ts').then((m) => { window.__V = m; })`); const bad = await p.evaluate(() => {
      const V = (window as any).__V, W = innerWidth, H = innerHeight, out: string[] = []; V.titleLine('Your phone ran out of room, so the game now runs a little lighter. Your last run is counted: 12,340 scrap.'); V.infoOn((window as any).__dev.g, '9.9.9');
      const e = document.querySelector('#ti-guard')!, r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(); if (a.left < 4 || a.top < 4 || a.right > W - 4 || a.bottom > H - 4) out.push('the line leaves the page');
      for (const q of document.querySelectorAll('#ui .s-title .play, #ui .ti-row .btn, #ui .ti-why:not(.off), #ui .tagline')) { const b = q.getBoundingClientRect(); if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push('the line lies on ' + q.className); }
      const v = document.createRange(); v.selectNodeContents(document.querySelector('#ui .ver')!); const b = v.getBoundingClientRect(); if (Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)) out.push('the line lies on the version'); return out;
    }); expect(bad).toEqual([]);
    const at = await p.evaluate(() => { const r = document.querySelector('#ui .ver')!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); for (let i = 0; i < 5; i++) await p.touchscreen.tap(at[0], at[1]); await p.waitForSelector('#info', { timeout: 3000 }); expect(await p.evaluate(() => document.getElementById('info')!.innerText)).toMatch(/9\.9\.9[\s\S]*page \d+ x \d+/); await p.tap('#info button'); expect(await p.locator('#info').count()).toBe(0);
    for (const k of ['plain', 'lostpic']) {
      const fits = await p.evaluate((k: string) => { const W = window as any, V = W.__V; W.__again = 0; const act = (): void => { W.__again++; }; if (k === 'plain') V.plainPage(act); else V.lostNote(act); const e = document.getElementById(k)!, all = [...e.children].map((x) => x.getBoundingClientRect()); return all.every((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight); }, k);
      expect(fits, k + ' fits').toBe(true); await p.tap(`#${k} button`); expect(await p.evaluate(() => (window as any).__again)).toBe(1); if (k === 'plain') expect(await p.locator('#plain').count(), 'it makes room for the game').toBe(0);
    } await c.close();
  }, 120000);
});
