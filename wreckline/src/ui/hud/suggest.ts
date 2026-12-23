/**
 * The first free roam ever: one suggestion, once. The nearest start line or crash site, what it is and how far, and one button that sets it as the goal.
 * After ten seconds, or as soon as anything else asks for the player, it is gone for good (bit 28 of save.d.tutorial).
 */
import type { Game, Goal } from '../../core/contracts';
import { siteCards, starts } from '../places';
import { Flag, anim, el } from '../dom';
import { distanceText } from './arrow';

const BIT = 1 << 28;
export class Suggest {
  readonly root = el('button', 'offer sugg'); private key = el('kbd'); private on: Flag; private goal: Goal | null = null; private left = 0; private wait = 0;
  /** What the low line says while the button is up. */ title = ''; line = '';
  constructor(private g: Game, private taken: () => void) {
    this.root.type = 'button'; this.root.tabIndex = -1; this.root.append(el('span', 'of-t', el('span', 'lbl', 'DRIVE THERE')), this.key); this.on = new Flag(this.root, 'on');
    this.root.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.take(); });
  }
  get up(): boolean { return this.on.on; }
  setKey(k: string): void { this.key.textContent = k; this.key.classList.toggle('off', !k); }
  take(): void { const q = this.goal; if (!this.up || !q) return; this.end(); this.g.modes.setGoal?.(q); this.taken(); }
  private end(): void { this.on.set(false); this.goal = null; this.title = this.line = ''; const d = this.g.save.d; if (!(d.tutorial & BIT)) { d.tutorial |= BIT; this.g.save.touch(); } }
  reset(): void { this.wait = 0; if (this.up) { this.on.set(false); this.goal = null; this.title = this.line = ''; } }
  /** A few times a second. `busy`: somebody else wants the player. */
  update(dt: number, busy: boolean): void {
    const g = this.g, v = g.modes.view; if (g.save.d.tutorial & BIT) { if (this.up) this.end(); return; }
    if (v.mode !== 'roam' || v.timeLeft !== null || v.race || v.phase !== 'play') { this.reset(); return; }
    if (this.up) { if (busy || g.modes.goal || (this.left -= dt) <= 0) this.end(); else this.tell(); return; }
    if (g.modes.goal) { this.end(); return; } if (busy || g.vehicles.player.wrecked || (this.wait += dt) < 3) return;
    const me = g.vehicles.player, near: { q: Goal; d: number }[] = [], add = (q: Goal) => { const x = q.pos.x - me.pos.x, z = q.pos.z - me.pos.z, d = Math.hypot(x, z), ahead = (x * me.fwd.x + z * me.fwd.z) / (d || 1); if (d > 120 && d < 1500) near.push({ q, d: d * (ahead > 0.3 ? 1 : 1.6) }); };
    for (const s of starts(g)) if (s.open && s.type !== 'duel') add({ kind: 'race', id: s.id, name: s.name, pos: s.pos }); for (const s of siteCards(g)) if (s.open && s.pos) add({ kind: 'site', id: s.id, name: s.name, pos: s.pos });
    near.sort((a, b) => a.d - b.d); if (!near.length) { this.wait = 0; return; } this.goal = near[0].q; this.left = 10; this.tell(); this.on.set(true); anim(this.root, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240);
  }
  private tell(): void {
    const q = this.goal!, me = this.g.vehicles.player, x = q.pos.x - me.pos.x, z = q.pos.z - me.pos.z, d = Math.hypot(x, z), ahead = x * me.fwd.x + z * me.fwd.z > d * 0.7;
    this.title = q.name; this.line = `${q.kind === 'race' ? 'A race starts' : 'A crash site,'} ${distanceText(d, this.g.settings.v.units === 'mph')} ${ahead ? 'ahead' : 'away'}`;
  }
}
