import type { Game } from './core/contracts';
import type { GameSystem, ModeId, Vehicle } from './core/types';
import { Events } from './core/events';
import { Rng } from './core/rng';
import { Input } from './core/input';
import { dry } from './core/pedals';
import { createHaptics } from './core/haptics';
import { tellHost } from './core/native';
import { createSave } from './core/save';
import { createSettings, nightLight } from './core/settings';
import { initRapier, Physics } from './physics/physics';
import { Assets } from './render/assets';
import { breath, soon } from './render/packs';
import { CameraRig } from './render/camera';
import { Gfx } from './render/gfx';
import { loadSurface } from './render/textures';
import { Hall } from './render/hall';
import { LAYERS } from './render/layers';
import { U } from './render/midnight';
import { Studs } from './render/studs';
import { createSky } from './render/sky';
import { skyReady } from './render/skydome';
import { createFx } from './fx/fx';
import { createAudio } from './audio/audio';
import { createVehicles } from './vehicle/vehicles';
import { arcLimit, type Car } from './vehicle/sim';
import { VehicleView } from './vehicle/view';
import { DEFS, HEAVY_IDS, TRAFFIC_IDS } from './vehicle/defs';
import { createWorldAsync } from './world/world';
import { createProps } from './world/props';
import { createSetPieces } from './world/setpieces';
import { createHarm } from './world/harm';
import { createHouses } from './world/houses';
import { createWeapons } from './weapons/weapons';
import { createTraffic } from './traffic/traffic';
import { createScore } from './score/score';
import { createUi } from './ui/ui';
import { createModes, type Modes } from './modes/modes';
import { createRespawn, type Respawn } from './modes/respawn';
import { Bot } from './debug/bot';
import { clamp, damp, lerp } from './core/math';
import type { LaneGraph } from './world/lanes';
import { createRivals } from './rivals/rivals';
import { createPowerups } from './powerups/powerups';
import { BombClock } from './powerups/bombclock';
import type { CrashMode } from './modes/crash/run';
import { createTasks } from './tasks/tasks';
import type { Gear } from './tasks/gear';
import { paintNumbers } from './tasks/economy';
import { Replay } from './replay/replay';
import carsUrl from '../public/assets/cars.bin?url';
import propsUrl from '../public/assets/props.bin?url';
import midsUrl from '../public/assets/cars_mid.bin?url';
/** Each district may add breakable things and set pieces. They must be known before a baked map refers to them. */
import.meta.glob(['./world/propdefs-*.ts', './world/setpieces/*.ts'], { eager: true });
/** The baked island (world.ts reads it). */
const cityUrl = Object.values(import.meta.glob<string>('../public/assets/map.bin', { query: '?url', import: 'default', eager: true }))[0];
/** Extra model packs, one per district: public/assets/map_<district>.bin */
const mapPacks = import.meta.glob<string>('../public/assets/map_*.bin', { query: '?url', import: 'default', eager: true });

export const STEP = 1 / 60;
/** Names the steps of loading for tools/phone.mjs, which draws up what each one costs in memory. */
const mark = (step: string): void => { performance.mark?.('load: ' + step); };
/** What automatic gas drives a booked corner at: the careful speed, a little more where the arc that is waiting has room for it. */
const roomy = (p: Car, half = 8): boolean => half > 5 && p.corner.ox ** 2 + p.corner.oz ** 2 >= 9; /* into a street of two lanes nobody hurries */
const calmOf = (p: Car, vc: number, half?: number): number => !roomy(p, half) ? vc : (p.corner.on && p.corner.wait ? clamp(arcLimit(p) * 0.86, vc, vc * 1.09) : Math.max(vc, Math.min(p.corner.calm, vc * 1.09)));

/** Builds every system, owns the loop. Systems only see each other through the `Game` interface. */
export class WreckGame implements Game {
  readonly events = new Events(); readonly rng = new Rng(1); readonly time = { now: 0, real: 0, scale: 1, frame: 0 };
  readonly settings = createSettings(); readonly save = createSave(); readonly assets = new Assets();
  gfx!: Gfx; physics!: Physics; input!: Input; world!: Game['world']; vehicles!: Game['vehicles']; props!: Game['props']; setpieces!: Game['setpieces']; harm!: Game['harm']; houses!: Game['houses']; traffic!: Game['traffic'];
  rivals!: ReturnType<typeof createRivals>; powerups!: ReturnType<typeof createPowerups>; weapons!: ReturnType<typeof createWeapons>; tasks!: ReturnType<typeof createTasks>;
  score!: Game['score']; modes!: Modes; sky!: Game['sky']; fx!: Game['fx']; audio!: Game['audio']; haptics!: Game['haptics']; camera!: CameraRig; ui!: Game['ui']; view!: VehicleView; respawn!: Respawn; bot!: Bot; private studs: Studs | null = null; /** The last seconds again, and photographs. While it is open nothing of the game moves (src/replay/replay.ts). */ replay!: Replay;
  /** Unlock tasks, goals and what the garage shows (src/tasks/garage.ts). */ get garage(): ReturnType<typeof createTasks>['garage'] { return this.tasks.garage; }
  /** Height of the road the player last stood on: the mirror plane also works on bridges and in tunnels. */ private roadY = 0;
  playing = false; paused = false; private acc = 0; private systems: GameSystem[] = []; private last = 0; private seed = 1; manual = false;
  /** ms spent per frame in game logic, for the performance readout. */
  readonly cost = { sim: 0, physics: 0, draw: 0, steps: 0 };

  private tell: (p: number, what: string) => void = () => {};
  /** The last fifth of the loading bar: the graphics chip makes its programs, one after the other on a phone. */
  async warm(): Promise<void> { mark('shaders'); await this.gfx.warm((p) => this.tell(.8 + p * .2, 'Shaders')); }
  async init(canvas: HTMLCanvasElement, tell: (p: number, what: string) => void): Promise<void> {
    let was = ''; const progress = (p: number, what: string): void => { if (what !== was) mark((was = what)); tell(p * .8, what); }; this.tell = tell;
    progress(.02, 'Graphics'); this.gfx = new Gfx(canvas, this.settings.v.quality); progress(.04, 'Sky'); await Promise.race([skyReady, breath(8000)]); /* it began by itself; everything big comes one after the other */ progress(.1, 'Physics'); soon(carsUrl); await initRapier(); progress(.15, 'Cars');
    await this.assets.load([carsUrl, propsUrl, midsUrl, ...Object.values(mapPacks)], (p) => progress(.15 + p * .2, 'Cars')); const mine = DEFS[this.save.d.car || 'rivet']?.model; await this.assets.fold(Object.values(DEFS).map((d) => d.model).filter((m) => m !== mine && !(TRAFFIC_IDS as readonly string[]).includes(m) && !(HEAVY_IDS as readonly string[]).includes(m))); /* only the car that is driven lies open */ progress(.35, 'Paint'); await breath(); // one pack after the other, a mesh at a time. soon() = the first piece of the next one comes over the net meanwhile
    soon(cityUrl); const s0 = await loadSurface(this.gfx.renderer, { size: this.gfx.level === 'low' ? 256 : undefined, onProgress: (p) => progress(.35 + p * .2, 'Paint') }); U.uTex.value = s0.tex; U.uAlb.value = s0.alb; U.uNrm.value = s0.nrm; for (const l of Object.values(LAYERS) as any[]) if (l?.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]); progress(.55, 'City');
    const g: Game = this; this.physics = new Physics(this.events); this.input = new Input(g); this.haptics = createHaptics(g);
    this.vehicles = createVehicles(g); this.props = createProps(g); this.setpieces = createSetPieces(g); this.harm = createHarm(g); this.houses = createHouses(g); this.world = await createWorldAsync(g, (q, what) => progress(.55 + q * .25, what)); const graph = (this.world as unknown as { graph?: LaneGraph }).graph; if (graph) this.studs = new Studs(graph, this.gfx.scene); progress(.8, 'Traffic');
    this.traffic = createTraffic(g); this.rivals = createRivals(g); this.powerups = createPowerups(g); this.weapons = createWeapons(g); this.tasks = createTasks(g); this.score = createScore(g); this.sky = createSky(g); this.camera = new CameraRig(g); this.fx = createFx(g); this.audio = createAudio(g); this.view = new VehicleView(g); this.modes = createModes(g); this.respawn = createRespawn(g); this.ui = createUi(g); this.bot = new Bot(g);
    this.systems = [this.input, this.bot, { id: 'driver', fixedUpdate: () => { const p = this.vehicles.player; if (!p) return; if (this.playing) { Object.assign(p.input, this.input.drive); this.input.brakes = (p as Car).feel.brakes; if (p.wrecked && this.input.device === 'touch' && !this.input.override) p.input.throttle = 1; /* a wreck slides on as far as it did with automatic gas, wherever the thumb is */ if (this.settings.v.autoDrive) this.easeCorner(p); else if ((p.wrecked && this.input.drive.boost && !this.input.override) || dry(p as Car, this.input)) this.input.spent(); /* a turbo ends with the car: the held button is gas when it is back on the road */ } else { p.input.throttle = p.input.steer = 0; p.input.brake = 1; p.input.boost = p.input.drift = false; } } }, this.modes, this.respawn, this.world, this.sky, this.traffic, this.rivals, this.tasks, this.powerups, this.weapons, this.vehicles, this.props, this.setpieces, this.houses, this.harm, this.score, this.camera, this.view, this.fx, this.audio, this.gfx, this.ui];
    this.gfx.hall = new Hall(this); this.gfx.indoors = () => this.ui.screen === 'garage' || this.replay.indoors; this.replay = new Replay(this); // the garage has a room of its own
    const s = this.world.spawn('start'); if (!this.vehicles.player) this.vehicles.setPlayerCar(this.save.d.car || 'rivet'); this.vehicles.place(this.vehicles.player, s.pos, s.heading, 0, true); this.paint();
    let calm = 0; addEventListener('resize', () => { clearTimeout(calm); calm = window.setTimeout(() => this.gfx.resize(), 120); }); /* once the size rests: a sheet that is pulled or bars that slide send one per picture. Until then CSS stretches the picture */ document.addEventListener('visibilitychange', () => { if (document.hidden && this.playing) this.setPaused(true); }); /* Control Centre, a call banner, another window: with automatic gas nobody would be at the wheel */ addEventListener('blur', () => { if (this.playing && !this.manual) this.setPaused(true); });
    this.settings.onChange(() => this.applySettings()); this.applySettings(); this.hooks(); progress(1, 'Go');
  }
  private applySettings(): void { const q = this.settings.v.quality; this.gfx.setAuto(q === 'auto' && !navigator.webdriver); if (q !== 'auto') this.gfx.setQuality(q); this.gfx.motion = this.settings.v.motionBlur ? 1 : 0; this.gfx.glowK = this.settings.v.glow * 2; U.uNightK.value = nightLight(this.settings.v.night); }
  private hooks(): void {
    const ev = this.events; ev.on('playerWrecked', () => { this.gfx.post.wreck = 1; }); ev.on('playerReset', () => { this.gfx.post.wreck = 0; });
  }
  private leanT = 0;
  /** Only with "Automatic driving" ON. Hands on, nobody but the driver touches the pedals. Steering help: full lock at speed also slows the car. Strongest with thumb steering and automatic gas, because nobody has a third hand for the brake. */
  private easeCorner(p: Vehicle): void {
    const i = p.input, s = this.settings.v, auto = this.input.device === 'touch' && s.autoDrive, on = (auto || s.steerHelp) && !this.input.override && i.brake < .1 && !i.drift && !i.boost && !p.wrecked && p.grounded >= 3 && Math.abs(i.steer) > .82 && p.fwdSpeed > 27 * (p as Car).feel.corner; this.leanT = on ? this.leanT + STEP : 0;
    // Automatic gas also lifts for a sharp corner on the way, so that a thumb can make it. Boosting, braking or steering away overrules it.
    // BOOST wins over every other help: as long as it is held the car does not brake. It only lets go when the thumb asks for the corner as well, or when a sharp one is so near that even hard braking would only just do.
    // An order that stands is driven by the car itself (vehicle/vehicles.ts pedals): it knows how late it may brake with BOOST or in a drift. `calm` tells it what automatic gas would do.
    const K = (p as Car).corner, c = K?.wild ? null : this.modes.view.turn; /* out in the field nothing brakes for a corner */ if (K && K.booked && auto && s.steerHelp && !this.input.override) { if (c && !(K.on && !K.wait)) K.calm = calmOf(p as Car, (c as { vc?: number }).vc ?? 30, (c as { half?: number }).half); /* where the street is wide the car need not crawl */ if (K.slide || K.push) { this.leanT = 0; return; } } else if (K) K.calm = 0; if (K) K.cut = false;
    const boosts = i.boost; if (auto && s.steerHelp && !this.input.override && c && i.boost && !p.wrecked && ((Math.abs(i.steer) > .7 && -i.steer * c.angle > 0 && c.dist < 85 + p.speed) || (Math.abs(c.angle) > 1 && p.fwdSpeed > Math.sqrt(Math.max(30, (c as { vc?: number }).vc ?? 30) ** 2 + 2 * 22 * Math.max(0, c.dist - 8))))) { i.boost = false; if (K) K.cut = true; }
    if (auto && s.steerHelp && !this.input.override && c && (!boosts || Math.abs(i.steer) > .7) && !i.boost && (!i.drift || K?.booked) && i.brake < .1 && !p.wrecked && p.grounded >= 3 && c.dist < 150) {
      const F = (p as Car).feel.car, sure = !!K?.booked && K.calm > 0 && roomy(p as Car, (c as { half?: number } | null)?.half) /* the car turns in by itself, at the right moment: it may brake later */, corner = sure ? K!.calm : (c as { vc?: number }).vc ?? lerp(34, 23, clamp((Math.abs(c.angle) - .9) / 1.1, 0, 1)) * Math.sqrt(F.grip ?? 1), ok = Math.sqrt(corner * corner + 2 * (sure ? 20 : 17) * (F.brake ?? 1) * Math.max(0, c.dist - (sure ? 11 : 14))), over = p.fwdSpeed - ok; if (over > 0) { i.throttle = 0; i.brake = clamp(over / 6, .1, Math.abs(i.steer) < .3 ? .85 : .48); } // more than 0.5 with the wheel over would start a drift
    }
    if (this.leanT > (auto ? .1 : .2)) { i.throttle = Math.min(i.throttle, auto ? 0 : .35); i.brake = Math.max(i.brake, (auto ? .48 : .3) * clamp((p.fwdSpeed - 25 * (p as Car).feel.corner) / 12, 0, 1)); } // under 0.5: more would start a drift
  }
  /** The player's car in the colours of its save, or as it left the factory. The garage uses the same numbers. */
  paint(): void { const p = this.vehicles.player; Object.assign(p, paintNumbers(this.save.d, p.def.id)); }

  startRun(mode: ModeId, eventId?: string): void {
    this.rng.seed((this.seed = (this.seed * 48271) % 2147483647)); this.time.now = 0; this.acc = 0; this.paused = false; this.playing = true;
    const s = this.world.spawn('start'), p = this.vehicles.player; this.props.restore(); this.setpieces.restore(); this.houses.restore(); this.vehicles.place(p, s.pos, s.heading, 25, true); p.wrecked = false;
    for (const y of this.systems) y.reset?.(); this.modes.start(mode, eventId); this.gfx.post.fade = .8; this.gfx.post.wreck = 0; this.camera.mode = 'chase'; this.camera.cut(); this.input.flush(); this.replay.tape.clear(); this.ui.show('hud'); this.events.emit('runStart', { mode });
  }
  endRun(): void { if (!this.playing) return; this.playing = false; this.events.emit('runEnd', { mode: this.modes.view.mode }); this.camera.mode = 'orbit'; this.camera.look = { yaw: 2.4, pitch: .16, dist: 7.5 }; this.ui.show('results'); this.save.touch(); }
  /** Back to the menu with the car parked under the lights: whole, on the start street, nothing burning. */
  toMenu(): void {
    this.playing = false; this.paused = false; const s = this.world.spawn('start'), p = this.vehicles.player; if (p) { this.props.restore(); this.setpieces.restore(); this.houses.restore(); this.replay?.tape.clear(); /* the city stands whole again: what is on the tape cannot be shown any more */ for (const y of this.systems) y.reset?.(); this.vehicles.place(p, s.pos, s.heading, 0, true); this.gfx.post.wreck = 0; this.gfx.post.fade = .9; this.camera.cut(); }
    this.modes.light.home(); this.camera.mode = 'menu'; this.camera.look = { yaw: 3.55, pitch: .085, dist: 8.3 }; /* its face, and behind it the shops of Meridian Avenue */ this.ui.show('menu'); }
  /** Things that are otherwise made at their first use are made now and stay hidden, so that gfx.warm() builds their shaders behind the loading bar and not in the first second of a race. */
  prime(): void {
    mark('prime'); this.view.prime(); const m = this.modes, pile = (m as unknown as { rules: { pileup: CrashMode } }).rules.pileup; m.columns.make(); m.raceRules.guide.make(); m.roam.marks.make(); m.roam.marks.show(false); pile.road.make(); (this.tasks as unknown as { gear: Gear }).gear.makeBeams(); new BombClock(this.gfx.scene).prime(); (this.powerups as unknown as { art: { warm(): void } }).art.warm();
    (this.world as unknown as { horizon?: { under: { build(): void } } }).horizon?.under.build(); // the sea bed, for the first car that dives (private there, because its file is part of the map fingerprint)
    (this.ui as unknown as { hud: { map: { prime(w: Game['world']): void } } }).hud.map.prime(this.world); /* the round map with its sea: 0.05 s here instead of a hitch in the first drive */ mark('smoke');
  }
  /** The garage needs a clear place, wherever the run ended: never a rail across the car or the wreck of somebody else in front of it. */
  stage(): void {
    if (this.playing) return; const s = this.world.spawn('start'), p = this.vehicles.player; if (!p || (!p.wrecked && Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < 4)) return;
    this.props.restore(); this.setpieces.restore(); this.houses.restore(); this.replay.tape.clear(); /* the REPLAY button goes with it: broken things on the tape that stand again would end up unseen but solid */ this.vehicles.place(p, s.pos, s.heading, 0, true); for (const v of [...this.vehicles.list]) if (v !== p && Math.hypot(v.pos.x - s.pos.x, v.pos.z - s.pos.z) < 20) this.vehicles.despawn(v); this.gfx.post.wreck = 0; this.gfx.post.fade = .9; this.camera.cut();
  }
  setPaused(p: boolean): void { if (p && this.replay?.on) { this.replay.play(false); return; } /* a call or the question for the photos covers the replay: it waits, nobody is thrown out to the pause menu */ if (!this.playing || p === this.paused) return; this.paused = p; this.ui.show(p ? 'pause' : 'hud'); if (!p) this.input.flush(); }

  setSeed(n: number): void { this.seed = Math.max(1, n | 0); this.rng.seed(this.seed); }
  fixed(): void {
    const t0 = performance.now(); for (const s of this.systems) s.fixedUpdate?.(STEP); const t1 = performance.now(); this.physics.step(STEP); const t2 = performance.now(); for (const s of this.systems) s.postPhysics?.(STEP);
    if (this.playing) this.time.now += STEP; this.replay.step(); if (this.input.pressed('pause') && this.playing) this.setPaused(true); this.cost.physics += t2 - t1; this.cost.sim += t1 - t0 + performance.now() - t2; this.cost.steps++;
  }
  /** One frame. realDt in seconds. */
  frame(realDt: number, draw = true): void {
    if (this.replay?.on) { this.replay.frame(realDt, draw); return; }
    realDt = Math.min(realDt, .1); this.time.real += realDt; this.time.frame++; const warp = (this.fx as any).warp?.scale ?? 1; this.time.scale = this.paused ? 0 : warp; const dt = realDt * this.time.scale; this.cost.sim = this.cost.physics = 0; this.cost.steps = 0;
    this.acc += dt; let n = 0; while (this.acc >= STEP && n < 6) { this.fixed(); this.acc -= STEP; n++; } if (n === 6) this.acc = 0; const alpha = this.acc / STEP;
    this.gfx.begin(); const P = this.gfx.post, pl = this.vehicles.player; P.boost = damp(P.boost, pl?.boosting && this.playing && this.settings.v.motionBlur ? 1 : 0, 6, realDt); P.fade = damp(P.fade, 0, 9, realDt); if (pl) { const gx = this.gfx.camera.position, my = pl.grounded > 1 || this.camera.mode !== 'free' && pl.airTime > 0 && pl.airTime < 1.5 ? (pl.grounded > 1 ? (this.roadY = pl.pos.y) : this.roadY) : this.world.groundY(gx.x, gx.z); this.gfx.mirrorY = damp(this.gfx.mirrorY, my, 8, realDt); }
    this.gfx.enter(); /* before the car asks whether it stands in the garage */ for (const s of this.systems) s.update?.(dt, realDt, alpha); const t = performance.now(); if (draw) { this.studs?.update(this.gfx.camera); this.gfx.render(realDt); } this.cost.draw = performance.now() - t;
  }
  start(): void { let told = false; const loop = (t: number) => { requestAnimationFrame(loop); const on = this.playing && !this.paused; if (on !== told) tellHost((told = on)); const dt = this.last ? (t - this.last) / 1000 : 1 / 60; this.last = t; if (!this.manual) this.frame(dt); }; requestAnimationFrame(loop); }
}
