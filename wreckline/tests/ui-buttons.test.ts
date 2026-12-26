/**
 * Presses every visible button on every screen with a real mouse and a real finger, at both phone sizes, and asks: did the press arrive at that button?
 * A handler that is called by a real press is only noted, not run, so one page can be pressed through completely. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-buttons.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SIZES: [number, number][] = [[844, 390], [667, 375]];
const SCREENS = ['title', 'menu', 'events', 'events;mode=arena', 'garage', 'garage;tab=a', 'garage;tab=tune', 'garage;tab=gear', 'garage;car=nightbus', 'settings', 'settings;page=comfort', 'settings;page=sound', 'settings;page=screen', 'settings;page=data', 'pause', 'results', 'results;cards', 'results;cards;keys', 'map;free', 'map;free;hunt', 'crashsites', 'club', 'hud-done'];
/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';

describe.runIf(!!process.env.WL_BROWSER)('every visible button takes a real press', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/buttons' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });

  for (const [w, h] of SIZES) for (const s of SCREENS) it(`${w}x${h} ${s}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(), missed: string[] = [];
    await p.addInitScript(() => {
      const W = window as any, add = EventTarget.prototype.addEventListener; W.__hit = [];
      EventTarget.prototype.addEventListener = function (this: any, t: string, f: any, o?: any) { if (t === 'click' && this instanceof HTMLButtonElement) { const me = this; return add.call(this, t, (e: Event) => { if (e.isTrusted && !W.__live) { W.__hit.push(me); e.stopPropagation(); } else { if (W.__live) W.__hit.push(me); f.call(me, e); } }, o); } return add.call(this, t, f, o); };
    });
    await p.goto(`${url}ui-dev.html#${s}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(/results|done/.test(s) ? 4200 : 700);
    // the page about the finds, with the real rules behind it: one prize won, the others not yet
    if (s.endsWith('hunt')) await p.evaluate(`(async () => { const { g, ui } = window.__dev, { Collect } = await import('/src/tasks/collect.ts'), D = ['glasshouse', 'rustwater', 'redrock', 'candy'], c = new Collect(g); c.register(Array.from({ length: 96 }, (_, i) => ({ id: 'h' + i, kind: ['billboard', 'gate', 'jump'][i % 3], pos: { x: i * 9 - 400, y: 0, z: (i * 53) % 700 }, district: D[i % 4] }))); for (let i = 0; i < 44; i += 4) g.save.d.found.push('h' + i); g.tasks.collect = c; ui.scr.map.page.open(true); })()`); // as text: the test runner rewrites import()
    const n: number = await p.evaluate((hud: boolean) => { const root = hud ? '.cr-end' : '.scr.open', L = [...document.querySelectorAll<HTMLElement>(root + ' button')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('dim')); (window as any).__btns = L; return L.length; }, s.startsWith('hud')); expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const q = await p.evaluate((i: number) => {
        const e = (window as any).__btns[i] as HTMLElement, name = (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 40); if (!e.isConnected || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return null; e.scrollIntoView({ block: 'center', inline: 'center' });
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = x > 0 && y > 0 && x < innerWidth && y < innerHeight, top = on ? document.elementFromPoint(x, y) : null; return { name, x, y, on, over: top && !e.contains(top) ? `${top.tagName}.${top.className}` : '' };
      }, i); if (!q) continue;
      if (!q.on) { missed.push(`${q.name}: outside the screen`); continue; } if (q.over) { missed.push(`${q.name}: covered by ${q.over}`); continue; }
      for (const how of ['touch', 'mouse']) { await p.evaluate(() => { (window as any).__hit.length = 0; }); if (how === 'touch') await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y); const ok = await p.evaluate((i: number) => (window as any).__hit.includes((window as any).__btns[i]), i); if (!ok) missed.push(`${q.name}: ${how} press lost`); }
    }
    await ctx.close(); expect(missed).toEqual([]);
  }, 120000);

  it('erasing needs a long press: taps and a short press do nothing', async () => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#settings;page=data`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(500);
    await p.evaluate(() => { const d = (window as any).__dev; d.g.save.reset = () => { d.api.log.push("erased"); }; }); const [x, y] = await p.evaluate(() => { const r = document.querySelector('.row-hold')!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), erased = () => p.evaluate(() => (window as any).__dev.api.log.filter((l: string) => l === 'erased').length);
    for (let i = 0; i < 4; i++) await p.touchscreen.tap(x, y); await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await p.waitForTimeout(1000); expect(await erased()).toBe(0);
    await p.mouse.down(); await p.waitForTimeout(1800); await p.mouse.up(); expect(await erased()).toBe(1); await p.waitForTimeout(300);
    await p.keyboard.press('ArrowDown'); await p.evaluate(() => (document.querySelector('.row-hold') as HTMLElement).dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))); await p.keyboard.press('Enter'); await p.waitForTimeout(1700); expect(await erased()).toBe(1); await p.keyboard.down('Enter'); await p.waitForTimeout(1800); await p.keyboard.up('Enter'); expect(await erased()).toBe(2); await ctx.close();
  }, 60000);

  // after a run: the first press on RETRY counts from the moment the button can be seen
  for (const s of ['results', 'done']) it(`RETRY takes the first press it can get: ${s}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#hud-${s === 'done' ? 'bill' : 'race'}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 });
    const box = s === 'done' ? '.cr-btns' : '.re-b'; await p.evaluate((s: string) => { const d = (window as any).__dev; d.api.log.length = 0; if (s === 'results') d.ui.show('results'); else d.g.modes.view.crash.phase = 'done'; }, s);
    await p.waitForFunction((q: string) => { const e = document.querySelector(q)!; return e.getClientRects().length > 0 && +getComputedStyle(e).opacity > 0.6; }, box, { polling: 'raf' }); const at = await p.evaluate((q: string) => { const r = document.querySelector(q + ' .retry')!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, box);
    await p.touchscreen.tap(at[0], at[1]); await p.waitForTimeout(120); const log: string[] = await p.evaluate(() => [...(window as any).__dev.api.log]); await ctx.close(); expect(log.join(' | ')).toMatch(s === 'done' ? /reset/ : /start|run|play/);
  }, 60000);
});
