/**
 * Test page for the modes (modes-dev.html): the real game with whatever modules already exist plugged in, before the lead wires them.
 *   modes-dev.html#race/race-glass      start an event at once
 *   window.__wl                         the usual debug api; __wl.steer() drives the race course through the player's controls
 */
import { WreckGame } from '../game';
import { installDebug } from '../debug/api';
import { createRivals } from '../rivals/rivals';
import { clamp, headingOf, wrapPi } from '../core/math';
import type { GameSystem, ModeId } from '../core/types';
import type { Where } from '../rivals/course';
import '../style.css';

(window as any).__ready = false;
const g = new WreckGame();
g.init(document.getElementById('view') as HTMLCanvasElement, () => {}).then(() => {
  const S = (g as any).systems as GameSystem[];
  if (!(g.rivals as { setCourse?: unknown }).setCourse) { const r = createRivals(g); S[S.indexOf(g.rivals)] = r; g.rivals = r; }
  // until game.ts hands the player's input to the player's car
  if (g.vehicles.player.input !== g.input.drive) S.splice(S.indexOf(g.respawn) + 1, 0, { id: 'hands', fixedUpdate() { Object.assign(g.vehicles.player.input, g.input.drive); } });
  installDebug(g); const api = (window as any).__wl, o = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }, p = { x: 0, y: 0, z: 0 }; let on = false, pace = 40;
  S.splice(1, 0, { id: 'dev-racer', fixedUpdate() {
    if (!on) return; const v = g.vehicles.player, w: Where | undefined = (g.modes as any).cur?.me?.w; if (!w?.strip || !g.playing) return; g.input.override = o; const L = w.strip, a = w.s + 9 + v.speed * 0.5; L.place(a, L.read(L.line, a), p); const e = wrapPi(headingOf(p.x - v.pos.x, p.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z));
    let lim = pace; for (let d = 5; d < 70; d += 5) { const k = Math.abs(L.read(L.bend, w.s + d)); if (k > 0.008) lim = Math.min(lim, Math.sqrt(17 / k + 26 * Math.max(0, d - 6))); } o.steer = clamp(-e * 2.4, -1, 1); o.throttle = v.speed < lim ? 1 : 0; o.brake = v.speed > lim + 3 ? 1 : 0; o.boost = v.boost > 0.2 && lim >= pace && Math.abs(e) < 0.15;
  } });
  api.steer = (yes = true, speed = 40) => { on = yes; pace = speed; if (!yes) g.input.override = null; };
  api.modes = () => { const m = g.modes, v = m.view; return { ...v, route: v.route?.length, result: m.result, event: m.event.id, start: m.start_, calls: undefined }; };
  g.toMenu(); const [mode, id] = location.hash.slice(1).split('/'); if (mode) g.startRun(mode as ModeId, id); g.start(); (window as any).__ready = true;
}).catch((e) => { console.error(e); (window as any).__ready = true; throw e; });
