/**
 * Free roam: something to do. One suggestion at a time: the nearest race start, crash site or find the player has not been to, how far it is, and one
 * button that sets it as the goal. The first one ever comes after three seconds, the next ones when a job is over or nothing has been on offer for 25
 * seconds. It stays for eight seconds and nothing takes its place. Whoever lets them pass sees them less and less often.
 */
import type { Game, Goal } from '../../core/contracts';
import { hidden, siteCards, starts } from '../places';
import { Flag, anim, el, key, title } from '../dom';
import { distanceText } from './arrow';

const BIT = 1 << 28, STAY = 8, EVERY = 25, RARE = 200, WHAT = { race: 'A race starts', site: 'A crash site,', billboard: 'A billboard to break,', gate: 'A gate to break,', jump: 'A big jump,' } as const;
export class Suggest {
  readonly root = el('button', 'offer sugg'); private key = el('kbd'); private on: Flag; private goal: Goal | null = null; private what = ''; private left = 0; /** The nearest the car has been to it. */ private least = 1e9; private idle = 0; private every = EVERY; private worked = false; private fresh = false; /** Not the same one twice. */ private told = new Set<string>();
  /** What the low line says while the button is up. */ title = ''; line = '';
  constructor(private g: Game, private taken: () => void) {
    this.root.type = 'button'; this.root.tabIndex = -1; this.root.append(el('span', 'of-t', el('span', 'lbl', 'DRIVE THERE')), this.key); this.on = new Flag(this.root, 'on');
    this.root.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.take(); });
  }
  get up(): boolean { return this.on.on; }
  setKey(k: string): void { this.key.textContent = key(k); this.key.classList.toggle('off', !k); }
  take(): void { const q = this.goal; if (!this.up || !q) return; this.end(); this.every = EVERY; this.g.modes.setGoal?.(q); this.taken(); }
  private end(): void { this.on.set(false); this.goal = null; this.title = this.line = ''; this.idle = 0; }
  reset(): void { this.end(); this.worked = false; }
  /** A few times a second. `job`: one is running. `offer`: something can be taken right here. `hold`: the place is needed for a moment (a pink sign, a wreck), the eight seconds wait. */
  update(dt: number, job: boolean, offer: boolean, hold: boolean): void {
    const g = this.g, v = g.modes.view, d = g.save.d; if (v.mode !== 'roam' || v.timeLeft !== null || v.race || v.crash || v.phase !== 'play') { this.reset(); return; }
    if (job || g.modes.goal) { if (this.up) this.end(); this.idle = 0; this.worked = job; return; }
    if (this.up) { const q = this.goal!, m = Math.hypot(q.pos.x - g.vehicles.player.pos.x, q.pos.z - g.vehicles.player.pos.z); this.least = Math.min(this.least, m); if (m > this.least + 90) { this.end(); return; } /* driven past it: gone, and no hard feelings */ if (hold) return; if ((this.left -= dt) > 0) this.tell(); else { this.end(); this.every = this.fresh ? EVERY : Math.min(RARE, this.every * 2); } return; }
    if (this.worked) { this.worked = false; this.idle = this.every - 4; } if (offer) { this.idle = 0; return; } if (hold) return;
    const first = !(d.tutorial & BIT); if ((this.idle += dt) < (first ? 3 : this.every)) return; const q = this.nearest(); if (!q) { this.idle = 0; this.told.clear(); return; }
    this.goal = q; this.least = 1e9; this.told.add(q.kind + q.id); this.left = STAY; this.fresh = first; this.tell(); this.on.set(true); if (first) { d.tutorial |= BIT; g.save.touch(); } anim(this.root, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240);
  }
  /** What lies ahead counts as nearer, and a race or a crash beats a find next to it. */
  private nearest(): Goal | null {
    const g = this.g, d = g.save.d, me = g.vehicles.player; let best: Goal | null = null, bd = 1e9;
    const look = (kind: Goal['kind'], id: string, name: string, pos: Goal['pos'], more: number, what: string) => { const x = pos.x - me.pos.x, z = pos.z - me.pos.z, m = Math.hypot(x, z); if (m < 120 || m > 1500 || this.told.has(kind + id)) return; const k = m * ((x * me.fwd.x + z * me.fwd.z) / m > 0.3 ? 1 : 3) + more; if (k < bd) { bd = k; best = { kind, id, name, pos }; this.what = what; } };
    for (const s of starts(g)) if (s.open && s.type !== 'duel' && !d.events[s.id]) look('race', s.id, s.name, s.pos, 0, WHAT.race); for (const s of siteCards(g)) if (s.open && s.pos && !s.visited) look('site', s.id, s.name, s.pos, 0, WHAT.site);
    for (const h of hidden(g)) if (!d.found.includes(h.id)) look('find', h.id, h.name ?? { billboard: 'Billboard', gate: 'Gate', jump: 'Jump' }[h.kind], h.pos, 400, WHAT[h.kind]); return best;
  }
  private tell(): void {
    const q = this.goal!, me = this.g.vehicles.player, x = q.pos.x - me.pos.x, z = q.pos.z - me.pos.z, d = Math.hypot(x, z), ahead = x * me.fwd.x + z * me.fwd.z > d * 0.7;
    this.title = title(q.name); this.line = `${this.what} ${distanceText(d, this.g.settings.v.units === 'mph').toLowerCase()} ${ahead ? 'ahead' : 'away'}`;
  }
}
