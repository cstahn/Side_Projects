/**
 * A page that stays upright (the Claude app, a phone with its rotation lock on): the game lies across on it, and everything has to work as if the page had turned.
 * Every tap here is a real finger on the page, at the place where the thing is seen. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-turned.test.ts        SHOTS=folder: pictures of every screen
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOXES, crowd } from './crowd';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Page size, and what the app covers of it at the top and at the bottom. */ type Page = [number, number, number, number];
const CLAUDE: Page = [390, 844, 100, 34], PAGES: Page[] = [[390, 844, 0, 0], CLAUDE, [390, 700, 100, 34], [390, 700, 0, 0], [393, 659, 0, 0], [375, 640, 0, 0], [375, 553, 0, 0], [390, 500, 0, 0], [320, 568, 0, 0]];
let browser: any, server: any, url = '';

describe.runIf(!!process.env.WL_BROWSER)('a page that stays upright', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite'); server = await createServer({ logLevel: 'error', cacheDir: '/tmp/wl-vite-cache/turned' + process.pid, server: { port: 0, hmr: false, watch: null, host: '127.0.0.1' }, optimizeDeps: { include: ['three', '@dimforge/rapier3d-compat'] } } as never); await server.listen(); url = server.resolvedUrls.local[0];
    browser = await createRequire(import.meta.url)('playwright').chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  }, 120000);
  afterAll(async () => { await browser?.close(); await server?.close(); });

  const open = async ([width, height, top, low]: Page, where: string, opt: { mouse?: boolean; init?: () => void } = {}): Promise<{ p: any; close(): Promise<void>; errors: string[] }> => {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !opt.mouse, isMobile: !opt.mouse }), p = await ctx.newPage(), errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message)); if (opt.init) await p.addInitScript(opt.init);
    await p.addInitScript(([t, b]: number[]) => { addEventListener('DOMContentLoaded', () => { if (t || b) { document.documentElement.style.setProperty('--it', t + 'px'); document.documentElement.style.setProperty('--ib', b + 'px'); } }); }, [top, low]);
    await p.goto(url + where); await p.waitForFunction('window.__ready === true', null, { polling: 50, timeout: 240000 }); return { p, errors, close: () => ctx.close() };
  };
  const shot = async (p: any, name: string): Promise<void> => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name.replace(/[^\w-]+/g, '-')}.png` }); };
  /** Everything a finger can press on the open screen, where it is on the page and what lies over it. */
  const targets = (p: any): Promise<{ name: string; x: number; y: number; why: string }[]> => p.evaluate(() => {
    const S = (window as any).__stage, W = S.now.w, H = S.now.h, all = [...document.querySelectorAll<HTMLElement>('.scr.open button, .cr-end button')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('dim'));
    return all.map((e) => {
      e.scrollIntoView({ block: 'center', inline: 'center' }); const r = S.rectOf(e), x = r.left + r.width / 2, y = r.top + r.height / 2, q = S.outside(x, y), top = document.elementFromPoint(q.x, q.y), k = S.now.k;
      const why = x < 0 || y < 0 || x > W || y > H ? 'outside the stage' : !e.closest('.cards, .cars, .pagew, .pane, .si-list, .cl-plates, .scrolls') && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) ? 'cut off' : top && !e.contains(top) ? `covered by ${top.tagName}.${top.className}` : Math.min(r.width, r.height) * k < (e.matches('.cstamp') ? 17 : 28) /* the stamps of the club are a wall without gaps: whatever is hit can be read */ ? `only ${Math.round(r.width * k)}x${Math.round(r.height * k)}` : '';
      return { name: (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 40), x: q.x, y: q.y, why };
    });
  });

  const SCREENS = ['title', 'menu', 'events', 'events;mode=arena', 'garage', 'garage;tab=a', 'garage;tab=tune', 'garage;tab=gear', 'settings', 'settings;page=comfort', 'settings;page=sound', 'settings;page=screen', 'settings;page=data', 'pause', 'results', 'results;cards', 'map;free', 'crashsites', 'club', 'hud-done'];
  for (const P of PAGES) it(`${P.join(' ')}: every button of every screen can be seen, is free and big enough`, async () => {
    const bad: string[] = []; for (const s of SCREENS) {
      const o = await open(P, `ui-dev.html#${s}`); await o.p.waitForTimeout(/results|done/.test(s) ? 4200 : 500); for (const t of await targets(o.p)) if (t.why) bad.push(`${s}: ${t.name}: ${t.why}`);
      // words and plates of a screen do not lie on each other
      for (const q of await o.p.evaluate(() => { const S = (window as any).__stage, L = [...document.querySelectorAll<HTMLElement>('.scr.open .hd > *, .scr.open .hd-r > *, .scr.open .btn, .scr.open .play, .scr.open .logo, .scr.open .tagline, .scr.open .ti-hold, .scr.open .ti-why, .scr.open .ver, .scr.open .words, .scr.open .inf, .scr.open .mn-next, .scr.open .g-card, .scr.open .cars, .scr.open .mapctl > *, .scr.open .map-b')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('hd-r')), out: string[] = []; L.forEach((a, i) => L.slice(0, i).forEach((b) => { if (a.contains(b) || b.contains(a) || a.closest('.cars, .pane, .pagew, .cards') || b.closest('.pane, .pagew, .cards')) return; const A = S.rectOf(a), B = S.rectOf(b), x = Math.min(A.right, B.right) - Math.max(A.left, B.left), y = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (x > 2 && y > 2) out.push(`${b.className} x ${a.className} by ${Math.round(x)}x${Math.round(y)}`); })); return out; })) bad.push(`${s}: ${q}`);
      await shot(o.p, `${P.join('x')}_${s}`); expect(o.errors).toEqual([]); await o.close();
    } expect(bad).toEqual([]);
  }, 300000);

  for (const P of [CLAUDE, [320, 568, 0, 0] as Page]) for (const s of SCREENS) it(`${P.join(' ')} ${s}: a finger on a button presses that button`, async () => {
    const o = await open(P, `ui-dev.html#${s}`, { init: () => { const W = window as any, add = EventTarget.prototype.addEventListener; W.__hit = ''; EventTarget.prototype.addEventListener = function (this: any, t: string, f: any, op?: any) { if (t === 'click' && this instanceof HTMLButtonElement) { const me = this; return add.call(this, t, (e: Event) => { if (e.isTrusted) { W.__hit = (me.getAttribute('aria-label') || me.textContent || me.className).trim().slice(0, 40); e.stopPropagation(); } else f.call(me, e); }, op); } return add.call(this, t, f, op); }; } });
    await o.p.waitForTimeout(/results|done/.test(s) ? 4200 : 500); const L = await targets(o.p), lost: string[] = []; expect(L.length).toBeGreaterThan(0);
    for (let i = 0; i < L.length; i++) { const at = (await targets(o.p))[i]; if (!at || /scroll|outside/.test(at.why)) continue; await o.p.evaluate((i: number) => { (window as any).__hit = ''; const all = [...document.querySelectorAll<HTMLElement>('.scr.open button, .cr-end button')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.classList.contains('dim')); all[i]?.scrollIntoView({ block: 'center', inline: 'center' }); const S = (window as any).__stage, r = S.rectOf(all[i]); (window as any).__at = S.outside(r.left + r.width / 2, r.top + r.height / 2); }, i); const q = await o.p.evaluate('window.__at'); await o.p.touchscreen.tap(q.x, q.y); const hit = await o.p.evaluate('window.__hit'); if (hit !== at.name) lost.push(`${at.name}: pressed "${hit}"`); }
    await o.close(); expect(lost).toEqual([]);
  }, 120000);

  for (const P of PAGES) for (const s of ['hud-goal', 'hud-race', 'hud-rush', 'hud-then', 'hud-race;lefty', 'hud-goal;auto;arrows']) it(`${P.join(' ')} ${s}: nothing lies on anything else`, async () => {
    const o = await open(P, `ui-dev.html#${s}`); await o.p.waitForTimeout(300); const bad = await o.p.evaluate(crowd, BOXES); await shot(o.p, `${P.join('x')}_${s}`); await o.close(); expect(bad).toEqual([]);
  }, 240000);

  for (const s of ['hud-goal;keys', 'hud-race;keys', 'hud-rush;keys']) it(`strip in a narrow window, ${s}: nothing lies on anything else`, async () => { const o = await open([560, 900, 0, 0], `ui-dev.html#${s}`, { mouse: true }); await o.p.waitForTimeout(300); const bad = await o.p.evaluate(crowd, BOXES); await shot(o.p, `strip_${s}`); await o.close(); expect(bad).toEqual([]); }, 240000);

  it('lists follow the finger, run on after it, and a finger that scrolls presses nothing', async () => {
    for (const [s, list, way] of [['garage', '.cars', 'scrollTop'], ['settings;page=screen', '.pagew', 'scrollTop'], ['crashsites', '.si-list', 'scrollTop'], ['events', '.cards', 'scrollLeft']] as const) {
      const o = await open([390, 700, 0, 0], `ui-dev.html#${s}`), p = o.p, cdp = await p.context().newCDPSession(p); await p.waitForTimeout(500); await p.evaluate((q: string) => { const e = document.querySelector<HTMLElement>('.scr.open ' + q)!; e.scrollTop = e.scrollLeft = 0; }, list);
      const at = await p.evaluate((q: string) => { const S = (window as any).__stage, r = S.rectOf(document.querySelector('.scr.open ' + q)!); return [r.left + r.width / 2, r.top + r.height / 2]; }, list), to = (x: number, y: number): Promise<{ x: number; y: number }> => p.evaluate(([x, y]: number[]) => (window as any).__stage.outside(x, y), [x, y]), pos = (): Promise<number> => p.evaluate(([q, w]: string[]) => (document.querySelector('.scr.open ' + q) as any)[w], [list, way]), head = await p.evaluate(() => document.querySelector('.scr.open')!.className + (document.querySelector('.scr.open .foc')?.textContent ?? ''));
      const drag = async (d: number, steps: number): Promise<void> => { const t0 = Date.now() / 1000; /* the clock of the finger, not of a busy computer */ const f = async (type: string, k: number): Promise<void> => { const q = way === 'scrollTop' ? await to(at[0], at[1] - d * k) : await to(at[0] - d * k, at[1]); await cdp.send('Input.dispatchTouchEvent', { type, timestamp: t0 + k * steps * 0.016, touchPoints: type === 'touchEnd' ? [] : [{ x: q.x, y: q.y, id: 1 }] }); }; await f('touchStart', 0); for (let i = 1; i <= steps; i++) { await f('touchMove', i / steps); } await f('touchEnd', 1); };
      await drag(90, 8); const a = await pos(); expect(a, `${s} follows`).toBeGreaterThan(60); await p.waitForTimeout(900); expect(await pos(), `${s} runs on`).toBeGreaterThan(a); await drag(-400, 6); await p.waitForTimeout(1200); expect(await pos(), `${s} back to the start`).toBeLessThan(30); expect(await p.evaluate(() => document.querySelector('.scr.open')!.className)).toBe(head.split(' open')[0] + ' open'); await o.close();
    }
  }, 120000);

  it('the thumb steers the way it moves, on both ways of lying; the buttons are pressed where they are', async () => {
    for (const hold of ['left', 'right']) {
      const o = await open([390, 844, 59, 34], 'ui-dev.html#hud-race'), p = o.p, cdp = await p.context().newCDPSession(p); await p.evaluate((h: string) => (window as any).__dev.g.settings.set({ hold: h }), hold); await p.waitForTimeout(200); expect(await p.evaluate('window.__stage.now.turn')).toBe(hold === 'left' ? 1 : -1);
      await p.evaluate(() => { const g = (window as any).__dev.g, W = window as any; W.__steer = 0; W.__held = {}; const s = g.input.touchSteer?.bind(g.input), h = g.input.touchHold?.bind(g.input); g.input.touchSteer = (v: number) => { W.__steer = v; s?.(v); }; g.input.touchHold = (b: string, on: boolean) => { W.__held[b] = on; h?.(b, on); }; const G = g.input.touchGas.bind(g.input); g.input.touchGas = (on: boolean, t: number, slid: boolean) => { W.__held.gas = on; G(on, t, slid); }; });
      const to = (x: number, y: number): Promise<{ x: number; y: number }> => p.evaluate(([x, y]: number[]) => (window as any).__stage.outside(x, y), [x, y]), send = (type: string, pts: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }), a = await to(190, 300), r = await to(240, 300), l = await to(140, 300);
      await send('touchStart', [{ ...a, id: 1 }]); await send('touchMove', [{ ...r, id: 1 }]); expect(await p.evaluate('window.__steer'), hold + ': to the right').toBeGreaterThan(0.4); await send('touchMove', [{ ...l, id: 1 }]); expect(await p.evaluate('window.__steer'), hold + ': to the left').toBeLessThan(-0.4);
      for (const b of ['gas', 'drift', 'brake']) { const q = await p.evaluate((b: string) => { const S = (window as any).__stage, r = S.rectOf(document.querySelector('.p-' + b)); return S.outside(r.left + r.width / 2, r.top + r.height / 2); }, b); await send('touchStart', [{ ...l, id: 1 }, { ...q, id: 2 }]); expect(await p.evaluate((b: string) => (window as any).__held[b], b), `${hold}: ${b}`).toBe(true); expect(await p.evaluate('window.__steer')).toBeLessThan(-0.4); await send('touchEnd', []); expect(await p.evaluate((b: string) => (window as any).__held[b], b)).toBe(false); expect(await p.evaluate('window.__steer')).toBe(0); await send('touchStart', [{ ...a, id: 1 }]); await send('touchMove', [{ ...l, id: 1 }]); }
      await send('touchEnd', []); // the page grows or shrinks (a bar of the browser slides in): the thumb stays on the gas, the wheel does not jump, and the real way to FIRE keeps the gas
      { const q = (id: string) => p.evaluate((id: string) => { const S = (window as any).__stage, r = S.rectOf(document.querySelector(id)); return S.outside(r.left + r.width / 2, r.top + r.height / 2); }, id), G = await q('.p-gas'); await send('touchStart', [{ ...a, id: 1 }, { ...G, id: 2 }]); await send('touchMove', [{ ...r, id: 1 }, { ...G, id: 2 }]); await p.waitForTimeout(60); const was = await p.evaluate('window.__steer');
        await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(250); expect(await p.evaluate('window.__held.gas'), hold + ': gas after the page changed').toBe(true); await send('touchMove', [{ x: r.x + 1, y: r.y, id: 1 }, { x: G.x + 1, y: G.y, id: 2 }]); expect(await p.evaluate('window.__held.gas')).toBe(true); expect(Math.abs(((await p.evaluate('window.__steer')) as number) - (was as number))).toBeLessThan(0.12);
        await send('touchEnd', []); expect(await p.evaluate('window.__held.gas')).toBe(false); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250); }
      // nothing for the thumb in the outermost 20 px of the page
      const edge = await p.evaluate(() => [...document.querySelectorAll('.touch .pad:not(.off), .touch .stick .st-l')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.left, r.top, innerWidth - r.right, innerHeight - r.bottom); })); expect(Math.min(...edge)).toBeGreaterThanOrEqual(18); await shot(p, 'hold_' + hold); expect(o.errors).toEqual([]); await o.close();
    }
  }, 120000);

  it('the page turns: the stage lies straight in the same moment, and back; nothing covers the game in any situation', async () => {
    const o = await open([390, 700, 0, 0], 'ui-dev.html#hud-race'), p = o.p, look = () => p.evaluate(() => { const S = (window as any).__stage, W = S.now.w, r = S.rectOf(document.querySelector('.p-gas')), v = document.getElementById('ui')!.getBoundingClientRect(); return { turn: S.now.turn, w: W, h: S.now.h, boost: r.right > W - 40 && r.right <= W, all: [v.left, v.top, v.right, v.bottom].map(Math.round), wall: [...document.querySelectorAll('.rotate')].length, paused: (window as any).__dev.g.paused }; });
    expect(await look()).toEqual({ turn: 1, w: 700, h: 390, boost: true, all: [0, 0, 390, 700], wall: 0, paused: false }); await p.setViewportSize({ width: 700, height: 390 }); await p.waitForTimeout(120); expect(await look()).toEqual({ turn: 0, w: 700, h: 390, boost: true, all: [0, 0, 700, 390], wall: 0, paused: false }); await p.setViewportSize({ width: 390, height: 700 }); await p.waitForTimeout(120); expect((await look()).turn).toBe(1); await o.close();
    // the big map fills its box again after the turn
    const m = await open([390, 700, 0, 0], 'ui-dev.html#map;free'); await m.p.setViewportSize({ width: 844, height: 390 }); await m.p.waitForTimeout(300); expect(await m.p.evaluate(() => { const S = (window as any).__stage, b = S.rectOf(document.querySelector('.map-b')), M = (window as any).__dev.ui.scr.map; return Math.abs(b.width - M.w) + Math.abs(b.height - M.h); })).toBeLessThan(1); await m.close();
  }, 60000);

  it('the title says how to hold the phone, and a small button turns the picture the other way; the settings remember', async () => {
    const o = await open(CLAUDE, 'ui-dev.html#title'), p = o.p; await p.waitForTimeout(1200); const flip = async (): Promise<void> => { const q = await p.evaluate(() => { const r = document.querySelector('.ti-flip')!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.touchscreen.tap(q[0], q[1]); await p.waitForTimeout(400); }, now = () => p.evaluate(() => [(window as any).__stage.now.turn, (window as any).__dev.g.settings.v.hold]);
    expect(await p.evaluate(() => { const e = document.querySelector<HTMLElement>('.ti-hold')!; return [e.innerText.trim(), +getComputedStyle(e).opacity > 0.9, getComputedStyle(e).pointerEvents]; })).toEqual(['Hold your phone sideways', true, 'none']); await flip(); expect(await now()).toEqual([-1, 'right']); await flip(); expect(await now()).toEqual([1, 'left']); await p.waitForTimeout(8000); expect(await p.evaluate(() => +getComputedStyle(document.querySelector('.ti-hold')!).opacity)).toBe(0);
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(150); expect(await p.evaluate(() => [...document.querySelectorAll('.only-turned')].filter((e) => e.getClientRects().length).length), 'only while turned').toBe(0); await o.close();
  }, 60000);

  it('swipes belong to the game: refused everywhere but on a button that is only tapped', async () => {
    const o = await open([390, 700, 0, 0], 'ui-dev.html#title', { init: () => { (window as any).__t = []; for (const n of ['touchstart', 'touchmove']) addEventListener(n, (e) => (window as any).__t.push([n, e.defaultPrevented]), { passive: true }); } }), p = o.p, cdp = await p.context().newCDPSession(p); await p.waitForTimeout(500);
    const swipe = async (x: number, y: number, dx: number, dy: number): Promise<[string, boolean][]> => { await p.evaluate(() => { (window as any).__t.length = 0; }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 4, y: y + dy * i / 4, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return p.evaluate('window.__t'); };
    for (const [x, y, dx, dy] of [[4, 350, 120, 0] /* back, from the edge */, [200, 40, 0, 200] /* pull the sheet down */, [200, 690, 0, -200] /* up */]) { const L = await swipe(x, y, dx, dy); expect(L.length).toBeGreaterThan(1); expect(L.every((q) => q[1]), `${x} ${y}`).toBe(true); }
    const q = await p.evaluate(() => { const r = document.querySelector('.scr.open .play')!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), L = await swipe(q[0], q[1], 0, 80); expect(L[0]).toEqual(['touchstart', false]); /* or there is no click */ expect(L.at(-1)).toEqual(['touchmove', true]); expect(await p.evaluate('window.__dev.ui.screen')).toBe('title'); await o.close();
  }, 60000);

  it('in the frame of an app: it lies across, and choosing tilt says kindly that it stays with the thumb', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(); await p.addInitScript(() => { (window as any).DeviceOrientationEvent ??= class {}; (window as any).DeviceOrientationEvent.requestPermission = () => Promise.reject(new DOMException('refused', 'NotAllowedError')); });
    await p.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="${url}ui-dev.html#settings" style="border:0;width:390px;height:844px;display:block"></iframe>`); const f = (): any => p.frames()[1]; for (let i = 0; i < 100 && !(await f()?.evaluate('window.__ready === true').catch(() => false)); i++) await p.waitForTimeout(200); await p.waitForTimeout(400);
    expect(await f().evaluate('window.__stage.now.turn')).toBe(1); const q = await f().evaluate(() => { const e = [...document.querySelectorAll('.scr.open .seg-b')].find((e) => /tilt/i.test(e.textContent!))!, r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.touchscreen.tap(q[0], q[1]); await p.waitForTimeout(500);
    expect(await f().evaluate(() => [(window as any).__dev.g.settings.v.steering, document.querySelector<HTMLElement>('.note b')?.innerText, document.querySelector<HTMLElement>('.seg-b.on')?.innerText.toLowerCase()])).toEqual(['thumb', 'No tilting on this page', 'thumb']); await shot(p, 'frame_tilt');
    const r = await f().evaluate(() => { const S = (window as any).__stage, r = S.rectOf(document.querySelector('.note')); return r.left > 0 && r.right < S.now.w; }); expect(r).toBe(true); await ctx.close();
  }, 60000);

  it('a narrow window with a mouse: a strip in the middle, and every button takes a click', async () => {
    for (const [w, h] of [[400, 900], [560, 800], [720, 760], [500, 480]]) for (const s of ['title', 'garage', 'settings;page=screen', 'results']) {
      const o = await open([w, h, 0, 0], `ui-dev.html#${s};keys`, { mouse: true }), p = o.p; await p.waitForTimeout(s === 'results' ? 4200 : 500); const v = await p.evaluate(() => { const r = document.getElementById('stage')!.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); expect(v[0]).toBe(0); expect(v[2]).toBeCloseTo(w, 0); expect(v[2] / v[3]).toBeCloseTo(1.6, 1); expect(v[1]).toBeCloseTo((h - v[3]) / 2, -0.5);
      const bad = (await targets(p)).filter((t) => t.why && !t.why.startsWith('only')).map((t) => `${w}x${h} ${s}: ${t.name}: ${t.why}`); await shot(p, `strip_${w}_${s}`); expect(bad).toEqual([]); if (s === 'title') { const q = (await targets(p)).find((t) => /modes/i.test(t.name))!; await p.mouse.click(q.x, q.y); await p.waitForTimeout(300); expect(await p.evaluate('window.__dev.ui.screen')).toBe('menu'); } await o.close();
    }
  }, 180000);
});
