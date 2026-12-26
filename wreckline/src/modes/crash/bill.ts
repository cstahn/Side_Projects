/** The bill: what broke, what it costs, how it reads on the till receipt. Plain numbers, no game objects. `own` = the player's work, at the full price (deeds.ts). */
import { BILL, PILE, pileWorth, PRICE } from './prices';
import { ITEM, PIECE } from './officer';

interface Row { text: string; n: number; amount: number }
/** Rows about cars. */ const CARS = new Set([...Object.keys(PRICE), 'again', 'paint']);
export class Bill {
  /** Before the multiplier. */ raw = 0; /** Broken with a hand on the stick, or by a blast of somebody who steers. The first hit alone feeds no fire, and neither does tapping BOOM. */ fuel = 0; lit = false; mult = 1; wrecks = 0; heavies = 0; props = 0; blasts = 0; pieces = 0; houses = 0; bonus = 0; /** Steps of the plan that went up without the player: a tip, not multiplied. */ luck = 0; /** Paid on top so that a plan followed to the end is worth silver. */ round = 0; private rows = new Map<string, Row>(); private pay = 0;
  /** The line of the pile-up: every wreck counts, whoever did it. Not multiplied. */ get pile(): number { return pileWorth(this.wrecks); }
  get total(): number { return Math.round(this.raw * this.mult) + this.pile + this.bonus + this.luck + this.round; }
  /** After car(): has the pile-up just reached the next step (5, 10, 15 ...)? */ get grown(): boolean { return this.wrecks % PILE.step === 0 && this.wrecks <= PILE.step * PILE.top; }
  clear(): void { this.raw = this.fuel = this.wrecks = this.heavies = this.props = this.blasts = this.pieces = this.houses = this.bonus = this.luck = this.round = this.pay = 0; this.mult = 1; this.lit = false; this.rows.clear(); }
  private add(key: string, text: string, price: number, own: boolean, n = 1): number { const amount = Math.round(price); let r = this.rows.get(key); if (!r) this.rows.set(key, (r = { text, n: 0, amount: 0 })); r.n += n; r.amount += amount; this.raw += amount; if (own && this.lit) this.fuel += amount; return amount; }
  /** What a car costs when the player breaks it: the price on every label. */ static car(def: string): number { return PRICE[def] ?? 200_000; }
  /** ... and a pane of glass or a piece of street furniture that is worth so many points on the road. */ static prop(value: number): number { return value * BILL.prop; }
  /** What nobody had a hand in: all of it in one line, at next to nothing. */ private stray(price: number): number { return this.add('stray', 'Broke without you', price * BILL.luck, false, 0); }
  /** Returns the price on the tag. k = more for a talent of the player's car. */
  car(def: string, heavy: boolean, own = true, k = 1): number { this.wrecks++; if (heavy) this.heavies++; return own ? this.add(def, ITEM[def] ?? 'Vehicles, assorted', Bill.car(def) * k, true) : this.stray(Bill.car(def)); }
  /** Hit once more, by hand. */
  again(def: string): number { return this.add('again', 'Hit again, to be sure', Math.round((Bill.car(def) * BILL.again) / 1000) * 1000, true); }
  prop(value: number, force: number, /** What it is: glass, holes in houses and what hangs on them always cost the same. */ what: boolean | 'wall' | 'front', own = true): number { this.props++; const p = Bill.prop(value) * (what ? 1 : force), [k, t] = what === 'wall' ? ['wall', 'Walls, now with a door'] : what === 'front' ? ['front', 'Balconies and awnings'] : what ? ['glass', 'Glass, per pane'] : ['prop', 'Street furniture']; return own ? this.add(k, t, p, true) : this.stray(p); }
  /** A house came down. */
  house(size: keyof typeof BILL.house, own = true): number { this.houses++; return this.add('house', 'Small business, closed for good', BILL.house[size] * (own ? 1 : BILL.fluke), own); }
  paint(speed: number, own = true): void { if (own) this.add('paint', 'Paintwork', speed * BILL.paint, true, 0); else this.stray(speed * BILL.paint); }
  blast(share = 1, own = true): number { return own ? this.add('blast', 'Loud noises', BILL.blast * share, true) : this.stray(BILL.blast * share); }
  /** The n-th bang of a wreck that burns by itself: a share of what the player has broken so far by steering and blasting. */
  ember(n: number): number { return this.add('ember', 'The fire, spreading', this.fuel * BILL.ember * (1 + BILL.chain * (n - 1)), false); }
  piece(id: string, own = true): number { this.pieces++; return this.add('piece-' + id, PIECE.find(([r]) => r.test(id))![1], BILL.piece * (own ? 1 : BILL.fluke), own); }
  cash(): number { return this.add('cash', 'Found on the road', BILL.cash, true); }
  plan(amount: number): void { this.bonus += amount; this.pay++; }
  /** A step that did itself. */ lucky(amount: number): void { this.luck += amount; }
  raise(by: number): void { this.mult = Math.min(BILL.multMax, this.mult + by); }
  /** Till receipt: dearest things first, what is left in two lines that say what it was (cars, and everything that stood in the street), then the multiplier and the plan. Adds up exactly to `total`. */
  lines(max = 6 - (this.pile ? 1 : 0) - (this.round ? 1 : 0) - (this.luck ? 1 : 0)): { text: string; amount: number }[] {
    const all = [...this.rows].filter(([, r]) => r.amount > 0).sort((a, b) => b[1].amount - a[1].amount), out: { text: string; amount: number }[] = [], put = (r: Row): void => { out.push({ text: r.n > 1 ? `${r.n} x ${r.text}` : r.text, amount: Math.round(r.amount) }); }, k = all.length > max ? Math.max(1, max - 2) : all.length; for (const [, r] of all.slice(0, k)) put(r);
    const rest = all.slice(k), on = (r: [string, Row][], n: boolean, text: string): void => { if (r.length === 1) put(r[0][1]); else if (r.length) put({ text, n: n ? r.reduce((s, q) => s + (q[0] === 'again' ? 0 : q[1].n), 0) : 1, amount: r.reduce((s, q) => s + q[1].amount, 0) }); };
    on(rest.filter(([q]) => CARS.has(q)), true, 'Cars, all sorts'); on(rest.filter(([q]) => !CARS.has(q)), false, all.slice(0, k).some(([q]) => q === 'prop') ? 'Odds and ends' : 'Street furniture and the rest'); out.sort((a, b) => b.amount - a.amount);
    const sum = out.reduce((s, r) => s + r.amount, 0), full = this.total - this.pile - this.bonus - this.luck - this.round; if (this.mult > 1 || full !== sum) out.push({ text: `Multiplier x${this.mult}`, amount: full - sum }); if (this.pile) out.push({ text: `Pile-up, ${this.wrecks} cars`, amount: this.pile }); if (this.bonus) out.push({ text: `Went to plan (${this.pay})`, amount: this.bonus }); if (this.luck) out.push({ text: 'Lucky bonus', amount: this.luck }); if (this.round) out.push({ text: 'Rounded up to silver', amount: this.round }); return out;
  }
}
