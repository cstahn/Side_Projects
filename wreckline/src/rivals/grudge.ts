/** GRUDGES: who did what to whom, how long it is remembered, and when it is paid back. One book per driver. */
import type { ActorId } from '../core/types';
import type { GrudgeRule } from './drivers';

export interface Entry { id: ActorId; /** 0..1 */ heat: number; hits: number; wrecks: number; at: number; /** has already announced itself */ told: boolean; boiling: boolean }

export class GrudgeBook {
  readonly list: Entry[] = [];
  constructor(readonly rule: GrudgeRule) {}
  clear(): void { this.list.length = 0; }
  of(id: ActorId): Entry | undefined { for (const e of this.list) if (e.id === id) return e; return undefined; }
  heat(id: ActorId): number { return this.of(id)?.heat ?? 0; }
  /** Heat that counts for revenge: nothing until the driver has had enough. */
  anger(id: ActorId): number { const e = this.of(id); return e && this.angry(e) ? e.heat : 0; }
  private angry(e: Entry): boolean { return e.heat >= this.rule.act && e.hits >= this.rule.need; }
  /** `force` as in ImpactEvent (0..3). `money`: extra heat in proportion to what was lost (the Accountant). Returns true when this was the last straw. */
  wronged(id: ActorId, now: number, force: number, wreck: boolean, money = 0): boolean {
    let e = this.of(id); if (!e) this.list.push((e = { id, heat: 0, hits: 0, wrecks: 0, at: now, told: false, boiling: false }));
    const was = this.angry(e); if (now - e.at > 0.6 || !e.hits) e.hits++; e.at = now; if (wreck) { e.wrecks++; e.hits = Math.max(e.hits, this.rule.need); }
    e.heat = Math.min(1, e.heat + (wreck ? this.rule.wreck : this.rule.hit * Math.min(2, 0.35 + force)) + money);
    if (this.angry(e) && this.rule.boil) { e.heat = 1; e.boiling = true; }
    return !was && this.angry(e);
  }
  /** Revenge landed. */
  paid(id: ActorId, wrecked: boolean): void { const e = this.of(id); if (!e) return; e.boiling = false; e.heat *= wrecked ? this.rule.left * 0.5 : this.rule.left; e.hits = 0; e.told = false; }
  tick(dt: number): void { const h = this.rule.half; if (h === Infinity) return; const k = Math.pow(0.5, dt / h); for (const e of this.list) if (!e.boiling) { e.heat *= k; if (e.heat < 0.02 && this.rule.half < 20) { e.heat = 0; e.hits = 0; } } }
  worst(): Entry | null { let b: Entry | null = null; for (const e of this.list) if (this.angry(e) && (!b || e.heat > b.heat)) b = e; return b; }
}
