/**
 * Test page for Crash Mode (crash-dev.html): the real game, started at a site.
 *   crash-dev.html#four-way            guide, then you drive
 *   crash-dev.html#four-way/great      the test driver plays it (clumsy, decent, great)
 *   crash-dev.html#open                the open city
 * window.__wl as everywhere, plus __wl.crash:
 *   phase('guide' | 'launch', id?)     jump there       auto('great', seed) / auto(null)
 *   until('crash', 20)                 step until that phase (or until a function is true), at most n seconds
 *   info()                             everything worth knowing as plain data
 *   For film strips: tools/shot.mjs --seq 9 --sheet 3 --every "__wl.crash.go(0.5)"      go(s) = s seconds of real time, drawn at the end
 */
import { WreckGame } from '../../game';
import { installDebug } from '../../debug/api';
import type { GameSystem } from '../../core/types';
import { CrashBot, type Skill } from './bot';
import type { CrashMode } from './run';
import '../../style.css';

(window as any).__ready = false;
const g = new WreckGame();
g.init(document.getElementById('view') as HTMLCanvasElement, () => {}).then(async () => {
  if (!g.assets.has('tanker')) try { g.assets.addPack(await (await fetch('/assets/cars_wip.bin')).arrayBuffer()); } catch (e) { console.warn('no lorries yet', e); } // the full car pack may still be in the workshop
  installDebug(g); const api = (window as any).__wl, mode = (): CrashMode => (g.modes as any).rules.pileup, bot = new CrashBot(g, mode), S = (g as any).systems as GameSystem[]; S.splice(1, 0, { id: 'crash-bot', fixedUpdate: (dt) => bot.fixedUpdate(dt) });
  api.crash = {
    get mode() { return mode(); }, phase(p: 'guide' | 'launch', id = 'four-way') { if (g.modes.view.mode !== 'pileup' || !g.playing) g.startRun('pileup', 'crash'); mode().jump(id, p === 'guide'); api.step(2); return api.crash.info(); },
    auto(k: Skill | null, seed = 7) { if (k) bot.start(k, seed); else bot.stop(); },
    go(s: number) { api.seconds(s, 'last'); return undefined; },
    until(p: string | (() => boolean), max = 20) { const f = typeof p === 'function' ? p : () => mode().phase === p; for (let i = 0; i < max * 20 && !f(); i++) api.step(3, 'none'); api.step(2); return api.crash.info(); },
    info() { const c = mode(), v = c.crash, p = g.vehicles.player; return { phase: v.phase, bill: v.bill, mult: v.mult, medal: v.medal, wrecks: c.bill.wrecks, det: { ...v.detonator }, quiet: +v.quiet.toFixed(1), since: +c.since.toFixed(1), caption: v.caption, plan: v.plan.map((q) => (q.done ? 'Y' : '-')).join(''), labels: v.labels.map((l) => l.text), pos: [p.pos.x, p.pos.y, p.pos.z].map((x) => Math.round(x * 10) / 10), speed: Math.round(p.speed), cars: g.vehicles.list.length, scale: +g.time.scale.toFixed(2), away: c.director.away, veil: { ...c.director.veil.stats, ready: c.director.veil.ready } }; },
  };
  g.toMenu(); const [id, skill] = location.hash.slice(1).split('/'); if (id) g.startRun('pileup', id === 'open' ? 'crash' : 'crash-' + id); if (skill) bot.start(skill as Skill); g.start(); (window as any).__ready = true;
}).catch((e) => { console.error(e); (window as any).__ready = true; throw e; });
