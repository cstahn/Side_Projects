/** Player preferences. Every change is applied at once and written a moment later. */
import type { ISettings } from './contracts';
import type { Settings } from './types';
import { browserStore, LazyWriter, type Store } from './save';

export const SETTINGS_KEY = 'wreckline.settings';
export interface Env { language?: string; reducedMotion?: boolean }

/** Countries whose road signs are in miles. */
const MILES = new Set(['US', 'GB', 'LR', 'MM', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'GG', 'JE', 'IM', 'KY', 'VG', 'BS', 'BZ', 'AG', 'DM', 'GD', 'KN', 'LC', 'VC', 'FK', 'SH', 'WS', 'PW', 'FM', 'MH']);
export function unitsFor(language?: string): Settings['units'] {
  let region = '';
  try { region = (language && new Intl.Locale(language).maximize().region) || ''; } catch { region = /[-_]([A-Za-z]{2})\b/.exec(language ?? '')?.[1]?.toUpperCase() ?? ''; }
  return MILES.has(region) ? 'mph' : 'kmh';
}
const browserEnv = (): Env => {
  const e: Env = {};
  try { e.language = navigator.language; } catch { /* not a browser */ }
  try { e.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* not a browser */ }
  return e;
};
/** Sensible for a first-time phone player. Someone who asked their phone for less motion gets a calmer game. */
export const defaultSettings = (env: Env = browserEnv()): Settings => ({
  steering: 'thumb', tiltSense: 1, steerSense: 1,          // senses are multipliers, 1 = normal
  autoDrive: false, leftHanded: false, steerHelp: true, cornerMap: 'turns', rivalsShoot: true, // an old save says autoGas: true; that key is unknown now, so everybody starts with the pedal under the thumb
  glow: 0.5, routeHelp: 'auto', roamLight: 'cycle',
  shake: env.reducedMotion ? 0.3 : 1, slowmo: true, flashes: !env.reducedMotion, motionBlur: !env.reducedMotion, night: 0.5,
  music: 0.7, sfx: 0.9, haptics: true,
  colour: 'normal', quality: 'auto', fps: false, units: unitsFor(env.language), hold: 'left',
});

const CHOICES: { [K in keyof Settings]?: readonly Settings[K][] } = {
  steering: ['thumb', 'tilt', 'buttons'], roamLight: ['cycle', 'day', 'sunset', 'night'], colour: ['normal', 'redgreen', 'blueyellow', 'highcontrast'], quality: ['auto', 'low', 'medium', 'high', 'ultra'], units: ['kmh', 'mph'], hold: ['left', 'right'], cornerMap: ['turns', 'north'],
};
export const SETTING_RANGE: { [K in keyof Settings]?: readonly [number, number] } = { tiltSense: [0.4, 2], steerSense: [0.4, 2], glow: [0, 1], night: [0, 1], shake: [0, 1], music: [0, 1], sfx: [0, 1] };
/** The Night brightness slider as a factor on headlights, reflectors and the fill light on road and land (uNightK in midnight.ts). The middle is a road you can read at full speed with a phone in a lit room; the left end is the darkest one that is still fair, the right end is for sunlight on the screen. */
export const nightLight = (n: number): number => (n < 0.5 ? 0.8 + 2.8 * n : 2.2 + (n - 0.5) * 2);

/** Copies the valid parts of `patch` into `into`. Returns true if anything changed. Unknown keys and wrong types are ignored. */
export function applySettings(into: Settings, patch: unknown): boolean {
  if (typeof patch !== 'object' || patch === null) return false;
  let changed = false;
  const o = into as unknown as Record<string, unknown>, p = patch as Record<string, unknown>;
  for (const k of Object.keys(into) as (keyof Settings)[]) {
    if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
    let v = p[k];
    if (typeof v !== typeof o[k]) continue;
    const list = CHOICES[k] as readonly unknown[] | undefined, r = SETTING_RANGE[k];
    if (list && !list.includes(v)) continue;
    if (typeof v === 'number') { if (!Number.isFinite(v)) continue; if (r) v = Math.min(r[1], Math.max(r[0], v)); }
    if (v !== o[k]) { o[k] = v; changed = true; }
  }
  return changed;
}

export interface SettingsStore extends ISettings { flush(): void; reset(): void }
/** `v` is always the same object. Leave `storage` out for the browser's own; null = memory only. */
export function createSettings(storage: Store | null | undefined = browserStore(), env: Env = browserEnv()): SettingsStore {
  const v = defaultSettings(env), subs: ((s: Settings) => void)[] = [];
  try { applySettings(v, JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null')); } catch { /* broken entry: keep defaults */ }
  const writer = new LazyWriter(() => { try { storage?.setItem(SETTINGS_KEY, JSON.stringify(v)); } catch { /* full or blocked */ } }, 400);
  const tell = () => { for (const f of [...subs]) f(v); };
  return {
    v,
    set(patch) { if (applySettings(v, patch)) { writer.touch(); tell(); } },
    onChange(f) { subs.push(f); return () => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; },
    flush: () => writer.flush(),
    reset() { if (applySettings(v, defaultSettings(env))) { writer.touch(); tell(); } },
  };
}
