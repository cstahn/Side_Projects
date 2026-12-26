/**
 * The line WEAPON in the garage with a real finger and with a gamepad, on the smallest stage and on an upright page. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-gear.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';
describe.runIf(!!process.env.WL_BROWSER)('the weapon in the garage', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/gear' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0]; browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });
  const page = async (w: number, h: number, hash = 'garage', pad = false) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(), errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message));
    if (pad) await p.addInitScript(() => { const P = { connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; (window as any).__pad = P; navigator.getGamepads = () => [P] as never; });
    await p.goto(`${url}ui-dev.html#${hash}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 90000 }); await p.waitForTimeout(600); return { ctx, p, errors };
  };
  const save = (p: any, o: object) => p.evaluate((o: any) => { const d = (window as any).__dev.g.save.d; Object.assign(d, o); }, o), gear = (p: any) => p.evaluate(() => (window as any).__dev.g.save.d.gear), says = (p: any) => p.evaluate(() => document.querySelector('.g-gear b')!.textContent);
  /** Where a button is on the page, as a finger sees it; it has to be free and wholly on the stage. */
  const at = (p: any, q: string, i = 0) => p.evaluate(([q, i]: [string, number]) => { const e = document.querySelectorAll<HTMLElement>(q)[i]; e.scrollIntoView({ block: 'nearest' }); const S = (window as any).__stage, r = S.rectOf(e), o = S.outside(r.left + r.width / 2, r.top + r.height / 2), top = document.elementFromPoint(o.x, o.y); return { x: o.x, y: o.y, h: r.height * S.now.k, w: r.width * S.now.k, free: !!top && e.contains(top), on: r.left >= -1 && r.top >= -1 && r.right <= S.now.w + 1 && r.bottom <= S.now.h + 1 }; }, [q, i]);
  const tap = async (p: any, q: string, i = 0) => { const t = await at(p, q, i); expect(t.free, `${q} ${i} is covered`).toBe(true); expect(t.on, `${q} ${i} is cut off`).toBe(true); expect(Math.min(t.w, t.h)).toBeGreaterThan(28); await p.touchscreen.tap(t.x, t.y); await p.waitForTimeout(280); };

  for (const [w, h] of [[667, 375], [568, 320], [320, 568], [390, 700]]) it(`${w}x${h}: a finger opens the line, takes the ball, goes back to the rockets, and gets the pages of the car back`, async () => {
    const { ctx, p, errors } = await page(w, h); await save(p, { level: 9, gear: undefined }); const was = await p.evaluate(() => document.querySelector('.tab.on')?.textContent); expect(await says(p)).toBe('Noise Complaint'); await tap(p, '.g-gear'); expect(await p.evaluate(() => document.querySelectorAll('.wpn').length)).toBe(2);
    await tap(p, '.wpn', 1); expect(await gear(p)).toBe('ball'); expect(await says(p)).toBe('Gutter Ball'); expect(await p.evaluate(() => document.querySelectorAll('.wpn')[1].classList.contains('on'))).toBe(true); await tap(p, '.wpn', 0); expect(await gear(p)).toBe('rockets'); await tap(p, '.g-gear'); expect(await p.evaluate(() => document.querySelector('.tab.on')?.textContent)).toBe(was); expect(errors).toEqual([]); await ctx.close();
  }, 120000);
  it('568x320: a locked one says what opens it and stays where it is', async () => {
    const { ctx, p } = await page(568, 320); await save(p, { level: 2, gear: undefined, tally: { rocketed: 7 } }); await tap(p, '.g-gear'); const t = await p.evaluate(() => document.querySelectorAll('.wpn')[1].textContent); expect(t).toMatch(/Wreck 20 cars with rockets, or level 4/); expect(t).toMatch(/7 \/ 20/); await tap(p, '.wpn', 1); expect(await gear(p)).not.toBe('ball'); expect(await says(p)).toBe('Noise Complaint'); await ctx.close();
  }, 120000);
  it('568x320: the same with a gamepad: up to the line, over to the weapons, and LB back to the car', async () => {
    const { ctx, p } = await page(568, 320, 'garage', true); await save(p, { level: 9, gear: undefined }); const press = async (i: number) => { await p.evaluate((i: number) => { (window as any).__pad.buttons[i] = { pressed: true, value: 1 }; }, i); await p.waitForTimeout(90); await p.evaluate((i: number) => { (window as any).__pad.buttons[i] = { pressed: false, value: 0 }; }, i); await p.waitForTimeout(90); }, foc = () => p.evaluate(() => document.querySelector('.scr.open .foc')?.className ?? '');
    await p.waitForTimeout(200); for (let i = 0; i < 6 && !/g-gear/.test(await foc()); i++) await press(15); /* right from the list of cars */ expect(await foc()).toMatch(/g-gear/); await press(0); for (let i = 0; i < 6 && !/wpn/.test(await foc()); i++) await press(i % 2 ? 13 : 15); expect(await foc()).toMatch(/wpn/); await press(13); await press(0); expect(await gear(p)).toBe('ball'); await press(12); await press(0); expect(await gear(p)).toBe('rockets'); await press(4); expect(await p.evaluate(() => document.querySelectorAll('.wpn').length)).toBe(0); await ctx.close();
  }, 120000);
  it('the title tells an old save once, and it fits the small stage', async () => {
    const { ctx, p } = await page(568, 320, 'title'); await p.evaluate(() => { const d = (window as any).__dev; d.g.save.d.level = 9; d.g.save.d.words = []; d.ui.show('menu'); d.ui.show('title'); }); await p.waitForTimeout(500); const on = () => p.evaluate(() => !document.querySelector('.s-title .ti-news')?.classList.contains('off') && /Gutter Ball/i.test(document.querySelector('.s-title .ti-news')?.textContent ?? '')); const has = await on(); expect(has).toBe(true); const b = await at(p, '.s-title .ti-news .btn'); expect(b.free && b.on).toBe(true); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/title.png` }); await p.touchscreen.tap(b.x, b.y); await p.waitForTimeout(300); await p.evaluate(() => { const d = (window as any).__dev; d.ui.show('menu'); d.ui.show('title'); }); expect(await on()).toBe(false); await ctx.close();
  }, 120000);
});
