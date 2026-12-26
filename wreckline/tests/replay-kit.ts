/** Films crashes the way the game does (tape, then the automatic camera of the replay) without a screen, and looks what is in the picture when cars are wrecked. */
import * as THREE from 'three';
import { crashRig, type Opts } from './crash-kit';
import type { Skill } from '../src/modes/crash/bot';
import { Layer } from '../src/core/contracts';
import { HZ } from '../src/replay/tape';
import { cut, pace } from '../src/replay/director';
import { Replay } from '../src/replay/replay';
import { Sight } from '../src/replay/sight';
import { mapSteps } from '../src/world/world';

export interface Filmed { site: string; wrecks: number; seen: number; /** Of the cars that are wrecked while the film is about cars: in the two seconds in which something huge comes down it is about that. */ share: number; /** Longest time in seconds in which cars are wrecked within half a second and none of them is in the picture. */ blind: number; cuts: number; shortest: number; bill: number; shown: number; /** Milliseconds for the plan of the film. */ ms: number; shots: string; missed: string[]; /** The same tape with the cut of v0.3 before cover(): the share it had. */ before: number; /** Share of the playing time (slow motion counts as long as it lasts, and four seconds of the walk at the end) in which more than 35 % of the picture is covered by something nearer than 8 m, and when. */ /** Wrecks seen past roofs, signs and buses as well. */ free: number; covered: number; when: string; /** Something huge fell in it, and so many seconds of that are a shot of its own. */ giant: string; fall: number }
let r: Replay | null = null; /** The replay with the last film in it. */ export const filmer = (): any => r;
export async function film(site: string, skill: Skill, seed = 1, o: Opts = {}): Promise<Filmed> {
  const R = await crashRig(o), g = R.g as any, C = R.crash; Object.assign(g, { view: g.view ?? {} }); g.fx.tape = null; Object.assign(g.gfx, { quality: 'high', lampsOff() {}, lampsOn() {}, pipe: { cut: false }, mirrorY: 0 });
  if (!g.gfx.scene) { /* the rig builds its city without pictures: the finished walls and roofs once more, for the veil (as in crash-eyes.test.ts) */ const it = mapSteps(1203); let q = it.next(); while (!q.done) q = it.next(); for (const c of q.value.b.finishSteps()) g.world.root.children.push({ name: 'world', geometry: c.geometry }); for (const m of g.world.root.children) m.geometry?.computeBoundingBox?.(); g.gfx.scene = { children: [] }; }
  g.modes.rules = { pileup: C };
  if (!r) { r = new Replay(g); const step = g.setpieces.postPhysics?.bind(g.setpieces); g.setpieces.postPhysics = (dt: number) => { step?.(dt); r!.step(); }; } /* after everything else of a step, as in game.fixed() */
  r.tape.clear(); g.playing = true; R.start(site, seed, true); for (let i = 0; i < 400 && !C.director.veil.ready; i++) C.director.veil.work(1000); R.bot.start(skill, seed * 31 + 5); R.until(() => C.phase === 'bill' || C.phase === 'done', 150); R.bot.stop(); R.secs(3.2); // the tape goes on for a moment while the bill is printed
  const q = r as any, t0 = performance.now(); q.load(); const ms = performance.now() - t0; q.auto = true; q.shot = null; q.over = 0; q.tight = -1; q.zoom = q.tilt = 0; const W = (q.notes as any[]).filter((n) => n.kind === 'wreck' && n.f >= q.best /* where the film begins */), cam = R.camera, V = new THREE.Vector3(), was = cam.position.clone();
  const inside = (p: { x: number; y: number; z: number }): boolean => { V.set(p.x, p.y + .6, p.z).project(cam); if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1) return false; const c = cam.position, dx = p.x - c.x, dy = p.y + 1.2 - c.y, dz = p.z - c.z, l = Math.hypot(dx, dy, dz); if (l > 75) return false; const h = g.physics.ray({ x: c.x, y: c.y, z: c.z }, { x: dx / l, y: dy / l, z: dz / l }, l, Layer.WORLD); return !h || h.dist > l - 2.5; };
  const run = (): { seen: number; blind: number; missed: string[] } => {
    let seen = 0, blind = 0, run = 0; const missed: string[] = []; q.shot = null; q.tight = -1; for (let f = q.best; f <= q.end; f++) {
      q.at = f; q.film(1 / HZ); cam.updateMatrixWorld(true); const now = W.filter((n) => n.f === f), near = W.filter((n) => Math.abs(n.f - f) <= HZ * .25); for (const n of now) if (inside(n.p)) seen++; else missed.push(`${((f - q.start) / HZ).toFixed(1)}s ${q.shot.kind} ${Math.round(cam.position.distanceTo(V.set(n.p.x, n.p.y, n.p.z)))}m`); run = near.length && q.shot.kind !== 'giant' /* a crane comes down: that is what everybody looks at */ && !near.some((n) => inside(n.p)) ? run + 1 : 0; blind = Math.max(blind, run / HZ);
    } return { seen, blind, missed };
  };
  const L = q.shots; q.shots = cut({ ...q.story, wrecks: undefined }); const old = run().seen; q.shots = L; const { seen, blind, missed } = run();
  let free = 0; const eye = new Sight(g, r.tape, (f) => q.giants(f), (k) => !!q.log[k]?.length); eye.load(); let time = 0, shut = 0, fall = 0; const T: string[] = [], G = q.story.giant; q.shot = null; q.tight = -1; for (let f = q.best; f <= q.end + HZ * 4; f++) {
    q.at = Math.min(f, q.end); q.over = Math.max(0, f - q.end) / HZ; q.film(1 / HZ); const t = 1 / HZ / (f > q.end ? 1 : pace(q.story, f)), k = eye.cover(cam.position, q.look, cam.fov, cam.aspect, q.at, q.shot.kind === 'giant' ? G?.id : '', 9, 6); time += t; if (k > .35) { shut += t; const s = `${((q.at - q.start) / HZ + q.over).toFixed(0)}s ${q.shot.kind}`; if (T[T.length - 1] !== s) T.push(s); } if (f <= q.end) for (const n of W) if (n.f === f && inside(n.p)) { const c = cam.position, x = n.p.x - c.x, y = n.p.y + 1.2 - c.y, z = n.p.z - c.z, l = Math.hypot(x, y, z); if (eye.ray({ x: c.x, y: c.y, z: c.z }, { x: x / l, y: y / l, z: z / l }, l - 2.5, f, n.p, '', false) < 0) free++; } if (q.shot.kind === 'giant' && f >= G.from && f <= G.to + 9) fall += 1 / HZ;
  } q.over = 0;
  q.at = q.end; const shown = q.wrecks; cam.position.copy(was); const S = q.shots as { kind: string; from: number; to: number }[];
  return { site, wrecks: W.length, seen, share: W.length ? seen / (W.length - missed.filter((m) => m.includes(' giant ')).length) : 1, blind, cuts: S.length - 1, shortest: Math.min(...S.slice(0, -1).map((s) => (s.to - s.from) / HZ)), bill: C.bill.wrecks, shown, ms, shots: S.map((s) => `${s.kind}${((s.to - s.from) / HZ).toFixed(1)}`).join(' '), missed, before: W.length ? old / W.length : 1, free, covered: shut / time, when: T.join(', '), giant: G ? `${G.id ?? ''} ${((G.from - q.start) / HZ).toFixed(1)}-${((G.to - q.start) / HZ).toFixed(1)}s hit ${(((q.story.hit?.f ?? 0) - q.start) / HZ).toFixed(1)}s` : '', fall };
}
