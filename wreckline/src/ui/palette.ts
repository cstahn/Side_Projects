/**
 * Interface colours. Every cue also has a SHAPE, so colour is never the only signal:
 *   boost = chevron, mayhem = diamond, bank = tray tick, danger = burst, scrap = hex nut.
 * Flat colours, never glowing. Orange (heat) is also the one accent of the menus: what is chosen, and the button that goes on.
 * Alternative sets were chosen by simulating the colour-blindness types and keeping the five cues far apart (see tests/ui.test.ts).
 */
import type { Settings } from '../core/types';

export interface Palette { boost: string; mayhem: string; bank: string; heat: string; bad: string; ink: string; night: string }
export const PALETTES: Record<Settings['colour'], Palette> = {
  normal:       { boost: '#4cc9f0', mayhem: '#dc429f', bank: '#86e597', heat: '#ff8a2e', bad: '#ea4335', ink: '#f5f6f8', night: '#0c0e12' },
  redgreen:     { boost: '#9cc4ff', mayhem: '#d63cff', bank: '#fbff9e', heat: '#ff9a05', bad: '#d9220f', ink: '#f5f6f8', night: '#0c0e12' },
  blueyellow:   { boost: '#1a9de6', mayhem: '#dd7ce8', bank: '#1fff66', heat: '#ffdcc0', bad: '#de100c', ink: '#f5f6f8', night: '#0c0e12' },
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
/** The two signs that mean something at a glance: yellow = hold now, and gold for the best there is. */
export const SIGN = '#ffd029', GILT = '#f2c14e';
/** Dark ink on light plates, the glass behind marks. */ export const NIGHT = '#0c0e12';
/** The colour of each district on the map, for its name and on event cards: a quiet tint, not a neon tube. */
export const DISTRICT: Record<string, { name: string; neon: string; line: string }> = {
  glasshouse: { name: 'Glasshouse', neon: '#8ecbe6', line: 'Towers. Screens. Expensive windows.' },
  rustwater:  { name: 'Rustwater', neon: '#86cfae', line: 'Cranes, containers and a fuel problem.' },
  redrock:    { name: 'Redrock', neon: '#e8967a', line: 'One motel. A great deal of cliff.' },
  candy:      { name: 'Candy Coast', neon: '#eda3bd', line: 'The ferris wheel is not bolted down.' },
};
