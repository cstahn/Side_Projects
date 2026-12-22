import { clamp, clamp01, damp } from '../core/math';
import { PLAYER, type ModeId, type PropMaterial, type V3, type Vehicle } from '../core/types';
import type { EngineState, Game } from '../core/contracts';
import { CAR_VOICE, Gearbox } from './gearbox';
import type { Engines, OtherCar } from './engine';
import type { Track } from './music';

const MATERIAL: Record<PropMaterial, string> = { wood: 'wood', metal: 'bin', glass: 'glass', plastic: 'plastic', concrete: 'concrete', fabric: 'cardboard', plant: 'foliage', water: 'splash', cardboard: 'cardboard' };
/** The sound of a prop, from its name first and its material second. */
export function propSound(type: string, m: PropMaterial, big: boolean): string {
  const t = type.toLowerCase();
  if (/hydrant/.test(t)) return 'water_hydrant';
  if (/lamp|pole|post|light|signal|mast|pylon|bollard|meter|rail|scaffold/.test(t) && m === 'metal') return 'pole';
  if (/sign|board|fence|chair|shutter|gate|panel/.test(t) && m === 'metal') return 'sign_clang';
  if (/window|glass|phone|screen|vending|shelter/.test(t) || m === 'glass') return big ? 'glass_big' : 'glass';
  return MATERIAL[m] ?? 'bin';
}
type Hit = [sound: string, vol: number, rate: number, delay: number];
/** What the big set pieces say when they let go and when they arrive, by the first word of their id. */
const GIANTS: [RegExp, { fire: Hit[]; land: Hit[] }][] = [
  [/glass|atrium|billboard|screen|sign/, { fire: [['zap', 1, 0.8, 0], ['glass_big', 1, 0.9, 0.1], ['crane_groan', 0.7, 1.25, 0.1]], land: [['glass_big', 1.1, 0.8, 0.05], ['glass_big', 0.8, 1.05, 0.4]] }],
  [/fuel|depot|tank|gas|silo|flare/, { fire: [['zap', 1, 0.7, 0], ['cable_snap', 0.8, 0.8, 0.1]], land: [['explosion_big', 1, 0.95, 0.05]] }],
  [/water/, { fire: [['crane_groan', 1, 1.1, 0], ['cable_snap', 0.8, 1.1, 0.25]], land: [['splash', 1.2, 0.6, 0.05], ['water_hydrant', 1.1, 0.7, 0.1]] }],
  [/rock|slide|quarry|chimney|stack|cliff/, { fire: [['concrete', 1.1, 0.7, 0], ['crane_groan', 0.6, 0.7, 0.1]], land: [['concrete', 1.1, 0.6, 0.1], ['concrete', 0.9, 0.75, 0.45]] }],
  [/bridge|trestle|rail|wheel|ferris|coaster/, { fire: [['crane_groan', 1, 0.8, 0], ['pole', 1, 0.6, 0.15], ['cable_snap', 0.7, 0.9, 0.3]], land: [['pole', 1, 0.55, 0.1], ['debris', 1.2, 0.8, 0.5]] }],
  [/cone|ice|pier|stall/, { fire: [['wood', 1.1, 0.6, 0], ['crane_groan', 0.7, 1.3, 0.1]], land: [['wood', 1.1, 0.55, 0.05], ['splash', 0.9, 0.7, 0.2]] }],
];
const CRANE = { fire: [['crane_groan', 1, 1, 0], ['cable_snap', 0.95, 1, 0.12]] as Hit[], land: [['pole', 1, 0.6, 0.05], ['debris', 1.1, 0.85, 0.7]] as Hit[] };
const giant = (id: string) => GIANTS.find(([r]) => r.test(id))?.[1] ?? CRANE;
const TRUCKS = /truck|bus|mixer|tanker|van|tusk|ballast|lastsupper|highchair|premium|train/;
/** Original eight-note tune for the ice-cream truck, in steps above D, in eighth notes. */
const JINGLE: [number, number][] = [[0, 0], [1, 5], [2, 7], [3, 12], [4.5, 14], [5, 12], [6, 7], [7, 5], [8, 2], [9, 7], [10, 5], [12, 0]];

/** What audio.ts lets the wiring do. */
export interface Desk {
  shot(name: string, pos: V3 | null, vol: number, rate: number, delay?: number): void;
  /** Seconds until the next beat of the music, or a fraction of one. */ beat(div?: number): number;
  listener(pos: V3, fwd: V3, vel: V3): void; scale(s: number): void; engine(s: EngineState | null, voice: string): void; others(l: OtherCar[]): void; music(t: Track): void; energy(e: number): void;
}

/**
 * Connects the sounds to the game: listens to the event bus, and once per frame works out what the engine, the traffic,
 * the listener, the weather and the music should be doing. Anything another module sets by hand (setEngine, setMusic ...)
 * wins over the automatic value for the next half second.
 */
export class Wiring {
  private box = new Gearbox(); private scrape = 0; private others: OtherCar[] = []; private pool: OtherCar[] = []; private cars = new Map<number, { rpm: number; load: number; v: number }>(); private energy = 0.3; private heat = 0;
  private near: Vehicle[] = []; private P = { x: 0, y: 0, z: 0 }; private F = { x: 0, y: 0, z: -1 }; private still = { x: 0, y: 0, z: 0 }; private slow = false; private cells = 0; private playing = false; private jingleAt = 0; private finished = false; private off: (() => void)[] = []; private dead = 0; private hornAt = 0; private boostAt = -9; private shown = ''; private rev = 0; private demo: EngineState = { rpm: 0.09, load: 0, gear: 0, speed: 0, boost: 0, skid: 0, scrape: 0, air: false, wet: 0 };
  /** Set by audio.ts when somebody drives these by hand. */
  readonly manual = { engine: -9, others: -9, listener: -9, scale: -9, music: false, energy: -9 };
  constructor(private g: Game, private a: Desk, private eng: () => Engines | null) { this.listen(); }

  private listen(): void {
    const ev = this.g.events; if (!ev?.on) return; const a = this.a, on = ((k: any, f: any) => { this.off.push(ev.on(k, (e: any) => { try { f(e); } catch (x) { if (!this.dead++) console.warn('sound', k, x); } })); }) as typeof ev.on;
    const mine = (v: Vehicle | null | undefined) => v?.kind === 'player';
    on('impact', (e) => {
      const me = mine(e.a) || mine(e.b), m = Math.max(e.a.def.handling.mass, e.b?.def.handling.mass ?? 0), r = clamp(1.18 - m / 9000, 0.78, 1.12), s = e.speed * (e.b ? 1 : 0.92), pos = e.point, own = me ? 1 : 0.8;
      if (s < 1.6) return;
      if (s < 7) a.shot('crash_small', pos, own * clamp(0.25 + s / 9, 0.3, 1), r * 1.05);
      else if (s < 17) { a.shot('crash_med', pos, own * clamp(0.45 + s / 24, 0.6, 1.05), r); if (!e.b && Math.abs(e.normal.y) < 0.5) a.shot('concrete', pos, 0.45 * own, 1); }
      else { a.shot('crash_big', pos, own * clamp(0.6 + s / 55, 0.8, 1.15), r); a.shot('debris', pos, 0.7, r, 0.35 + Math.random() * 0.25); if (me && s > 24) a.shot('explosion', pos, 0.32, 0.8); }
      if (s > 5) a.shot('spark', pos, clamp01(s / 20), 1); if (me) this.heat = Math.min(1, this.heat + s / 90);
    });
    on('scrape', (e) => { if (mine(e.v)) this.scrape = Math.max(this.scrape, clamp01(0.25 + e.speed / 45)); });
    on('smash', (e) => {
      const n = propSound(e.type, e.material, e.big), f = clamp(0.62 + e.force * 0.2, 0.6, 1.15); a.shot(n, e.pos, f, e.big ? 0.86 : 1);
      if (n === 'water_hydrant') a.shot('pole', e.pos, 0.6, 1.15); if (/tree|palm|scaffold/.test(e.type)) a.shot('wood', e.pos, 0.8, 0.85); if (this.g.props?.defs?.[e.type]?.effect === 'sparks') a.shot('zap', e.pos, 0.55, 0.9 + Math.random() * 0.3, 0.05); if (e.big) a.shot(e.material === 'glass' ? 'crash_small' : 'crash_med', e.pos, 0.55, 0.9); if (e.instigator === PLAYER) this.heat = Math.min(1, this.heat + 0.03);
    });
    on('wreck', (e) => {
      const p = e.pos, me = mine(e.victim), k = clamp(0.8 + e.force * 0.12, 0.8, 1.15); a.shot('crash_big', p, k, e.victim.heavy ? 0.74 : 0.94); a.shot('glass_big', p, 0.55 * k, 1, 0.03); a.shot('debris', p, 0.9, 1, 0.55); if (Math.random() < 0.5) a.shot('tyre_pop', p, 0.8, 1, 0.12);
      if (e.victim.kind === 'rival') a.shot('eject', p, 1, 1, 0.42); if (e.victim.heavy) a.shot('collapse', p, 0.6, 1.25, 0.05); if (e.by === PLAYER || me) this.heat = Math.min(1, this.heat + 0.22);
    });
    on('partLoose', (e) => a.shot('crash_small', e.v.pos, 0.35, 1.2)); on('partGone', (e) => { a.shot('sign_clang', e.pos, 0.5, 0.85 + Math.random() * 0.4, 0.12); a.shot('debris', e.pos, 0.4, 1.15, 0.3); });
    on('glass', (e) => a.shot(e.amount > 0.6 ? 'glass_big' : 'glass', e.pos, clamp(0.45 + e.amount * 0.6, 0.4, 1), 1));
    on('explosion', (e) => { a.shot(e.radius > 13 || e.power > 16 ? 'explosion_big' : 'explosion', e.pos, clamp(0.55 + e.radius / 26, 0.6, 1.15), 1); this.heat = Math.min(1, this.heat + 0.15); });
    on('nearMiss', (e) => { if (mine(e.v)) a.shot('whoosh_near', e.other.pos, clamp(1.15 - e.gap * 0.2, 0.6, 1.1) * (e.oncoming ? 1.15 : 1), clamp(0.7 + e.v.speed / 110, 0.7, 1.4)); });
    on('land', (e) => { const me = mine(e.v), i = e.impact; if (i < 1.2 && e.airTime < 0.25) return; const hard = i > 9 || e.height > 4.5; a.shot(hard ? 'land_hard' : i > 3 || e.airTime > 0.45 ? 'land' : 'suspension', e.v.pos, (me ? 1 : 0.6) * clamp(0.4 + i / 14, 0.4, 1.1), e.v.def.handling.mass > 2000 ? 0.86 : 1); });
    on('boostStart', (e) => { const now = this.g.time?.real ?? 0, me = mine(e.v), since = me ? now - this.boostAt : 9; if (me) this.boostAt = now; a.shot('boost_start', e.v.pos, (me ? 1 : 0.45) * clamp(0.35 + since / 2.5, 0.4, 1), 1); });
    on('setPieceArmed', (e) => { if (e) a.shot('armed', null, 1, 1); });
    on('setPieceFired', (e) => { for (const [n, v, r, d] of giant(e.id).fire) a.shot(n, e.pos, v, r * (e.routeBreaker ? 0.88 : 1), d); this.heat = Math.min(1, this.heat + 0.3); });
    on('setPieceLanded', (e) => { const k = clamp(0.7 + e.power / 40, 0.75, 1.15); a.shot('collapse', e.pos, k, 1); a.shot('explosion', e.pos, 0.6, 0.7); for (const [n, v, r, d] of giant(e.id).land) a.shot(n, e.pos, v * k, r, d); this.heat = 1; });
    on('chainAction', (e) => { if (e.fresh) a.shot('chain_up', null, 1, 2 ** (Math.min(12, [0, 2, 5, 7][Math.round(e.mult) % 4] + 12 * Math.floor((Math.round(e.mult) % 8) / 4)) / 12) * 0.84); else a.shot('score_tick', null, 1, 1); });
    on('chainBank', (e) => a.shot('chain_bank', null, clamp(0.7 + Math.log10(Math.max(10, e.total)) * 0.07, 0.75, 1.1), e.auto ? 0.94 : 1)); on('chainLost', () => a.shot('chain_lost', null, 1, 1)); on('chainSaved', () => { a.shot('chain_bank', null, 0.9, 1.122); a.shot('mayhem_cell', null, 0.7, 1); });
    on('streak', (e) => { if (e.count > 1) a.shot('mayhem_cell', null, 0.8, Math.min(2, 0.84 * 2 ** ([0, 2, 5, 7, 12, 14][Math.min(5, e.count - 2)] / 12))); });
    on('mayhem', (e) => { if (e.cells > this.cells) a.shot(e.cells >= 3 ? 'mayhem_ready' : 'mayhem_cell', null, 1, e.cells === 2 ? 1.122 : 1); this.cells = e.cells; });
    on('powerupGet', (e) => a.shot('powerup_get', mine(e.v) ? null : e.v.pos, mine(e.v) ? 1 : 0.5, 1)); on('powerupUse', (e) => a.shot('powerup_use', e.v.pos, mine(e.v) ? 1 : 0.7, 1)); on('powerupEnd', (e) => { if (mine(e.v)) a.shot('powerdown', null, 0.5, 1.4); });
    on('playerReset', () => { this.box.reset(); a.shot('slowmo_out', null, 0.8, 1.25); }); on('taskStart', () => a.shot('task_start', null, 1, 1)); on('taskEnd', (e) => a.shot(e.won ? 'task_win' : 'task_fail', null, 1, 1)); on('record', () => a.shot('ui_star', null, 1, 1));
    on('raceLap', (e) => { if (mine(e.v)) a.shot('lap', null, 1, 1); }); on('raceFinish', (e) => { if (mine(e.v)) { this.finished = true; a.shot(e.place <= 3 ? 'finish_win' : 'finish_lose', null, 1, 1); } });
    on('runStart', () => { this.box.reset(); this.heat = 0; this.cells = 0; this.scrape = 0; this.finished = false; });
    on('thunder', (e) => a.shot(e.dist < 700 ? 'thunder_near' : 'thunder_far', e.pos, clamp(1.1 - e.dist / 3500, 0.35, 1), 1));
    on('honk', (e) => { const id = e.v.def.id, now = this.g.time?.real ?? 0; if (now < this.hornAt) return; this.hornAt = now + 0.3 + Math.random() * 0.5; // a street full of horns is funny, a wall of them is not
      if (id === 'lastsupper') this.jingle(e.v.pos); else a.shot(TRUCKS.test(id) || e.v.heavy ? 'horn_truck' : e.v.id % 2 ? 'horn_a' : 'horn_b', e.v.pos, 1, 0.94 + (e.v.id % 7) * 0.02); });
  }
  /** LAST SUPPER plays its tune in time, and in tune, with the music. */
  jingle(pos: V3): void { const now = this.g.time?.real ?? 0; if (now < this.jingleAt) return; const b = this.a.beat(0.5), w = this.a.beat(); this.jingleAt = now + 14 * b; for (const [t, n] of JINGLE) this.a.shot('musicbox', pos, 1, 2 ** (n / 12), w + t * b); }
  dispose(): void { for (const f of this.off) f(); this.off.length = 0; }
  reset(): void { this.scrape = 0; this.box.reset(); this.cars.clear(); }

  /** Track for the current screen and mode. */
  private track(): Track { const m = this.g.modes?.view?.mode as ModeId | undefined; if (!this.g.playing) return this.g.ui?.screen === 'results' && m ? (m === 'race' ? 'race' : m === 'roam' ? 'roam' : 'arena') : 'menu'; return m === 'race' ? 'race' : m === 'arena' || m === 'pileup' ? 'arena' : 'roam'; }

  update(dt: number, real: number): void {
    const g = this.g, a = this.a, t = g.time?.real ?? 0, M = this.manual, scale = g.time?.scale ?? 1, p = g.vehicles?.player, live = !!g.playing && !g.paused;
    if (t - M.listener > 0.5 && g.gfx?.camera) { const m = g.gfx.camera.matrixWorld.elements, P = this.P, F = this.F; P.x = m[12]; P.y = m[13]; P.z = m[14]; F.x = -m[8]; F.y = -m[9]; F.z = -m[10]; a.listener(P, F, live && p ? p.vel : this.still); }
    if (t - M.scale > 0.5 && !g.paused) { a.scale(scale); const s = scale < 0.55; if (s !== this.slow && live) { if (s) a.shot('whoosh_slow', null, 1, 1); else a.shot('slowmo_out', null, 1, 1); } this.slow = s; }
    if (t - M.engine > 0.5 && p) {
      const voice = CAR_VOICE[p.def.id] ?? 'muscle';
      if (live) { this.scrape = damp(this.scrape, 0, 9, real); a.engine(this.box.update(p, voice, dt, clamp01(g.sky?.w?.wet ?? 0), this.scrape < 0.03 ? 0 : this.scrape), voice); } else a.engine(this.showroom(p, real), voice);
     
    }
    if (t - M.others > 0.5) { this.gather(live, dt); a.others(this.others); }
    const E = this.eng(), w = g.sky?.w; if (E) { const out = g.paused ? 0.25 : 1, d = p && g.world?.lanes && g.playing ? g.world.districtAt(p.pos.x, p.pos.z) : 'glasshouse'; E.weather((w?.rain ?? 0) * out, clamp01((w?.storm ?? 0) * 0.9 + Math.max(0, (w?.wind ?? 0) - 0.35)) * out, (d === 'glasshouse' ? 1 : d === 'candy' ? 0.7 : d === 'rustwater' ? 0.6 : 0.15) * out); }
    if (!M.music) a.music(this.track());
    if (t - M.energy > 1.5) {
      this.heat = Math.max(0, this.heat - real * 0.055); const c = g.score?.chain, mode = g.modes?.view?.mode, base = !g.playing ? 0.62 : mode === 'race' ? 0.42 : mode === 'roam' ? 0.24 : 0.4;
      let e = base; if (g.playing && p) { e += clamp01(p.speed / 75) * 0.2 + (p.boosting ? 0.14 : 0) + this.heat * 0.35; if (c?.active) e += clamp01((c.mult - 1) / 9) * 0.3; if (p.wrecked) e *= 0.35; if (this.finished) e = 0.25; if (g.tasks?.current) e += 0.08; }
      this.energy = e; a.energy(clamp01(e));
    }
    const k = g.tasks?.current; if (live && k?.id === 'repo') a.shot('siren', k.target ?? null, 1, 1);
  }
  /** Picking a car in the garage gives you a taste of its engine: two blips of the throttle and back to idle. */
  private showroom(p: Vehicle, real: number): EngineState | null {
    const on = this.g.ui?.screen === 'garage'; if (on && p.def.id !== this.shown) this.rev = 2.6; this.shown = on ? p.def.id : ''; if (!on) this.rev = 0; if (this.rev <= 0) return null;
    this.rev -= real; const t = 2.6 - this.rev, s = this.demo, gas = (t > 0.35 && t < 0.62) || (t > 1.0 && t < 1.42) ? 1 : 0; s.load = damp(s.load, gas, 16, real); s.rpm = damp(s.rpm, gas ? 0.9 : 0.09, gas ? 6 : 3.2, real); return s;
  }
  /** Rivals, trucks and pods near the ears, with a guess at what their engines are doing. */
  private gather(live: boolean, dt: number): void {
    const L = this.others; L.length = 0; if (!live) return; const g = this.g, me = this.P, all = g.vehicles?.list; if (!all) return; let n = 0;
    for (const v of all) {
      if (v.kind === 'player' || v.wrecked) continue; const dx = v.pos.x - me.x, dz = v.pos.z - me.z; if (dx * dx + dz * dz > 120 * 120) continue;
      let s = this.cars.get(v.id); if (!s) this.cars.set(v.id, (s = { rpm: 0.3, load: 0.3, v: v.speed })); const acc = dt > 0 ? (v.speed - s.v) / dt : 0; s.v = v.speed; const top = v.def.handling.topSpeed || 30, x = clamp01(v.speed / top), saw = v.kind === 'rival' ? 0.45 + 0.5 * ((x * 4.6) % 1) : 0.15 + 0.8 * x;
      s.rpm = damp(s.rpm, saw, 8, dt); s.load = damp(s.load, clamp01(0.35 + acc * 0.09), 5, dt);
      const big = v.heavy || v.def.role === 'heavy' || TRUCKS.test(v.def.id), o = (this.pool[n] ??= { id: 0, pos: v.pos, vel: v.vel, rpm: 0, load: 0, big: false }); n++; o.id = v.id; o.pos = v.pos; o.vel = v.vel; o.rpm = s.rpm; o.load = s.load; o.big = big; o.voice = v.kind === 'rival' ? CAR_VOICE[v.def.id] : undefined; L.push(o);
    }
    if (this.cars.size > 80) this.cars.clear();
  }
}
