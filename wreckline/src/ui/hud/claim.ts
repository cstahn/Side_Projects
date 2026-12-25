/** TOTAL LOSS in Midnight Rush: the insurance stamps the wreck and says what it pays. Up for a second and a half, gone when the player is back on the road. */
import type { Game } from '../../core/contracts';
import { Txt, anim, commas, el } from '../dom';

export class ClaimStamp {
  readonly root = el('div', 'claim'); private sum: Txt; private word: Txt; private left = 0;
  constructor(g: Game) {
    const a = el('b', '', 'TOTAL LOSS'), b = el('strong'), c = el('span'), d = el('em', '', 'NEXT CHAIN CLIMBS x2'); this.sum = new Txt(b); this.word = new Txt(c); this.root.append(a, b, c, d);
    g.events.on('insured', (e) => { this.sum.set('+' + commas(e.sum)); this.word.set(e.cars > 0 ? `${e.word}, ${e.cars} ${e.cars === 1 ? 'CAR' : 'CARS'}` : e.word); this.left = 1.7; this.root.classList.add('on'); anim(this.root, [{ transform: 'translateX(-50%) rotate(-7deg) scale(1.9)', opacity: 0 }, { transform: 'translateX(-50%) rotate(-7deg) scale(.95)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%) rotate(-7deg)', opacity: 1 }], 240, 'cubic-bezier(.4,0,.6,1)'); g.audio.play('ui_star'); g.haptics.pulse(0.8, 70); });
    g.events.on('playerReset', () => { this.left = Math.min(this.left, 0.35); }); /* the road is free again at once */ g.events.on('runStart', () => this.hide()); g.events.on('runEnd', () => this.hide());
  }
  private hide(): void { this.left = 0; this.root.classList.remove('on'); }
  update(dt: number): void { if (this.left > 0 && (this.left -= dt) <= 0) this.hide(); }
}
