import '@fontsource/anton/latin-400.css';
import { WreckGame } from './game';
import { installDebug } from './debug/api';
import { startBackup } from './core/native';
import './style.css';

declare const __VERSION__: string;
(window as any).__ready = false;
const el = (id: string) => document.getElementById(id)!, boot = el('boot'), bar = el('bar');
const type = document.fonts?.load('44px Anton').catch(() => []).finally(() => boot.classList.add('type')); // no jump from a stand-in font

async function start(): Promise<void> {
  await startBackup(); // before anything reads a save
  const g = new WreckGame(); await g.init(el('view') as HTMLCanvasElement, (p) => { bar.style.transform = `scaleX(${p})`; });
  const view = el('view'); view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); g.save.flush(); }); view.addEventListener('webglcontextrestored', () => location.reload()); // iOS may take the graphics away in the background
  installDebug(g); g.toMenu(); g.ui.show('title'); await Promise.race([type, new Promise((ok) => setTimeout(ok, 1500))]); /* the signs of the crash sites are painted with it */ g.prime(); await Promise.race([(g.fx as unknown as { ready?: Promise<void> }).ready, new Promise((ok) => setTimeout(ok, 4000))]); /* smoke and fire */ await g.gfx.warm(); g.start(); console.info(`TOTAL LOSS CLUB ${__VERSION__}`);
  requestAnimationFrame(() => { boot.classList.add('gone'); setTimeout(() => boot.remove(), 500); (window as any).__ready = true; });
}
start().catch((e) => { console.error(e); el('msg').textContent = 'Something broke while loading: ' + (e?.message ?? e); (window as any).__ready = true; throw e; });
