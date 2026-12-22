/**
 * Dresses the loading screen that index.html puts up before any script runs: the real wordmark, one dry line from the demolition firm and a stripe that fills.
 * Only decoration: #bar and #msg stay where main.ts expects them, and without this file loading looks plain but works.
 */
import { svg } from './dom';
import { loadFonts } from './fonts';
import { logoSvg } from './logo';

const LINES = ['Counting the windows while there are some.', 'Asking the traffic to look surprised.', 'Tightening the crane. Not very much.', 'Wetting the roads for the reflections.', 'Reminding the ferris wheel it is not bolted down.', 'Filling in the insurance form. In pencil.'];
const boot = typeof document === 'undefined' ? null : document.getElementById('boot');
if (boot) {
  void loadFonts(); const b = boot.querySelector('b'), bar = boot.querySelector<HTMLElement>('i'), msg = document.getElementById('msg');
  const L = svg(logoSvg('wide', false)); L.style.cssText = 'width:min(62vw,560px);display:block;overflow:visible;filter:drop-shadow(0 0 14px rgba(255,46,154,.35))'; b?.replaceWith(L);
  if (bar) bar.style.cssText = 'width:min(40vw,340px);height:7px;box-shadow:inset 0 0 0 1px rgba(160,182,255,.35);background:rgba(4,5,18,.8)';
  const p = document.createElement('p'); p.style.cssText = 'margin:0;font:italic 700 15px/1.2 "Barlow Condensed",sans-serif;color:#b0bce8;letter-spacing:.02em;min-height:18px'; p.textContent = LINES[Math.floor(Math.random() * LINES.length)]; msg?.before(p);
}
