/**
 * Free roam and races with everything at once: a job in progress, an offer, a pink sign, a trick, an item, LIGHTS, a goal. In every combination and at
 * three sizes, by touch and by keys, no two things on the screen may lie on each other. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/ui-layout.test.ts
 */
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SIZES: [number, number][] = [[844, 390], [667, 375], [1024, 768]];
const BOXES = ['.score', '.sys-reset', '.sysbtn:not(.sys-reset)', '.pot', '.psum', '.offer:not(.backbtn).on', '.backbtn.on', '.trig.on', '.flashbtn.on', '.pwr.on', '.pwr-n.show', '.task.on', '.way.on .way-c', '.way.on .way-t', '.h-map', '.objective.on', '.race.on', '.stand.on', '.lane .say', '.lane .hint.on', '.inst', '.p-boost', '.p-drift', '.p-brake', '.stick', '.tricks.on', '.loss.on', '.dmg.on', '.callout', '.pin.on:not(.bare) span', '.goalpin.on span', '.nametag.on', '.rkey.on', '.p-gas', '.t-arrows'];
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
      for (const j of race ? [0] : [0, 1]) for (const o of race ? [0] : [0, 1, 2, 3]) for (const k of [0, 1]) for (const t of [0, 1, 2]) for (const i of [0, 1]) {
        { const n = turn++, a = [0, 1.2, 2.6, -1.9][n % 4], r = 140; /* the job lies ahead, to the side, behind */ job.target.x = P.pos.x + (P.fwd.x * Math.cos(a) - P.fwd.z * Math.sin(a)) * r; job.target.z = P.pos.z + (P.fwd.z * Math.cos(a) + P.fwd.x * Math.sin(a)) * r; } prop(g.tasks, 'current', j ? job : null); prop(g.modes, 'offer', offers[o]); prop(g.setpieces, 'armed', k ? pink : null); prop(g.powerups, 'held', () => (i ? item : null)); prop(g.powerups, 'active', () => null); g.score.chain.active = t > 0; g.score.chain.pot = t > 1 ? 9022 : 260; g.score.chain.mult = t > 1 ? 10.6 : 1.4; g.score.chain.timer = 3;
        W.__step(0.35); { const c = calls[turn % 4]; if (c) { D.ui.hud.lastCall = ''; D.ui.hud.callLeft = 0; D.ui.callout(...c); } } if (t) { D.ui.hud.marks.named('CHAIN REACTION', true); D.ui.tag('+2642', P.pos); } W.__step(0.2); for (const a of document.getAnimations()) { const d = +(a.effect?.getComputedTiming().endTime ?? 0); if (!Number.isFinite(d)) continue; if ((a.effect as KeyframeEffect).target?.classList.contains('callout')) a.currentTime = d * 0.5; else a.finish(); }   // the short entrances are over, call-outs stand
        const L: [string, DOMRect][] = []; for (const q of BOXES) for (const e of document.querySelectorAll<HTMLElement>(q)) { if (!e.getClientRects().length) continue; let n: HTMLElement | null = e, seen = true; while (n && n.id !== 'ui') { const c = getComputedStyle(n); if (+c.opacity < 0.15 || c.visibility === 'hidden') { seen = false; break; } n = n.parentElement; } const r = e.getBoundingClientRect(); if (seen && r.width > 3 && r.height > 3 && (e.textContent!.trim() || e.querySelector('svg, canvas') || e.matches('canvas, .stick'))) L.push([q, r]); }
        for (let a = 0; a < L.length; a++) { const A = L[a][1]; if (A.left < -1 || A.right > innerWidth + 1 || A.top < -1 || A.bottom > innerHeight + 1) if (!/stick/.test(L[a][0])) out.add(`${L[a][0]} leaves the screen`); for (let b = 0; b < a; b++) { const B = L[b][1], x = Math.min(A.right, B.right) - Math.max(A.left, B.left), y = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (x > 2 && y > 2) out.add(`${L[b][0]} x ${L[a][0]} by ${Math.round(x)}x${Math.round(y)} (job ${j} offer ${o} pink ${k} trick ${t} item ${i})`.replace(/ \(.*/, (m) => ([...out].some((q) => q.startsWith(`${L[b][0]} x ${L[a][0]} `)) ? '#' : m))); } }
      }
      return [...out].filter((q) => !q.endsWith('#'));
    }, BOXES);
    await ctx.close(); expect(bad).toEqual([]);
  }, 240000);
});
