/**
 * The interface: DOM and small canvases over the WebGL view.
 *   createUi(g) -> IUi. The game calls show() for the big moments (hud, pause, results); everything inside menus is handled here.
 * Rules inside: read the game only through its interfaces, write to the page only when something changed, animate only transform and opacity.
 */
import './boot';
import './css/base.css';
import './css/hud.css';
import './css/finish.css';
import './css/crash.css';
import './css/menu.css';
import './css/photo.css';
import type { RunResult } from '../core/contracts';
import type { Game, Goal, IUi, ScreenId } from '../core/contracts';
import { forgetTimes, type Before } from './points';
import { FleetWatch, getIn, qty, stand, type CarCard } from './fleet';
import { after, crashAgain, crashNear, forgetNext, Mark, nextStep, station, type After, type Step } from './next';
import { tell } from './words';
import type { ModeId, V3 } from '../core/types';
import { anim, commas, el, nick, proper, sentence, title } from './dom';
import { icon } from './icons';
import { loadFonts } from './fonts';
import { applyPalette } from './palette';
import { layout, measure } from './layout';
import { at, box as stageBox, framed, onStage, setHold, stage } from './stage';
import { Nav } from './nav';
import { Coach } from './coach';
import { GUARD, Taps } from './taps';
import { Hud } from './hud/hud';
import { Touch } from './hud/touch';
import type { Room, RunGoal, Screen, Shell, UiSound } from './screens/common';
import { Menu, Pause, Title } from './screens/menu';
import { Events } from './screens/events';
import { Garage } from './screens/garage';
import { SettingsScreen } from './screens/settings';
import { Results } from './screens/results';
import { MapScreen } from './screens/map';
import { Sites } from './screens/sites';
import { Photo } from './screens/photo';
import { Club } from './screens/club';
import { newRules } from '../tasks/economy';
import { DRIVERS } from '../rivals/drivers';
import { DEFS } from '../vehicle/defs';
import { POWER } from '../powerups/defs';
import { WEAPONS } from '../weapons/defs';

{ const cars = Object.values(DEFS).map((c) => c.name).filter((n) => n === n.toUpperCase() && n !== 'PREMIUM' /* also an ordinary word */), who = Object.values(DRIVERS).map((d) => d.name); proper([...who, ...who.map((n) => n.split(' ')[0]).filter((n) => !/^(the|kid)$/i.test(n)), ...cars, ...Object.values(POWER).map((p) => p.name), ...WEAPONS.map((w) => w.name), 'Splinter Bay', 'Midnight Rush', 'Sundown Rush', 'God']); }
const SOUNDS: Record<UiSound, string> = { move: 'ui_move', tap: 'ui_tap', back: 'ui_back', buy: 'ui_buy', no: 'ui_no', star: 'ui_star', count: 'ui_count', go: 'ui_go', open: 'ui_open' };
/** Where "back" leads when the player did not come from somewhere special. */
const PARENT: Partial<Record<ScreenId, ScreenId>> = { menu: 'title', events: 'menu', garage: 'menu', settings: 'menu', map: 'menu', crashsites: 'menu', club: 'menu' };

/** What a power-up looks like to the one it is aimed at. */
const THREAT: Record<string, string> = { slammer: 'SHOCKWAVE', lovetrap: 'MAGNET', snowplow: 'SNOWPLOW', bigdeal: 'GIANT CAR', ballpain: 'WRECKING BALL', hotpotato: 'BOMB', moonboots: 'NO GRAVITY', pinball: 'PINBALL', spincycle: 'TORNADO', rushhour: 'RUSH HOUR', finale: 'FIREWORKS' };
/** Where the car stands on each screen: metres to the right for the starter coupe, and how high its middle is above the middle of the picture, as a part of the distance. */
const STAGE: Partial<Record<ScreenId, [number, number]>> = { title: [0.15, 0.003], menu: [-0.1, 0.1] }; // garage and results say which part of the screen is free instead (Screen.free), and the camera does the rest
/** Camera distance on those screens for the starter coupe. */ const BACK: Partial<Record<ScreenId, number>> = { title: 7.4, menu: 6.4 };

class Ui implements IUi, Shell {
  readonly id = 'ui';
  private cur: ScreenId = 'none'; private from: Partial<Record<ScreenId, ScreenId>> = {};
  private root = el('div'); private probe = el('div', 'probe'); private wipe = el('div', 'wipe'); private scrim = el('div', 'scrim'); private box = el('div', 'screens');
  private flying = false; private hud: Hud; private touch: Touch; private coach: Coach; private nav: Nav; private scr: Partial<Record<ScreenId, Screen>>;
  private last: { mode: ModeId; event?: string } = { mode: 'roam' }; private quitting = false; private lkey = ''; private isTouch: boolean | null = null; private dev = ''; private quietUntil = 0; private cost = 0; private tilting = false; private mapFromHud = false; private taps = new Taps(); private watch: FleetWatch; private won: CarCard[] = []; private goalsDone: RunGoal[] = [];
  private spot: V3 = { x: 0, y: 0, z: 0 };
  /** How often in a row RETRY was the big button at this crash site. */ private bills = { site: '', n: 0 };
  eventMode: ModeId = 'race'; eventPick = '';
  /** Milliseconds per frame, smoothed. Shown by the performance meter and read by tests. */
  get ms(): number { return this.cost; }

  constructor(readonly g: Game) {
    this.watch = new FleetWatch(g, {
      // quiet: one short line down where people talk
      moved: (c, text, have, need) => { if (this.cur === 'hud' && !this.hud.crashing) this.hud.lane.say(title(c.name), `${text}: ${qty(have, need)} of ${qty(need, need)}`, 'goal', 1900); },
      goal: (c, q, last) => { this.goalsDone.push({ car: c.name, text: q.text, scrap: q.scrap, last }); if (this.cur === 'hud' && this.hud.crashing) this.hud.crash.news(last ? 'ALL THREE GOALS' : `GOAL DONE${q.scrap ? '  +' + commas(q.scrap) : ''}`, title(c.name), q.text); else if (this.cur === 'hud') { this.hud.lane.say(last ? 'ALL THREE GOALS DONE' : `GOAL DONE${q.scrap ? '  +' + commas(q.scrap) : ''}`, `${title(c.name)}: ${q.text}`, 'good', 2800); try { g.audio.play('ui_star'); } catch { /* sound is optional */ } g.haptics.pulse(0.4, 40); } },
      // never while driving: the card is on the receipt of a crash, otherwise on the next results screen, whichever run that belongs to
      won: (c) => { if (this.cur === 'hud' && this.hud.crashing) { const R = this.ride(c.id); this.hud.crash.news(`New car. Drive it: ${R.where}`, title(c.name), c.talent?.line ?? 'It waits in the garage', R.go); } else this.won.push(c); },
    });
    this.root.id = 'ui'; this.hud = new Hud(g, (n) => this.sound(n)); this.touch = new Touch(g); this.coach = new Coach(g, this.hud, this.touch); this.hud.lesson = this.coach;
    this.scr = { title: new Title(this), menu: new Menu(this), pause: new Pause(this), events: new Events(this), garage: new Garage(this), settings: new SettingsScreen(this), results: new Results(this), map: new MapScreen(this, this.hud.seen), crashsites: new Sites(this), photo: new Photo(this), club: new Club(this) };
    for (const s of Object.values(this.scr)) this.box.append(s.root);
    this.root.append(this.probe, this.touch.root, this.hud.root, this.scrim, this.box, this.wipe);
    (stageBox() ?? document.body).append(this.root);
    this.nav = new Nav({ root: () => (this.cur === 'hud' ? this.hud.crash.nav : this.cur === 'none' ? null : this.scr[this.cur]?.root ?? null), back: () => { if (this.cur === 'hud') g.input.press('back'); else this.back(); }, sound: (n) => this.sound(n), pause: () => { if (g.paused) { this.sound('go'); g.setPaused(false); } }, tab: (d) => this.scr[this.cur]?.tab?.(d) }, this.root);
    applyPalette(this.root, g.settings.v.colour); setHold(g.settings.v.hold); g.settings.onChange((s) => { applyPalette(this.root, s.colour); setHold(s.hold); });
    void loadFonts().then(() => { this.hud.gauge.fontsReady(); this.hud.dash.fontsReady(); this.root.classList.add('fonts'); });
    const relay = () => { this.lkey = ''; }; window.addEventListener('resize', relay); window.addEventListener('orientationchange', () => { relay(); setTimeout(relay, 300); }); let lay = stage.turn; onStage(() => { relay(); if (stage.turn !== lay) { lay = stage.turn; this.touch.release(); } /* a finger that was down is somewhere else now. A page that only grows or shrinks takes nobody's hands off the wheel */ });
    this.guards();
    g.events.on('runStart', (e) => { this.mark.take(g); if (this.last.mode !== e.mode) this.last = { mode: e.mode }; if (this.cur !== 'hud') this.show('hud'); });
    this.hud.onMap = () => this.openMap(); this.hud.crash.onMenu = () => this.quit(); this.hud.crash.onNext = (event) => this.play('pileup', event); this.hud.crash.onThen = () => { if (!station(this.g.save.d)) return null; const C = this.g.modes.view.crash, s = nextStep(this.g, null, this.mark); return s.mode === 'pileup' ? null : { label: s.label, first: (this.g.save.d.stats.runs <= 1 || (this.g.modes.view.crash?.medal ?? 0) >= 2) /* silver: on along the line, RETRY is the small one. Unless the next medal was close: then once more first, and only once */ && !(C && crashNear(C) && !(this.bills.site === C.site?.id && this.bills.n)), go: () => this.go(s) }; };
    this.hud.crash.onAgain = (C) => { const B = this.bills, id = C.site?.id ?? ''; if (id !== B.site) { B.site = id; B.n = 0; } const yes = crashAgain(C, B.n); if (yes) B.n++; return yes; };
  }

  private guards(): void {
    const g = this.g, unlock = () => { try { g.audio?.unlock(); } catch { /* sound is optional */ } }; window.addEventListener('pointerdown', unlock, true); window.addEventListener('pointerup', unlock, true); window.addEventListener('keydown', unlock, true);
    for (const n of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'dblclick']) this.root.addEventListener(n, (e) => e.preventDefault());
    let m = { x: -1, y: -1 };   // a new screen slides in under a mouse that rests: that chooses nothing
    this.root.addEventListener('pointerover', (e) => { const p = at(e); if (e.pointerType !== 'mouse' || (p.x === m.x && p.y === m.y)) return; const n = (e.target as Element).closest?.<HTMLElement>('.nav'); if (n && !n.hasAttribute('disabled') && !n.classList.contains('card')) { this.root.classList.add('ring'); this.nav.focus(n, true, false); /* never scrolls: the row must not run away from the pointer */ } });
    window.addEventListener('pointerdown', (e) => { m = at(e); this.taps.press(e.timeStamp || performance.now(), m.x, m.y); }, true); window.addEventListener('pointermove', (e) => { m = at(e); }, true);
    this.root.addEventListener('click', (e) => { if (e.isTrusted && e.detail > 0 && this.cur !== 'hud' && !this.taps.counts) { e.stopPropagation(); e.preventDefault(); } }, true);   // detail 0 = a key
    this.root.addEventListener('keep', (e) => this.nav.focus(e.target as HTMLElement, false));
    window.addEventListener('keydown', (e) => { if (e.repeat) return; if (e.code === 'KeyM') { if (this.cur === 'hud') this.openMap(); else if (this.cur === 'map') this.back(); } else if (e.code === 'Tab' && this.cur === 'hud' && g.modes.view.race) { e.preventDefault(); this.hud.peek(); } else if (e.code === 'KeyG' && this.cur === 'hud') this.hud.confirm(); else if (e.code === 'Backspace' && this.cur === 'hud' && g.tasks.current) { e.preventDefault(); clearTimeout(this.leaving); this.leaving = window.setTimeout(() => { if (this.cur === 'hud') this.hud.leaveJob(); }, 600); } });
    window.addEventListener('keyup', (e) => { if (e.code === 'Backspace') clearTimeout(this.leaving); });
  }
  /** BACKSPACE is down. */ private leaving = 0;
  leaveJob(): void { this.hud.leaveJob(); this.g.setPaused(false); }
  private openMap(): void { const g = this.g; if (!g.playing) return; g.setPaused(true); this.mapFromHud = true; this.sound('tap'); this.show('map'); this.mapFromHud = true; }

  // ---------------------------------------------------------------- IUi
  get screen(): ScreenId { return this.cur; }
  show(s: ScreenId): void {
    if (this.quitting && s === 'results') return;
    const was = this.cur; if (s === 'results' && !this.g.modes.result) s = 'menu';
    if (was !== s) {
      const o = this.scr[was]; o?.root.classList.remove('open'); o?.leave?.();
      if (was === 'pause' || was === 'results') { if (s === 'settings' || s === 'map' || s === 'garage' || s === 'events' || s === 'crashsites' || s === 'club') this.from[s] = was; }
      else if (was !== 'settings' && was !== 'map' && was !== 'garage' && was !== 'photo' && was !== 'events' && was !== 'crashsites' && was !== 'club') delete this.from[s];
    }
    if (s === 'photo' && was !== s) this.from.photo = was; // the replay and the camera lead back to where they were opened, also to the crash bill
    if (this.g.camera.focus === this.spot) this.g.camera.focus = null;
    if (s === 'garage') this.fresh = was === 'results'; this.cur = s; const n = this.scr[s], playing = s === 'hud';
    this.root.dataset.screen = s; this.relayout();
    this.touch.setVisible(playing && layout.touch); this.hud.root.classList.toggle('on', playing);
    if (n) {
      if (s === 'results' || s === 'pause' || s === 'title') this.nav.forget(n.root);
      n.root.classList.add('open'); n.enter(); this.nav.enter(n.root);
      // see taps.ts: out of the driving view the first tap counts at once; at the end of a run thumbs are still hammering BOOST where RETRY appears
      if (was !== s) { const t = performance.now(); this.taps.opened(t, was !== 'none' && !(was === 'hud' && s !== 'results')); if (s === 'results') this.nav.blockUntil = t + GUARD; }
    }
    this.clearing(); if (playing) { this.nav.cur?.classList.remove('foc'); }
    if (was !== s && s !== 'none' && was !== 'none' && s !== 'pause' && !(was === 'pause' && s === 'hud')) this.curtain(playing);
  }
  callout(text: string, sub?: string, tone?: 'good' | 'bad' | 'hot' | 'cool' | 'gold'): void { this.hud.callout(text, sub, tone); }
  /** What was after you has lost you: a small line where the warning stood. */ relief(text: string): void { if (this.cur === 'hud') this.hud.alarm.relief(text); }
  tag(text: string, pos?: V3): void { if (this.cur === 'hud') this.hud.tag(text, pos); }
  /** Other systems (wrong way, power-up warnings) outrank the lessons; a lesson that was cut off comes back later. */
  hint(text: string | null, key?: string): void { if (text && this.isTouch && /PRESS LIGHTS TO (CRASH|RACE|CHALLENGE)/.test(text)) return; /* on a phone the plate itself says what it starts */ if (text) { this.coach.hold(true); if ((this.g.weapons as { warning?: string } | undefined)?.warning === text) { this.hud.hint(null); return; } /* a rocket has a place of its own, between the thumbs (hud/alarm.ts) */ const w = this.threat(text); if (w) this.hud.hint(w, key, true); else this.hud.hint(...this.plain(text, key)); } else if (this.coach.held) { this.coach.hold(false); this.hud.hint(null); } }
  /** "TURN SHARPLY!" alone says neither what is coming nor from whom: "NANA: TORNADO. TURN SHARPLY". */
  private threat(text: string): string | null {
    const g = this.g, P = g.powerups as unknown as { threat?(v: unknown): { id: string; from: number } | null; defs: Record<string, { name: string; warn?: string }> }, t = P.threat?.(g.vehicles.player); if (!t || P.defs[t.id]?.warn !== text) return null;
    const who = g.rivals.list.find((r) => r.id === t.from)?.name; return `${who ? nick(who) + ': ' : ''}${sentence(THREAT[t.id] ?? P.defs[t.id].name)}. ${sentence(text.replace(/[!.]+$/, ''))}`;
  }
  /** "X: PRESS LIGHTS TO CRASH HERE": show the key that does it. */
  private plain(text: string, key?: string): [string, string | undefined] {
    const m = /^(.*?):? *PRESS LIGHTS TO (CRASH|RACE|CHALLENGE)/.exec(text); if (!m) { const D = this.g.input.device, b = !key && D !== 'touch' && /^HOLD BRAKE\b:? *(.*)/.exec(text); return b ? ['HOLD: ' + b[1], D === 'gamepad' ? 'LT' : 'S'] : [text, key]; } /* the cap says which button */ const d = this.g.input.device, w = m[2] === 'CHALLENGE' ? 'DUEL' : m[2]; return [`${title(w)}: ${title(m[1])}`, d === 'gamepad' ? 'L3' : 'ENTER'];
  }
  private curtain(big: boolean): void {
    anim(this.wipe, [{ opacity: big ? 1 : 0.55 }, { opacity: 0 }], big ? 320 : 180, 'ease-out');   // into the drive from black, between menus only a dip
  }

  // ---------------------------------------------------------------- Shell
  cameFrom(s: ScreenId): ScreenId | undefined { return this.from[s]; }
  back(): void {
    const c = this.cur, g = this.g;
    if (c === 'pause') { this.sound('back'); g.setPaused(false); return; }
    if (c === 'title' || c === 'hud' || c === 'none') return;
    if (c === 'results') { this.quit(); return; }
    if (c === 'map' && this.mapFromHud) { this.mapFromHud = false; this.sound('back'); g.setPaused(false); return; }
    this.sound('back'); this.show(this.from[c] ?? (g.paused ? 'pause' : PARENT[c] ?? 'menu'));
  }
  play(mode: ModeId, event?: string): void { if (event === 'roam' && station(this.g.save.d) === 5) tell(this.g, 'city'); /* the last station, whichever button leads there */ if (this.g.settings.v.steering === 'tilt' && this.g.input.device === 'touch') void this.askTilt(); this.last = { mode, event }; this.sound('go'); this.g.haptics.pulse(0.5, 30); this.g.startRun(mode, event); }
  /** The results screen has shown what was won: only then it is forgotten. */ private told = false;
  /** What this run brought: goals that were finished, vehicles that were won. Looks once more, because the last thing often happens at the finish. */
  harvest(): { goals: RunGoal[]; won: CarCard[] } { this.watch.look(); this.told = true; return { goals: this.goalsDone, won: this.won }; }
  showCar(id: string): void { (this.scr.garage as Garage).show = id; this.sound('tap'); this.show('garage'); }
  /** How things stood when the run began. */ private mark = new Mark();
  step(): Step { return nextStep(this.g, null, this.mark); }
  after(): After { return after(this.g, this.g.modes.result!, this.mark); }
  /** Out of free roam: back into it, with its points, in the new car. Otherwise on in what comes next anyway. */
  ride(id: string): { where: string; go(): void } {
    const g = this.g, m = g.modes as unknown as { roamWaiting?: boolean; born?: boolean }, r = this.cur === 'results' ? g.modes.result : null; if (m.roamWaiting && (m.born || r?.left)) return { where: 'Free Roam', go: () => { getIn(g, id); this.last = { mode: 'roam', event: 'roam' }; this.sound('go'); g.modes.driveOn?.(); } };
    const s = r ? this.after().big : this.step(); return { where: s.kind === 'retry' ? 'Same again' : s.label, go: () => { if (!r) this.quit(); this.go(s, id); } };
  }
  setting(id: string): void { const from = this.cur; this.sound('tap'); this.show('settings'); if (from === 'title') this.from.settings = 'title'; const e = (this.scr.settings as SettingsScreen).row(id); if (e) this.nav.focus(e, false, false); }
  shop(tab: string): void { (this.scr.garage as Garage).page = tab; this.sound('tap'); this.show('garage'); }
  go(s: Step, car = ''): void {
    const g = this.g; if (car) getIn(g, car); if (s.kind === 'line' && s.event === 'roam') tell(g, 'city'); if (s.goal) g.modes.setGoal?.(null);
    // free roam that is waiting goes on where it was; a goal is set once the car is on the road
    const back = s.event === 'roam' && (g.modes as { roamWaiting?: boolean }).roamWaiting; if (back) { this.last = { mode: 'roam', event: 'roam' }; this.sound('go'); g.modes.driveOn?.(); } else this.play(s.mode, s.event); if (s.goal) g.modes.setGoal?.(s.goal);
  }
  fresh = false;
  get swapping(): boolean { const g = this.g, v = g.modes.view; return g.playing && g.paused && v.mode === 'roam' && v.timeLeft === null && !v.race && !v.crash; }
  forget(): void { forgetTimes(); forgetNext(this.g.save.d); this.hud.seen.forget(); }
  get before(): Before { return this.hud.before; }
  get canDrive(): boolean { const g = this.g, v = g.modes.view, p = v.crash?.phase; return !g.playing || (!v.race && ((v.mode === 'roam' && v.timeLeft === null) || p === 'cruise' || p === 'arrive')); }
  drive(to: Goal): void {
    const g = this.g, m = g.modes; if (!this.canDrive) return;
    to = { ...to, picked: true }; if (g.playing) { m.setGoal?.(to); this.sound('go'); this.g.haptics.pulse(0.4, 25); this.mapFromHud = false; this.from = {}; if (g.paused) g.setPaused(false); else this.show('hud'); return; }
    if (to.kind === 'site') { m.setGoal?.(to); this.play('pileup', 'crash'); } else { this.play('roam', 'roam'); m.setGoal?.(to); }
  }
  /** The same event again. Free roam can turn into another event half way, so the mode's own note wins over what was picked in the menu. */
  retry(): void { const m = this.g.modes.view.mode, now = (this.g.modes as { event?: { id: string } }).event?.id; this.play(m, now ?? (this.last.mode === m ? this.last.event : undefined)); }
  quit(): void {
    const g = this.g as Game & { toMenu?: () => void }, m = g.modes as unknown as { leaveRoam?(): RunResult | null }, v = g.modes.view;
    // out of a free roam that brought something: first the sum of it, with a way back in
    if (g.playing && m.leaveRoam && v.mode === 'roam' && v.timeLeft === null && !v.race && !v.crash) { const r = m.leaveRoam(); this.watch.look(); if (r) { this.from = {}; this.mapFromHud = false; (g as { paused: boolean }).paused = false; g.endRun(); return; } }
    this.quitting = true; g.endRun(); this.quitting = false; this.from = {}; this.mapFromHud = false;
    if (g.toMenu) g.toMenu(); else { g.camera.mode = 'menu'; this.show('menu'); }
  }
  sound(n: UiSound): void { const t = performance.now(); if (n === 'move' && t < this.quietUntil) return; this.quietUntil = t + 40; try { this.g.audio.play(SOUNDS[n], { vol: n === 'move' || n === 'count' ? 0.5 : 0.8 }); } catch { /* sound is optional */ } }
  note(a: string, b = '', tone: 'good' | 'bad' | 'info' = 'info'): void {
    const n = el('div', 'note t-' + tone, el('b', '', a), b ? el('span', '', b) : null); this.root.querySelectorAll('.note').forEach((x) => x.remove()); this.root.append(n);
    const m = anim(n, [{ transform: 'translate(-50%,30%)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1, offset: 0.08 }, { transform: 'translate(-50%,0)', opacity: 1, offset: 0.92 }, { transform: 'translate(-50%,0)', opacity: 0 }], 2100, 'ease-out', 'both'); if (m) m.onfinish = () => n.remove(); else setTimeout(() => n.remove(), 2000);
  }
  refocus(): void { const r = this.scr[this.cur]?.root; if (r) { this.nav.forget(r); this.nav.enter(r); } }
  async askTilt(): Promise<boolean> { const ok = await this.touch.tilt.ask(); if (!ok) this.noTilt(); this.tilting = ok; return ok; }
  /** The motion sensor was refused (always inside the page of an app) or there is none: the thumb steers, and somebody says so. */
  private noTilt(): void { this.tilting = false; if (this.g.settings.v.steering === 'tilt') this.g.settings.set({ steering: 'thumb' }); (this.scr.settings as SettingsScreen).sync(); this.sound('no'); this.note(framed ? 'No tilting on this page' : this.touch.tilt.state === 'denied' ? 'Tilting was not allowed' : 'No tilt sensor here', framed ? 'The sensor is off here. Your thumb steers.' : 'No problem, your thumb steers.', 'info'); }
  calibrateTilt(): void { this.touch.tilt.calibrate(); }
  tiltState(): string { return this.touch.tilt.state; }

  // ---------------------------------------------------------------- frame
  private relayout(): void {
    const d = this.g.input.device, touch = d === 'touch'; if (d !== this.dev) { this.dev = d; this.root.classList.remove('dev-touch', 'dev-keyboard', 'dev-gamepad'); this.root.classList.add('dev-' + d); this.hud.setDevice(d); this.lkey = ''; }
    const key = this.touch.key; if (key === this.lkey && this.isTouch === touch) return;
    this.lkey = key; this.isTouch = touch; const L = measure(this.probe, touch, this.g.settings.v.leftHanded);  this.root.classList.toggle('lefty', L.lefty);
    this.touch.layout(L); this.hud.layout(L); this.touch.setVisible(this.cur === 'hud' && touch); if (this.scr[this.cur]?.root.classList.contains('open')) this.scr[this.cur]!.size?.();
    if (this.g.settings.v.steering !== 'tilt' && this.tilting) { this.touch.tilt.stop(); this.tilting = false; }
  }
  fixedUpdate(): void {
    // the camera key belongs to nobody else
    if (this.cur === 'hud' && this.g.input.pressed('camera')) { const c = this.g.camera; c.mode = c.mode === 'chase' ? 'far' : c.mode === 'far' ? 'hood' : 'chase'; }
  }
  /** Receipt buttons that arrow keys may use while the game goes on. */ private over: HTMLElement | null = null; private coachPhase: string | undefined; private pad15 = false;
  /** Right on the pad's cross: the whole course for a moment. */
  private padMap(): void { if (this.g.input.device !== 'gamepad') return; const p = navigator.getGamepads?.().find((q) => q && q.connected && q.mapping === 'standard'), b = !!p?.buttons[15]?.pressed; if (b && !this.pad15) { if (this.g.modes.view.race) this.hud.peek(); else this.hud.confirm(); } this.pad15 = b; }
  /** Menus frame the car: x metres right, y metres down on the screen, by moving the point the camera looks at. Garage and results tell the camera where there is room for it. */
  private frame(dt: number): void {
    const S = STAGE[this.cur], c = this.g.camera; if ((this.roomT -= dt) <= 0) this.clearing(); if (!S) return; const p = this.g.vehicles.player.pos, m = this.g.gfx.camera.matrixWorld.elements, { back: B, mid } = stand(this.g), k = Math.min(1, this.g.gfx.camera.aspect / 2.1) * B, D = (c.look.dist = BACK[this.cur]! * B);   // a bus needs more room than a hatchback
    this.spot.x = p.x - m[0] * S[0] * k; this.spot.y = p.y + mid - 0.62 - S[1] * D; this.spot.z = p.z - m[2] * S[0] * k; c.focus = this.spot;
  }
  private roomT = 0;
  /** Looks where the page leaves room for the car: when a screen opens, and four times a second, because lines come and go and phones are turned. */
  private clearing(): void { this.roomT = 0.25; const f = this.scr[this.cur]?.free?.(), W = stage.w, H = stage.h; (this.g.camera as Game['camera'] & { room: Room | null }).room = f && f[2] - f[0] > W * 0.15 && f[3] - f[1] > H * 0.15 ? [f[0] / W, f[1] / H, f[2] / W, f[3] / H] : null; }
  update(_dt: number, realDt: number, alpha = 1): void { { const fly = this.cur === 'hud' && this.g.modes?.view?.phase === 'intro'; if (fly !== this.flying) { this.flying = fly; this.touch.root.classList.toggle('fly', fly); } }
    const t0 = performance.now(); this.relayout(); if (this.tilting) { this.touch.tilt.check(); if (this.touch.tilt.state === 'missing') this.noTilt(); } /* allowed, but nothing comes */
    if (this.cur === 'hud') {
      this.touch.setVisible(layout.touch && !this.hud.handsOff); this.touch.update(realDt); this.hud.calm(this.touch.calm); this.hud.update(realDt, alpha); if (this.g.playing) this.watch.update(realDt); const ph = this.g.modes.view.crash?.phase; if (this.g.playing && !this.hud.handsOff && ph !== 'arrive') { if (ph === 'crash' && this.coachPhase !== ph) this.coach.quiet(); this.coach.update(realDt); } else this.coach.quiet(); this.coachPhase = ph;
      const n = this.hud.crash.nav; if (n !== this.over) { this.over = n; if (n) { this.nav.forget(n); this.nav.enter(n); this.nav.blockUntil = performance.now() + GUARD; } else this.nav.cur?.classList.remove('foc'); } if (n) this.nav.poll(t0 / 1000); this.padMap();
    }
    else { this.frame(realDt); this.nav.poll(t0 / 1000); this.scr[this.cur]?.update?.(realDt); }
    this.cost += (performance.now() - t0 - this.cost) * 0.05; this.hud.cost = this.cost * 1000;
  }
  reset(): void { this.touch.fresh(); this.hud.reset(); this.coach.reset(); this.goalsDone = this.told ? [] : this.goalsDone.filter((q) => q.last); if (this.told) this.won = []; this.told = false; }
}
export const createUi = (g: Game): IUi => new Ui(g);
export type { Ui };
