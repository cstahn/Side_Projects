import './core/guard-on'; // before every other file: some of them ask at once how much memory they may spend
import '@fontsource/anton/latin-400.css';
import { WreckGame } from './game';
import { installDebug } from './debug/api';
import { browserEnv, guard, BEAT } from './core/guard';
import { againButton, infoOn, infoPanel, lostNote, plainPage, titleLine } from './core/guard-view';
import { keepNote, noteOf, payNote } from './core/lastrun';
import { startBackup } from './core/native';
import { commas } from './ui/dom';
import { budget } from './core/tier';
import './style.css';

declare const __VERSION__: string;
(window as any).__ready = false; const born = Date.now(), store = browserEnv('').store;
const el = (id: string) => document.getElementById(id)!, boot = el('boot'), bar = el('bar');
const type = document.fonts?.load('44px Anton').catch(() => []).finally(() => boot.classList.add('type')); // no jump from a stand-in font

/** The run so far, in a line of its own: small, because it is written every few seconds. Once the run is over and in the save, the line goes. */
let noted = false; const note = (g: WreckGame): void => { if (g.playing) { const n = noteOf(g); if (n) { keepNote(store, n); noted = true; } } else if (noted) { noted = false; g.save.flush(); keepNote(store, null); } };
/** The title has been reached. */ let up = false;
/**
 * Tells the guard what goes on, so that the next page knows if this one is killed: every few seconds, at every tap on a button (before the button does anything), at every start of a run.
 * Hidden or closed, the page ends properly; what it was doing is saved, because iOS throws hidden pages away.
 */
function watch(g: WreckGame): void {
  const say = (): void => { if (up) guard.doing(!g.playing ? `on ${g.ui.screen}` : `${g.paused ? 'paused in' : 'playing'} ${(g.modes as { event?: { id: string } }).event?.id ?? g.modes.view.mode}`); }; g.events.on('runStart', say);
  setInterval(() => { if (document.hidden) return; say(); guard.beat(g.playing && !g.paused); note(g); }, BEAT); document.addEventListener('visibilitychange', () => { if (document.hidden) note(g); });
  addEventListener('click', (e) => { const b = (e.target as Element | null)?.closest?.('#ui button'); if (!b) return; guard.tapped((b.querySelector('.play-t, .lbl, .word-t') ?? b).textContent?.trim() || b.getAttribute('aria-label') || 'a button'); setTimeout(say, 0); }, true);
}
/** iOS may take the graphics away, most often in the background. Nothing can be drawn then: the run so far is saved, somebody says so, and the page starts again when the graphics are back. Twice at most by itself: after that somebody has to ask for it. Also while loading. */
function comeBack(g: WreckGame, view: HTMLCanvasElement): void {
  let gone = false, off = false; const again = (): void => { if (off) return; off = true; guard.reloads(); location.reload(); };
  view.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); if (gone) return; gone = true; if (g.playing) g.setPaused(true); try { note(g); g.save.flush(); } catch (x) { console.warn(x); } guard.lost(document.hidden);
    const alone = guard.mayReload; lostNote(alone ? null : again); if (!alone) return; view.addEventListener('webglcontextrestored', () => { if (!document.hidden) again(); }); /* hidden: the clock below, once somebody looks */ let waited = 0; setInterval(() => { if (!document.hidden && ++waited > 5) again(); }, 1000);
  });
}
async function start(): Promise<void> {
  await startBackup(); // before anything reads a save
  const g = new WreckGame(), view = el('view') as HTMLCanvasElement; watch(g); comeBack(g, view); await g.init(view, (p, what) => { bar.style.transform = `scaleX(${p})`; guard.doing('loading: ' + what); });
  installDebug(g); g.toMenu(); const paid = payNote(store, g.save, born); g.ui.show('title'); await Promise.race([type, new Promise((ok) => setTimeout(ok, 1500))]); /* the signs of the crash sites are painted with it */ guard.doing('loading: last things'); g.prime(); await Promise.race([(g.fx as unknown as { ready?: Promise<void> }).ready, new Promise((ok) => setTimeout(ok, 4000))]); /* smoke and fire */ guard.doing('loading: shaders'); await g.warm(); g.start(); up = true; guard.doing('on title'); console.info(`TOTAL LOSS CLUB ${__VERSION__}`);
  titleLine([guard.news(budget.phone), paid ? `Your last run is counted${paid.scrap > 0 ? `: ${commas(paid.scrap)} scrap` : ''}.` : ''].filter(Boolean).join(' ')); infoOn(g, __VERSION__);
  requestAnimationFrame(() => { boot.classList.add('gone'); setTimeout(() => boot.remove(), 500); (window as any).__ready = true; });
}
const go = (): void => { start().catch((e) => { console.error(e); el('msg').textContent = 'Something broke while loading: ' + (e?.message ?? e); if (!document.getElementById('lostpic')) againButton(el('msg')); (window as any).__ready = true; throw e; }); };
addEventListener('pagehide', () => guard.leave()); addEventListener('pageshow', () => { if (!document.hidden) guard.back(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) guard.leave(); else guard.back(); });
if (guard.stuck) { if (/[?&]info\b/.test(location.search)) infoPanel(null, __VERSION__); plainPage(() => { (window as any).__ready = false; guard.retry(); go(); }); (window as any).__ready = true; } else go();
