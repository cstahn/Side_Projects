import { WreckGame } from './game';
import { installDebug } from './debug/api';
import './style.css';

declare const __VERSION__: string;
(window as any).__ready = false;
const canvas = document.getElementById('view') as HTMLCanvasElement, boot = document.getElementById('boot')!, bar = document.getElementById('bar')!, g = new WreckGame();
g.init(canvas, (p) => { bar.style.transform = `scaleX(${p})`; }).then(() => {
  installDebug(g); g.toMenu(); g.ui.show('title'); g.start(); requestAnimationFrame(() => { boot.classList.add('gone'); setTimeout(() => boot.remove(), 500); (window as any).__ready = true; }); console.info(`WRECKLINE ${__VERSION__}`);
}).catch((e) => { console.error(e); const m = document.getElementById('msg')!; m.textContent = 'Something broke while loading: ' + (e?.message ?? e); (window as any).__ready = true; throw e; });
