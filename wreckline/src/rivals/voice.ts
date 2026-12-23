/**
 * VOICES: short lines that say who just did what. Shown as toasts, and kept in a small feed for the HUD or commentary.
 * One driver at a time, never two lines on top of each other, never the same line twice in one event.
 */
import type { Game } from '../core/contracts';
import type { Driver, Say } from './drivers';

export interface FeedItem { t: number; key: string; name: string; color: number; kind: Say; text: string }
/** Important lines may push in; small talk waits its turn. */
const WEIGHT: Record<Say, number> = { start: 2, pass: 1, hitYou: 1, gotHit: 1, grudge: 3, revenge: 3, oops: 1, shortcut: 1, wrecked: 3, back: 0, win: 4, lose: 2, challenge: 3, follow: 4, here: 4, wait: 4, gone: 3, no: 3, beaten: 4, unbeaten: 4, trick: 1 };

export class Voices {
  /** Newest last, at most 12. */ readonly feed: FeedItem[] = [];
  private quiet = 0; private own = new Map<string, number>(); private used = new Map<string, number>(); private clock = 0;
  constructor(private g: Game) {}
  reset(): void { this.feed.length = 0; this.quiet = 0; this.clock = 0; this.own.clear(); this.used.clear(); }
  tick(dt: number): void { this.clock += dt; if (this.quiet > 0) this.quiet -= dt; }
  /**
   * near = metres to the player; far-off small talk is not heard. `lead` replaces the name on the big line, for news such as "MOOSE EJECTED".
   */
  say(d: Driver, kind: Say, near: number, lead?: string, tone: 'good' | 'bad' | 'info' = 'info'): boolean {
    const w = WEIGHT[kind], L = d.says[kind]; if (!L?.length) return false;
    if (near > (w >= 3 ? 220 : 75) && w < 4) return false;
    if (this.quiet > (w >= 3 ? 1.2 : 0)) return false; const mine = this.own.get(d.key) ?? -99; if (this.clock - mine < (w >= 3 ? 2.5 : 11)) return false;
    let i = Math.floor(this.g.rng.next() * L.length); const fresh = (n: number): boolean => { const t = this.used.get(d.key + L[n]); return t === undefined || (this.g.modes?.view?.mode === 'roam' && this.clock - t > 300); }; let n = 0; while (n < L.length && !fresh(i)) { i = (i + 1) % L.length; n++; } if (n === L.length) return false; /* nobody says the same thing twice in one event */ this.used.set(d.key + L[i], this.clock);
    this.own.set(d.key, this.clock); this.quiet = 3.4 - w * 0.2;
    if (this.feed.length > 11) this.feed.shift(); this.feed.push({ t: this.clock, key: d.key, name: d.name, color: d.color, kind, text: L[i] });
    this.g.events.emit('toast', { text: lead ?? d.name.toUpperCase(), sub: L[i], tone }); return true;
  }
}
