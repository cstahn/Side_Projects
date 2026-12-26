/**
 * Every vehicle through a race, an arena and a crash site, driven by the test drivers: node tools/telemetry/run.mjs roster [what] [cars...]
 *   what = race | arena | crash (default race); a race id or site id may follow after a colon: race:race-glass, crash:four-way
 */
import { rig, type Rig } from '../../tests/modes-kit';
import { crashRig, playSite } from '../../tests/crash-kit';
import { CARS } from '../../src/tasks/economy';
import { HERO_IDS } from '../../src/vehicle/defs';

const f = (x: number, n = 1): string => x.toFixed(n);
interface Seen { stuck: number; worst: number; dist: number; top: number; where: string; wrecks: number; resets: number }

/** Plays one event to its results and writes down what went wrong on the way. */
async function play(car: string, mode: 'race' | 'arena', id: string, style: 'racer' | 'wrecker'): Promise<{ r: Rig; s: Seen }> {
  const r = await rig(5), g = r.g;
  (g.vehicles as unknown as { setPlayerCar(id: string): void }).setPlayerCar(car);
  g.save.d.level = CARS.find((x) => x.id === car)?.level ?? 1;
  r.bot(style, 7); r.start(mode, id);
  const from = r.log.length, s: Seen = { stuck: 0, worst: 0, dist: 0, top: 0, where: '', wrecks: 0, resets: 0 }; let still = 0;
  for (let i = 0; i < 60 * 330 && r.modes.view.phase !== 'results'; i++) {
    r.frame(); const p = g.vehicles.player;
    if (r.modes.view.phase !== 'play') continue;
    s.dist += p.speed / 60; s.top = Math.max(s.top, p.speed);
    if (p.speed < 2 && !p.wrecked) { still += 1 / 60; s.stuck += 1 / 60; if (still > s.worst) { s.worst = still; s.where = `${Math.round(p.pos.x)},${Math.round(p.pos.z)}`; } } else still = 0;
  }
  const log = r.log.slice(from); s.wrecks = log.filter((x) => x.k === 'playerWrecked').length; s.resets = log.filter((x) => x.k === 'playerReset').length;
  r.bot(null); return { r, s };
}
const standing = (s: Seen): string => `standing ${f(s.stuck)} s (longest ${f(s.worst)}${s.worst > 1 ? ' at ' + s.where : ''})`;

async function race(car: string, id: string): Promise<string> {
  const t0 = Date.now(), { r, s } = await play(car, 'race', id, 'racer'), V = r.modes.view, t = V.timeUsed;
  return `${car.padEnd(12)} ${id} place ${r.modes.result?.place ?? '-'} of ${V.racers} in ${f(t, 0)} s, ${f((s.dist / Math.max(1, t)) * 3.6, 0)} km/h, top ${f(s.top * 3.6, 0)}, wrecks ${s.wrecks}, put back ${s.resets}, ${standing(s)} [${Math.round((Date.now() - t0) / 1000)} s]`;
}
async function arena(car: string, id: string): Promise<string> {
  const { r, s } = await play(car, 'arena', id, 'wrecker'), res = r.modes.result;
  return `${car.padEnd(12)} ${id} place ${res?.place ?? '-'}, ${res?.score ?? 0} points, ${res?.wrecks ?? 0} wrecks, wrecked ${s.wrecks}, put back ${s.resets}, ${standing(s)}`;
}
async function crash(car: string, id: string): Promise<string> {
  const r = await crashRig(); (r.g.vehicles as unknown as { setPlayerCar(id: string): void }).setPlayerCar(car); const out: string[] = [];
  for (const [skill, seed] of [['decent', 1], ['decent', 2], ['great', 1]] as const) { const p = await playSite(id, skill, { seed }); out.push(`${skill} $${f(p.bill / 1e6, 0)}M medal ${p.medal} (${p.wrecks} wrecks, x${p.mult}, hit at ${f(p.launch)} s${p.missed ? ', MISSED' : ''})`); }
  return `${car.padEnd(12)} ${id}: ${out.join(' | ')}`;
}
export default async function main([what = 'race', ...cars]: string[]): Promise<void> {
  const [k, id] = what.split(':'), list = cars.length ? cars : [...HERO_IDS];
  for (const c of list) console.log(k === 'crash' ? await crash(c, id ?? 'four-way') : k === 'arena' ? await arena(c, id ?? 'arena-bowl') : await race(c, id ?? 'race-glass'));
}
