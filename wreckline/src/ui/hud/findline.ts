/** The hunt (tasks/hunt.ts): a find is near. One quiet line at the edge of the picture: which way, what it is called, how far, and whether it lies above or below. */
import type { Game } from '../../core/contracts';
import type { Near } from '../../tasks/hunt';
import { Flag, Txt, el, svg, title } from '../dom';
import { bearing, distanceText } from './arrow';

export class FindLine {
  readonly root = el('div', 'findl'); private on = new Flag(this.root, 'on'); private a = svg('<svg viewBox="-12 -12 24 24"><path d="M0 -10L8 8L0 3.500L-8 8Z"/></svg>'); private n: Txt; private d: Txt; private deg = 0;
  constructor() { const n = el('b'), d = el('span'); this.root.append(this.a, el('div', '', n, d)); this.n = new Txt(n); this.d = new Txt(d); }
  get up(): boolean { return this.on.on; }
  /** A few times a second. `room`: nothing else needs the place. */
  update(g: Game, room: boolean): void {
    const q = room ? (g.tasks as unknown as { collect?: { hunt?: { near: Near | null } } }).collect?.hunt?.near ?? null : null; this.on.set(!!q); if (!q) return;
    let to = (bearing(g, q.item.pos) * 180) / Math.PI; to += Math.round((this.deg - to) / 360) * 360; /* the short way round */ this.deg = to; this.a.style.transform = `rotate(${to.toFixed(0)}deg)`;
    this.n.set(title(q.name)); this.d.set(`${distanceText(q.dist, g.settings.v.units === 'mph').toLowerCase()}${q.up > 3.5 ? ', up above you' : q.up < -3.5 ? ', down below' : ''}`);
  }
}
