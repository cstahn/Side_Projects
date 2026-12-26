import { clamp, clamp01, damp } from '../core/math';
import { PLAYER, type DistrictId, type EventMap, type ModeId, type PropMaterial, type V3, type Vehicle } from '../core/types';
import { Layer, type EngineState, type Game } from '../core/contracts';
import { CAR_VOICE, Gearbox } from './gearbox';
import type { Engines, OtherCar } from './engine';
import type { FileId } from './files';
import type { Buzzer } from '../core/haptics';
import { forceOf, Hits } from './hits';
import { PLAIN, type Tint, type Track } from './music';
import { sizeOf } from '../world/chain';

const MATERIAL: Record<PropMaterial, string> = { wood: 'wood', metal: 'bin', glass: 'glass', plastic: 'plastic', concrete: 'concrete', fabric: 'cardboard', plant: 'foliage', water: 'splash', cardboard: 'cardboard' };
/** The sound of a prop, from its name first and its material second. */
export function propSound(type: string, m: PropMaterial, big: boolean): string {
  const t = type.toLowerCase(); if (/^house_|^balcony/.test(t)) return m === 'wood' ? 'timber' : m === 'metal' ? 'sheet' : m === 'glass' ? 'glass_big' : 'bricks'; // walls and what hangs on them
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

/** Each part of town has its own balance of the same music: downtown everything, the docks heavy and dull, the canyon wide and lonely, the coast bright. */
const TINTS: Record<DistrictId, Tint> = { glasshouse: PLAIN, rustwater: [1.12, 1.2, 0.72, 0.85, 0.8], redrock: [0.72, 1, 1.22, 0.7, 0.9], candy: [0.95, 0.88, 1.08, 1.25, 1.35] };
/** A race in the sun: the same tune with the windows down. */
const DAYLIGHT: Tint = [0.95, 0.9, 1.12, 1.12, 1.4];
const UP: V3 = { x: 0, y: 1, z: 0 };

/** Metres from which on a blast is only a dull thud, and how loud that is by size. */
const FAR = 170, THUD = { S: 0.4, M: 0.7, L: 1, XL: 1.35 } as const;

/** What audio.ts lets the wiring do. */
export interface Desk {
  shot(name: string, pos: V3 | null, vol: number, rate: number, delay?: number, /** 0 dull .. 1 open */ tone?: number): void;
  /** 0 open sky .. 1 in a tunnel. */ roof?(k: number): void; /** Music at this energy at once. */ snap?(e: number): void; tint?(t: Tint): void; /** This file is about to be needed. */ soon?(f: FileId): void; /** Engine, street and music make room for a chain of bangs, 0..1. */ aside?(k: number): void;
  /** Seconds until the next beat of the music, or a fraction of one. */ beat(div?: number): number; /** Length of half a beat, in seconds. */ readonly half?: number;
  listener(pos: V3, fwd: V3, vel: V3): void; scale(s: number): void; engine(s: EngineState | null, voice: string): void; others(l: OtherCar[]): void; music(t: Track): void; energy(e: number): void;
}

/**
 * Connects the sounds to the game: listens to the event bus, and once per frame works out what the engine, the traffic,
 * the listener, the weather and the music should be doing. Anything another module sets by hand (setEngine, setMusic ...)
 * wins over the automatic value for the next half second.
 */
export class Wiring {
  private box = new Gearbox(); private scrape = 0; private others: OtherCar[] = []; private pool: OtherCar[] = []; private cars = new Map<number, { rpm: number; load: number; v: number; ahead: number }>(); private hits = new Hits((n, p, v, r, d, t) => this.a.shot(n, p, v, r, d, t)); private energy = 0.3; private heat = 0;
  private near: Vehicle[] = []; private P = { x: 0, y: 0, z: 0 }; private F = { x: 0, y: 0, z: -1 }; private still = { x: 0, y: 0, z: 0 }; private slow = false; private scaleWas = 1; private slowAt = -99; private phase = ''; private crashPhase = ''; private paid = 0; private paidAt = 0; private medal = 0; private cover = 0; private coverTo = 0; private look = 0; private day = false; private missAt = -9; private putBack = false; private booms = 0; private boomT = 0; private passed = -1; private flameAt = 0; private cells = 0; private playing = false; private jingleAt = 0; private finished = false; private off: (() => void)[] = []; private dead = 0; private hornAt = 0; private boostAt = -9; private dryAt = -9; private shown = ''; private rev = 0; private demo: EngineState = { rpm: 0.09, load: 0, gear: 0, speed: 0, boost: 0, skid: 0, scrape: 0, air: false, wet: 0 };
  /** Set by audio.ts when somebody drives these by hand. */
  readonly manual = { engine: -9, others: -9, listener: -9, scale: -9, music: false, energy: -9 };
  constructor(private g: Game, private a: Desk, private eng: () => Engines | null) { this.listen(); }

  private listen(): void {
    const ev = this.g.events; if (!ev?.on) return; const a = this.a, on = ((k: any, f: any) => { this.off.push(ev.on(k, (e: any) => { try { f(e); } catch (x) { if (!this.dead++) console.warn('sound', k, x); } })); }) as typeof ev.on;
    const mine = (v: Vehicle | null | undefined) => v?.kind === 'player';
    // Everything that belongs to one collision is collected in hits.ts and played as one crash at the end of the frame.
    on('impact', (e) => {
      const own = mine(e.a) ? e.a : mine(e.b) ? e.b : null, me = !!own; if (e.speed < 1.6) return; const f = forceOf(e.speed * (e.b ? 1 : 0.92)); this.hits.add(e.point, f, { me, drives: me && !own!.wrecked, near: me ? 1 : this.nearby(e.point), his: e.instigator === PLAYER || this.g.modes?.view?.mode === 'pileup', wall: !e.b && Math.abs(e.normal.y) < 0.5, mass: Math.max(e.a.def.handling.mass, e.b?.def.handling.mass ?? 0) });
      if (me) this.heat = Math.min(1, this.heat + e.speed / 90);
    });
    on('scrape', (e) => { if (mine(e.v)) this.scrape = Math.max(this.scrape, clamp01(0.25 + e.speed / 45)); });
    on('smash', (e) => {
      const n = propSound(e.type, e.material, e.big), near = this.nearby(e.pos), q = this.hits.spread(near), f = clamp(0.62 + e.force * 0.2, 0.6, 1.15) * q.vol; if (f) a.shot(n, e.pos, f, e.big ? 0.86 : 1, q.delay);
      if (n === 'water_hydrant') a.shot('pole', e.pos, 0.6, 1.15); if (f && /tree|palm|scaffold/.test(e.type)) a.shot('wood', e.pos, 0.8 * q.vol, 0.85, q.delay); if (f && this.g.props?.defs?.[e.type]?.effect === 'sparks') a.shot('zap', e.pos, 0.55 * q.vol, 0.9 + Math.random() * 0.3, 0.05); if (e.big) this.hits.add(e.pos, clamp(0.28 + e.force * 0.12, 0.3, 0.6), { his: e.instigator === PLAYER, glass: e.material === 'glass' ? 0.8 : 0, mass: 2500, near }); if (e.instigator === PLAYER) this.heat = Math.min(1, this.heat + 0.03);
    });
    on('wreck', (e) => {
      const p = e.pos, me = mine(e.victim); this.hits.add(p, clamp(0.68 + e.force * 0.12, 0.68, 1), { near: me ? 1 : this.nearby(p), me: me || e.by === PLAYER, his: this.g.modes?.view?.mode === 'pileup', wreck: true, glass: 0.7, mass: e.victim.def?.handling?.mass ?? 1300 });
      if (e.victim.kind === 'rival') a.shot('eject', p, 1, 1, 0.42); if (e.by === PLAYER && !me && this.g.modes?.view?.mode === 'arena') a.shot('applause', null, 0.75, 1.06, 0.25); /* the stands saw that */ if (e.by === PLAYER || me) this.heat = Math.min(1, this.heat + 0.22);
    });
    on('partLoose', (e) => this.hits.add(e.v.pos, 0.06, { metal: 1, near: this.nearby(e.v.pos) })); on('partGone', (e) => this.hits.add(e.pos, 0.1, { metal: 1, near: this.nearby(e.pos) }));
    on('glass', (e) => this.hits.add(e.pos, 0.08, { glass: clamp(0.25 + e.amount * 0.6, 0.2, 1), near: this.nearby(e.pos) }));
    on('explosion', (e) => this.blast(e));
    on('shot', (e) => { const me = mine(e.v); if (e.id === 'ball') { a.soon?.('jobs'); return; } /* it speaks for itself: weapons/ball.ts */ a.shot('whistle', e.pos, me ? 1 : 0.6, 1); });
    on('houseHit', (e) => { const q = this.hits.spread(this.nearby(e.pos)); if (q.vol) a.shot('breach', e.pos, 0.95 * q.vol, 0.94 + 0.12 * e.left, q.delay); if (e.by === PLAYER) this.heat = Math.min(1, this.heat + 0.05); }); on('houseDown', (e) => { if (e.by === PLAYER) this.heat = Math.min(1, this.heat + 0.3); }); // what it says while it falls comes from world/houses.ts, wall by wall
    on('boostEnd', (e) => { const v = e.v; if (!mine(v) || v.wrecked) return; const now = this.g.time?.real ?? 0, dry = v.boost <= 0.06 && !(v as { shotMode?: boolean }).shotMode /* a race has three shots, one of them ends without the bar being empty */; if (now - this.boostAt < 0.35 && !dry) return; /* only touched */ if (dry && now - this.dryAt < 3) return; /* a robot lights every drop it gets */ if (dry) this.dryAt = now; a.shot(dry ? 'turbo_dry' : 'turbo_end', dry ? null : v.pos, dry ? 0.8 : clamp(0.4 + (now - this.boostAt) / 2, 0.55, 1), 1); if (dry) this.buzz?.play?.('dry'); });
    on('nearMiss', (e) => { if (!mine(e.v)) return; const t = this.g.time?.real ?? 0; if (this.passed === e.other.id && t - this.missAt < 1) return; /* heard when it happened, see passing(): this report comes a moment later */ this.missAt = t; a.shot('whoosh_near', e.other.pos, clamp(1.2 - e.gap * 0.2, 0.7, 1.15) * (e.oncoming ? 1.2 : 1), clamp(0.7 + e.v.speed / 110, 0.7, 1.4)); });
    on('land', (e) => { const me = mine(e.v), i = e.impact; if (i < 1.2 && e.airTime < 0.25) return; const hard = i > 9 || e.height > 4.5; a.shot(hard ? 'land_hard' : i > 3 || e.airTime > 0.45 ? 'land' : 'suspension', e.v.pos, (me ? 1 : 0.6) * clamp(0.4 + i / 14, 0.4, 1.1), e.v.def.handling.mass > 2000 ? 0.86 : 1); });
    on('boostStart', (e) => { const now = this.g.time?.real ?? 0, me = mine(e.v), since = me ? now - this.boostAt : 9; if (me) this.boostAt = now; else if (now < this.flameAt || Math.hypot(e.v.pos.x - this.P.x, e.v.pos.z - this.P.z) > 40) return; else this.flameAt = now + 1.4; /* eight rivals light up twice a second */ a.shot('boost_start', e.v.pos, (me ? 1 : 0.45) * clamp(0.35 + since / 2.5, 0.4, 1), 1); });
    on('setPieceArmed', (e) => { if (e) { a.shot('armed', null, 1, 1); a.soon?.('boom2'); a.soon?.('street2'); } });
    on('setPieceFired', (e) => { for (const [n, v, r, d] of giant(e.id).fire) a.shot(n, e.pos, v, r * (e.routeBreaker ? 0.88 : 1), d); this.heat = Math.min(1, this.heat + 0.3); });
    on('setPieceLanded', (e) => { const k = clamp(0.7 + e.power / 40, 0.75, 1.15); a.shot('collapse', e.pos, k, 1); a.shot('explosion', e.pos, 0.7, 0.7); a.shot('thud', e.pos, 1.1, 0.7); for (const [n, v, r, d] of giant(e.id).land) a.shot(n, e.pos, v * k, r, d); this.heat = 1; });
    on('chainAction', (e) => { if (e.fresh) a.shot('chain_up', null, 1, 2 ** (Math.min(12, [0, 2, 5, 7][Math.round(e.mult) % 4] + 12 * Math.floor((Math.round(e.mult) % 8) / 4)) / 12) * 0.84); else if (this.g.modes?.view?.mode !== 'pileup') a.shot('score_tick', null, 0.8, 1); }); // a crash run counts money instead, see till()
    const shown = (): boolean => this.g.modes?.view?.mode !== 'arena'; // the arena counts its own points and shows no chain, so nobody would know what these are about
    on('chainBank', (e) => { if (shown()) a.shot('chain_bank', null, clamp(0.7 + Math.log10(Math.max(10, e.total)) * 0.07, 0.75, 1.1), e.auto ? 0.94 : e.nice ? 1.122 : 1); }); on('chainLost', (e) => { if (!shown()) return; const kept = ((e as { kept?: number }).kept ?? 0) > 0; a.shot('chain_lost', null, kept ? 0.7 : 1, kept ? 1.122 : 1); if (kept) a.shot('chain_bank', null, 0.6, 0.94, 0.45); }); // where a wreck costs the multiplier but not the points: a stumble, and then the money after all
    on('chainSaved', () => { if (!shown()) return; a.shot('chain_bank', null, 0.9, 1.122); a.shot('mayhem_cell', null, 0.7, 1); });
    on('streak', (e) => { if (e.count > 1 && (this.g.modes?.view?.mode !== 'pileup' || e.count === 3 || e.count % 5 === 0)) a.shot('mayhem_cell', null, 0.8, Math.min(2, 0.84 * 2 ** ([0, 2, 5, 7, 12, 14][Math.min(5, e.count - 2)] / 12))); });
    on('mayhem', (e) => { if (e.cells > this.cells) a.shot(e.cells >= 3 ? 'mayhem_ready' : 'mayhem_cell', null, 1, e.cells === 2 ? 1.122 : 1); this.cells = e.cells; });
    on('powerupGet', (e) => a.shot('powerup_get', mine(e.v) ? null : e.v.pos, mine(e.v) ? 1 : 0.5, 1)); on('powerupUse', (e) => a.shot('powerup_use', e.v.pos, mine(e.v) ? 1 : 0.7, 1)); on('powerupEnd', (e) => { if (mine(e.v)) a.shot('powerdown', null, 0.5, 1.4); });
    on('playerReset', () => { this.box.reset(); this.putBack = true; }); /* heard at the end of the frame: a new run also puts the car down, and that is no comeback */ on('taskStart', () => { a.shot('task_start', null, 1, 1); a.soon?.('jobs'); }); on('taskEnd', (e) => { if (!e.quiet) a.shot(e.won ? 'task_win' : 'task_fail', null, 1, 1); }); // drove off and forgot about it: nobody plays a sad trombone
    on('raceStart', (e) => { if (e.how === 'perfect') { a.shot('mayhem_cell', null, 1, 1.122); a.shot('backfire', null, 1.6, 0.8, 0.04); a.shot('backfire', null, 1.3, 0.95, 0.13); } else if (e.how === 'good') a.shot('chain_up', null, 1, 1.122); else if (e.how === 'early') a.shot('blowoff', null, 1.4, 0.7); }); on('record', () => a.shot('ui_star', null, 1, 1));
    on('raceLap', (e) => { if (mine(e.v)) a.shot('lap', null, 1, 1); }); on('raceFinish', (e) => { if (mine(e.v)) { this.finished = true; a.shot(e.place <= 3 ? 'finish_win' : 'finish_lose', null, 1, 1); } });
    on('runStart', () => { a.soon?.('toys'); this.putBack = false; this.hits.reset(); this.box.reset(); this.heat = 0; this.cells = 0; this.scrape = 0; this.finished = false; });
    on('thunder', (e) => a.shot(e.dist < 700 ? 'thunder_near' : 'thunder_far', e.pos, clamp(1.1 - e.dist / 3500, 0.35, 1), 1));
    on('honk', (e) => { const id = e.v.def.id, now = this.g.time?.real ?? 0; if (!mine(e.v)) { if (now < this.hornAt || !this.nearby(e.v.pos, e.v.heavy ? 120 : 70)) return; this.hornAt = now + 0.3 + Math.random() * 0.5; } // your own horn always answers; a street full of others is funny, a wall of them is not
      if (mine(e.v) && (this.g.save?.d.tally?.horn ?? 0) > 0) return; // a horn won in the hunt answers by itself (tasks/hunt.ts)
      if (id === 'lastsupper') this.jingle(e.v.pos); else a.shot(TRUCKS.test(id) || e.v.heavy ? 'horn_truck' : e.v.id % 2 ? 'horn_a' : 'horn_b', e.v.pos, 1, 0.94 + (e.v.id % 7) * 0.02); });
  }
  /** How much a noise at p counts for ears that get used to noise: all of it up to `full` metres from the camera, nothing at twice that. What nobody can hear must not dull what the player does. A crash show is watched from far away on purpose. */
  private nearby(p: V3, full = 70): number { if (this.g.modes?.view?.mode === 'pileup') full = Math.max(full, 160); return clamp01(2 - Math.hypot(p.x - this.P.x, p.z - this.P.z) / full); }
  /** LAST SUPPER plays its tune in time, and in tune, with the music. */
  jingle(pos: V3): void { const now = this.g.time?.real ?? 0; if (now < this.jingleAt) return; const b = this.a.half ?? 0.23, w = this.a.beat(); this.jingleAt = now + 14 * b; for (const [t, n] of JINGLE) this.a.shot('musicbox', pos, 1, 2 ** (n / 12), w + t * b); }
  /**
   * A blast by its size and by how far away it is.
   *   S  a pop, a transformer with its arc     M  a bang     L, XL  the big recordings, XL rolls away through the streets        near: a tear in front of it        far: only a dull thud
   * In a chain (world/chain.ts) every bang is half a semitone higher and more open than the last one, and the street under it goes quiet, so that one waits for the next. Crash Mode sets its own fire off, five a second: a few of them bang, the rest crackle.
   */
  private blast(e: EventMap['explosion']): void {
    const a = this.a, p = e.pos, look = e.look === 'none' && e.kind === 'rocket' ? 'firework' : e.look, /* 'none': the picture is left out because it would stand before the lens. It is heard all the same */ t = this.g.time?.real ?? 0, pile = this.g.modes?.view?.mode === 'pileup', size = e.size ?? sizeOf(e.radius), n = pile ? 1 : clamp(e.chain ?? 1, 1, 13), busy = clamp01((this.booms *= Math.exp(-(t - this.boomT) / 1.6)) / 3), d = Math.hypot(p.x - this.P.x, p.z - this.P.z), near = this.nearby(p, 150); this.boomT = t; this.booms += near; this.heat = Math.min(1, this.heat + 0.15 * Math.max(near, 0.2));
    if (d > FAR && !pile) { a.shot('boom_far', p, THUD[size], size === 'S' ? 1.25 : size === 'M' ? 1.08 : 0.94); if (size === 'XL') a.shot('roll', p, 0.7, 0.92, d / 620 + 0.3); return; }
    const big = size === 'XL' || e.radius > 13 || e.power > 16, k = clamp(0.55 + e.radius / 26, 0.6, 1.15) * (1 - (big ? 0.15 : n > 1 ? 0.22 : 0.5) * busy), up = 2 ** (((n - 1) * 0.5) / 12), tone = n > 1 ? clamp(0.8 + n * 0.04, 0, 1) : 1 - (big ? 0 : 0.45 * busy * Math.random()), late = d > 60 ? (d - 60) / 620 : 0; if (n > 1) a.aside?.((n - 1) / 5);
    if (d < 60 && !(pile && busy > 0.5) && size !== 'S') a.shot('crack', p, clamp(0.62 + 0.05 * n + (big ? 0.2 : 0), 0, 1.1), (big ? 0.88 : 1) * up); // comes first, and only from close by
    if (look === 'firework') { a.shot('firework', p, clamp(k * 1.05, 0.55, 1.1), (size === 'S' ? 1.2 : 1) * up, 0, tone); return; }
    if (look === 'arc') a.shot('arc', p, 1, 0.95); if (size === 'S' && !big) { a.shot('pop', p, k * 1.05, up, 0, tone); return; }
    const lit = e.kind === 'car' || e.kind === 'tanker'; if (lit && d < 140) a.shot('whoomp', p, k * (big ? 1.1 : 0.9), big ? 0.8 : up); /* the petrol takes, then it bangs */ a.shot(big ? 'explosion_big' : n > 1 ? 'bang_beat' : 'explosion', p, k, big ? 1 : up * (size === 'L' ? 0.88 : n > 1 ? 1 : 1 + 0.18 * busy * Math.random()), lit && !big ? 0.05 : 0, tone);
    if (Math.random() > busy * 0.8) a.shot('debris', p, 0.8 * k, 0.8, 0.7 + Math.random() * 0.5); if (big) a.shot('glass_big', p, 0.7, 0.85, 0.12); if (size === 'XL') a.shot('roll', p, pile ? 0.7 : 1, 1, 0.55 + late);
  }
  /** What is about to be heard for the first time: a house in sight has its sounds unpacked before anybody reaches it. Twice a second. */
  private lookT = 0; private arm = { id: '', n: 0 };
  private ahead(real: number, p: Vehicle): void {
    if ((this.lookT -= real) > 0) return; this.lookT = 0.5; const a = this.a, L = this.g.houses?.list; if (L) for (const h of L) if (h.stage < 3 && Math.abs(h.pos.x - p.pos.x) < 110 && Math.abs(h.pos.z - p.pos.z) < 110) { a.soon?.('fall'); break; }
  }
  /** One more shot on the roof: a click, and two taps in the hand when there was none left. */
  private rack(): void { const L = this.g.weapons?.look?.(), A = this.arm; if (!L) { A.id = ''; return; } if (A.id === L.id && L.shots > A.n) { const dry = A.n === 0; this.a.shot('loaded', null, dry ? 1 : 0.55, dry ? 1 : 1.12); if (dry) this.buzz?.play?.('loaded'); } A.id = L.id; A.n = L.shots; }
  dispose(): void { for (const f of this.off) f(); this.off.length = 0; }
  reset(): void { this.scrape = 0; this.box.reset(); this.cars.clear(); this.hits.reset(); this.cover = this.coverTo = 0; }

  /** Track for the current screen and mode. */
  private track(): Track {
    const m = this.g.modes?.view?.mode as ModeId | undefined, n = this.g.sky?.night ?? 1; this.day = n < (this.day ? 0.6 : 0.4); const roam = this.day ? 'roam_day' : 'roam';
    if (!this.g.playing) return this.g.ui?.screen === 'results' && m ? (m === 'race' ? 'race' : m === 'roam' ? roam : 'arena') : 'menu'; return m === 'race' ? 'race' : m === 'arena' || m === 'pileup' ? 'arena' : roam;
  }
  /** How exciting it is right now, 0..1. Races follow speed and place, free roam the chain, crash runs the money. */
  private mood(p: Vehicle): number {
    const V = this.g.modes?.view, mode = V?.mode, c = this.g.score?.chain, speed = clamp01(p.speed / 75), chain = c?.active ? clamp01((c.mult - 1) / 9) * 0.3 : 0, C = V?.crash;
    if (V?.phase === 'countdown' || V?.phase === 'intro') return 0.04; if (this.finished) return 0.25;
    if (mode === 'pileup' && C) {
      if (C.phase === 'crash') return 0.34 + 0.5 * Math.sqrt(clamp01(C.bill / Math.max(1, C.medals[2]))) + (C.detonator.ready ? 0.12 : 0) + this.heat * 0.16;
      if (C.phase === 'launch') return 0.45 + speed * 0.4; if (C.phase === 'done') return 0.3 + 0.12 * C.medal; return C.phase === 'cruise' ? 0.26 + speed * 0.2 : 0.3;
    }
    const last = V && V.laps > 1 && V.lap >= V.laps ? 0.12 : 0, base = mode === 'race' ? 0.36 + last + (V?.place === 1 ? 0.05 : 0) : mode === 'roam' ? 0.2 : 0.4, e = base + speed * 0.16 + (p.boosting ? 0.1 : 0) + this.heat * 0.25 + chain * (mode === 'roam' ? 1 : 0.7) + (this.g.tasks?.current ? 0.08 : 0) + (mode === 'arena' && (V?.timeLeft ?? 99) < 30 ? 0.18 : 0);
    return p.wrecked ? e * 0.35 : e;
  }
  /** Crash Mode: the hit that ends the run-up, the money, the medal. */
  private till(p: Vehicle, t: number): void {
    const V = this.g.modes?.view, C = V?.mode === 'pileup' ? V.crash : null, a = this.a, was = this.crashPhase; this.crashPhase = C?.phase ?? ''; if (!C) return;
    if (C.phase !== was) {
      if (C.phase === 'crash') { this.buzz?.play?.('first'); this.paid = C.bill; this.medal = C.medal; a.shot('first_hit', p.pos, 1, p.def?.handling?.mass > 2000 ? 0.88 : 1); this.heat = Math.min(1, this.heat + 0.3); }
      if (C.phase === 'done' && was === 'bill') a.shot('stamp', null, C.medal ? 1 : 0.55, C.medal ? 1 : 0.8, 0.45); // when the stamp on the bill hits the paper
    }
    if (C.phase !== 'crash' || C.bill <= this.paid || t < this.paidAt) return;
    const up = clamp01(C.bill / Math.max(1, C.medals[2])), jump = (C.bill - this.paid) / Math.max(1, C.medals[0]); if (jump < 0.01) return; this.paid = C.bill; this.paidAt = t + 0.075; a.shot('score_tick', null, clamp(0.65 + jump * 2, 0.65, 1.15), 0.8 * 2 ** (Math.sqrt(up) * 1.2));
  }
  private get buzz(): Partial<Buzzer> | undefined { return this.g.haptics as Partial<Buzzer> | undefined; }
  /** What the hands feel for as long as it lasts: tyres letting go, bodywork on a wall, the flame. */
  private hands(p: Vehicle, s: EngineState): void {
    const b = this.buzz; if (!b?.keep || p.wrecked) return; if (s.scrape > 0.2) b.keep('scrape', 0.8 + s.scrape * 0.5, 75); else if (s.skid > 0.42 && s.speed > 9) b.keep('drift', 0.7 + s.skid * 0.6, 170 - 80 * s.skid); else if (p.boosting) b.keep('purr', 1, 170);
  }
  /** Is there something overhead? Three looks: at the car, before it and behind it. One is a bridge, three are a tunnel. */
  private overhead(p: Vehicle, real: number): void {
    if (++this.look % 6 === 0 && this.g.physics?.ray) { let n = 0; const f = p.fwd, o = this.P2; for (let i = -1; i <= 1; i++) { o.x = p.pos.x + f.x * 11 * i; o.y = p.pos.y + 1.6; o.z = p.pos.z + f.z * 11 * i; if (this.g.physics.ray(o, UP, 15, Layer.WORLD)) n++; } if (n && this.coverTo === 0 && this.cover < 0.05 && p.speed > 24) this.a.shot('whoosh_near', null, 0.45 * clamp01(p.speed / 60), 0.6); this.coverTo = n / 3; }
    this.cover = damp(this.cover, this.coverTo, 9, real); if (this.cover < 0.01 && this.coverTo === 0) this.cover = 0; this.a.roof?.(this.cover);
  }
  private P2: V3 = { x: 0, y: 0, z: 0 };

  update(dt: number, real: number): void {
    this.buzz?.update?.(real);
    const g = this.g, a = this.a, t = g.time?.real ?? 0, M = this.manual, scale = g.time?.scale ?? 1, p = g.vehicles?.player, live = !!g.playing && !g.paused;
    if (t - M.listener > 0.5 && g.gfx?.camera) { const m = g.gfx.camera.matrixWorld.elements, P = this.P, F = this.F; P.x = m[12]; P.y = m[13]; P.z = m[14]; F.x = -m[8]; F.y = -m[9]; F.z = -m[10]; a.listener(P, F, live && p ? p.vel : this.still); }
    if (t - M.scale > 0.5 && !g.paused) { a.scale(scale); const was = this.scaleWas; this.scaleWas = scale; if (!live) this.slow = false; else if (!this.slow) { if (scale < 0.45 && scale < was - 0.004) { this.slow = true; a.shot('whoosh_slow', null, clamp(0.35 + (t - this.slowAt) / 8, 0.4, 1), 1); } }
      else { if (scale > 0.8) { this.slow = false; a.shot('slowmo_out', null, clamp(0.35 + (t - this.slowAt) / 8, 0.4, 1), 1); this.slowAt = t; this.buzz?.play?.('snapBack', 0.8); } } } // the pull of air starts with the way back up, so the punch lands when time runs at full speed again. A crash show drifts between a third and two thirds of full speed for ten seconds: that is one slow motion, not eight
    if (t - M.engine > 0.5 && p) {
      const voice = CAR_VOICE[p.def.id] ?? 'muscle';
      if (live) { this.till(p, t); this.overhead(p, real); this.ahead(real, p); this.rack(); this.scrape = damp(this.scrape, 0, 9, real); const s = this.box.update(p, voice, dt, clamp01(g.sky?.w?.wet ?? 0), this.scrape < 0.03 ? 0 : this.scrape); a.engine(s, voice); this.hands(p, s); } else a.engine(this.showroom(p, real), voice);
    }
    if (t - M.others > 0.5) { this.gather(live, dt); a.others(this.others); }
    const E = this.eng(), w = g.sky?.w; if (E) { if ((w?.storm ?? 0) > 0.15) a.soon?.('thunder'); const out = g.paused ? 0.25 : 1, d = p && g.world?.lanes && g.playing ? g.world.districtAt(p.pos.x, p.pos.z) : 'glasshouse'; E.weather((w?.rain ?? 0) * out, clamp01((w?.storm ?? 0) * 0.9 + Math.max(0, (w?.wind ?? 0) - 0.35)) * out, (d === 'glasshouse' ? 1 : d === 'candy' ? 0.7 : d === 'rustwater' ? 0.6 : 0.15) * out); }
    if (this.putBack) { this.putBack = false; if (live) a.shot('slowmo_out', null, 0.8, 1.25); }
    this.hits.flush(t); if (!M.music) a.music(this.track());
    if (t - M.energy > 1.5) {
      this.heat = Math.max(0, this.heat - real * 0.055); this.energy = g.playing && p ? this.mood(p) : 0.62; const ph = g.playing ? g.modes?.view?.phase ?? '' : '';
      if (ph === 'play' && this.phase === 'countdown') a.snap?.(0.66); else a.energy(clamp01(this.energy)); this.phase = ph; // the music holds its breath on the grid and drops on GO
      a.tint?.(g.playing && p && g.modes?.view?.mode === 'roam' && g.world?.lanes ? TINTS[g.world.districtAt(p.pos.x, p.pos.z)] ?? PLAIN : g.playing && this.day ? DAYLIGHT : PLAIN);
    }
    const k = g.tasks?.current; if (live && k?.id === 'repo') a.shot('siren', k.target ?? null, 1, 1);
  }
  /** Picking a car in the garage gives you a taste of its engine: two blips of the throttle and back to idle. */
  private showroom(p: Vehicle, real: number): EngineState | null {
    const on = this.g.ui?.screen === 'garage'; if (on && p.def.id !== this.shown) this.rev = 2.6; this.shown = on ? p.def.id : ''; if (!on) this.rev = 0; if (this.rev <= 0) return null;
    this.rev -= real; const t = 2.6 - this.rev, s = this.demo, gas = (t > 0.35 && t < 0.62) || (t > 1.0 && t < 1.42) ? 1 : 0; s.load = damp(s.load, gas, 16, real); s.rpm = damp(s.rpm, gas ? 0.9 : 0.09, gas ? 6 : 3.2, real); return s;
  }
  /** A car going past the window takes its air with it. Near misses have a bigger one of their own. */
  private passing(v: Vehicle, s: { ahead: number }): void {
    const p = this.g.vehicles.player, dx = v.pos.x - p.pos.x, dz = v.pos.z - p.pos.z, ahead = dx * p.fwd.x + dz * p.fwd.z, was = s.ahead; s.ahead = ahead; if (was === 0 || was > 0 === ahead > 0 || Math.abs(ahead - was) > 12) return;
    const side = Math.abs(dx * p.fwd.z - dz * p.fwd.x), gap = side - v.def.half.x - p.def.half.x, rel = Math.hypot(v.vel.x - p.vel.x, v.vel.z - p.vel.z), t = this.g.time?.real ?? 0; if (side > 8 || rel < 15) return;
    const close = gap < 2 && gap > -0.3; if (t - this.missAt < (close ? 0.1 : 0.4)) return; this.missAt = close ? t : t - 0.28; this.passed = close ? v.id : -1;
    if (close) this.a.shot('whoosh_near', v.pos, clamp(1.15 - gap * 0.2, 0.7, 1.15) * clamp(0.55 + rel / 120, 0.6, 1.2), (v.heavy ? 0.7 : 0.9) + rel / 260); else this.a.shot('whoosh_near', v.pos, clamp(rel / 95, 0.18, 0.62) * (1 - side / 14), (v.heavy ? 0.62 : 0.85) + rel / 260);
  }
  /** Rivals, trucks and pods near the ears, with a guess at what their engines are doing. */
  private gather(live: boolean, dt: number): void {
    const L = this.others; L.length = 0; if (!live) return; const g = this.g, me = this.P, all = g.vehicles?.list; if (!all) return; let n = 0;
    for (const v of all) {
      if (v.kind === 'player' || v.wrecked) continue; const dx = v.pos.x - me.x, dz = v.pos.z - me.z; if (dx * dx + dz * dz > 120 * 120) continue;
      let s = this.cars.get(v.id); if (!s) this.cars.set(v.id, (s = { rpm: 0.3, load: 0.3, v: v.speed, ahead: 0 })); this.passing(v, s); const acc = dt > 0 ? (v.speed - s.v) / dt : 0; s.v = v.speed; const top = v.def.handling.topSpeed || 30, x = clamp01(v.speed / top), saw = v.kind === 'rival' ? 0.45 + 0.5 * ((x * 4.6) % 1) : 0.15 + 0.8 * x;
      s.rpm = damp(s.rpm, saw, 8, dt); s.load = damp(s.load, clamp01(0.35 + acc * 0.09), 5, dt);
      const big = v.heavy || v.def.role === 'heavy' || TRUCKS.test(v.def.id), o = (this.pool[n] ??= { id: 0, pos: v.pos, vel: v.vel, rpm: 0, load: 0, big: false }); n++; o.id = v.id; o.pos = v.pos; o.vel = v.vel; o.rpm = s.rpm; o.load = s.load; o.big = big; o.voice = v.kind === 'rival' ? CAR_VOICE[v.def.id] : undefined; L.push(o);
    }
    if (this.cars.size > 80) this.cars.clear();
  }
}
