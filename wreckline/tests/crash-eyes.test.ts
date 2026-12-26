/**
 * Does the player see the wreck for as long as they steer it? A robot plays the sites and looks through the lens twenty times a second of real time: is the wreck
 * inside the safe frame, is nothing solid in front of it, does the picture show it at all? The shapes without colliders (canopies, signs) are in it too: the veil gets the finished city.
 *   CRASH_EYES=1-3 [SITE=mind-the-gap,level-five] [WHO=masher,decent,great] [OUT=/tmp/eyes.txt] tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-eyes.test.ts
 * Without CRASH_EYES it looks at the three places where judges lost it, one seed each.
 */
import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { Layer } from '../src/core/contracts';
import type { Skill } from '../src/modes/crash/bot';
import { SITE_LIST } from '../src/modes/crash/list';
import { mapSteps } from '../src/world/world';
import { CameraRig } from '../src/render/camera';
import { crashRig, type CrashRig } from './crash-kit';

const ask = process.env.CRASH_EYES, [a, b] = (ask ?? '1-1').split('-').map(Number), seeds = Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i);
const sites = process.env.SITE?.split(',') ?? (ask ? SITE_LIST.map((s) => s[0]) : ['mind-the-gap', 'tanker-tuesday', 'level-five']), skills = (process.env.WHO?.split(',') ?? ['masher', 'decent', 'great']) as Skill[];
const say = (s: string) => { console.log(s); if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n'); };
/** What nearer to the lens than this has dissolved (camera.ts: LENS), except the land. */ const GONE = 5.2;
interface Look { n: number; out: number; hid: number; away: number; big: number; deep: number }
const none = (): Look => ({ n: 0, out: 0, hid: 0, away: 0, big: 0, deep: 0 });

/** The rig builds its city without pictures. Here the finished walls and roofs once more, for the veil only. */
async function eyes(): Promise<CrashRig> {
  const r = await crashRig(), g = r.g as any; if (g.gfx.scene) return r; const it = mapSteps(1203); let q = it.next(); while (!q.done) q = it.next();
  for (const c of q.value.b.finishSteps()) g.world.root.children.push({ name: 'world', geometry: c.geometry }); for (const m of g.world.root.children) m.geometry?.computeBoundingBox?.(); g.gfx.scene = { children: [] }; return r;
}
const v = new THREE.Vector3();
function look(r: CrashRig, L: Look): string {
  const D = r.crash.director as any, c = r.camera, P = r.g.vehicles.player.pos, F = r.g.physics, gy = r.g.world.groundY(P.x, P.z); L.n++; if (P.y < gy - 1.5) L.deep++; if (D.away) { L.away++; return 'away'; }
  v.set(P.x, P.y + 0.5, P.z).applyMatrix4(c.matrixWorldInverse); const front = v.z < -0.5; v.applyMatrix4(c.projectionMatrix); if (!front || Math.abs(v.x) > 0.92 || v.y > 0.78 || v.y < -0.9) { L.out++; return 'out'; }
  const p = c.position, seen = [[0, 0.5, 0], [0, 1.3, 0], [0.9, 0.7, 0], [-0.9, 0.7, 0], [0, 0.7, 0.9], [0, 0.7, -0.9]].some(([x, y, z]) => {
    const d = { x: P.x + x - p.x, y: P.y + y - p.y, z: P.z + z - p.z }, l = Math.hypot(d.x, d.y, d.z); d.x /= l; d.y /= l; d.z /= l; if (l < GONE + 1.5) return true; const o = { x: p.x + d.x * GONE, y: p.y + d.y * GONE, z: p.z + d.z * GONE };
    if (F.ray(o, d, l - GONE - 1.2, Layer.WORLD | Layer.SETPIECE)) return false; D.eye = p; return D.veil.ray(o, d.x, d.y, d.z, l - GONE - 1.6, D.through) < 0; });
  if (!seen) { L.hid++; return 'hid'; } if (D.cover(p, D.yaw, D.pitch, 24, GONE) >= 0.5) { L.big++; return 'big'; } return '';
}
export const lost = (L: Look): number => (L.out + L.hid + L.away) / Math.max(1, L.n);

test('the wreck stays in sight while somebody steers it', async () => {
  const r = await eyes(), all = none(), rows: string[] = [], bad: string[] = [];
  for (const id of sites) {
    const S = none(); let worst = 0;
    for (const who of skills) for (const seed of seeds) {
      const L = none(), C = r.crash.crash, show = r.crash.show; r.start('crash-' + id, seed, true); while (!r.crash.director.veil.ready) r.crash.director.veil.work(1000); r.bot.start(who, seed * 31 + 5); let was = '', from = 0, k = 0, run = 0;
      const end = (at: string): void => { if (was && k > 4) { say(`  ${id} ${who}#${seed} ${was} ${(k / 20).toFixed(2)} s from ${from.toFixed(1)} s ${at}`); } if (was && was !== 'big') run = Math.max(run, k / 20); k = 0; };
      r.until(() => { if (C.phase === 'crash' && !C.last && !show.curtain && !C.fast && r.crash.since > 0.1 && r.g.time.frame % 3 === 0) { const P = r.g.vehicles.player.pos, q = r.camera.position, now = look(r, L); if (now !== was) { end(rowsAt); was = now; from = show.real; } if (now) { if (++k === 5) rowsAt = `wreck ${P.x.toFixed(0)},${P.y.toFixed(1)},${P.z.toFixed(0)} ground ${r.g.world.groundY(P.x, P.z).toFixed(1)} lens ${q.x.toFixed(0)},${q.y.toFixed(1)},${q.z.toFixed(0)}`; } } return C.phase === 'bill' || C.phase === 'done' || !!C.last; }, 60); end(rowsAt);
      worst = Math.max(worst, run); for (const q of Object.keys(S) as (keyof Look)[]) { S[q] += L[q]; all[q] += L[q]; }
    }
    const pct = (n: number, of = S.n) => `${((100 * n) / Math.max(1, of)).toFixed(1)}%`.padStart(6); rows.push(`${id.padEnd(20)} lost ${pct(S.out + S.hid + S.away)}  = out ${pct(S.out)} hidden ${pct(S.hid)} elsewhere ${pct(S.away)} | half covered ${pct(S.big)} | under a deck ${pct(S.deep)} | longest ${worst.toFixed(1)} s of ${S.n}`); if (lost(S) > 0.05) bad.push(rows[rows.length - 1]);
  }
  say('\n' + rows.join('\n') + `\nALL lost ${(100 * lost(all)).toFixed(2)}% = out ${all.out} hidden ${all.hid} elsewhere ${all.away}, half covered ${all.big}, of ${all.n}`); r.bot.stop(); expect(bad).toEqual([]);
}, 3_600_000);
let rowsAt = '';
/** Gwen fell off the quay at Mind the Gap and looked at blue nothing for two seconds: the wreck sank in slow motion and the lens went after it. */
test('a wreck in the water of Mind the Gap is back out at once, and the lens stays dry', async () => {
  const r = await crashRig(), C = r.crash.crash, P = r.g.vehicles.player, W = (r.g.world as any).horizon, out: string[] = []; let wet = 0;
  for (const [x, y, z] of [[-872, 9, 180], [-872, 14, 200], [-868, 5, 215], [-866, 1, 225], [-885, 1, 205], [-845, 2, 225]]) {
    r.bot.stop(); r.pad.override = null; r.start('crash-mind-the-gap', 2, true); r.bot.start('great', 7); r.until(() => C.phase === 'crash', 15); r.secs(1.5); r.bot.stop(); r.pad.override = { steer: 0.8, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; P.body.setTranslation({ x, y, z }, true); P.body.setLinvel({ x: 0, y: -3, z: 0 }, true); let sunk = 0, fell = 0, lens = 99;
    for (let i = 0; i < 240; i++) { r.frame(); const s = W.waterAt(P.pos.x, P.pos.z), q = r.camera.position, w = W.waterAt(q.x, q.z); if (s !== null && P.pos.y < s) { sunk++; fell = Math.min(fell, P.pos.y - s); wet++; } if (w !== null && q.y > w - 12) lens = Math.min(lens, q.y - w); }
    out.push(`${x},${z}: under water ${(sunk / 60).toFixed(2)} s, ${fell.toFixed(1)} m deep, lens ${lens.toFixed(1)} m above it, ends at ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)}`); expect(lens, out.at(-1)).toBeGreaterThan(0.6); expect(sunk / 60, out.at(-1)).toBeLessThan(1);
  }
  say(out.join('\n')); r.pad.override = null; expect(wet, 'somebody got wet at all').toBeGreaterThan(0);
}, 300_000);

/** The ordinary wreck camera (src/render/camera.ts) in free roam, in the car park where Ben steered blind: sixty wrecks between its pillars and under its decks. */
test('a wreck in the car park stays in the picture of the ordinary camera', async () => {
  const r = await crashRig(), g = r.g as any, F = r.g.physics, P = r.g.vehicles.player, L = none(), list: string[] = []; r.bot.stop(); r.pad.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; r.start('crash', 3); const was = g.camera, rig = new CameraRig(r.g); let seed = 5, runs = 0; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  g.camera = rig; for (let i = 0; i < 900 && runs < 60; i++) {
    const x = 72 + rnd() * 50, z = -2 + rnd() * 104, h = rnd() * 6.28, sp = 8 + rnd() * 16, y0 = [1.2, 4.6, 7.8][i % 3]; const down = F.ray({ x, y: y0, z }, { x: 0, y: -1, z: 0 }, 3, Layer.WORLD), up = F.ray({ x, y: y0, z }, { x: 0, y: 1, z: 0 }, 5, Layer.WORLD); if (!down || !up || down.dist + up.dist < 2.3 || down.dist < 0.2) continue; const y = y0 - down.dist + 0.2; if ([0, 1.57, 3.14, 4.71].some((a) => F.ray({ x, y: y + 0.6, z }, { x: Math.sin(a), y: 0, z: Math.cos(a) }, 2.6, Layer.WORLD))) continue; runs++;
    r.g.vehicles.place(P, { x, y, z }, h, sp, true); rig.mode = 'chase'; rig.cut(); for (let k = 0; k < 14; k++) { r.frame(); rig.update(1 / 60, 1 / 60, 1); } r.g.vehicles.wreck(P, 0, 'wall', 1.6); rig.mode = 'wreck'; let run = 0, most = 0, at = '';
    for (let k = 0; k < 150; k++) { P.wreckTime = 0.5; r.frame(); rig.update(1 / 60, 1 / 60, 1); r.camera.updateMatrixWorld(); if (k % 3 || k < 6) continue; const q = r.camera.position; L.n++; let why = ''; const c = P.pos; v.set(c.x, c.y + 0.5, c.z).applyMatrix4(r.camera.matrixWorldInverse); const front = v.z < -0.4; v.applyMatrix4(r.camera.projectionMatrix); if (!front || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) { why = 'out'; L.out++; } else { const d = { x: c.x - q.x, y: c.y + 0.7 - q.y, z: c.z - q.z }, l = Math.hypot(d.x, d.y, d.z); d.x /= l; d.y /= l; d.z /= l; if (l > 1.5 && F.ray({ x: q.x, y: q.y, z: q.z }, d, l - 1, Layer.WORLD)) { why = 'hid'; L.hid++; } } run = why ? run + 1 : 0; if (run > most) { most = run; at = `${why} ${(run / 20).toFixed(2)} s wreck ${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)} lens ${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)} ndc ${v.x.toFixed(2)},${v.y.toFixed(2)} kick ${(rig as any).kickV.length().toFixed(2)}`; } } if (most > 3) list.push(at);
  }
  g.camera = was; r.pad.override = null; say(`car park: ${runs} wrecks, out of the picture ${((100 * L.out) / L.n).toFixed(1)}%, hidden ${((100 * L.hid) / L.n).toFixed(1)}%\n` + list.join('\n')); expect(runs).toBeGreaterThan(30); expect((L.out + L.hid) / L.n).toBeLessThan(0.03);
}, 600_000);
