/** Who made the parts that are not ours, with the full licence texts, as those licences ask. Same facts as docs/CREDITS-v0.1.md. */
import three from '../../../node_modules/three/LICENSE?raw';
import rapier from '../../../node_modules/@dimforge/rapier3d-compat/LICENSE?raw';
import capacitor from '../../../node_modules/@capacitor/core/LICENSE?raw';
import archivo from '../../../node_modules/@fontsource-variable/archivo/LICENSE?raw';
import anton from '../../../node_modules/@fontsource/anton/LICENSE?raw';
import { btn, el } from '../dom';
import { icon } from '../icons';
import type { Shell } from './common';

const CC0 = `These pictures and sounds were given to everybody by their makers (CC0 1.0, public domain). No credit is asked for. We say thank you anyway.

polyhaven.com
Rob Tuytel: asphalt_02, dry_ground_rocks, rusty_metal_02
Dario Barresi, Dimitrios Savva: brushed_concrete
Dimitrios Savva: brick_wall_10, tarred_gravel
James Ray Cock, Jenelle van Heerden, Dario Barresi: cliff_side
Amal Kumar: dark_wooden_planks

ambientcg.com
Lennart Demes: Asphalt031, Concrete034, Ground080, Ground037, Gravel022

Everything else, from the cars to the wordmark, was made for this game.`;
const LIST: readonly (readonly [string, string, string])[] = [
  ['three.js', 'Draws the city. MIT licence.', three], ['Rapier', 'Physics by Dimforge. Apache License 2.0.', rapier], ['Capacitor', 'Puts the game on the phone. MIT licence.', capacitor],
  ['Archivo', 'All letters and numbers. SIL Open Font License 1.1.', archivo], ['Anton', 'The letters on some signs in the city. SIL Open Font License 1.1.', anton], ['Pictures and sounds', 'Free for everyone. CC0 1.0.', CC0],
];
/** One row each; a tap unfolds the full text. The text is only put on the page when it is asked for. */
export function licenceRows(sh: Shell): HTMLElement[] {
  return LIST.flatMap(([name, what, text]) => {
    const pre = el('div', 'lic off'), row = btn({ cls: 'row nav row-bt', act: () => { const open = pre.classList.toggle('off'); if (!pre.firstChild) pre.textContent = text.replace(/([^\n])\n(?=[^\n\s])/g, '$1 ').trim(); row.classList.toggle('open', !open); row.setAttribute('aria-expanded', String(!open)); sh.sound('tap'); } }, el('div', 'row-l', el('span', '', name), el('small', '', what)), icon('next'));
    return [row, pre];
  });
}
