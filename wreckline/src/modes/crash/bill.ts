/** The bill: what broke, what it costs, how it reads on the till receipt. Plain numbers, no game objects. */
import { BILL, PRICE } from './prices';
import { ITEM, PIECE } from './officer';

interface Row { text: string; n: number; amount: number }
export class Bill {
  /** Before the multiplier. */ raw = 0; mult = 1; wrecks = 0; heavies = 0; props = 0; blasts = 0; pieces = 0; bonus = 0; /** Paid on top so that a plan followed to the end is worth silver. */ round = 0; private rows = new Map<string, Row>(); private pay = 0;
  get total(): number { return Math.round(this.raw * this.mult) + this.bonus + this.round; }
  clear(): void { this.raw = this.wrecks = this.heavies = this.props = this.blasts = this.pieces = this.bonus = this.round = this.pay = 0; this.mult = 1; this.rows.clear(); }
  private add(key: string, text: string, price: number, n = 1): number { const amount = Math.round(price * BILL.all); let r = this.rows.get(key); if (!r) this.rows.set(key, (r = { text, n: 0, amount: 0 })); r.n += n; r.amount += amount; this.raw += amount; return amount; }
  /** Returns the price on the tag. */
  car(def: string, heavy: boolean, share = 1): number { const p = Math.round(((PRICE[def] ?? 50_000) * share * (1 + BILL.inflation * this.wrecks)) / 1000) * 1000; this.wrecks++; if (heavy) this.heavies++; return this.add(def, ITEM[def] ?? 'Vehicles, assorted', p); }
  /** Hit once more, by hand. */
  again(def: string): number { return this.add('again', 'Hit again, to be sure', Math.round(((PRICE[def] ?? 50_000) * BILL.again) / 1000) * 1000); }
  prop(value: number, force: number, glass: boolean): number { this.props++; return this.add(glass ? 'glass' : 'prop', glass ? 'Glass, per pane' : 'Street furniture', Math.round(value * BILL.prop * force)); }
  paint(speed: number): void { this.add('paint', 'Paintwork', Math.round(speed * BILL.paint), 0); }
  blast(share = 1): number { return this.add('blast', 'Loud noises', Math.round(BILL.blast * share)); }
  piece(id: string, share = 1): number { this.pieces++; return this.add('piece-' + id, PIECE.find(([r]) => r.test(id))![1], Math.round(BILL.piece * share)); }
  cash(): number { return this.add('cash', 'Found on the road', BILL.cash); }
  plan(amount: number): void { this.bonus += amount; this.pay++; }
  raise(by: number): void { this.mult = Math.min(BILL.multMax, this.mult + by); }
  /** Till receipt: dearest things first, the rest in one line, then the multiplier and the plan. Adds up exactly to `total`. */
  lines(max = this.round ? 5 : 6): { text: string; amount: number }[] {
    const all = [...this.rows.values()].filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount), out: { text: string; amount: number }[] = [], top = all.length > max ? all.slice(0, max - 1) : all; for (const r of top) out.push({ text: r.n > 1 ? `${r.n} x ${r.text}` : r.text, amount: Math.round(r.amount) });
    if (all.length > max) out.push({ text: 'Everything else', amount: Math.round(all.slice(max - 1).reduce((s, r) => s + r.amount, 0)) });
    const sum = out.reduce((s, r) => s + r.amount, 0), full = this.total - this.bonus - this.round; if (this.mult > 1 || full !== sum) out.push({ text: `Multiplier x${this.mult}`, amount: full - sum }); if (this.bonus) out.push({ text: `Went to plan (${this.pay})`, amount: this.bonus }); if (this.round) out.push({ text: 'Rounded up to silver', amount: this.round }); return out;
  }
}
