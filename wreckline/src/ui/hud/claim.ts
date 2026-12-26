/** TOTAL LOSS in Midnight Rush: the insurance stamps the wreck and says what it pays. Up for a second and a half, and only while the wreck lies there: the road belongs to a car that drives. What could not be stamped by then is said in the line under the map.
 * HIT ANY CAR TO KEEP YOUR MULTIPLIER comes first: while that is still open the player steers the wreck, and the middle of the picture is theirs. The points are booked at once all the same; the stamp follows as soon as the matter is settled. */
import type { Game } from '../../core/contracts';
import { Txt, anim, commas, el } from '../dom';

export class ClaimStamp {
  readonly root = el('div', 'claim'); private sum: Txt; private word: Txt; private left = 0; /** Paid, but not stamped yet. */ private due = false;
  /** The multiplier can still be saved, and the screen says so. */ private get open(): boolean { const S = this.g.score as { chain?: { atRisk?: boolean }; offered?: boolean } | undefined; return !!S?.chain?.atRisk && S.offered !== false; }
  constructor(private g: Game, private late: (sum: string, word: string) => void = () => {}) {
    const a = el('b', '', 'TOTAL LOSS'), b = el('strong'), c = el('span'), d = el('em', '', 'NEXT CHAIN CLIMBS x2'); this.sum = new Txt(b); this.word = new Txt(c); this.root.append(a, b, c, d);
    g.events.on('insured', (e) => { this.sum.set('+' + commas(e.sum)); this.word.set(e.cars > 0 ? `${e.word}, ${e.cars} ${e.cars === 1 ? 'CAR' : 'CARS'}` : e.word); this.due = true; });
    g.events.on('playerReset', () => { if (this.due) this.late(this.sum.value, this.word.value); this.hide(); }); g.events.on('runStart', () => this.hide()); g.events.on('runEnd', () => this.hide());
  }
  private stamp(secs: number): void { const g = this.g; this.due = false; this.left = secs; this.root.classList.add('on'); anim(this.root, [{ transform: 'translateX(-50%) rotate(-7deg) scale(1.9)', opacity: 0 }, { transform: 'translateX(-50%) rotate(-7deg) scale(.95)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%) rotate(-7deg)', opacity: 1 }], 240, 'cubic-bezier(.4,0,.6,1)'); g.audio.play('ui_star'); g.haptics.pulse(0.8, 70); }
  private hide(): void { this.left = 0; this.due = false; this.root.classList.remove('on'); }
  /** quiet = a call-out is up in the middle: the stamp waits for it. */ update(dt: number, quiet = false): void { if (this.due && !quiet && !this.open) this.stamp(1.5); if (this.left > 0 && (this.left -= dt) <= 0) this.hide(); }
}
