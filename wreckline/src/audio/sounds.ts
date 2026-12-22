/**
 * What each named effect is made of and how it behaves. Recordings and synthesis live in tools/audio/sfx.py.
 * Levels are set by role: what the player did > what hits the player > the world > small change.
 */
export interface SoundDef {
  /** Clip names; "wood" means every wood_1, wood_2 ... in the manifest. Picked at random, never the same twice running. */ clip: string;
  vol: number;
  /** Random pitch spread, 0.05 = up to 5 percent either way. */ jit?: number;
  rate?: number;
  /** 0..10. When all voices are busy a new sound may take the place of a less important one. */ prio: number;
  /** Most copies at once. */ max?: number;
  /** Seconds in which a second copy at the same place counts as the same hit. */ gap?: number;
  /** Metres at full volume, and the distance where it is no longer worth playing. */ near?: number; far?: number;
  /** Share sent to the street echo. */ echo?: number;
  /** Played flat to the player, not through the world (menus, score). */ ui?: boolean;
  /** Quieten the music: [amount, seconds]. */ duck?: [number, number];
  /** Travels at (gently exaggerated) speed of sound. */ late?: boolean;
  /** Keeps going while it is asked for again. The slice comes from LOOPS. */ loop?: boolean;
  /** Repeated quickly it climbs a scale; this is how many steps. */ climb?: number;
}

const D = (clip: string, vol: number, prio: number, o: Partial<SoundDef> = {}): SoundDef => ({ clip, vol, prio, ...o });

export const SOUNDS: Record<string, SoundDef> = {
  // ---------------------------------------------------------------- crashes
  crash_small: D('crash_small', 0.62, 4, { jit: 0.09, max: 4, gap: 0.07, near: 9, far: 150, echo: 0.14 }),
  crash_med: D('crash_med', 0.86, 6, { jit: 0.08, max: 4, gap: 0.08, near: 12, far: 220, echo: 0.22 }),
  crash_big: D('crash_big', 1.0, 9, { jit: 0.06, max: 3, gap: 0.12, near: 16, far: 340, echo: 0.32, duck: [0.35, 0.35] }),
  debris: D('debris', 0.4, 2, { jit: 0.12, max: 3, gap: 0.2, near: 8, far: 90, echo: 0.15 }),
  // ---------------------------------------------------------------- props
  glass: D('glass', 0.62, 4, { jit: 0.08, max: 4, gap: 0.06, near: 9, far: 130, echo: 0.2 }),
  glass_big: D('glass_big', 0.85, 6, { jit: 0.06, max: 3, gap: 0.1, near: 12, far: 220, echo: 0.32 }),
  wood: D('wood', 0.66, 3, { jit: 0.1, max: 4, gap: 0.05, near: 9, far: 130, echo: 0.14 }),
  plastic: D('plastic', 0.55, 3, { jit: 0.14, max: 4, gap: 0.04, near: 8, far: 100, echo: 0.1 }),
  sign_clang: D('sign_clang', 0.56, 3, { jit: 0.1, max: 3, gap: 0.05, near: 9, far: 150, echo: 0.24 }),
  pole: D('pole', 0.76, 4, { jit: 0.09, max: 3, gap: 0.06, near: 10, far: 180, echo: 0.24 }),
  bin: D('bin', 0.66, 3, { jit: 0.12, max: 3, gap: 0.05, near: 9, far: 130, echo: 0.16 }),
  concrete: D('concrete', 0.76, 4, { jit: 0.1, max: 3, gap: 0.06, near: 10, far: 150, echo: 0.16 }),
  cardboard: D('cardboard', 0.5, 2, { jit: 0.12, max: 3, gap: 0.05, near: 8, far: 80, echo: 0.08 }),
  foliage: D('foliage', 0.42, 2, { jit: 0.12, max: 3, gap: 0.08, near: 8, far: 80, echo: 0.08 }),
  water_hydrant: D('water_hydrant', 0.6, 4, { jit: 0.05, max: 2, gap: 0.2, near: 10, far: 120, echo: 0.16 }),
  splash: D('splash', 0.55, 3, { jit: 0.1, max: 3, gap: 0.1, near: 9, far: 110, echo: 0.14 }),
  spark: D('spark', 0.3, 1, { jit: 0.2, max: 3, gap: 0.05, near: 7, far: 60, echo: 0.06 }),
  tyre_pop: D('tyre_pop', 0.6, 4, { jit: 0.06, max: 2, gap: 0.1, near: 9, far: 130, echo: 0.2 }),
  // ---------------------------------------------------------------- big things
  explosion: D('explosion', 1.0, 9, { jit: 0.07, max: 3, gap: 0.1, near: 24, far: 520, echo: 0.36, duck: [0.45, 0.5], late: true }),
  explosion_big: D('explosion_big', 1.1, 10, { jit: 0.05, max: 2, gap: 0.2, near: 36, far: 900, echo: 0.42, duck: [0.6, 1.0], late: true }),
  shockwave: D('shockwave', 0.95, 8, { max: 3, gap: 0.1, near: 22, far: 300, echo: 0.3, duck: [0.35, 0.5] }),
  crane_groan: D('crane_groan', 0.85, 8, { jit: 0.05, max: 2, gap: 0.7, near: 40, far: 420, echo: 0.38 }),
  cable_snap: D('cable_snap', 0.8, 7, { jit: 0.06, max: 2, gap: 0.3, near: 30, far: 320, echo: 0.38 }),
  collapse: D('collapse', 1.05, 9, { jit: 0.05, max: 2, gap: 0.8, near: 40, far: 600, echo: 0.4, duck: [0.45, 1.2], late: true }),
  alarm: D('alarm', 0.6, 7, { max: 1, gap: 1, near: 40, far: 420, echo: 0.36 }),
  thunder_near: D('thunder_near', 0.85, 6, { jit: 0.06, max: 2, gap: 1, near: 900, far: 9000, echo: 0.2 }),
  thunder_far: D('thunder_far', 0.6, 4, { jit: 0.1, max: 2, gap: 1, near: 5000, far: 20000, echo: 0.1 }),
  // ---------------------------------------------------------------- driving
  whoosh_near: D('whoosh_near', 0.6, 5, { jit: 0.1, max: 3, gap: 0.12, near: 14, far: 60 }),
  land: D('land', 0.6, 5, { jit: 0.08, max: 2, gap: 0.12, near: 9, far: 80, echo: 0.06 }),
  land_hard: D('land_hard', 0.88, 7, { jit: 0.07, max: 2, gap: 0.15, near: 11, far: 130, echo: 0.14 }),
  suspension: D('suspension', 0.36, 1, { jit: 0.12, max: 2, gap: 0.14, near: 8, far: 40 }),
  backfire: D('backfire', 0.42, 3, { jit: 0.12, max: 4, gap: 0.03, near: 8, far: 110, echo: 0.2 }),
  blowoff: D('blowoff', 0.26, 3, { jit: 0.06, max: 2, gap: 0.2, near: 7, far: 60, echo: 0.08 }),
  gear: D('gear', 0.32, 1, { jit: 0.08, max: 2, gap: 0.08, near: 6, far: 25 }),
  boost_start: D('boost_start', 0.72, 6, { jit: 0.04, max: 2, gap: 0.2, near: 9, far: 90, echo: 0.12 }),
  horn_a: D('horn_a', 0.42, 3, { jit: 0.07, max: 3, gap: 0.2, near: 10, far: 140, echo: 0.26 }),
  horn_b: D('horn_b', 0.38, 3, { jit: 0.07, max: 3, gap: 0.2, near: 10, far: 130, echo: 0.26 }),
  horn_truck: D('horn_truck', 0.6, 4, { jit: 0.04, max: 2, gap: 0.4, near: 14, far: 240, echo: 0.32 }),
  siren: D('siren', 0.34, 5, { max: 1, near: 16, far: 260, echo: 0.24, loop: true }),
  eject: D('eject', 0.72, 7, { jit: 0.05, max: 2, gap: 0.2, near: 16, far: 180, echo: 0.14 }),
  // ---------------------------------------------------------------- time
  whoosh_slow: D('whoosh_slow', 0.72, 8, { max: 1, gap: 0.4, ui: true, duck: [0.3, 0.5] }),
  slowmo_out: D('slowmo_out', 0.42, 6, { max: 1, gap: 0.4, ui: true }),
  // ---------------------------------------------------------------- score
  score_tick: D('score_tick', 0.5, 4, { max: 3, gap: 0.028, ui: true, climb: 8, rate: 0.5 }),
  chain_up: D('chain_up', 0.6, 6, { max: 2, gap: 0.09, ui: true }),
  chain_bank: D('chain_bank', 0.78, 9, { max: 1, gap: 0.2, ui: true, duck: [0.35, 0.6] }),
  chain_lost: D('chain_lost', 0.68, 9, { max: 1, gap: 0.3, ui: true, duck: [0.5, 0.9] }),
  mayhem_cell: D('mayhem_cell', 0.85, 8, { max: 2, gap: 0.2, ui: true, duck: [0.2, 0.3] }),
  mayhem_ready: D('mayhem_ready', 0.8, 9, { max: 1, gap: 0.5, ui: true, duck: [0.45, 0.8] }),
  // ---------------------------------------------------------------- race
  countdown: D('countdown', 0.9, 9, { max: 2, gap: 0.2, ui: true }),
  go: D('go', 0.82, 9, { max: 1, gap: 0.3, ui: true, duck: [0.3, 0.4] }),
  lap: D('lap', 0.85, 8, { max: 1, gap: 0.4, ui: true, duck: [0.25, 0.5] }),
  finish_win: D('finish_win', 0.95, 10, { max: 1, gap: 1, ui: true, duck: [0.75, 2.2] }),
  finish_lose: D('finish_lose', 0.85, 10, { max: 1, gap: 1, ui: true, duck: [0.75, 1.9] }),
  // ---------------------------------------------------------------- power-ups
  powerup_get: D('powerup_get', 0.58, 7, { max: 2, gap: 0.2, near: 12, far: 90, echo: 0.1 }),
  powerup_use: D('powerup_use', 0.72, 7, { max: 2, gap: 0.12, near: 14, far: 160, echo: 0.16 }),
  magnet: D('magnet', 0.72, 6, { max: 3, gap: 0.06, near: 14, far: 150, echo: 0.1 }),
  giant: D('giant', 0.88, 7, { max: 3, gap: 0.06, near: 18, far: 220, echo: 0.2 }),
  ball_hit: D('ball_hit', 0.92, 7, { jit: 0.07, max: 3, gap: 0.08, near: 14, far: 240, echo: 0.24 }),
  parcel_tick: D('parcel_tick', 0.7, 5, { max: 2, gap: 0.05, near: 10, far: 90 }),
  parcel_boom: D('parcel_boom', 0.98, 9, { max: 2, gap: 0.2, near: 20, far: 360, echo: 0.3, duck: [0.4, 0.5] }),
  powerdown: D('powerdown', 0.6, 7, { max: 1, gap: 0.3, near: 30, far: 200, echo: 0.2 }),
  zap: D('zap', 0.56, 4, { jit: 0.08, max: 3, gap: 0.05, near: 12, far: 140, echo: 0.2 }),
  hook: D('hook', 0.8, 7, { max: 2, gap: 0.2, near: 12, far: 120, echo: 0.14 }),
  bowl: D('bowl', 0.8, 6, { max: 2, gap: 0.2, near: 24, far: 200, echo: 0.28 }),
  // ---------------------------------------------------------------- interface
  ui_tap: D('ui_tap', 0.7, 5, { max: 2, gap: 0.03, ui: true }),
  ui_back: D('ui_back', 0.65, 5, { max: 2, gap: 0.05, ui: true }),
  ui_open: D('ui_open', 0.65, 5, { max: 2, gap: 0.08, ui: true }),
  ui_error: D('ui_error', 0.6, 6, { max: 1, gap: 0.12, ui: true }),
  ui_move: D('ui_move', 0.5, 3, { max: 2, gap: 0.03, ui: true }),
  ui_buy: D('ui_buy', 0.6, 7, { max: 1, gap: 0.2, ui: true, duck: [0.2, 0.4] }),
  ui_star: D('ui_star', 0.75, 7, { max: 3, gap: 0.05, ui: true, climb: 4 }),
  task_start: D('task_start', 0.7, 7, { max: 1, gap: 0.3, ui: true, duck: [0.25, 0.4] }),
  task_win: D('task_win', 0.72, 8, { max: 1, gap: 0.3, ui: true, duck: [0.35, 0.7] }),
  task_fail: D('task_fail', 0.72, 8, { max: 1, gap: 0.3, ui: true, duck: [0.3, 0.6] }),
  applause: D('applause', 0.45, 5, { max: 1, gap: 0.5, ui: true }),
  musicbox: D('musicbox', 0.4, 5, { max: 6, gap: 0, near: 16, far: 160, echo: 0.24 }),
};

/** Other names the game uses for the same things. [sound, volume, rate] */
export const ALIAS: Record<string, [string, number?, number?]> = {
  smash_glass: ['glass', 1.1], smash: ['wood'], glass_break: ['glass'], crash: ['crash_med'], hit: ['crash_small'], crate: ['wood', 0.9], scrap: ['debris', 0.9, 1.25],
  whoosh: ['whoosh_near'], horn: ['horn_a'], snap: ['cable_snap', 0.85, 1.1], boom: ['explosion'], thunder: ['thunder_near'], hydrant: ['water_hydrant'], sign: ['sign_clang'],
  tick: ['parcel_tick'], domino: ['bin', 0.75], collect: ['powerup_get', 0.9, 1.12], unlock: ['mayhem_ready', 0.75], boost: ['boost_start'], crowd: ['applause'], jingle: ['musicbox'],
  ui_no: ['ui_error'], ui_go: ['go', 0.6, 1.0], ui_count: ['score_tick', 0.9], score: ['score_tick'], coin: ['score_tick'], bank: ['chain_bank'], fumble: ['chain_lost'], win: ['finish_win'], lose: ['finish_lose'],
  metal: ['bin'], stone: ['concrete'], rock: ['concrete'], paper: ['cardboard', 0.8, 1.2], fabric: ['cardboard', 0.8, 0.85], plant: ['foliage'], water: ['splash'], ejector: ['eject'], armed: ['mayhem_cell', 0.45, 1.33],
};
