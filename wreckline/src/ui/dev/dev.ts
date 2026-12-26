/**
 * ui-dev.html: every screen and HUD state by name in the address, with a fake game behind it.
 *   #hud-chain   #hud-race   #hud-risk   #hud-armed   #hud-breaker  #hud-arena  #hud-pileup  #hud-roam  #hud-countdown  #hud-go  #hud-intro  #hud-wrecked
 *   #hud-boost   #hud-task   #hud-power  #hud-banked  #hud-fumble   #hud-lost   #hud-saved   #hud-streak #hud-hint      #hud-district  #hud-toast  #hud-quiet
 *   #hud-turn (wrong way) #hud-last (finish in) #hud-goal #hud-corner #hud-offer #hud-rush (star ladder) #hud-over (crash, FINISH asks to be pressed) #hud-warn #hud-both (offer and set piece) #hud-longdrop #hud-start (first hints)
 *   #hud-scramble #hud-shots #hud-heat #hud-burnout #hud-finish #hud-talk #hud-follow #hud-busy   Crash Mode: #hud-cruise #hud-arrive #hud-guide #hud-launch #hud-crash #hud-boom #hud-bill #hud-done
 *   #crashsites #title #menu #events #garage #settings #pause #club #results #map #icons
 * Options after a semicolon: ;keys ;pad ;lefty ;auto (Automatic driving) ;slow (the speed fits every turn) ;tilt ;arrows ;safe (iPhone notch insets) ;new (fresh save) ;fps ;cvd=redgreen ;mode=arena ;tab=tune ;page=sound ;still  ;cards (results with three unlock cards, over your best) ;free (menus out of free roam, not out of a race) ;day (bright street behind the HUD)
 * window.__dev has the fake game and its event log.
 */
import { createUi } from '../ui';
import { loadFonts } from '../fonts';
import { powerIcon, powerIcons, icon, smallIcons } from '../icons';
import { logo } from '../logo';
import { paintBackdrop } from './backdrop';
import { createFake, type FakeState } from './fake';
import type { ScreenId } from '../../core/contracts';
import type { Settings } from '../../core/types';

const ui_id = (g: unknown) => (g as { modes: { event?: { id: string } } }).modes.event?.id ?? '', w = window as unknown as Record<string, unknown>; w.__ready = false;
async function start(): Promise<void> {
  const [name, ...o] = decodeURIComponent(location.hash.slice(1) || 'hud-race').split(';'), has = (k: string) => o.includes(k), val = (k: string) => o.find((q) => q.startsWith(k + '='))?.split('=')[1], hud = name.startsWith('hud');
  const bg = document.getElementById('bg') as HTMLCanvasElement; paintBackdrop(bg, !hud, has('day') ? 'day' : 'night');
  if (name === 'icons') { await loadFonts(); sheet(); w.__ready = true; return; }
  const f = createFake((hud ? name.slice(4) || 'race' : has('free') ? 'roam' : 'race') as FakeState, { device: has('keys') ? 'keyboard' : has('pad') ? 'gamepad' : 'touch', rich: !has('new'), aimBack: has('behind'), slow: has('slow') }), patch: Partial<Settings> = { fps: has('fps'), leftHanded: has('lefty'), autoDrive: has('auto'), units: 'kmh' }; if (has('tilt')) patch.steering = 'tilt'; if (has('arrows')) patch.steering = 'buttons'; if (val('cvd')) patch.colour = val('cvd') as Settings['colour']; f.g.settings.set(patch);
  const ui = createUi(f.g); (f.api.setUi as (u: typeof ui) => void)(ui); const root = document.getElementById('ui')!; if (has('safe')) for (const [k, v] of [['--sl', '47px'], ['--sr', '47px'], ['--sb', '21px']]) root.style.setProperty(k, v);
  if (has('cards')) { const r = f.g.modes.result!; r.mode = 'roam'; r.unlocked = ['LEVEL 12', 'NEW EVENT: CONTAINER ERROR', 'NEW PAINT: LAWN FLAMINGO']; r.records = ['SOUTHBANK FLYOVER DAMAGE', 'TOLLGATE STRAIGHT TIME', 'A', 'B', 'C']; f.g.save.d.events[ui_id(f.g)] = { best: 51043, stars: 1 } as never; const b = (ui as unknown as { hud: { before: { note(g: unknown): void } } }).hud.before; b.note(f.g); }
  await loadFonts(); w.__dev = { ...f, ui };
  f.tick(0.001); if (hud) ui.show('hud'); else { const s = name as ScreenId; const t = f.g as unknown as { playing: boolean; paused: boolean }; t.paused = s === 'pause'; t.playing = s === 'pause' || s === 'map'; if (val('mode')) (ui as unknown as { eventMode: string }).eventMode = val('mode')!; ui.show(s); const tab = val('tab') ?? val('page'); if (tab) root.querySelector<HTMLElement>(`.scr.open [data-id="${tab}"]`)?.click(); const car = val('car'); if (car) root.querySelector<HTMLElement>(`.scr.open [data-id="${car}"]`)?.click(); }
  if (has('focus')) root.classList.add('keys');
  let last = performance.now(), manual = false; const frame = (dt: number) => { f.tick(dt); ui.fixedUpdate?.(dt); ui.update?.(dt, dt, 1); };
  w.__step = (s: number) => { manual = true; for (let t = 0; t < s; t += 1 / 60) frame(1 / 60); }; w.__run = () => { manual = false; last = performance.now(); };
  const loop = (t: number) => { requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!manual) frame(dt); }; requestAnimationFrame(loop);
  setTimeout(() => { w.__ready = true; }, 250);
}
function sheet(): void {
  const d = document.createElement('div'); d.id = 'ui'; d.style.cssText = 'padding:12px;background:#0c0e12;overflow:auto;pointer-events:auto;font-size:11px'; document.documentElement.style.fontSize = '10px'; document.body.append(d);
  const L = logo('wide'); L.style.cssText = 'width:520px;display:block'; const S = logo('stack'); S.style.cssText = 'width:230px;position:absolute;right:20px;top:4px'; d.append(L, S);
  const row = (a: [string, SVGSVGElement][], px: number) => { const r = document.createElement('div'); r.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;color:#f5f6f8'; for (const [n, s] of a) { const c = document.createElement('div'); s.style.cssText = `width:${px}px;height:${px}px;display:block;margin:auto`; c.style.cssText = 'text-align:center'; c.append(s, n); r.append(c); } d.append(r); };
  row(powerIcons.map((n) => [n, powerIcon(n)]), 56); row(smallIcons.map((n) => [n, icon(n)]), 26);
}
void start();
