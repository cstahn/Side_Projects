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
  for (const id of Object.keys(g.vehicles.defs)) if (!g.assets.has(g.vehicles.defs[id].model)) delete g.vehicles.defs[id]; // cars whose model is still being built
  installDebug(g); g.manual = true; g.toMenu(); g.start(); document.getElementById('boot')?.remove();
  w.__task = (id: string, secs = 4, pace = 'wrecker', seed = 7) => { const api = w.__wl; api.seed(seed); api.play('roam', 'free'); api.bot(true, pace, seed); g.tasks.enabled = false; api.seconds(secs, 'none'); for (let k = 0; k < 14 && !g.tasks.current; k++) { g.tasks.offer(id); if (!g.tasks.current) api.seconds(0.7, 'none'); } api.step(2); return { view: { ...g.tasks.current }, state: api.state() }; };
  /** Start a task and put the car where its best moment is about to happen. */
  w.__stage = (id: string, seed = 7) => {
    const r = w.__task(id, 3, 'racer', seed), j = (g.tasks as any).debug.job, api = w.__wl; if (!j) return 'no task'; api.bot(false); api.input({ throttle: 1 });
    const put = (x: number, z: number, dx: number, dz: number, sp: number) => api.teleport(x, z, Math.atan2(-dx, -dz), sp), tail = (v: any, d: number, sp: number) => put(v.pos.x - v.fwd.x * d, v.pos.z - v.fwd.z * d, v.fwd.x, v.fwd.z, sp);
    if (id === 'runaway') { api.seconds(1, 'none'); tail(j.pod, 15, j.pod.speed + 4); } if (id === 'domino') tail(j.pods.at(-1), 24, 40); if (id === 'bowling') put(j.ball.x - j.dir.x * 30, j.ball.z - j.dir.z * 30, j.dir.x, j.dir.z, 46);
    if (id === 'cargo') { const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; j.r.at(g, Math.max(5, j.dist - 52), o); put(o.pos.x, o.pos.z, o.dir.x, o.dir.z, 28); }
    if (id === 'roadboss') j.view.timeLeft = 60; if (id === 'repo') { const v = g.vehicles.player, G = g.vehicles; api.teleport(v.pos.x, v.pos.z, Math.atan2(-v.fwd.x, -v.fwd.z), 24); j.trucks.forEach((t: any, i: number) => { const b = 8.5 + i * 6, x = v.pos.x - v.fwd.x * b + v.right.x * (i - 1) * 2.6, z = v.pos.z - v.fwd.z * b + v.right.z * (i - 1) * 2.6; G.place(t.v, { x, y: g.world.groundY(x, z), z }, Math.atan2(-v.fwd.x, -v.fwd.z), 24, true); }); api.input({ throttle: .6 }); }
    g.vehicles.player.boost = 1; return r.view.hint;
  };
  /** Look back at the player from in front, to see who is chasing. */
  w.__back = (d = 9, h = 3, side = 3) => { const v = g.vehicles.player, x = v.pos.x + v.fwd.x * d + v.right.x * side, z = v.pos.z + v.fwd.z * d + v.right.z * side; w.__wl.cam(x, v.pos.y + h, z, v.pos.x - v.fwd.x * 6, v.pos.y + 1, v.pos.z - v.fwd.z * 6, 62);
  };
  w.__ready = true;
}).catch((e) => { console.error(e); w.__ready = true; throw e; });
