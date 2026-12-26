/** The very first import of main.ts: looks at what happened to the page before, and sets budget.light and budget.plain before any other file is read. Some of them ask for it while they are being read. `?light=1` behind the address forces a step for this page. */
import { browserEnv, guard, type Light } from './guard';
import { budget } from './tier';

declare const __VERSION__: string;
const q = /[?&]light=([0-3])\b/.exec(typeof location === 'undefined' ? '' : location.search);
guard.begin(browserEnv(typeof __VERSION__ === 'string' ? __VERSION__ : 'dev'), q ? (+q[1] as Light) : undefined);
if (typeof document !== 'undefined' && document.hidden) guard.leave(); // opened behind another tab: nobody has seen it yet, and iOS may throw it away
budget.light = Math.min(2, guard.light) as 0 | 1 | 2; budget.plain = guard.light === 3;
if (guard.light && typeof document !== 'undefined') document.documentElement.dataset.light = String(guard.light); // css/base.css: no blurred glass
