/**
 * Free roam and races with everything at once: a job in progress, an offer, a pink sign, a trick, an item, LIGHTS, a goal. In every combination and at
 * three sizes, by touch and by keys, no two things on the screen may lie on each other. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-layout.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOXES, crowd } from './crowd';

const SIZES: [number, number][] = [[844, 390], [667, 375], [1024, 768], [951, 669]];
/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';

describe.runIf(!!process.env.WL_BROWSER)('nothing lies on anything else', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/layout' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });

  for (const [w, h] of SIZES) for (const dev of ['', ';keys', ';auto;arrows', ';lefty', ';lefty;auto;arrows']) for (const s of dev.includes('auto') || dev === ';lefty' ? ['hud-goal', 'hud-race'] : ['hud-goal', 'hud-rush', 'hud-race', 'hud-then']) it(`${w}x${h} ${s}${dev}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#${s}${dev}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(300);
    const bad: string[] = await p.evaluate(crowd, BOXES);
    await ctx.close(); expect(bad).toEqual([]);
  }, 240000);

  // the lessons of the first two races: words over the thumb and above the buttons, and one ring only, round DRIFT
  for (const [w, h] of [[667, 375], [844, 390], [1024, 768]]) for (const v of ['', ';lefty', ';arrows', ';lefty;arrows']) it(`${w}x${h}${v} lessons: on the screen, on no button, one ring`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#hud-race${v}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(300);
    const [bad, n, rings]: [string[], number, number[]] = await p.evaluate(() => {
      const W = window as any, D = W.__dev, g = D.g, T = D.ui.coach.teach, out = new Set<string>(); let n = 0; g.fx = { slowmo() {}, burst() {} }; g.powerups.held = () => ({ id: 'ballpain', name: 'BALL & PAIN', icon: 'ballpain', color: 0xffa030, seconds: 9 }); W.__step(1);
      const B = ['.p-gas', '.p-fire', '.p-drift', '.p-brake', '.way.on .way-c', '.way.on .way-t', '.stand.on', '.h-map', '.race.on', '.inst', '.lane .say', '.trig.on', '.flashbtn.on'];
      const look = (what: string) => { const e = document.querySelector('.teach.on b'); if (!e) return; n++; const r = e.getBoundingClientRect(); if (r.left < 4 || r.right > innerWidth - 4 || r.top < 0) out.add(`${what} leaves the screen ${Math.round(r.left)}..${Math.round(r.right)}`); for (const q of B) for (const x of document.querySelectorAll('#ui ' + q)) { if (!x.getClientRects().length || +getComputedStyle(x).opacity < 0.2 || getComputedStyle(x).visibility === 'hidden') continue; const b = x.getBoundingClientRect(), dx = Math.min(r.right, b.right) - Math.max(r.left, b.left), dy = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top); if (dx > 2 && dy > 2) out.add(`${what} x ${q} by ${Math.round(dx)}x${Math.round(dy)}`); } };
      for (const side of [-1, 1]) for (const [step, help] of [['hold', true], ['go', true], ['ring', true], ['ring', false], ['lift', false], ['brake', false], ['turn', false]] as const) { T.side = side; T.step = step; T.x = -1; T.wide = ''; T.free = 0; T.tell(help); look(`${step} ${side}${help ? '' : ' no help'}`); } T.step = 'none'; for (const [text, at] of [['HOLD GAS', 'gas'], ['TAP GAS TWICE AND HOLD: TURBO', 'gas'], ['TAP FIRE TO USE IT', 'fire'], ['SLIDE YOUR THUMB TO STEER', 'stick']]) { T.on.set(false); T.point(text, at); look(text); } T.point(null);
      D.ui.touch.closing(0.5); D.ui.hud.way.ringOn.set(false); const seen = (q: string) => [...document.querySelectorAll('#ui ' + q)].filter((e) => getComputedStyle(e).visibility === 'visible').length; return [[...out], n, [seen('.p-drift .pad-o'), seen('.way .way-o'), document.querySelectorAll('.p-drift.coach').length]] as [string[], number, number[]];
    });
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/lesson_${w}${v.replace(/;/g, '_')}.png` }); await ctx.close(); expect(n).toBe(18); expect(bad).toEqual([]); expect(rings).toEqual([1, 0, 0]);
  }, 60000);

  // the display is there for the road, not the other way round: after twenty seconds of play with the thumbs at rest, it covers less than an eighth of the picture. A dot counts as covered when a fifth of its light is gone.
  // The round buttons keep a dark ground of their own since v0.3 (on sand nobody could read BRAKE); they lie where the thumbs are, so they count only in the second, wider limit
  for (const [w, h] of [[844, 390], [667, 375], [1024, 768]] as const) for (const s of ['hud-goal', 'hud-race', 'hud-rush']) it(`${w}x${h} ${s} covers less than 12 %`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#${s}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.evaluate(() => { const W = window as any; W.__step(0.5); const t = W.__dev.ui.touch; t.played = 30; t.restL = t.restR = 9; W.__step(5); document.getElementById('bg')!.style.visibility = 'hidden'; document.head.append(Object.assign(document.createElement('style'), { textContent: '#ui .hud::before { display: none !important; }' })); });
    const shot = async (c: string): Promise<string> => { await p.evaluate((c: string) => { document.documentElement.style.background = document.body.style.background = c; for (const a of document.getAnimations()) if (Number.isFinite(+(a.effect?.getComputedTiming().endTime ?? 0))) a.finish(); }, c); return (await p.screenshot()).toString('base64'); }, black = await shot('#000'), white = await shot('#fff');
    const part = (a: string, b: string): Promise<number> => p.evaluate(async ([a, b]: string[]) => { const read = async (q: string) => { const i = new Image(); i.src = 'data:image/png;base64,' + q; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d')!; x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }, A = await read(a), B = await read(b); let n = 0; for (let i = 0; i < A.length; i += 4) if (1 - (B[i] + B[i + 1] + B[i + 2] - A[i] - A[i + 1] - A[i + 2]) / 765 > 0.2) n++; return n / (A.length / 4); }, [a, b]); const all = await part(black, white);
    await p.addStyleTag({ content: '#ui .touch, #ui .flashbtn { visibility: hidden !important; } #ui .touch *, #ui .flashbtn * { visibility: hidden !important; }' }); const share = await part(await shot('#000'), await shot('#fff'));
    await ctx.close(); expect(share).toBeGreaterThan(0.02); expect(share).toBeLessThan(0.12); expect(all).toBeLessThan(0.2) /* 0.19 before v0.4: FIRE is always there and BRAKE is larger */;
  }, 60000);

  // Crash Mode: words, prices, the ring of the plan and the arrow over the wreck are all in the middle of the picture, and all of them move
  for (const [w, h] of SIZES) it(`${w}x${h} crash: call-outs, prices, ring and bill keep out of each other`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#hud-boom`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(300);
    const [bad, n]: [string[], number] = await p.evaluate(async () => {
      const W = window as any, D = W.__dev, g = D.g, C = g.modes.view.crash, P = g.vehicles.player, f = P.fwd, near = (a: number, s: number, y = 1) => ({ x: P.pos.x + f.x * a - f.z * s, y, z: P.pos.z + f.z * a + f.x * s }), out = new Map<string, number>(); let n = 0;
      const calls = [['STEP 2 DONE', 'Bill x5, +$750,000', 'good'], ['KABOOM', 'It pays more when you steer into something first', 'hot'], ['LUCKY BONUS', 'The fire got the balloon gas tank, +$100,000', 'cool'], ['$4.5 MILLION', 'Bill x10', 'hot'], ['HURRY', 'The fire is at the cement mixers', 'hot']], prices = ['$1,400,000', '$300,000', '$24,000', '$750,000', '$3,000,000'];
      const seen = (e: HTMLElement) => { for (let x: HTMLElement | null = e; x && x.id !== 'ui'; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.25) return false; } return true; };
      for (let i = 0; i < 60; i++) {
        const a = i % 7 === 3 ? -14 /* behind the lens: the arrow at an edge */ : [10, 16, 26, 45][i % 4], s = ((i * 7) % 23) - 11; C.mark = { name: ['GENERATOR', 'CRANE', 'BALLOON GAS TANK'][i % 3], price: '+$1.5M +x2', pos: near(a, s, (i * 3) % 9), left: i % 2 ? 0.6 : undefined, side: i % 3 ? undefined : i % 2 ? 1 : -1 }; if (i % 3) D.ui.callout(...calls[i % 5]); for (let k = 0; k < 3; k++) D.ui.tag(prices[(i + k) % 5], near(a + k * 2, s + k * 3 - 3)); W.__step(0.1);
        for (const m of document.getAnimations()) { const d = +(m.effect?.getComputedTiming().endTime ?? 0), t = (m.effect as KeyframeEffect).target as HTMLElement; if (Number.isFinite(d) && t?.matches('.callout, .ptag')) m.currentTime = Math.max(+(m.currentTime ?? 0), d * 0.3); } W.__step(1 / 60); W.__step(1 / 60);
        const q = (sel: string) => [...document.querySelectorAll<HTMLElement>('#ui ' + sel)].filter(seen).map((e) => { let r: { left: number; right: number; top: number; bottom: number } = e.getBoundingClientRect(); if (e.matches('.aim-r')) { const u = parseFloat(getComputedStyle(e, '::before').width) / 2; r = { left: r.left - u, right: r.left + u, top: r.top - u, bottom: r.top + u }; } return r; }).filter((r) => r.right - r.left > 2);
        const L: Record<string, ReturnType<typeof q>> = { words: [...q('.cr-call b'), ...q('.cr-call span')], price: q('.ptag.price'), ring: q('.crash .aim.on .aim-r'), label: q('.crash .aim.on .aim-t'), bill: [...q('.cr-till'), ...q('.cr-next')], finish: q('.cr-fin'), plan: q('.cr-step') };
        for (const [A, B] of [['words', 'price'], ['price', 'price'], ['words', 'ring'], ['words', 'label'], ['price', 'label'], ['bill', 'price'], ['bill', 'ring'], ['bill', 'words'], ['finish', 'ring'], ['plan', 'price'], ['plan', 'ring'], ['plan', 'label']]) L[A].forEach((x, k) => L[B].forEach((y, j) => { if (A === B && j <= k) return; n++; const dx = Math.min(x.right, y.right) - Math.max(x.left, y.left), dy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (dx > 3 && dy > 3) out.set(`${A} x ${B}`, (out.get(`${A} x ${B}`) ?? 0) + 1); }));
      }
      return [[...out].map(([k, v]) => `${k}: ${v}`), n] as [string[], number];
    });
    await ctx.close(); expect(n).toBeGreaterThan(300); expect(bad).toEqual([]);
  }, 120000);
  it('crash: STEP 1 DONE, called in the step before the first hit, is on the screen after it', async () => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#hud-launch`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(300);
    const got: string[] = await p.evaluate(() => { const W = window as any, D = W.__dev, out: string[] = [], read = () => { for (const m of document.getAnimations()) if ((m.effect as KeyframeEffect).target instanceof HTMLElement && ((m.effect as KeyframeEffect).target as HTMLElement).matches('.callout')) m.currentTime = 400; out.push([...document.querySelectorAll<HTMLElement>('#ui .callout')].filter((e) => e.getClientRects().length && +getComputedStyle(e).opacity > 0.5).map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | ')); };
      D.ui.hud.callLeft = 0; D.ui.callout('BILL x2', 'Everything costs more now', 'good'); D.ui.callout('STEP 1 DONE', 'Bill x3, +$250,000', 'good'); D.g.modes.view.crash.phase = 'crash'; W.__step(1 / 60); read(); W.__step(0.2); D.ui.callout('BILL x4', '2 hit by hand', 'hot'); W.__step(1 / 60); read(); return out; });
    await ctx.close(); expect(got).toEqual(['STEP 1 DONE BILL X3, +$250,000', 'STEP 1 DONE BILL X3, +$250,000']);
  }, 60000);
  for (const [w, h] of SIZES) it(`${w}x${h} the bill of a crash says scrap and level, on nothing else`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#hud-done`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.evaluate(() => { (window as any).__dev.g.save.d.notoriety = 1e5; }); await p.waitForFunction(() => /\+463/.test(document.querySelector<HTMLElement>('.cr-earn')?.innerText ?? ''), null, { timeout: 20000 });
    const q = await p.evaluate(() => { const e = document.querySelector<HTMLElement>('.cr-earn')!, r = e.getBoundingClientRect(), hit = [...document.querySelectorAll<HTMLElement>('.paper, .stamp, .cr-btns button, .cr-tip.on, .cr-meds.tall, .cr-news')].filter((x) => x.getClientRects().length).filter((x) => { const s = x.getBoundingClientRect(); return Math.min(r.right, s.right) - Math.max(r.left, s.left) > 2 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 2; }).map((x) => x.className); const paper = document.querySelector('.paper')!.getBoundingClientRect(), wide = [...document.querySelectorAll<HTMLElement>('.pl-l b')].filter((x) => x.getBoundingClientRect().right > paper.right - 4).length; return { text: e.innerText.replace(/\s+/g, ' '), hit, wide, inside: r.top >= 0 && r.right <= innerWidth, seen: getComputedStyle(e).visibility }; });
    await ctx.close(); expect(q.text).toMatch(/LEVEL \d+.*\+463 SCRAP/); expect(q.seen).toBe('visible'); expect(q.inside).toBe(true); expect(q.hit).toEqual([]); expect(q.wide, 'no dollars cut off').toBe(0);
  }, 60000);
});
