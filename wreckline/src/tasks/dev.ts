/**
 * Test page for side tasks (tasks-dev.html): the real game with the tasks module swapped in. Not part of the game build.
 *   __wl.play('roam', 'free'); __wl.g.tasks.offer('cargo'); __wl.seconds(3)
 *   __task('cargo', 4)   start a run, drive a few seconds with the bot, offer the task
 */
import { WreckGame } from '../game';
import { installDebug } from '../debug/api';
import { createTasks } from './tasks';
import '../style.css';

const w = window as any; w.__ready = false; const g = new WreckGame(), canvas = document.getElementById('view') as HTMLCanvasElement;
g.init(canvas, () => {}).then(() => {
  const a = g as any, i = a.systems.indexOf(g.tasks); if (!('collect' in g.tasks)) { g.tasks = createTasks(g); if (i >= 0) a.systems[i] = g.tasks; }
  installDebug(g); g.manual = true; g.toMenu(); g.start(); document.getElementById('boot')?.remove();
  w.__task = (id: string, secs = 4, pace = 'wrecker', seed = 7) => { const api = w.__wl; api.seed(seed); api.play('roam', 'free'); api.bot(true, pace, seed); g.tasks.enabled = false; api.seconds(secs, 'none'); for (let k = 0; k < 14 && !g.tasks.current; k++) { g.tasks.offer(id); if (!g.tasks.current) api.seconds(0.7, 'none'); } api.step(2); return { view: { ...g.tasks.current }, state: api.state() }; };
  w.__ready = true;
}).catch((e) => { console.error(e); w.__ready = true; throw e; });
