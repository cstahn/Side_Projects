/** The corner map on the page: the plate, the whole course before the start and for a short look, a tap, north up, the pause and the big map. Needs a browser:
 *   WL_BROWSER=1 tools/lock.sh npx vitest run --maxWorkers=1 tests/gps-view.test.ts */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
/* eslint-disable @typescript-eslint/no-explicit-any */
let open: any; const pages: any[] = [];
describe.runIf(!!process.env.WL_BROWSER)('the map in the corner', () => {
  beforeAll(async () => { ({ open } = await import('../tools/lib/page.mjs' as string)); }); afterAll(async () => { for (const G of pages) await G.close(); });
  const at = async (hash: string, o: object = {}): Promise<any> => { const G = await open('ui-dev.html#' + hash, { touch: !/keys/.test(hash), ...o }); pages.push(G); await G.p.waitForFunction('window.__ready === true', null, { polling: 50 }); await G.ev('__step(0.5)'); return G; }, HUD = '__dev.ui.hud', whole = (G: any): Promise<boolean> => G.ev(`${HUD}.mapBtn.classList.contains('course')`);
  it('one plate for every mode, as big as its canvas, on wide, upright and small pages, left and right', async () => {
    for (const [h, o] of [['hud-race', {}], ['hud-goal', {}], ['hud-rush;lefty', {}], ['hud-arena', {}], ['hud-race', { upright: true }], ['hud-race', { size: '553x375' }], ['hud-race;keys', { size: '1280x800' }]] as const) {
      const G = await at(h, o), q = await G.ev(`(()=>{const m=${HUD}.map,b=${HUD}.mapBtn,u=__dev.ui.hud.L.u;return{w:b.offsetWidth/u,h:b.offsetHeight/u,cw:m.s.w/u,ch:m.s.h/u,left:b.getBoundingClientRect().left,ms:m.ms}})()`); const [w, hh] = h.includes('keys') ? [156, 146] : [126, 102];
      for (const [a, b] of [[q.w, w], [q.h, hh], [q.cw, w], [q.ch, hh]]) expect(Math.abs(a - b), h).toBeLessThan(2); if (h.includes('lefty')) expect(q.left).toBeGreaterThan(600); expect(G.errors).toEqual([]);
    }
  }, 180000);
  it('the whole course before GO and for four seconds with TAB, else the map that turns', async () => {
    const C = await at('hud-countdown'); expect(await whole(C)).toBe(true); await C.ev('__step(3.2)'); expect(await whole(C)).toBe(false);
    const G = await at('hud-race;keys'); expect(await whole(G)).toBe(false); await G.p.keyboard.press('Tab'); await G.ev('__step(0.2)'); expect(await whole(G)).toBe(true); await G.ev('__step(3.5)'); expect(await whole(G)).toBe(true); await G.ev('__step(0.6)'); expect(await whole(G)).toBe(false); expect(await G.ev(`${HUD}.map.head.turn !== undefined`)).toBe(true);
  }, 120000);
  it('a tap opens the big map and pauses, in a race too; there and in the pause the whole course is on it', async () => {
    const G = await at('hud-race'), b = await G.p.locator('.h-map').boundingBox(); await G.p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await G.p.waitForTimeout(400); expect(await G.ev('[__dev.ui.screen,__dev.g.paused].join()')).toBe('map,true'); await G.ev('__step(0.3)');
    const out = await G.ev(`(()=>{const M=__dev.ui.scr.map,m=M.map,k=m.scaleNow(),R=__dev.g.modes.view.race.checkpoints;return R.filter(c=>{const x=(c.pos.x-m.cx)*k+M.w/2+m.ox,y=(c.pos.z-m.cz)*k+M.h/2+m.oy;return x<8||y<8||x>M.w-8||y>M.h-8}).length})()`); expect(out).toBe(0); await G.ev('__dev.ui.back()'); expect(await G.ev('[__dev.ui.screen,__dev.g.paused].join()')).toBe('hud,false');
    const P = await at('pause'), q = await P.p.locator('.ps-map').boundingBox(); expect(q.width).toBeGreaterThan(190); expect(q.height).toBeGreaterThan(140); const F = await at('pause;free'); expect(await F.p.locator('.ps-map').isVisible()).toBe(false);
  }, 120000);
  it('north up when the setting says so', async () => { const G = await at('hud-race'); const t = `(()=>{const m=${HUD}.map,c=m.cam;return[c.sn,c.s,c.cy/c.h]})()`; expect((await G.ev(t))[1]).toBeCloseTo(0.6157, 3); await G.ev(`__dev.g.settings.set({cornerMap:'north'})`); await G.ev('__step(0.2)'); const [sn, s, cy] = await G.ev(t); expect([sn, s]).toEqual([0, 0]); expect(cy).toBeCloseTo(0.52, 5); }, 60000);
});
