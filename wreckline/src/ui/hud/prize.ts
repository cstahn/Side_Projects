/** A vehicle has just become yours, in the middle of the drive: its name, big, and what it can do. In the lane under the arrow, above the car, for four seconds. */
import { Txt, anim, el } from '../dom';
import { icon } from '../icons';

export class Prize {
  readonly root = el('div', 'prize'); private name: Txt; private line: Txt; private left = 0; private next: [string, string][] = [];
  constructor() { const b = el('b'), s = el('span'); this.name = new Txt(b); this.line = new Txt(s); this.root.append(icon('car'), el('div', '', el('small', '', 'YOURS NOW'), b, s)); }
  show(name: string, line: string): void { if (this.left > 0) { this.next.push([name, line]); return; } this.name.set(name.toUpperCase()); this.line.set(line); this.left = 4; const T = 'translateX(-50%) '; anim(this.root, [{ transform: T + 'scale(1.5)', opacity: 0 }, { transform: T + 'scale(.98)', opacity: 1, offset: 0.07 }, { transform: T + 'scale(1)', opacity: 1, offset: 0.1 }, { transform: T + 'scale(1)', opacity: 1, offset: 0.93 }, { transform: T + 'translateY(6px)', opacity: 0 }], 4000, 'ease-out', 'both'); }
  get on(): boolean { return this.left > 0; }
  reset(): void { this.left = 0; this.next.length = 0; for (const a of this.root.getAnimations?.() ?? []) a.cancel(); }
  update(dt: number): void { if (this.left > 0 && (this.left -= dt) <= 0) { for (const a of this.root.getAnimations?.() ?? []) a.cancel(); const n = this.next.shift(); if (n) this.show(...n); } }
}
