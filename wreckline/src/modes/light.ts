/**
 * LIGHT: who decides what time it is.
 *  - An event brings its own hour and weather and holds them: the clock only creeps, so a golden hour stays golden to the finish.
 *  - A duel that starts where the cars are keeps the light they are in.
 *  - A crash site has its own light too, also when it is reached through the open city: it changes with the cut to the guide.
 *  - Free roam has its own clock, stopped while something else is played. The player chooses it (Settings.roamLight): always day, sunset
 *    or night, or a cycle in which daylight and darkness take turns, about eight minutes each.
 */
import type { Game, ISky } from '../core/contracts';
import type { Settings } from '../core/types';
import type { EventDef, Weather } from './events';

type Choice = Settings['roamLight'];
/** Hour to start at, game hours per real minute. The first cycle begins at night and sees the sun come up after a few minutes. */
export const ROAM_LIGHT: Record<Choice, { hour: number; pace: number }> = { cycle: { hour: 1.5, pace: 1.5 }, day: { hour: 10.5, pace: 0.05 }, sunset: { hour: 18, pace: 0 }, night: { hour: 0.2, pace: 0.05 } };
/** Events: a tenth of an hour per minute. */
const HOLD = 0.1;

export class Light {
  private left: { hour: number; weather: Weather } | null = null; private choice: Choice | null = null;
  constructor(private g: Game, private roaming: () => boolean) {
    g.settings.onChange?.((s) => { if (s.roamLight === this.choice || !this.roaming()) return; this.roam(this.g.sky.w.hour); if (g.gfx?.post) g.gfx.post.fade = 0.9; }); // chosen in the pause menu: at once
  }
  private pace(k: number): void { const s = this.g.sky as ISky & { dayRate?: number }; s.clockSpeed = k; s.dayRate = 1; }
  set(hour: number, weather: Weather): void { this.g.sky.setHour(hour); this.g.sky.setWeather(weather, 0); this.pace(HOLD); }
  event(e: EventDef): void { if (e.here) this.pace(HOLD); else this.set(e.hour, e.weather); }
  /** Free roam goes on. A new cycle carries on from the hour it is given. */
  roam(from?: number): void {
    const c = this.g.settings.v.roamLight ?? 'cycle', L = ROAM_LIGHT[c]; this.choice = c;
    this.g.sky.setHour(c === 'cycle' ? from ?? this.left?.hour ?? L.hour : L.hour); if (from === undefined) this.g.sky.setWeather(this.left?.weather ?? 'clear', 0); this.pace(L.pace);
  }
  /** Free roam is left for something else. */
  leave(): void { this.left = { hour: this.g.sky.w.hour, weather: this.g.sky.preset as Weather }; }
  /** Menus always show the home look: midnight, dry sky, clock stopped. */
  home(): void { this.set(0.2, 'clear'); this.pace(0); }
}
