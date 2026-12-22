/**
 * Test page for the rivals (rivals-dev.html): the real game with this module plugged in.
 *   rivals-dev.html#race/race-glass   start an event at once (mode/event id)
 *   __wl.auto(true, 40)               the player's car drives the course by itself through the normal controls
 *   __wl.watch('nana', 'side')        camera on a rival: 'chase', 'side', 'front', 'top' or null for the player
 *   __wl.rivals()                     what everybody is doing; __wl.tier('hard'); __wl.anger('nana', 'dex')
 */
import { WreckGame } from '../game';
import { installDebug } from '../debug/api';
import { clamp, headingOf, wrapPi } from '../core/math';
import type { GameSystem, ModeId } from '../core/types';
import { Line, type Strip, type Where } from './course';
import type { Tier } from './drivers';
import { createRivals, type Rivals } from './rivals';
import '../style.css';

(window as any).__ready = false; const g = new WreckGame();
g.init(document.getElementById('view') as HTMLCanvasElement, () => {}).then(() => {
  const S = (g as any).systems as GameSystem[]; if (!(g.rivals as Partial<Rivals>).setCourse) { const r = createRivals(g); S[S.indexOf(g.rivals)] = r; g.rivals = r; }
  installDebug(g); const api = (window as any).__wl, R = g.rivals as Rivals, o = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }, p = { x: 0, y: 0, z: 0 }; let on = false, pace = 40, eye: { key: string; how: string } | null = null, line: Line | null = null;
  const log: string[] = []; g.events.on('toast', (t) => log.push(`${g.time.now.toFixed(1)} ${t.text} | ${t.sub ?? ''}`)); g.events.on('wreck', (e) => { if (e.victim.kind !== 'traffic') log.push(`${g.time.now.toFixed(1)} WRECK ${e.victim.id} by ${e.by} ${e.cause}`); });
  S.splice(1, 0, { id: 'dev-driver', fixedUpdate() {
    if (!on || !g.playing) return; const v = g.vehicles.player, w: Where | undefined = (g.modes as any).cur?.me?.w; if (!w?.strip) return; g.input.override = o; const L: Strip = w.strip; if (line?.strip !== L) line = new Line(L, 0.9); const a = w.s + 8 + v.speed * 0.42; L.place(a, L.read(line.side, a), p);
    const e = wrapPi(headingOf(p.x - v.pos.x, p.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)); let lim = pace; for (let d = 0; d < 90; d += 6) { const k = Math.abs(L.read(line.k, w.s + d)); if (k > 0.004) lim = Math.min(lim, Math.sqrt(17 / k + 38 * Math.max(0, d - 6))); }
    o.steer = clamp(-e * 2.6, -1, 1); o.throttle = v.speed < lim ? 1 : 0; o.brake = v.speed > lim + 2 ? 1 : 0; o.boost = v.boost > 0.2 && lim >= pace && pace > 45 && Math.abs(e) < 0.12;
  } });
  S.push({ id: 'dev-eye', update() {
    if (!eye) return; const r = R.list.find((q) => q.key === eye!.key); if (!r) return; const v = r.vehicle, c = g.gfx.camera, f = v.speed > 4 ? { x: v.vel.x / v.speed, z: v.vel.z / v.speed } : v.fwd; g.camera.mode = 'free';
    const [b, s, h] = eye.how === 'side' ? [-4, 8, 2.6] : eye.how === 'front' ? [9, 3, 1.6] : eye.how === 'top' ? [-12, 0, 34] : [-9, 0, 3.4]; c.position.set(v.pos.x + f.x * b - f.z * s, v.pos.y + h, v.pos.z + f.z * b + f.x * s); c.up.set(0, 1, 0); c.lookAt(v.pos.x + f.x * (eye.how === 'chase' ? 8 : 3), v.pos.y + 0.8, v.pos.z + f.z * (eye.how === 'chase' ? 8 : 3)); if (c.fov !== 58) { c.fov = 58; c.updateProjectionMatrix(); }
  } });
  api.auto = (yes = true, speed = 40) => { on = yes; pace = speed; if (!yes) g.input.override = null; }; api.watch = (key: string | null, how = 'chase') => { eye = key ? { key, how } : null; if (!key) { g.camera.mode = 'chase'; g.camera.cut(); } }; api.tier = (t: Tier) => { R.tier = t; }; api.log = () => log; api.R = R;
  api.anger = (who: string, at: string) => { const r = R.list.find((q) => q.key === who), t = R.list.find((q) => q.key === at); r?.book.wronged(t?.id ?? 1, R.list[0].f.clock, 3, true); r?.book.wronged(t?.id ?? 1, R.list[0].f.clock + 1, 3, true); if (r) r.fight.cool = 0; };
  api.rivals = () => R.list.map((r) => ({ key: r.key, place: r.place, lap: r.lap, m: Math.round(r.at?.total ?? 0), kmh: Math.round(r.vehicle.speed * 3.6), mood: r.mood, side: r.at ? +r.at.side.toFixed(1) : 0, hp: +r.vehicle.health.toFixed(2), boost: +r.vehicle.boost.toFixed(2), pos: [Math.round(r.vehicle.pos.x), Math.round(r.vehicle.pos.y), Math.round(r.vehicle.pos.z)], stats: r.stats, score: r.score, fin: r.finished ? +r.finishT.toFixed(1) : 0 }));
  g.toMenu(); const [mode, id] = location.hash.slice(1).split('/'); if (mode) g.startRun(mode as ModeId, id); g.start(); (window as any).__ready = true;
}).catch((e) => { console.error(e); (window as any).__ready = true; throw e; });
