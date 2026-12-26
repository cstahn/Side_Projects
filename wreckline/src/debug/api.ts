import type { WreckGame } from '../game';
import type { ActorId, ModeId } from '../core/types';
import type { BotStyle } from './bot';
import { paintNumbers } from '../tasks/economy';
import { openPhoto } from '../ui/screens/photo';

/** window.__wl: drive, inspect and test the running game. Used by tools/ and by playtesters. */
export function installDebug(g: WreckGame): void {
  const errs: string[] = []; addEventListener('error', (e) => errs.push(e.message)); addEventListener('unhandledrejection', (e) => errs.push(String(e.reason)));
  const r2 = (x: number) => Math.round(x * 100) / 100, V = (p: { x: number; y: number; z: number }) => [r2(p.x), r2(p.y), r2(p.z)];
  const api = {
    g,
    /** Stop real time. From now on only step() moves the game. */
    manual(on = true) { g.manual = on; },
    seed: (n: number) => g.setSeed(n),
    /** Always a new run: free roam does not go on where the last one stopped. */ play: (mode: ModeId = 'roam', eventId?: string) => { (g.modes as { forget?: () => void }).forget?.(); g.startRun(mode, eventId); },
    /** Advance n frames of 1/60 s; draws only the last one unless draw = 'all' or 'none'. */
    step(n = 1, draw: 'last' | 'all' | 'none' = 'last') { g.manual = true; for (let i = 0; i < n; i++) g.frame(1 / 60, draw === 'all' || (draw === 'last' && i >= n - 2)); return api.state(); },
    seconds(s: number, draw: 'last' | 'all' | 'none' = 'last') { return api.step(Math.round(s * 60), draw); },
    teleport(x: number, z: number, heading = 0, speed = 0) { g.vehicles.place(g.vehicles.player, { x, y: g.world.groundY(x, z) + .1, z }, heading, speed, true); g.camera.cut(); },
    weather(w: string, secs = 0) { g.sky.setWeather(w as any, secs); }, hour(h: number) { g.sky.setHour(h); },
    spawn(def: string, dist = 25, side = 0, opts: any = {}) { const p = g.vehicles.player, x = p.pos.x + p.fwd.x * dist + p.right.x * side, z = p.pos.z + p.fwd.z * dist + p.right.z * side; return g.vehicles.spawn(def, opts.kind ?? 'traffic', { x, y: g.world.groundY(x, z) + .1, z }, opts.heading ?? 0, opts).id; },
    car(id: string) { g.vehicles.setPlayerCar(id, paintNumbers(g.save.d, id)); },
    fire: (id: string, by: ActorId = 1) => g.setpieces.fire(id, by),
    input(o: any) { g.input.override = o ? { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0, ...o } : null; }, press(a: any) { g.input.press(a); },
    bot(on = true, style: BotStyle = 'wrecker', seed = 7) { g.bot.enable(on, style, seed); },
    cam(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 50) { g.camera.mode = 'free'; const c = g.gfx.camera; c.position.set(x, y, z); c.up.set(0, 1, 0); c.lookAt(tx, ty, tz); c.fov = fov; c.updateProjectionMatrix(); g.camera.cut(); },
    /** The replay of the last seconds, or the photographer's camera ('still'). g.replay has the rest: jump(note, sketch), at, start, end, direct(auto). */ replay(kind: 'replay' | 'still' = 'replay') { openPhoto(g, kind); return g.replay.on; },
    chase() { g.camera.mode = 'chase'; g.camera.cut(); },
    ui(show: boolean) { document.querySelectorAll<HTMLElement>('body > *:not(canvas):not(script)').forEach((e) => (e.style.visibility = show ? '' : 'hidden')); const v = document.getElementById('view'); if (v) v.style.visibility = 'visible'; /* it stands on the stage, and stays */ },
    errors: () => errs,
    state() {
      const p = g.vehicles.player, s = g.score, m = g.modes.view;
      return { t: r2(g.time.now), screen: g.ui.screen, playing: g.playing, mode: m.mode, phase: m.phase, timeLeft: m.timeLeft, car: p?.def.id, pos: V(p.pos), kmh: Math.round(p.speed * 3.6), grounded: p.grounded, drifting: p.drifting, boost: r2(p.boost), health: r2(p.health), wrecked: p.wrecked, total: s.total, pot: Math.round(s.chain.pot), mult: r2(s.chain.mult), timer: r2(s.chain.timer), mayhem: r2(s.mayhem), streak: s.streak.count, armed: g.setpieces.armed?.id ?? null, vehicles: g.vehicles.list.length, wrecks: g.vehicles.list.filter((v) => v.wrecked).length, props: g.props.standing, smashed: g.props.smashed, weather: g.sky.preset, hour: r2(g.sky.w.hour), errors: errs.length };
    },
    perf() { const m = (performance as any).memory; return { drawCalls: g.gfx.stats.drawCalls, shadowCalls: g.gfx.stats.shadowCalls, mirrorCalls: g.gfx.stats.mirrorCalls, triangles: g.gfx.stats.triangles, geometries: g.gfx.renderer.info.memory.geometries, textures: g.gfx.renderer.info.memory.textures, physicsMs: r2(g.cost.physics / Math.max(1, g.cost.steps)), simMs: r2(g.cost.sim / Math.max(1, g.cost.steps)), bodies: g.physics.stats.bodies, colliders: g.physics.stats.colliders, heapMB: m ? Math.round(m.usedJSHeapSize / 1048576) : null }; },
  };
  (window as any).__wl = api;
}
