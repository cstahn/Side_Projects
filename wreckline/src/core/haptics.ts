/**
 * Vibration. Capacitor Haptics on iOS (Safari has no vibrate), navigator.vibrate on Android, otherwise nothing.
 *
 * A phone can only tap: light, medium, heavy. So everything here is a short rhythm of taps. A knock is one tap, a wreck is a blow with an aftershock and
 * bits landing, boost kicks and purrs, a drift crackles for as long as it is held, a reward climbs. The rhythms are in BUZZ. They start from game events
 * in this file; the held ones (drift, boost, scrape) are asked for every frame by src/audio/wiring.ts, which knows what the car is doing.
 *
 * A pile-up is a hundred hits in ten seconds. A phone that rattles through all of it says nothing, so weak taps have to wait for their turn (`rest`).
 */
import type { Game, IHaptics } from './contracts';
import { PLAYER, type Vehicle } from './types';

interface CapHaptics { impact(o: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }): Promise<unknown>; vibrate?(o: { duration: number }): Promise<unknown> }
interface CapBridge {
  /** Filled in when @capacitor/core is part of the page. */ Plugins?: Record<string, unknown>;
  /** Always injected by the native shell: which plugins were compiled in. */ PluginHeaders?: { name: string }[];
  nativePromise?(plugin: string, method: string, options?: unknown): Promise<unknown>;
}

/** The native plugin, through @capacitor/core when it is there, else straight through the bridge the app shell injects. */
export function capacitorHaptics(c: CapBridge | undefined): CapHaptics | null {
  if (!c) return null;
  const p = c.Plugins?.Haptics as CapHaptics | undefined;
  if (p && typeof p.impact === 'function') return p;
  if (c.nativePromise && c.PluginHeaders?.some((h) => h.name === 'Haptics')) return { impact: (o) => c.nativePromise!('Haptics', 'impact', o), vibrate: (o) => c.nativePromise!('Haptics', 'vibrate', o) };
  return null;
}

/** [milliseconds from the start, strength 0..1, length in ms] */
type Tap = readonly [at: number, strength: number, ms: number];
export const BUZZ = {
  knock: [[0, 0.4, 18]], hit: [[0, 0.75, 32], [80, 0.34, 14]], wreck: [[0, 1, 60], [85, 0.7, 30], [180, 0.4, 20], [310, 0.25, 12]],
  first: [[0, 1, 90], [75, 1, 60], [165, 0.75, 40], [290, 0.5, 26], [460, 0.34, 18], [680, 0.22, 12]], blast: [[0, 1, 80], [95, 0.7, 45], [210, 0.4, 30], [350, 0.25, 20]], /** Blasts by size: S one light tap, M two, L and XL the whole `blast`. */ pop: [[0, 0.45, 16]], bang: [[0, 0.85, 45], [95, 0.4, 20]], /** One bang of a chain: one tap, so that the hand feels the beat and nothing blurs into the next. */ beat: [[0, 0.62, 28]],
  land: [[0, 0.5, 22]], landHard: [[0, 0.95, 45], [90, 0.4, 18]], boost: [[0, 0.7, 30], [65, 0.3, 14], [130, 0.25, 12], [195, 0.2, 10]], near: [[0, 0.5, 14], [55, 0.2, 10]],
  bank: [[0, 0.34, 14], [70, 0.5, 18], [140, 0.9, 40]], lost: [[0, 0.95, 80], [150, 0.6, 50]], cell: [[0, 0.35, 14], [70, 0.7, 26]], win: [[0, 0.5, 20], [110, 0.5, 20], [220, 1, 60]], lose: [[0, 0.7, 60], [200, 0.4, 60]],
  go: [[0, 1, 60], [80, 0.4, 20]], count: [[0, 0.34, 18]], snapBack: [[0, 0.9, 40]], fire: [[0, 0.7, 40], [120, 0.3, 14]],
  /** FIRE: one tap. One more shot after none was left: two. The bar has run dry: two weak ones. */ shot: [[0, 0.6, 26]], loaded: [[0, 0.4, 14], [90, 0.6, 22]], dry: [[0, 0.4, 16], [120, 0.25, 12]],
  /** A house, in the time it takes (RULES in world/houses.ts): it cracks, then wall after wall goes. The last thump comes from houses.ts itself, because slow motion moves it. */ fall: [[0, 0.45, 18], [450, 0.7, 30], [640, 0.45, 20], [830, 0.6, 26], [1010, 0.45, 20], [1190, 0.7, 32]],
  drift: [[0, 0.24, 8]], purr: [[0, 0.2, 7]], scrape: [[0, 0.3, 10]],
} as const satisfies Record<string, readonly Tap[]>;
export type Buzz = keyof typeof BUZZ;

export interface Buzzer extends IHaptics {
  /** A rhythm from BUZZ, k = how strong (1 = as written). */ play(name: Buzz, k?: number): void;
  /** Ask for this every frame while something goes on; it ticks every `ms`. */ keep(name: Buzz, k: number, ms: number): void;
  /** Every frame, real seconds: plays the taps whose time has come. */ update(dt: number): void;
  stop(): void;
}

export function createHaptics(g: Pick<Game, 'settings'> & Partial<Pick<Game, 'events' | 'gfx' | 'paused'>>, now: () => number = () => performance.now()): Buzzer {
  let last = -1e9, lastStrength = 0, native: CapHaptics | null | undefined, rest = 10, restAt = now(), kept = -1e9; const queue: { at: number; strength: number; ms: number }[] = [];
  const nothing = () => { /* a refused buzz is not worth a message */ };
  const plugin = (): CapHaptics | null => (native ??= typeof window === 'undefined' ? null : capacitorHaptics((window as unknown as { Capacitor?: CapBridge }).Capacitor));
  /** A heavy tap costs three light ones. */
  const tire = (strength: number): void => { rest = Math.max(-4, rest - (strength > 0.66 ? 2.6 : strength > 0.33 ? 1.5 : 0.8)); };
  /** Weak taps need a rested hand: at most about six a second when a lot is going on, and none right after a stronger one, so a crash feels like one hit and not like a rattle. */
  const allowed = (strength: number): boolean => {
    if (!g.settings.v.haptics || !(strength > 0.02)) return false; const t = now(); if (t - last < 45 || (t - last < 130 && strength <= lastStrength)) return false;
    rest = Math.min(10, rest + ((t - restAt) / 1000) * 6); restAt = t; if (rest < (strength > 0.8 ? 1 : strength > 0.45 ? 3 : 5)) return false; tire(strength); last = t; lastStrength = strength; return true;
  };
  const tap = (strength: number, ms: number): void => {
    const p = plugin(); try {
      if (p) { p.impact({ style: strength > 0.66 ? 'HEAVY' : strength > 0.33 ? 'MEDIUM' : 'LIGHT' }).catch(nothing); if (ms > 180 && strength > 0.8) p.vibrate?.({ duration: Math.min(400, ms) }).catch(nothing); }
      else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(length(strength, ms));
    } catch { nothing(); }
  };
  const length = (strength: number, ms: number): number => Math.max(8, Math.min(300, Math.round(ms * (0.35 + 0.65 * Math.min(1, strength)))));
  const h: Buzzer = {
    /** One tap. strength 0..1, ms = length. */
    pulse(strength, ms) { if (allowed(strength)) { if (queue.length && queue[0].strength < strength) queue.length = 0; tap(strength, ms); } },
    play(name, k = 1) {
      const P = BUZZ[name] as readonly Tap[], t = now(), s = Math.min(1, P[0][1] * k), begun = t - last < 45 && s >= lastStrength * 0.9 && P.length > 1 && g.settings.v.haptics; /* somebody else already gave the first tap of this moment: go on with the rest */ if (!begun && !allowed(s)) return; queue.length = 0;
      if (!plugin() && P.length > 1 && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') { // browsers take the whole rhythm at once; a second call would cut the first one short
        const list: number[] = []; let end = 0; for (const [at, q, ms] of P) { const m = length(Math.min(1, q * k), ms); if (list.length) list.push(Math.max(10, at - end)); list.push(m); end = at + m; } try { navigator.vibrate(list); } catch { nothing(); } last = t + P[P.length - 1][0] * 0.5; return;
      }
      if (!begun) tap(s, P[0][2]); for (let i = 1; i < P.length; i++) queue.push({ at: t + P[i][0], strength: Math.min(1, P[i][1] * k), ms: P[i][2] });
    },
    keep(name, k, ms) { const t = now(); if (t - kept < ms || queue.length || t - last < ms * 0.8) return; kept = t; h.play(name, k); },
    update() { if (!queue.length) return; if (!g.settings.v.haptics) { queue.length = 0; return; } const t = now(); while (queue.length && queue[0].at <= t) { const q = queue.shift()!; if (t - q.at < 80) { tap(q.strength, q.ms); tire(q.strength * 0.7); last = t; lastStrength = q.strength; } } },
    stop() { queue.length = 0; },
  };
  const ev = g.events; if (ev?.on) {
    const mine = (v: Vehicle | null | undefined): boolean => v?.kind === 'player', far = (p: { x: number; y: number; z: number }): number => { const c = g.gfx?.camera?.position; return c ? Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) : 0; };
    ev.on('impact', (e) => { if (!mine(e.a) && !mine(e.b)) return; const s = e.speed; if (s < 2) return; if (s < 9) h.play('knock', 0.6 + s / 12); else if (s < 22) h.play('hit', 0.75 + s / 60); else h.play('wreck'); });
    ev.on('smash', (e) => { if (e.instigator === PLAYER) h.play(e.big ? 'hit' : 'knock', e.big ? 0.95 : 0.85); });
    ev.on('explosion', (e) => { const k = 1 - far(e.pos) / (60 + e.radius * 5); if (k <= 0.15) return; const size = e.size ?? (e.radius <= 5 ? 'S' : e.radius <= 9 ? 'M' : 'L'), next = (e.chain ?? 0) > 1; h.play(next ? 'beat' : size === 'S' || e.look === 'firework' ? 'pop' : size === 'M' ? 'bang' : 'blast', (next && size !== 'S' && size !== 'M' ? 1.4 : 1) * (0.5 + 0.5 * k)); });
    ev.on('shot', (e) => { if (mine(e.v)) h.play('shot'); }); ev.on('houseDown', (e) => { const k = 1 - far(e.pos) / 150; if (k > 0.15) h.play('fall', (e.size === 'S' ? 0.65 : e.size === 'M' ? 0.82 : 1) * (0.5 + 0.5 * k)); });
    ev.on('setPieceFired', () => h.play('fire')); ev.on('setPieceLanded', (e) => { const k = 1 - far(e.pos) / 180; if (k > 0.1) h.play('blast', 0.6 + 0.4 * k); });
    ev.on('land', (e) => { if (mine(e.v) && (e.impact > 2.5 || e.airTime > 0.45)) h.play(e.impact > 9 || e.height > 4.5 ? 'landHard' : 'land', 0.7 + Math.min(0.5, e.impact / 16)); });
    ev.on('nearMiss', (e) => { if (mine(e.v)) h.play('near', e.oncoming ? 1.3 : 1); }); ev.on('boostStart', (e) => { if (mine(e.v)) h.play('boost'); });
    ev.on('chainBank', (e) => { if (!e.auto) h.play('bank'); }); ev.on('chainLost', () => h.play('lost')); ev.on('chainSaved', () => h.play('win')); ev.on('mayhem', (e) => { if (e.cells >= 1) h.play('cell', e.cells >= 3 ? 1.3 : 1); });
    ev.on('taskEnd', (e) => { if (!e.quiet) h.play(e.won ? 'win' : 'lose'); }); ev.on('raceStart', (e) => { if (e.how === 'perfect') h.play('cell', 1.3); }); ev.on('raceLap', (e) => { if (mine(e.v)) h.play('cell'); }); ev.on('raceFinish', (e) => { if (mine(e.v)) h.play(e.place <= 3 ? 'win' : 'lose'); }); ev.on('runStart', () => h.stop());
  }
  return h;
}
