/**
 * LIGHT: who decides what time it is.
 *  - An event brings its own hour and weather and holds them: the clock only creeps, so a golden hour stays golden to the finish.
 *  - Sunset is the moment itself, wherever it is chosen: a low orange sun, a sky from gold to deep blue, long shadows, lamps already on. An event that is said to be at sunset, whatever its clock says between half
 *    past four and seven, is put into that half hour and stays in it.
 *  - A duel that starts where the cars are keeps the light they are in.
 *  - A crash site has its own light too, also when it is reached through the open city: it changes with the cut to the guide.
 *  - Free roam has its own clock, stopped while something else is played. The player chooses it (Settings.roamLight): always day, sunset
 *    or night, or a cycle in which daylight and darkness take turns, about eight minutes each. The cycle opens in the late afternoon, so everybody
 *    meets the sun, sees it set and drives into the night. Who then banks a chain in the dark is told once where to find the switch.
 */
import type { Game, ISky } from '../core/contracts';
import type { Settings } from '../core/types';
import { lightAt, type EventDef, type Weather } from './events';

type Choice = Settings['roamLight'];
/** Hour to start at, game hours per real minute. The first cycle begins about two minutes before the sky turns red. */
export const ROAM_LIGHT: Record<Choice, { hour: number; pace: number }> = { cycle: { hour: 16, pace: 1.5 }, day: { hour: 10.5, pace: 0.05 }, sunset: { hour: 18.62, pace: 0 }, night: { hour: 0.2, pace: 0.05 } };
/** Events: a tenth of an hour per minute. */
const HOLD = 0.1, /** The golden half hour, and how slowly it passes while somebody races in it. */ GOLD = [18.34, 18.68] as const, GLOW = 0.03;
/** What time an event really starts at: its own, unless that is a sunset. */
export const eventHour = (h: number): number => (lightAt(h) === 'sunset' ? GOLD[0] + ((GOLD[1] - GOLD[0]) * (h - 16.5)) / 2.5 : h);
/** Where the save remembers that the switch has been pointed out. */
const TOLD = 'lighthint';

export class Light {
  private left: { hour: number; weather: Weather } | null = null; private choice: Choice | null = null; /** Free roam is running. */ private out = false;
  constructor(private g: Game, private roaming: () => boolean) {
    g.settings.onChange?.((s) => { if (s.roamLight === this.choice || !this.roaming()) return; this.roam(this.g.sky.w.hour); if (g.gfx?.post) g.gfx.post.fade = 0.9; }); // chosen in the pause menu: at once
    g.events.on('chainBank', () => this.tell());
  }
  private pace(k: number): void { const s = this.g.sky as ISky & { dayRate?: number }; s.clockSpeed = k; s.dayRate = 1; }
  set(hour: number, weather: Weather): void { this.g.sky.setHour(hour); this.g.sky.setWeather(weather, 0); this.hold(); }
  /** The clock nearly stands still, most of all while the sun touches the roofs. */ private hold(): void { const h = this.g.sky.w.hour; this.pace(h > 18.2 && h < 19 ? GLOW : HOLD); }
  event(e: EventDef): void { if (e.here) this.hold(); else this.set(eventHour(e.hour), e.weather); }
  /** Free roam goes on. A new cycle carries on from the hour it is given. */
  roam(from?: number): void {
    const c = this.g.settings.v.roamLight ?? 'cycle', L = ROAM_LIGHT[c]; this.choice = c; this.out = true;
    this.g.sky.setHour(c === 'cycle' ? from ?? this.left?.hour ?? L.hour : L.hour); if (from === undefined) this.g.sky.setWeather(this.left?.weather ?? 'clear', 0); this.pace(L.pace);
  }
  /** Once per save, in the first night of somebody who never touched the setting, at a moment with nothing else going on. */
  private tell(): void {
    const g = this.g, d = g.save?.d; if (!this.out || this.choice !== 'cycle' || !this.roaming() || g.sky.night < 0.85 || !d || d.tally?.[TOLD]) return;
    (d.tally ??= {})[TOLD] = 1; g.save.touch(); g.events.emit('toast', { text: 'LIKE IT BRIGHTER?', sub: 'PAUSE, THEN TIME OF DAY', tone: 'info' });
  }
  /** Free roam is left for something else. */
  leave(): void { this.out = false; this.left = { hour: this.g.sky.w.hour, weather: this.g.sky.preset as Weather }; }
  /** Menus always show the home look: midnight, dry sky, clock stopped. */
  home(): void { this.set(18.5, 'clear'); this.pace(0); }
}
