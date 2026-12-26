/**
 * Crash Mode on the screen, in places that tests/ui-layout.test.ts does not look at: prices keep off the stick and the round buttons, the smallest phone (568x320) has room for plan, bill and officer, and the paper of the
 * bill lies on nothing, on a phone, a nearly square window and a laptop. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run tests/crash-screen.test.ts --maxWorkers=1
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';
describe.runIf(!!process.env.WL_BROWSER)('Crash Mode on the screen', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/crash-screen' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });
  const open = async (state: string, width: number, height: number) => { const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#${state}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(300); return { p, close: () => ctx.close() }; };
  /** Pairs of these that lie on each other by more than `by` pixels. */
  const over = (p: any, A: string, B: string, by = 2): Promise<string[]> => p.evaluate(([A, B, by]: [string, string, number]) => {
    const seen = (e: HTMLElement) => { for (let x: HTMLElement | null = e; x && x.id !== 'ui'; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.2) return false; } return true; }, get = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].filter((e) => e.getClientRects().length && seen(e)).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((o) => o.r.width > 3), out: string[] = [];
    for (const a of get(A)) for (const b of get(B)) { if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue; const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (x > by && y > by) out.push(`${a.e.className} "${a.e.textContent}" x ${b.e.className} "${b.e.textContent!.slice(0, 20)}" by ${Math.round(x)}x${Math.round(y)}`); } return out;
  }, [A, B, by]);

  for (const [w, h] of [[844, 390], [667, 375], [568, 320], [1366, 768]]) it(`${w}x${h}: no price comes up on the stick, on BOOM or on SLOW`, async () => {
    const { p, close } = await open('hud-boom', w, h); const bad: string[] = await p.evaluate(() => {
      const W = window as any, D = W.__dev, g = D.g, P = g.vehicles.player, f = P.fwd, near = (a: number, s: number, y = 0) => ({ x: P.pos.x + f.x * a - f.z * s, y, z: P.pos.z + f.z * a + f.x * s }), out = new Set<string>(), prices = ['$1,400,000', '$300,000', '$56,877', '$106,509', '$774,496']; let n = 0;
      for (let i = 0; i < 90; i++) {
        g.modes.view.crash.mark = i % 3 ? { name: 'CEMENT MIXERS', price: '+$500K +x1', pos: near(12, (i % 25) - 12, 1) } : null; for (let k = 0; k < 3; k++) D.ui.tag(prices[(i + k) % 5], near(3 + ((i * 5 + k) % 9), ((i * 7 + k * 11) % 27) - 13)); W.__step(1 / 60); W.__step(0.1);
        const pads = [...document.querySelectorAll<HTMLElement>('#ui .touch.on :is(.pad:not(.off):not(.gone), .st-l)')].map((e) => ({ c: e.className, r: e.getBoundingClientRect() })).filter((o) => o.r.width > 8); if (pads.length < 3) return ['no buttons to look at'];
        for (const m of document.getAnimations()) { const t = (m.effect as KeyframeEffect).target as HTMLElement; if (t?.matches('.ptag')) m.currentTime = Math.max(+(m.currentTime ?? 0), 300); }
        for (const e of document.querySelectorAll<HTMLElement>('#ui .ptag.price')) { if (+getComputedStyle(e).opacity < 0.3) continue; const r = e.getBoundingClientRect(); n++; for (const q of pads) if (Math.min(r.right, q.r.right) - Math.max(r.left, q.r.left) > 3 && Math.min(r.bottom, q.r.bottom) - Math.max(r.top, q.r.top) > 3) out.add(`${e.textContent} on ${q.c}`); }
      } return n > 60 ? [...out] : ['too few prices: ' + n];
    }); await close(); expect(bad).toEqual([]);
  }, 120000);
  it('568x320: the counter leaves the plan alone, and the officer the speed', async () => {
    for (const s of ['hud-launch', 'hud-crash', 'hud-boom']) { const { p, close } = await open(s, 568, 320); await p.evaluate(() => { const W = window as any, C = W.__dev.g.modes.view.crash; C.bill = 113_835_924; C.mult = 12; for (let i = 0; i < 90; i++) W.__step(1 / 30); for (const a of document.getAnimations()) { const d = +(a.effect?.getComputedTiming().endTime ?? 0); if (Number.isFinite(d)) a.finish(); } }); const bad = [...(await over(p, '#ui .cr-step', '#ui .cr-till, #ui .cr-mult, #ui .cr-track, #ui .cr-next')), ...(await over(p, '#ui .lane .say', '#ui .inst, #ui .touch.on .pad:not(.off):not(.gone)')), ...(await over(p, '#ui .cr-mult', '#ui .sysbtn'))]; await close(); expect(bad, s).toEqual([]); }
  }, 120000);
  for (const [w, h] of [[951, 669], [844, 390], [1366, 768], [1024, 768], [568, 320]]) it(`${w}x${h}: the paper of the bill lies on nothing`, async () => {
    const { p, close } = await open('hud-done', w, h); await p.waitForFunction(() => /\+463/.test(document.querySelector<HTMLElement>('.cr-earn')?.innerText ?? ''), null, { timeout: 20000 }); const bad = await over(p, '#ui .paper-n, #ui .paper-l b, #ui .paper-h', '#ui .cr-btns button, #ui .cr-earn, #ui .cr-tip.on, #ui .cr-meds.tall, #ui .cr-news', 1); const wide = await over(p, '#ui .paper', '#ui .cr-btns button, #ui .cr-earn, #ui .cr-tip.on, #ui .cr-meds.tall', w > 600 ? 5 : 12); await close(); expect([...bad, ...wide]).toEqual([]);
  }, 60000);
  /** Everything at once: a car, a level that opens a race, a club stamp, a goal, in the first session (its big button is longer) and later. SHOTS=folder keeps the pictures. */
  for (const [w, h] of [[844, 390], [667, 375], [1024, 768], [932, 430]]) for (const fresh of [false, true]) it(`${w}x${h}${fresh ? ' first session' : ''}: the bill names what the crash has brought, and stamp and paper stay free`, async () => {
    const { p, close } = await open(fresh ? 'hud-bill;new' : 'hud-bill', w, h); await p.evaluate(() => { const W = window as any, D = W.__dev, H = D.ui.hud.crash, C = D.g.modes.view.crash; document.querySelector('.cr-rp')!.classList.remove('off'); /* there is a tape in the real game */ C.phase = 'done'; C.medal = 2; C.bill = 303_187_730; C.lines = [['Bridge, slightly used', 4500000], ['20 x Loud noises', 2850000], ['3 x Box trucks', 2250000], ['Buses, one careful owner', 1400000], ['Everything else', 3439182], ['Multiplier x15', 202148548], ['Pile-up, 29 cars', 84100000], ['Went to plan (3)', 2500000]].map(([text, amount]) => ({ text, amount })); C.tip = 'A tanker got away in one piece: about +$60M'; C.paid = { scrap: 108, fame: 900 }; C.brought = ['LEVEL 4', 'NEW EVENT: THREE HUMP HILL', 'NEW STAMP: CAUSE A BILL OF $60 MILLION', 'NEW PAINT: LAWN FLAMINGO']; C.caption = 'Silver! The insurers have hung up.'; H.news('YOURS NOW: DRIVE IT', 'Tusk', 'Hardly slows down when it rams traffic', () => {}); H.news('GOAL DONE  +40', 'Rivet', 'Wreck 30 cars in traffic'); });
    await p.waitForFunction(() => document.querySelectorAll('.cr-newsl.won .cr-news').length > 1, null, { timeout: 20000 }); await p.waitForTimeout(1500); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/bill_${w}${fresh ? '_first' : ''}.png` });
    const text = await p.evaluate(() => document.querySelector<HTMLElement>('.cr-newsl.won')!.innerText.replace(/\s+/g, ' ')), bad = [...(await over(p, '#ui .stamp', '#ui .cr-btns button, #ui .cr-earn, #ui .cr-news, #ui .paper', 3)), ...(await over(p, '#ui .paper', '#ui .cr-btns button, #ui .cr-earn, #ui .cr-tip.on, #ui .cr-meds.tall, #ui .cr-news, #ui .cr-also', 5)), ...(await over(p, '#ui .cr-side > *', '#ui .lane .say, #ui .cr-btns button', 2)), ...(await over(p, '#ui .cr-news', '#ui .cr-news, #ui .cr-tip.on, #ui .cr-meds.tall', 1))], out = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('#ui .cr-side > *, #ui .cr-btns button, #ui .cr-news, #ui .stamp')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 3 && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight); }).map((e) => e.className)); await close();
    expect(text).toMatch(/Level 4 opens Three Hump Hill/i); expect(text).toMatch(/New club stamp Order done Cause a bill of \$60 million/i); expect(text).toMatch(/Also: New paint: Lawn Flamingo/); expect(bad).toEqual([]); expect(out, 'off the screen').toEqual([]);
  }, 60000);
  it('TOTAL LOSS waits while the multiplier can still be saved, and never lies on HIT ANY CAR', async () => {
    const { p, close } = await open('hud-rush', 844, 390); const got: string[] = await p.evaluate(() => { const W = window as any, D = W.__dev, g = D.g, up = () => (document.querySelector('.claim')!.classList.contains('on') ? 'stamp' : '-'), out: string[] = [], secs = (s: number) => { for (let i = 0; i < s * 60; i++) W.__step(1 / 60); }; secs(3); const c = g.score.chain; c.atRisk = true; g.score.offered = true; g.events.emit('playerWrecked', { by: 0 }); secs(0.3); g.events.emit('insured', { sum: 24400, word: 'WRITTEN OFF', cars: 3, speed: 50 }); secs(1.6); out.push(up()); c.atRisk = false; secs(0.1); out.push(up()); secs(2); out.push(up()); g.events.emit('insured', { sum: 24400, word: 'WRITTEN OFF', cars: 3, speed: 50 }); secs(0.1); out.push(up()); g.events.emit('runStart', { mode: 'roam' }); c.atRisk = true; g.events.emit('insured', { sum: 900, word: 'X', cars: 0, speed: 5 }); secs(0.5); out.push(up()); g.events.emit('playerReset', { instant: true }); out.push(up()); return out; });
    await close(); expect(got).toEqual(['-', 'stamp', '-', 'stamp', '-', 'stamp']);
  }, 60000);
});
