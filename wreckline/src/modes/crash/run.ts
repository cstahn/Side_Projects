/**
 * CRASH MODE: drive to a marked spot in the open city, get shown the lovely breakable things, then break them.
 *
 *   cruise -> arrive -> guide -> launch -> crash -> bill -> done -> (again: launch) or (drive on: cruise)
 *   How the crash itself builds up, fires and slow motion included: show.ts. What the camera does: camera.ts.
 *
 * arrive is only an offer: the player keeps driving, START (or the lights) goes on to the guide. All of it happens inside one run of the game: no loading, no results screen. The whole state for the interface is `view.crash`
 * (CrashView). Buttons: confirm/bank/detonate/mayhem/flash or a fresh press of boost skip the talking; detonate, mayhem, confirm or boost
 * fire the detonator; holding drift slows time for a while; reset = again, but in the middle of a crash it is the bill; back = drive on (to the free roam it was started from, if any);
 * bank = DONE while `over` is set. A restart from the pause menu begins the same crash again. A crash that is left half way is still booked.
 *
 * Who counts: from the launch on everything that breaks near the site (radius + 48 m) is on the player's bill, whoever broke it.
 */
import { Layer, type CrashView, type Goal, type RunResult } from '../../core/contracts';
import type { EventMap, V3, Vehicle } from '../../core/types';
import { clamp, headingOf, wrapPi } from '../../core/math';
import { applyRun } from '../../tasks/economy';
import type { CrashSite } from '../../world/districts/data';
import type { EventDef } from '../events';
import type { Modes, Rules, Spot } from '../modes';
import { navOf, type Goal as NavGoal } from '../../rivals/nav';
import { alongLine, inSight } from '../streets';
import { brief, nextTime, plain, stepPlace } from './aim';
import { Bill } from './bill';
import { Director } from './camera';
import { drawable, Feed, paintFor } from './feed';
import { allSites, EVENT, isOpen, medalOf, saved, SITE_LIST, siteById } from './list';
import { CrashMarks, LaunchMarks, type Pick as Pickup } from './marks';
import { line, type Say } from './officer';
import { big, BILL, BOOM, FIRE, HAND, HOLD, money, need, RING, RUN, SHOW } from './prices';
import { Show, type Stage } from './show';
import { has, SPRINKLE, Sweep, TANK } from '../../vehicle/talents';
import { DRESSING } from './sites-glasshouse';
import { FEEL } from '../../vehicle/feel';

type Phase = CrashView['phase'];
type Host = Pick<Modes, 'g' | 'view' | 'live' | 'event' | 'tally'> & { readonly light?: Modes['light'] };
/** What race-mode keeps for the open city: a suspended free roam and the place the player chose. Optional for tests. */
interface Home { readonly roamWaiting?: boolean; readonly goal?: Goal | null; setGoal?(g: Goal | null): void; driveOn?(): void }
/** In the middle of a crash these go to the bill (and the END button on a phone, which sends 'reset'). DETONATE and the R key are never among them. */
const ENDS = ['confirm', 'bank'] as const;
const SKIP = ['confirm', 'bank', 'detonate', 'mayhem', 'flash'] as const, v3 = (): V3 => ({ x: 0, y: 0, z: 0 });
const blank = (): CrashView => ({ phase: 'cruise', sites: [], labels: [], caption: '', plan: [], bill: 0, medals: [0, 0, 0], medal: 0, best: 0, detonator: { have: 0, need: BOOM.first, ready: false, blasts: 0 }, mult: 1, quiet: 0, lines: [] });
/** What falls off the ice cream truck, in this order. */ const CONES = ['x2', 'cash', 'boom'] as const;
/** Props are put down once per city, not once per run. */
const dressed = new WeakSet<object>(), BEEN = [9000, 1200, 600];

export class CrashMode implements Rules {
  readonly grid = false; readonly outro = 1; readonly crash: CrashView = blank(); readonly bill = new Bill(); readonly feed: Feed; readonly director: Director; readonly marks: CrashMarks; readonly road: LaunchMarks; readonly show: Show;
  site: CrashSite | null = null; /** Seconds of game time since the first big hit. */ since = 0; /** Never hit anything. */ missed = false; /** Bot and tests: what this run did. */ readonly log = { hitAt: 0, encores: 0, steps: 0, maxSpeed: 0, direct: 0 };
  /** What the last run paid (scrap, fame, unlocks). */ earned: RunResult | null = null;
  private t = 0; private talkT = 0; private talkRank = 0; private armed = true; private lookT = 0; private boostWas = true; private boostFrame = -1; private parkedV: { v: Vehicle; id: number }[] = []; private shotI = -1; private shots: CrashSite['shots'] = []; private guideT = 0; private lines: { text: string; amount: number }[] = [];
  private hit = false; private silence = 0; private lastBang = false; private slowLeft = 0; private tags = 0; private tagT = 0; private boomScale = 1; private seconds = 0; private airborne = 0; private idle = 0;
  private fuses: { t: number; v: Vehicle; id: number }[] = []; private doomed: Vehicle[] = []; private touched: { def: string; at: V3 }[] = []; private smashed: string[] = []; private fired: string[] = []; private j = v3(); private w = v3(); private v = v3(); private spot_: Spot = { pos: v3(), heading: 0, speed: 0 }; private want: '' | 'again' | 'on' | 'guide' = ''; private stick = { steer: 0, throttle: 0, brake: 0, slow: false }; private centre = v3();

  constructor(readonly m: Host) {
    const g = m.g; this.feed = new Feed(g); this.director = new Director(g); this.marks = new CrashMarks(g); this.road = new LaunchMarks(g); this.show = new Show(g, { feed: this.feed, director: this.director, doom: (v) => this.doomed.push(v), say: (k, r, t) => this.say(k, r, t), star: () => this.star() } satisfies Stage); this.dress(); this.listen();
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
      const P = g.vehicles.player, me = e.a === P || e.b === P, o = e.a === P ? e.b : e.a; if (this.early && !me) return; if (e.speed > 4) this.bill.paint(Math.min(40, e.speed)); if (e.speed > 8) this.stir();
      if (me && o && o !== P) { this.touched.push({ def: o.def.id, at: { ...e.point } }); if (e.speed > 5 && !this.handled.has(o.id)) { this.hit = true; if (this.led > 0 || this.phase === 'launch') { this.handled.add(o.id); this.byHand.push(o); } else this.bumped.add(o.id); } }
      if (me && this.phase === 'launch' && (o && o !== P ? e.speed > 9 : e.speed > 16 && Math.abs(e.normal.y) < 0.5)) this.hit = true;
      // nobody gets away with a bump: pods that were hit properly are written off, which keeps the chain going
      if (e.speed > (e.b ? 6.5 : 9)) for (const v of [e.a, e.b]) if (v && v.kind === 'traffic' && !v.wrecked) this.doomed.push(v);
    });
    on('wreck', (e) => {
      const v = e.victim; if (v.kind !== 'traffic' || this.early || !this.near(v.pos)) return; this.lastWreck = this.since; const P = g.vehicles.player, mine = this.handled.has(v.id); if (mine || this.show.guest?.v !== v) this.gone.push({ def: v.def.id, at: { x: v.pos.x, y: v.pos.y, z: v.pos.z }, r: 0 }); const near = (this.since - this.boomAt < 2.5 && !this.lastBang) || this.phase === 'launch', price = (this.fresh.add(v.id), this.bill.car(v.def.id, v.heavy, mine ? (has(P, 'longvehicle') ? this.sweep.pay(this.seconds, BILL.direct) : BILL.direct) : near ? 1 : this.bumped.has(v.id) ? BILL.bumped : BILL.stray)), D = this.crash.detonator; this.stir(); this.show.money(v.pos, price); this.tag(price, v.pos, 1.8); if (has(P, 'sprinkles') && ++this.cones % SPRINKLE === 0) this.road.drop({ x: v.pos.x * 0.65 + P.pos.x * 0.35, y: g.world.groundY(v.pos.x, v.pos.z), z: v.pos.z * 0.65 + P.pos.z * 0.35 }, CONES[(this.cones / SPRINKLE - 1) % CONES.length]);
      if (!D.ready) { D.have = Math.min(D.need, D.have + 1); if (this.phase === 'crash' && D.have >= D.need) this.ready(); }
      if (v.heavy) { if (mine || near) this.raise(BILL.heavyMult); this.say(v.def.id === 'tanker' ? 'tanker' : 'heavyHit', 2); g.fx.shake(0.5, v.pos); } else if (v.def.id === 'bus') this.say('bus', 1);
      if (v.def.id === 'tanker') this.fuses.push({ t: 0.45, v, id: v.id });
    });
    on('smash', (e) => { if (!this.near(e.pos) || (this.early && e.instigator !== 1)) return; const glass = e.material === 'glass', p = this.bill.prop(e.value, clamp(e.force, 0.6, 2), glass); if (p > 3_000) this.show.money(e.pos, p); if (p > 12_000) this.stir(0.8); if (p > 24_000) this.tag(p, e.pos, 1.2); if (Math.hypot(e.pos.x - g.vehicles.player.pos.x, e.pos.z - g.vehicles.player.pos.z) < (this.since - this.boomAt < 1.2 ? 20 : 7)) this.smashed.push(e.type); else if (this.phase === 'crash') this.gone.push({ def: e.type, at: { x: e.pos.x, y: e.pos.y, z: e.pos.z }, r: 0 }); });
    on('explosion', (e) => { if (!this.near(e.pos) || (this.early && e.instigator !== 1)) return; this.show.money(e.pos, this.bill.blast(this.show.banging ? BILL.ember * (1 + BILL.chain * (this.show.bangs - 1)) : 1) * clamp(e.radius / 6, 0.6, 3)); this.stir(); if (this.phase === 'crash') this.show.spread(e.pos, e.radius); if (this.phase === 'crash' && !this.show.banging && !this.lastBang) this.gone.push({ def: '', at: { x: e.pos.x, y: e.pos.y, z: e.pos.z }, r: e.radius }); });
    on('setPieceFired', (e) => { this.stir(); if (this.led > 0 && !this.lastBang && !this.show.staging) { this.ownPiece.add(e.id); this.fired.push(e.id); } /* what the fire at the end brings down is no step of the plan */ this.show.more(RUN.perPiece); this.director.veil.fallen(e.id); this.director.piece(e.id, e.pos); this.silence = -0.5; g.fx.slowmo(0.45, 0.5, 0.5); });
    on('setPieceLanded', (e) => this.down(e.id, e.pos));
  }
  /** The nearest set piece of the plan that still stands. */
  private star(): { id: string; pos: V3 } | null { const s = this.site!; let best: number = FIRE.reach, to: { id: string; pos: V3 } | null = null; for (const p of s.plan) { if (p.kind !== 'setpiece') continue; const q = this.m.g.setpieces.list.find((x) => x.id === p.ref); if (!q || q.fired) continue; const d = Math.hypot(q.pos.x - s.focus.x, q.pos.z - s.focus.z); if (d < best) { best = d; to = q; } } return to; }
  /** Close enough to be part of this crash? Whatever happens three streets away is somebody else's form. */
  private near(p: V3): boolean { const F = this.site!.focus, R = this.site!.radius + 48; return this.phase !== 'crash' || Math.hypot(p.x - F.x, p.z - F.z) < R || Math.hypot(p.x - this.heart.x, p.z - this.heart.z) < R; }
  /** A set piece lies where it lies, and goes on the bill once. */
  private down(id: string, pos: V3): void {
    if (this.paid.has(id)) return; this.paid.add(id); const g = this.m.g, own = this.ownPiece.has(id), p = this.bill.piece(id, own ? 1 : BILL.luck); if (own) this.raise(BILL.pieceMult); this.stir(); this.director.landed(id, pos); this.show.money(pos, p); g.fx.slowmo(0.3, 0.7, 0.6); this.tag(p, pos, 4); this.say(/crane/.test(id) ? 'crane' : 'piece', 3); g.ui.callout(big(p), `Bill x${this.bill.mult}`, 'hot');
  }
  private paid = new Set<string>();
  /** Good steering pays: everything counts once when the player's wreck hits it, and every second one raises the whole bill. */
  private bullseye(v: Vehicle): void { if (v.wrecked && !this.fresh.has(v.id)) { const p = this.bill.again(v.def.id); this.show.money(v.pos, p); this.tag(p, v.pos, 1.8); } this.log.direct++; this.show.more(RUN.perHit); if (this.log.direct % BILL.perMult) return; const was = this.bill.mult; this.raise(1); if (this.bill.mult > was) this.m.g.ui.callout(`BILL x${this.bill.mult}`, `${this.log.direct} hit by hand`, 'hot'); }
  /** Seconds during which hits still count as the player's own: while they lean on the stick, after a blast, after the first hit. Lying in the road and being run into is not skill. */ private led = 0; private bumped = new Set<number>();
  /** Set pieces that the player brought down: with a blast or while steering. The fire at the end may bring down others, cheaper. */ private ownPiece = new Set<string>();
  /** Touched by the player in this run. */ private handled = new Set<number>(); private fresh = new Set<number>(); private byHand: Vehicle[] = []; private boomAt = -9; private hopT = 0; private wedged = 0;
  /** Something broke: it is not over yet. k = how much of the silence it ends. */
  private stir(k = 1): void { if (this.silence > 0) this.silence *= 1 - k; }
  private tag(n: number, at: V3, up: number): void { if (this.tags >= 6) return; this.tags++; this.w.x = at.x; this.w.y = at.y + up; this.w.z = at.z; this.m.g.ui.tag(money(n), this.w); }
  private raise(by: number): void { const was = this.bill.mult; this.bill.raise(by); if (this.bill.mult > was) this.m.g.audio.play('chain_up', { rate: 1 + 0.04 * this.bill.mult }); }
  /** The officer talks. A higher rank interrupts, an equal one waits its turn. */
  private say(k: Say | '', rank = 0, secs = 2.8, text?: string): void { if (this.talkT > 0.6 && rank <= this.talkRank) return; this.crash.caption = text ?? (k ? line(k) : ''); this.talkT = secs; this.talkRank = rank; }

  // ================================================================ coming and going
  begin(e: EventDef, again: boolean): void {
    const g = this.m.g, s = siteById(e.id); this.dress(); this.m.view.crash = this.crash; this.crash.sites.length = 0; this.want = ''; this.boostWas = true; this.crash.caption = ''; this.talkT = 0; this.armed = !this.marks.inside(RING * 1.5); this.road.show(false); this.site = null; const M = this.m as { fromMenu?: boolean; fromRoam?: boolean }; this.visitor = !!M.fromRoam || (this.visitor && again && !M.fromMenu); const back = again && !s && !M.fromMenu ? siteById(this.broken) : undefined; this.broken = ''; const C = this.crash; C.site = undefined; C.plan = []; C.lines = []; C.labels = []; C.bill = C.medal = 0; C.mult = 1; C.over = false; this.enter('cruise'); this.refresh();
    if (back) { this.pick(back); this.launch(); } // RESTART in the middle of a crash: the same crash again, at once, not the open city
    else if (s) { this.pick(s); if (again && !M.fromMenu) this.launch(); else this.guide(); } else { const to = this.home.goal?.kind === 'site' ? siteById(this.home.goal.id) : undefined; if (to) this.m.light?.set(to.hour ?? 0.5, to.weather ?? 'clear'); /* on the way there it is already the right time of day */ this.face(); g.traffic.setEnabled(true); this.say('cruise', 0, 4); }
  }
  /** The open city starts facing the way to go: of the roads at the start, the one that gets there soonest without turning round. */
  private face(): void {
    const g = this.m.g, P = g.vehicles.player, to = this.m.view.next, nav = navOf(g.world as never); if (!to || !nav) return; const goal = nav.goal(to, 6); let best = Infinity, heading = 0;
    for (const q of nav.around(P.pos, 14)) { const way = nav.find(q, goal, {}, Infinity); if (way && way.time < best) { best = way.time; heading = nav.headingAt(nav.edges[q.edge], q.s); } }
    if (best === Infinity || Math.abs(wrapPi(heading - headingOf(P.fwd.x, P.fwd.z))) < 0.8) return; const r = g.world.resetPoint(P.pos, heading); g.vehicles.place(P, r.pos, r.heading, 20, true); g.camera.cut();
  }
  /** Medals and bests for the map, and which site to suggest. */
  private refresh(): void {
    const g = this.m.g, d = g.save.d, S = this.crash.sites, all = allSites(); if (S.length !== all.length) { S.length = 0; for (const s of all) S.push({ id: s.id, name: s.name, pos: { x: s.ring.x, y: s.ring.y ?? g.world.groundY(s.ring.x, s.ring.z), z: s.ring.z }, medal: 0, open: false }); }
    for (let i = 0; i < all.length; i++) { S[i].medal = medalOf(d, all[i].id); S[i].open = isOpen(d, all[i].level); }
    // the player's own choice first; else one suggestion, and it stays until the player gets there. New ones: near by, a better medal to win, not where they just came from
    const P = g.vehicles.player.pos, goal = this.home.goal, own = goal?.kind === 'site' ? S.find((q) => q.id === goal.id) : undefined; let to = own ?? S.find((q) => q.id === this.crash.suggest && q.open);
    if (!to) { let best = 1e9; for (const s of S) { if (!s.open) continue; const k = Math.hypot(s.pos.x - P.x, s.pos.z - P.z) + s.medal * 160 + (this.site?.id === s.id ? 9000 : BEEN[this.lately.indexOf(s.id)] ?? 0); if (k < best) { best = k; to = s; } } }
    const other = goal && goal.kind !== 'site' ? goal : null; this.crash.suggest = other ? undefined : to?.id; this.m.view.next = this.phase === 'cruise' ? (other ?? to)?.pos : undefined;
  }
  /** The last three sites, newest first: nobody wants to be sent back where they came from. */ private lately: string[] = []; private aimT = 0; private aim = v3(); private routeT = 0; private routeTo = ''; private navGoal: NavGoal | null = null;
  /** The way through the streets to the suggested site, for the map. Looked up again every second and a half, so it follows whatever you do. */
  private way(dt: number): void {
    const g = this.m.g, V = this.m.view, me = g.vehicles.player; if (V.next && (this.aimT -= dt) <= 0) { this.aimT = 0.2; if (inSight(g, me, V.next) || !V.route || !alongLine(V.route, me.pos, clamp(48 + me.speed * 0.9, 60, 90), this.aim)) Object.assign(this.aim, V.next); V.aim = this.aim; }
    const to = V.next, id = to ? `${Math.round(to.x)},${Math.round(to.z)}` : ''; if (id === this.routeTo && (this.routeT -= dt) > 0) return; this.routeT = 1.5; const nav = navOf(g.world as never); if (!to || !nav) { V.route = undefined; this.routeTo = id; return; } if (id !== this.routeTo || !this.navGoal) { this.navGoal = nav.goal(to, 6); this.routeTo = id; }
    const P = g.vehicles.player, f = P.speed > 6 ? P.vel : P.fwd, from = nav.snap(P.pos, headingOf(f.x, f.z), 90), way = from && nav.find(from, this.navGoal, {}, P.speed); if (!way) { V.route = undefined; return; } const out = nav.trace(way, []) as V3[]; V.route = out.length > 1 ? out : undefined;
  }
  private pick(s: CrashSite): void {
    const g = this.m.g, C = this.crash, b = saved(g.save.d, s.id); this.site = s; C.site = { id: s.id, name: s.name, blurb: s.blurb }; C.medals = s.medals; C.best = b?.best ?? 0; C.medal = 0; C.lines = []; C.labels = []; C.bill = 0; C.mult = 1; C.quiet = 0; C.over = false; C.tip = undefined; C.mark = null; C.plan = s.plan.map((p) => ({ text: p.text, done: false, bonus: p.bonus, now: false })); this.feed.load(s); this.director.veil.load(s.focus, s.id);
  }
  private enter(p: Phase): void { this.crash.phase = p; this.t = 0; if (p !== 'cruise') this.m.view.next = this.m.view.route = this.m.view.aim = undefined; this.aimT = 0; this.m.view.objective = p === 'cruise' ? 'Drive to an orange pillar' : ''; }
  /** Everything stands again, the car waits on its line, the queue is in place. */
  private stage(speed: number): void {
    const g = this.m.g, s = this.site!, P = g.vehicles.player; this.tow(); g.props.restore(); g.setpieces.restore(); this.director.veil.again(); (g.fx as { reset?(): void }).reset?.(); this.fuses.length = this.doomed.length = this.touched.length = this.smashed.length = this.fired.length = this.gone.length = 0; this.bill.clear();
    const y = s.launch.y ?? g.world.groundY(s.launch.x, s.launch.z); g.vehicles.place(P, { x: s.launch.x, y: y + 0.05, z: s.launch.z }, s.launch.heading, speed, true); P.boost = P.boostMax; let n = 0;
    for (const q of s.parked) {
      const def = drawable(g, q.def), d = g.vehicles.defs[def]; if (!d) continue; const step = d.half.z * 2 + (q.gap ?? 1.6);
      for (let i = 0; i < (q.count ?? 1) && n < RUN.parked; i++, n++) { const x = q.x + Math.sin(q.heading) * step * i, z = q.z + Math.cos(q.heading) * step * i, v = g.vehicles.spawn(def, 'traffic', { x, y: (q.y ?? g.world.groundY(x, z)) + 0.03, z }, q.heading, { speed: 0, ...paintFor(def, (a) => g.rng.pick(a)) }); this.parkedV.push({ v, id: v.id }); }
    }
    this.road.load(s); (g.setpieces as { aim?: V3 | null }).aim = { x: s.focus.x, y, z: s.focus.z };
  }
  /** Take our cars off the road. */
  private tow(): void { const V = this.m.g.vehicles; this.feed.clear(); for (const { v, id } of this.parkedV) if (V.byId(id) === v) V.despawn(v); this.parkedV.length = 0; (this.m.g.setpieces as { aim?: V3 | null }).aim = null; }

  private guide(): void {
    const g = this.m.g, s = this.site!; this.m.light?.set(s.hour ?? 0.5, s.weather ?? 'clear'); const known = (saved(g.save.d, s.id)?.best ?? 0) > 0; this.visit(s); this.enter('guide'); this.stage(0); g.traffic.setEnabled(false); g.traffic.setEnabled(true); this.marks.show(false); this.road.show(true);
    this.shots = known ? [{ ...s.shots[0], seconds: 1.3 }, { ...s.shots[s.shots.length - 1], seconds: 1.1 }] : s.shots; this.shotI = -1; this.guideT = 0; this.talkT = 0; this.boostWas = true; g.gfx.post.fade = 0.8; g.audio.play('task_start'); this.next();
  }
  /** Next picture of the guide, with its labels and its line. */
  private next(): void {
    const s = this.site!, C = this.crash; this.shotI++; C.labels = []; if (this.shotI >= this.shots.length) { this.launch(); return; } const h = this.shots[this.shotI], end = this.shotI === this.shots.length - 1; this.t = 0; this.talkT = 0; this.director.play(h);
    if (!end) { // what the middle of this move looks at
      const lt = h.lookTo ?? h.look, cx = (h.from.x + h.to.x) / 2, cy = (h.from.y + h.to.y) / 2, cz = (h.from.z + h.to.z) / 2, lx = (h.look.x + lt.x) / 2 - cx, ly = (h.look.y + lt.y) / 2 - cy, lz = (h.look.z + lt.z) / 2 - cz, L = Math.hypot(lx, ly, lz) || 1;
      const seen = s.targets.map((q) => { const y = q.at.y ?? this.m.g.world.groundY(q.at.x, q.at.z) + 2.5, dx = q.at.x - cx, dy = y - cy, dz = q.at.z - cz, d = Math.hypot(dx, dy, dz) || 1; return { q, y, d, a: Math.acos(clamp((dx * lx + dy * ly + dz * lz) / d / L, -1, 1)) }; }).filter((o) => o.a < 0.6 && o.d < 110 && this.sees(cx, cy, cz, o.q.at.x, o.y, o.q.at.z, o.d)).sort((a, b) => a.a * 40 + a.d * 0.2 - b.a * 40 - b.d * 0.2).slice(0, 3);
      C.labels = seen.map(({ q, y }) => ({ text: q.label, note: q.note, pos: { x: q.at.x, y, z: q.at.z }, kind: q.kind })); if (this.shotI === 0) this.say('', 9, h.seconds, s.blurb); else this.say('', 9, h.seconds + 0.2, line(seen[0]?.q.kind ?? 'pods'));
    } else this.say('', 9, h.seconds + 1, line('plan'));
    const k = Math.min(C.plan.length - 1, Math.floor((this.shotI / Math.max(1, this.shots.length - 1)) * C.plan.length)); C.plan.forEach((p, i) => { p.now = end || i === k; }); this.m.g.audio.play('whoosh_near', { vol: 0.5 });
  }
  /** No label for things behind a building. */
  private sees(x: number, y: number, z: number, tx: number, ty: number, tz: number, d: number): boolean { this.j.x = x; this.j.y = y; this.j.z = z; this.w.x = (tx - x) / d; this.w.y = (ty - y) / d; this.w.z = (tz - z) / d; const h = this.m.g.physics.ray(this.j, this.w, d, Layer.WORLD); return !h || h.dist > d - 5; }
  /** Rolling. This is also the instant retry: nothing here loads or waits. */
  private launch(): void {
    const g = this.m.g, s = this.site!, C = this.crash, P = g.vehicles.player; this.abandon(); this.arrived(); this.pick(s); this.m.light?.set(s.hour ?? 0.5, s.weather ?? 'clear'); this.enter('launch'); this.director.off(); g.traffic.setEnabled(false); this.stage(s.launch.speed); this.feed.begin(s); this.marks.show(false); this.road.show(true);
    this.hit = this.missed = this.lastBang = false; this.since = this.silence = this.seconds = this.airborne = this.idle = 0; this.show.reset(); this.slowLeft = RUN.slow; this.boomScale = 1; this.boostWas = true; this.talkT = 0; Object.assign(this.log, { hitAt: 0, encores: 0, steps: 0, maxSpeed: 0, direct: 0 }); this.handled.clear(); this.ownPiece.clear(); this.paid.clear(); this.bumped.clear(); this.led = 0; this.nearest = 1e9; this.fresh.clear(); this.byHand.length = 0; this.sweep.reset(); this.cones = 0; this.boomAt = -9; this.slow.t = this.still = this.hopT = this.wedged = this.vaultT = this.lastWreck = this.wetT = this.spat = this.underT = 0;
    const D = C.detonator; D.have = 0; D.need = need(0); D.ready = false; D.blasts = 0; C.plan.forEach((p, i) => (p.now = i === 0)); g.camera.mode = 'chase'; g.camera.cut(); g.gfx.post.fade = 0.7; g.audio.play('go'); this.say('launch', 5, 2.4); P.rig.brakeLight = false;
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
    this.abandon(); const g = this.m.g, s = this.site!, P = g.vehicles.player, r = this.wayOut(); this.director.off(); this.tow(); this.road.show(false); g.vehicles.place(P, r.pos, r.heading, 16, true); P.boost = P.boostMax * 0.6; g.traffic.setEnabled(false); g.traffic.setEnabled(true); g.camera.mode = 'chase'; g.camera.cut(); g.gfx.post.fade = 0.7;
    const C = this.crash; this.armed = false; this.lately = [s.id, ...this.lately.filter((x) => x !== s.id)].slice(0, 3); C.suggest = undefined; C.site = undefined; C.labels = []; C.plan = []; C.lines = []; C.bill = 0; C.caption = ''; this.talkT = 0; this.enter('cruise'); this.refresh(); this.say('cruise', 0, 3.5);
  }
  /** At a ring. Nothing starts by itself: the player drives on as they like, and START (or the lights) works until a few seconds after the ring. */
  private offer(dt: number): void {
    const I = this.m.g.input, P = this.m.g.vehicles.player; this.offerT = this.marks.inside(RING)?.id === this.site!.id ? RUN.offer : this.offerT - dt; if (I.pressed('confirm') || I.pressed('flash') || (I.device === 'gamepad' && I.pressed('bank'))) this.want = 'guide'; /* on a pad START is printed with Y */ else if (I.pressed('back') || this.offerT <= 0 || P.wrecked) this.leaveRing();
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
    const g = this.m.g, o = this.spot_, s = this.site; if (s && this.phase !== 'cruise') { o.pos.x = s.launch.x; o.pos.z = s.launch.z; o.pos.y = s.launch.y ?? g.world.groundY(s.launch.x, s.launch.z); o.heading = s.launch.heading; o.speed = s.launch.speed; return o; }
    const P = g.vehicles.player, r = g.world.resetPoint(P.pos, headingOf(P.fwd.x, P.fwd.z)); Object.assign(o.pos, r.pos); o.heading = r.heading; o.speed = 20; return o;
  }
  /** The site of a run that was cut off (restart, menu). */ private broken = '';
  clear(): void { this.abandon(); if (!this.m.g.playing) this.broken = ''; else if (this.site) this.broken = this.phase !== 'cruise' && this.phase !== 'arrive' ? this.site.id : ''; /* only a RESTART comes back to it, never QUIT and a new choice */ this.tow(); this.director.off(); (this.m.g.fx as { clear?: number }).clear = 0; this.marks.show(false); this.road.show(false); this.m.view.crash = null; this.m.view.route = this.m.view.aim = undefined; this.routeTo = ''; this.lately.length = 0; this.navGoal = null; this.crash.suggest = undefined; this.crash.phase = 'cruise'; this.site = null; this.want = '';
    const g = this.m.g, P = g.vehicles.player; if (g.playing) return; g.traffic.setEnabled(true); if (P.wrecked) { const r = g.world.resetPoint(P.pos); g.vehicles.place(P, r.pos, r.heading, 0, true); } // back to the menu: nobody wants to see a burning car there
  }
  result(r: RunResult): void { r.score = this.bill.total; r.stars = this.crash.medal; }

  // ================================================================ every step
  /** Boost was pressed just now (it is polled once per drawn frame). */
  private boostEdge(): boolean { const g = this.m.g, d = g.input.drive; let edge = false; if (g.time.frame !== this.boostFrame || g.input.override) { this.boostFrame = g.time.frame; edge = d.boost && !this.boostWas; this.boostWas = d.boost; } return edge; }
  private skip(): boolean { const g = this.m.g, b = this.boostEdge(); return b || SKIP.some((a) => g.input.pressed(a)); }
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
    const g = this.m.g, P = g.vehicles.player; if ((this.lookT -= dt) <= 0) { this.lookT = 0.4; this.refresh(); } this.way(dt); const s = this.marks.inside(RING); if (!s) { if (!this.armed && !this.marks.inside(RING * 4)) this.armed = true; return; } if (!this.armed || P.wrecked) return;
    this.pick(s); this.enter('arrive'); this.talkT = 0; this.say(saved(g.save.d, s.id)?.best ? 'again' : 'arrive', 5, 3); g.audio.play('task_start'); g.haptics.pulse(0.4, 30); this.offerT = RUN.offer; this.visit(s);
  }
  /** Once at the ring, always on the list. */
  private visit(s: CrashSite): void { const d = this.m.g.save.d.events, k = EVENT + s.id; if (!d[k]) { d[k] = { stars: 0, best: 0 }; this.m.g.save.touch(); } }

  private approach(dt: number): void {
    if (this.t < 0.2) this.hit = false; const g = this.m.g, P = g.vehicles.player, s = this.site!, I = g.input; this.log.maxSpeed = Math.max(this.log.maxSpeed, P.speed); if (I.pressed('reset')) { this.want = 'again'; return; } if (I.pressed('back')) { this.want = 'on'; return; }
    this.collect(P); this.airborne = P.grounded === 0 ? this.airborne + dt : 0; this.steps(); this.settle(); this.burn(dt); this.write(); if (P.wrecked || I.pressed('detonate') || I.pressed('mayhem')) this.hit = true; this.boostEdge(); if (this.hit) { this.impact(P); return; }
    // through the middle of it without a real hit (or only scraping along a shop): a tyre goes, and the crash happens anyway
    const fd = Math.hypot(P.pos.x - s.focus.x, P.pos.z - s.focus.z); this.nearest = Math.min(this.nearest, fd); if (this.nearest < s.radius * 0.85 && (fd > Math.max(this.nearest + 9, s.radius * 0.9) || P.speed < 7) && this.airborne < 0.1) { g.audio.play('tyre_pop', { pos: P.pos }); this.impact(P); this.say('burst', 7, 3); return; }
    // too careful, or somewhere else entirely
    const run = Math.hypot(s.launch.x - s.focus.x, s.launch.z - s.focus.z), gone = Math.hypot(P.pos.x - s.launch.x, P.pos.z - s.launch.z); this.idle = P.speed < 4 && this.t > 1.5 ? this.idle + dt : 0; this.feed.hold = P.speed < 9 && this.t > 1;
    if (this.t > RUN.launch || this.idle > 1.6 || P.pos.y < g.world.groundY(P.pos.x, P.pos.z) - 9 || gone > run + s.radius + 55) { this.missed = true; this.say(this.nearest > run * 0.5 ? 'late' : 'missed', 9, 6); this.toBill(); }
  }
  /** The first big hit: the car is a write-off and becomes the ball. */
  private impact(P: Vehicle): void {
    const g = this.m.g, pre = Math.hypot(P.preVel.x, P.preVel.z), dx = pre > 1 ? P.preVel.x / pre : P.fwd.x, dz = pre > 1 ? P.preVel.z / pre : P.fwd.z; this.enter('crash'); this.since = 0; this.led = 1.3; this.silence = 0; this.log.hitAt = this.seconds; if (!P.wrecked) g.vehicles.wreck(P, 1, 'pileup', 2.4);
    // the speed goes into lift, spin and noise: what is left carries the wreck into the middle of the site, not through it
    const F = this.site!.focus, H = this.heart, off = Math.hypot(P.pos.x - F.x, P.pos.z - F.z) > this.site!.radius + 40; H.x = off ? P.pos.x + dx * 12 : F.x; H.z = off ? P.pos.z + dz * 12 : F.z; this.director.follow(H); const ahead = clamp((H.x - P.pos.x) * dx + (H.z - P.pos.z) * dz, 0, 70), most = HOLD.most + ahead * HOLD.perMetre, keep = clamp(pre * 0.42, HOLD.least, most);
    P.body.linvel(this.j); const have = this.j.x * dx + this.j.z * dz; if (have < keep) { this.j.x += dx * (keep - have); this.j.z += dz * (keep - have); } const hs = Math.hypot(this.j.x, this.j.z), lost = Math.max(0, hs - most); if (lost > 0) { this.j.x *= most / hs; this.j.z *= most / hs; } this.j.y = clamp(this.j.y, 5.4, 8.5) + Math.min(1.8, lost * 0.05); P.body.setLinvel(this.j, true); const spin = 5 + Math.min(3, lost * 0.09); P.body.setAngvel({ x: dz * spin, y: g.rng.range(-3, 3), z: -dx * spin }, true);
    this.feed.hold = false; this.feed.unleash(); g.fx.slowmo(0.24, 0.95, 0.5); g.fx.impactFrame(1); g.haptics.pulse(1, 130); g.camera.addShake(0.8); this.road.show(false); this.say('impact', 6, 3); const D = this.crash.detonator; if (has(P, 'donotsmoke')) D.have = D.need; if (D.have >= D.need) this.ready();
  }

  // ---------------------------------------------------------------- the crash
  /** Read the stick, then take it out of the car's own hands: the wreck is steered here, relative to the picture. */
  private stickOf(): void { const d = this.m.g.input.drive, I = this.m.g.vehicles.player.input, S = this.stick; S.steer = Math.abs(d.steer) < 0.08 ? 0 : clamp(d.steer, -1, 1); S.throttle = d.throttle; S.brake = d.brake; S.slow = d.drift; I.steer = I.throttle = I.brake = 0; I.boost = I.drift = false; }
  private chaos(dt: number): void {
    const g = this.m.g, P = g.vehicles.player, I = g.input, D = this.crash.detonator; this.since += dt; this.led -= dt; if (this.slow.t > 0 && (this.slow.t -= dt) <= 0) g.fx.slowmo(this.slow.scale, this.slow.secs, this.slow.ease); P.wreckTime = Math.min(P.wreckTime, 1); if (this.t > 0.25 && (ENDS.some((a) => I.pressed(a)) || (I.device === 'touch' && I.pressed('reset')))) { this.toBill(); return; } if (I.pressed('reset')) { g.ui.hint(`${I.device === 'gamepad' ? 'Y' : 'ENTER'} ENDS THE CRASH`); this.hintT = 2; } if (I.pressed('back')) { this.want = 'on'; return; }
    this.collect(P); this.airborne = P.grounded === 0 ? this.airborne + dt : 0; this.steer(P, dt); this.bail(P, dt); this.feed.hungry = this.since - this.lastWreck > 0.8 || this.show.act > 0; this.burn(dt); this.steps(); this.settle(); if (this.show.curtain) { if (this.skip() && this.since > this.calm) { this.toBill(); return; } } else if ((this.boostEdge() || I.pressed('detonate') || I.pressed('mayhem')) && this.since > 0.25) { if (D.ready) this.blast(P); else if (this.t > 0.6) g.audio.play('ui_error', { vol: 0.5 }); }
    if (this.stick.slow && this.slowLeft > 0 && P.speed > 2) { this.slowLeft -= dt * 2; g.fx.slowmo(0.34, 0.12, 0.25); }
    // cars keep coming until the big one has gone up; then it only has to become quiet
    const S = this.show, roll = this.director.overdue(); if (roll) this.down(roll.id, { ...roll.at }); S.step(dt, this.since); if (S.act === 2) this.feed.on = false; this.silence += dt; const rests = S.heat < 0.35 && this.silence > 0.6; this.write(); this.crash.over = S.curtain > 0 ? this.since > this.calm : !D.ready && ( this.since > 3 && rests && S.act !== 1); this.crash.finish = S.real > RUN.finish && !S.curtain; this.crash.last = S.curtain > 0;
    // the wreck itself always goes last, louder when the detonator was loaded
    if (S.curtain) return; const late = S.real > RUN.longest, done = (S.spent || this.lastBang) && !this.fuses.length && this.silence > RUN.quiet; if ((!late && !done) || (this.director.falling && S.real < RUN.latest + RUN.grace)) return;
    if (!this.lastBang) { this.lastBang = true; this.lastAt = S.real; this.boomScale = D.ready ? 1 : 0.75; this.say('last', 8, 2.6); this.blast(P); this.silence = -0.3; } else if (this.silence > 0.5 || S.real > this.lastAt + RUN.fade || S.real > RUN.latest) this.close();
  }
  /** Nothing more to come: one wide look at all of it, then the bill. */
  private calm = 0; private lastAt = 0;
  private close(): void { this.calm = this.since + 0.3; /* somebody hammering BOOM does not mean the last look */ this.feed.on = false; this.middle(); this.show.close(SHOW.curtain, this.centre); this.director.wide(this.centre); this.say('close', 9, 2.4); }
  /** The middle of all wrecks on this site. */
  private middle(): void {
    const g = this.m.g, s = this.site!, P = g.vehicles.player; let x = 0, z = 0, n = 0; for (const v of g.vehicles.list) if (v.wrecked && Math.hypot(v.pos.x - s.focus.x, v.pos.z - s.focus.z) < s.radius + 12) { x += v.pos.x; z += v.pos.z; n++; } this.centre.x = n ? x / n : P.pos.x; this.centre.z = n ? z / n : P.pos.z; this.centre.y = s.focus.y ?? g.world.groundY(this.centre.x, this.centre.z);
  }
  /** Aftertouch: the stick pushes the wreck across the picture, strongly. A little help bends the way towards whatever you are nearly going to hit. */
  private steer(P: Vehicle, dt: number): void {
    this.leash(P, dt); if (this.show.curtain) return; /* the last look: the interface has taken the stick off the screen */ const S = this.stick, yaw = this.director.hand, fx = -Math.sin(yaw), fz = -Math.cos(yaw), f = S.brake > 0.1 ? -S.brake : 0.3 * S.throttle, b = P.body, act = S.steer !== 0 || S.brake > 0.1; b.linvel(this.j); this.vaultT -= dt; if (this.j.y > 13 && this.vaultT <= 0) { this.j.y = 13; b.setLinvel(this.j, true); } let vx = this.j.x, vz = this.j.z; const hs = Math.hypot(vx, vz);
    // wedged under a bus: lean on the stick and it hops free
    if (act) this.led = Math.max(this.led, HAND.led); this.hopT -= dt; this.wedged = act && hs < 2.5 ? this.wedged + dt : 0; if (this.wedged > HAND.wait && this.hopT <= 0 && this.since > 1) { const x = fx * f - fz * S.steer, z = fz * f + fx * S.steer; this.hop(P, x, z, HAND.leap, HAND.hop); return; }
    // nobody touches the stick and it just lies there while cars still come: something in the engine goes off
    this.still = hs < 1.6 ? this.still + dt : 0; const out = Math.hypot(P.pos.x - this.heart.x, P.pos.z - this.heart.z) - this.site!.radius - 14; // lying outside: longer jumps, back to the others
    if (this.still > (out > 0 ? 0.7 : HAND.nap) && this.hopT <= 0 && this.since > 1.5 && (this.feed.on || this.show.guest || (out > 0 && this.silence < 1.5))) { const to = this.comer() ?? this.heart; this.hop(P, to.x - P.pos.x, to.z - P.pos.z, out > 0 ? clamp(8 + out * 0.4, 8, 20) : HAND.nudge, out > 0 ? 8.5 : HAND.jolt); return; }
    if (act || hs > 6) {
      let ax = 0, az = 0; if (act) { ax = fx * f - fz * S.steer; az = fz * f + fx * S.steer; const l = Math.hypot(ax, az); if (l > 1) { ax /= l; az /= l; } ax *= HAND.push; az *= HAND.push; const cap = P.grounded ? HAND.crawl : HAND.crawl + 5, along = hs > 0.1 ? (ax * vx + az * vz) / hs : 0; if (hs > cap && along > 0) { ax -= (vx / hs) * along; az -= (vz / hs) * along; } }
      if (hs > 6) { const e = this.nearly(P, vx / hs, vz / hs, hs, S.steer), a = clamp(e * 46, -HAND.help, HAND.help); ax += (-vz / hs) * a; az += (vx / hs) * a; }
      vx += ax * dt; vz += az * dt; const n = Math.hypot(vx, vz); if (n > 36 && n > hs) { vx *= hs / n; vz *= hs / n; } this.j.x = vx; this.j.z = vz; b.setLinvel(this.j, true);
    }
    if (Math.abs(S.steer) > 0.1) { b.angvel(this.w); this.w.y -= S.steer * 2.4 * dt; this.w.x += fx * S.steer * 4.5 * dt; this.w.z += fz * S.steer * 4.5 * dt; b.setAngvel(this.w, true); }
  }
  private still = 0; private sweep = new Sweep(); private cones = 0; private hintT = 0; /** The middle of this crash: the site's, or the place of a first hit far away from it. */ private heart = v3();
  /** Out of the mess is the one way the wreck may not go fast: a brake that grows with the distance, only against moving further away. */
  private leash(P: Vehicle, dt: number): void { const x = P.pos.x - this.heart.x, z = P.pos.z - this.heart.z, r = Math.hypot(x, z), over = r - HOLD.leash * this.site!.radius; if (over <= 0) return; const b = P.body; b.linvel(this.j); const out = (this.j.x * x + this.j.z * z) / r; if (out <= 0) return; const q = Math.min(out, (HOLD.brake + over * HOLD.perOver) * dt); this.j.x -= (x / r) * q; this.j.z -= (z / r) * q; b.setLinvel(this.j, true); }
  /** Where a blast throws the wreck when nobody steers: to the best bunch of cars that still stand, else back to the middle. */
  private ripe(P: Vehicle): V3 {
    const L = this.m.g.vehicles.list, H = this.heart, w = this.w; let top = 0; w.x = H.x; w.y = 0; w.z = H.z; for (const v of L) { if (v.kind !== 'traffic' || v.wrecked) continue; const x = v.pos.x + v.vel.x * 1.2, z = v.pos.z + v.vel.z * 1.2, d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d < BOOM.reach || d > 48 || Math.hypot(x - H.x, z - H.z) > 34) continue; let k = -d * 0.02; for (const o of L) if (o.kind === 'traffic' && !o.wrecked && Math.hypot(o.pos.x + o.vel.x * 1.2 - x, o.pos.z + o.vel.z * 1.2 - z) < 11) k += o.heavy ? 2 : 1; if (k > top) { top = k; w.x = x; w.z = z; } } return w;
  }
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
    const W = (g.world as unknown as { horizon?: { waterAt(x: number, z: number): number | null } }).horizon, sea = W && P.pos.y < 40 ? W.waterAt(P.pos.x, P.pos.z) : null, fy = F.y ?? g.world.groundY(F.x, F.z), top = g.world.groundY(P.pos.x, P.pos.z), hole = P.pos.y < Math.min(fy, top) - 12; this.underT = P.pos.y < top - 1.9 ? this.underT + dt : 0; const below = this.underT > 1.3; // lost below a pier or a deck: up through the planks
    if (!hole && !below && (sea === null || P.pos.y > sea + 0.1)) { this.wetT = Math.max(0, this.wetT - dt); return; } if ((this.wetT += dt) < 0.55 && !hole && !below) return; this.underT = 0; this.wetT = -1; this.spat = 1.6; this.shore = fy;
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
  private ready(): void { const g = this.m.g, D = this.crash.detonator; if (D.ready) return; D.ready = true; D.have = D.need; g.audio.play('mayhem_ready'); g.haptics.pulse(0.7, 40); g.ui.callout('DETONATOR', 'Press BOOM', 'hot'); this.say('ready', 3, 2.4); }
  private blast(P: Vehicle): void {
    const g = this.m.g, D = this.crash.detonator, S = this.stick, k = this.boomScale * (has(P, 'donotsmoke') ? TANK.scale : 1), at = { x: P.pos.x, y: P.pos.y + 0.3, z: P.pos.z }; this.boomAt = this.since; this.led = this.lastBang ? 0 : 2.6; D.blasts++; D.ready = false; D.have = 0; D.need = need(D.blasts); this.bill.blasts++; this.boomScale = 1; this.touch('detonate', at);
    g.physics.explode(at, BOOM.radius * k, BOOM.power * k, 1); g.props.smashInRadius(at, BOOM.props * k, 18, 1); this.bringDown(at, BOOM.pieces * k); for (const v of g.vehicles.list) if (v.kind === 'traffic' && !v.wrecked && this.lift(v, at, k)) this.doomed.push(v);
    // everybody else flies outwards; the wreck pops up and goes where the stick points, or into the next bunch of cars
    const yaw = this.director.hand, fx = -Math.sin(yaw), fz = -Math.cos(yaw), st = S.steer, held = Math.abs(st) > 0.1 || S.brake > 0.1; let x: number, z: number, go: number = BOOM.throw; if (held) { const f = S.brake > 0.1 ? -S.brake : 1 - 0.8 * Math.abs(st); x = fx * f - fz * st; z = fz * f + fx * st; } else { const to = this.ripe(P); x = to.x - P.pos.x; z = to.z - P.pos.z; go = clamp(Math.hypot(x, z) / 2.1, 3, BOOM.throw); } const l = Math.hypot(x, z) || 1; x /= l; z /= l; P.body.setLinvel({ x: x * go, y: BOOM.hop, z: z * go }, true); P.body.setAngvel({ x: z * 6, y: g.rng.range(-3, 3), z: -x * 6 }, true); P.wreckTime = 0;
    g.fx.burst('shockwave', at, { power: 1.7 }); this.later(0.3, this.lastBang ? 0.42 : 0.3, this.lastBang ? 0.4 : 0.7, 0.5); g.fx.impactFrame(0.7); g.gfx?.light?.(at, 0xffa040, 9, 40, 0.5); g.haptics.pulse(1, 160); g.audio.play('explosion_big', { pos: at }); if (this.lastBang) this.director.finale(); else this.director.recoil();
    this.show.more(RUN.perBlast); this.slowLeft = Math.min(RUN.slow, this.slowLeft + 1.5); this.silence = 0; if (!this.lastBang) { this.raise(BILL.boomMult); g.ui.callout('KABOOM', `Bill x${this.bill.mult}. Next one needs ${D.need} wrecks`, 'hot'); this.say('blast', 4, 2.6); }
  }
  /** Within reach of a blast? Then up it goes, also outside the fireball. */
  private lift(v: Vehicle, at: V3, k: number): boolean { const dx = v.pos.x - at.x, dz = v.pos.z - at.z, d = Math.hypot(dx, dz) || 1, R = BOOM.reach * k; if (d > R) return false; if (d > BOOM.radius * k * 0.6) { const m = v.body.mass(), f = (1.15 - d / R) * 9 * m; this.v.x = (dx / d) * f; this.v.y = f; this.v.z = (dz / d) * f; v.body.applyImpulse(this.v, true); } return true; }
  /** Slow motion a moment after a bang: the fireball goes by at full speed, and then you see everything fly. */
  private later(wait: number, scale: number, secs: number, ease: number): void { const s = this.slow; if (s.t > 0 && s.t < wait) return; s.t = wait; s.scale = scale; s.secs = secs; s.ease = ease; }
  private slow = { t: 0, scale: 1, secs: 0, ease: 0 };
  /** Set pieces near a blast let go, and they fall towards the chaos. The one from the plan does so from furthest away, one that belongs to another site only when it is right beside the blast. */
  private bringDown(at: V3, r: number): void { const g = this.m.g, s = this.site!; for (const q of [...g.setpieces.list]) if (!q.fired && Math.hypot(q.pos.x - at.x, q.pos.z - at.z) < r * (s.plan.some((p) => p.ref === q.id) ? 1 : s.targets.some((t) => t.ref === q.id) ? BOOM.offPlan : BOOM.offSite)) g.setpieces.fire(q.id, 1, { x: s.focus.x, y: at.y, z: s.focus.z }); }
  /** Tankers take a moment, then go up. */
  private burn(dt: number): void {
    const g = this.m.g; for (let i = this.fuses.length - 1; i >= 0; i--) {
      const f = this.fuses[i], v = f.v; if ((f.t -= dt) > 0) continue; this.fuses.splice(i, 1); if (g.vehicles.byId(f.id) !== v) continue; const at = { x: v.pos.x, y: v.pos.y + 1, z: v.pos.z };
      g.physics.explode(at, BOOM.tanker, BOOM.tankerPower, 1); g.props.smashInRadius(at, 13, 18, 1); this.director.recoil(false); if (this.show.act) this.later(0.2, 0.36, 0.5, 0.5); g.fx.impactFrame(0.6); g.ui.callout('TANKER', `Bill x${this.bill.mult}`, 'hot'); this.bringDown(at, BOOM.tankerPieces);
    }
  }
  /** Cars that were hit hard in the last step are written off now, outside the physics callbacks; the plan hears what was touched. */
  private settle(): void {
    const g = this.m.g, P = g.vehicles.player.pos; for (const v of this.doomed) if (!v.wrecked && g.vehicles.byId(v.id) === v) g.vehicles.wreck(v, 1, 'pileup', 1); this.doomed.length = 0; for (const v of this.byHand) this.bullseye(v); this.byHand.length = 0; this.fresh.clear();
    for (const t of this.touched) this.touch('hit', t.at, t.def); for (const s of this.smashed) this.touch('hit', P, s); for (const f of this.fired) { this.touch('setpiece', P, f); const q = g.setpieces.list.find((x) => x.id === f); if (q) this.gone.push({ def: f, at: q.pos, r: 16 }); } this.causes(); this.touched.length = this.smashed.length = this.fired.length = 0;
  }

  // ---------------------------------------------------------------- the plan
  private gone: { def: string; at: V3; r: number }[] = [];
  /** Things that went up by themselves or by somebody else. The player set it all off, so a step whose target is gone counts as done: nobody can still "steer into the tanker" when there is none. */
  private causes(): void {
    const s = this.site, C = this.crash; if (this.gone.length && s && this.phase === 'crash') for (let i = 0; i < s.plan.length; i++) {
      const p = s.plan[i]; if (C.plan[i].done || p.kind === 'jump' || p.kind === 'setpiece') continue; const hit = this.gone.some((q) => (p.kind === 'hit' ? (p.ref ? q.def === p.ref && Math.hypot(q.at.x - s.focus.x, q.at.z - s.focus.z) < s.radius + 30 : !!p.at && q.r === 0 && !!this.m.g.vehicles.defs[q.def] && Math.hypot(q.at.x - p.at.x, q.at.z - p.at.z) < (p.radius ?? 9)) : !!p.at && q.r > 7 && Math.hypot(q.at.x - p.at.x, q.at.z - p.at.z) < (p.radius ?? (p.kind === 'detonate' ? 20 : 9)) * 0.8 + (q.r === 16 ? 12 : 0)));
      if (hit) this.done(i);
    } this.gone.length = 0;
  }
  private steps(): void { const P = this.m.g.vehicles.player; if (this.airborne > 0.6) this.touch('jump', P.pos); if (this.phase === 'crash') this.touch('steer', P.pos); }
  private touch(kind: CrashSite['plan'][number]['kind'], at: V3, ref?: string): void {
    const s = this.site; if (!s) return; const C = this.crash;
    for (let i = 0; i < s.plan.length; i++) {
      const p = s.plan[i], v = C.plan[i]; if (v.done || p.kind !== kind || (p.ref && p.ref !== ref) || (kind === 'hit' && !p.ref && !p.at)) continue; if (p.at && !(kind === 'hit' && p.ref) && Math.hypot(p.at.x - at.x, p.at.z - at.z) > (p.radius ?? (kind === 'detonate' ? 20 : 9))) continue;
      this.done(i);
    }
  }
  private done(i: number): void {
    const C = this.crash, p = this.site!.plan[i], v = C.plan[i]; {
      v.done = true; this.log.steps++; this.bill.plan(p.bonus); this.show.more(RUN.perStep); const all = C.plan.every((q) => q.done); this.m.g.audio.play('task_win'); this.raise(all ? 2 : 1); this.m.g.ui.callout(all ? 'ALL TO PLAN' : `STEP ${i + 1} DONE`, all ? `Bill x${this.bill.mult}, silver is safe` : `Bill x${this.bill.mult}, +${money(p.bonus)}`, 'good'); this.say('step', 4, 2.4);
    }
    let now = true; for (const v of C.plan) { v.now = now && !v.done; if (!v.done) now = false; }
  }
  private collect(P: Vehicle): void { for (const q of this.road.picks) { if (q.gone || Math.hypot(q.x - P.pos.x, q.z - P.pos.z) > 2.7 || Math.abs(q.y - P.pos.y - 0.7) > 2.8) continue; q.gone = true; if (q.dropped) (P as { did?: { treat: number } }).did!.treat++; this.take(q); } }
  private take(q: Pickup): void {
    const g = this.m.g, D = this.crash.detonator, up = g.ui; g.audio.play('powerup_get'); g.haptics.pulse(0.4, 25);
    if (q.kind === 'cash') up.callout('+' + money(this.bill.cash()), 'Finders keepers', 'good'); else if (q.kind === 'x2' || q.kind === 'x3') { this.raise(q.kind === 'x2' ? 1 : 2); up.callout(`BILL x${this.bill.mult}`, 'Everything costs more now', 'good'); }
    else if (q.kind === 'boom') { this.boomScale = 1.3; D.have = D.need; if (this.phase === 'crash') this.ready(); up.callout('EXTRA DYNAMITE', 'Detonator armed', 'hot'); } else { this.feed.density *= 1.7; this.show.more(1); up.callout('HEAVY TRAFFIC', 'Somebody closed the other road', 'hot'); this.say('wave', 4); }
  }

  /** Numbers for the interface, and the moments they reach something. */
  private write(): void {
    const C = this.crash, s = this.site!, g = this.m.g, b = this.bill.total; C.bill = b; C.mult = this.bill.mult; C.quiet = 0; this.m.view.objective = money(b);
    while (C.medal < 3 && b >= s.medals[C.medal as 0 | 1 | 2]) { const n = (C.medal + 1) as 1 | 2 | 3; C.medal = n; g.audio.play('ui_star'); g.ui.callout(['BRONZE', 'SILVER', 'GOLD'][n - 1], n < 3 ? `Next: ${big(s.medals[n as 1 | 2])}` : 'Nothing left to win. Carry on', 'good'); }
  }

  // ================================================================ the till
  /** Everything went to plan: that is worth silver, whatever the bill says. The rest is rounded up, in writing. */
  private roundUp(): void { const C = this.crash, silver = this.site!.medals[1]; if (C.plan.length && C.plan.every((p) => p.done) && this.bill.total < silver) { this.bill.round = silver - this.bill.total; C.medal = Math.max(C.medal, 2) as 2 | 3; } }
  private toBill(): void {
    const g = this.m.g, C = this.crash; this.feed.on = false; C.over = C.finish = C.last = false; this.roundUp(); this.write(); this.enter('bill'); C.lines = []; this.lines = this.bill.lines(); this.idle = 0; C.quiet = 0; for (const p of C.plan) p.now = false; 
    if (!this.show.curtain) this.middle(); this.director.orbit(this.centre); this.road.show(false); g.fx.slowmo(0.4, 0.8, 0.5); if (!this.missed) this.say('bill', 9, 2.6); this.book();
  }
  /** Saved the moment the dust settles: nobody loses a gold medal by pressing RETRY early. */
  private book(share = 1): void {
    const g = this.m.g, s = this.site!, medal = this.crash.medal, b = this.bill.total, d = g.save.d, T = this.m.tally, shut = allSites().filter((q) => !isOpen(d, q.level)), pay = 25 + 35 * medal + Math.min(120, this.bill.wrecks * 3) + 15 * this.log.steps, fame = Math.round(60 + 160 * medal + Math.min(500, Math.sqrt(b) / 12));
    const r: RunResult = { mode: 'pileup', title: s.name, place: 0, score: b, bestChain: 0, wrecks: this.bill.wrecks, smashes: this.bill.props, scrap: b > 0 ? Math.round(pay * share) : 5, notoriety: b > 0 ? Math.round(fame * share) : 10, stars: medal, records: [], unlocked: [], headline: '' }; applyRun(g.save, r, { eventId: EVENT + s.id, seconds: this.seconds }); T.wrecks = T.smashes = 0;
    if (!d.owned.includes('switchblade') && SITE_LIST.every((q) => medalOf(d, q[0]) === 3)) { d.owned.push('switchblade'); r.unlocked.push('NEW CAR: SWITCHBLADE'); g.save.touch(); } for (const q of shut) if (isOpen(d, q.level)) r.unlocked.push(`NEW CRASH SITE: ${q.name.toUpperCase()}`); g.events.emit('crashBill', { site: s.id, medal, bill: b }); (g as { tasks?: { garage?: { report(l: string[]): void } } }).tasks?.garage?.report(r.unlocked); this.earned = r; this.refresh();
  }
  private till(realDt: number): void {
    const g = this.m.g, C = this.crash, N = this.lines.length; this.idle += realDt; const n = Math.min(N, Math.max(0, Math.floor((this.idle - 0.7) / 0.42) + 1)); while (C.lines.length < n) { C.lines.push(this.lines[C.lines.length]); g.audio.play('score_tick', { rate: 0.8 + C.lines.length * 0.05 }); }
    if (C.lines.length < N || this.idle < 1.2 + N * 0.42) return; this.enter('done'); C.tip = nextTime(g, this.site!, this.bill, C.plan.map((p) => p.done), this.road.picks, this.missed); C.best = Math.max(C.best, C.bill); g.audio.play(C.medal ? 'finish_win' : 'finish_lose', { vol: 0.8 }); if (C.medal) g.audio.play('applause', { vol: 0.5 }); if (!this.missed) this.say(C.medal === 3 ? 'gold' : C.medal === 2 ? 'silver' : C.medal === 1 ? 'bronze' : 'none', 10, 6); for (const u of this.earned?.unlocked ?? []) if (!/^NEW CAR/.test(u)) /* the interface announces those itself */ g.events.emit('toast', { text: u, sub: 'Overkill & Sons', tone: 'good' });
  }

  // ================================================================ every frame
  frame(realDt: number, alpha = 1, dt = realDt): void {
    const g = this.m.g, C = this.crash, w = this.want; this.want = ''; if (w === 'again' && this.site) this.launch(); else if (w === 'on' && this.site) { if (this.visitor && this.home.roamWaiting && this.home.driveOn) { this.home.driveOn(); return; } this.driveOn(); } else if (w === 'guide' && this.site) this.guide(); this.talkT -= realDt; if (this.talkT <= 0 && C.caption && this.phase !== 'done') C.caption = '';
    if (this.phase !== 'cruise') this.director.veil.work(this.phase === 'guide' || this.phase === 'arrive' ? 4 : 2);
    this.marks.update(realDt, this.phase === 'cruise' || this.phase === 'arrive'); this.road.update(realDt); if (this.phase === 'guide' && (this.guideT += realDt) >= this.shots[this.shotI].seconds) { this.guideT = 0; this.next(); } if (this.phase === 'bill') this.till(realDt);
    this.point(); if (this.phase === 'crash') { this.show.frame(realDt); this.director.interest = this.comer(); this.director.aim = this.crash.mark?.pos ?? null; if (this.show.curtain && (this.show.curtain -= realDt) <= 0 && !this.show.encore()) this.toBill(); } (g.fx as { clear?: number }).clear = this.phase === 'crash' && !this.lastBang && !this.show.curtain ? 1.1 : 0; /* you see what you steer; at the end the whole cloud stands */ this.director.update(realDt, dt, alpha, this.stick.steer !== 0 || this.stick.brake > 0.1);
  }
  /** The marker on whatever the current step of the plan is about. */
  private point(): void {
    const C = this.crash, s = this.site, i = s && !this.show.curtain && (this.phase === 'launch' || this.phase === 'crash') ? C.plan.findIndex((p) => !p.done) : -1; if (i < 0 || !s || (s.plan[i].kind === 'setpiece' && this.m.g.setpieces.list.some((q) => q.id === s.plan[i].ref && q.fired))) { C.mark = null; return; }
    const p = s.plan[i], K = this.aimed, last = C.plan.filter((q) => !q.done).length === 1; if (C.mark !== K || K.name !== plain(p.name)) { K.name = plain(p.name); K.price = `+${brief(p.bonus)} +x${last ? 2 : 1}`; C.mark = K; } stepPlace(this.m.g, s, p, this.m.g.vehicles.player.pos, K.pos);
  }
  private aimed = { name: '', price: '', pos: v3() };
  private far = v3();
  /** The next car that will arrive: the camera likes to know. Thrown far out: the middle of the chaos, so that forwards is always the way back to it. */
  private comer(): V3 | null {
    if (this.show.guest) return this.show.guest.v.pos; const P = this.m.g.vehicles.player, F = this.site!.focus; if (Math.hypot(P.pos.x - F.x, P.pos.z - F.z) > this.site!.radius + 14) { this.far.x = F.x; this.far.y = P.pos.y; this.far.z = F.z; return this.far; } let best = 70, who: V3 | null = null; for (const v of this.m.g.vehicles.list) { if (v.wrecked || v.kind !== 'traffic' || v.speed < 6) continue; const dx = P.pos.x - v.pos.x, dz = P.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d < best && dx * v.vel.x + dz * v.vel.z > 0) { best = d; who = v.pos; } } return who;
  }
}
