/** The very first import of main.ts: looks at what happened to the page before, and sets budget.light before any other file is read. Some of them ask for it while they are being read. `?light=1` behind the address forces a step for this page. */
import { browserEnv, guard, type Light } from './guard';
import { budget } from './tier';

declare const __VERSION__: string;
const q = /[?&]light=([012])\b/.exec(typeof location === 'undefined' ? '' : location.search);
guard.begin(browserEnv(typeof __VERSION__ === 'string' ? __VERSION__ : 'dev'), q ? (+q[1] as Light) : undefined);
budget.light = guard.light;
