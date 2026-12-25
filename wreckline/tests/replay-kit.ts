/** Films crashes the way the game does (tape, then the automatic camera of the replay) without a screen, and looks what is in the picture when cars are wrecked. */
import * as THREE from 'three';
import { crashRig, type Opts } from './crash-kit';
import type { Skill } from '../src/modes/crash/bot';
import { Layer } from '../src/core/contracts';
import { HZ } from '../src/replay/tape';
import { cut } from '../src/replay/director';
import { Replay } from '../src/replay/replay';

export interface Filmed { site: string; wrecks: number; seen: number; share: number; /** Longest time in seconds in which cars are wrecked within half a second and none of them is in the picture. */ blind: number; cuts: number; shortest: number; bill: number; shown: number; /** Milliseconds for the plan of the film. */ ms: number; shots: string; missed: string[]; /** The same tape with the cut of v0.3 before cover(): the share it had. */ before: number }
let r: Replay | null = null;
export async function film(site: string, skill: Skill, seed = 1, o: Opts = {}): Promise<Filmed> {
  const R = await crashRig(o), g = R.g as any, C = R.crash; Object.assign(g, { view: g.view ?? {} }); g.fx.tape = null; Object.assign(g.gfx, { quality: 'high', lampsOff() {}, lampsOn() {}, pipe: { cut: false }, mirrorY: 0 });
  if (!r) { r = new Replay(g); const step = g.setpieces.postPhysics?.bind(g.setpieces); g.setpieces.postPhysics = (dt: number) => { step?.(dt); r!.step(); }; } /* after everything else of a step, as in game.fixed() */
  r.tape.clear(); g.playing = true; R.start(site, seed, true); R.bot.start(skill, seed * 31 + 5); R.until(() => C.phase === 'bill' || C.phase === 'done', 150); R.bot.stop(); R.secs(3.2); // the tape goes on for a moment while the bill is printed
  const q = r as any, t0 = performance.now(); q.load(); const ms = performance.now() - t0; q.auto = true; q.shot = null; q.over = 0; q.tight = -1; q.zoom = q.tilt = 0; const W = (q.notes as any[]).filter((n) => n.kind === 'wreck' && n.f >= q.best /* where the film begins */), cam = R.camera, V = new THREE.Vector3(), was = cam.position.clone();
  const inside = (p: { x: number; y: number; z: number }): boolean => { V.set(p.x, p.y + .6, p.z).project(cam); if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1) return false; const c = cam.position, dx = p.x - c.x, dy = p.y + 1.2 - c.y, dz = p.z - c.z, l = Math.hypot(dx, dy, dz); if (l > 75) return false; const h = g.physics.ray({ x: c.x, y: c.y, z: c.z }, { x: dx / l, y: dy / l, z: dz / l }, l, Layer.WORLD); return !h || h.dist > l - 2.5; };
  const run = (): { seen: number; blind: number; missed: string[] } => {
    let seen = 0, blind = 0, run = 0; const missed: string[] = []; q.shot = null; q.tight = -1; for (let f = q.best; f <= q.end; f++) {
      q.at = f; q.film(1 / HZ); cam.updateMatrixWorld(true); const now = W.filter((n) => n.f === f), near = W.filter((n) => Math.abs(n.f - f) <= HZ * .25); for (const n of now) if (inside(n.p)) seen++; else missed.push(`${((f - q.start) / HZ).toFixed(1)}s ${q.shot.kind} ${Math.round(cam.position.distanceTo(V.set(n.p.x, n.p.y, n.p.z)))}m`); run = near.length && !near.some((n) => inside(n.p)) ? run + 1 : 0; blind = Math.max(blind, run / HZ);
    } return { seen, blind, missed };
  };
  const L = q.shots; q.shots = cut({ ...q.story, wrecks: undefined }); const old = run().seen; q.shots = L; const { seen, blind, missed } = run();
  q.at = q.end; const shown = q.wrecks; cam.position.copy(was); const S = q.shots as { kind: string; from: number; to: number }[];
  return { site, wrecks: W.length, seen, share: W.length ? seen / W.length : 1, blind, cuts: S.length - 1, shortest: Math.min(...S.slice(0, -1).map((s) => (s.to - s.from) / HZ)), bill: C.bill.wrecks, shown, ms, shots: S.map((s) => `${s.kind}${((s.to - s.from) / HZ).toFixed(1)}`).join(' '), missed, before: W.length ? old / W.length : 1 };
}
