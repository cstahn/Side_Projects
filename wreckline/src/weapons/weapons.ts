/**
 * WEAPONS: what sits on the roof and what FIRE does with it (contract in core/contracts.ts, numbers in defs.ts).
 *
 *  - Every racer has one launcher: the player the one from the garage (save.d.gear), rivals the rockets. It loads by itself, gets one more shot at once for every car its owner wrecks by ramming, and all of them from any coin on the road.
 *  - weapons.ts counts the shots, aims (aim.ts), and says 'shot'. What then flies belongs to a Shooter: rockets.ts, ball.ts. Another one is one line in the constructor.
 *  - powerups.ts reads the FIRE button: an item from the road goes first, then it asks fire() here.
 *  - No launcher in duels, from the run-up to the bill of a crash, and in the menus: look() is null there.
 */
import type { Game, IWeapons, Mark, Shooter, WeaponDef, WeaponId, WeaponLook } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { TAKES } from '../powerups/defs';
import { same } from '../powerups/kit';
import { Aim, heading } from './aim';
import { GutterBall } from './ball';
import { Box } from './box';
import { WEAPONS, weaponDef } from './defs';
import { Foes } from './foes';
import { gearCount, gearOpen } from './gear';
import { Rockets } from './rockets';

/** Arena: loads this much faster, because there are hardly any coins. */ const ARENA = 1.5;
/** Seconds between two shots, however fast one taps. */ const TAP = 0.14;
/** How far the reload of one car has come. */ export interface Rack { v: Vehicle; id: ActorId; /** Its car: another one comes with a full box. */ car: string; def: WeaponDef; n: number; max: number; /** 0..1 */ fill: number; secs: number; wait: number }
type Place = 'none' | 'race' | 'arena' | 'roam';
const NOTHING = { air: [] };

export class Weapons implements IWeapons {
  readonly id = 'weapons'; readonly kinds: readonly WeaponDef[] = WEAPONS; readonly rockets: Rockets; readonly ball: GutterBall; readonly aim: Aim; readonly foes: Foes; readonly shooters: Partial<Record<WeaponId, Shooter>> = {}; private racks = new Map<Vehicle, Rack>(); private box: Box | null = null; private ending = false; private clicked = 0; private view: WeaponLook = { id: 'rockets', name: '', color: 0, icon: '', shots: 0, max: 0, fill: 0, marked: false };
  constructor(private g: Game) {
    this.rockets = new Rockets(g); this.shooters.rockets = this.rockets; this.shooters.ball = this.ball = new GutterBall(g); this.aim = new Aim(g); this.foes = new Foes(g, this.rockets, (v, at) => this.launch(v, at), (v) => (this.rack(v)?.n ?? 0) >= 1); if (g.gfx?.scene) this.box = new Box(g);
    g.events.on('wreck', (e) => { const by = e.by ? g.vehicles.byId(e.by) : undefined; if (!by || by.kind === 'traffic' || e.victim === by) return; if (e.cause === 'ram' || e.cause === 'payback' || e.cause === 'wall' || e.cause === 'pileup') this.reload(by, 1); else if (e.cause === 'weapon' && by.kind === 'player' && this.rockets.busy) gearCount(g, 'rocketed'); });
    g.events.on('runEnd', () => { this.ending = true; });
  }
  // ---------------------------------------------------------------- who has what
  get gear(): string { const id = this.g.save?.d?.gear ?? ''; return this.shooters[id as WeaponId] && this.open(id) ? id : 'rockets'; }
  open(id: string): boolean { return gearOpen(this.g.save?.d, id); }
  private place(): Place {
    const g = this.g, m = g.modes?.view; if (!g.playing) return 'none'; if (!m) return 'roam'; if (m.phase === 'intro' || m.phase === 'outro' || m.phase === 'results') return 'none';
    if (m.mode === 'pileup') return m.crash?.phase === 'cruise' ? 'roam' : 'none'; if (m.mode === 'race') return m.race?.type === 'duel' ? 'none' : 'race'; return m.mode === 'arena' ? 'arena' : 'roam';
  }
  /** The launcher of this car here and now, full when it is new. */
  rack(v: Vehicle | undefined): Rack | null {
    const at = this.place(); if (!v || at === 'none' || v.kind === 'traffic' || (v.kind === 'rival' && at === 'roam')) return null; const def = v.kind === 'player' ? weaponDef(this.gear) : WEAPONS[0]; let r = this.racks.get(v);
    if (!r || r.id !== v.id || r.def !== def || r.car !== v.def.id) { r = { v, id: v.id, car: v.def.id, def, n: 0, max: 0, fill: 0, secs: 1, wait: 0 }; this.racks.set(v, r); } const max = at === 'race' ? def.raceShots : def.shots; if (r.max !== max) { r.max = max; r.n = max; r.fill = 0; } r.secs = at === 'race' ? def.raceReload : at === 'arena' ? def.reload / ARENA : def.reload; return r;
  }
  look(): WeaponLook | null { const r = this.rack(this.g.vehicles?.player); if (!r) return null; const L = this.view; L.id = r.def.id; L.name = r.def.name; L.color = r.def.color; L.icon = r.def.icon; L.shots = r.n; L.max = r.max; L.fill = r.n >= r.max ? 0 : r.fill; L.marked = !!this.aim.mark; return L; }
  get target(): Mark | null { return this.aim.mark; }
  /** FIRE held goes on shooting: only when the next press is the launcher's, never with an item that is loaded or that waits for the press itself (touch.ts, core/input.ts; the same order as ui/hud/fire.ts). */ get repeats(): boolean { const g = this.g, p = g.vehicles?.player; const a = p && g.powerups?.active(p); if (!p || g.powerups?.held(p) || (a && (TAKES[a.info.id] || a.left > a.info.seconds - 0.6 /* this press was for the item */))) return false; return (this.rack(p)?.def.again ?? 0) > 0; }
  /** Words for the driver: a rocket is on its way, and from where (ui/hud/alarm.ts shows it). */ get warning(): string { return this.foes.warning; } get from(): V3 | null { return this.foes.from; }

  // ---------------------------------------------------------------- shooting
  fire(v: Vehicle): boolean { const M = v.kind === 'player' ? this.aim.mark : null; return this.launch(v, M ? { ...M, pos: { ...M.pos } } : null); }
  /** One shot at this target, null = straight along the road. */
  launch(v: Vehicle, at: Mark | null): boolean {
    const g = this.g, r = this.rack(v); if (!r || v.wrecked || r.wait > 0 || (g.modes?.view && g.modes.view.phase !== 'play')) return false; if (r.n < 1) { if (v.kind === 'player' && g.time.now - this.clicked > 0.7) g.audio?.play('ui_error', { vol: 0.35 }); this.clicked = g.time.now; return false; }
    if (!this.shooters[r.def.id]!.fire(v, at)) return false; r.n--; r.wait = TAP; this.clicked = g.time.now; const dir = heading(v, { x: 0, y: 0, z: 0 }); g.events.emit('shot', { v, id: r.def.id, pos: { x: v.pos.x, y: v.pos.y + 1.6, z: v.pos.z }, dir }); return true;
  }
  reload(v: Vehicle, n?: number): void { const r = this.rack(v); if (!r) return; r.n = n === undefined ? r.max : Math.min(r.max, r.n + n); if (r.n >= r.max) r.fill = 0; }

  // ---------------------------------------------------------------- time
  fixedUpdate(dt: number): void {
    const g = this.g, p = g.vehicles.player; for (const [v, r] of this.racks) { if (!same(g, v, r.id)) { this.racks.delete(v); continue; } r.wait -= dt; if (r.n < r.max && (r.fill += dt / r.secs) >= 1) { r.n++; r.fill = r.n < r.max ? r.fill - 1 : 0; } }
    const mine = this.rack(p), potato = g.playing && g.powerups?.held(p)?.id === 'hotpotato'; if ((mine || potato) && !p.wrecked) this.aim.step(p, dt, { taken: (k) => mine?.def.id === 'rockets' && this.rockets.covered(k) }); else if (this.aim.mark) this.aim.clear();
    const at = this.place(); this.foes.step(dt, at === 'race' || at === 'arena');
  }
  postPhysics(dt: number): void { for (const id in this.shooters) this.shooters[id as WeaponId]!.step(dt); }
  update(dt: number, _real: number, alpha: number): void { if (this.ending) { this.ending = false; this.clear(); } for (const id in this.shooters) this.shooters[id as WeaponId]!.draw(dt, alpha); if (!this.stage(alpha)) this.box?.draw(alpha, this.racks, this.rockets, this.place() !== 'none'); }
  /** On show in the garage and beside the results: the car carries what was chosen, full, whatever the rules of the last run were. False = nothing is on show. */
  private stage(alpha: number): boolean {
    const g = this.g, s = g.ui?.screen, p = g.vehicles?.player, on = !!this.box && !!p && (s === 'garage' || (!g.playing && (s === 'results' || (s === 'photo' && (g as unknown as { replay?: { kind?: string } }).replay?.kind === 'still')))); if (!on) { if (this.shown) { this.shown = false; this.ball.onRoof(null); this.box?.indoors(false); (g.camera as { carry?: number }).carry = 0; } return false; }
    const d = weaponDef(this.gear); if (!this.shown) { this.shown = true; this.box!.indoors(true); } (g.camera as { carry?: number }).carry = d.id === 'ball' ? 1.02 : 0.62; /* the lens leaves room for it */ this.cast.clear(); if (d.id === 'rockets') this.cast.set(p, { v: p, id: p.id, car: p.def.id, def: d, n: d.shots, max: d.shots, fill: 0, secs: 1, wait: 0 }); this.ball.onRoof(d.id === 'ball' ? p : null); this.box!.draw(alpha, this.cast, NOTHING, true); return true;
  }
  private shown = false;
  /** The replay: the launchers on the cars of the film (they stand in for the real ones), as full as they were at the end. null = the film is over, the next picture draws the real ones. What flew is not on the tape, its tail of sparks is. */
  film(cast: readonly Vehicle[] | null): void {
    if (!this.box) return; const m = this.g.modes?.view, F = this.cast; F.clear(); if (cast && m?.mode !== 'pileup' && m?.race?.type !== 'duel') for (const v of cast) { const real = (v as unknown as { a?: { v: Vehicle } }).a?.v, r = real && (this.racks.get(real) ?? this.past.get(real)); if (r && r.id === v.id) F.set(v, r); } this.box.draw(1, F, NOTHING, F.size > 0);
  }
  private cast = new Map<Vehicle, Rack>(); /** Who had one when the run ended. */ private past = new Map<Vehicle, Rack>();
  private clear(): void { if (this.racks.size) this.past = new Map(this.racks); for (const id in this.shooters) this.shooters[id as WeaponId]!.reset(); this.racks.clear(); this.aim.clear(); this.foes.reset(); this.clicked = -1; /* the clock begins again */ }
  reset(): void { this.ending = false; this.clear(); }
}
export const createWeapons = (g: Game): Weapons => new Weapons(g);
