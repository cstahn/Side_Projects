/**
 * Interface colours. Every cue also has a SHAPE, so colour is never the only signal:
 *   boost = chevron, mayhem = diamond, bank = tray tick, danger = hazard stripes, scrap = hex nut.
 * Alternative sets were chosen by simulating the colour-blindness types and keeping the five cues far apart (see tests/ui.test.ts).
 */
import type { Settings } from '../core/types';

export interface Palette { boost: string; mayhem: string; bank: string; heat: string; bad: string; ink: string; night: string }
export const PALETTES: Record<Settings['colour'], Palette> = {
  normal:       { boost: '#29e0ff', mayhem: '#ff2e9a', bank: '#7dff6a', heat: '#ff9a3c', bad: '#ff4438', ink: '#f4f7ff', night: '#0a0a1c' },
  redgreen:     { boost: '#9cc4ff', mayhem: '#d63cff', bank: '#fbff9e', heat: '#ff9a05', bad: '#d9220f', ink: '#f4f7ff', night: '#0a0a1c' },
  blueyellow:   { boost: '#1a9de6', mayhem: '#dd7ce8', bank: '#1fff66', heat: '#ffdcc0', bad: '#de100c', ink: '#f4f7ff', night: '#0a0a1c' },
  highcontrast: { boost: '#95cfff', mayhem: '#d65cf0', bank: '#efffc4', heat: '#f2c21c', bad: '#ee0a06', ink: '#ffffff', night: '#000000' },
};
/** The set in use. Canvas drawing reads this object directly; CSS reads the custom properties. */
export const pal: Palette = { ...PALETTES.normal };
export let palVersion = 0;

export const rgb = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const rgba = (h: string, a: number): string => { const c = rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

export function applyPalette(root: HTMLElement, mode: Settings['colour']): void {
  Object.assign(pal, PALETTES[mode] ?? PALETTES.normal);
  for (const k of Object.keys(pal) as (keyof Palette)[]) root.style.setProperty('--' + k, rgb(pal[k]).join(','));
  root.classList.toggle('hc', mode === 'highcontrast');
  palVersion++;
}
/** District neon, for the map, name banner and event cards. */
export const DISTRICT: Record<string, { name: string; neon: string; line: string }> = {
  glasshouse: { name: 'Glasshouse', neon: '#29e0ff', line: 'Towers. Screens. Expensive windows.' },
  rustwater:  { name: 'Rustwater', neon: '#4dffa6', line: 'Cranes, containers and a fuel problem.' },
  redrock:    { name: 'Redrock', neon: '#ff5a48', line: 'One motel. A great deal of cliff.' },
  candy:      { name: 'Candy Coast', neon: '#ff5fa8', line: 'The ferris wheel is not bolted down.' },
};
