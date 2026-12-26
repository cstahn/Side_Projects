/** The page about the finds, over the map: the four districts, how many are found, what is still missing there, and the three prizes of each. What is won can be put on the car right here. */
import type { Page, Hunt, PrizeKind } from '../../tasks/hunt';
import { btn, el, title } from '../dom';
import { icon } from '../icons';
import { DISTRICT } from '../palette';
import { distanceText } from '../hud/arrow';
import type { Shell } from './common';
import '../css/hunt.css';

const LEFT = [['billboard', 'billboard', 'billboards'], ['gate', 'gate', 'gates'], ['jump', 'big jump', 'big jumps'], ['secret', 'secret place', 'secret places']] as const;
const WHAT: Record<PrizeKind, string> = { paint: 'Paint', horn: 'Horn', big: 'Something big' };
export class HuntPage {
  readonly root = el('div', 'map-h off'); private grid = el('div', 'hu-g'); private foot = el('p');
  constructor(private sh: Shell) {
    this.root.append(el('div', 'hu-b', this.foot, btn({ cls: 'btn nav hu-x', icon: icon('map'), label: 'BACK TO THE MAP', act: () => { this.open(false); sh.sound('back'); } })), this.grid);
    this.foot.textContent = 'Finds are the ? on the map. After ten in a district the map shows all of them there.';
  }
  private get hunt(): Hunt | undefined { return (this.sh.g.tasks as unknown as { collect?: { hunt?: Hunt } }).collect?.hunt; }
  open(on: boolean): void { this.root.classList.toggle('off', !on); this.root.parentElement?.classList.toggle('hunting', on); if (on) { this.fill(); this.root.querySelector<HTMLElement>('.hu-x')?.dispatchEvent(new Event('keep', { bubbles: true })); } }
  private fill(): void { const H = this.hunt; this.grid.replaceChildren(...(H ? H.book().map((p) => this.card(H, p)) : [])); }
  private card(H: Hunt, p: Page): HTMLElement {
    const sh = this.sh, g = sh.g, bar = el('i'), line = el('div', 'bar', bar), e = el('div', 'hu-c', el('div', 'hu-n', el('b', '', p.name), el('span', '', el('strong', '', String(p.found)), ` of ${p.total}`)), line); e.style.setProperty('--n', DISTRICT[p.id]?.neon ?? '#fff'); bar.style.transform = `scaleX(${p.total ? p.found / p.total : 0})`;
    for (const q of p.prizes.slice(0, 2)) if (q.need < p.total) { const t = el('u'); t.style.left = `${(100 * q.need) / p.total}%`; line.append(t); }
    for (const q of p.prizes) {
      const text = el('span', 'hu-t', el('small', '', q.won ? WHAT[q.kind] : `${WHAT[q.kind]} at ${q.need}`), el('b', '', q.won || q.kind !== 'big' ? q.name : 'Very big. Very silly'));
      e.append(q.won ? btn({ cls: 'btn nav hu-p won' + (q.on ? ' on' : ''), act: () => { if (H.use(p.id, q.kind)) { sh.sound(q.kind === 'horn' ? 'tap' : 'buy'); this.fill(); } } }, text, el('em', '', q.on ? 'ON' : q.kind === 'paint' ? 'SPRAY' : 'USE')) : el('div', 'hu-p', text, el('em', '', `${p.found}/${q.need}`)));
    }
    const left = LEFT.filter(([k]) => p.left[k] > 0).map(([k, one, more]) => `${p.left[k]} ${p.left[k] === 1 ? one : more}`), next = p.found < p.total ? H.next(p.id, g.vehicles.player.pos) : null;
    e.append(el('p', '', left.length ? `Still open: ${left.join(', ')}` : 'All found. Nobody saw you.')); if (next && sh.canDrive) e.append(btn({ cls: 'btn nav hu-go', label: `DRIVE TO NEXT: ${distanceText(Math.hypot(next.pos.x - g.vehicles.player.pos.x, next.pos.z - g.vehicles.player.pos.z), g.settings.v.units === 'mph')}`, aria: `Drive to the next find in ${p.name}`, act: () => sh.drive({ kind: 'find', id: next.id, name: title(next.name ?? { billboard: 'Billboard', gate: 'Gate', jump: 'Big jump' }[next.kind]), pos: next.pos }) })); return e;
  }
}
