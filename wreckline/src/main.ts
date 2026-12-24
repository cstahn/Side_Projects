import '@fontsource/anton/latin-400.css';
import { WreckGame } from './game';
import { installDebug } from './debug/api';
import { startBackup } from './core/native';
import './style.css';

declare const __VERSION__: string;
(window as any).__ready = false;
const el = (id: string) => document.getElementById(id)!, boot = el('boot'), bar = el('bar');
const type = document.fonts?.load('44px Anton').catch(() => []).finally(() => boot.classList.add('type')); // no jump from a stand-in font

/** iOS may take the graphics away, most often in the background. Nothing can be drawn then: the run so far is counted and saved, somebody says so, and the page starts again when the graphics are back. Also while loading. */
function comeBack(g: WreckGame, view: HTMLCanvasElement): void {
  let gone = false; const again = (): void => { try { if (g.playing) g.endRun(); g.save.flush(); } catch (e) { console.warn(e); } location.reload(); };
  view.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); if (gone) return; gone = true; if (g.playing) g.setPaused(true); g.save.flush();
    const note = document.createElement('div'); note.className = 'lostpic'; note.textContent = 'One moment, the picture is coming back.'; document.body.append(note);
    let waited = 0; setInterval(() => { if (!document.hidden && ++waited > 5) again(); }, 1000);
  });
  view.addEventListener('webglcontextrestored', again);
}
async function start(): Promise<void> {
  await startBackup(); // before anything reads a save
  const g = new WreckGame(), view = el('view') as HTMLCanvasElement; comeBack(g, view); await g.init(view, (p) => { bar.style.transform = `scaleX(${p})`; });
  installDebug(g); g.toMenu(); g.ui.show('title'); await Promise.race([type, new Promise((ok) => setTimeout(ok, 1500))]); /* the signs of the crash sites are painted with it */ g.prime(); await Promise.race([(g.fx as unknown as { ready?: Promise<void> }).ready, new Promise((ok) => setTimeout(ok, 4000))]); /* smoke and fire */ await g.gfx.warm(); g.start(); console.info(`TOTAL LOSS CLUB ${__VERSION__}`);
  requestAnimationFrame(() => { boot.classList.add('gone'); setTimeout(() => boot.remove(), 500); (window as any).__ready = true; });
}
start().catch((e) => { console.error(e); el('msg').textContent = 'Something broke while loading: ' + (e?.message ?? e); (window as any).__ready = true; throw e; });
