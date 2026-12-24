/** The finish line: for two seconds nothing else matters. The place, huge, and how close it was. The rest of the display steps aside. */
import type { Game } from '../../core/contracts';
import { el, title, Txt } from '../dom';

const TAIL = ['ST', 'ND', 'RD'];
export class Finish {
  readonly root = el('div', 'fin'); private n: Txt; private t: Txt; private s: Txt; private left = 0;
  constructor(private g: Game, private hud: HTMLElement) {
    const n = el('b'), t = el('sup'), s = el('span', 'fin-s'); this.n = new Txt(n); this.t = new Txt(t); this.s = new Txt(s); this.root.append(el('div', 'fin-p', el('i', 'fin-bar'), el('div', 'fin-n', n, t)), s);
    g.events.on('raceFinish', (e) => { if (e.v === g.vehicles.player) this.show(e.place); }); for (const k of ['runStart', 'runEnd'] as const) g.events.on(k, () => this.hide());
  }
  private show(place: number): void {
    const S = this.g.modes.view.standings, me = S.find((x) => x.you), rival = S.find((x) => !x.you && x.place === (place === 1 ? 2 : place - 1)), gap = rival ? Math.abs((rival.gap ?? 0) - (me?.gap ?? 0)) : 0;
    this.n.set(String(place)); this.t.set(TAIL[place - 1] ?? 'TH'); this.s.set(rival ? `${gap > 0.05 ? gap.toFixed(1) + ' s ' : ''}${place === 1 ? (gap > 0.05 ? 'ahead of' : 'Ahead of') : gap > 0.05 ? 'behind' : 'Behind'} ${title(rival.name)}` : '');
    this.root.className = `fin on ${place === 1 ? 'gold' : place <= 3 ? 'podium' : 'home'}`; this.hud.classList.add('is-done'); this.hud.parentElement?.classList.add('is-done-touch'); this.left = 6;
  }
  hide(): void { if (!this.left) return; this.left = 0; this.root.className = 'fin'; this.hud.classList.remove('is-done'); this.hud.parentElement?.classList.remove('is-done-touch'); }
  update(realDt: number): void { if (this.left > 0 && (this.left -= realDt) <= 0) { this.left = 1; this.hide(); } }
}
