/**
 * CRASH MODE: drive to a marked spot in the open city, get shown the lovely breakable things, then break them.
 *
 *   cruise -> arrive -> guide -> launch -> crash -> bill -> done -> (again: launch) or (drive on: cruise)
 *   How the crash itself builds up, fires and slow motion included: show.ts. What the camera does: camera.ts.
 *
 * arrive is only an offer: the player keeps driving, START (or the lights) goes on to the guide. All of it happens inside one run of the game: no loading, no results screen. The whole state for the interface is `view.crash`
 * (CrashView). Buttons: confirm/bank/detonate/mayhem/flash or a fresh press of boost skip the talking; detonate, mayhem, confirm or boost
 * fire the detonator; holding drift slows time for a while; reset = again (before the first hit, and on the bill); back = drive on (to the free roam it was started from, if any);
 * confirm or bank = FINISH: the rest of the show runs by at three times the speed, all of it counted, then the bill. While `again` is set (a lost run) they and reset start over. A restart from the pause menu begins the same crash again. A crash that is left half way is still booked.
 *
 * Who counts: from the launch on everything that breaks near the site (radius + 48 m) is on the player's bill, whoever broke it.
 */
import { Layer, type CrashView, type Goal, type HouseInfo, type RunResult } from '../../core/contracts';
import type { EventMap, V3, Vehicle } from '../../core/types';
import { clamp, headingOf, wrapPi } from '../../core/math';
import { applyRun } from '../../tasks/economy';
import type { CrashSite } from '../../world/districts/data';
import type { EventDef } from '../events';
import type { Modes, Rules, Spot } from '../modes';
import { navOf } from '../../rivals/nav';
import { Lead as Guide, onRoads } from '../lead';
import { Steady } from '../steady';
import { ontoWay } from '../streets';
import { bends, brief, called, cap, Lead, nextTime, plain, shopsOf, stepPlace } from './aim';
import { Bill } from './bill';
import { Director } from './camera';
import { Deeds } from './deeds';
import { drawable, Feed, paintFor } from './feed';
import { allSites, EVENT, isOpen, keepMedals, medalOf, saved, SITE_LIST, siteById } from './list';
import { CrashMarks, LaunchMarks, type Pick as Pickup } from './marks';
import { line, type Say } from './officer';
import { big, BILL, BOOM, FIRE, HAND, HOLD, LEAD, money, need, OFFER, RAIL, RING, RUN, SHOW } from './prices';
import { Show, type Stage } from './show';
import { standFor } from './stands';
import { has, SPRINKLE, Sweep, TANK } from '../../vehicle/talents';
import { DRESSING } from './sites-glasshouse';
import { PROPS } from '../../world/propdefs';
import { FEEL } from '../../vehicle/feel';
import { HOUSE } from '../../score/tuning';

type Phase = CrashView['phase'];
/** What the interface needs besides CrashView: how many whole seconds the player still has, in the last ones; 0 = nothing to count. */ export interface Clock { secs?: number }
type Host = Pick<Modes, 'g' | 'view' | 'live' | 'event' | 'tally'> & { readonly light?: Modes['light'] };
/** What race-mode keeps for the open city: a suspended free roam and the place the player chose. Optional for tests. */
interface Home { readonly roamWaiting?: boolean; readonly goal?: Goal | null; setGoal?(g: Goal | null): void; driveOn?(): void }
/** In the middle of a crash these are FINISH. DETONATE and the R key are never among them. */
const ENDS = ['confirm', 'bank'] as const;
const SKIP = ['confirm', 'bank', 'detonate', 'mayhem', 'flash'] as const, v3 = (): V3 => ({ x: 0, y: 0, z: 0 });
const blank = (): CrashView => ({ phase: 'cruise', sites: [], labels: [], caption: '', plan: [], bill: 0, medals: [0, 0, 0], medal: 0, best: 0, detonator: { have: 0, need: BOOM.first, ready: false, blasts: 0 }, mult: 1, quiet: 0, lines: [] });
/** What falls off the ice cream truck, in this order. */ const CONES = ['x2', 'cash', 'boom'] as const;
/** Props are put down once per city, not once per run. */
const dressed = new WeakSet<object>(), BEEN = [9000, 1200, 600];

type Step = CrashSite['plan'][number];
/** What the set pieces let Crash Mode decide. */ type Fall = { aim?: V3 | null; hold?: ((id: string, by: number) => boolean) | null };
/** The same for street furniture, by index. */ type Kept = { explosives?: (x: number, z: number, r: number) => number[]; hold?: ((i: number, by: number) => boolean) | null; where?(i: number): V3 };
/** The label of a house that can fall stands over its door, metres. */ const SHOP = 4;
/** What stands this close to the marker of a set piece is its fuse, metres. */ const FUSE = 6.5;
/** Within reach of the place a step names (anywhere, if it names none). */
const round = (p: Step, at: V3, r: number): boolean => !p.at || Math.hypot(p.at.x - at.x, p.at.z - at.z) <= (p.radius ?? r);

export class CrashMode implements Rules {
  readonly grid = false; readonly outro = 1; readonly crash: CrashView & Clock = blank(); readonly bill = new Bill(); readonly feed: Feed; readonly director: Director; readonly marks: CrashMarks; readonly road: LaunchMarks; readonly show: Show;
  site: CrashSite | null = null; /** Seconds of game time since the first big hit. */ since = 0; /** Never hit anything. */ missed = false; /** Bot and tests: what this run did. */ readonly log = { hitAt: 0, encores: 0, steps: 0, maxSpeed: 0, direct: 0, /** Standing cars in each BOOM. */ caught: [] as number[] };
  /** What the last run paid (scrap, fame, unlocks). */ earned: RunResult | null = null;
  private t = 0; private talkT = 0; private talkRank = 0; private armed = true; private lookT = 0; private boostWas = true; private boostFrame = -1; private parkedV: { v: Vehicle; id: number }[] = []; private shotI = -1; private shots: CrashSite['shots'] = []; private guideT = 0; private lines: { text: string; amount: number }[] = [];
  private hit = false; private silence = 0; private lastBang = false; private slowLeft = 0; private tags = 0; private tagT = 0; private boomScale = 1; private seconds = 0; private airborne = 0; private idle = 0;
  private fuses: { t: number; v: Vehicle; id: number; own: boolean; /** What it has earned the player, in words. */ paid: string }[] = []; private doomed: { v: Vehicle; own: boolean }[] = []; private fired: string[] = []; private j = v3(); private w = v3(); private v = v3(); private spot_: Spot = { pos: v3(), heading: 0, speed: 0 }; private want: '' | 'again' | 'on' | 'guide' = ''; private stick = { steer: 0, throttle: 0, brake: 0, slow: false }; /** SLOW is held and there is some left: the wreck obeys better, the picture comes nearer. */ private slowing = false; private centre = v3();

  constructor(readonly m: Host) {
    const g = m.g; this.feed = new Feed(g); this.director = new Director(g); this.marks = new CrashMarks(g); this.road = new LaunchMarks(g); this.show = new Show(g, { feed: this.feed, director: this.director, doom: (v) => this.doomed.push({ v, own: false }), say: (k, r, t) => this.say(k, r, t), star: () => this.star(), over: () => !!this.crash.fast, reached: (id) => this.reached(id) } satisfies Stage); this.dress(); this.listen();
  }
  get phase(): Phase { return this.crash.phase; }
  /** While driving around a wreck is an accident; on site it is the point. */
  get wreckShow(): number { return this.phase === 'cruise' || this.phase === 'arrive' ? 3 : Infinity; }
  private get home(): Home { return this.m as unknown as Home; }
  private get running(): boolean { return this.m.live && this.m.event.mode === 'pileup' && (this.phase === 'launch' || this.phase === 'crash'); }
  /** Rolling, and the player has not hit anything yet. What breaks now is not their doing: it costs nothing and ticks nothing. */ private get early(): boolean { return this.phase === 'launch' && !this.hit; }
  private dress(): void {
    const g = this.m.g, P = g.props as unknown as object; if (!P || dressed.has(P) || !g.props.add || !g.world || !siteById('four-way')) return; dressed.add(P);
    for (const [t, x, z, h, n = 1, dx = 0, dz = 0] of DRESSING) for (let i = 0; i < n; i++) { const X = x + dx * i, Z = z + dz * i; g.props.add(t, { x: X, y: g.world.groundY(X, Z), z: Z }, h); }
  }

  // ================================================================ what happens in the world
  private listen(): void {
    const g = this.m.g, on = <K extends keyof EventMap>(k: K, f: (e: EventMap[K]) => void) => g.events.on(k, (e) => { if (this.running) f(e); });
    on('impact', (e) => {
      const P = g.vehicles.player, W = this.work, me = e.a === P || e.b === P, o = e.a === P ? e.b : e.a; if (this.early && !me) return; let own = me && W.hand;
      if (me && o && o !== P) { if (!own) Deeds.clear(o); /* it ran into a wreck that nobody steers */ else if (e.speed > 3) { W.threw(o); W.list.push({ def: o.def.id, id: o.id, at: { ...e.point }, self: true }); } if (e.speed > 5 && !this.handled.has(o.id)) { this.hit = true; if (own) { this.handled.add(o.id); this.byHand.push(o); } } }
      else if (!me) { const v = e.b && W.met(e.a, e.b); if (v && e.speed > 5) W.list.push({ def: v.def.id, id: v.id, at: { ...e.point }, self: false }); own = W.owns(e.a) || (!!e.b && W.owns(e.b)); }
      if (e.speed > 4) this.bill.paint(Math.min(40, e.speed), own); if (e.speed > 8) this.stir();
      const wall = me && !(o && o !== P) && Math.abs(e.normal.y) < 0.5; if (wall && this.short(P)) this.graze(P, e.speed); else if (me && this.phase === 'launch' && (o && o !== P ? e.speed > 9 : e.speed > 16 && wall)) this.hit = true;
      // nobody gets away with a bump: pods that were hit properly are written off, which keeps the chain going
      if (e.speed > (e.b ? 6.5 : 9)) for (const v of [e.a, e.b]) if (v && v.kind === 'traffic' && !v.wrecked) this.doomed.push({ v, own });
    });
    // booked after the step (settle): only then it is known who touched whom
    on('wreck', (e) => { const v = e.victim; if (v.kind === 'traffic' && !this.early && this.near(v.pos)) this.broken_.push({ v, by: e.by === 1 && e.cause === 'setpiece' }); });
    on('smash', (e) => {
      if (!this.near(e.pos) || (this.early && e.instigator !== 1)) return; const glass = e.type === 'house_wall' ? 'wall' : PROPS[e.type]?.hung ? 'front' : e.material === 'glass', f = clamp(e.force, 0.6, 2), worth = Bill.prop(e.value) * (glass ? 1 : f), own = this.mine(e.instigator, e.pos), p = this.bill.prop(e.value, f, glass, own);
      if (worth > 3_000) this.show.money(e.pos, worth); if (worth > 12_000) this.stir(0.8); if (own && p > 24_000) this.tag(p, e.pos, 1.2); const at = { x: e.pos.x, y: e.pos.y, z: e.pos.z }; if (own) { this.work.list.push({ def: e.type, id: -1, at, ...this.how(e.pos) }); if (PROPS[e.type]?.effect === 'explode' && this.handy(at, 9)) { if (this.dist(at) < 9 && this.bill.lit) this.litAt = this.since; this.light(at, FUSE); } } else if (this.phase === 'crash') this.gone.push({ def: e.type, id: -1, at, r: 0 });
    });
    on('explosion', (e) => {
      if (!this.near(e.pos) || (this.early && e.instigator !== 1)) return; const S = this.show; if (S.licking) { this.stir(); return; } /* the fire that waits for the star attraction: a warning, not on the bill */ const k = clamp(e.radius / 6, 0.6, 3), own = this.mine(e.instigator, e.pos); if (S.banging) this.bill.ember(S.bangs); else this.bill.blast(k, own);
      S.money(e.pos, BILL.blast * k * (S.banging ? 0.4 * (1 + BILL.chain * (S.bangs - 1)) : 1)); this.stir(); if (this.phase !== 'crash') return; S.spread(e.pos, e.radius); if (!own && !S.banging && !this.lastBang) this.gone.push({ def: '', id: -1, at: { x: e.pos.x, y: e.pos.y, z: e.pos.z }, r: e.radius });
    });
    on('setPieceFired', (e) => { this.stir(); if (e.by === 1 && (this.work.warm || this.lighting) && !this.show.staging) { this.ownPiece.add(e.id); this.fired.push(e.id); } else this.gone.push({ def: e.id, id: -2, at: e.pos, r: 0 }); /* what the fire at the end brings down is no step of the plan */ this.show.more(RUN.perPiece); this.director.veil.fallen(e.id); this.director.piece(e.id, e.pos); if (this.ownPiece.has(e.id) || this.site!.plan.some((p) => p.ref === e.id)) { this.falls = { id: e.id, pos: e.pos, t: this.since }; if (this.lastBang || this.crash.fast) this.turnTo(e.id); /* after FINISH also what a chain of bangs fells by itself: the pumps of LAST GASP stand near the tanker */ } this.silence = -0.5; if (!this.lastBang) g.fx.slowmo(0.45, 0.5, 0.5); /* in the finale nobody waits for it in slow motion */ });
    on('setPieceLanded', (e) => this.down(e.id, e.pos));
    on('houseDown', (e) => this.shut(e));
  }
  /** A thing breaks in the player's name: is it the wreck that does it, or their BOOM? Glass far away takes a moment to hear of a blast. */
  private how(at: V3): { self: boolean; boom: boolean } { const t = this.since - this.boomAt; return { self: this.work.hand && this.dist(at) < 7 && t > 0.4, boom: t < BOOM.glass && this.ownBoom }; } /** The last BOOM was the player's, not the one that ends every run. */ private ownBoom = false;
  /** The last fall gets the last picture: at once, or as soon as the last blast has been seen. */
  private turnTo(id: string): void { if (standFor(id, this.site!.id)) this.cue = { id, t: this.lastBang ? Math.max(0.001, this.lastAt + SHOW.leave - this.show.real) : 0.001 }; }
  private cue: { id: string; t: number } | null = null;
  /** The nearest set piece of the plan that still stands, and where its marker is: that is where the fire runs to. */
  private star(): { id: string; pos: V3 } | null { const s = this.site!; let best: number = FIRE.reach, to: { id: string; pos: V3 } | null = null; for (const p of s.plan) { if (p.kind !== 'setpiece') continue; const q = this.m.g.setpieces.list.find((x) => x.id === p.ref); if (!q || q.fired) continue; const d = Math.hypot(q.pos.x - s.focus.x, q.pos.z - s.focus.z); if (d < best) { best = d; to = { id: q.id, pos: p.mark ? { x: p.mark.x, y: 0, z: p.mark.z } : q.pos }; } } return to; }
  /** The fire has got to the star attraction and burns round it. The player can still be first: the marker says how long. */
  private reached(id: string): void { const s = this.site!, i = s.plan.findIndex((p) => p.ref === id && p.kind === 'setpiece'); if (i < 0 || this.crash.plan[i].done || this.dropped.has(i) /* they know that it is too far */) return; const one = this.first(); if (one >= 0 && one !== i && this.show.real > RUN.longest - LEAD.ample && this.busy(one, i)) this.hotOf = i; else this.hurry(i); }
  /** The fire is at this one, but the player is on the way to another open step: nobody is sent two ways at once. HURRY waits until that is done or given up. */ private hotOf = -1; private onWay = -9;
  private hurry(i: number): void { this.hotOf = -1; this.crash.plan[i].hot = true; this.hotAt = this.show.real; const n = Math.round(RUN.longest - this.hotAt); if (n < 2) return; /* too late to read it */ this.m.g.ui.callout('Hurry', `${n} seconds, then the fire takes ${this.site!.plan[i].name}`, 'hot'); this.say('fire', 4, 2.6); }
  /** Is the player at step `one`, or on the way there, with a real chance to get there? For as long as they steer it is that when it is the nearer one or the way they go, and a bounce the wrong way is forgiven for a moment. */
  private busy(one: number, hot: number): boolean {
    const g = this.m.g, P = g.vehicles.player, s = this.site!, q = stepPlace(g, s, s.plan[one], P.pos, this.spare, this.waits), x = q.x - P.pos.x, z = q.z - P.pos.z, a = Math.hypot(x, z), now = this.show.real; if (a <= LEAD.there) { this.onWay = now; return true; } if (this.since - this.leanAt > 0.6 || (a - LEAD.there) / LEAD.pace > RUN.longest - now) return false;
    const m = s.plan[hot].mark ?? s.plan[hot].at ?? s.focus, b = Math.hypot(m.x - P.pos.x, m.z - P.pos.z); if (a < b || P.vel.x * x + P.vel.z * z > 0.5 * a * Math.max(3, P.speed)) this.onWay = now; return now - this.onWay < 0.7;
  }
  private hotAt = 0; /** Since HURRY the marker belongs to the target with the deadline. */ private rush = false;
  /** A BOOM at the marker, or what stands there blown up by the player, always sets off the thing the plan is about, also when half of the fuse has burnt already. */
  private light(at: V3, r: number): void {
    const s = this.site!; s.plan.forEach((p, i) => { const m = p.mark; if (p.kind !== 'setpiece' || !m || !this.open(i) || Math.hypot(m.x - at.x, m.z - at.z) > r || this.lit.some((q) => q.id === p.ref)) return; const q = this.m.g.setpieces.list.find((x) => x.id === p.ref); if (q) this.lit.push({ id: q.id, t: 0.2 + Math.min(0.7, Math.hypot(m.x - q.pos.x, m.z - q.pos.z) / 110) }); });
  }
  /** Fuses that the player has lit and that still burn. */ private lit: { id: string; t: number }[] = []; private lighting = false;
  private fuse(dt: number): void { for (let i = this.lit.length - 1; i >= 0; i--) { const q = this.lit[i]; if ((q.t -= dt) > 0) continue; this.lit.splice(i, 1); const F = this.site!.focus; this.lighting = true; this.m.g.setpieces.fire(q.id, 1, { x: F.x, y: F.y ?? 0, z: F.z }); this.lighting = false; } }
  /** Explosives at the marker of a step that is still open: only the player sets them off. */ private kept = new Set<number>();
  /** May this thing not go off yet? Nobody but the player takes the target of an open step away. After the last blast it is the fire at its foot, and nothing else (staging): in its own moment, one at a time, so that the picture is there. */
  private keep(by: number, at: V3, r: number): boolean { return !(by === 1 && (this.work.warm || this.lighting) && this.handy(at, r)) && !this.show.staging && (!this.crash.fast || this.lastBang); }
  /** Is a bang there the player's doing? The car hits it, the wreck that somebody steers is right there, or they fired a BOOM or drove into something explosive in the last seconds. What the first hit alone has set burning is not: a chain that runs on by itself does no step for somebody who only watches. */
  private handy(at: V3, r: number): boolean { return this.lighting || this.since < 0.4 || this.since - Math.max(this.boomAt, this.litAt) < HAND.fuse || (this.bill.lit && this.dist(at) < r); }
  /** When the wreck last drove into something explosive, steered. */ private litAt = -9;
  /** Close enough to be part of this crash? Whatever happens three streets away is somebody else's form. */
  private near(p: V3): boolean { const F = this.site!.focus, R = this.site!.radius + 48; return this.phase !== 'crash' || Math.hypot(p.x - F.x, p.z - F.z) < R || Math.hypot(p.x - this.heart.x, p.z - this.heart.z) < R; }
  /** A set piece lies where it lies, and goes on the bill once. */
  private down(id: string, pos: V3): void {
    if (this.paid.has(id)) return; this.paid.add(id); if (this.falls?.id === id) this.falls = null; const g = this.m.g, own = this.ownPiece.has(id), p = this.bill.piece(id, own), up = own ? this.raise(BILL.pieceMult) : ''; this.stir(); const last = this.lastBang && this.director.subject === id; this.director.landed(id, pos); this.show.money(pos, BILL.piece * 0.4); if (!last && !this.lastBang) g.fx.slowmo(0.3, 0.7, 0.6); else if (last && !/^wheel/.test(id)) this.later(0.05, 0.3, 0.7, 0.6); /* a wheel is seen rolling on, and nothing else holds up the last fall */ this.show.landed(last); if (last) this.calm = this.since + 0.3; this.say(/crane/.test(id) ? 'crane' : 'piece', 3);
    const i = this.site!.plan.findIndex((q) => q.kind === 'setpiece' && q.ref === id), tip = own || i < 0 ? 0 : this.tip(i); if (tip) g.ui.callout('Lucky bonus', `The fire got ${this.site!.plan[i].name}, +${money(tip)}`, 'cool'); else g.ui.callout(big(p), up, 'hot'); /* the call-out says the price: no tag beside it */
  }
  private paid = new Set<string>();
  /** A house is closed for good. */
  private shut(e: EventMap['houseDown']): void { if (!this.near(e.pos) || (this.early && e.by !== 1)) return; const own = this.mine(e.by, e.pos), p = this.bill.house(e.size, own), up = own && this.bill.houses <= BILL.houses ? this.raise(1) : ''; this.stir(); this.show.more(RUN.perHouse); this.show.money(e.pos, p); if (own) { this.m.g.ui.callout(HOUSE[e.size].say, [big(p), up].filter(Boolean).join(', '), 'hot'); this.say('house', 2); } }
  /** Good steering pays: everything counts once when the player's wreck hits it, and every second one raises the whole bill. */
  private bullseye(v: Vehicle): void { if (v.wrecked && !this.fresh.has(v.id)) { const p = this.bill.again(v.def.id); this.show.money(v.pos, p); this.tag(p, v.pos, 1.8); } this.log.direct++; this.show.more(RUN.perHit); if (this.log.direct % BILL.perMult) return; if (this.raise(1)) this.m.g.ui.callout(`BILL x${this.bill.mult}`, `${this.log.direct} hit by hand`, 'hot'); }
  /** Who did it: hits count as the player's own while they lean on the stick, after a blast, after the first hit. Lying in the road and being run into is not skill. */ private work = new Deeds();
  /** `by` says the player, and it is true: not a lying wreck that somebody shoved into something, and not a chain that goes on without them. */
  private mine(by: number, at: V3): boolean { return by === 1 && this.work.warm && (this.work.hand || this.dist(at) > 6); }
  private dist(at: V3): number { const P = this.m.g.vehicles.player.pos; return Math.hypot(at.x - P.x, at.z - P.z); }
  /** Written off since the last step, still to be booked. `by` = by an explosion or a set piece in the player's name. */ private broken_: { v: Vehicle; by: boolean }[] = [];
  /** One wreck goes on the bill. */
  private wrote(v: Vehicle, own: boolean): void {
    const g = this.m.g, P = g.vehicles.player, D = this.crash.detonator, worth = Bill.car(v.def.id), pos = v.pos; this.lastWreck = this.since; if (!own && this.show.guest?.v !== v) this.gone.push({ def: v.def.id, id: v.id, at: { x: pos.x, y: pos.y, z: pos.z }, r: 0 }); this.fresh.add(v.id); const price = this.bill.car(v.def.id, v.heavy, own, own && this.handled.has(v.id) && has(P, 'longvehicle') ? this.sweep.pay(this.seconds, 1) : 1);
    this.stir(); this.show.money(pos, own ? worth : worth * 0.055); if (own) this.tag(price, pos, 1.8); if (has(P, 'sprinkles') && ++this.cones % SPRINKLE === 0) this.road.drop({ x: pos.x * 0.65 + P.pos.x * 0.35, y: g.world.groundY(pos.x, pos.z), z: pos.z * 0.65 + P.pos.z * 0.35 }, CONES[(this.cones / SPRINKLE - 1) % CONES.length]);
    if (!D.ready && !this.lastBang) { D.have = Math.min(D.need, D.have + 1); if (this.phase === 'crash' && D.have >= D.need) this.ready(); }
    if (this.bill.grown) { const m = this.raise(1); if (m) g.ui.callout(`${this.bill.wrecks} CARS`, `${m}, the pile-up pays ${big(this.bill.pile)}`, 'hot'); }
    let up = ''; if (v.heavy) { if (own) up = this.raise(BILL.heavyMult); this.say(v.def.id === 'tanker' ? 'tanker' : 'heavyHit', 2); g.fx.shake(0.5, pos); } else if (v.def.id === 'bus') this.say('bus', 1);
    if (v.def.id === 'tanker') this.fuses.push({ t: 0.45, v, id: v.id, own: own && this.work.flung(v), paid: own ? [`+${money(price)}`, up].filter(Boolean).join(', ') : '' }); /* the fireball is the player's when they hit the tanker themselves or blasted it, not when something they threw did */
  }
  /** Set pieces that the player brought down: with a blast or while steering. The fire at the end may bring down others, cheaper. */ private ownPiece = new Set<string>();
  /** Touched by the player in this run. */ private handled = new Set<number>(); private fresh = new Set<number>(); private byHand: Vehicle[] = []; private boomAt = -9; private hopT = 0; private wedged = 0;
  /** Something broke: it is not over yet. k = how much of the silence it ends. */
  private stir(k = 1): void { if (this.silence > 0) this.silence *= 1 - k; }
  private tag(n: number, at: V3, up: number): void { if (this.tags >= 6) return; this.tags++; this.w.x = at.x; this.w.y = at.y + up; this.w.z = at.z; this.m.g.ui.tag(money(n), this.w); }
  /** Returns the words for a call-out, nothing when the multiplier is at its top already: nobody is told about a rise that did not happen. */
  private raise(by: number): string { const was = this.bill.mult; this.bill.raise(by); if (this.bill.mult <= was) return ''; this.m.g.audio.play('chain_up', { rate: 1 + 0.04 * this.bill.mult }); return `Bill x${this.bill.mult}`; }
  /** The officer talks. A higher rank interrupts, an equal one waits its turn. */
  private say(k: Say | '', rank = 0, secs = 2.8, text?: string): void { if (this.talkT > 0.6 && rank <= this.talkRank) return; this.crash.caption = text ?? (k ? line(k) : ''); this.talkT = secs; this.talkRank = rank; }

  // ================================================================ coming and going
  begin(e: EventDef, again: boolean): void {
    const g = this.m.g, s = siteById(e.id); if (keepMedals(g.save.d)) g.save.touch(); this.dress(); this.m.view.crash = this.crash; this.crash.sites.length = 0; this.want = ''; this.boostWas = true; this.crash.caption = ''; this.talkT = 0; this.armed = !this.marks.inside(RING * 1.5); this.road.show(false); this.site = null; const M = this.m as { fromMenu?: boolean; fromRoam?: boolean }; this.visitor = !!M.fromRoam || (this.visitor && again && !M.fromMenu); const back = again && !s && !M.fromMenu ? siteById(this.broken) : undefined; this.broken = ''; const C = this.crash; C.site = undefined; C.plan = []; C.lines = []; C.labels = []; C.bill = C.medal = 0; C.mult = 1; C.over = false; this.enter('cruise'); this.refresh();
    if (back) { this.pick(back); this.launch(); } // RESTART in the middle of a crash: the same crash again, at once, not the open city
    else if (s) { this.pick(s); if (again && !M.fromMenu) this.launch(); else this.guide(); } else { const to = this.home.goal?.kind === 'site' ? siteById(this.home.goal.id) : undefined; if (to) this.m.light?.set(to.hour ?? 0.5, to.weather ?? 'clear'); /* on the way there it is already the right time of day */ this.face(20); g.traffic.setEnabled(true); this.say('cruise', 0, 4); }
  }
  /** The open city starts, and goes on after a crash, on the road that leads to the next site, facing the way: as in free roam (streets.ts). */
  private face(speed: number, at: V3 = this.m.g.vehicles.player.pos): boolean {
    const g = this.m.g, P = g.vehicles.player, to = this.m.view.next, nav = navOf(g.world as never), o = this.spot_; if (!to || !nav || !ontoWay(g, nav, P, onRoads(nav, to), o, { ...at })) return false; g.vehicles.place(P, o.pos, o.heading, speed, true); this.blank(true); g.camera.cut(); return true;
  }
  /** Medals and bests for the map, and which site to suggest. */
  private refresh(): void {
    const g = this.m.g, d = g.save.d, S = this.crash.sites, all = allSites(); if (S.length !== all.length) { S.length = 0; for (const s of all) S.push({ id: s.id, name: s.name, pos: { x: s.ring.x, y: s.ring.y ?? g.world.groundY(s.ring.x, s.ring.z), z: s.ring.z }, medal: 0, open: false }); }
    for (let i = 0; i < all.length; i++) { S[i].medal = medalOf(d, all[i].id); S[i].open = isOpen(d, all[i].level); }
    // the player's own choice first; else one suggestion, and it stays until the player gets there. New ones: near by, a better medal to win, not where they just came from
    const P = g.vehicles.player.pos, goal = this.home.goal, own = goal?.kind === 'site' ? S.find((q) => q.id === goal.id) : undefined; let to = own ?? S.find((q) => q.id === this.crash.suggest && q.open);
    if (!to) { let best = 1e9; for (const s of S) { if (!s.open) continue; const k = Math.hypot(s.pos.x - P.x, s.pos.z - P.z) + s.medal * 160 + (this.site?.id === s.id ? 9000 : BEEN[this.lately.indexOf(s.id)] ?? 0); if (k < best) { best = k; to = s; } } }
    const other = goal && goal.kind !== 'site' ? goal : null; this.crash.suggest = other ? undefined : to?.id; if (this.phase !== 'cruise') { this.m.view.next = undefined; return; } this.m.view.next = (other ?? to)?.pos; this.m.view.objective = to ? 'Drive to the orange pillar' : 'Drive to an orange pillar'; /* which one stands on the sign: "Crash site: Level Five" */
  }
  /** The last three sites, newest first: nobody wants to be sent back where they came from. */ private lately: string[] = [];
  /** The goal is a find that is still to be found: with it the way there is over. One that was found long ago can still be driven to. */ private sought = false;
  /** The way through the streets to that site, told as in free roam (roam.ts): line on the map, arrow, metres, and every turn on the sign. */ private guide_ = new Guide(); private steady = new Steady(); private shown = '';
  private way(dt: number): void {
    const g = this.m.g, V = this.m.view, me = g.vehicles.player, G = this.home.goal, had = G?.kind === 'find' && !!(g.tasks?.collect as { found?(id: string): boolean } | undefined)?.found?.(G.id); if (had && this.sought) { this.sought = false; this.home.setGoal?.(null); this.refresh(); return; } this.sought = G?.kind === 'find' && !had;
    const to = V.next, id = to ? `${Math.round(to.x)},${Math.round(to.z)}` : ''; if (id !== this.shown) { if (this.shown) this.blank(); this.shown = id; } if (!to) return; const L = this.guide_; L.step(g, navOf(g.world as never), me, to, dt);
    V.aim = L.aim; V.left = L.left; V.route = L.route; V.path = L.path; V.turn = L.sign.turn; V.turn2 = L.sign.turn2; V.around = L.sign.around; V.then = me.wrecked ? null : L.then; V.road = L.road; this.steady.step(me, V, to, L.left, L.wild, dt, L.wild || L.sign.around ? L.aim : null);
  }
  /** Nothing on the sign. put = the car was just put on the road facing the way: then the first picture shows the first turn. */
  private blank(put = false): void { const V = this.m.view; this.shown = ''; this.guide_.clear(put); this.steady.clear(put); V.compass = V.around = V.via = false; V.route = V.path = V.aim = V.left = undefined; V.road = V.turn = V.turn2 = V.then = V.missed = null; }
  private pick(s: CrashSite): void {
    const g = this.m.g, C = this.crash, b = saved(g.save.d, s.id); this.site = s; C.site = { id: s.id, name: s.name, blurb: s.blurb }; C.medals = s.medals; C.best = b?.best ?? 0; C.cars = 0; C.most = b?.pile ?? 0; C.won = medalOf(g.save.d, s.id); C.medal = 0; C.lines = []; C.labels = []; C.bill = 0; C.mult = 1; C.quiet = 0; C.over = false; C.fast = C.again = C.finish = C.last = false; /* also after a RESTART in the last look */ C.tip = C.paid = C.brought = undefined; C.boom = undefined; C.mark = null; C.plan = s.plan.map((p) => ({ text: p.text, done: false, bonus: p.bonus, now: false, lucky: 0, hot: false })); this.feed.load(s); this.director.veil.load(s.focus, s.id);
  }
  private enter(p: Phase): void { this.crash.phase = p; this.t = 0; if (p !== 'cruise') this.m.view.next = undefined; this.blank(); this.m.view.objective = p === 'cruise' ? 'Drive to an orange pillar' : ''; }
  /** Everything stands again, the car waits on its line, the queue is in place. */
  private stage(speed: number): void {
    const g = this.m.g, s = this.site!, P = g.vehicles.player; this.tow(); g.props.restore(); g.setpieces.restore(); g.houses?.restore(); this.director.veil.again(); (g.fx as { reset?(): void }).reset?.(); this.cue = null; this.fuses.length = this.doomed.length = this.broken_.length = this.fired.length = this.gone.length = this.lit.length = 0; this.alone.clear(); this.falls = null; this.work.reset(); this.bill.clear();
    const y = s.launch.y ?? g.world.groundY(s.launch.x, s.launch.z); g.vehicles.place(P, { x: s.launch.x, y: y + 0.05, z: s.launch.z }, s.launch.heading, speed, true); P.boost = P.boostMax; let n = 0;
    for (const q of s.parked) {
      const def = drawable(g, q.def), d = g.vehicles.defs[def]; if (!d) continue; const step = d.half.z * 2 + (q.gap ?? 1.6);
      for (let i = 0; i < (q.count ?? 1) && n < RUN.parked; i++, n++) { const x = q.x + Math.sin(q.heading) * step * i, z = q.z + Math.cos(q.heading) * step * i, v = g.vehicles.spawn(def, 'traffic', { x, y: (q.y ?? g.world.groundY(x, z)) + 0.03, z }, q.heading, { speed: 0, ...paintFor(def, (a) => g.rng.pick(a)) }); this.parkedV.push({ v, id: v.id }); }
    }
    this.road.load(s); const F = g.setpieces as Fall; F.aim = { x: s.focus.x, y, z: s.focus.z }; F.hold = (id, by) => { const p = s.plan.find((q) => q.ref === id && q.kind === 'setpiece'); if (!p) return false; const at = g.setpieces.list.find((q) => q.id === id)!.pos; return this.keep(by, p.mark && this.dist(p.mark as V3) < this.dist(at) ? (p.mark as V3) : at, 16); }; // nothing brings down the star attraction for as long as the player can still do it: not the traffic, not the fire of the show
    const K = g.props as Kept; this.kept.clear(); for (const p of s.plan) if (p.kind === 'setpiece' && p.mark) for (const i of K.explosives?.(p.mark.x, p.mark.z, FUSE) ?? []) this.kept.add(i); K.hold = (i, by) => this.kept.has(i) && this.keep(by, K.where!(i), 9);
  }
  /** Take our cars off the road. */
  private tow(): void { const V = this.m.g.vehicles; this.feed.clear(); for (const { v, id } of this.parkedV) if (V.byId(id) === v) V.despawn(v); this.parkedV.length = 0; const F = this.m.g.setpieces as Fall; F.aim = F.hold = null; (this.m.g.props as Kept).hold = null; this.kept.clear(); }

  /** What the player had earned in the open city when they turned in here. A crash is paid by its bill: the points and the chain that the score keeps counting meanwhile are not city points. */ private city = { score: 0, wrecks: 0, smashes: 0, bestChain: 0, houses: 0, mayhem: 0 };
  private arriveClean(): void { const S = this.m.g.score, T = this.m.tally; if (this.phase !== 'cruise' && this.phase !== 'arrive') return; S?.bank?.(true); this.city = { score: S?.total ?? 0, wrecks: T.wrecks, smashes: T.smashes, bestChain: T.bestChain, houses: T.houses, mayhem: S?.mayhem ?? 0 }; }
  /** Back in the city with exactly that, and no chain running. */
  private leaveClean(): void { const S = this.m.g.score as unknown as { reset?(): void; carry?(n: number): void; addMayhem?(n: number): void; mayhem: number } | undefined, { score, mayhem, ...tally } = this.city; S?.reset?.(); S?.carry?.(score); S?.addMayhem?.(Math.max(0, mayhem - S.mayhem)); Object.assign(this.m.tally, tally); }
  private guide(): void {
    this.arriveClean(); const g = this.m.g, s = this.site!; this.m.light?.set(s.hour ?? 0.5, s.weather ?? 'clear'); const known = (saved(g.save.d, s.id)?.best ?? 0) > 0; this.visit(s); this.enter('guide'); this.stage(0); g.traffic.setEnabled(false); g.traffic.setEnabled(true); this.marks.show(false); this.road.show(true);
    this.shots = known ? [{ ...s.shots[0], seconds: 1.3 }, { ...s.shots[s.shots.length - 1], seconds: 1.1 }] : s.shots; this.shotI = -1; this.guideT = 0; this.talkT = 0; this.boostWas = true; g.gfx.post.fade = 0.8; g.audio.play('task_start'); this.next();
  }
  /** Next picture of the guide, with its labels and its line. */
  private next(): void {
    const s = this.site!, C = this.crash; this.shotI++; C.labels = []; if (this.shotI >= this.shots.length) { this.launch(); return; } const h = this.shots[this.shotI], end = this.shotI === this.shots.length - 1; this.t = 0; this.talkT = 0; this.director.play(h);
    if (!end) { // what the middle of this move looks at
      const near = (T: CrashSite['targets']): Say => { const L = h.lookTo ?? h.look; let best = 1e9, k: Say = 'props'; for (const q of T) { const d = Math.hypot(q.at.x - (h.look.x + L.x) / 2, q.at.z - (h.look.z + L.z) / 2); if (d < best) { best = d; k = q.kind; } } return k; };
      const lt = h.lookTo ?? h.look, cx = (h.from.x + h.to.x) / 2, cy = (h.from.y + h.to.y) / 2, cz = (h.from.z + h.to.z) / 2, lx = (h.look.x + lt.x) / 2 - cx, ly = (h.look.y + lt.y) / 2 - cy, lz = (h.look.z + lt.z) / 2 - cz, L = Math.hypot(lx, ly, lz) || 1;
      const shops = shopsOf(this.m.g, s).map((h) => ({ label: h.name, note: `falls down, ${brief(BILL.house[h.size])}`, at: { x: h.pos.x, y: h.pos.y + SHOP, z: h.pos.z }, kind: 'setpiece' as const, room: Math.max(h.hx, h.hz) + 2 })), seen = [...s.targets.map((q) => ({ ...q, room: 0 })), ...shops].map((q) => { const y = q.at.y ?? this.m.g.world.groundY(q.at.x, q.at.z) + 2.5, dx = q.at.x - cx, dy = y - cy, dz = q.at.z - cz, d = Math.hypot(dx, dy, dz) || 1; return { q, y, d, a: Math.acos(clamp((dx * lx + dy * ly + dz * lz) / d / L, -1, 1)) }; }).filter((o) => o.a < 0.6 && o.d < 110 && this.sees(cx, cy, cz, o.q.at.x, o.y, o.q.at.z, o.d, o.q.room)).sort((a, b) => a.a * 40 + a.d * 0.2 - b.a * 40 - b.d * 0.2 - (a.q.room ? 12 : 0) + (b.q.room ? 12 : 0) /* it stands at the edge of the site, and nobody would look there */).slice(0, 3);
      C.labels = seen.map(({ q, y }) => ({ text: q.label, note: q.note, pos: { x: q.at.x, y, z: q.at.z }, kind: q.kind })); if (this.shotI === 0) this.say('', 9, h.seconds, s.blurb); else this.say('', 9, h.seconds + 0.2, line(seen[0]?.q.kind ?? near(s.targets) /* no label fits into this picture: at least the words are about what it shows */));
    } else this.say('', 9, h.seconds + 1, line('plan'));
    const k = Math.min(C.plan.length - 1, Math.floor((this.shotI / Math.max(1, this.shots.length - 1)) * C.plan.length)); C.plan.forEach((p, i) => { p.now = end || i === k; }); this.m.g.audio.play('whoosh_near', { vol: 0.5 });
  }
  /** No label for things behind a building. */
  private sees(x: number, y: number, z: number, tx: number, ty: number, tz: number, d: number, /** The thing itself reaches so far. */ room = 0): boolean { this.j.x = x; this.j.y = y; this.j.z = z; this.w.x = (tx - x) / d; this.w.y = (ty - y) / d; this.w.z = (tz - z) / d; const h = this.m.g.physics.ray(this.j, this.w, d, Layer.WORLD); return !h || h.dist > d - 5 - room; }
  /** Rolling. This is also the instant retry: nothing here loads or waits. */
  private launch(): void {
    const g = this.m.g, s = this.site!, C = this.crash, P = g.vehicles.player; this.arriveClean(); this.abandon(); this.arrived(); this.pick(s); this.m.light?.set(s.hour ?? 0.5, s.weather ?? 'clear'); this.enter('launch'); this.director.off(); g.traffic.setEnabled(false); this.stage(s.launch.speed); this.feed.begin(s); this.marks.show(false); this.road.show(true);
    this.hit = this.missed = this.lastBang = false; this.since = this.silence = this.seconds = this.airborne = this.idle = 0; this.show.reset(); this.lead.reset(); this.rush = false; this.slowLeft = RUN.slow; this.boomScale = 1; this.boostWas = true; this.talkT = 0; Object.assign(this.log, { hitAt: 0, encores: 0, steps: 0, maxSpeed: 0, direct: 0, caught: [] }); this.handled.clear(); this.ownPiece.clear(); this.paid.clear(); this.nearest = 1e9; this.over = this.hotOf = -1; this.fell = false; this.railT = 0; this.sworn = -1; this.dropped.clear(); this.chance.clear(); this.shop_ = null; this.jams = 0; this.from.x = 1e9; this.told = this.line_ = this.said = ''; this.onWay = -9; C.boom = undefined; this.fresh.clear(); this.byHand.length = 0; this.sweep.reset(); this.cones = 0; this.boomAt = this.flown = this.litAt = this.leanAt = -9; this.sure = false; this.slow.t = this.still = this.hopT = this.wedged = this.vaultT = this.lastWreck = this.wetT = this.spat = this.underT = 0;
    const D = C.detonator; D.have = 0; D.need = need(0); D.ready = false; D.blasts = 0; C.plan.forEach((p, i) => (p.now = i === 0)); g.camera.mode = 'chase'; g.camera.cut(); g.gfx.post.fade = 0.7; g.audio.play('go'); { let t = line('launch'); if (/^straight on/i.test(t) && bends(s)) t = line('launch'); /* never the same one twice */ this.say('', 5, 2.4, t); } P.rig.brakeLight = false;
    g.ui.callout(s.name.toUpperCase(), `Gold: ${big(s.medals[2])}`, 'cool');
  }
  /** A crash that is left half way still counts: the bill, the medal, the visit. */
  private abandon(): void { if (this.site && this.phase === 'crash' && this.bill.total > 0) { this.roundUp(); this.write(); this.book(0.4); } }
  /** Left for free roam (DRIVE ON, or BACK TO ROAM on the pause screen): on the road by the site, or simply here. */
  wayOut(): { pos: V3; heading: number } {
    const g = this.m.g, s = this.site, P = g.vehicles.player; if (!s || this.phase === 'cruise' || this.phase === 'arrive') { const r = g.world.resetPoint(P.pos, headingOf(P.fwd.x, P.fwd.z)); return { pos: { ...r.pos }, heading: r.heading }; }
    const r = g.world.resetPoint({ x: s.ring.x, y: s.ring.y ?? g.world.groundY(s.ring.x, s.ring.z), z: s.ring.z }, s.launch.heading); return { pos: { ...r.pos }, heading: r.heading };
  }
  private driveOn(): void {
    this.abandon(); const g = this.m.g, s = this.site!, P = g.vehicles.player, r = this.wayOut(); this.director.off(); this.tow(); this.road.show(false); g.vehicles.place(P, r.pos, r.heading, 16, true); this.leaveClean(); P.boost = P.boostMax * 0.6; g.traffic.setEnabled(false); g.traffic.setEnabled(true); g.camera.mode = 'chase'; g.camera.cut(); g.gfx.post.fade = 0.7;
    const C = this.crash; this.armed = false; this.lately = [s.id, ...this.lately.filter((x) => x !== s.id)].slice(0, 3); C.suggest = undefined; C.site = undefined; C.labels = []; C.plan = []; C.lines = []; C.bill = 0; C.caption = ''; this.talkT = 0; this.enter('cruise'); this.refresh(); this.face(16, r.pos); this.say('cruise', 0, 3.5);
  }
  /** At a ring. Nothing starts by itself: START (or the lights) stands for as long as the car is about there or rolls out: by hand it needs a hundred metres to stop. Only for somebody who drives away on the gas the seconds run. */
  private offer(dt: number): void {
    const I = this.m.g.input, P = this.m.g.vehicles.player, r = this.site!.ring, x = P.pos.x - r.x, z = P.pos.z - r.z, d = Math.hypot(x, z), s = this.marks.inside(RING); if (s && s.id !== this.site!.id) { this.arrive(s); return; } /* the ring of another site: then that one */ this.offerT = d < OFFER.ring ? RUN.offer : d < OFFER.near || P.speed < OFFER.slow || I.drive.throttle < 0.3 || P.vel.x * x + P.vel.z * z < 0 ? this.offerT : this.offerT - dt;
    if (I.pressed('confirm') || I.pressed('flash') || (I.device === 'gamepad' && I.pressed('bank'))) this.want = 'guide'; /* on a pad START is printed with Y */ else if (I.pressed('back') || this.offerT <= 0) this.leaveRing();
  }
  private offerT = 0;
  /** Came here from a ring in free roam: DRIVE ON goes back there. Started from the menu, it goes on in the crash city, even if an old free roam is waiting. */ private visitor = false;
  /** The player's own goal has been reached (or turned down): it is not a goal any more. */
  private arrived(): void { const h = this.home, q = h.goal; if (q?.kind === 'site' && q.id === this.site?.id) h.setGoal?.(null); }
  private leaveRing(): void {
    this.arrived(); this.lately = [this.site!.id, ...this.lately.filter((x) => x !== this.site!.id)].slice(0, 3); this.crash.suggest = undefined; this.armed = false; this.crash.site = undefined; this.crash.plan = []; this.enter('cruise'); this.refresh(); this.site = null; }
  /** For the map and the debug page: straight to a site. */
  jump(id: string, guide = true): void { const s = siteById(id); if (s && this.m.live) { this.pick(s); this.want = guide ? 'guide' : 'again'; } }
  spot(): Spot {
    const g = this.m.g, o = this.spot_, s = this.site; if (s && this.phase !== 'cruise' && this.phase !== 'arrive') { o.pos.x = s.launch.x; o.pos.z = s.launch.z; o.pos.y = s.launch.y ?? g.world.groundY(s.launch.x, s.launch.z); o.heading = s.launch.heading; o.speed = s.launch.speed; return o; }
    const P = g.vehicles.player, to = this.m.view.next, nav = navOf(g.world as never); o.speed = 20; if (to && nav && ontoWay(g, nav, P, onRoads(nav, to), o)) { this.blank(true); return o; } const r = g.world.resetPoint(P.pos, headingOf(P.fwd.x, P.fwd.z)); Object.assign(o.pos, r.pos); o.heading = r.heading; return o;
  }
  /** The site of a run that was cut off (restart, menu). */ private broken = '';
  clear(): void { this.abandon(); if (this.site && this.phase !== 'cruise' && this.phase !== 'arrive') this.leaveClean(); if (!this.m.g.playing) this.broken = ''; else if (this.site) this.broken = this.phase !== 'cruise' && this.phase !== 'arrive' ? this.site.id : ''; /* only a RESTART comes back to it, never QUIT and a new choice */ this.tow(); this.director.off(); (this.m.g.fx as { clear?: number }).clear = 0; this.marks.show(false); this.road.show(false); this.m.view.crash = null; this.blank(); this.lately.length = 0; this.crash.suggest = undefined; this.crash.phase = 'cruise'; this.site = null; this.want = '';
    const g = this.m.g, P = g.vehicles.player; if (g.playing) return; g.traffic.setEnabled(true); if (P.wrecked) { const r = g.world.resetPoint(P.pos); g.vehicles.place(P, r.pos, r.heading, 0, true); } // back to the menu: nobody wants to see a burning car there
  }
  result(r: RunResult): void { r.score = this.bill.total; r.stars = this.crash.medal; }

  // ================================================================ every step
  /** Boost was pressed just now (it is polled once per drawn frame). */
  private boostEdge(): boolean { const g = this.m.g, d = g.input.drive; let edge = false; if (g.time.frame !== this.boostFrame || g.input.override) { this.boostFrame = g.time.frame; edge = d.boost && !this.boostWas; this.boostWas = d.boost; } return edge; }
  /** GAS, turbo or confirm was pressed just now: skips talk and fly-overs. */ private skip(): boolean { const g = this.m.g; this.boostEdge(); return g.input.fresh() || SKIP.some((a) => g.input.pressed(a)); }
  private hold(): void { const P = this.m.g.vehicles.player, I = P.input; I.throttle = I.steer = 0; I.boost = I.drift = false; I.brake = P.fwdSpeed > 1 ? 1 : 0; }

  step(dt: number): void {
    const g = this.m.g, I = g.input; this.t += dt; if ((this.tagT -= dt) <= 0) { this.tagT = 0.17; this.tags = Math.max(0, this.tags - 1); } if (this.hintT > 0 && (this.hintT -= dt) <= 0) g.ui.hint(null);
    switch (this.phase) {
      case 'cruise': this.cruise(dt); return;
      case 'arrive': this.offer(dt); return;
      case 'guide': this.hold(); if (I.pressed('back')) this.want = 'on'; else if (this.skip()) this.want = 'again'; return;
      case 'launch': this.feed.step(dt); this.seconds += dt; this.approach(dt); return;
      case 'crash': this.stickOf(); this.feed.step(dt); this.seconds += dt; this.chaos(dt); return;
      default: { // the till: the world goes on breaking quietly behind it
        this.stickOf(); this.feed.step(dt); const more = I.pressed('confirm') || I.pressed('bank'); if (I.pressed('back')) this.want = 'on'; else if ((I.pressed('reset') && (this.phase === 'done' || this.t > 0.8)) || (this.phase === 'done' && this.t > 0.4 && more)) this.want = 'again'; else if (this.phase === 'bill' && this.skip()) this.idle = 1e3;
      }
    }
  }
  private cruise(dt: number): void {
    const g = this.m.g, P = g.vehicles.player; if ((this.lookT -= dt) <= 0) { this.lookT = 0.4; this.refresh(); } this.way(dt); const s = this.marks.inside(RING, this.home.goal?.kind === 'site' ? this.home.goal.id : this.crash.suggest); if (!s) { if (!this.armed && !this.marks.inside(RING * 4)) this.armed = true; return; } if (this.armed && !P.wrecked) this.arrive(s);
  }
  private arrive(s: CrashSite): void {
    const g = this.m.g; this.pick(s); this.enter('arrive'); this.talkT = 0; this.say(saved(g.save.d, s.id)?.best ? 'again' : 'arrive', 5, 3); g.audio.play('task_start'); g.haptics.pulse(0.4, 30); this.offerT = RUN.offer; this.visit(s);
  }
  /** Once at the ring, always on the list. */
  private visit(s: CrashSite): void { const d = this.m.g.save.d.events, k = EVENT + s.id; if (!d[k]) { d[k] = { stars: 0, best: 0 }; this.m.g.save.touch(); } }

  private approach(dt: number): void {
    if (this.t < 0.2) this.hit = false; const g = this.m.g, P = g.vehicles.player, s = this.site!, I = g.input; this.log.maxSpeed = Math.max(this.log.maxSpeed, P.speed); if (I.pressed('reset') || (this.crash.again && ENDS.some((a) => I.pressed(a)))) { this.want = 'again'; return; } if (I.pressed('back')) { this.want = 'on'; return; }
    this.pull(P, dt); this.back(P, dt); this.work.lead(0.1); this.collect(P); this.airborne = P.grounded === 0 ? this.airborne + dt : 0; this.fly(P, dt); if (this.airborne > 0.6) this.leap(P.pos); if (P.grounded > 0 || this.hit || (this.over >= 0 && this.under_(P))) this.landed(P); this.settle(); this.burn(dt); this.write(); if (P.wrecked || I.pressed('detonate') || I.pressed('mayhem')) this.hit = true; this.boostEdge(); if (this.hit) { this.impact(P); return; }
    // through the middle of it without a real hit (or only scraping along a shop): a tyre goes, and the crash happens anyway
    const fd = Math.hypot(P.pos.x - s.focus.x, P.pos.z - s.focus.z); this.nearest = Math.min(this.nearest, fd); if (this.nearest < s.radius * 0.85 && (fd > Math.max(this.nearest + 9, s.radius * 0.9) || P.speed < 7) && this.airborne < 0.1) { g.audio.play('tyre_pop', { pos: P.pos }); this.impact(P); this.say('burst', 7, 3); return; }
    // too careful, or somewhere else entirely
    const run = Math.hypot(s.launch.x - s.focus.x, s.launch.z - s.focus.z), gone = Math.hypot(P.pos.x - s.launch.x, P.pos.z - s.launch.z); this.idle = P.speed < 4 && this.t > 1.5 ? this.idle + dt : 0; this.feed.hold = P.speed < 9 && this.t > 1; this.crash.again = this.idle > RUN.lost || this.strayed(P) > (this.crash.again ? 18 : 24); // one tap and it starts over; whoever drives on may
    if (this.t > RUN.launch || this.idle > RUN.giveUp || P.pos.y < g.world.groundY(P.pos.x, P.pos.z) - 9 || gone > run + s.radius + 55) { this.missed = true; this.say(this.nearest > run * 0.5 ? 'late' : 'missed', 9, 6); this.toBill(); }
  }
  /** The last metres of the run-up: whoever is nearly right gets the last degree. A car ahead that the bonnet will miss by a hair pulls a little; never against the thumb, never without STEERING HELP. */
  private pull(P: Vehicle, dt: number): void {
    const g = this.m.g, I = P.input, v = P.vel, hs = Math.hypot(v.x, v.z), range = clamp(hs * 0.85, 40, 60); if (hs < 14 || g.settings.v.steerHelp === false) return; if ((P as Vehicle & { hand?: number }).hand) return; /* the thumb alone is the wheel */ const dx = v.x / hs, dz = v.z / hs, thumb = g.input.drive.steer; let best = 1e9, e = 0, miss = 0;
    for (const o of g.vehicles.list) {
      if (o === P || o.wrecked || Math.abs(o.pos.y - P.pos.y) > (P.grounded ? 3 : 12)) continue; const x0 = o.pos.x - P.pos.x, z0 = o.pos.z - P.pos.z, d = Math.hypot(x0, z0); if (d > range || d < 4) continue; const t = Math.min(1, d / Math.max(14, hs - (o.vel.x * dx + o.vel.z * dz))), x = x0 + o.vel.x * t, z = z0 + o.vel.z * t, ahead = x * dx + z * dz, side = z * dx - x * dz; /* + = to the right */
      if (ahead < 4 || Math.abs(side) > ahead * HAND.near || side * thumb < -0.15 * Math.abs(side)) continue; const k = Math.abs(side) + ahead * 0.06 - (o.heavy ? 1.5 : 0); if (k < best) { best = k; e = side / ahead; miss = side; }
    }
    if (best > 1e8 || Math.abs(miss) < 0.8) return; I.steer = clamp(I.steer + clamp(e * 2.4, -0.3, 0.3), -1, 1); const a = clamp(e * 60, -HAND.pull, HAND.pull) * dt; P.body.linvel(this.j); this.j.x -= dz * a; this.j.z += dx * a; P.body.setLinvel(this.j, true);
  }
  /** Still on the way there, on its wheels: what it touches now are rails and kerbs, not the crash. */
  private short(P: Vehicle): boolean { const s = this.site!; return this.phase === 'launch' && !this.hit && this.airborne < 0.3 && this.over < 0 && Math.hypot(P.pos.x - s.focus.x, P.pos.z - s.focus.z) > s.radius; }
  /** The run-up forgives a touch: a rail scrapes, takes a little speed and turns the car back onto the road (FEEL.crash.wall: no wall wrecks it there). Nobody loses a crash in the first bend. */
  private graze(P: Vehicle, speed: number): void { const was = Math.hypot(P.preVel.x, P.preVel.z); if (speed < 2.2 || was < RAIL.least) return; /* somebody who creeps or stops there does it on purpose */ if (this.railT <= 0) this.railV = was * RAIL.keep; this.railT = RAIL.secs; }
  private railT = 0; private railV = 0;
  private back(P: Vehicle, dt: number): void {
    if (this.railT <= 0 || (P as Vehicle & { hand?: number }).hand) return; /* by hand it scrapes along the rail (vehicles.ts hitWall), the way back is the driver's */ this.railT -= dt; if (!P.grounded || !this.short(P)) return; const to = this.ahead(P, RAIL.look + P.speed * 0.4), x = to.x - P.pos.x, z = to.z - P.pos.z, l = Math.hypot(x, z) || 1, b = P.body; b.linvel(this.j); const v = Math.max(this.railV, Math.hypot(this.j.x, this.j.z)), k = Math.min(1, dt * RAIL.firm), e = wrapPi(headingOf(x, z) - headingOf(P.fwd.x, P.fwd.z));
    this.j.x += ((x / l) * v - this.j.x) * k; this.j.z += ((z / l) * v - this.j.z) * k; this.j.y = Math.min(this.j.y, 1.5); b.setLinvel(this.j, true); b.angvel(this.w); this.w.y = clamp(e * 5, -RAIL.turn, RAIL.turn); this.w.x *= 0.8; this.w.z *= 0.8; b.setAngvel(this.w, true); P.input.steer = clamp(-e * 2, -1, 1);
  }
  /** The point so many metres further along the arrows. */
  private ahead(P: Vehicle, far: number): { x: number; z: number } {
    const L = this.site!.line; let best = 1e9, i = 0, k = 0; for (let n = 0; n + 1 < L.length; n++) { const x = L[n + 1].x - L[n].x, z = L[n + 1].z - L[n].z, t = clamp(((P.pos.x - L[n].x) * x + (P.pos.z - L[n].z) * z) / (x * x + z * z || 1), 0, 1), d = Math.hypot(L[n].x + x * t - P.pos.x, L[n].z + z * t - P.pos.z); if (d < best) { best = d; i = n; k = t; } }
    for (;;) { const a = L[i], q = L[i + 1], l = Math.hypot(q.x - a.x, q.z - a.z) || 1, rest = l * (1 - k); if (far <= rest || i + 2 >= L.length) { const t = k + far / l; return { x: a.x + (q.x - a.x) * t, z: a.z + (q.z - a.z) * t }; } far -= rest; k = 0; i++; }
  }
  /** Metres from the best line. */
  private strayed(P: Vehicle): number { const L = this.site!.line; let d = Math.hypot(P.pos.x - this.site!.focus.x, P.pos.z - this.site!.focus.z) - this.site!.radius; for (let i = 0; i + 1 < L.length; i++) { const x = L[i + 1].x - L[i].x, z = L[i + 1].z - L[i].z, t = clamp(((P.pos.x - L[i].x) * x + (P.pos.z - L[i].z) * z) / (x * x + z * z || 1), 0, 1); d = Math.min(d, Math.hypot(L[i].x + x * t - P.pos.x, L[i].z + z * t - P.pos.z)); } return d; }
  /** The way to the site from here, along the road: towards the line some way ahead, or straight to the middle when that is nearer. */
  private onward(P: Vehicle): V3 { const L = this.site!.line, F = this.site!.focus, far = Math.hypot(P.pos.x - F.x, P.pos.z - F.z); let to: V3 = { x: F.x, y: 0, z: F.z }, best = 1e9; for (const q of L) { const f = Math.hypot(q.x - F.x, q.z - F.z), d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (f < far - 12 && d > 14 && d < best) { best = d; to = { x: q.x, y: 0, z: q.z }; } } const x = to.x - P.pos.x, z = to.z - P.pos.z, l = Math.hypot(x, z) || 1; return { x: x / l, y: 0, z: z / l }; }
  /** The first big hit: the car is a write-off and becomes the ball. */
  private impact(P: Vehicle): void {
    const g = this.m.g, pre = Math.hypot(P.preVel.x, P.preVel.z), F = this.site!.focus, far = Math.hypot(P.pos.x - F.x, P.pos.z - F.z), gap = far - this.site!.radius, short = gap > 0 && gap < HOLD.short, way = short ? this.onward(P) : null, dx = way ? way.x : pre > 1 ? P.preVel.x / pre : P.fwd.x, dz = way ? way.z : pre > 1 ? P.preVel.z / pre : P.fwd.z; this.crash.again = false; this.lostT = 0; if (this.airborne > 0.35) this.leap(P.pos); this.landed(P); /* hit something in the middle of the jump */ this.enter('crash'); this.order(); this.since = 0; this.work.lead(HAND.first); this.silence = 0; this.log.hitAt = this.seconds; if (!P.wrecked) g.vehicles.wreck(P, 1, 'pileup', 2.4);
    // the speed goes into lift, spin and noise: what is left carries the wreck into the middle of the site, not through it
    const H = this.heart, off = (this.off = gap >= HOLD.short); /* too far away for a push: this place is all there is, and TRY AGAIN comes at once */ H.x = off ? P.pos.x + dx * 12 : F.x; H.z = off ? P.pos.z + dz * 12 : F.z; this.director.follow(H); const ahead = clamp((H.x - P.pos.x) * dx + (H.z - P.pos.z) * dz, 0, 70), most = HOLD.most + ahead * HOLD.perMetre, keep = short ? HOLD.push + gap * HOLD.perShort : clamp(pre * 0.42, HOLD.least, most);
    P.body.linvel(this.j); const have = this.j.x * dx + this.j.z * dz; if (have < keep) { this.j.x += dx * (keep - have); this.j.z += dz * (keep - have); } const hs = Math.hypot(this.j.x, this.j.z), lost = Math.max(0, hs - Math.max(keep, most)); if (lost > 0) { this.j.x *= most / hs; this.j.z *= most / hs; } this.j.y = clamp(this.j.y, 5.4, 8.5) + Math.min(1.8, lost * 0.05); P.body.setLinvel(this.j, true); const spin = 5 + Math.min(3, lost * 0.09); P.body.setAngvel({ x: dz * spin, y: g.rng.range(-3, 3), z: -dx * spin }, true);
    this.feed.hold = false; this.feed.unleash(); g.fx.slowmo(0.24, 0.95, 0.5); g.fx.impactFrame(1); g.haptics.pulse(1, 130); g.camera.addShake(0.8); this.road.show(false); this.say('impact', 6, 3); const D = this.crash.detonator; if (has(P, 'donotsmoke')) D.have = D.need; if (D.have >= D.need) this.ready();
  }

  // ---------------------------------------------------------------- the crash
  /** Read the stick, then take it out of the car's own hands: the wreck is steered here, relative to the picture. */
  private stickOf(): void { const g = this.m.g, d = g.input.drive, I = this.m.g.vehicles.player.input, S = this.stick; S.steer = Math.abs(d.steer) < 0.08 ? 0 : clamp(d.steer, -1, 1); S.throttle = g.input.device === 'touch' && !g.input.override ? 1 : d.throttle /* a wreck slides on as far as with automatic gas: the balance of the sites is built on that */; S.brake = g.input.device === 'gamepad' || g.input.override || d.brake < 0.1 ? d.brake : 1 /* no pedal here but the way back: not softly */; S.slow = d.drift; I.steer = I.throttle = I.brake = 0; I.boost = I.drift = false; }
  private chaos(dt: number): void {
    const g = this.m.g, P = g.vehicles.player, I = g.input, D = this.crash.detonator, S = this.show; this.since += dt; this.work.step(dt); if (this.slow.t > 0 && (this.slow.t -= dt) <= 0) g.fx.slowmo(this.slow.scale, this.slow.secs, this.slow.ease); P.wreckTime = Math.min(P.wreckTime, 1); const end = ENDS.some((a) => I.pressed(a)), R = I.pressed('reset'); if (this.lost(P, dt) && (end || R)) { this.want = 'again'; return; } if (end) { if (this.show.curtain) { this.toBill(); return; } this.finish(P); } else if (R && I.device !== 'touch') { g.ui.hint(`${I.device === 'gamepad' ? 'Y' : 'ENTER'}: FINISH`); this.hintT = 2; } if (I.pressed('back')) { this.want = 'on'; return; }
    if (this.crash.fast) g.fx.rush?.(S.curtain ? 1 : RUN.fast, 0.2); if (this.lostT > RUN.giveUp) { this.toBill(); return; }
    this.collect(P); this.airborne = P.grounded === 0 ? this.airborne + dt : 0; this.steer(P, dt); this.sink(P, dt); this.bail(P, dt); this.feed.hungry = this.since - this.lastWreck > 0.8 || this.show.act > 0; this.burn(dt); this.fly(P, dt); if (this.over >= 0 && (this.height < 1.6 || this.under_(P))) this.landed(P); this.steps(); this.settle(); if (this.show.curtain) { if (this.skip() && this.since > this.calm) { this.toBill(); return; } } else if (!this.lastBang && (this.boostEdge() || I.pressed('detonate') || I.pressed('mayhem')) && this.since > 0.25) { if (D.ready) this.blast(P); else if (this.t > 0.6) g.audio.play('ui_error', { vol: 0.5 }); }
    this.slowing = this.stick.slow && !this.lastBang && this.slowLeft > 0 && P.speed > 2; if (this.slowing) { this.slowLeft -= dt * 2; g.fx.slowmo(0.3, 0.12, 0.25); }
    // cars keep coming until the big one has gone up; then it only has to become quiet
    const roll = this.director.overdue(), F = this.falls; if (roll) this.down(roll.id, { ...roll.at }); else if (F && S.curtain && (S.real > RUN.last || (/^wheel/.test(F.id) && this.since - F.t > (this.director.mode === 'stand' ? 3 : 2)))) this.down(F.id, F.pos); /* the last look does not wait for a wheel to roll through half the city */ S.step(dt, this.since); if (S.act === 2) this.feed.on = false; this.silence += dt; const rests = S.heat < 0.35 && this.silence > 0.6; this.write(); this.crash.over = S.curtain > 0 ? this.since > this.calm : !D.ready && ( this.since > 3 && rests && S.act !== 1); this.crash.finish = S.real > RUN.finish && !S.curtain && !this.lastBang && !this.crash.fast && !this.crash.again;
    if (S.curtain) return; const falls = this.director.falling;
    // The wreck itself always goes last. That is the end of the player's part: a BOOM that is still loaded goes off as theirs, one that has just gone off may do its work first, then nobody steers any more, and only now the fire takes the star attraction.
    if (!this.lastBang) { const late = S.real > RUN.longest && !this.closing && ((this.since - this.boomAt > BOOM.act && !this.lit.length) || S.real > RUN.longest + RUN.wait), done = S.spent && !this.fuses.length && !this.lit.length && !falls && this.silence > RUN.quiet; if (!late && !done) return; const mine = D.ready && this.work.warm; this.lastBang = this.crash.last = true; this.crash.finish = false; this.lastAt = S.real; this.boomScale = D.ready ? this.boomScale : 0.75; const star = this.star(); this.blast(P, mine); this.crash.boom = undefined; this.silence = -0.3; this.verdict(mine, star?.id); for (const q of this.lit) q.t = Math.min(q.t, 0.2); /* a fuse the player has lit is quicker than the fire */ S.take(this.lit.length ? 1.1 : mine ? BOOM.act : SHOW.take); return; }
    if (S.real < this.lastAt + (falls || S.about ? 0.6 : 1.1)) return; if (falls || this.silence > 0.5 || S.real > this.lastAt + RUN.fade || S.real > Math.max(RUN.latest, this.lastAt + 0.5)) this.close();
  }
  /** Time is up. What that means for the plan is said now, and it is true: somebody who has done it all hears nothing of a race, everybody else who won it. */
  private verdict(mine: boolean, star?: string): void {
    const C = this.crash, g = this.m.g, won = this.lit.length > 0 || (!!star && this.ownPiece.has(star)), i = star && !won ? this.site!.plan.findIndex((p, k) => p.ref === star && p.kind === 'setpiece' && !C.plan[k].done) : -1; if (this.falls && this.director.subject !== this.falls.id && !star) this.turnTo(this.falls.id); /* it fell already */
    if (i < 0 || this.dropped.has(i) /* said already */) { this.say(won || C.fast || C.plan.every((p) => p.done) ? 'last' : 'time', 8, 2.6); return; }
    const name = this.site!.plan[i].name; this.say('beaten', 8, 3.4, line('beaten').replace('{it}', name)); if (!mine && !C.fast /* they said FINISH themselves */) g.ui.callout('Time is up', `The fire gets ${name}`, 'cool');
  }
  /** FINISH: whatever is still on its way comes at once, three times as fast, and all of it is on the bill. Nothing is thrown away, so it may be pressed at any moment. A loaded detonator goes off first. */
  private finish(P: Vehicle): void { const C = this.crash; if (C.fast) return; if (C.detonator.ready) this.blast(P); C.fast = true; C.finish = false; this.show.hurry(this.since); }
  /** Is this run lost? The wreck lies outside the site, nobody it could still hit is near, and there is nothing to show for it: no step done, next to no money, and it is not on the way to what the marker shows. */ private lostT = 0; /** The first hit was too far from the site for a push. */ private off = false;
  private lost(P: Vehicle, dt: number): boolean {
    const s = this.site!, C = this.crash, F = s.focus, far = Math.hypot(P.pos.x - F.x, P.pos.z - F.z); const out = this.off && far > s.radius + HOLD.near && this.bill.fuel < RUN.few; /* a first hit streets away: what passes there, what the city breaks meanwhile and a BOOM that it has loaded are nothing to stay for */
    let dead = this.since > (this.off ? 0.35 : 0.8) && (out || P.speed < 6 || this.since > 3.5) && far > s.radius * 0.9 && (out || (!C.detonator.ready && this.bill.total < Math.min(RUN.poor, s.medals[0]))) && !C.fast && !this.show.curtain && !C.plan.some((p) => p.done) && !this.bound(P, out ? HOLD.near : 1e9);
    if (dead && !out) for (const v of this.m.g.vehicles.list) { if (v === P || v.wrecked) continue; const x = P.pos.x - v.pos.x, z = P.pos.z - v.pos.z, d = Math.hypot(x, z); if (d < 24 || (d < 55 && v.speed > 5 && x * v.vel.x + z * v.vel.z > d * v.speed * 0.9)) { dead = false; break; } }
    this.lostT = dead ? this.lostT + dt : Math.max(0, this.lostT - dt * 2); return (C.again = this.lostT > RUN.lost || (!!C.again && this.lostT > 0));
  }
  /** At the target of an open step, or steering towards it. */
  private bound(P: Vehicle, reach = 1e9): boolean { const m = this.crash.mark?.pos; if (!m) return false; const x = m.x - P.pos.x, z = m.z - P.pos.z, d = Math.hypot(x, z); return d < BOOM.pieces || (d < reach && this.work.hand && P.vel.x * x + P.vel.z * z > 0.5 * d * Math.max(3, P.speed)); }
  /** Nothing more to come: one wide look at all of it, then the bill. */
  private calm = 0; private lastAt = 0; /** Where the set piece stands that has let go and is not down yet. */ private falls: { id: string; pos: V3; t: number } | null = null;
  private close(): void { const own = !!this.cue || !!this.director.subject || this.show.about; this.calm = own && (this.falls || this.show.about) ? Infinity /* until it is down */ : this.since + 0.3; /* somebody hammering BOOM does not mean the last look */ this.feed.on = false; this.middle(); const q = this.falls?.pos, d = q ? Math.hypot(q.x - this.centre.x, q.z - this.centre.z) : 0, far = d > 70; if (q && !far) { const k = Math.min(0.45, 24 / Math.max(1, d)); this.centre.x += (q.x - this.centre.x) * k; this.centre.z += (q.z - this.centre.z) * k; } /* a good part of the way towards what still falls */ this.show.close(this.crash.fast ? 0.7 : Math.max(SHOW.curtain, this.lastAt + SHOW.finale - this.show.real, RUN.least - this.show.real < SHOW.curtain + 1 ? RUN.least - this.show.real : 0), this.centre); if (own) return; if (!far) this.director.wide(this.centre); /* else the picture cuts to where it comes down */ this.say(this.crash.fast || this.crash.plan.every((p) => p.done) ? 'close' : 'shut', 9, 2.4); }
  /** The middle of all wrecks on this site. */
  private middle(): void {
    const g = this.m.g, s = this.site!, P = g.vehicles.player; let x = 0, z = 0, n = 0; for (const v of g.vehicles.list) if (v.wrecked && Math.hypot(v.pos.x - s.focus.x, v.pos.z - s.focus.z) < s.radius + 12) { x += v.pos.x; z += v.pos.z; n++; } this.centre.x = n ? x / n : P.pos.x; this.centre.z = n ? z / n : P.pos.z; this.centre.y = s.focus.y ?? g.world.groundY(this.centre.x, this.centre.z);
  }
  /** Aftertouch: the stick pushes the wreck across the picture, strongly. A little help bends the way towards whatever you are nearly going to hit. */
  private steer(P: Vehicle, dt: number): void {
    this.leash(P, dt); if (this.show.curtain || this.lastBang) return; /* the player's part is over: the interface has taken the stick off the screen */ const S = this.stick, yaw = this.director.hand, fx = -Math.sin(yaw), fz = -Math.cos(yaw), b = P.body, act = S.steer !== 0 || S.brake > 0.1; b.linvel(this.j); this.vaultT -= dt; if (this.j.y > 13 && this.vaultT <= 0) { this.j.y = 13; b.setLinvel(this.j, true); } let vx = this.j.x, vz = this.j.z; const hs = Math.hypot(vx, vz);
    // wedged under a bus: lean on the stick and it hops free
    if (act) { this.work.lead(HAND.led); this.bill.lit = true; this.leanAt = this.since; } this.hopT -= dt; this.wedged = act && hs < 2.5 ? this.wedged + dt : 0; if (this.wedged > HAND.wait && this.hopT <= 0 && this.since > 1) { const to = this.push(P, 0.3 * S.throttle), f = this.from; this.jams = Math.hypot(P.pos.x - f.x, P.pos.z - f.z) < 4 ? Math.min(2, this.jams + 1) : 0; Object.assign(f, P.pos); this.hop(P, to.x, to.z, HAND.leap, HAND.hop * (1 + HAND.more * this.jams)); if (this.jams) this.hopT = HAND.again; /* still behind the same tanker: higher, and sooner */ return; }
    // nobody touches the stick and it just lies there while cars still come: something in the engine goes off
    this.still = hs < 1.6 ? this.still + dt : 0; const out = Math.hypot(P.pos.x - this.heart.x, P.pos.z - this.heart.z) - this.site!.radius - 14; // lying outside: longer jumps, back to the others
    if (this.still > (out > 0 ? 0.7 : HAND.nap) && this.hopT <= 0 && this.since > 1.5 && (this.feed.on || this.show.guest || (out > 0 && this.silence < 1.5))) { const to = this.comer() ?? this.heart; this.hop(P, to.x - P.pos.x, to.z - P.pos.z, out > 0 ? clamp(8 + out * 0.4, 8, 20) : HAND.nudge, out > 0 ? 8.5 : HAND.jolt); return; }
    if (act || hs > 6) {
      const k = this.slowing ? HAND.slow : 1; let ax = 0, az = 0; if (act) { const to = this.push(P, 0.3 * S.throttle); ax = to.x * HAND.push * k; az = to.z * HAND.push * k; const cap = (P.grounded ? HAND.crawl : HAND.crawl + 5) * (k > 1 ? 1.25 : 1), along = hs > 0.1 ? (ax * vx + az * vz) / hs : 0; if (hs > cap && along > 0) { ax -= (vx / hs) * along; az -= (vz / hs) * along; } }
      if (hs > 6) { const e = this.nearly(P, vx / hs, vz / hs, hs, S.steer), a = clamp(e * 46, -HAND.help, HAND.help) * k; ax += (-vz / hs) * a; az += (vx / hs) * a; }
      vx += ax * dt; vz += az * dt; const n = Math.hypot(vx, vz); if (n > 36 && n > hs) { vx *= hs / n; vz *= hs / n; } this.j.x = vx; this.j.z = vz; b.setLinvel(this.j, true);
    }
    if (Math.abs(S.steer) > 0.1) { b.angvel(this.w); this.w.y -= S.steer * 2.4 * dt; this.w.x += fx * S.steer * 4.5 * dt; this.w.z += fz * S.steer * 4.5 * dt; b.setAngvel(this.w, true); }
  }
  /** Where the stick pushes, flat: across the picture, and with left and right alone by itself towards the marker as well (aim.ts). Whoever brakes says the rest themselves. up = the part away from the lens without a marker. */
  private push(P: Vehicle, up: number): { x: number; z: number } { const S = this.stick, own = S.brake > 0.1; return this.lead.course(S.steer, own ? -S.brake : up, this.director.hand, P.pos, own ? null : this.crash.mark?.pos ?? null); }
  private lead = new Lead(); /** Where the wreck last hopped free, and how often in a row it came down there again. */ private from = v3(); private jams = 0;
  private still = 0; private sweep = new Sweep(); private cones = 0; private hintT = 0; /** The middle of this crash: the site's, or the place of a first hit far away from it. */ private heart = v3();
  /** Out of the mess is the one way the wreck may not go fast: a brake that grows with the distance, only against moving further away. */
  private leash(P: Vehicle, dt: number): void { const x = P.pos.x - this.heart.x, z = P.pos.z - this.heart.z, r = Math.hypot(x, z), over = r - HOLD.leash * this.site!.radius; if (over <= 0) return; const b = P.body; b.linvel(this.j); const out = (this.j.x * x + this.j.z * z) / r; if (out <= 0) return; const m = this.work.hand ? this.crash.mark?.pos : undefined; if (m) { const X = m.x - P.pos.x, Z = m.z - P.pos.z; if (this.j.x * X + this.j.z * Z > 0.7 * Math.hypot(this.j.x, this.j.z) * Math.hypot(X, Z)) return; } /* on the way to what the marker shows, nobody holds them back */ const q = Math.min(out, (HOLD.brake + over * HOLD.perOver) * dt); this.j.x -= (x / r) * q; this.j.z -= (z / r) * q; b.setLinvel(this.j, true); }
  /** Where a blast lets the wreck hop when nobody steers: towards the best bunch of cars that still stand, but only a little way (the long jump is for whoever points the stick), else back to the middle. */
  private ripe(P: Vehicle): V3 {
    const L = this.m.g.vehicles.list, H = this.heart, w = this.w; let top = 0; w.x = H.x; w.y = 0; w.z = H.z; for (const v of L) { if (v.kind !== 'traffic' || v.wrecked) continue; const x = v.pos.x + v.vel.x * 1.2, z = v.pos.z + v.vel.z * 1.2, d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d < BOOM.reach || d > 48 || Math.hypot(x - H.x, z - H.z) > 34) continue; let k = -d * 0.02; for (const o of L) if (o.kind === 'traffic' && !o.wrecked && Math.hypot(o.pos.x + o.vel.x * 1.2 - x, o.pos.z + o.vel.z * 1.2 - z) < 11) k += o.heavy ? 2 : 1; if (k > top) { top = k; w.x = x; w.z = z; } } return w;
  }
  /** The wreck has been steered into something since the last BOOM: then the next one raises the bill. Tapping the button alone does not. */ private sure = false; private leanAt = -9;
  /** Up and away in a direction, over a wall if there is one. */
  private hop(P: Vehicle, x: number, z: number, along: number, high: number): void {
    const g = this.m.g, l = Math.hypot(x, z) || 1; x /= l; z /= l; this.wedged = this.still = 0; this.hopT = HAND.rest; const up = this.vault(P, x, z); if (up < 0) { x += this.w.x; z += this.w.z; } const k = up > 0 ? 4 : along; this.j.x = x * k; this.j.y = up > 0 ? up : high; this.j.z = z * k; this.vaultT = up > 0 ? 1.1 : 0; P.body.setLinvel(this.j, true);
    P.body.angvel(this.w); this.w.x += z * 3; this.w.z -= x * 3; P.body.setAngvel(this.w, true); g.fx.burst('sparks', P.pos, { power: 0.9 }); g.audio.play('backfire', { pos: P.pos }); g.haptics.pulse(0.4, 30);
  }
  /** Closest the car has come to the middle during this launch. */ private nearest = 1e9;
  private vaultT = 0; private lastWreck = 0; private wetT = 0; private spat = 0; private shore = 0; private underT = 0;
  /** The sea gives things back: a wreck that goes under (or falls down a hole in the world) is spat out on dry land, towards the chaos. */
  private bail(P: Vehicle, dt: number): void {
    const g = this.m.g, F = this.site!.focus, x = F.x - P.pos.x, z = F.z - P.pos.z, l = Math.hypot(x, z) || 1;
    if (this.spat > 0) { this.spat -= dt; P.body.linvel(this.j); if (P.pos.y < this.shore + 3 && (this.j.x * x + this.j.z * z) / l < 12) { this.j.x += (x / l) * 45 * dt; this.j.z += (z / l) * 45 * dt; P.body.setLinvel(this.j, true); } } // over the edge of the quay
    const W = (g.world as unknown as { horizon?: { waterAt(x: number, z: number): number | null } }).horizon, sea = W && P.pos.y < 40 ? W.waterAt(P.pos.x, P.pos.z) : null, fy = F.y ?? g.world.groundY(F.x, F.z), top = g.world.groundY(P.pos.x, P.pos.z), hole = P.pos.y < Math.min(fy, top) - 12; this.underT = P.pos.y < top - 1.9 ? this.underT + dt : 0; const below = this.underT > HAND.below; // lost below a pier or a deck: up through the planks
    if (!hole && !below && (sea === null || P.pos.y > sea + 0.1)) { this.wetT = Math.max(0, this.wetT - dt); return; } if ((this.wetT += dt) < HAND.wet && !hole && !below) return; this.underT = 0; this.wetT = -1; this.spat = 1.6; this.shore = fy;
    const from = below ? top + 0.8 : Math.max(P.pos.y, sea ?? fy - 2), H = Math.max(5, fy - from + 5.5), G = g.physics.gravity * FEEL.crash.gravity, up = Math.sqrt(2 * G * H), T = up / G + Math.sqrt(Math.max(0, 2 * (H - fy + from)) / G), v = clamp((l - 6) / T, 6, 27), at = { x: P.pos.x, y: from + 0.3, z: P.pos.z }; this.vaultT = T;
    P.body.setTranslation(at, true); P.body.setLinvel({ x: (x / l) * v, y: up, z: (z / l) * v }, true); P.body.setAngvel({ x: (z / l) * 5, y: g.rng.range(-3, 3), z: (-x / l) * 5 }, true);
    if (below) { g.fx.burst('splinters', at, { power: 1.6 }); g.fx.burst('dust', at, { power: 1.4 }); g.audio.play('crash_big', { pos: at }); this.say('deck', 6, 2.6); } else if (sea !== null) { g.fx.burst('splash', at, { power: 2.4 }); g.fx.burst('water', at, { power: 2.2, count: 40, vel: { x: 0, y: 14, z: 0 } }); g.audio.play('splash', { pos: at, vol: 1.2 }); this.say('sea', 6, 2.6); } g.haptics.pulse(0.7, 80); this.stir(0.6);
  }
  /** What stands in the way of a wedged wreck: 0 = nothing, > 0 = a wall it can hop over (the speed upwards that takes), -1 = too high (`w` = the way back from it). */
  private vault(P: Vehicle, x: number, z: number): number {
    const g = this.m.g, o = this.j, d = this.v; o.x = P.pos.x; o.y = P.pos.y + 0.4; o.z = P.pos.z; d.x = x; d.y = 0; d.z = z; const S = Layer.WORLD | Layer.SETPIECE, h = g.physics.ray(o, d, 4.5, S); if (!h || Math.abs(h.normal.y) > 0.6) return 0; const nx = h.normal.x, nz = h.normal.z;
    for (let up = 2.5; up <= HAND.over; up += 1.5) { o.y = P.pos.y + up; if (!g.physics.ray(o, d, 6, S)) return Math.sqrt(2 * 19 * (up + 1.2)); } this.w.x = nx * 1.4; this.w.z = nz * 1.4; return -1;
  }
  /** Sine of the angle (+ = to the right) by which the wreck will just miss something worth hitting, or 0. */
  private nearly(P: Vehicle, dx: number, dz: number, hs: number, st: number): number {
    let best = 1e9, out = 0;
    for (const v of this.m.g.vehicles.list) {
      if (v === P || (v.wrecked && v.speed < 3)) continue; const x0 = v.pos.x - P.pos.x, z0 = v.pos.z - P.pos.z, d = Math.hypot(x0, z0); if (d > HAND.range || d < 3) continue;
      const t = Math.min(1.3, d / Math.max(10, hs)), x = x0 + v.vel.x * t, z = z0 + v.vel.z * t, l = Math.hypot(x, z) || 1, side = (z * dx - x * dz) / l, ahead = (x * dx + z * dz) / l; if (ahead < 0.72 || (Math.abs(st) > 0.1 && side * st < -0.06)) continue;
      const k = d * (1 + 2 * Math.abs(side)) * (v.heavy ? 0.45 : v.def.half.z > 3 ? 0.65 : 1); if (k < best) { best = k; out = side; }
    }
    return out;
  }
  private ready(): void { const g = this.m.g, D = this.crash.detonator; if (D.ready) return; D.ready = true; D.have = D.need; g.audio.play('mayhem_ready'); g.haptics.pulse(0.7, 40); this.advise(true); }
  /** Would a BOOM right here do this step? */
  private does(p: Step): boolean { const P = this.m.g.vehicles.player.pos; return p.kind === 'detonate' ? round(p, P, 20) : this.toGo(p, 0.95) <= 0; }
  /** The same for step i, but to the last metre, for saying afterwards that it was too far: `does` keeps a little in hand. Also for a thing that has to be hit and that a BOOM breaks. */
  private hits(i: number): boolean { const p = this.site!.plan[i]; if (!p) return false; const P = this.m.g.vehicles.player.pos; if (p.kind === 'hit') return !!p.boom && !!p.mark && Math.hypot(p.mark.x - P.x, p.mark.z - P.z) < BOOM.props * this.boomScale; return p.kind === 'detonate' ? round(p, P, 20) : p.kind === 'setpiece' && this.toGo(p) <= 0; }
  /** Metres the wreck still has to go until its BOOM does this step: to the marker, or to the foot of the thing. */
  private toGo(p: Step, k = 1): number { const P = this.m.g.vehicles.player.pos, far = (q: { x: number; z: number }) => Math.hypot(q.x - P.x, q.z - P.z), foot = p.at ?? this.m.g.setpieces.list.find((q) => q.id === p.ref)?.pos ?? this.site!.focus; if (p.kind === 'detonate') return far(foot) - (p.radius ?? 20) * k; k *= this.boomScale * (has(this.m.g.vehicles.player, 'donotsmoke') ? TANK.scale : 1) * BOOM.plan; return Math.min(far(p.mark ?? foot) - BOOM.reach * k, far(foot) - BOOM.pieces * k); }
  /** The step that a BOOM is for, -1 = none (left). */ private aimed_(): number { return this.site!.plan.findIndex((p, k) => (p.kind === 'setpiece' || p.kind === 'detonate') && !this.dropped.has(k) && this.open(k)); }
  /**
   * WHAT THE BOOM IS FOR, one thing at a time, and everything on the screen says the same: the officer, the call-out, the glow of the button, the coach, the marker and the clock on it.
   * A step that needs it comes first for as long as there is time to get there. Then it is given up, all of it at once (`giveUp`), and BOOM is free. Only a wreck that is really there after all brings it back.
   */
  private use(): number { return this.crash.fast || this.lastBang ? -1 : this.aimed_(); }
  /** "Now!" is a promise: for BOOM.word seconds, and a moment after the wreck has slid on, a BOOM does that step from wherever it is. Nobody reads and presses in half a second. */ private sworn = -1; private swornT = 0; /** Steps for which it was said: only those can be missed. */ private chance = new Set<number>();
  private can(i: number): boolean { return this.does(this.site!.plan[i]) || (this.sworn === i && this.show.real < this.swornT); }
  /** Steps that were given up because there is no time left to get there. The marker goes on to the next one, if there is one. */ private dropped = new Set<number>();
  private giveUp(): void {
    const i = this.crash.fast || this.lastBang ? -1 : this.aimed_(), left = RUN.longest + (this.crash.detonator.ready ? RUN.over : 0) - this.show.real; if (this.crash.fast || this.lastBang) return; for (const k of this.dropped) if (this.open(k) && this.does(this.site!.plan[k])) { this.dropped.delete(k); this.order(); return; } if (i < 0 || this.can(i) || (this.crash.plan[i].hot && RUN.longest - this.show.real < 1) /* now the clock may run out: the fire gets it, and that is said */) return;
    if (this.toGo(this.site!.plan[i]) <= left * LEAD.pace && (left > LEAD.late || this.goal() === i)) return; const v = this.crash.plan[i], hot = !!v.hot; this.dropped.add(i); v.hot = this.rush = false; this.hotOf = -1; this.order(); if (hot && !this.crash.detonator.ready) this.say('ready', 5, 3, 'Too far now. Hit more cars instead.');
  }
  /** BOOM is loaded and the wreck is steered over the last metres to its target: the last second lasts a little longer for that. */ private get closing(): boolean { const i = this.crash.detonator.ready && this.work.hand ? this.aimed_() : -1; return i >= 0 && this.goal() === i && !this.can(i) && this.show.real < RUN.longest + RUN.over; }
  /** What has been said about it last. */ private told = ''; private toldAt = 0;
  private advise(now = false): void {
    const C = this.crash, i = this.phase === 'crash' && C.detonator.ready ? this.use() : -1, p = this.site?.plan[i], b = !C.detonator.ready || this.phase !== 'crash' || this.lastBang ? undefined : !p ? 'free' : this.can(i) ? 'now' : this.goal() === i ? 'steer' : 'keep', soon = b === 'free' && !!C.secs, hot = b === 'steer' && !!C.plan[i].hot, key = b ? b + i + soon + hot : ''; /* while the clock runs the officer speaks of nothing but its target */ if (b === 'now' && this.sworn === i && this.does(p!)) this.swornT = Math.max(this.swornT, this.show.real + BOOM.grace);
    if (key === this.told) { C.boom = b; this.toldAt = this.show.real; this.speak(); return; } if (!now && b && C.boom && this.show.real - this.toldAt < 0.15) return; /* not for a bounce, and then nothing changes on the button either */
    C.boom = b; this.told = key; this.toldAt = this.show.real; this.hush(); if (!C.boom || C.fast) return; const it = p?.name ?? ''; if (C.boom === 'now') { this.sworn = i; this.swornT = this.show.real + BOOM.word; this.chance.add(i); }
    if (now) this.m.g.ui.callout('DETONATOR', C.boom === 'now' ? `Now! ${cap(it)}` : C.boom === 'steer' ? `Steer to ${it} first` : C.boom === 'keep' ? `Keep it for ${it}` : `Catch ${BOOM.crowd} cars with it`, 'hot'); else if (C.boom === 'now') this.m.g.ui.callout('BOOM NOW', cap(it), 'hot'); else if (C.boom === 'free' && this.dropped.size && !soon) this.m.g.ui.callout('TOO FAR NOW', 'Use BOOM right here', 'cool'); /* it takes the place of HURRY */
    this.line_ = C.boom === 'now' ? `Now! Press BOOM by ${it}.` : C.boom === 'steer' ? `Steer to ${it}. Press BOOM there.` : C.boom === 'keep' ? `Keep BOOM for ${it}. First things first.` : this.dropped.size ? 'Too far now. Use it here.' : soon ? 'Time is nearly up. Press BOOM now.' : this.shop_ ? `BOOM is free. ${called(this.shop_.name)} would fall too.` : line('ready'); this.speak();
  }
  /** What the officer still has to say about the button: it waits for a more important word, and what it replaces is gone at once. */ private line_ = ''; private said = '';
  private speak(): void { const C = this.crash, hot = !!C.secs && C.plan.some((p) => p.hot && p.now), rank = C.boom === 'now' || this.dropped.size || hot ? 8 /* this cannot wait until somebody has finished a joke */ : 5; if (!this.line_ || (this.talkT > 0.6 && this.talkRank > rank)) return; this.said = this.line_; this.line_ = ''; this.talkT = 0; this.say('ready', rank, hot ? Math.max(3, C.secs!) : 3, this.said); }
  private hush(): void { this.line_ = ''; if (this.said && this.crash.caption === this.said) { this.crash.caption = ''; this.talkT = 0; } this.said = ''; }
  private blast(P: Vehicle, own = true): void {
    const aim = own && !this.lastBang ? this.use() : -1, word = own && this.sworn >= 0 && this.show.real < this.swornT && this.open(this.sworn) ? this.sworn : -1, off = aim >= 0 && aim !== word && !this.hits(aim) && !this.hits(this.goal()) ? this.site!.plan[aim].name : ''; this.hush(); const g = this.m.g, D = this.crash.detonator, S = this.stick, k = this.boomScale * (has(P, 'donotsmoke') ? TANK.scale : 1), at = { x: P.pos.x, y: P.pos.y + 0.3, z: P.pos.z }; const by = own ? 1 : 0, W = this.work; this.boomAt = this.since; this.ownBoom = own; const held = Math.abs(S.steer) > 0.1 || S.brake > 0.1; if (own) { W.lead(held ? HAND.boom : HAND.idle); if (held || this.sure) this.bill.lit = true; } /* where the wreck flies is the player's doing when they point it */ D.blasts++; D.ready = false; D.have = 0; D.need = need(D.blasts); this.bill.blasts++; this.boomScale = 1; if (own) { this.plan((p) => p.kind === 'detonate' && round(p, at, 20)); this.light(at, BOOM.reach * BOOM.plan * k); }
    const whole = g.vehicles.list.filter((v) => v.kind === 'traffic' && !v.wrecked); /* the bang itself writes off the nearest */ g.physics.explode(at, BOOM.radius * k, BOOM.power * k, by); g.props.smashInRadius(at, BOOM.props * k, 18, by); this.bringDown(at, BOOM.pieces * k, by); if (word >= 0) this.keepWord(word);
    let caught = 0; for (const v of g.vehicles.list) if (whole.includes(v)) { if (!this.lift(v, at, k)) continue; caught++; this.doomed.push({ v, own }); if (own) { W.threw(v); W.list.push({ def: v.def.id, id: v.id, at: { ...v.pos }, self: false }); } } else if (own && v.kind === 'traffic' && Math.hypot(v.pos.x - at.x, v.pos.z - at.z) < BOOM.radius * k) { W.threw(v); this.show.money(v.pos, this.bill.again(v.def.id)); }
    // everybody else flies outwards; the wreck pops up and goes where the stick points. Without the stick it only hops
    let x: number, z: number, go: number = BOOM.throw; if (held) ({ x, z } = this.push(P, 1 - 0.8 * Math.abs(S.steer))); else { const to = this.ripe(P), out = Math.hypot(P.pos.x - this.heart.x, P.pos.z - this.heart.z) > this.site!.radius + 14; x = to.x - P.pos.x; z = to.z - P.pos.z; go = clamp(Math.hypot(x, z) / 2.1, 3, out ? BOOM.throw : BOOM.idle); } const l = Math.hypot(x, z) || 1; x /= l; z /= l; P.body.setLinvel({ x: x * go, y: BOOM.hop * (this.height > HAND.high ? 0.45 : 1) /* a second one in the air does not go to the moon */, z: z * go }, true); P.body.setAngvel({ x: z * 6, y: g.rng.range(-3, 3), z: -x * 6 }, true); P.wreckTime = 0;
    g.fx.burst('shockwave', at, { power: 1.7 }); if (!this.lastBang) this.later(0.3, 0.3, 0.7, 0.5); else if (!this.star() && !this.director.falling) this.later(0.3, 0.42, 0.4, 0.5); /* what comes down now does so at full speed */ g.fx.impactFrame(0.7); g.gfx?.light?.(at, 0xffa040, 9, 40, 0.5); g.haptics.pulse(1, 160); g.audio.play('explosion_big', { pos: at }); if (this.lastBang) this.director.finale(); else this.director.recoil();
    this.show.more(RUN.perBlast); this.slowLeft = Math.min(RUN.slow, this.slowLeft + 1.5); this.silence = 0; if (own) { this.log.caught.push(caught); const full = caught >= BOOM.crowd, up = this.sure && full ? this.raise(BILL.boomMult) : '', next = this.lastBang ? (this.crash.fast ? '' : 'Time is up, your BOOM goes off') : off ? `Too far from ${off}` : !this.sure ? 'It pays more when you steer into something first' : full ? `${caught} cars in it` : `Catch ${BOOM.crowd} cars and it raises the bill`; this.sure = false; g.ui.callout('KABOOM', [up, next].filter(Boolean).join('. '), 'hot'); if (!this.lastBang) this.say('blast', 4, 2.6); }
  }
  /** What "Now!" has promised happens, also when the wreck has moved on since. */
  private keepWord(i: number): void { this.sworn = -1; if (!this.open(i)) return; const p = this.site!.plan[i]; if (p.kind === 'detonate') { this.done(i); return; } if (!this.lit.some((q) => q.id === p.ref) && this.m.g.setpieces.list.some((q) => q.id === p.ref && !q.fired)) this.lit.push({ id: p.ref!, t: 0.35 }); }
  /** Within reach of a blast? Then up it goes, also outside the fireball. */
  private lift(v: Vehicle, at: V3, k: number): boolean { const dx = v.pos.x - at.x, dz = v.pos.z - at.z, d = Math.hypot(dx, dz) || 1, R = BOOM.reach * k; if (d > R) return false; if (d > BOOM.radius * k * 0.6) { const m = v.body.mass(), f = (1.15 - d / R) * 9 * m; this.v.x = (dx / d) * f; this.v.y = f; this.v.z = (dz / d) * f; v.body.applyImpulse(this.v, true); } return true; }
  /** Slow motion a moment after a bang: the fireball goes by at full speed, and then you see everything fly. */
  private later(wait: number, scale: number, secs: number, ease: number): void { const s = this.slow; if (s.t > 0 && s.t < wait) return; s.t = wait; s.scale = scale; s.secs = secs; s.ease = ease; }
  private slow = { t: 0, scale: 1, secs: 0, ease: 0 };
  /** Set pieces near a blast let go, and they fall towards the chaos. The one from the plan does so from furthest away, one that belongs to another site only when it is right beside the blast. */
  private bringDown(at: V3, r: number, by: 0 | 1): void { const g = this.m.g, s = this.site!; for (const q of [...g.setpieces.list]) { const p = s.plan.find((x) => x.ref === q.id && x.kind === 'setpiece'), c = p?.at ?? q.pos; /* where it stands, if the plan says so: what falls across the street is not near the street */ if (!q.fired && Math.hypot(c.x - at.x, c.z - at.z) < r * (p ? (by ? BOOM.plan : 1) : s.targets.some((t) => t.ref === q.id) ? BOOM.offPlan : BOOM.offSite)) g.setpieces.fire(q.id, by, { x: s.focus.x, y: at.y, z: s.focus.z }); } }
  /** Tankers take a moment, then go up. */
  private burn(dt: number): void {
    this.fuse(dt);
    const g = this.m.g; for (let i = this.fuses.length - 1; i >= 0; i--) {
      const f = this.fuses[i], v = f.v; if ((f.t -= dt) > 0) continue; this.fuses.splice(i, 1); if (g.vehicles.byId(f.id) !== v) continue; const at = { x: v.pos.x, y: v.pos.y + 1, z: v.pos.z }, by = f.own ? 1 : 0;
      g.physics.explode(at, BOOM.tanker, BOOM.tankerPower, by); g.props.smashInRadius(at, 13, 18, by); this.director.recoil(false); if (this.show.act && !this.lastBang) this.later(0.2, 0.36, 0.5, 0.5); g.fx.impactFrame(0.6); if (f.paid) g.ui.callout('TANKER', f.paid, 'hot'); /* one that went up by itself has earned nothing worth shouting about */ this.bringDown(at, BOOM.tankerPieces, by);
    }
  }
  /** Cars that were hit hard in the last step are written off now, outside the physics callbacks; then everything that broke goes on the bill, and the plan hears whose work it was. */
  private settle(): void {
    const g = this.m.g, W = this.work; for (const { v, own } of this.doomed) if (!v.wrecked && g.vehicles.byId(v.id) === v) { if (own) W.threw(v); g.vehicles.wreck(v, own ? 1 : 0, 'pileup', 1); } this.doomed.length = 0;
    for (const { v, by } of this.broken_) this.wrote(v, W.owns(v) || (by && W.warm)); this.broken_.length = 0; for (const v of this.byHand) this.bullseye(v); this.byHand.length = 0; this.fresh.clear();
    for (const d of W.list) if (d.self && this.since - this.leanAt < HAND.led) this.sure = true; for (const d of W.list) this.plan((p) => p.kind === 'hit' && this.fits(p, d.def, d.id, d.at) && ((!!p.boom && !!d.boom) || ((d.self || !(p.self || p.land)) && (!p.self || this.since < 0.3 || this.bill.lit))) /* where the wreck slides to when nobody has touched the stick yet is no steering */ && (!p.land || this.bill.lit /* steered or rolled into it: any car of the group, however it gets there */ || this.since - this.flown < HAND.land)); for (const f of this.fired) this.plan((p) => p.kind === 'setpiece' && p.ref === f); this.fired.length = 0; W.settled(); this.causes();
  }

  // ---------------------------------------------------------------- the plan: only the player's own work ticks it (deeds.ts)
  private gone: { def: string; /** -1 = a prop or a bang, -2 = a set piece. */ id: number; at: V3; r: number }[] = [];
  /** Is this what a 'hit' step is about: that kind of thing, in that place, and one of the cars that waited here when the step says queue? */
  private fits(p: Step, def: string, id: number, at: V3): boolean { return (p.ref ? def === p.ref : !!this.m.g.vehicles.defs[def]) && round(p, at, 9) && (!p.queue || this.waits(id)); }
  /** One of the cars that stood here when the run began. */ readonly waits = (id: number): boolean => this.parkedV.some((q) => q.id === id);
  /** Things that went up by themselves or by somebody else. The step stays open: a wreck can still be hit, and a set piece goes only when the player's part is over. What nobody has done by then is a tip for the paperwork, on the bill. Steps about steering, jumping and landing are never done by themselves. */
  private causes(): void {
    const s = this.site, C = this.crash; if (this.gone.length && s && this.phase === 'crash') for (let i = 0; i < s.plan.length; i++) {
      const p = s.plan[i]; if (C.plan[i].done || this.alone.has(i) || !(p.kind === 'setpiece' || (p.kind === 'hit' && p.ref && !p.self && !p.land))) continue;
      if (this.gone.some((q) => (p.kind === 'setpiece' ? q.id === -2 && q.def === p.ref : q.id !== -2 && !q.r && this.fits(p, q.def, q.id, q.at) && (!!p.at || Math.hypot(q.at.x - s.focus.x, q.at.z - s.focus.z) < s.radius + 30)))) this.alone.add(i);
    } this.gone.length = 0;
  }
  /** Open steps whose target went up without the player. */ private alone = new Set<number>();
  /** The lucky bonus for one of them, once. Returns what it pays. */
  private tip(i: number): number { const v = this.crash.plan[i]; if (v.done || v.lucky) return 0; const n = (v.lucky = Math.round(v.bonus * BILL.lucky)); this.bill.lucky(n); this.order(); return n; }
  /** The wreck is there, and somebody steered it there. */
  private steps(): void { const P = this.m.g.vehicles.player.pos; if (this.work.hand) this.plan((p) => p.kind === 'steer' && round(p, P, 9) && (p.at?.y === undefined || Math.abs(p.at.y - P.y) < 4)); }
  /** In the air for real, with the car that jumped. A wreck that a blast throws about has not taken a ramp. */ private leap(at: V3): void { if (this.over < 0 && !this.fell) this.over = this.site!.plan.findIndex((p, i) => p.kind === 'jump' && !this.crash.plan[i].done && round(p, at, 9)); }
  /** The jump that is on its way, -1 = none: it counts when the car comes down on the other side or hits what stands there. In the water it does not, and that is known at once. */ private over = -1; private fell = false;
  private landed(P: Vehicle): void { const i = this.over; if (i < 0) return; const sea = this.sea(P.pos), wet = sea !== null && this.m.g.world.groundY(P.pos.x, P.pos.z) < sea + 0.5; if (wet && P.pos.y > sea! + 0.3) return; /* a bang above the gap: it still flies */ this.over = -1; if (wet) { this.fell = true; this.order(); } else if (!this.crash.plan[i].done) this.done(i); }
  private under_(P: Vehicle): boolean { return (this.sea(P.pos) ?? -1e9) > P.pos.y - 0.3; }
  private sea(p: V3): number | null { const W = (this.m.g.world as unknown as { horizon?: { waterAt(x: number, z: number): number | null } }).horizon; return W ? W.waterAt(p.x, p.z) : null; }
  /** Seconds (of `since`) at which the car or the wreck last came out of the air: landing on something means coming from above. */ private flown = -9; private up = 0;
  /** A wreck high up has nothing to hit: after the jump of a BOOM it comes down faster than it would by itself. Not on the way over a wall or out of the sea. */
  private sink(P: Vehicle, dt: number): void {
    if ((this.lookDown -= dt) <= 0) { this.lookDown = 0.05; this.j.x = P.pos.x; this.j.y = P.pos.y - 0.2; this.j.z = P.pos.z; this.v.x = this.v.z = 0; this.v.y = -1; const h = this.m.g.physics.ray(this.j, this.v, 40, Layer.WORLD | Layer.VEHICLE | Layer.SETPIECE, P.body); this.height = h ? h.dist : 40; }
    if (this.height < HAND.high || this.vaultT > 0 || this.spat > 0 || this.since - this.boomAt < HAND.soar) return; const b = P.body; b.linvel(this.j); this.j.y = Math.min(this.j.y, 5) - HAND.sink * dt; if (this.j.y > -26) b.setLinvel(this.j, true);
  }
  private height = 0; private lookDown = 0;
  private fly(P: Vehicle, dt: number): void { this.up = P.pos.y - this.m.g.world.groundY(P.pos.x, P.pos.z) > 1.3 ? this.up + dt : 0; if (this.up > 0.25) this.flown = this.since; }
  private plan(is: (p: Step) => boolean): void { const s = this.site; if (s) for (let i = 0; i < s.plan.length; i++) if (!this.crash.plan[i].done && is(s.plan[i])) this.done(i); }
  private done(i: number): void {
    const C = this.crash, p = this.site!.plan[i], v = C.plan[i]; {
      v.done = true; v.hot = false; this.log.steps++; this.bill.plan(p.bonus); this.show.more(RUN.perStep); const all = C.plan.every((q) => q.done); this.m.g.audio.play('task_win'); const up = this.raise(all ? 2 : 1); this.m.g.ui.callout(all ? 'ALL TO PLAN' : `STEP ${i + 1} DONE`, [up, all ? 'silver is safe' : `+${money(p.bonus)}`].filter(Boolean).join(', '), 'good'); this.say('step', 4, 2.4);
    }
    this.order();
  }
  /** The first step that can still be done is the one to go for: a set piece that has come down without the player is not, and neither is a ramp that the car has missed. From HURRY on it is the one that the fire has reached, except for somebody who is right at the other one: they finish that first. */
  private goal(): number {
    const V = this.crash.plan, one = this.first(), hot = V.findIndex((v, k) => !!v.hot && this.open(k)); if (hot < 0 || hot === one) return one;
    if (!this.rush) this.rush = !this.busy(one, hot); return this.rush ? hot : one;
  } private first(): number { return this.crash.plan.findIndex((_p, k) => !this.dropped.has(k) && this.open(k)); } private spare = v3();
  private order(now = this.site ? this.goal() : -1): void { this.crash.plan.forEach((v, i) => { v.far = !v.done && this.dropped.has(i); v.gone = !v.done && (v.far || !this.open(i)); v.now = i === now; }); }
  private open(i: number): boolean { const p = this.site!.plan[i]; return !this.crash.plan[i].done && !(p.kind === 'jump' && (this.fell || (this.phase === 'crash' && this.over !== i))) /* a wreck takes no ramp */ && !(p.kind === 'setpiece' && !this.ownPiece.has(p.ref!) && this.m.g.setpieces.list.some((q) => q.id === p.ref && q.fired)); }
  private collect(P: Vehicle): void { for (const q of this.road.picks) { if (q.gone || Math.hypot(q.x - P.pos.x, q.z - P.pos.z) > 2.7 || Math.abs(q.y - P.pos.y - 0.7) > 2.8) continue; q.gone = true; if (q.dropped) (P as { did?: { treat: number } }).did!.treat++; this.take(q); } }
  private take(q: Pickup): void {
    const g = this.m.g, D = this.crash.detonator, up = g.ui; g.audio.play('powerup_get'); g.haptics.pulse(0.4, 25);
    if (q.kind === 'cash') up.callout('+' + money(this.bill.cash()), 'Finders keepers', 'good'); else if (q.kind === 'x2' || q.kind === 'x3') { this.raise(q.kind === 'x2' ? 1 : 2); up.callout(`BILL x${this.bill.mult}`, 'Everything costs more now', 'good'); }
    else if (q.kind === 'boom') { this.boomScale = 1.3; D.have = D.need; if (this.phase === 'crash') this.ready(); up.callout('EXTRA DYNAMITE', 'Detonator armed', 'hot'); } else { this.feed.density *= 1.7; this.show.more(1); up.callout('HEAVY TRAFFIC', 'Somebody closed the other road', 'hot'); this.say('wave', 4); }
  }

  /** Numbers for the interface, and the moments they reach something. */
  private write(): void {
    const C = this.crash, s = this.site!, g = this.m.g, b = this.bill.total; C.bill = b; C.cars = this.bill.wrecks; C.mult = this.bill.mult; C.quiet = 0; this.m.view.objective = money(b);
    while (C.medal < 3 && b >= s.medals[C.medal as 0 | 1 | 2]) { const n = (C.medal + 1) as 1 | 2 | 3; C.medal = n; g.audio.play('ui_star'); g.ui.callout(['BRONZE', 'SILVER', 'GOLD'][n - 1], n < 3 ? `Next: ${big(s.medals[n as 1 | 2])}` : 'Nothing left to win. Carry on', 'good'); }
  }

  // ================================================================ the till
  /** Everything went to plan: that is worth silver, whatever the bill says. The rest is rounded up, in writing. */
  private roundUp(): void { for (const i of this.alone) this.tip(i); const C = this.crash, silver = this.site!.medals[1]; if (C.plan.length && C.plan.every((p) => p.done) && this.bill.total < silver) { this.bill.round = silver - this.bill.total; C.medal = Math.max(C.medal, 2) as 2 | 3; } }
  private toBill(): void {
    const g = this.m.g, C = this.crash; this.hush(); C.boom = undefined; this.feed.on = false; C.over = C.finish = C.last = C.fast = C.again = false; this.roundUp(); this.write(); this.enter('bill'); C.lines = []; this.lines = this.bill.lines(); this.idle = 0; C.quiet = 0; for (const p of C.plan) p.now = false; 
    if (!this.show.curtain) this.middle(); this.director.orbit(this.centre); this.road.show(false); g.fx.slowmo(0.4, 0.8, 0.5); if (!this.missed) this.say('bill', 9, 2.6); this.book();
  }
  /** Saved the moment the dust settles: nobody loses a gold medal by pressing RETRY early. */
  private book(share = 1): void {
    const g = this.m.g, s = this.site!, medal = this.crash.medal, b = this.bill.total, d = g.save.d, T = this.m.tally, shut = allSites().filter((q) => !isOpen(d, q.level)), pay = 25 + 35 * medal + Math.min(120, this.bill.wrecks * 3) + 15 * this.log.steps, fame = Math.round(600 + 300 * medal + Math.min(600, Math.sqrt(b) / 25)), most = Math.max(saved(d, s.id)?.pile ?? 0, this.bill.wrecks);
    const r: RunResult = { mode: 'pileup', title: s.name, place: 0, score: b, bestChain: 0, wrecks: this.bill.wrecks, smashes: this.bill.props, scrap: b > 0 ? Math.round(pay * share) : 5, notoriety: b > 0 ? Math.round(fame * share) : 10, stars: medal, records: [], unlocked: [], headline: '' }; applyRun(g.save, r, { eventId: EVENT + s.id, seconds: this.seconds }); { const e = saved(d, s.id); if (e && most) { e.pile = most; g.save.touch(); } } T.wrecks = T.smashes = 0;
    if (!d.owned.includes('switchblade') && SITE_LIST.every((q) => medalOf(d, q[0]) === 3)) { d.owned.push('switchblade'); r.unlocked.push('NEW CAR: SWITCHBLADE'); g.save.touch(); } for (const q of shut) if (isOpen(d, q.level)) r.unlocked.push(`NEW CRASH SITE: ${q.name.toUpperCase()}`); g.events.emit('crashBill', { site: s.id, medal, bill: b }); (g as { tasks?: { garage?: { report(l: string[]): void } } }).tasks?.garage?.report(r.unlocked); this.earned = r; this.crash.paid = { scrap: r.scrap, fame: r.notoriety }; this.refresh();
  }
  private till(realDt: number): void {
    const g = this.m.g, C = this.crash, N = this.lines.length; this.idle += realDt; const n = Math.min(N, Math.max(0, Math.floor((this.idle - 0.7) / 0.42) + 1)); while (C.lines.length < n) { C.lines.push(this.lines[C.lines.length]); g.audio.play('score_tick', { rate: 0.8 + C.lines.length * 0.05 }); }
    if (C.lines.length < N || this.idle < 1.2 + N * 0.42) return; this.enter('done'); C.tip = nextTime(g, this.site!, this.bill, C.plan.map((p) => p.done), this.road.picks, this.missed, this.chance); C.best = Math.max(C.best, C.bill); g.audio.play(C.medal ? 'finish_win' : 'finish_lose', { vol: 0.8 }); if (C.medal) g.audio.play('applause', { vol: 0.5 }); if (!this.missed) this.say(C.medal === 3 ? 'gold' : C.medal === 2 ? 'silver' : C.medal === 1 ? 'bronze' : 'none', 10, 6); C.brought = this.earned?.unlocked; /* cards on the bill: a toast is not seen while the bill is up */
  }

  // ================================================================ every frame
  frame(realDt: number, alpha = 1, dt = realDt): void {
    const g = this.m.g, C = this.crash, w = this.want; this.want = ''; if (w === 'again' && this.site) this.launch(); else if (w === 'on' && this.site) { if (this.visitor && this.home.roamWaiting && this.home.driveOn) { this.home.driveOn(); return; } this.driveOn(); } else if (w === 'guide' && this.site) this.guide(); this.talkT -= realDt; if (this.talkT <= 0 && C.caption && this.phase !== 'done') C.caption = '';
    if (this.phase !== 'cruise') this.director.veil.work(this.phase === 'guide' || this.phase === 'arrive' ? 4 : 2);
    this.marks.update(realDt, this.phase === 'cruise' || this.phase === 'arrive'); this.road.update(realDt); if (this.phase === 'guide' && (this.guideT += realDt) >= this.shots[this.shotI].seconds) { this.guideT = 0; this.next(); } if (this.phase === 'bill') this.till(realDt);
    if (this.phase === 'crash') this.giveUp(); this.point(); if (this.phase === 'crash') { if (this.hotOf >= 0) { const i = this.hotOf, one = this.first(); if (!this.open(i) || this.lastBang || this.dropped.has(i)) this.hotOf = -1; else if (one < 0 || one === i || !this.busy(one, i)) this.hurry(i); } this.advise(); this.show.frame(realDt); this.director.interest = this.comer(); this.director.aim = this.crash.mark?.pos ?? null; if (this.cue && (this.cue.t -= realDt) <= 0) { const id = this.cue.id; this.cue = null; this.director.watch(id, this.site!.id); } if (this.show.curtain && (this.show.curtain -= realDt) <= 0) { if (this.falls || this.show.about || (this.director.falling && this.show.real < RUN.latest + SHOW.curtain)) this.show.curtain = 0.02; /* the picture stays until it is down */ else if (this.director.mode === 'stand' || !this.show.encore()) this.toBill(); } } (g.fx as { clear?: number }).clear = this.phase === 'crash' && !this.lastBang && !this.show.curtain ? 1.1 : 0; /* you see what you steer; at the end the whole cloud stands */ this.director.slow = this.slowing && this.phase === 'crash'; { const P = g.vehicles.player, m = C.mark?.pos; this.director.close = this.director.slow && P.speed > 3 && (this.height > 2.2 || (!!m && this.dist(m) < LEAD.view)); } this.director.update(realDt, dt, alpha, this.stick.steer !== 0 || this.stick.brake > 0.1, this.stick);
  }
  /** The marker on whatever the current step of the plan is about. */
  private point(): void {
    const C = this.crash, s = this.site, i = s && !this.lastBang && !this.show.curtain && (this.phase === 'launch' || this.phase === 'crash') ? this.goal() : -1; { let t = RUN.longest - this.show.real; if (t <= 0 && i >= 0 && this.phase === 'crash' && this.closing) t = 0.1; C.secs = this.phase === 'crash' && !this.lastBang && !C.fast && !C.again && (!this.dropped.size || (i >= 0 && C.plan[i].hot)) /* no clock for a race that is over */ && t > 0 && t < (i >= 0 && C.plan[i].hot ? RUN.count : 3) ? Math.ceil(t) : 0; } if (i < 0 || !s) { this.shop(s); return; } if (this.phase === 'crash' && !C.plan[i].now) this.order(i);
    const p = s.plan[i], K = this.aimed, last = C.plan.filter((q) => !q.done).length === 1; if (C.mark !== K || K.name !== plain(p.name)) { K.name = plain(p.name); K.price = `+${brief(p.bonus)} +x${last ? 2 : 1}`; C.mark = K; } K.left = C.plan[i].hot ? clamp((RUN.longest - this.show.real) / Math.max(1, RUN.longest - this.hotAt), 0, 1) : undefined; stepPlace(this.m.g, s, p, this.m.g.vehicles.player.pos, K.pos, this.waits); const D = this.director; K.side = this.phase === 'crash' ? this.lead.look(K.name, this.m.g.vehicles.player.pos, K.pos, D.away ? D.hand : D.yaw, this.stick.steer) : undefined;
  }
  /** All of the plan is done and there is time left: then the marker goes to a house of this site that still stands and that the wreck can reach. */
  private shop(s: CrashSite | null): void {
    const C = this.crash, P = this.m.g.vehicles.player.pos, far = (h: HouseInfo): number => Math.hypot(h.pos.x - P.x, h.pos.z - P.z) - Math.max(h.hx, h.hz) - 6, left = (RUN.longest - this.show.real) * LEAD.pace; if (!s || this.phase !== 'crash' || this.lastBang || this.show.curtain || C.fast || C.again || !C.plan.every((p) => p.done)) { this.shop_ = C.mark = null; return; }
    let h = this.shop_; if (!h || h.stage > 1 || far(h) > left) { h = null; let best = left; for (const q of shopsOf(this.m.g, s)) if (far(q) < best) { best = far(q); h = q; } this.shop_ = h; } if (!h) { C.mark = null; return; } const K = this.aimed; K.name = h.name; K.price = `+${brief(BILL.house[h.size])}${this.bill.houses < BILL.houses ? ' +x1' : ''}`; K.left = undefined; K.pos.x = h.pos.x; K.pos.y = h.pos.y + SHOP; K.pos.z = h.pos.z; C.mark = K; const D = this.director; K.side = this.lead.look(K.name, P, K.pos, D.away ? D.hand : D.yaw, this.stick.steer);
  } private shop_: HouseInfo | null = null;
  private aimed: { name: string; price: string; pos: V3; left?: number; side?: -1 | 1 } = { name: '', price: '', pos: v3() };
  private far = v3();
  /** The next car that will arrive: the camera likes to know. Thrown far out: the middle of the chaos, so that forwards is always the way back to it. */
  private comer(): V3 | null {
    if (this.show.guest) return this.show.guest.v.pos; const P = this.m.g.vehicles.player, F = this.site!.focus; if (Math.hypot(P.pos.x - F.x, P.pos.z - F.z) > this.site!.radius + 14) { this.far.x = F.x; this.far.y = P.pos.y; this.far.z = F.z; return this.far; } let best = 70, who: V3 | null = null; for (const v of this.m.g.vehicles.list) { if (v.wrecked || v.kind !== 'traffic' || v.speed < 6) continue; const dx = P.pos.x - v.pos.x, dz = P.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d < best && dx * v.vel.x + dz * v.vel.z > 0) { best = d; who = v.pos; } } return who;
  }
}
