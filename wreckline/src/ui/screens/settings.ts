/** Every setting, applied live. Four short pages so nothing scrolls far on a phone. */
import type { Settings as S } from '../../core/types';
import { SETTING_RANGE } from '../../core/settings';
import { guard, type LightMode } from '../../core/guard';
import { btn, el } from '../dom';
import { icon } from '../icons';
import { raceLook, setRaceLook } from '../look';
import { licenceRows } from './licences';
import { paintNumbers } from '../../tasks/economy';
import { choice, header, holdRow, roamLight, slider, toggle, type Control, type Screen, type Shell } from './common';

const turnedOnly = (e: HTMLElement): HTMLElement => { e.classList.add('only-turned'); return e; };
const pct = (v: number) => (v <= 0.001 ? 'Off' : Math.round(v * 100) + '%');
const PAGES = [['controls', 'CONTROLS', 'wheel'], ['comfort', 'COMFORT', 'eye'], ['sound', 'SOUND', 'sound'], ['screen', 'SCREEN', 'mph'], ['data', 'YOUR DATA', 'lock'], ['licences', 'LICENCES', 'check']] as const;
type Page = (typeof PAGES)[number][0];

export class SettingsScreen implements Screen {
  readonly root = el('section', 'scr s-settings'); private pages: Record<Page, HTMLElement>; private ctl: Control[] = []; private side = el('nav', 'side'); private at: Page = 'controls'; private onlyTilt: HTMLElement[] = []; private onlyThumb: HTMLElement[] = []; private tiltNote = el('small');
  constructor(private sh: Shell) {
    const g = sh.g, s = () => g.settings.v, set = (p: Partial<S>) => { g.settings.set(p); this.vis(); }, keep = <T extends Control>(c: T): HTMLElement => { this.ctl.push(c); return c.root; };
    const num = (k: 'tiltSense' | 'steerSense' | 'shake' | 'music' | 'sfx' | 'glow' | 'night', label: string, sub: string, done?: () => void) => { const r = SETTING_RANGE[k] ?? [0, 1]; return keep(slider(sh, label, sub, () => s()[k], (v) => set({ [k]: v }), r[0], r[1], k === 'glow' || k === 'night' ? (v) => (v < 0.03 ? 'Low' : Math.round(v * 200) + '%') : pct, done)); };
    const flag = (k: 'steerHelp' | 'autoDrive' | 'leftHanded' | 'slowmo' | 'flashes' | 'motionBlur' | 'haptics' | 'fps' | 'rivalsShoot', label: string, sub: string) => { const e = keep(toggle(sh, label, sub, () => s()[k], (v) => set({ [k]: v }))); e.dataset.k = k; return e; };
    const cal = btn({ cls: 'row nav row-bt', act: () => { sh.calibrateTilt(); sh.sound('tap'); sh.note('STRAIGHT AHEAD SET', 'THE WAY YOU HOLD IT NOW', 'good'); } }, el('div', 'row-l', el('span', '', 'Set straight ahead'), this.tiltNote), icon('tilt')), ts = num('tiltSense', 'Tilt sensitivity', 'How far you have to tip the phone.'), ss = num('steerSense', 'Thumb sensitivity', 'How far your thumb has to travel.');
    this.onlyTilt = [ts, cal]; this.onlyThumb = [ss];
    const page = (...k: HTMLElement[]) => el('div', 'page', ...k);
    // erasing takes a press of a second and a half, far away from the harmless button: nothing can happen by tapping twice
    const wipe = holdRow('Erase progress', 'Cars, stars, scrap and records. Settings stay.', 'HOLD TO ERASE', 1500, () => sh.sound('no'), () => {
      g.save.reset(); g.save.d.paint = {}; sh.forget(); g.vehicles.setPlayerCar(g.save.d.car, paintNumbers(g.save.d, g.save.d.car)); (g as unknown as { paint?: () => void }).paint?.(); g.save.touch(); sh.sound('buy'); sh.note('PROGRESS ERASED', 'CLEAN SLATE, SAME CITY', 'info');
    });
    this.pages = {
      controls: page(keep(choice(sh, 'Steering', 'On a touch screen.', [['thumb', 'THUMB'], ['tilt', 'TILT'], ['buttons', 'ARROWS']], () => s().steering, (v) => { if (v === 'tilt') void sh.askTilt().then((ok) => { set({ steering: ok ? 'tilt' : 'thumb' }); this.sync(); }); else set({ steering: v }); })),
        ss, ts, cal, flag('steerHelp', 'Steering help', 'Races only. While you steer into a corner, the car follows the street. Let go and it runs straight.'), flag('autoDrive', 'Automatic driving', 'The car gives gas, brakes and takes corners. Off = you do it all.'), keep(choice(sh, 'Corner map', 'Turns with the car, or north stays up.', [['turns', 'TURNS'], ['north', 'NORTH UP']], () => s().cornerMap, (v) => set({ cornerMap: v }))), flag('rivalsShoot', 'Rivals use rockets', 'In races. Off = only you have them.'), flag('leftHanded', 'Left-handed', 'Swaps the two sides of the screen.'), flag('haptics', 'Vibration', 'Feel hits in your hands.')),
      comfort: page(num('shake', 'Camera shake', 'Zero keeps the view steady.', () => g.camera.addShake(0.5)), flag('slowmo', 'Slow motion', 'On big hits and wrecks.'), flag('flashes', 'Flashes', 'Contrast pops on the biggest hits.'), flag('motionBlur', 'Speed blur', 'The street blurs at speed. Off keeps everything sharp.'),
        keep(choice(sh, 'Colours', 'Every cue also has its own shape.', [['normal', 'NORMAL'], ['redgreen', 'RED-GREEN'], ['blueyellow', 'BLUE-YELLOW'], ['highcontrast', 'CONTRAST']], () => s().colour, (v) => set({ colour: v }))), this.legend()),
      sound: page(num('music', 'Music', ''), num('sfx', 'Engines and crashes', '', () => g.audio.play('smash_glass'))),
      screen: page(turnedOnly(keep(choice(sh, 'Phone held sideways', 'Where the top of the phone points.', [['left', 'TO THE LEFT'], ['right', 'TO THE RIGHT']], () => s().hold, (v) => set({ hold: v })))), num('night', 'Night brightness', 'Headlights, road and land after dark.'), num('glow', 'Glow', 'Lamps and neon. Less glow, clearer road.'), keep(roamLight(sh, 'Free roam light', 'Cycle: day and night take turns. Events bring their own.')), keep(choice(sh, 'Route help', 'Arrows on the road that suggest a way.', [['auto', 'FIRST RACES'], ['on', 'ALWAYS'], ['off', 'NEVER']], () => s().routeHelp, (v) => set({ routeHelp: v }))), keep(choice(sh, 'Picture quality', 'Auto follows your phone.', [['auto', 'AUTO'], ['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH'], ...((sh.g.gfx as { desk?: boolean }).desk ? [['ultra', 'ULTRA'] as ['ultra', string]] : [])], () => s().quality, (v) => set({ quality: v }))), keep(choice<LightMode>(sh, 'Light mode', 'Less memory: smaller pictures. Works from the next start.', [['auto', 'AUTO'], ['on', 'ON'], ['off', 'OFF']], () => guard.mode, (v) => guard.setMode(v))), keep(choice(sh, 'Speed in', '', [['kmh', 'KM/H'], ['mph', 'MPH']], () => s().units, (v) => set({ units: v }))), keep(choice(sh, 'Race display', 'Simple shows only what helps to win.', [['simple', 'SIMPLE'], ['full', 'FULL']], () => (raceLook.full ? 'full' : 'simple'), (v) => setRaceLook(v === 'full'))), flag('fps', 'Performance meter', 'Frames per second and draw counts.')),
      data: page(btn({ cls: 'row nav row-bt', act: () => { g.save.d.tutorial = 0; if (g.save.d.words) g.save.d.words = g.save.d.words.filter((w) => w === 'city' || w === 'ladder2' /* the end of the first session and the moved ladder are no hints */); g.save.touch(); sh.sound('tap'); sh.note('HINTS ARE BACK', 'FROM THE NEXT RUN', 'good'); } }, el('div', 'row-l', el('span', '', 'Show the hints again'), el('small', '', 'The short tips from your first run.')), icon('hand')),
        el('p', 'fine', 'Everything stays on this device. No account, no ads, no tracking.'), wipe),
      licences: page(...licenceRows(sh)),
    };
    for (const [id, t, ic] of PAGES) { const b = btn({ cls: 'side-b nav' + (id === 'controls' ? ' first' : ''), icon: icon(ic), label: t, act: () => { sh.sound('tap'); this.go(id); } }); b.dataset.id = id; this.side.append(b); }
    this.root.append(header(sh, 'SETTINGS'), this.side, el('div', 'pagew pl', ...Object.values(this.pages))); this.go('controls');
  }
  private legend(): HTMLElement { const k = (c: string, i: string, t: string) => { const e = el('span', '', icon(i), t); e.style.color = `rgb(var(--${c}))`; return e; }; return el('div', 'legend', k('boost', 'flame', 'TURBO'), k('mayhem', 'diamond', 'CHARGES'), k('bank', 'bank', 'BANK'), k('heat', 'clock', 'HURRY'), k('bad', 'burst', 'DANGER')); }
  private go(p: Page): void { this.at = p; for (const k of Object.keys(this.pages) as Page[]) this.pages[k].classList.toggle('on', k === p); for (const b of this.side.children as unknown as HTMLElement[]) { b.classList.toggle('on', b.dataset.id === p); b.classList.toggle('first', b.dataset.id === p); /* LB and RB: the frame goes with the page */ } this.pages[p].parentElement?.scrollTo?.(0, 0); this.vis(); }
  tab(d: -1 | 1): void { const i = PAGES.findIndex((p) => p[0] === this.at); this.go(PAGES[(i + d + PAGES.length) % PAGES.length][0]); this.sh.sound('move'); this.sh.refocus(); }
  private vis(): void { const m = this.sh.g.settings.v.steering; for (const e of this.onlyTilt) e.classList.toggle('off', m !== 'tilt'); for (const e of this.onlyThumb) e.classList.toggle('off', m !== 'thumb'); this.tiltNote.textContent = { on: 'Hold the phone the way you like, then tap.', waiting: 'Waiting for the sensor.', denied: 'Motion access was refused in this browser.', missing: 'No tilt sensor found.' }[this.sh.tiltState()] ?? 'Hold the phone the way you like, then tap.'; }
  sync(): void { for (const c of this.ctl) c.sync(); this.vis(); }
  /** Turns to the page with this switch and shows it: in the middle, and it blinks. */
  row(k: string): HTMLElement | null { const e = this.root.querySelector<HTMLElement>(`[data-k="${k}"]`), p = e && PAGES.find(([id]) => this.pages[id].contains(e)); if (!e || !p) return null; this.go(p[0]); e.scrollIntoView({ block: 'center' }); e.classList.remove('here'); void e.offsetWidth; e.classList.add('here'); return e; }
  /** Always on CONTROLS, never by accident on the page that erases the save. */
  enter(): void { this.root.querySelector('.here')?.classList.remove('here'); this.go('controls'); this.sync(); }
}
