/**
 * The results screen with the most a run can bring, at every size: nothing under the buttons, nothing off the screen, one big button and never two;
 * the big one stays in the mode: RETRY until the race is won, then the next one. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-results.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SIZES: [number, number][] = [[844, 390], [667, 375], [568, 320], [1024, 768]];
/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';
describe.runIf(!!process.env.WL_BROWSER)('results', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/results' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });
  for (const [w, h] of SIZES) it(`${w}x${h}: the fullest run still fits, one big button`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#results`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 });
    for (const [mode, won] of [['race', false], ['race', true], ['roam', false], ['arena', false]] as [string, boolean][]) {
      const q = await p.evaluate(async ([mode, won]: [string, boolean]) => {
        const D = (window as any).__dev, g = D.g, V = g.modes.view, S = V.standings; if (mode === 'race') { const me = S.find((s: any) => s.you); S.splice(S.indexOf(me), 1); S.splice(won ? 0 : 1, 0, me); S.forEach((s: any, i: number) => { s.place = i + 1; s.gap = i * 0.9; }); }
        g.save.d.words = ['city']; g.modes.result = { ...g.modes.result, mode, place: mode === 'roam' ? 0 : won ? 1 : 2, stars: won ? 3 : 2, tip: 'You hit the wall of the tunnel four times: about 24 seconds', records: ['BEST SCORE', 'BEST CHAIN', 'SOUTHBANK FLYOVER DAMAGE', 'TOLLGATE STRAIGHT TIME', 'A'], found: 7, unlocked: ['LEVEL 12', 'NEW CAR: DUNE RAT', 'NEW EVENT: CONTAINER ERROR', 'NEW PAINT: LAWN FLAMINGO', 'NEW STAMP: WIN IN A VAN IN THE RAIN'] };
        D.ui.show('menu'); D.ui.show('results'); (window as any).__step(4); for (const m of document.getAnimations()) if (Number.isFinite(+(m.effect?.getComputedTiming().endTime ?? 0))) m.finish(); (window as any).__step(0.1); const vis = (e: Element) => e.getClientRects().length > 0, R = document.querySelector('.scr.open')!, B = R.querySelector('.re-b')!.getBoundingClientRect(), bad: string[] = [];
        for (const e of R.querySelectorAll('.re-rows .ln, .re-recs > *, .re-prog, .re-un > *, .re-order, .re-word, .re-tip')) if (vis(e)) { const r = e.getBoundingClientRect(); if (r.width && (r.bottom > B.top + 1 || r.right > innerWidth || r.left < 0 || r.top < 0)) bad.push(`${e.className} ${e.textContent!.slice(0, 24)} ${Math.round(r.bottom)}>${Math.round(B.top)}`); }
        const b = [...R.querySelectorAll<HTMLElement>('.re-b > *')].filter(vis).map((e) => ({ t: e.innerText.trim(), r: e.getBoundingClientRect(), white: getComputedStyle(e, '::before').backgroundColor })); for (let i = 1; i < b.length; i++) for (let k = 0; k < i; k++) if (Math.min(b[i].r.right, b[k].r.right) - Math.max(b[i].r.left, b[k].r.left) > 1) bad.push(`${b[k].t} x ${b[i].t}`); for (const x of b) if (x.r.right > innerWidth + 1 || x.r.left < -1) bad.push(`${x.t} leaves the screen`);
        { const M = R.querySelector<HTMLElement>('.re-un .more'); if (M && vis(M)) { const lines = M.getBoundingClientRect().height / parseFloat(getComputedStyle(M).lineHeight); if (lines > 2.2 || M.scrollWidth > M.clientWidth + 1) bad.push(`cut off: ${M.textContent}`); if (!/(new (paint|event|car|glow|weapon)|club stamp|Level \d+|goal done)/.test(M.textContent!.replace(/\u00a0/g, ' '))) bad.push(`no kind: ${M.textContent}`); } } const big = b.filter((x) => /^rgb\(/.test(x.white) && x.r.height > 40); return { bad, big: big.map((x) => x.t), rows: [...R.querySelectorAll('.re-rows .ln')].filter(vis).length };
      }, [mode, won]);
      expect(q.bad, `${mode} ${won}`).toEqual([]); expect(q.big.length, `${mode} ${won}: ${q.big}`).toBe(1); if (mode === 'race') expect(q.big[0]).toMatch(won ? /next race/i : /retry/i); expect(q.rows).toBeGreaterThan(0);
    }
    await ctx.close();
  }, 120000);
  const page = async (hash: string) => { const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#${hash}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(500); return { ctx, p }; };
  it('paint and tuning: a tap shows, only a finger that rests buys', async () => {
    for (const [tab, id] of [['a', 'stop'], ['tune', 'armour']]) {
      const { ctx, p } = await page(`garage;tab=${tab}`), scrap = () => p.evaluate(() => (window as any).__dev.g.save.d.scrap), [x, y] = await p.evaluate((id: string) => { const r = document.querySelector(`.pane [data-id="${id}"]`)!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id), was = await scrap();
      await p.touchscreen.tap(x, y); await p.waitForTimeout(700); expect(await scrap(), `${tab}: a tap`).toBe(was); await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(200); await p.mouse.up(); await p.waitForTimeout(500); expect(await scrap(), `${tab}: let go early`).toBe(was);
      await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up(); expect(await scrap(), `${tab}: held`).toBeLessThan(was); await ctx.close();
    }
  }, 60000);
  it('QUIT asks once, like RESTART', async () => {
    const { ctx, p } = await page('pause'), tap = async (t: string) => { const [x, y] = await p.evaluate((t: string) => { const r = [...document.querySelectorAll<HTMLElement>('.scr.open .word')].find((e) => e.innerText.trim() === t)!.getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2]; }, t); await p.touchscreen.tap(x, y); await p.waitForTimeout(200); }, log = () => p.evaluate(() => (window as any).__dev.api.log.join(' '));
    await tap('Restart'); await tap('Quit'); expect(await log(), 'the question of one is no answer for the other').not.toMatch(/start|menu|end/); await tap('Sure?'); expect(await log()).toMatch(/menu/); await ctx.close();
  }, 60000);
});
