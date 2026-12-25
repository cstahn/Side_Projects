/**
 * Free roam and races with everything at once: a job in progress, an offer, a pink sign, a trick, an item, LIGHTS, a goal. In every combination and at
 * three sizes, by touch and by keys, no two things on the screen may lie on each other. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-layout.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SIZES: [number, number][] = [[844, 390], [667, 375], [1024, 768], [951, 669]];
const BOXES = ['.score', '.sys-reset', '.sysbtn:not(.sys-reset)', '.pot', '.psum', '.offer:not(.backbtn).on', '.backbtn.on', '.trig.on', '.flashbtn.on', '.pwr.on', '.pwr-n.show', '.task.on', '.way.on .way-c', '.way.on .way-t', '.h-map', '.objective.on', '.race.on', '.stand.on', '.lane .say', '.lane .hint.on', '.inst', '.p-boost', '.p-drift', '.p-brake', '.stick', '.tricks.on', '.loss.on', '.dmg.on', '.callout', '.pin.on:not(.bare) span', '.goalpin.on span', '.nametag.on', '.rkey.on', '.p-gas', '.t-arrows', '.findl.on'];
/* eslint-disable @typescript-eslint/no-explicit-any */
let browser: any, server: any, url = '';

describe.runIf(!!process.env.WL_BROWSER)('nothing lies on anything else', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/layout' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });

  for (const [w, h] of SIZES) for (const dev of ['', ';keys', ';manual;arrows', ';lefty', ';lefty;manual;arrows']) for (const s of dev.includes('manual') || dev === ';lefty' ? ['hud-goal', 'hud-race'] : ['hud-goal', 'hud-rush', 'hud-race', 'hud-then']) it(`${w}x${h} ${s}${dev}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#${s}${dev}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.waitForTimeout(300);
    const bad: string[] = await p.evaluate(async (BOXES: string[]) => {
      const W = window as any, D = W.__dev, g = D.g, out = new Set<string>(), prop = (o: any, k: string, v: any) => Object.defineProperty(o, k, { value: v, configurable: true, writable: true });
      const P = g.vehicles.player, job: any = { target: { x: P.pos.x, y: 0, z: P.pos.z }, id: 'x', title: 'Window Delivery', hint: 'Go through the billboard. The art, not the legs.', progress: 1, goal: 3, timeLeft: 44 }, offers = [null, { id: 'a', name: 'Repo Men', kind: 'job', line: 'Three cars, one hook.', reward: '2,450 points, 45 scrap', left: 6 }, { id: 'b', name: 'Everything Must Go', kind: 'crash' }, { id: 'c', name: 'Prudence', kind: 'duel' }], pink = { id: 'p', name: 'The Quarry Chimney', cost: 1, routeBreaker: false }, item = { id: 'ballpain', name: 'BALL & PAIN', icon: 'ballpain', color: 0xffa030, seconds: 9 };
      const calls = [['RAMPAGE', '7 WRECKS', 'hot'], ['+31,400', 'YOUR BIGGEST BANK', 'gold'], ['CONTAINER BRIDGE', 'LOOK OUT BELOW', 'bad']]; let turn = 0;
      const race = !!g.modes.view.race;
      for (const j of [0, 1]) for (const o of race ? [0] : [0, 1, 2, 3]) for (const k of [0, 1]) for (const t of [0, 1, 2]) for (const i of [0, 1]) {
        { const n = turn++, a = [0, 1.2, 2.6, -1.9][n % 4], r = 140; /* the job lies ahead, to the side, behind */ job.target.x = P.pos.x + (P.fwd.x * Math.cos(a) - P.fwd.z * Math.sin(a)) * r; job.target.z = P.pos.z + (P.fwd.z * Math.cos(a) + P.fwd.x * Math.sin(a)) * r; } prop(g.tasks, 'current', j ? job : null); prop(g.modes, 'offer', offers[o]); prop(g.setpieces, 'armed', k ? pink : null); prop(g.powerups, 'held', () => (i ? item : null)); prop(g.powerups, 'active', () => null); g.score.chain.active = t > 0; g.score.chain.pot = t > 1 ? 9022 : 260; g.score.chain.mult = t > 1 ? 10.6 : 1.4; g.score.chain.timer = 3;
        W.__step(0.35); { const c = calls[turn % 4]; if (c) { D.ui.hud.lastCall = ''; D.ui.hud.callLeft = 0; D.ui.callout(...c); } } if (t) { D.ui.hud.marks.named('CHAIN REACTION', true); D.ui.tag('+2642', P.pos); } W.__step(0.2); for (const a of document.getAnimations()) { const d = +(a.effect?.getComputedTiming().endTime ?? 0); if (!Number.isFinite(d)) continue; if ((a.effect as KeyframeEffect).target?.classList.contains('callout')) a.currentTime = d * 0.5; else a.finish(); }   // the short entrances are over, call-outs stand
        const L: [string, DOMRect][] = []; for (const q of BOXES) for (const e of document.querySelectorAll<HTMLElement>(q)) { if (!e.getClientRects().length) continue; let n: HTMLElement | null = e, seen = true; while (n && n.id !== 'ui') { const c = getComputedStyle(n); if (+c.opacity < 0.15 || c.visibility === 'hidden') { seen = false; break; } n = n.parentElement; } const r = e.getBoundingClientRect(); if (seen && r.width > 3 && r.height > 3 && (e.textContent!.trim() || e.querySelector('svg, canvas') || e.matches('canvas, .stick'))) L.push([q, r]); }
        for (let a = 0; a < L.length; a++) { const A = L[a][1]; if (A.left < -1 || A.right > innerWidth + 1 || A.top < -1 || A.bottom > innerHeight + 1) if (!/stick/.test(L[a][0])) out.add(`${L[a][0]} leaves the screen`); for (let b = 0; b < a; b++) { const B = L[b][1], x = Math.min(A.right, B.right) - Math.max(A.left, B.left), y = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (x > 2 && y > 2) out.add(`${L[b][0]} x ${L[a][0]} by ${Math.round(x)}x${Math.round(y)} (job ${j} offer ${o} pink ${k} trick ${t} item ${i})`.replace(/ \(.*/, (m) => ([...out].some((q) => q.startsWith(`${L[b][0]} x ${L[a][0]} `)) ? '#' : m))); } }
      }
      return [...out].filter((q) => !q.endsWith('#'));
    }, BOXES);
    await ctx.close(); expect(bad).toEqual([]);
  }, 240000);

  // the display is there for the road, not the other way round: after twenty seconds of play with the thumbs at rest, it covers less than an eighth of the picture. A dot counts as covered when a fifth of its light is gone
  for (const [w, h] of [[844, 390], [667, 375], [1024, 768]] as const) for (const s of ['hud-goal', 'hud-race', 'hud-rush']) it(`${w}x${h} ${s} covers less than 12 %`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true }), p = await ctx.newPage(); await p.goto(`${url}ui-dev.html#${s}`); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 60000 }); await p.evaluate(() => { const W = window as any; W.__step(0.5); const t = W.__dev.ui.touch; t.played = 30; t.restL = t.restR = 9; W.__step(5); document.getElementById('bg')!.style.visibility = 'hidden'; document.head.append(Object.assign(document.createElement('style'), { textContent: '#ui .hud::before { display: none !important; }' })); });
    const shot = async (c: string): Promise<string> => { await p.evaluate((c: string) => { document.documentElement.style.background = document.body.style.background = c; for (const a of document.getAnimations()) if (Number.isFinite(+(a.effect?.getComputedTiming().endTime ?? 0))) a.finish(); }, c); return (await p.screenshot()).toString('base64'); }, black = await shot('#000'), white = await shot('#fff');
    const share: number = await p.evaluate(async ([a, b]: string[]) => { const read = async (q: string) => { const i = new Image(); i.src = 'data:image/png;base64,' + q; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d')!; x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }, A = await read(a), B = await read(b); let n = 0; for (let i = 0; i < A.length; i += 4) if (1 - (B[i] + B[i + 1] + B[i + 2] - A[i] - A[i + 1] - A[i + 2]) / 765 > 0.2) n++; return n / (A.length / 4); }, [black, white]);
    await ctx.close(); expect(share).toBeGreaterThan(0.02); expect(share).toBeLessThan(0.12);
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
        for (const [A, B] of [['words', 'price'], ['price', 'price'], ['words', 'ring'], ['words', 'label'], ['price', 'label'], ['bill', 'price'], ['bill', 'ring'], ['bill', 'words'], ['finish', 'ring'], ['plan', 'price']]) L[A].forEach((x, k) => L[B].forEach((y, j) => { if (A === B && j <= k) return; n++; const dx = Math.min(x.right, y.right) - Math.max(x.left, y.left), dy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (dx > 3 && dy > 3) out.set(`${A} x ${B}`, (out.get(`${A} x ${B}`) ?? 0) + 1); }));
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
