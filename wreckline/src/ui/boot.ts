/**
 * Dresses the loading screen that index.html puts up before any script runs: the wordmark, a hair-thin line that fills, and one dry sentence from the demolition firm.
 * Only decoration: #bar and #msg stay where main.ts expects them, and without this file loading looks plain but works.
 */
import './stage';
import { guardSwipes } from './swipe';
import { svg } from './dom';
import { loadFonts } from './fonts';
import { logoSvg } from './logo';

const LINES = ['Counting the windows while there are some.', 'Asking the traffic to look surprised.', 'Tightening the crane. Not very much.', 'Wetting the roads for the reflections.', 'Reminding the ferris wheel it is not bolted down.', 'Filling in the insurance form. In pencil.'];
const boot = typeof document === 'undefined' ? null : document.getElementById('boot');
if (typeof document !== 'undefined') guardSwipes();   // from the first moment on, also when the game never comes up
if (boot) {
  void loadFonts(); const b = boot.querySelector('b'), msg = document.getElementById('msg');
  const L = svg(logoSvg('wide', false, '#ff8a2e')); L.style.cssText = 'width:min(56vw,520px);width:min(56cqw,520px);display:block;overflow:visible;color:#f5f6f8'; b?.replaceWith(L);
  const p = document.createElement('p'); p.style.cssText = 'margin:0;font:450 13px/1.3 "TLC Text","Helvetica Neue",Arial,sans-serif;color:#a9afba;min-height:17px'; p.textContent = LINES[Math.floor(Math.random() * LINES.length)]; msg?.before(p);
}
